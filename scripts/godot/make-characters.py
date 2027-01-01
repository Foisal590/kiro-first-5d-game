#!/usr/bin/env python3
"""Builds the UP Chairman cast as skinned glTF (.glb) humans from MakeHuman CC0 data.

Real human anatomy comes from the MakeHuman base mesh and macro targets (age, gender,
muscle, weight, ethnicity, height) and the 53-bone game_engine rig with finger bones and
CC0 skin weights, all fetched from the MPFB2 repository. Clothes (panjabi, lungi, shirt,
kameez, sari, police uniform), hair, beards and eyes are generated here. Body parts hidden
under clothes are removed so cloth never clips and phones draw fewer triangles.

Every character is one primitive with vertex colours: RGB is the painted colour, alpha is a
tint zone (1 skin, .75 top, .5 bottom, .25 hair, 0 accessory) so Godot can recolour
villagers with one material per character. Rest rotations are identity, so animation code
rotates bones about character axes (+x left, +y up, +z forward).

Villager kinds also get a *_lod.glb (about 30 % of the triangles, pyfqmr) for crowds.

Usage:  UV_CACHE_DIR=/tmp/uvc uv run --with numpy --with pyfqmr python scripts/godot/make-characters.py
"""
import gzip
import json
import math
import os
import struct
import sys
import urllib.error
import urllib.request

import numpy as np

MPFB = "https://raw.githubusercontent.com/makehumancommunity/mpfb2/master/src/mpfb/data/"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
CACHE = os.environ.get("MH_CACHE", os.path.normpath(os.path.join(ROOT, "..", ".tools", "mh")))
OUT = os.path.join(ROOT, "godot", "assets", "characters")
SA = {"caucasian": 0.42, "african": 0.33, "asian": 0.25}  # South Asian look


def srgb(h):
    h = h.lstrip("#")
    c = np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def fetch(rel):
    path = os.path.join(CACHE, rel.replace("/", "__"))
    if not os.path.exists(path):
        os.makedirs(CACHE, exist_ok=True)
        try:
            with urllib.request.urlopen(MPFB + rel) as r:
                data = r.read()
        except urllib.error.HTTPError:
            data = b""
        with open(path, "wb") as f:
            f.write(data)
    with open(path, "rb") as f:
        return f.read()


def load_obj():
    V, groups, g = [], {}, None
    for line in fetch("3dobjs/base.obj").decode().splitlines():
        if line.startswith("v "):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("g "):
            g = line.split()[1]
            groups.setdefault(g, [])
        elif line.startswith("f "):
            groups[g].append([int(p.split("/")[0]) - 1 for p in line.split()[1:]])
    return np.array(V), {k: np.array(v) for k, v in groups.items()}


_tc = {}


def target(rel):
    if rel in _tc:
        return _tc[rel]
    raw = fetch("targets/" + rel + ".target.gz")
    t = None
    if raw:
        idx, off = [], []
        for line in gzip.decompress(raw).decode().splitlines():
            p = line.split()
            if len(p) == 4 and not line.startswith("#"):
                idx.append(int(p[0]))
                off.append([float(p[1]), float(p[2]), float(p[3])])
        if idx:
            t = (np.array(idx), np.array(off))
    _tc[rel] = t
    return t


def morph(base, spec):
    V = base.copy()
    G = {"male": spec["g"], "female": 1.0 - spec["g"]}

    def add(rel, w):
        if w > 1e-4:
            t = target(rel)
            if t is not None:
                V[t[0]] += t[1] * w

    h = spec.get("height", 0.0)
    for g, gw in G.items():
        for a, aw in spec["age"].items():
            for m, mw in spec.get("muscle", {"averagemuscle": 1}).items():
                for wt, ww in spec.get("weight", {"averageweight": 1}).items():
                    w = gw * aw * mw * ww
                    add(f"macrodetails/universal-{g}-{a}-{m}-{wt}", w)
                    if h:
                        add(f"macrodetails/height/{g}-{a}-{m}-{wt}-{'max' if h > 0 else 'min'}height", w * abs(h))
            for r, rw in spec.get("race", SA).items():
                add(f"macrodetails/{r}-{g}-{a}", gw * aw * rw)
    return V


def normals(V, tris):
    N = np.zeros_like(V)
    a, b, c = V[tris[:, 0]], V[tris[:, 1]], V[tris[:, 2]]
    fn = np.cross(b - a, c - a)
    for i in range(3):
        np.add.at(N, tris[:, i], fn)
    return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)


def quads_to_tris(q):
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


