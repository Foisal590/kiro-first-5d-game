#!/usr/bin/env python3
"""Bakes godot/data/terrain.bin (float32 heights) and ground.bin (uint8 classes) from
godot/data/map.json, the Godot build's source of truth for villages, roads and places.

Port of the web version's baseHeight (src/world/height.ts, fbm from src/core/rng.ts), so
the original union in the middle keeps its exact shape, over a wider world: 1040 x 1040 m
(N = 521 cells of 2 m). Outer villages (map.json "outer": true) get raised homestead
mounds like the ward hubs. Classes: 0 grass, 1 paddy, 2 road, 3 settlement yard, 4 water,
5 school field.

Usage: UV_CACHE_DIR=/tmp/uvc uv run --with numpy python scripts/godot/bake-terrain.py
"""
import json
import os

import numpy as np

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
DATA = os.path.join(ROOT, "godot", "data")
M = json.load(open(os.path.join(DATA, "map.json")))
HALF = float(M["terrain_half"])
N = int(HALF) + 1
STEP = HALF * 2 / (N - 1)
RIVER_HALF_WIDTH = M["river_half_width"]
RIVER_BED = -3.2
WORLD_HALF = M["world_half"]


def i32(a):
    return ((a + 2 ** 31) % 2 ** 32) - 2 ** 31


def hash2(x, z):
    x = x.astype(np.int64)
    z = z.astype(np.int64)
    h = i32(x * 374761393 + z * 668265263)
    hu = h % 2 ** 32
    h = i32((i32(h ^ (hu >> 13)) * 1274126177))
    hu = h % 2 ** 32
    return ((h ^ (hu >> 16)) % 2 ** 32) / 4294967296.0


def vnoise(x, z):
    xi, zi = np.floor(x), np.floor(z)
    xf, zf = x - xi, z - zi
    u, v = xf * xf * (3 - 2 * xf), zf * zf * (3 - 2 * zf)
    a, b = hash2(xi, zi), hash2(xi + 1, zi)
    c, d = hash2(xi, zi + 1), hash2(xi + 1, zi + 1)
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v


def fbm(x, z, octv=4):
    s, a, f = 0.0, 0.5, 1.0
    for _ in range(octv):
        s = s + a * vnoise(x * f, z * f)
        f *= 2.03
        a *= 0.5
    return s


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def river_x(z):
    return 62 + 14 * np.sin(z / 55) + 4 * np.sin(z / 17)


def dist_to_road(x, z):
    d = np.full(x.shape, np.inf)
    for r in M["roads"]:
        for (ax, az), (bx, bz) in zip(r[:-1], r[1:]):
            dx, dz = bx - ax, bz - az
            L = dx * dx + dz * dz
            t = np.clip(((x - ax) * dx + (z - az) * dz) / max(L, 1e-9), 0, 1)
            d = np.minimum(d, np.hypot(x - (ax + t * dx), z - (az + t * dz)))
    return d


def make_ponds():
    """One village pond (pukur) per village, on the side away from the nearest road."""
    ponds = [dict(M["pond"])]
    for v in M["villages"]:
        cx, cz = v["at"]
        r0 = v.get("radius", 24 if v["id"] in ("laksmipur", "kendua") else 34)
        best = None
        for k in range(16):
            a = 2 * np.pi * k / 16
            for dist in (r0 * 0.75, r0 * 0.95, r0 * 1.15):
                x, z = cx + np.cos(a) * dist, cz + np.sin(a) * dist
                pr = 9.0 + (sum(map(ord, v["id"])) % 4)
                rdist = float(dist_to_road(np.array([x]), np.array([z]))[0])
                if rdist < pr + 9 or abs(x - river_x(z)) < RIVER_HALF_WIDTH + pr + 20 or max(abs(x), abs(z)) > WORLD_HALF - pr - 20:
                    continue
                if any(np.hypot(x - q["x"], z - q["z"]) < q["r"] + pr + 12 for q in ponds):
                    continue
                if any(np.hypot(x - L[0], z - L[1]) < pr + 24 for L in M["loc"].values()):
                    continue
                score = rdist
                if best is None or score > best[0]:
                    best = (score, x, z, pr)
        if best:
            ponds.append({"x": round(best[1], 1), "z": round(best[2], 1), "r": best[3], "village": v["id"]})
    return ponds


HUBS = M["ward_hubs"]
HAMLETS = [v["at"] for v in M["villages"] if v["id"] in ("laksmipur", "kendua")]
OUTER = [v for v in M["villages"] if v.get("outer")]
LOC = M["loc"]
POND = M["pond"]
PONDS = []


