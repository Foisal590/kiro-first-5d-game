#!/usr/bin/env python3
"""Realistic vehicles for UP Chairman as glTF: roadster cycle, Dhaka cycle rickshaw, CNG auto
rickshaw, miking pickup van, 100cc motorbike, country boat (nouka), push cart (thela),
bullock cart (gorur gari) and horse cart (tomtom).

Each .glb holds a Body mesh, wheel pivots (W0, W1 ...) at hub centres, an optional steering
pivot (Fork, holding its front wheel), pedal crank (Crank) and oar (Oar). vehicles.json lists
wheel radii, rider anchors (seat, feet, hands, pedal geometry) and draught animals, so
scripts/actors/vehicle.gd needs no hard-coded geometry. Colours are sRGB with the world
shader's material id in alpha (see props_lib). Model faces +z, +x is left, origin on ground.

Usage: UV_CACHE_DIR=/tmp/uvc uv run --with numpy python scripts/godot/make-vehicles.py
"""
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from props_lib import (METAL, PAINT, PLAIN, THATCH, TIN, WOOD, Mesh, Scene, hexc, moto_wheel, rot,  # noqa: E402
                       spoke_wheel, static_mesh, wooden_wheel)

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(ROOT, "godot", "assets", "vehicles")

BLACK = hexc("1b1b1c")
TYRE = hexc("202020")
STEEL = hexc("a7adb3")
CHROME = hexc("d8dde2")
RUST = hexc("6e4a32")
WOODC = hexc("9a7048")
BAMBOO = hexc("d6b878")
ROPE = hexc("b89a68")


def loft(m, sections, col, a=PAINT, nu=28, cap=True, y_min=None):
    """Superellipse cross-sections (z, y_centre, half_w, half_h, exponent) swept along z."""
    rings = []
    for z, yc, hw, hh, e in sections:
        ring = []
        for i in range(nu):
            t = 2 * math.pi * i / nu
            c, s = math.cos(t), math.sin(t)
            x = hw * math.copysign(abs(c) ** (2 / e), c)
            y = yc + hh * math.copysign(abs(s) ** (2 / e), s)
            if y_min is not None:
                y = max(y, y_min)
            ring.append([x, y, z])
        rings.append(ring)
    R = np.array(rings)
    f = lambda u, v: R[min(int(round(v * (len(R) - 1))), len(R) - 1), int(round(u * nu)) % nu]
    m.grid(f, nu, len(R) - 1, col, a)
    if cap:
        for idx, sgn in ((0, -1), (len(R) - 1, 1)):
            c = R[idx].mean(axis=0)
            P = [c] + list(R[idx])
            N = [[0, 0, sgn]] * len(P)
            T = [[0, 1 + (k + 1) % nu, 1 + k] if sgn > 0 else [0, 1 + k, 1 + (k + 1) % nu] for k in range(nu)]
            m.add(P, N, np.append(col, a), T)
    return m


def curve_strip(m, centre, r, a0, a1, width, thick, col, mat=PAINT, seg=16):
    """Mudguard: curved band around x axis (wheel arch) from angle a0 to a1."""
    def f(u, v):
        th = a0 + (a1 - a0) * u
        rr = r + thick * (v - 0.5) * 0 
        x = (v - 0.5) * width
        return np.array(centre) + np.array([x, math.sin(th) * r, math.cos(th) * r])
    m.grid(f, seg, 2, col, mat, double=True)
    return m


class V:
    def __init__(self, name):
        self.name = name
        self.sc = Scene()
        self.root = self.sc.node(name)
        self.body = Mesh()
        self.meta = {"wheels": [], "anchors": {}, "animals": []}

    def wheel(self, mesh, centre, r, parent=None, parent_origin=np.zeros(3)):
        i = len(self.meta["wheels"])
        nm = "W%d" % i
        node = self.sc.node(nm, np.array(centre) - parent_origin, parent=self.root if parent is None else parent)
        static_mesh(self.sc, nm + "_mesh", mesh, node)
        self.meta["wheels"].append({"node": nm if parent is None else "Fork/" + nm, "r": r})
        return node

    def pivot(self, name, at, mesh):
        node = self.sc.node(name, at, parent=self.root)
        static_mesh(self.sc, name + "_mesh", mesh, node)
        self.meta[name.lower()] = name
        return node

    def save(self):
        static_mesh(self.sc, "Body", self.body, self.root)
        os.makedirs(OUT, exist_ok=True)
        self.sc.write(os.path.join(OUT, self.name + ".glb"), [self.root])
        return self.meta


def anchors(meta, **kw):
    for k, v in kw.items():
        meta["anchors"][k] = [float(x) for x in v] if hasattr(v, "__len__") else float(v)


# ---------------------------------------------------------------- cycle

def saddle(m, c, col):
    loft(m, [(c[2] - 0.13, c[1], 0.02, 0.02, 2), (c[2] - 0.1, c[1] + 0.01, 0.09, 0.035, 2.5), (c[2] + 0.02, c[1] + 0.01, 0.075, 0.03, 2.5),
             (c[2] + 0.12, c[1], 0.028, 0.022, 2), (c[2] + 0.15, c[1] - 0.005, 0.012, 0.012, 2)], col, PLAIN, 16)
    for s in (-1, 1):
        m.tube([c + [s * 0.05, -0.02, -0.09], c + [s * 0.055, -0.05, -0.1], c + [s * 0.05, -0.08, -0.09]], 0.008, CHROME, METAL, 6)


def crank_mesh(r, px):
    k = Mesh()
    k.lathe([(0.02, -0.004), (0.095, -0.004), (0.095, 0.004), (0.02, 0.004)], np.array([-0.05, 0, 0]), [1, 0, 0], STEEL, METAL, 28)
    for i in range(32):  # chainring teeth
        th = 2 * math.pi * i / 32
        k.box([-0.05, math.sin(th) * 0.1, math.cos(th) * 0.1], [0.006, 0.01, 0.01], STEEL, METAL)
    k.lathe([(0.012, -0.07), (0.018, -0.07), (0.018, 0.07), (0.012, 0.07)], np.zeros(3), [1, 0, 0], STEEL, METAL, 10)
    for s in (-1, 1):
        end = np.array([s * px * 0.8, 0, r * s])
        k.tube([np.array([s * 0.07, 0, 0]), end], [0.013, 0.01], CHROME, METAL, 6)
        k.box(end + [s * 0.05, 0, 0], [0.095, 0.022, 0.06], BLACK, PLAIN)
        k.box(end + [s * 0.05, 0, 0], [0.1, 0.008, 0.066], STEEL * 0.6, METAL)
    return k