class Rig:
    def __init__(self):
        self.rig = json.loads(fetch("rigs/standard/rig.game_engine.json"))
        self.wts = json.loads(fetch("rigs/standard/weights.game_engine.json"))["weights"]
        order, seen = [], set()

        def visit(b):
            if b in seen:
                return
            p = self.rig[b].get("parent") or ""
            if p:
                visit(p)
            seen.add(b)
            order.append(b)

        for b in self.rig:
            visit(b)
        self.bones = order
        self.index = {b: i for i, b in enumerate(order)}

    def influences(self, nverts):
        inf = [[] for _ in range(nverts)]
        for b, lst in self.wts.items():
            bi = self.index[b]
            for v, w in lst:
                if v < nverts:
                    inf[v].append((w, bi))
        J = np.zeros((nverts, 4), dtype=np.int64)
        W = np.zeros((nverts, 4))
        for v, l in enumerate(inf):
            l.sort(reverse=True)
            l = l[:4]
            s = sum(w for w, _ in l) or 1.0
            for k, (w, bi) in enumerate(l):
                J[v, k], W[v, k] = bi, w / s
            if not l:
                J[v, 0], W[v, 0] = self.index["pelvis"], 1.0
        return J, W


class Builder:
    """Accumulates the output mesh: positions, normals, colours (RGBA), 4 joints, 4 weights."""

    def __init__(self):
        self.P, self.N, self.C, self.J, self.W, self.T = [], [], [], [], [], []
        self.n = 0

    def add(self, P, N, C, J, W, tris):
        self.P.append(P)
        self.N.append(N)
        self.C.append(C)
        self.J.append(J)
        self.W.append(W)
        self.T.append(tris + self.n)
        self.n += len(P)

    def arrays(self):
        return [np.concatenate(x) for x in (self.P, self.N, self.C, self.J, self.W, self.T)]


def compact(P, tris):
    used = np.unique(tris)
    remap = -np.ones(len(P), dtype=np.int64)
    remap[used] = np.arange(len(used))
    return used, remap[tris]


def tube(y_top, y_bot, ref_P, ref_mask, margin, flare, seg=40, ring=0.04, zone=0.5, pattern=None, base_col=None, fold=0.035):
    """Cloth tube (lungi, panjabi skirt, sari) fitted around the body between two heights."""
    ys = np.arange(y_top, y_bot - 1e-6, -ring)
    if ys[-1] > y_bot + 0.005:
        ys = np.append(ys, y_bot)
    rings = []
    rp = ref_P[ref_mask]
    for y in ys:
        sel = rp[np.abs(rp[:, 1] - y) < 0.03]
        if len(sel) < 8:
            sel = rp[np.argsort(np.abs(rp[:, 1] - y))[:40]]
        cx, cz = (sel[:, 0].max() + sel[:, 0].min()) / 2, (sel[:, 2].max() + sel[:, 2].min()) / 2
        rx, rz = (sel[:, 0].max() - sel[:, 0].min()) / 2, (sel[:, 2].max() - sel[:, 2].min()) / 2
        rings.append([cx, cz, rx, rz])
    rings = np.array(rings)
    for k in range(2, 4):  # keep the tube from pinching in at the crotch and knees
        rings[:, k] = np.maximum.accumulate(rings[:, k])
    for _ in range(3):
        rings[1:-1] = (rings[:-2] + rings[1:-1] * 2 + rings[2:]) / 4
    P, C, H = [], [], []
    for i, y in enumerate(ys):
        h = (y_top - y) / max(1e-6, (y_top - y_bot))
        cx, cz, rx, rz = rings[i]
        for s in range(seg + 1):
            th = 2 * math.pi * s / seg
            f = 1.0 + fold * (0.3 + h) * (math.sin(th * 9 + 1.3) + 0.4 * math.sin(th * 17 + 0.4))
            r_x = (rx + margin + flare * h) * f
            r_z = (rz + margin + flare * h * 1.1) * f
            P.append([cx + math.sin(th) * r_x, y, cz + math.cos(th) * r_z])
            shade = 1.0 - 0.12 * max(0.0, -math.sin(th * 9 + 1.3)) * (0.3 + h)
            col = base_col.copy() if base_col is not None else np.ones(3)
            if pattern is not None:
                col = col * pattern(th, y)
            C.append(np.append(col * shade, zone))
            H.append(h)
    P = np.array(P)
    tris = []
    w = seg + 1
    for i in range(len(ys) - 1):
        for s in range(seg):
            a, b, c, d = i * w + s, i * w + s + 1, (i + 1) * w + s + 1, (i + 1) * w + s
            tris += [[a, c, b], [a, d, c]]
    return P, np.array(C), np.array(H), np.array(tris)


def tube_weights(P, H, rig, top_bone="pelvis", lower=("thigh", "calf")):
    """Pelvis at the waist, then each side follows its thigh and calf toward the hem."""
    J = np.zeros((len(P), 4), dtype=np.int64)
    W = np.zeros((len(P), 4))
    side_l = smooth(-0.05, 0.05, P[:, 0])
    a = smooth(0.05, 0.55, H)
    b = 0.6 * smooth(0.55, 1.0, H) if lower[1] else np.zeros(len(P))
    for i in range(len(P)):
        ws = {
            rig.index[top_bone]: 1 - a[i],
            rig.index[lower[0] + "_l"]: a[i] * (1 - b[i]) * side_l[i],
            rig.index[lower[0] + "_r"]: a[i] * (1 - b[i]) * (1 - side_l[i]),
        }
        if lower[1]:
            ws[rig.index[lower[1] + "_l"]] = a[i] * b[i] * side_l[i]
            ws[rig.index[lower[1] + "_r"]] = a[i] * b[i] * (1 - side_l[i])
        top = sorted(((w, bi) for bi, w in ws.items()), reverse=True)[:4]
        s = sum(w for w, _ in top) or 1
        for k, (w, bi) in enumerate(top):
            J[i, k], W[i, k] = bi, w / s
    return J, W