def near_settlement(x, z, pad=0.0):
    m = np.zeros(x.shape, bool)
    for k, p in LOC.items():
        m |= (p[0] - x) ** 2 + (p[1] - z) ** 2 < (26 + pad) ** 2
    for h in HUBS:
        m |= (h[0] - x) ** 2 + (h[1] - z) ** 2 < (34 + pad) ** 2
    for h in HAMLETS:
        m |= (h[0] - x) ** 2 + (h[1] - z) ** 2 < (24 + pad) ** 2
    for v in OUTER:
        r = v.get("radius", 34)
        m |= (v["at"][0] - x) ** 2 + (v["at"][1] - z) ** 2 < (r + pad) ** 2
    for q in PONDS or [POND]:
        m |= (x - q["x"]) ** 2 + (z - q["z"]) ** 2 < (q["r"] + 8) ** 2
    m |= (np.abs(x - LOC["field"][0]) < 40) & (np.abs(z - LOC["field"][1]) < 50)
    return m


def main():
    global PONDS
    PONDS = make_ponds()
    M["ponds"] = PONDS
    with open(os.path.join(DATA, "map.json"), "w") as f:
        json.dump(M, f, ensure_ascii=False, separators=(",", ":"))
    xs = -HALF + np.arange(N) * STEP
    X, Z = np.meshgrid(xs, xs)  # rows = z (j), cols = x (i)
    rd = dist_to_road(X, Z)
    dr = np.abs(X - river_x(Z))
    paddy = (np.abs(X) <= WORLD_HALF - 6) & (np.abs(Z) <= WORLD_HALF - 6) & ~(dr < RIVER_HALF_WIDTH + 8) & ~(rd < 6) & ~near_settlement(X, Z, 4)
    # mounds
    mound = np.zeros(X.shape)
    for h in HUBS:
        mound = np.maximum(mound, 0.75 * (1 - smooth(22, 36, np.hypot(h[0] - X, h[1] - Z))))
    for h in HAMLETS:
        mound = np.maximum(mound, 0.7 * (1 - smooth(16, 26, np.hypot(h[0] - X, h[1] - Z))))
    for v in OUTER:
        r = v.get("radius", 34)
        mound = np.maximum(mound, 0.75 * (1 - smooth(r - 12, r + 2, np.hypot(v["at"][0] - X, v["at"][1] - Z))))
    for k in ["upOffice", "school", "mosque", "chaDokan", "bazar", "thana", "rahimHouse", "kaluHouse", "boroMath", "field", "botGach", "rickshawStand", "devHouse"]:
        p = LOC[k]
        mound = np.maximum(mound, 0.6 * (1 - smooth(18, 30, np.hypot(p[0] - X, p[1] - Z))))
    h = (fbm(X * 0.012, Z * 0.012, 3) - 0.5) * 1.4
    h += 0.5 * (1 - smooth(RIVER_HALF_WIDTH + 2, RIVER_HALF_WIDTH + 30, dr))
    h = np.maximum(h, mound + (fbm(X * 0.05, Z * 0.05, 2) - 0.5) * 0.25)
    h = np.where(paddy, np.minimum(h, -0.15 + (fbm(X * 0.03, Z * 0.03, 2) - 0.5) * 0.2), h)
    h = h * smooth(2.6, 6, rd) + 0.35 * (1 - smooth(2.6, 6, rd))
    ch = 1 - smooth(RIVER_HALF_WIDTH - 6, RIVER_HALF_WIDTH + 2.5, dr)
    h = h * (1 - ch) + RIVER_BED * ch
    dp = np.full(X.shape, 1e9)
    for q in PONDS:
        dq = np.hypot(X - q["x"], Z - q["z"])
        pc = 1 - smooth(q["r"] - 5, q["r"] + 1.5, dq)
        h = h * (1 - pc) + -2.4 * pc
        dp = np.minimum(dp, dq - q["r"])
    dp = dp + POND["r"]
    edge = np.maximum(np.abs(X), np.abs(Z))
    h += smooth(HALF - 30, HALF, edge) * 3
    water = in_river_m = (dr < RIVER_HALF_WIDTH - 1) | (dp < POND["r"] - 1)
    fld = (np.abs(X - LOC["field"][0]) < 22) & (np.abs(Z - LOC["field"][1]) < 30)
    # same priority as the web bake: water, road, school field, paddy, settlement, grass
    g = np.select([water, rd < 2.8, fld, paddy, near_settlement(X, Z, -6)], [4, 2, 5, 1, 3], 0).astype(np.uint8)
    h.astype("<f4").tofile(os.path.join(DATA, "terrain.bin"))
    g.tofile(os.path.join(DATA, "ground.bin"))
    print(f"baked {N}x{N}, step {STEP} m, half {HALF}")


if __name__ == "__main__":
    main()
