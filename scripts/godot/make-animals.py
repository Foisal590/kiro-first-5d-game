#!/usr/bin/env python3
"""Skinned animals for UP Chairman: deshi zebu bullock (cow), horse and goat.

Each body is a signed distance field of smooth-blended capsules and ellipsoids (hump, dewlap,
long sloping zebu face, horns, ears, hocks, tail switch), meshed with marching cubes,
simplified with meshoptimizer and skinned to a 17-bone quadruped rig (weights from distance to
each bone segment). Vertex colour is linear; alpha is a tint zone: 1 coat, 0.5 second coat
(hump, neck, mane), 0 fixed (muzzle, hooves, horns, eyes). Godot animates the rig in code
(scripts/actors/animal.gd). Model faces +z, +x is the animal's left, origin on the ground.

Usage: UV_CACHE_DIR=/tmp/uvc uv run --with numpy --with scikit-image --with meshoptimizer python scripts/godot/make-animals.py
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_lib import Scene, hexc, to_linear  # noqa: E402

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(ROOT, "godot", "assets", "animals")
VOX = 0.012


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def cap(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    pa, ba = p - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (ra + (rb - ra) * h)


def ell(p, c, r):
    q = (p - np.asarray(c, float)) / np.asarray(r, float)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / np.asarray(r, float), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-6)


def mirror(f):
    """Shape with +x and -x copies (legs, horns, ears)."""
    def g(p):
        q = p.copy()
        q[..., 0] = np.abs(q[..., 0])
        return f(q)
    return g


SPECS = {}


def cow_sdf(p):
    d = cap(p, [0, 1.0, -0.46], [0, 1.0, 0.34], 0.27, 0.29)
    d = smin(d, ell(p, [0, 0.9, -0.05], [0.29, 0.27, 0.56]), 0.08)      # belly
    d = smin(d, ell(p, [0, 1.02, -0.52], [0.24, 0.24, 0.2]), 0.06)      # pin bones / rump
    d = smin(d, ell(p, [0, 1.27, 0.3], [0.12, 0.15, 0.17]), 0.07)       # zebu hump
    d = smin(d, cap(p, [0, 1.06, 0.42], [0, 1.13, 0.78], 0.2, 0.13), 0.07)  # neck
    d = smin(d, ell(p, [0, 0.8, 0.62], [0.045, 0.24, 0.2]), 0.07)       # dewlap
    d = smin(d, cap(p, [0, 1.18, 0.86], [0, 0.98, 1.14], 0.115, 0.08), 0.05)  # long face
    d = smin(d, ell(p, [0, 0.95, 1.16], [0.085, 0.075, 0.07]), 0.03)    # muzzle
    d = smin(d, mirror(lambda q: ell(q, [0.075, 1.19, 0.9], [0.05, 0.05, 0.06]))(p), 0.03)  # brow ridges
    d = smin(d, mirror(lambda q: cap(q, [0.06, 1.25, 0.86], [0.19, 1.38, 0.83], 0.028, 0.012))(p), 0.02)  # horns
    d = smin(d, mirror(lambda q: ell(q, [0.15, 1.15, 0.86], [0.08, 0.025, 0.045]))(p), 0.02)  # ears
    legs = mirror(lambda q: np.minimum(
        smin(smin(cap(q, [0.14, 0.98, 0.36], [0.135, 0.56, 0.38], 0.095, 0.05), cap(q, [0.135, 0.56, 0.38], [0.13, 0.1, 0.39], 0.045, 0.035), 0.03),
             ell(q, [0.13, 0.05, 0.41], [0.045, 0.05, 0.055]), 0.02),
        smin(smin(cap(q, [0.15, 1.0, -0.5], [0.14, 0.55, -0.64], 0.12, 0.05), cap(q, [0.14, 0.55, -0.64], [0.13, 0.1, -0.58], 0.04, 0.035), 0.03),
             ell(q, [0.13, 0.05, -0.56], [0.045, 0.05, 0.055]), 0.02)))
    d = smin(d, legs(p), 0.06)
    d = smin(d, cap(p, [0, 1.06, -0.66], [0, 0.5, -0.76], 0.025, 0.018), 0.03)  # tail
    d = smin(d, ell(p, [0, 0.42, -0.77], [0.035, 0.09, 0.035]), 0.02)   # switch
    return d


def cow_colour(P, coat, coat2, dark):
    C = np.tile(np.append(coat, 1.0), (len(P), 1))
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    # darker hump, neck and shoulders (bulls)
    s = np.clip(1 - np.linalg.norm((P - [0, 1.15, 0.45]) / [0.35, 0.3, 0.38], axis=1), 0, 1)
    s = np.clip(s * 2.2, 0, 1)
    C[:, :3] = C[:, :3] * (1 - s[:, None]) + coat2 * s[:, None]
    C[s > 0.45, 3] = 0.5
    # belly and inner legs lighter, back darker (sun-bleached top, shade below)
    C[:, :3] *= (0.9 + 0.1 * np.clip((1.2 - y) / 0.6, 0, 1))[:, None]
    fix = lambda m, col: (C.__setitem__((m, slice(0, 3)), col), C.__setitem__((m, 3), 0.0))
    fix((z > 1.1) & (y < 1.02), dark)                                   # muzzle
    fix(y < 0.09, hexc("1c1816") * 0.5)                                  # hooves
    fix((np.abs(x) > 0.1) & (y > 1.27) & (z > 0.78) & (z < 0.9), to_linear(hexc("4a3c2c")))  # horns
    fix((y < 0.5) & (z < -0.7) & (np.abs(x) < 0.05), dark)              # tail switch
    for sx in (-1, 1):
        e = np.linalg.norm(P - [sx * 0.092, 1.13, 0.99], axis=1) < 0.018
        fix(e, np.array([0.01, 0.008, 0.006]))
    return C


def horse_sdf(p):
    d = cap(p, [0, 1.05, -0.42], [0, 1.08, 0.36], 0.25, 0.26)
    d = smin(d, ell(p, [0, 0.97, 0.0], [0.25, 0.24, 0.5]), 0.08)
    d = smin(d, ell(p, [0, 1.1, -0.44], [0.24, 0.25, 0.25]), 0.07)      # croup
    d = smin(d, ell(p, [0, 1.02, 0.45], [0.2, 0.28, 0.18]), 0.07)       # chest
    d = smin(d, cap(p, [0, 1.18, 0.46], [0, 1.52, 0.74], 0.17, 0.1), 0.08)   # neck
    d = smin(d, cap(p, [0, 1.58, 0.78], [0, 1.32, 1.04], 0.095, 0.062), 0.05)  # head
    d = smin(d, ell(p, [0, 1.29, 1.05], [0.062, 0.068, 0.07]), 0.03)
    d = smin(d, mirror(lambda q: ell(q, [0.06, 1.5, 0.87], [0.045, 0.06, 0.06]))(p), 0.03)  # cheeks
    d = smin(d, mirror(lambda q: cap(q, [0.045, 1.63, 0.77], [0.055, 1.74, 0.75], 0.022, 0.008))(p), 0.015)  # ears
    d = smin(d, cap(p, [0, 1.33, 0.44], [0, 1.66, 0.73], 0.035, 0.03) - 0.0, 0.04)  # mane ridge
    legs = mirror(lambda q: np.minimum(
        smin(smin(cap(q, [0.12, 0.98, 0.42], [0.12, 0.57, 0.44], 0.075, 0.045), cap(q, [0.12, 0.57, 0.44], [0.12, 0.11, 0.45], 0.034, 0.03), 0.02),
             ell(q, [0.12, 0.05, 0.47], [0.045, 0.05, 0.055]), 0.02),
        smin(smin(cap(q, [0.13, 1.0, -0.48], [0.125, 0.56, -0.62], 0.1, 0.045), cap(q, [0.125, 0.56, -0.62], [0.12, 0.11, -0.55], 0.034, 0.03), 0.02),
             ell(q, [0.12, 0.05, -0.53], [0.045, 0.05, 0.055]), 0.02)))
    d = smin(d, legs(p), 0.05)
    d = smin(d, cap(p, [0, 1.12, -0.66], [0, 0.55, -0.82], 0.045, 0.075), 0.05)  # tail
    return d


def horse_colour(P, coat, coat2, dark):
    C = np.tile(np.append(coat, 1.0), (len(P), 1))
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    C[:, :3] *= (0.88 + 0.12 * np.clip((y - 0.6) / 0.6, 0, 1))[:, None]
    mane = (np.abs(x) < 0.05) & (y > 1.3) & (z > 0.4) & (z < 0.78) & (y > 1.05 + 0.85 * (z - 0.3))
    tail = (z < -0.66) & (y < 1.1)
    lower = y < 0.32
    for m in (mane, tail):
        C[m, :3] = coat2
        C[m, 3] = 0.5
    C[lower, :3] = C[lower, :3] * 0.35 + dark * 0.65
    C[y < 0.08, :3] = hexc("1c1816") * 0.4
    C[y < 0.08, 3] = 0.0
    muz = z > 1.0
    C[muz, :3] = C[muz, :3] * 0.5
    for sx in (-1, 1):
        e = np.linalg.norm(P - [sx * 0.08, 1.5, 0.93], axis=1) < 0.016
        C[e, :3] = 0.01
        C[e, 3] = 0.0
    return C


def goat_sdf(p):
    s = 0.62
    q = p / s
    return cow_sdf_small(q) * s


def cow_sdf_small(p):
    d = cap(p, [0, 1.0, -0.42], [0, 1.0, 0.36], 0.25, 0.25)
    d = smin(d, ell(p, [0, 0.93, -0.03], [0.27, 0.27, 0.5]), 0.08)
    d = smin(d, cap(p, [0, 1.05, 0.4], [0, 1.32, 0.62], 0.13, 0.1), 0.06)
    d = smin(d, cap(p, [0, 1.36, 0.64], [0, 1.2, 0.92], 0.1, 0.06), 0.05)
    d = smin(d, mirror(lambda q: cap(q, [0.05, 1.44, 0.62], [0.12, 1.56, 0.46], 0.026, 0.01))(p), 0.02)
    d = smin(d, mirror(lambda q: ell(q, [0.13, 1.33, 0.66], [0.09, 0.03, 0.045]))(p), 0.02)
    d = smin(d, ell(p, [0, 1.08, 0.9], [0.03, 0.1, 0.03]), 0.03)       # beard
    legs = mirror(lambda q: np.minimum(cap(q, [0.13, 0.95, 0.38], [0.13, 0.05, 0.4], 0.07, 0.035), cap(q, [0.13, 0.95, -0.45], [0.13, 0.05, -0.5], 0.08, 0.035)))
    d = smin(d, legs(p), 0.05)
    d = smin(d, cap(p, [0, 1.1, -0.62], [0, 1.25, -0.72], 0.04, 0.02), 0.03)
    return d


def goat_colour(P, coat, coat2, dark):
    C = np.tile(np.append(coat, 1.0), (len(P), 1))
    y = P[:, 1]
    C[y < 0.04, :3] = 0.02
    C[y < 0.04, 3] = 0
    C[(y > 0.86) & (np.abs(P[:, 0]) > 0.03) & (P[:, 2] < 0.45) & (P[:, 2] > 0.2), 3] = 0.0
    return C


def rig_cow():
    return [
        ("root", None, [0, 0, 0], None),
        ("hips", "root", [0, 1.0, -0.42], [0, 1.0, 0.32]),
        ("chest", "hips", [0, 1.02, 0.32], [0, 1.1, 0.5]),
        ("neck", "chest", [0, 1.1, 0.5], [0, 1.16, 0.84]),
        ("head", "neck", [0, 1.18, 0.86], [0, 0.95, 1.18]),
        ("tail", "hips", [0, 1.06, -0.66], [0, 0.78, -0.72]),
        ("tail2", "tail", [0, 0.78, -0.72], [0, 0.38, -0.78]),
        ("fl_u", "chest", [0.14, 0.96, 0.37], [0.135, 0.56, 0.38]), ("fl_l", "fl_u", [0.135, 0.56, 0.38], [0.13, 0.09, 0.39]), ("fl_h", "fl_l", [0.13, 0.09, 0.39], [0.13, 0.0, 0.42]),
        ("fr_u", "chest", [-0.14, 0.96, 0.37], [-0.135, 0.56, 0.38]), ("fr_l", "fr_u", [-0.135, 0.56, 0.38], [-0.13, 0.09, 0.39]), ("fr_h", "fr_l", [-0.13, 0.09, 0.39], [-0.13, 0.0, 0.42]),
        ("hl_u", "hips", [0.15, 0.98, -0.5], [0.14, 0.55, -0.64]), ("hl_l", "hl_u", [0.14, 0.55, -0.64], [0.13, 0.09, -0.58]), ("hl_h", "hl_l", [0.13, 0.09, -0.58], [0.13, 0.0, -0.55]),
        ("hr_u", "hips", [-0.15, 0.98, -0.5], [-0.14, 0.55, -0.64]), ("hr_l", "hr_u", [-0.14, 0.55, -0.64], [-0.13, 0.09, -0.58]), ("hr_h", "hr_l", [-0.13, 0.09, -0.58], [-0.13, 0.0, -0.55]),
    ]


def rig_horse():
    return [
        ("root", None, [0, 0, 0], None),
        ("hips", "root", [0, 1.06, -0.42], [0, 1.08, 0.34]),
        ("chest", "hips", [0, 1.08, 0.34], [0, 1.2, 0.46]),
        ("neck", "chest", [0, 1.2, 0.46], [0, 1.55, 0.75]),
        ("head", "neck", [0, 1.58, 0.78], [0, 1.3, 1.06]),
        ("tail", "hips", [0, 1.12, -0.66], [0, 0.85, -0.74]),
        ("tail2", "tail", [0, 0.85, -0.74], [0, 0.5, -0.84]),
        ("fl_u", "chest", [0.12, 0.98, 0.42], [0.12, 0.57, 0.44]), ("fl_l", "fl_u", [0.12, 0.57, 0.44], [0.12, 0.1, 0.45]), ("fl_h", "fl_l", [0.12, 0.1, 0.45], [0.12, 0.0, 0.48]),
        ("fr_u", "chest", [-0.12, 0.98, 0.42], [-0.12, 0.57, 0.44]), ("fr_l", "fr_u", [-0.12, 0.57, 0.44], [-0.12, 0.1, 0.45]), ("fr_h", "fr_l", [-0.12, 0.1, 0.45], [-0.12, 0.0, 0.48]),
        ("hl_u", "hips", [0.13, 1.0, -0.48], [0.125, 0.56, -0.62]), ("hl_l", "hl_u", [0.125, 0.56, -0.62], [0.12, 0.1, -0.55]), ("hl_h", "hl_l", [0.12, 0.1, -0.55], [0.12, 0.0, -0.52]),
        ("hr_u", "hips", [-0.13, 1.0, -0.48], [-0.125, 0.56, -0.62]), ("hr_l", "hr_u", [-0.125, 0.56, -0.62], [-0.12, 0.1, -0.55]), ("hr_h", "hr_l", [-0.12, 0.1, -0.55], [-0.12, 0.0, -0.52]),
    ]


def rig_goat():
    s = 0.62
    out = []
    for n, p, h, e in rig_cow():
        out.append((n, p, [c * s for c in h], None if e is None else [c * s for c in e]))
    return out


def weights(P, rig):
    segs = [(i, np.array(h), np.array(e)) for i, (n, p, h, e) in enumerate(rig) if e is not None]
    D = np.zeros((len(P), len(segs)))
    for k, (i, a, b) in enumerate(segs):
        ba = b - a
        h = np.clip(((P - a) @ ba) / (ba @ ba), 0, 1)
        D[:, k] = np.linalg.norm(P - (a + h[:, None] * ba), axis=1)
    # legs only own vertices below the body line, so the belly and back do not swing with a leg
    for k, (i, a, b) in enumerate(segs):
        nm = rig[i][0]
        if nm[:2] in ("fl", "fr", "hl", "hr"):
            top = rig[[r[0] for r in rig].index(nm[:2] + "_u")][2][1]
            D[:, k] += np.where(P[:, 1] > top - 0.08, 0.3, 0.0)
    w = np.exp(-((D - D.min(axis=1, keepdims=True)) / 0.035) ** 2)
    order = np.argsort(-w, axis=1)[:, :4]
    J = np.array([[segs[k][0] for k in row] for row in order])
    W = np.take_along_axis(w, order, axis=1)
    W /= W.sum(axis=1, keepdims=True)
    return J, W


def build(name, sdf, colour, rig, palette, bounds, target_tris):
    from skimage.measure import marching_cubes
    import meshoptimizer as mo
    lo, hi = np.array(bounds[0]), np.array(bounds[1])
    n = np.ceil((hi - lo) / VOX).astype(int) + 1
    xs = [np.linspace(lo[i], lo[i] + VOX * (n[i] - 1), n[i]) for i in range(3)]
    G = np.stack(np.meshgrid(*xs, indexing="ij"), -1)
    vol = np.zeros(n)
    for i in range(0, n[0], 16):
        vol[i:i + 16] = sdf(G[i:i + 16])
    V, F, Nn, _ = marching_cubes(vol, 0.0, spacing=(VOX, VOX, VOX))
    V += lo
    F = F[:, ::-1]
    dest = np.zeros(F.size, dtype=np.uint32)
    cnt = mo.simplify(dest, F.reshape(-1).astype(np.uint32), V.astype(np.float32), target_index_count=target_tris * 3, target_error=0.01)
    F = dest[:cnt].reshape(-1, 3).astype(np.int64)
    used = np.unique(F)
    remap = -np.ones(len(V), np.int64)
    remap[used] = np.arange(len(used))
    V, F = V[used], remap[F]
    N = np.zeros_like(V)
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    fn = np.cross(b - a, c - a)
    for k in range(3):
        np.add.at(N, F[:, k], fn)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    C = colour(V, *palette)
    # soft occlusion: underside and between the legs
    C[:, :3] *= (0.72 + 0.28 * np.clip(N[:, 1] * 0.5 + 0.5, 0, 1) ** 0.6)[:, None]
    J, W = weights(V, rig)
    sc = Scene()
    root = sc.node(name)
    heads = {r[0]: np.array(r[2], float) for r in rig}
    idx = {}
    for bn, parent, h, _ in rig:
        t = heads[bn] - (heads[parent] if parent else 0)
        idx[bn] = sc.node(bn, t, parent=idx[parent] if parent else None)
    sc.nodes[root]["children"] = [idx["root"]]
    joints = [idx[r[0]] for r in rig]
    ibm = []
    for r in rig:
        m = np.eye(4)
        m[:3, 3] = -heads[r[0]]
        ibm.append(m.T.reshape(-1))
    sk = sc.skin(joints, ibm, idx["root"])
    body = sc.node("Body", mesh=sc.mesh("Body", V, N, C, F, J=J, W=W), skin=sk)
    sc.nodes[root]["children"].insert(0, body)
    os.makedirs(OUT, exist_ok=True)
    sc.write(os.path.join(OUT, name + ".glb"), [root])
    return {"verts": int(len(V)), "tris": int(len(F)), "height_m": round(float(V[:, 1].max()), 3), "bones": [r[0] for r in rig]}


def main():
    lin = lambda h: to_linear(hexc(h))
    report = {
        # deshi bullock: white-grey coat, darker hump and neck, black muzzle
        "cow": build("cow", cow_sdf, cow_colour, rig_cow(), (np.ones(3) * 0.92, lin("8e8a84"), lin("2a2624")), ([-0.45, -0.02, -0.95], [0.45, 1.5, 1.32]), 5200),
        "horse": build("horse", horse_sdf, horse_colour, rig_horse(), (np.ones(3) * 0.9, lin("1c1410"), lin("2a1d14")), ([-0.4, -0.02, -0.95], [0.4, 1.82, 1.2]), 5200),
        "goat": build("goat", goat_sdf, goat_colour, rig_goat(), (np.ones(3) * 0.9, lin("2a2624"), lin("2a2624")), ([-0.3, -0.02, -0.55], [0.3, 1.0, 0.68]), 2600),
    }
    with open(os.path.join(OUT, "animals.json"), "w") as f:
        json.dump(report, f, indent=1)
    for k, v in report.items():
        print(k, v["verts"], "verts", v["tris"], "tris", v["height_m"], "m")


if __name__ == "__main__":
    main()
