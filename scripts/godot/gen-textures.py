#!/usr/bin/env python3
"""Procedural detail textures for the Godot build (numpy, no external images).

world_detail.png: 8 tiles of 256x256 in one row, imported as a Texture2DArray and picked
per vertex by the world shader (vertex colour alpha = material id):
  0 plaster  1 brick  2 corrugated tin  3 mud / dry earth  4 thatch  5 wood  6 leaves  7 bark
terrain_detail.png: 512x512 grass and soil micro detail for the ground.
fabric.png: 256x256 tileable cotton weave for character clothes.
Values are brightness multipliers centred near 0.62 (the shader scales by 1.6).

Usage: UV_CACHE_DIR=/tmp/uvc uv run --with numpy python scripts/godot/gen-textures.py
"""
import os
import struct
import zlib

import numpy as np

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(ROOT, "godot", "assets", "textures")
N = 256
rng = np.random.default_rng(11)


def png(path, img):
    img = np.clip(img * 255.0, 0, 255).astype(np.uint8)
    h, w = img.shape[:2]
    raw = b"".join(b"\x00" + img[y].tobytes() for y in range(h))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)
    data = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    open(path, "wb").write(data)


def tile_noise(n, cells, octaves=4, seed=0):
    """Seamless value noise in [0,1]."""
    r = np.random.default_rng(seed)
    out = np.zeros((n, n))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = cells * (2 ** o)
        g = r.random((c, c))
        x = np.arange(n) * c / n
        i0 = np.floor(x).astype(int) % c
        i1 = (i0 + 1) % c
        f = x - np.floor(x)
        f = f * f * (3 - 2 * f)
        a = g[np.ix_(i0, i0)] * (1 - f)[None, :] + g[np.ix_(i0, i1)] * f[None, :]
        b = g[np.ix_(i1, i0)] * (1 - f)[None, :] + g[np.ix_(i1, i1)] * f[None, :]
        out += amp * (a * (1 - f)[:, None] + b * f[:, None])
        tot += amp
        amp *= 0.5
    return out / tot


def rgb(v, tint=(1, 1, 1)):
    return np.stack([v * tint[0], v * tint[1], v * tint[2]], -1)


yy, xx = np.mgrid[0:N, 0:N] / N


def plaster():
    n = tile_noise(N, 4, 5, 1)
    s = tile_noise(N, 16, 2, 2)
    return rgb(0.58 + 0.08 * n + 0.04 * s)


def brick():
    rows = 8
    y = yy * rows
    row = np.floor(y)
    x = xx * 4 + 0.5 * (row % 2)
    fx, fy = x % 1.0, y % 1.0
    mortar = (fx < 0.05) | (fy < 0.09)
    cell = (np.floor(x) + row * 7) % 5
    n = tile_noise(N, 8, 4, 3)
    v = np.where(mortar, 0.78, 0.5 + 0.06 * cell / 5 + 0.1 * n)
    return rgb(v, (1.0, 0.98, 0.96))


def tin():
    ridge = 0.5 + 0.5 * np.cos(xx * 2 * np.pi * 10)
    n = tile_noise(N, 4, 4, 4)
    streak = tile_noise(N, 3, 3, 5) ** 3
    v = 0.52 + 0.14 * ridge + 0.05 * n - 0.12 * streak * (yy ** 0.5)
    return rgb(v, (1.0, 0.99, 0.97))


def mud():
    n = tile_noise(N, 6, 5, 6)
    cr = tile_noise(N, 12, 2, 7)
    cracks = np.exp(-((cr - 0.5) ** 2) / 0.0008) * 0.6
    pebbles = (tile_noise(N, 48, 1, 8) > 0.82) * 0.06
    return rgb(0.6 + 0.1 * n - 0.16 * cracks + pebbles)


def thatch():
    strands = tile_noise(N, 64, 2, 9)
    strands = np.repeat(strands[:, :1], N, axis=1) * 0.0 + tile_noise(N, 2, 1, 10) * 0.2
    fine = np.abs(np.sin((xx * 90 + tile_noise(N, 6, 3, 11) * 6) * np.pi))
    band = 0.5 + 0.5 * np.sin(yy * 2 * np.pi * 6)
    return rgb(0.5 + 0.12 * fine + 0.05 * band + strands * 0.3)


def wood():
    grain = np.sin((xx * 14 + tile_noise(N, 4, 4, 12) * 3.0) * np.pi * 2) * 0.5 + 0.5
    planks = (np.floor(xx * 4) % 2) * 0.03
    seams = ((xx * 4) % 1.0 < 0.03) * -0.1
    return rgb(0.52 + 0.1 * grain + planks + seams)


def leaves():
    big = tile_noise(N, 6, 3, 13)
    small = tile_noise(N, 24, 3, 14)
    spots = (small > 0.62) * 0.12
    return rgb(0.5 + 0.14 * big + 0.08 * small + spots, (0.98, 1.0, 0.96))


def bark():
    fib = tile_noise(N, 4, 3, 15)
    lines = np.abs(np.sin((xx * 22 + fib * 4) * np.pi))
    return rgb(0.5 + 0.12 * lines + 0.06 * tile_noise(N, 16, 3, 16))


def terrain():
    n = 512
    y2, x2 = np.mgrid[0:n, 0:n] / n
    g = tile_noise(n, 8, 5, 20)
    blades = tile_noise(n, 96, 2, 21)
    soil = tile_noise(n, 24, 3, 22)
    v = 0.56 + 0.1 * g + 0.08 * (blades - 0.5) * 2 * 0.5 - 0.06 * (soil > 0.7)
    return rgb(v)


def fabric():
    """Cotton plain weave with slub noise for lungi, panjabi and sari (characters, UV1)."""
    n = 256
    y2, x2 = np.mgrid[0:n, 0:n] / n
    k = 48
    wx = np.sin(x2 * k * 2 * np.pi)
    wy = np.sin(y2 * k * 2 * np.pi)
    over = np.sign(np.sin(x2 * k * np.pi) * np.sin(y2 * k * np.pi))
    weave = 0.5 + 0.5 * np.where(over > 0, np.abs(wy), np.abs(wx))
    slub = tile_noise(n, 16, 3, 31)
    fine = tile_noise(n, 64, 2, 32)
    v = 0.62 * (0.86 + 0.14 * weave) * (0.93 + 0.1 * slub) * (0.97 + 0.06 * fine)
    return rgb(v)


def main():
    os.makedirs(OUT, exist_ok=True)
    tiles = [plaster(), brick(), tin(), mud(), thatch(), wood(), leaves(), bark()]
    strip = np.concatenate(tiles, axis=1)
    png(os.path.join(OUT, "world_detail.png"), strip)
    png(os.path.join(OUT, "terrain_detail.png"), terrain())
    png(os.path.join(OUT, "fabric.png"), fabric())
    imp = os.path.join(OUT, "world_detail.png.import")
    if not os.path.exists(imp):
        open(imp, "w").write('[remap]\n\nimporter="2d_array_texture"\ntype="CompressedTexture2DArray"\n\n[deps]\n\nsource_file="res://assets/textures/world_detail.png"\n\n[params]\n\ncompress/mode=0\nmipmaps/generate=true\nslices/horizontal=8\nslices/vertical=1\n')
    print("textures ok", strip.shape)


if __name__ == "__main__":
    main()