def build(name, spec, base, groups, rig, Jinf, Winf):
    V = morph(base, spec) * 0.1
    joints = {g: V[np.unique(f.ravel())].mean(axis=0) for g, f in groups.items() if g.startswith("joint-")}
    ground = joints["joint-ground"][1]
    V[:, 1] -= ground
    for k in joints:
        joints[k] = joints[k] - np.array([0, ground, 0])
    heads = {}
    for b in rig.bones:
        cube = rig.rig[b]["head"].get("cube_name")
        heads[b] = joints[cube] if cube in joints else np.zeros(3)
    body_q = groups["body"]
    body_t = quads_to_tris(body_q)
    N = normals(V, body_t)
    dom = Jinf[:, 0]
    bi = rig.index
    B = lambda *names: np.isin(dom, [bi[n] for n in names])
    y = V[:, 1]
    eyeL, eyeR = joints["joint-l-eye"], joints["joint-r-eye"]
    eye_y = (eyeL[1] + eyeR[1]) / 2
    mouth, jaw, neck = joints["joint-mouth"], joints["joint-jaw"], joints["joint-neck"]
    hip_y = heads["thigh_l"][1]
    knee_y = heads["calf_l"][1]
    ankle_y = heads["foot_l"][1]
    neck_y = heads["neck_01"][1]
    wrist = {s: heads["hand_" + s] for s in "lr"}
    elbow = {s: heads["lowerarm_" + s] for s in "lr"}

    skin = srgb(spec["skin"])
    hair = srgb(spec.get("hair", "1a120d"))
    C = np.tile(np.append(skin, 1.0), (len(V), 1))
    head_mask = B("head", "neck_01")
    # facial landmarks measured on the morphed mesh (joints sit inside the skull)
    ut = V[np.unique(groups["helper-upper-teeth"].ravel())]
    lt = V[np.unique(groups["helper-lower-teeth"].ravel())]
    mouth_y = (ut[:, 1].min() + lt[:, 1].max()) / 2
    mid = head_mask & (np.abs(V[:, 0]) < 0.006)
    mouth_z = V[mid & (np.abs(y - mouth_y) < 0.006), 2].max()
    nose_sel = mid & (y < eye_y - 0.015) & (y > mouth_y + 0.01)
    nose_tip = V[nose_sel][np.argmax(V[nose_sel, 2])]
    nose_base_y = nose_tip[1] - 0.012
    chin_y = mouth_y - 0.045
    fr = head_mask & (N[:, 2] > 0.15)
    mix = lambda m, col, k=1.0: C.__setitem__((slice(None), slice(0, 3)), C[:, :3] * (1 - (m * k)[:, None]) + col * (m * k)[:, None])
    for e in (eyeL, eyeR):
        d = np.linalg.norm((V - e) * [1, 1.35, 1], axis=1)
        C[:, :3] *= (1 - 0.07 * (1 - smooth(0.012, 0.026, d)))[:, None]
        bx = (V[:, 0] - e[0]) / 0.024
        arch = e[1] + 0.02 - 0.004 * bx * bx
        brow = (1 - smooth(0.0018, 0.0042, np.abs(y - arch))) * (1 - smooth(0.75, 1.0, np.abs(bx))) * (V[:, 2] > e[2]) * head_mask
        mix(brow, hair, 0.85)
    lip = (1 - smooth(0.7, 1.0, np.linalg.norm((V - [0, mouth_y, mouth_z]) / [0.025, 0.0095, 0.03], axis=1))) * fr
    mix(lip, skin * np.array([0.92, 0.72, 0.70]), 0.75)
    beard = spec.get("beard", 0.0)
    if spec.get("mustache", 0) > 0:
        m = spec["mustache"]
        mu = (1 - smooth(0.022 + 0.006 * m, 0.03 + 0.007 * m, np.abs(V[:, 0]))) * smooth(mouth_y + 0.002, mouth_y + 0.006, y) * (1 - smooth(nose_base_y - 0.004, nose_base_y, y)) * fr
        mix(mu, hair, 0.95)
        C[mu > 0.6, 3] = 0.25
    if beard > 0:
        side = smooth(0.02, 0.06, np.abs(V[:, 0]))
        top = mouth_y - 0.004 + side * (eye_y - 0.035 - mouth_y)
        bd = (1 - smooth(top - 0.004, top + 0.004, y)) * smooth(chin_y - 0.03, chin_y - 0.01, y) * head_mask * (1 - lip)
        bd *= (V[:, 2] > neck[2] - 0.03)
        mix(bd, hair, min(1.0, beard))
        if beard > 0.5:
            C[bd > 0.6, 3] = 0.25
    # scalp and fringe
    back = smooth(0.0, -0.07, V[:, 2] - eyeL[2])
    line = eye_y + 0.05 - 0.035 * back
    hs = smooth(line - 0.004, line + 0.004, y) * head_mask * (1 - smooth(-0.005, 0.02, (eye_y - 0.02) - y) * (1 - back))
    if spec.get("bald", False):
        hs *= 1 - smooth(eye_y + 0.06, eye_y + 0.075, y)
    mix(hs, hair, 0.97)
    hl = hs > 0.5
    C[hl, 3] = 0.25
    # sandals
    if spec.get("sandals", True):
        foot = B("foot_l", "foot_r", "ball_l", "ball_r")
        strap = foot & (y < 0.022)
        strap |= foot & (np.abs(V[:, 2] - (heads["ball_l"][2] - 0.01)) < 0.012) & (y < 0.05)
        C[strap, :3] = srgb("3b2a1e")

    outfit = spec["outfit"]
    top_col, bot_col = srgb(spec.get("top", "f2efe6")), srgb(spec.get("bottom", "ffffff"))
    near_wrist = lambda s, d: np.linalg.norm(V - wrist[s], axis=1) < d
    arm_l, arm_r = B("upperarm_l", "lowerarm_l"), B("upperarm_r", "lowerarm_r")
    torso = B("pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r") & (y < neck_y - 0.005)
    legs = B("thigh_l", "thigh_r", "calf_l", "calf_r")
    full_sleeve = (arm_l & ~near_wrist("l", 0.045)) | (arm_r & ~near_wrist("r", 0.045))
    half_sleeve = B("upperarm_l", "upperarm_r") & ~(np.minimum(np.linalg.norm(V - elbow["l"], axis=1), np.linalg.norm(V - elbow["r"], axis=1)) < 0.09)
    short_sleeve = B("upperarm_l", "upperarm_r") & (np.minimum(np.linalg.norm(V - heads["upperarm_l"], axis=1), np.linalg.norm(V - heads["upperarm_r"], axis=1)) < 0.13)
    shells = []  # (mask, offset, zone, colour, fold)
    tubes = []  # (y_top, y_bot, margin, flare, zone, colour, pattern, bones)
    hide = np.zeros(len(V), dtype=bool)
    leg_cover = lambda y_bot: (B("pelvis") | legs) & (y > y_bot)
    plaid = None
    if spec.get("plaid"):
        pa = spec["plaid"]

        def plaid(th, yy, pa=pa):
            u = (th / (2 * math.pi) * pa * 9.0) % 1.0
            v = (yy / 0.11) % 1.0
            band = (0.55 if u < 0.18 else 1.0) * (0.62 if v < 0.18 else 1.0)
            fine = 0.85 if (abs(u - 0.6) < 0.05 or abs(v - 0.6) < 0.05) else 1.0
            return np.ones(3) * band * fine
    if outfit in ("panjabi", "shirt_lungi", "genji_lungi", "police", "kid", "kameez", "sari"):
        sleeve = {"panjabi": full_sleeve, "shirt_lungi": half_sleeve, "genji_lungi": np.zeros(len(V), bool), "police": full_sleeve,
                  "kid": short_sleeve, "kameez": half_sleeve | full_sleeve & B("lowerarm_l", "lowerarm_r") & ~(np.minimum(np.linalg.norm(V - wrist["l"], axis=1), np.linalg.norm(V - wrist["r"], axis=1)) < 0.11),
                  "sari": short_sleeve}[outfit]
        top_mask = torso | sleeve
        if outfit == "genji_lungi":
            top_mask = torso & ~(np.minimum(np.linalg.norm(V - heads["upperarm_l"], axis=1), np.linalg.norm(V - heads["upperarm_r"], axis=1)) < 0.075)
        if outfit == "sari":
            top_mask = top_mask & (y > heads["spine_02"][1] - 0.01)
        shells.append((top_mask, 0.010 if outfit != "kid" else 0.007, 0.75, top_col, 1.0))
        hide |= top_mask
    if outfit in ("panjabi", "shirt_lungi", "genji_lungi"):
        waist = heads["spine_01"][1] + 0.02
        tubes.append((waist, ankle_y + 0.035, 0.018, 0.0, 0.5, bot_col, plaid, ("thigh", "calf")))
        hide |= leg_cover(ankle_y + 0.05)
        if outfit == "panjabi":
            tubes.append((hip_y + 0.07, knee_y - 0.02, 0.03, 0.012, 0.75, top_col, None, ("thigh", None)))
        elif outfit == "shirt_lungi":
            tubes.append((waist + 0.03, hip_y - 0.01, 0.03, 0.01, 0.75, top_col, None, ("thigh", None)))
    if outfit == "police":
        pants = leg_cover(ankle_y + 0.045)
        shells.append((pants, 0.012, 0.5, bot_col, 0.6))
        hide |= pants
        tubes.append((heads["spine_01"][1] + 0.03, hip_y + 0.02, 0.026, 0.0, 0.75, top_col, None, ("thigh", None)))
    if outfit == "kid":
        shorts = (B("pelvis") | B("thigh_l", "thigh_r")) & (y > knee_y + 0.06)
        shells.append((shorts, 0.012, 0.5, bot_col, 0.5))
        hide |= shorts
    if outfit == "kameez":
        tubes.append((hip_y + 0.06, knee_y - 0.02, 0.04, 0.03, 0.75, top_col, None, ("thigh", None)))
        salwar = leg_cover(ankle_y + 0.04)
        shells.append((salwar, 0.016, 0.5, bot_col, 0.8))
        hide |= salwar
    if outfit == "sari":
        tubes.append((heads["spine_01"][1] + 0.04, 0.03, 0.03, 0.035, 0.5, bot_col, None, ("thigh", "calf")))
        hide |= leg_cover(0.06)
        midriff = torso & (y <= heads["spine_02"][1] - 0.01) & (y > heads["spine_01"][1])
        pallu = torso & (np.abs((V[:, 0] - 0.02) + 0.55 * (y - heads["spine_02"][1])) < 0.07) & (y > hip_y)
        shells.append((pallu, 0.016, 0.5, bot_col * 0.92, 0.8))
        shells.append((midriff & ~pallu, 0.002, 1.0, skin * 0.98, 0.0))
        hide |= pallu

    # hair volume and caps
    if not spec.get("bald", False):
        vol = spec.get("hair_volume", 0.008)
        shells.append((hl & (y > eye_y + 0.055), vol, 0.25, hair, 0.0))
    if spec.get("tupi"):
        cap = head_mask & (y > eye_y + 0.075 + 0.02 * smooth(0.0, -0.1, V[:, 2] - eyeL[2]))
        shells.append((cap, 0.012, 1.0, srgb("f4f1ea"), 0.0))
    if spec.get("police_cap"):
        cap = head_mask & (y > eye_y + 0.05)
        shells.append((cap, 0.016, 0.0, srgb("2b3a55"), 0.0))
    if spec.get("ghomta"):
        cap = head_mask & (((y > eye_y + 0.03) & (V[:, 2] < eyeL[2] + 0.005)) | ((V[:, 2] < eyeL[2] - 0.05) & (y > neck_y)))
        shells.append((cap, 0.02, 0.5, bot_col * 0.95, 0.0))

    out = Builder()
    # body (minus covered parts)
    keep_q = body_q[~np.all(hide[body_q], axis=1)]
    bt = quads_to_tris(keep_q)
    used, bt2 = compact(V, bt)
    out.add(V[used], N[used], C[used], Jinf[used], Winf[used], bt2)
    # eyes
    eye_start = out.n
    for grp, e in (("helper-l-eye", eyeL), ("helper-r-eye", eyeR)):
        eq = groups[grp]
        et = quads_to_tris(eq)
        used, et2 = compact(V, et)
        P = V[used]
        centre = P.mean(axis=0)
        d = P - centre
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        col = np.tile(np.append(srgb("e9e3d8"), 1.0), (len(P), 1))
        col[d[:, 2] > 0.90, :3] = srgb("4a2c1a")
        col[d[:, 2] > 0.975, :3] = srgb("0b0806")
        en = normals(P, et2)
        ej = np.zeros((len(P), 4), dtype=np.int64)
        ej[:, 0] = rig.index["head"]
        ew = np.zeros((len(P), 4))
        ew[:, 0] = 1
        out.add(P, en, col, ej, ew, et2)
    out.eye_range = (eye_start, out.n)
    # shells (cloth copies of covered skin, pushed out along the normal)
    rng = np.random.default_rng(7)
    for mask, off, zone, col, fold in shells:
        q = body_q[np.all(mask[body_q], axis=1)]
        if len(q) == 0:
            continue
        t = quads_to_tris(q)
        used, t2 = compact(V, t)
        P = V[used].copy()
        n = N[used]
        wav = np.sin(P[:, 0] * 90 + P[:, 2] * 40) * np.sin(P[:, 1] * 55) if fold else np.zeros(len(P))
        P += n * (off + 0.004 * fold * wav)[:, None]
        cc = np.tile(np.append(col, zone), (len(P), 1))
        cc[:, :3] *= (1 - 0.09 * fold * np.clip(-wav, 0, 1))[:, None]
        if zone == 0.25:
            P += n * (rng.random(len(P)) * 0.003)[:, None]
        out.add(P, normals(P, t2), cc, Jinf[used], Winf[used], t2)
    # tubes (lungi, panjabi skirt, sari)
    out.keep_ranges = [out.eye_range]
    for y_top, y_bot, margin, flare, zone, col, pat, bones in tubes:
        t0 = out.n
        ref = (B("pelvis", "thigh_l", "thigh_r", "calf_l", "calf_r", "spine_01")) & (y < y_top + 0.05)
        P, CC, H, T = tube(y_top, y_bot, V, ref, margin, flare, zone=zone, pattern=pat, base_col=col)
        tj, tw = tube_weights(P, H, rig, "pelvis", bones)
        out.add(P, normals(P, T), CC, tj, tw, T)
        out.keep_ranges.append((t0, out.n))
    # accessories
    if spec.get("sunglasses"):
        for e in (eyeL, eyeR):
            P, T = ellipsoid(e + [0, 0.002, 0.016], [0.02, 0.013, 0.005])
            out.add(P, normals(P, T), np.tile([0.02, 0.02, 0.025, 1.0], (len(P), 1)), *head_bind(len(P), rig), T)
    if spec.get("chain"):
        P, T = torus(heads["neck_01"] + [0, -0.035, 0.012], 0.07, 0.006)
        out.add(P, normals(P, T), np.tile(np.append(srgb("e0b040"), 1.0), (len(P), 1)), *bone_bind(len(P), rig, "spine_03"), T)
    neck_base = heads["neck_01"] + np.array([0, -0.012, -0.004])
    if outfit in ("panjabi", "shirt_lungi", "police", "kameez", "kid"):
        P, T = ring(neck_base + np.array([0, -0.008, 0.004]), np.array([0, 1, 0.32]), 0.066, 0.013, seg=32, sides=8)
        out.add(P, normals(P, T), np.tile(np.append(top_col * 0.96, 0.75), (len(P), 1)), *bone_bind(len(P), rig, "spine_03"), T)
    if outfit in ("panjabi", "police", "kameez"):
        for s in "lr":
            axis = heads["hand_" + s] - heads["lowerarm_" + s]
            c = heads["hand_" + s] - axis / np.linalg.norm(axis) * 0.05
            P, T = ring(c, axis, 0.036, 0.008)
            out.add(P, normals(P, T), np.tile(np.append(top_col * 0.95, 0.75), (len(P), 1)), *bone_bind(len(P), rig, "lowerarm_" + s), T)
    if spec.get("bun"):
        back_head = heads["head"] + np.array([0, 0.11, -0.085])
        P, T = ellipsoid(back_head, [0.045, 0.04, 0.035])
        out.add(P, normals(P, T), np.tile(np.append(hair, 0.25), (len(P), 1)), *head_bind(len(P), rig), T)
    out.side = float(np.sign(heads["upperarm_l"][0]))
    return out, heads