def cycle():
    v = V("cycle")
    b = v.body
    frame = hexc("15171c")
    rear, front = np.array([0, 0.34, -0.52]), np.array([0, 0.34, 0.55])
    bb, st, ht_top, ht_bot = np.array([0, 0.3, 0.02]), np.array([0, 0.86, -0.19]), np.array([0, 0.86, 0.37]), np.array([0, 0.71, 0.42])
    for p, q, r in ((bb, st + [0, 0.04, -0.016], 0.016), (st, ht_top, 0.014), (bb, ht_bot, 0.017), (ht_bot, ht_top + [0, 0.06, -0.015], 0.019)):
        b.rod(p, q, r, frame, PAINT, 10)
    for s in (-1, 1):
        b.rod(bb + [s * 0.035, 0, 0], rear + [s * 0.055, 0, 0], 0.01, frame, PAINT, 8)
        b.rod(st + [s * 0.02, -0.03, 0], rear + [s * 0.055, 0, 0], 0.009, frame, PAINT, 8)
        b.rod(rear + [s * 0.065, 0.04, -0.02], np.array([s * 0.07, 0.62, -0.4]), 0.006, CHROME, METAL, 6)  # carrier struts
    # rear carrier
    for x in (-0.07, -0.025, 0.025, 0.07):
        b.rod([x, 0.63, -0.33], [x, 0.63, -0.82], 0.006, CHROME, METAL, 5)
    b.rod([-0.08, 0.63, -0.33], [0.08, 0.63, -0.33], 0.006, CHROME, METAL, 5)
    b.rod([-0.08, 0.63, -0.82], [0.08, 0.63, -0.82], 0.006, CHROME, METAL, 5)
    # chain guard and chain
    loft(b, [(0.12, 0.31, 0.012, 0.11, 3), (-0.1, 0.33, 0.012, 0.085, 3), (-0.4, 0.34, 0.012, 0.045, 3), (-0.5, 0.34, 0.01, 0.03, 3)], frame, PAINT, 12)
    # seat post + saddle
    b.rod(st, st + [0, 0.08, -0.03], 0.012, CHROME, METAL, 8)
    saddle(b, st + np.array([0, 0.1, -0.01]), hexc("3a2418"))
    # mudguards
    curve_strip(b, rear, 0.37, math.radians(95), math.radians(250), 0.06, 0, frame)
    # kickstand, rear reflector, dynamo lamp bracket
    b.rod(bb + [0.04, 0, -0.08], bb + [0.11, -0.28, -0.2], 0.008, STEEL, METAL, 6)
    b.box([0, 0.6, -0.84], [0.06, 0.03, 0.012], hexc("c42020"), PAINT)
    v.wheel(spoke_wheel(0.34, 0.028, 36, TYRE, CHROME, STEEL), rear, 0.34)
    # fork (pivot at head tube top)
    f = Mesh()
    hub = front - ht_top
    for s in (-1, 1):
        f.tube([np.array([s * 0.035, -0.05, 0.01]), np.array([s * 0.04, -0.3, 0.07]), hub + [s * 0.05, 0.02, 0.02], hub + [s * 0.05, 0, 0]], 0.011, frame, PAINT, 8)
    f.rod([0, -0.06, 0.01], [0, 0.1, -0.02], 0.013, CHROME, METAL, 8)
    # upright roadster handlebar sweeping back
    hb = [np.array([x, 0.12 + 0.02 * abs(x) / 0.3, -0.02 - 0.18 * (abs(x) / 0.3) ** 2]) for x in np.linspace(-0.3, 0.3, 13)]
    f.tube(hb, 0.011, CHROME, METAL, 8)
    for s in (-1, 1):
        f.rod(hb[0 if s < 0 else -1], hb[0 if s < 0 else -1] + [s * 0.1, 0, -0.01], 0.016, hexc("2a2a2a"), PLAIN, 8)
    f.lathe([(0.0, 0), (0.03, 0.005), (0.032, 0.02), (0.0, 0.025)], np.array([-0.12, 0.13, -0.03]), [0, 1, 0], CHROME, METAL, 12)  # bell
    f.lathe([(0.0, 0.0), (0.045, 0.01), (0.05, 0.05), (0.0, 0.055)], np.array([0, -0.02, 0.09]), [0, 0, 1], CHROME, METAL, 14)  # lamp
    f.ellipsoid([0, -0.02, 0.146], [0.042, 0.042, 0.005], hexc("fff4c8"), PLAIN, 12, 4)
    curve_strip(f, hub, 0.37, math.radians(-20), math.radians(110), 0.055, 0, frame)
    fork = v.pivot("Fork", ht_top, f)
    v.wheel(spoke_wheel(0.34, 0.028, 36, TYRE, CHROME, STEEL), front, 0.34, fork, ht_top)
    v.pivot("Crank", bb, crank_mesh(0.17, 0.13))
    grip_l = np.array([0.38, 0.135, -0.19])
    anchors(v.meta, seat=st + [0, 0.13, -0.02], bb=bb, crank_r=0.17, pedal_x=0.13, grip_l=grip_l, grip_r=grip_l * [-1, 1, 1], fork=ht_top)
    v.meta.update(r=0.7, shadow=[0.9, 1.9])
    return v.save()


# ---------------------------------------------------------------- rickshaw