def ellipsoid(c, r, seg=10, rings=6):
    P, T = [], []
    for j in range(rings + 1):
        ph = math.pi * j / rings
        for i in range(seg):
            th = 2 * math.pi * i / seg
            P.append([c[0] + r[0] * math.sin(ph) * math.cos(th), c[1] + r[1] * math.cos(ph), c[2] + r[2] * math.sin(ph) * math.sin(th)])
    for j in range(rings):
        for i in range(seg):
            a, b = j * seg + i, j * seg + (i + 1) % seg
            cc, d = (j + 1) * seg + (i + 1) % seg, (j + 1) * seg + i
            T += [[a, b, cc], [a, cc, d]]
    return np.array(P), np.array(T)


def ring(c, axis, R, r, seg=24, sides=6):
    """Torus around an arbitrary axis (collars, cuffs, scarves)."""
    a = axis / np.linalg.norm(axis)
    u = np.cross(a, [1, 0, 0] if abs(a[0]) < 0.9 else [0, 0, 1])
    u /= np.linalg.norm(u)
    v = np.cross(a, u)
    P, T = [], []
    for i in range(seg):
        t = 2 * math.pi * i / seg
        d = u * math.cos(t) + v * math.sin(t)
        for j in range(sides):
            s = 2 * math.pi * j / sides
            P.append(c + d * (R + r * math.cos(s)) + a * r * math.sin(s))
    for i in range(seg):
        for j in range(sides):
            p0, p1 = i * sides + j, ((i + 1) % seg) * sides + j
            p2, p3 = ((i + 1) % seg) * sides + (j + 1) % sides, i * sides + (j + 1) % sides
            T += [[p0, p1, p2], [p0, p2, p3]]
    P, T = np.array(P), np.array(T)
    n = normals(P, T)
    if np.mean(np.sum(n * (P - c), axis=1)) < 0:
        T = T[:, [0, 2, 1]]
    return P, T