def rickshaw():
    v = V("rickshaw")
    b = v.body
    frame = hexc("1e2a44")
    art = [hexc("d8342c"), hexc("f0b62c"), hexc("2a9a5a"), hexc("2a6ad8"), hexc("e24a9a")]
    axle_z = -0.35
    # main frame from rear axle to head tube
    b.rod([-0.6, 0.36, axle_z], [0.6, 0.36, axle_z], 0.02, STEEL, METAL, 8)
    b.tube([np.array([0, 0.4, -0.15]), np.array([0, 0.42, 0.35]), np.array([0, 0.44, 0.75]), np.array([0, 0.75, 0.93])], 0.03, frame, PAINT, 10)
    b.rod([0, 0.42, 0.45], [0, 0.93, 0.38], 0.026, frame, PAINT, 10)
    b.rod([0, 0.36, 0.72], [0, 0.42, 0.45], 0.02, frame, PAINT, 8)
    # passenger box: seat, painted back panel, footboard
    loft(b, [(-0.72, 0.72, 0.62, 0.12, 6), (-0.05, 0.72, 0.6, 0.12, 6)], hexc("a8202e"), PAINT, 24)
    loft(b, [(-0.68, 0.86, 0.58, 0.05, 3), (-0.1, 0.86, 0.56, 0.06, 3)], hexc("7a1424"), PLAIN, 20)  # cushion
    b.box([0, 1.07, -0.7], [1.12, 0.42, 0.05], hexc("a8202e"), PAINT)
    for i, c in enumerate(art):
        b.box([-0.44 + i * 0.22, 1.07, -0.67], [0.18, 0.3, 0.012], c, PAINT)
        b.box([-0.44 + i * 0.22, 0.72, -0.02], [0.18, 0.16, 0.012], art[(i + 2) % 5], PAINT)
    b.box([0, 0.5, 0.18], [0.9, 0.03, 0.38], hexc("3a3a3a"), TIN)  # footboard
    for s in (-1, 1):
        b.rod([s * 0.45, 0.5, 0.0], [s * 0.42, 0.62, -0.05], 0.012, CHROME, METAL, 6)
    # folding hood: ribs + vinyl skin, coloured fringe
    def hood(u, vv):
        th = math.pi * (0.05 + 0.9 * u)
        return np.array([(vv - 0.5) * 1.14, 0.9 + math.sin(th) * 0.75, -0.38 - math.cos(th) * 0.55])
    b.grid(hood, 12, 6, hexc("25408e"), PAINT, double=True)
    for i in range(5):
        th = math.pi * (0.05 + 0.9 * i / 4)
        b.tube([np.array([x, 0.9 + math.sin(th) * 0.76, -0.38 - math.cos(th) * 0.56]) for x in np.linspace(-0.58, 0.58, 2)], 0.012, CHROME, METAL, 6)
    for s in (-1, 1):
        b.tube([np.array([s * 0.58, 0.9 + math.sin(math.pi * (0.05 + 0.9 * t)) * 0.76, -0.38 - math.cos(math.pi * (0.05 + 0.9 * t)) * 0.56]) for t in np.linspace(0, 1, 10)], 0.014, CHROME, METAL, 6)
        b.rod([s * 0.58, 0.9, -0.38 - 0.52], [s * 0.6, 0.78, -0.62], 0.012, CHROME, METAL, 6)
    for i in range(18):
        x = -0.55 + i * 0.065
        b.box([x, 0.92 + 0.75 * math.sin(math.pi * 0.95), 0.12], [0.05, 0.07, 0.01], art[i % 5], PAINT)
    # mudguards over rear wheels, chain
    for s in (-1, 1):
        curve_strip(b, [s * 0.6, 0.36, axle_z], 0.4, math.radians(-10), math.radians(200), 0.08, 0, frame)
    b.tube([np.array([0.08, 0.38, 0.72]), np.array([0.08, 0.37, 0.2]), np.array([0.08, 0.36, axle_z])], 0.006, hexc("3a3a3a"), METAL, 4)
    saddle(b, np.array([0, 1.0, 0.36]), hexc("2b1a12"))
    b.rod([0, 0.93, 0.38], [0, 0.98, 0.37], 0.012, CHROME, METAL, 6)
    for s in (-1, 1):
        v.wheel(spoke_wheel(0.36, 0.03, 36, TYRE, CHROME, STEEL), [s * 0.62, 0.36, axle_z], 0.36)
    head = np.array([0, 0.98, 0.98])
    f = Mesh()
    hub = np.array([0, 0.34, 1.06]) - head
    for s in (-1, 1):
        f.tube([np.array([s * 0.035, -0.1, 0.0]), np.array([s * 0.045, -0.4, 0.04]), hub + [s * 0.05, 0, 0]], 0.012, frame, PAINT, 8)
    f.rod([0, -0.12, 0], [0, 0.1, -0.03], 0.014, CHROME, METAL, 8)
    hb = [np.array([x, 0.1, -0.03 - 0.16 * (abs(x) / 0.32) ** 2]) for x in np.linspace(-0.32, 0.32, 13)]
    f.tube(hb, 0.012, CHROME, METAL, 8)
    for s in (-1, 1):
        f.rod(hb[0 if s < 0 else -1], hb[0 if s < 0 else -1] + [s * 0.1, 0, 0], 0.017, hexc("2a2a2a"), PLAIN, 8)
    f.lathe([(0.0, 0), (0.03, 0.005), (0.032, 0.02), (0.0, 0.025)], np.array([0.15, 0.11, -0.04]), [0, 1, 0], CHROME, METAL, 12)
    curve_strip(f, hub, 0.39, math.radians(-20), math.radians(110), 0.06, 0, frame)
    for i in range(3):  # tassels hanging from the handlebar
        f.rod([-0.12 + i * 0.12, 0.08, -0.02], [-0.12 + i * 0.12, -0.08, 0.0], 0.008, art[i], PAINT, 4)
    fork = v.pivot("Fork", head, f)
    v.wheel(spoke_wheel(0.34, 0.03, 36, TYRE, CHROME, STEEL), [0, 0.34, 1.06], 0.34, fork, head)
    bbp = np.array([0, 0.4, 0.72])
    v.pivot("Crank", bbp, crank_mesh(0.16, 0.14))
    gl = np.array([0.42, 0.1, -0.2])
    anchors(v.meta, seat=[0, 1.1, 0.35], bb=bbp, crank_r=0.16, pedal_x=0.14, grip_l=gl, grip_r=gl * [-1, 1, 1], fork=head,
            passenger=[0, 0.86, -0.4])
    v.meta.update(r=1.1, shadow=[1.5, 2.4])
    return v.save()


# ---------------------------------------------------------------- CNG

def cng():
    v = V("cng")
    b = v.body
    green = hexc("1f7a45")
    # body tub: rounded nose over the front wheel, widening to the rear bench
    loft(b, [(1.3, 0.62, 0.05, 0.1, 2.2), (1.22, 0.66, 0.3, 0.26, 2.4), (1.0, 0.7, 0.5, 0.34, 3), (0.5, 0.66, 0.62, 0.32, 4),
             (-0.2, 0.66, 0.68, 0.32, 5), (-0.95, 0.66, 0.68, 0.32, 5), (-1.15, 0.7, 0.62, 0.3, 4)], green, PAINT, 32, y_min=0.38)
    # windscreen frame and glass
    b.grid(lambda u, vv: np.array([(u - 0.5) * 1.0, 0.98 + vv * 0.5, 1.02 - vv * 0.12]), 4, 2, hexc("9fb6c2"), METAL, double=True)
    b.tube([np.array([x, y, z]) for x, y, z in ((-0.52, 0.96, 1.03), (-0.5, 1.5, 0.9), (0.5, 1.5, 0.9), (0.52, 0.96, 1.03))], 0.025, BLACK, PAINT, 6, caps=False)
    # roof: green canvas-metal shell
    loft(b, [(0.95, 1.55, 0.6, 0.05, 6), (0.5, 1.6, 0.7, 0.07, 6), (-0.9, 1.6, 0.72, 0.07, 6), (-1.18, 1.52, 0.66, 0.06, 6)], green * 0.92, PAINT, 24)
    # pillars + steel grill doors (Dhaka CNGs are caged)
    for s in (-1, 1):
        for z in (0.88, 0.35, -1.1):
            b.rod([s * 0.66, 0.9, z], [s * 0.68, 1.56, z * 0.98], 0.028, BLACK, PAINT, 6)
        for i in range(7):
            z = 0.32 - i * 0.2
            b.rod([s * 0.69, 0.95, z], [s * 0.71, 1.52, z], 0.008, STEEL, METAL, 4)
        for y in (0.98, 1.24, 1.5):
            b.rod([s * 0.7, y, 0.34], [s * 0.7, y, -0.92], 0.009, STEEL, METAL, 4)
    # rear bench, driver seat, dashboard, headlights, tail lamps, number plate, spare wheel
    b.box([0, 0.92, -0.75], [1.2, 0.14, 0.5], hexc("2a1d18"), PLAIN)
    b.box([0, 1.2, -1.02], [1.2, 0.45, 0.1], hexc("2a1d18"), PLAIN)
    b.box([0, 0.96, 0.32], [0.42, 0.12, 0.36], hexc("1a1a1a"), PLAIN)
    b.box([0, 1.0, 0.92], [0.9, 0.08, 0.16], hexc("202020"), PLAIN)
    for s in (-1, 1):
        b.lathe([(0, 0), (0.06, 0.01), (0.065, 0.05), (0, 0.055)], np.array([s * 0.22, 0.86, 1.18]), [0, 0.2, 1], CHROME, METAL, 12)
        b.ellipsoid([s * 0.22, 0.87, 1.235], [0.055, 0.055, 0.008], hexc("fff2c0"), PLAIN, 10, 3)
        b.box([s * 0.55, 0.78, -1.18], [0.12, 0.08, 0.03], hexc("d02020"), PAINT)
        b.box([s * 0.7, 0.55, -0.5], [0.04, 0.05, 1.2], BLACK, PAINT)
    b.box([0, 0.66, -1.2], [0.34, 0.12, 0.01], hexc("f2f2f2"), PAINT)
    b.box([0, 0.66, 1.23], [0.3, 0.1, 0.01], hexc("f2f2f2"), PAINT)
    b.lathe([(0.2, -0.05), (0.2, 0.05)], np.array([0, 1.0, -1.22]), [0, 0, 1], TYRE, PLAIN, 16)
    loft(b, [(0.2, 0.3, 0.1, 0.06, 3), (-0.6, 0.3, 0.12, 0.08, 3)], hexc("2a2a2a"), METAL, 10)  # engine under the bench
    b.rod([0.2, 0.28, -0.7], [0.3, 0.25, -1.15], 0.025, STEEL, METAL, 8)
    for s in (-1, 1):
        curve_strip(b, [s * 0.62, 0.26, -0.5], 0.32, math.radians(-15), math.radians(195), 0.16, 0, green * 0.8)
        v.wheel(moto_wheel(0.26, 0.11, TYRE, STEEL), [s * 0.62, 0.26, -0.5], 0.26)
    head = np.array([0, 1.02, 0.9])
    f = Mesh()
    f.rod([0, 0, 0], [0, -0.62, 0.22], 0.03, BLACK, PAINT, 8)
    hb = [np.array([x, 0.04, -0.04 * (x / 0.32) ** 2]) for x in np.linspace(-0.33, 0.33, 9)]
    f.tube(hb, 0.014, CHROME, METAL, 8)
    for s in (-1, 1):
        f.rod(hb[0 if s < 0 else -1], hb[0 if s < 0 else -1] + [s * 0.11, 0, 0], 0.019, hexc("262626"), PLAIN, 8)
    fork = v.pivot("Fork", head, f)
    v.wheel(moto_wheel(0.26, 0.11, TYRE, STEEL), [0, 0.26, 1.15], 0.26, fork, head)
    gl = np.array([0.38, 0.04, 0.0])
    anchors(v.meta, seat=[0, 1.06, 0.32], foot_l=[0.15, 0.5, 0.8], foot_r=[-0.15, 0.5, 0.8], grip_l=gl, grip_r=gl * [-1, 1, 1], fork=head,
            passenger=[0, 1.0, -0.72])
    v.meta.update(r=1.3, shadow=[1.6, 2.9])
    return v.save()


# ---------------------------------------------------------------- miking van