def torus(c, R, r, seg=24, sides=6):
    P, T = [], []
    for i in range(seg):
        u = 2 * math.pi * i / seg
        for j in range(sides):
            v = 2 * math.pi * j / sides
            P.append([c[0] + (R + r * math.cos(v)) * math.sin(u), c[1] + r * math.sin(v), c[2] + (R + r * math.cos(v)) * math.cos(u) * 0.85])
    for i in range(seg):
        for j in range(sides):
            a, b = i * sides + j, ((i + 1) % seg) * sides + j
            cc, d = ((i + 1) % seg) * sides + (j + 1) % sides, i * sides + (j + 1) % sides
            T += [[a, b, cc], [a, cc, d]]
    return np.array(P), np.array(T)


def bone_bind(n, rig, bone):
    j = np.zeros((n, 4), dtype=np.int64)
    j[:, 0] = rig.index[bone]
    w = np.zeros((n, 4))
    w[:, 0] = 1
    return j, w


def head_bind(n, rig):
    return bone_bind(n, rig, "head")


def write_glb(path, name, arrays, rig, heads):
    P, N, C, J, W, T = arrays
    # glTF front faces are counter-clockwise; MakeHuman quads are CCW from outside already.
    Cq = np.clip(np.round(np.concatenate([C[:, :3], C[:, 3:]], axis=1) * 255), 0, 255).astype(np.uint8)
    Wq = np.round(W * 255).astype(np.int64)
    Wq[:, 0] += 255 - Wq.sum(axis=1)
    Wq = np.clip(Wq, 0, 255).astype(np.uint8)
    buf = bytearray()
    views, accs = [], []

    def view(data, target=None):
        while len(buf) % 4:
            buf.append(0)
        v = {"buffer": 0, "byteOffset": len(buf), "byteLength": len(data)}
        if target:
            v["target"] = target
        buf.extend(data)
        views.append(v)
        return len(views) - 1

    def acc(arr, ctype, typ, norm=False, target=None, mm=False):
        a = {"bufferView": view(arr.tobytes(), target), "componentType": ctype, "count": int(len(arr)), "type": typ}
        if norm:
            a["normalized"] = True
        if mm:
            a["min"] = arr.min(axis=0).tolist()
            a["max"] = arr.max(axis=0).tolist()
        accs.append(a)
        return len(accs) - 1

    attrs = {
        "POSITION": acc(P.astype("<f4"), 5126, "VEC3", target=34962, mm=True),
        "NORMAL": acc(N.astype("<f4"), 5126, "VEC3", target=34962),
        "COLOR_0": acc(Cq, 5121, "VEC4", norm=True, target=34962),
        "JOINTS_0": acc(J.astype(np.uint8), 5121, "VEC4", target=34962),
        "WEIGHTS_0": acc(Wq, 5121, "VEC4", norm=True, target=34962),
    }
    big = len(P) > 65535
    idx = acc(T.reshape(-1).astype("<u4" if big else "<u2"), 5125 if big else 5123, "SCALAR", target=34963)
    bones = rig.bones
    ibm = []
    for b in bones:
        h = heads[b]
        m = np.eye(4)
        m[:3, 3] = -h
        ibm.append(m.T.reshape(-1))
    ibm_a = acc(np.array(ibm, dtype="<f4"), 5126, "MAT4")
    nodes = [{"name": name, "children": [1, 2]}, {"name": "Body", "mesh": 0, "skin": 0}]
    base = len(nodes)
    for i, b in enumerate(bones):
        p = rig.rig[b].get("parent") or ""
        t = heads[b] - (heads[p] if p else np.zeros(3))
        nodes.append({"name": b, "translation": [float(x) for x in t]})
    for i, b in enumerate(bones):
        kids = [base + j for j, c in enumerate(bones) if (rig.rig[c].get("parent") or "") == b]
        if kids:
            nodes[base + i]["children"] = kids
    nodes[0]["children"] = [1, base + bones.index("Root")]
    gltf = {
        "asset": {"version": "2.0", "generator": "UP Chairman make-characters (MakeHuman CC0 data)"},
        "scene": 0, "scenes": [{"nodes": [0]}], "nodes": nodes,
        "meshes": [{"name": "Body", "primitives": [{"attributes": attrs, "indices": idx, "material": 0}]}],
        "materials": [{"name": "Character", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.7}}],
        "skins": [{"joints": list(range(base, base + len(bones))), "inverseBindMatrices": ibm_a, "skeleton": base + bones.index("Root")}],
        "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(buf)}],
    }
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((4 - len(js) % 4) % 4)
    while len(buf) % 4:
        buf.append(0)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
        f.write(struct.pack("<II", len(buf), 0x004E4942) + bytes(buf))