def van():
    v = V("van")
    b = v.body
    white = hexc("e9e6dc")
    # small pickup (Tata Ace style): cab over the front axle, open bed with a loudspeaker frame
    loft(b, [(1.75, 0.95, 0.08, 0.35, 3), (1.7, 1.05, 0.78, 0.55, 5), (1.3, 1.2, 0.82, 0.72, 6), (0.75, 1.22, 0.82, 0.74, 7), (0.7, 1.2, 0.8, 0.72, 7)], white, PAINT, 32, y_min=0.45)
    b.grid(lambda u, vv: np.array([(u - 0.5) * 1.42, 1.38 + vv * 0.42, 1.66 - vv * 0.28]), 4, 2, hexc("8ea6b4"), METAL, double=True)  # windscreen
    for s in (-1, 1):
        b.grid(lambda u, vv, s=s: np.array([s * 0.83, 1.35 + vv * 0.42, 1.45 - u * 0.6]), 3, 2, hexc("8ea6b4"), METAL, double=True)
    b.box([0, 0.62, -0.55], [1.66, 0.16, 2.5], hexc("3a3a3a"), METAL)   # chassis
    b.box([0, 0.78, -0.55], [1.62, 0.06, 2.45], hexc("7a5a3a"), WOOD)   # bed floor
    for s in (-1, 1):
        b.box([s * 0.8, 0.98, -0.55], [0.04, 0.38, 2.45], white * 0.95, PAINT)
        b.box([s * 0.82, 1.02, -0.55], [0.02, 0.2, 2.2], hexc("c42a2a"), PAINT)   # campaign banner
    b.box([0, 0.98, -1.78], [1.62, 0.38, 0.04], white * 0.95, PAINT)
    # loudspeaker frame + four horn speakers
    b.rod([-0.6, 0.8, 0.5], [-0.6, 2.1, 0.5], 0.03, STEEL, METAL, 6)
    b.rod([0.6, 0.8, 0.5], [0.6, 2.1, 0.5], 0.03, STEEL, METAL, 6)
    b.rod([-0.62, 2.1, 0.5], [0.62, 2.1, 0.5], 0.03, STEEL, METAL, 6)
    for x, a in ((-0.45, 0.35), (-0.15, 0.1), (0.15, -0.1), (0.45, -0.35)):
        d = np.array([math.sin(a), 0.05, math.cos(a) * (1 if x < 0 or True else -1)])
        for sgn in (1, -1):
            dd = d * [1, 1, sgn]
            b.lathe([(0.04, 0), (0.06, 0.12), (0.12, 0.3), (0.2, 0.42), (0.19, 0.42)], np.array([x, 2.1, 0.5]) + dd * 0.05, dd, STEEL * 0.9, METAL, 14)
    # poster board on the bed
    b.box([0, 1.55, -0.6], [1.4, 0.8, 0.04], hexc("f3ecd8"), PAINT)
    b.box([0, 1.85, -0.59], [1.4, 0.18, 0.02], hexc("c42a2a"), PAINT)
    b.box([0, 1.4, -0.585], [0.5, 0.45, 0.01], hexc("2f6b3c"), PAINT)
    for s in (-1, 1):
        b.lathe([(0, 0), (0.08, 0.01), (0.09, 0.05), (0, 0.06)], np.array([s * 0.55, 0.88, 1.7]), [0, 0, 1], CHROME, METAL, 12)
        b.ellipsoid([s * 0.55, 0.88, 1.765], [0.075, 0.075, 0.008], hexc("fff2c0"), PLAIN, 10, 3)
        b.box([s * 0.7, 0.8, -1.81], [0.16, 0.1, 0.03], hexc("d02020"), PAINT)
        b.box([s * 0.86, 1.5, 1.35], [0.08, 0.1, 0.03], BLACK, PAINT)  # mirrors
    b.box([0, 0.66, 1.76], [1.5, 0.12, 0.06], hexc("2a2a2a"), PAINT)   # bumper
    b.box([0, 0.66, 1.79], [0.34, 0.11, 0.01], hexc("f2f2f2"), PAINT)
    for x in (-0.78, 0.78):
        for z in (-1.2, 1.2):
            curve_strip(b, [x, 0.33, z], 0.38, math.radians(-10), math.radians(190), 0.22, 0, white * 0.9)
            v.wheel(moto_wheel(0.33, 0.17, TYRE, STEEL, 6), [x, 0.33, z], 0.33)
    head = np.array([-0.38, 1.28, 1.32])
    f = Mesh()
    f.tube([np.array([math.cos(t) * 0.18, math.sin(t) * 0.18, 0]) for t in np.linspace(0, 2 * math.pi, 25)], 0.018, hexc("202020"), PLAIN, 6, caps=False)
    f.rod([0, 0, 0], [0, -0.22, 0.25], 0.03, hexc("202020"), PLAIN, 8)
    for t in (0.5, 2.6, 4.7):
        f.rod([0, 0, 0], [math.cos(t) * 0.18, math.sin(t) * 0.18, 0], 0.012, hexc("202020"), PLAIN, 5)
    v.pivot("Fork", head, f)
    b.box([-0.38, 1.0, 0.9], [0.5, 0.1, 0.45], hexc("3a3a3a"), PLAIN)
    b.box([0.38, 1.0, 0.9], [0.5, 0.1, 0.45], hexc("3a3a3a"), PLAIN)
    anchors(v.meta, seat=[-0.38, 1.12, 0.86], foot_l=[-0.26, 0.55, 1.45], foot_r=[-0.5, 0.55, 1.45], grip_l=[0.17, 0.03, 0], grip_r=[-0.17, 0.03, 0],
            fork=head, wheel_tilt=-0.45)
    v.meta.update(r=1.8, shadow=[2.0, 4.0])
    return v.save()


# ---------------------------------------------------------------- motorbike

def bike():
    v = V("bike")
    b = v.body
    red = hexc("b01826")
    rear = np.array([0, 0.31, -0.65])
    # double cradle frame, engine, tank, seat, side panels, exhaust
    b.tube([np.array([0, 0.88, 0.48]), np.array([0, 0.8, 0.2]), np.array([0, 0.75, -0.25]), np.array([0, 0.72, -0.55])], 0.025, BLACK, PAINT, 8)
    b.tube([np.array([0, 0.8, 0.46]), np.array([0, 0.45, 0.32]), np.array([0, 0.28, 0.05]), np.array([0, 0.3, -0.22])], 0.022, BLACK, PAINT, 8)
    loft(b, [(0.44, 0.88, 0.05, 0.05, 2), (0.36, 0.9, 0.15, 0.1, 2.5), (0.1, 0.88, 0.17, 0.11, 2.5), (-0.08, 0.84, 0.12, 0.08, 2.5), (-0.13, 0.82, 0.04, 0.03, 2)],
         red, PAINT, 24)   # fuel tank
    b.box([0.0, 0.88, 0.25], [0.012, 0.05, 0.2], hexc("f0f0f0"), PAINT)
    loft(b, [(-0.1, 0.86, 0.1, 0.04, 3), (-0.3, 0.86, 0.13, 0.05, 3.5), (-0.62, 0.86, 0.12, 0.04, 3.5), (-0.7, 0.84, 0.06, 0.03, 3)], hexc("141414"), PLAIN, 20)  # seat
    loft(b, [(0.2, 0.42, 0.13, 0.13, 5), (-0.2, 0.42, 0.13, 0.14, 5)], hexc("3a3c40"), METAL, 20)  # crankcase
    b.lathe([(0.05, 0), (0.09, 0.02), (0.09, 0.2), (0.06, 0.22)], np.array([0, 0.5, 0.2]), [0, 0.8, 0.6], hexc("8a8d92"), METAL, 14)  # cylinder
    for i in range(6):
        b.lathe([(0.09, 0), (0.12, 0.005), (0.12, 0.012), (0.09, 0.017)], np.array([0, 0.5, 0.2]) + np.array([0, 0.8, 0.6]) * (0.03 + i * 0.03), [0, 0.8, 0.6], hexc("9a9da2"), METAL, 14)
    b.tube([np.array([-0.05, 0.62, 0.32]), np.array([-0.12, 0.35, 0.35]), np.array([-0.16, 0.28, 0.1]), np.array([-0.17, 0.32, -0.45]), np.array([-0.17, 0.38, -0.72])],
           [0.022, 0.024, 0.026, 0.045, 0.05], CHROME, METAL, 10)
    b.lathe([(0.0, 0), (0.05, 0.0), (0.05, 0.02), (0.0, 0.02)], np.array([-0.17, 0.38, -0.72]), [0, 0.1, -1], hexc("111111"), PLAIN, 10)
    for s in (-1, 1):
        b.box([s * 0.13, 0.68, -0.2], [0.02, 0.15, 0.24], red, PAINT)   # side panels
        b.rod([s * 0.1, 0.7, -0.45], rear + [s * 0.08, 0.02, 0], 0.016, BLACK, PAINT, 6)   # swingarm shocks
        b.rod([s * 0.09, 0.3, -0.15], rear + [s * 0.08, 0, 0], 0.02, BLACK, PAINT, 6)
        b.rod([s * 0.2, 0.34, 0.05], [s * 0.09, 0.34, 0.08], 0.012, STEEL, METAL, 5)   # footpegs
        b.box([s * 0.22, 0.34, 0.05], [0.07, 0.022, 0.03], hexc("202020"), PLAIN)
        b.rod([s * 0.2, 0.42, -0.35], [s * 0.1, 0.5, -0.35], 0.01, STEEL, METAL, 5)   # pillion pegs
    b.rod([0.1, 0.78, -0.72], [-0.1, 0.78, -0.72], 0.015, CHROME, METAL, 6)   # grab rail
    curve_strip(b, rear, 0.34, math.radians(110), math.radians(235), 0.13, 0, red)
    b.box([0, 0.66, -0.98], [0.16, 0.1, 0.01], hexc("f2f2f2"), PAINT)
    b.box([0, 0.75, -0.93], [0.1, 0.05, 0.04], hexc("d82020"), PAINT)
    v.wheel(moto_wheel(0.31, 0.1, TYRE, STEEL), rear, 0.31)
    head = np.array([0, 0.93, 0.5])
    f = Mesh()
    hub = np.array([0, 0.31, 0.68]) - head
    for s in (-1, 1):
        f.rod([s * 0.08, 0.04, 0.0], [s * 0.08, -0.3, 0.07], 0.022, BLACK, PAINT, 8)
        f.rod([s * 0.08, -0.3, 0.07], hub + [s * 0.08, 0, 0], 0.016, CHROME, METAL, 8)
    f.box([0, 0.03, 0.02], [0.2, 0.03, 0.06], CHROME, METAL)
    f.lathe([(0.0, 0), (0.09, 0.01), (0.095, 0.08), (0.0, 0.085)], np.array([0, -0.02, 0.08]), [0, 0, 1], CHROME, METAL, 16)
    f.ellipsoid([0, -0.02, 0.166], [0.085, 0.085, 0.01], hexc("fff2c0"), PLAIN, 12, 3)
    for s in (-1, 1):
        f.lathe([(0, 0), (0.03, 0), (0.03, 0.03), (0, 0.03)], np.array([s * 0.14, -0.02, 0.07]), [0, 0, 1], hexc("f0a020"), PAINT, 8)
        f.tube([np.array([s * 0.06, 0.1, -0.02]), np.array([s * 0.22, 0.12, -0.06]), np.array([s * 0.36, 0.14, -0.08])], 0.012, CHROME, METAL, 8)
        f.rod([s * 0.3, 0.14, -0.08], [s * 0.42, 0.14, -0.09], 0.02, hexc("1a1a1a"), PLAIN, 8)
        f.rod([s * 0.2, 0.12, -0.06], [s * 0.24, 0.32, -0.1], 0.006, CHROME, METAL, 4)
        f.ellipsoid([s * 0.25, 0.34, -0.1], [0.045, 0.03, 0.008], hexc("202020"), METAL, 8, 4)
    f.rod([0, 0.04, 0], [0, 0.11, -0.02], 0.02, BLACK, PAINT, 8)
    curve_strip(f, hub, 0.34, math.radians(-15), math.radians(100), 0.12, 0, red)
    fork = v.pivot("Fork", head, f)
    v.wheel(moto_wheel(0.31, 0.09, TYRE, STEEL), [0, 0.31, 0.68], 0.31, fork, head)
    gl = np.array([0.37, 0.14, -0.085])
    anchors(v.meta, seat=[0, 0.92, -0.3], foot_l=[0.22, 0.38, 0.05], foot_r=[-0.22, 0.38, 0.05], grip_l=gl, grip_r=gl * [-1, 1, 1], fork=head,
            passenger=[0, 0.94, -0.6])
    v.meta.update(r=0.8, shadow=[0.9, 2.0])
    return v.save()


# ---------------------------------------------------------------- nouka