YOUNG = {"young": 1.0}
CAST = {
    "rahim": dict(g=1, age={"young": 0.8, "old": 0.2}, muscle={"averagemuscle": 0.75, "maxmuscle": 0.25}, weight={"averageweight": 0.8, "maxweight": 0.2},
                  height=-0.15, skin="a66f4a", hair="17110d", outfit="panjabi", top="f3efe4", bottom="2d5b8c", plaid=1, mustache=1, beard=0.18, gamchha="b8433a"),
    "sumon": dict(g=1, age=YOUNG, muscle={"averagemuscle": 0.4, "maxmuscle": 0.6}, weight={"averageweight": 0.8, "minweight": 0.2}, height=-0.05,
                  skin="8f5c3c", hair="120c09", outfit="genji_lungi", top="efece4", bottom="2f6b3c", plaid=1, beard=0.25, gamchha="c3342b"),
    "mitu": dict(g=0, age=YOUNG, weight={"averageweight": 0.8, "minweight": 0.2}, height=-0.35, skin="b98565", hair="15100c", outfit="kameez",
                 top="d04a6e", bottom="f2e4c4", hair_volume=0.014, bun=True),
    "kalu": dict(g=1, age={"young": 0.6, "old": 0.4}, weight={"averageweight": 0.45, "maxweight": 0.55}, height=-0.1, skin="7a5034", hair="0e0a08",
                 outfit="shirt_lungi", top="1f2a44", bottom="4a2c5a", plaid=1, mustache=2, beard=0.35, sunglasses=True, chain=True),
    "oc": dict(g=1, age={"young": 0.55, "old": 0.45}, weight={"averageweight": 0.6, "maxweight": 0.4}, height=-0.05, skin="9d6b48", hair="1a1410",
               outfit="police", top="c2b07a", bottom="2b3a55", mustache=1.5, police_cap=True, sandals=False),
    "murobbi": dict(g=1, age={"young": 0.2, "old": 0.8}, weight={"averageweight": 0.7, "minweight": 0.3}, height=-0.2, skin="a06c4a", hair="e8e4dc",
                    outfit="panjabi", top="f6f4ee", bottom="e9e6dd", beard=1.0, tupi=True, bald=True),
    "man": dict(g=1, age={"young": 0.7, "old": 0.3}, height=-0.2, weight={"averageweight": 0.85, "minweight": 0.15}, skin="946040", hair="120d0a",
                outfit="shirt_lungi", top="ffffff", bottom="ffffff", plaid=1, mustache=1, beard=0.3),
    "farmer": dict(g=1, age={"young": 0.5, "old": 0.5}, height=-0.3, weight={"minweight": 0.4, "averageweight": 0.6}, muscle={"averagemuscle": 0.6, "maxmuscle": 0.4},
                   skin="85573a", hair="1c1612", outfit="genji_lungi", top="ffffff", bottom="ffffff", plaid=1, beard=0.4, gamchha="2e6b3c"),
    "elder": dict(g=1, age={"young": 0.1, "old": 0.9}, weight={"averageweight": 0.6, "minweight": 0.4}, height=-0.25, skin="9a6646", hair="d9d4ca",
                  outfit="panjabi", top="ffffff", bottom="ffffff", plaid=1, beard=1.0, tupi=True, bald=True),
    "woman": dict(g=0, age={"young": 0.6, "old": 0.4}, weight={"averageweight": 0.75, "maxweight": 0.25}, height=-0.45, skin="ad7a58", hair="120d0a",
                  outfit="sari", top="ffffff", bottom="ffffff", ghomta=True, bun=True),
    "boy": dict(g=1, age={"child": 0.8, "young": 0.2}, skin="a6714c", hair="120d0a", outfit="kid", top="ffffff", bottom="ffffff"),
}