def nouka():
    v = V("nouka")
    b = v.body
    tar = hexc("3a2a1c")
    secs = []
    for i in range(21):
        t = i / 20.0
        z = -2.7 + 5.4 * t
        w = 0.8 * math.sin(math.pi * t) ** 0.8 + 0.03
        y = 0.38 + 0.55 * abs(2 * t - 1) ** 3
        secs.append((z, (y - 0.32) / 2 + 0.0, w, (y + 0.32) / 2, 3.2))
    # hull: superellipse sections, tarred wood, upper strakes lighter
    rings = []
    for z, yc, w, hh, e in secs:
        ring = []
        for k in range(13):
            a = math.pi * (k / 12.0)
            x = w * math.cos(a)
            y = yc - hh * abs(math.sin(a)) ** (2 / e) + 0.0
            ring.append([x, y, z])
        rings.append(ring)
    R = np.array(rings)
    top = R[:, :, 1].max()
    col = lambda P: np.concatenate([np.where((P[:, 1:2] > 0.25), hexc("6b4a2e"), tar) * (0.9 + 0.1 * np.sin(P[:, 1:2] * 60)), np.full((len(P), 1), WOOD)], 1)
    b.grid(lambda u, vv: R[int(round(vv * 20)), int(round(u * 12))], 12, 20, col, WOOD, double=True)
    for side in (-1, 1):   # gunwale
        b.tube([np.array([side * (w + 0.01), 0.38 + 0.55 * abs(2 * (i / 20) - 1) ** 3 - 0.02, z]) for i, (z, yc, w, hh, e) in enumerate(secs)], 0.03, hexc("5a3a22"), WOOD, 6)
    for i in range(3, 18, 2):   # thwarts and ribs
        z, yc, w, hh, e = secs[i]
        b.box([0, 0.33, z], [w * 1.9, 0.035, 0.12], hexc("7a5434"), WOOD)
    b.box([0, 0.05, 0], [0.9, 0.03, 3.8], hexc("5a3e26"), WOOD)   # floor boards
    # chhoi: curved bamboo mat shelter amidships
    def chhoi(u, vv):
        th = math.pi * u
        return np.array([-0.7 * math.cos(th), 0.35 + 0.72 * math.sin(th), 0.7 - 1.3 * vv])
    b.grid(chhoi, 10, 4, hexc("b48a4a"), THATCH, double=True)
    for i in range(5):
        zz = 0.7 - 1.3 * i / 4
        b.tube([np.array([-0.71 * math.cos(math.pi * t), 0.35 + 0.73 * math.sin(math.pi * t), zz]) for t in np.linspace(0, 1, 9)], 0.012, BAMBOO, WOOD, 5, caps=False)
    b.rod([0, 0.1, 1.6], [0.02, 1.8, 1.7], 0.025, BAMBOO, WOOD, 6)   # lagi pole
    oar = Mesh()
    oar.rod([0, 0, 0], [-0.35, 0.75, 0.55], 0.03, WOODC, WOOD, 6)
    oar.rod([0, 0, 0], [0.25, -0.9, -0.55], 0.028, WOODC, WOOD, 6)
    oar.box([0.3, -1.08, -0.66], [0.04, 0.4, 0.2], WOODC, WOOD, rot([1, 0, 0], 0.5))
    v.pivot("Oar", [0.58, 0.55, -2.05], oar)
    anchors(v.meta, seat=[0, 1.25, -1.62])
    v.meta.update(r=1.5, shadow=None)
    return v.save()


# ---------------------------------------------------------------- thela

def thela():
    v = V("thela")
    b = v.body
    b.box([0, 0.68, 0.25], [1.25, 0.06, 2.0], hexc("8a5a34"), WOOD)
    for x in np.linspace(-0.55, 0.55, 5):
        b.box([x, 0.64, 0.25], [0.06, 0.05, 2.0], hexc("6a4428"), WOOD)
    for s in (-1, 1):
        b.rod([s * 0.45, 0.66, -0.75], [s * 0.45, 0.88, -1.55], 0.035, hexc("6a4428"), WOOD, 8)
        b.rod([s * 0.62, 0.72, -0.7], [s * 0.62, 0.9, 1.2], 0.02, hexc("6a4428"), WOOD, 6)
        for z in np.linspace(-0.6, 1.1, 5):
            b.rod([s * 0.62, 0.7, z], [s * 0.62, 0.9, z], 0.018, hexc("6a4428"), WOOD, 5)
        b.box([s * 0.35, 0.5, 0.2], [0.05, 0.3, 0.08], RUST, METAL)
    b.rod([-0.6, 0.37, 0.2], [0.6, 0.37, 0.2], 0.025, RUST, METAL, 8)
    b.rod([0, 0.66, 1.2], [0, 0.0, 1.35], 0.03, RUST, METAL, 6)   # front prop leg
    loads = [(hexc("d8b24a"), [-0.35, 0.86, 0.5]), (hexc("e0c27a"), [0.05, 0.86, 0.5]), (hexc("7aa03a"), [0.35, 0.86, 0.2]), (hexc("c99a3a"), [-0.2, 0.86, -0.1])]
    for c, p in loads:   # jute sacks and banana bunches
        b.ellipsoid(p, [0.22, 0.16, 0.3], c, THATCH, 10, 6)
    for s in (-1, 1):
        v.wheel(wooden_wheel(0.36, 0.06, 10, hexc("7a5030"), hexc("3a3a3a")), [s * 0.7, 0.36, 0.2], 0.36)
    anchors(v.meta, walk=[0, 0, -2.0], hand_l=[0.45, 0.88, -1.55], hand_r=[-0.45, 0.88, -1.55])
    v.meta.update(r=1.1, shadow=[1.4, 2.4])
    return v.save()


# ---------------------------------------------------------------- bullock cart

def gorur():
    v = V("gorur")
    b = v.body
    wood = hexc("9a7650")
    axle_z = -0.35
    # two long shafts meet at the pole; the bed rests on them over the axle
    for s in (-1, 1):
        b.tube([np.array([s * 0.52, 0.98, -1.55]), np.array([s * 0.5, 1.0, 0.6]), np.array([s * 0.2, 1.05, 1.55]), np.array([s * 0.03, 1.12, 2.55])], 0.05, wood, WOOD, 8)
    b.rod([-0.78, 0.7, axle_z], [0.78, 0.7, axle_z], 0.06, hexc("5a3a22"), WOOD, 8)
    for s in (-1, 1):
        b.box([s * 0.5, 0.86, axle_z], [0.12, 0.3, 0.2], hexc("5a3a22"), WOOD)
    # slatted bamboo bed with side rails (bamboo posts and woven sides)
    b.box([0, 1.05, -0.45], [1.15, 0.06, 2.2], hexc("a8865a"), WOOD)
    for x in np.linspace(-0.52, 0.52, 9):
        b.rod([x, 1.09, -1.55], [x, 1.09, 0.65], 0.025, BAMBOO, WOOD, 6)
    for s in (-1, 1):
        for z in np.linspace(-1.5, 0.6, 7):
            b.rod([s * 0.58, 1.05, z], [s * 0.6, 1.45, z], 0.02, BAMBOO, WOOD, 6)
        b.rod([s * 0.6, 1.45, -1.55], [s * 0.6, 1.45, 0.65], 0.022, BAMBOO, WOOD, 6)
        b.grid(lambda u, vv, s=s: np.array([s * 0.59, 1.1 + vv * 0.3, -1.5 + u * 2.1]), 6, 2, hexc("b88e52"), THATCH, double=True)
    # chhoi canopy over the rear half: bamboo hoops + straw mat
    def roof(u, vv):
        th = math.pi * (0.08 + 0.84 * u)
        return np.array([-0.66 * math.cos(th), 1.42 + 0.62 * math.sin(th), -1.5 + 1.4 * vv])
    b.grid(roof, 12, 5, hexc("c9a66e"), THATCH, double=True)
    for i in range(5):
        z = -1.5 + 1.4 * i / 4
        b.tube([np.array([-0.67 * math.cos(math.pi * (0.08 + 0.84 * t)), 1.42 + 0.63 * math.sin(math.pi * (0.08 + 0.84 * t)), z]) for t in np.linspace(0, 1, 10)],
               0.016, BAMBOO, WOOD, 5, caps=False)
    # yoke (joal) across both necks with neck pegs, hay bundle under the bed
    yoke_z, yoke_y = 2.42, 1.2
    b.tube([np.array([x, yoke_y + 0.04 * (x / 0.95) ** 2, yoke_z]) for x in np.linspace(-0.98, 0.98, 9)], 0.05, hexc("6a4428"), WOOD, 8)
    for x in (-0.78, -0.2, 0.2, 0.78):
        b.rod([x, yoke_y + 0.05, yoke_z], [x * 1.02, yoke_y - 0.32, yoke_z], 0.018, hexc("5a3a22"), WOOD, 5)
    b.rod([0, 1.12, 2.55], [0, yoke_y + 0.05, yoke_z], 0.04, ROPE, PLAIN, 6)
    b.ellipsoid([0, 0.55, -0.9], [0.4, 0.12, 0.6], hexc("c8a860"), THATCH, 12, 6)
    b.rod([0, 0.9, -1.55], [0, 0.02, -1.75], 0.035, wood, WOOD, 6)   # rear prop stick
    for s in (-1, 1):
        v.wheel(wooden_wheel(0.72, 0.09, 12, hexc("8e6c4a"), hexc("3a3a3a")), [s * 0.82, 0.72, axle_z], 0.72)
    v.meta["animals"] = [{"kind": "cow", "at": [0.42, 0, 1.92], "coat": "e6e2da", "coat2": "8e8a84"},
                         {"kind": "cow", "at": [-0.42, 0, 1.92], "coat": "c9bfb0", "coat2": "6e665c"}]
    anchors(v.meta, seat=[0, 1.14, 0.78], foot_l=[0.16, 0.66, 1.18], foot_r=[-0.16, 0.66, 1.18], hand_l=[0.12, 1.15, 1.2], hand_r=[-0.12, 1.15, 1.2],
            passenger=[0, 1.12, -0.9])
    v.meta.update(r=1.8, shadow=[1.9, 5.0])
    return v.save()


# ---------------------------------------------------------------- horse cart (tomtom)

def tomtom():
    v = V("tomtom")
    b = v.body
    paint = hexc("3f78b0")
    axle_z = -0.2
    b.rod([-0.78, 0.62, axle_z], [0.78, 0.62, axle_z], 0.045, hexc("3a3a3a"), METAL, 8)
    for s in (-1, 1):
        b.tube([np.array([s * 0.36, 0.86, -0.9]), np.array([s * 0.36, 0.88, 0.7]), np.array([s * 0.3, 1.0, 1.6]), np.array([s * 0.24, 1.1, 2.55])], 0.035, hexc("6a4428"), WOOD, 8)
        b.rod([s * 0.35, 0.82, axle_z], [s * 0.4, 0.66, axle_z], 0.03, hexc("3a3a3a"), METAL, 6)   # springs
    # carriage box with painted panels, bench seats facing each other, curved roof on posts
    loft(b, [(-1.0, 1.02, 0.62, 0.14, 6), (0.55, 1.02, 0.62, 0.14, 6)], paint, PAINT, 24)
    b.box([0, 0.9, -0.22], [1.24, 0.05, 1.6], hexc("6a4428"), WOOD)
    for s in (-1, 1):
        b.box([s * 0.42, 1.2, -0.22], [0.36, 0.08, 1.3], hexc("7a1a24"), PLAIN)
        b.box([s * 0.6, 1.36, -0.22], [0.05, 0.28, 1.3], hexc("7a1a24"), PLAIN)
        for z in (-0.95, 0.5):
            b.rod([s * 0.6, 1.15, z], [s * 0.6, 2.0, z], 0.022, hexc("c8a040"), METAL, 6)
        for i, c in enumerate(("d8342c", "f0b62c", "2a9a5a")):
            b.box([s * 0.63, 1.02, -0.7 + i * 0.5], [0.01, 0.16, 0.36], hexc(c), PAINT)
    def roof(u, vv):
        th = math.pi * (0.12 + 0.76 * u)
        return np.array([-0.72 * math.cos(th), 1.78 + 0.28 * math.sin(th), -1.02 + 1.6 * vv])
    b.grid(roof, 10, 4, hexc("2f4a78"), PAINT, double=True)
    for i in range(14):
        b.box([-0.64 + i * 0.1, 1.84, 0.6], [0.06, 0.06, 0.01], hexc(("d8342c", "f0b62c", "2a9a5a", "f2f2f2")[i % 4]), PAINT)
    b.box([0, 1.2, 0.78], [0.7, 0.1, 0.35], hexc("7a1a24"), PLAIN)   # driver box
    b.box([0, 0.95, 0.9], [0.8, 0.04, 0.45], hexc("6a4428"), WOOD)    # footboard
    b.lathe([(0, 0), (0.06, 0.01), (0.065, 0.1), (0.03, 0.14), (0, 0.15)], np.array([0.55, 1.5, 0.62]), [0, 1, 0], hexc("c8a040"), METAL, 10)   # lamp
    for s in (-1, 1):
        v.wheel(wooden_wheel(0.62, 0.06, 14, hexc("9a2a2a"), hexc("2a2a2a"), 0.09), [s * 0.82, 0.62, axle_z], 0.62)
    v.meta["animals"] = [{"kind": "horse", "at": [0, 0, 1.95], "coat": "7a4a2a", "coat2": "1c1410"}]
    anchors(v.meta, seat=[0, 1.28, 0.78], foot_l=[0.14, 0.99, 1.05], foot_r=[-0.14, 0.99, 1.05], hand_l=[0.12, 1.3, 1.15], hand_r=[-0.12, 1.3, 1.15],
            passenger=[0.42, 1.24, -0.3])
    v.meta.update(r=1.5, shadow=[1.8, 4.6])
    return v.save()


def main():
    meta = {}
    for fn in (cycle, rickshaw, cng, van, bike, nouka, thela, gorur, tomtom):
        meta[fn.__name__] = fn()
        print(fn.__name__, "ok")
    with open(os.path.join(OUT, "vehicles.json"), "w") as f:
        json.dump(meta, f, indent=1)


if __name__ == "__main__":
    main()