LOD_KINDS = ("man", "farmer", "elder", "woman", "boy")


def decimate(arrays, keep_mask, ratio=0.3):
    """Simplify everything except keep_mask vertices (eyes); transfer attributes by nearest vertex."""
    import pyfqmr
    P, N, C, J, W, T = arrays
    keep_tri = np.all(keep_mask[T], axis=1)
    rest = T[~keep_tri]
    used, rest2 = compact(P, rest)
    s = pyfqmr.Simplify()
    s.setMesh(P[used].astype(np.float64), rest2.astype(np.int32))
    s.simplify_mesh(target_count=int(len(rest2) * ratio), aggressiveness=6, preserve_border=True, verbose=0)
    V2, F2, _ = s.getMesh()
    src = P[used]
    idx = np.empty(len(V2), dtype=np.int64)
    for a in range(0, len(V2), 400):
        d = ((V2[a:a + 400, None, :] - src[None, :, :]) ** 2).sum(-1)
        idx[a:a + 400] = d.argmin(1)
    orig = used[idx]
    out = Builder()
    out.add(V2, normals(V2, F2), C[orig], J[orig], W[orig], F2)
    kt = T[keep_tri]
    if len(kt):
        ku, kt2 = compact(P, kt)
        out.add(P[ku], N[ku], C[ku], J[ku], W[ku], kt2)
    return out.arrays()


def main():
    os.makedirs(OUT, exist_ok=True)
    base, groups = load_obj()
    rig = Rig()
    Jinf, Winf = rig.influences(len(base))
    only = sys.argv[1:]
    report = {}
    for name, spec in CAST.items():
        if only and name not in only:
            continue
        out, heads = build(name, spec, base, groups, rig, Jinf, Winf)
        arrays = out.arrays()
        write_glb(os.path.join(OUT, name + ".glb"), name, arrays, rig, heads)
        if name in LOD_KINDS:
            eye_mask = np.zeros(len(arrays[0]), dtype=bool)
            for a, b in out.keep_ranges:
                eye_mask[a:b] = True
            low = decimate(arrays, eye_mask)
            write_glb(os.path.join(OUT, name + "_lod.glb"), name, low, rig, heads)
            print("  lod", name, len(low[0]), "verts", len(low[5]), "tris", flush=True)
        report[name] = {"verts": int(len(arrays[0])), "tris": int(len(arrays[5])), "height_m": round(float(arrays[0][:, 1].max()), 3), "left_x_sign": out.side}
        print(name, report[name], flush=True)
    with open(os.path.join(OUT, "cast.json"), "w") as f:
        json.dump({"bones": rig.bones, "characters": report, "source": "MakeHuman/MPFB2 CC0 base mesh, targets, game_engine rig and weights"}, f, indent=1)


if __name__ == "__main__":
    main()
