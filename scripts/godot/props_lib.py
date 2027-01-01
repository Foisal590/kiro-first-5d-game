"""Small numpy mesh kit and glTF writer for the UP Chairman props (animals, carts, vehicles).

Static props store COLOR_0 as sRGB bytes with the world shader's material id in alpha
(1.0 plain, 0.9 plaster .. 0.2 bark, 0.1 metal, 0.0 glossy paint), because the Godot world
shader linearises COLOR itself. Skinned animals store linear colour with a tint zone in alpha.
"""
import json
import math
import struct

import numpy as np

# material ids (vertex alpha) understood by godot/shaders/world.gdshader
PLAIN, PLASTER, BRICK, TIN, MUD, THATCH, WOOD, LEAVES, BARK, METAL, PAINT = 1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.0


def hexc(h):
    h = h.lstrip("#")
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)])


def to_linear(c):
    c = np.asarray(c, dtype=np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _frame(d):
    d = d / np.linalg.norm(d)
    a = np.array([0.0, 1.0, 0.0]) if abs(d[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(d, a)
    u /= np.linalg.norm(u)
    return u, np.cross(d, u)


def rot(axis, ang):
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    x, y, z = axis
    c, s = math.cos(ang), math.sin(ang)
    C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
                     [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
                     [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


class Mesh:
    def __init__(self):
        self.P, self.N, self.C, self.T = [], [], [], []
        self.n = 0

    def add(self, P, N, C, T):
        P, N = np.asarray(P, float), np.asarray(N, float)
        C = np.asarray(C, float)
        if C.ndim == 1:
            C = np.tile(C, (len(P), 1))
        self.P.append(P)
        self.N.append(N)
        self.C.append(C)
        self.T.append(np.asarray(T, np.int64) + self.n)
        self.n += len(P)
        return self

    def empty(self):
        return self.n == 0

    def arrays(self):
        return (np.concatenate(self.P), np.concatenate(self.N), np.concatenate(self.C), np.concatenate(self.T))

    def append(self, other, R=np.eye(3), t=np.zeros(3)):
        if other.empty():
            return self
        P, N, C, T = other.arrays()
        return self.add(P @ R.T + t, N @ R.T, C, T)

    # ---- primitives
    def box(self, c, s, col, a=PLAIN, R=np.eye(3), shade=True):
        c, s = np.asarray(c, float), np.asarray(s, float) / 2
        faces = [((1, 0, 0), (0, 1, 0), (0, 0, 1)), ((-1, 0, 0), (0, 0, 1), (0, 1, 0)), ((0, 1, 0), (0, 0, 1), (1, 0, 0)),
                 ((0, -1, 0), (1, 0, 0), (0, 0, 1)), ((0, 0, 1), (1, 0, 0), (0, 1, 0)), ((0, 0, -1), (0, 1, 0), (1, 0, 0))]
        P, N, C, T = [], [], [], []
        for n, u, v in faces:
            n, u, v = np.array(n, float), np.array(u, float), np.array(v, float)
            base = len(P)
            for du, dv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                P.append(c + R @ ((n + u * du + v * dv) * s))
                N.append(R @ n)
            k = 1.0 - (0.06 if n[1] < 0 else 0.0) if shade else 1.0
            C += [np.append(col * k, a)] * 4
            T += [[base, base + 1, base + 2], [base, base + 2, base + 3]]
        return self.add(P, N, C, T)

    def tube(self, pts, radii, col, a=PLAIN, sides=8, caps=True):
        """Sweep a circle along a polyline (parallel transport frames, smooth normals)."""
        pts = np.asarray(pts, float)
        if np.isscalar(radii):
            radii = [radii] * len(pts)
        tang = np.gradient(pts, axis=0)
        tang /= np.linalg.norm(tang, axis=1, keepdims=True)
        u, _ = _frame(tang[0])
        P, N, T = [], [], []
        for i, p in enumerate(pts):
            t = tang[i]
            u = u - t * np.dot(u, t)
            u /= np.linalg.norm(u)
            v = np.cross(t, u)
            for k in range(sides):
                th = 2 * math.pi * k / sides
                d = u * math.cos(th) + v * math.sin(th)
                P.append(p + d * radii[i])
                N.append(d)
        for i in range(len(pts) - 1):
            for k in range(sides):
                a0, a1 = i * sides + k, i * sides + (k + 1) % sides
                b0, b1 = a0 + sides, a1 + sides
                T += [[a0, b0, b1], [a0, b1, a1]]
        if caps:
            for end, sgn in ((0, -1), (len(pts) - 1, 1)):
                ci = len(P)
                P.append(pts[end])
                N.append(tang[end] * sgn)
                for k in range(sides):
                    P.append(P[end * sides + k])
                    N.append(tang[end] * sgn)
                for k in range(sides):
                    a0, a1 = ci + 1 + k, ci + 1 + (k + 1) % sides
                    T.append([ci, a1, a0] if sgn < 0 else [ci, a0, a1])
        return self.add(P, N, np.append(col, a), T)

    def rod(self, a, b, r, col, mat=PLAIN, sides=8, r2=None):
        return self.tube([a, b], [r, r if r2 is None else r2], col, mat, sides)

    def lathe(self, profile, origin, axis, col, a=PLAIN, seg=20):
        """profile: [(radius, height)] around axis through origin."""
        axis = np.asarray(axis, float) / np.linalg.norm(axis)
        u, v = _frame(axis)
        prof = np.asarray(profile, float)
        P, N, T = [], [], []
        dr = np.gradient(prof[:, 0])
        dh = np.gradient(prof[:, 1])
        for k in range(seg + 1):
            th = 2 * math.pi * k / seg
            d = u * math.cos(th) + v * math.sin(th)
            for j, (r, h) in enumerate(prof):
                P.append(origin + axis * h + d * r)
                n = d * dh[j] - axis * dr[j]
                N.append(n / (np.linalg.norm(n) + 1e-9))
        m = len(prof)
        for k in range(seg):
            for j in range(m - 1):
                a0, a1 = k * m + j, k * m + j + 1
                b0, b1 = a0 + m, a1 + m
                T += [[a0, b0, b1], [a0, b1, a1]]
        return self.add(P, N, np.append(col, a), T)

    def ellipsoid(self, c, r, col, a=PLAIN, seg=12, rings=8):
        P, N, T = [], [], []
        for j in range(rings + 1):
            ph = math.pi * j / rings
            for i in range(seg + 1):
                th = 2 * math.pi * i / seg
                d = np.array([math.sin(ph) * math.cos(th), math.cos(ph), math.sin(ph) * math.sin(th)])
                P.append(np.asarray(c) + d * r)
                n = d / np.asarray(r)
                N.append(n / np.linalg.norm(n))
        for j in range(rings):
            for i in range(seg):
                a0 = j * (seg + 1) + i
                b0 = a0 + seg + 1
                T += [[a0, a0 + 1, b0 + 1], [a0, b0 + 1, b0]]
        return self.add(P, N, np.append(col, a), T)

    def grid(self, f, nu, nv, col, a=PLAIN, double=False):
        """Parametric surface f(u, v) -> point, u, v in [0, 1]."""
        P = np.array([[f(i / nu, j / nv) for j in range(nv + 1)] for i in range(nu + 1)])
        du = np.gradient(P, axis=0)
        dv = np.gradient(P, axis=1)
        Nn = np.cross(du, dv)
        Nn /= np.linalg.norm(Nn, axis=2, keepdims=True) + 1e-9
        P, Nn = P.reshape(-1, 3), Nn.reshape(-1, 3)
        T = []
        for i in range(nu):
            for j in range(nv):
                a0 = i * (nv + 1) + j
                b0 = a0 + nv + 1
                T += [[a0, b0, b0 + 1], [a0, b0 + 1, a0 + 1]]
        T = np.array(T)
        colr = col(P) if callable(col) else np.tile(np.append(col, a), (len(P), 1))
        self.add(P, Nn, colr, T)
        if double:
            self.add(P, -Nn, colr * [0.8, 0.8, 0.8, 1], T[:, ::-1])
        return self


def wooden_wheel(r, width, spokes, wood, iron, hub_r=None):
    """Cart wheel in the x = 0 plane (axle along x): iron tyre, wooden felloe, tapered spokes, turned hub."""
    m = Mesh()
    hub_r = hub_r or r * 0.16
    seg = 36
    ax = np.array([1.0, 0, 0])
    # felloe + tyre as lathe rings (rectangular sections)
    m.lathe([(r * 0.86, -width * 0.5), (r * 0.86, width * 0.5)], np.zeros(3), ax, wood, WOOD, seg)
    m.lathe([(r * 0.965, width * 0.5), (r * 0.86, width * 0.5)], np.zeros(3), ax, wood * 0.9, WOOD, seg)
    m.lathe([(r * 0.86, -width * 0.5), (r * 0.965, -width * 0.5)], np.zeros(3), ax, wood * 0.9, WOOD, seg)
    m.lathe([(r, -width * 0.55), (r, width * 0.55)], np.zeros(3), ax, iron, METAL, seg)
    m.lathe([(r * 0.965, width * 0.55), (r, width * 0.55)], np.zeros(3), ax, iron, METAL, seg)
    m.lathe([(r, -width * 0.55), (r * 0.965, -width * 0.55)], np.zeros(3), ax, iron, METAL, seg)
    # hub: turned nave, wider than the rim
    m.lathe([(0.02, -width * 1.6), (hub_r * 0.7, -width * 1.6), (hub_r, -width * 0.9), (hub_r * 1.05, 0), (hub_r, width * 0.9),
             (hub_r * 0.7, width * 1.6), (0.02, width * 1.6)], np.zeros(3), ax, wood * 0.85, WOOD, 16)
    m.lathe([(hub_r * 1.08, -width * 0.25), (hub_r * 1.08, width * 0.25)], np.zeros(3), ax, iron, METAL, 16)
    for i in range(spokes):
        th = 2 * math.pi * i / spokes
        d = np.array([0, math.sin(th), math.cos(th)])
        m.tube([d * hub_r * 0.9, d * r * 0.87], [width * 0.32, width * 0.22], wood, WOOD, 6, caps=False)
    return m


def spoke_wheel(r, tyre_w, spokes, tyre, rim, hub):
    """Bicycle / rickshaw wheel: round tyre, steel rim, thin crossed spokes, hub."""
    m = Mesh()
    ax = np.array([1.0, 0, 0])
    prof = [(r - tyre_w * (1 - math.cos(a)) * 0.5 - tyre_w * 0.5 + tyre_w * 0.5, tyre_w * 0.5 * math.sin(a)) for a in np.linspace(-math.pi * 0.5, math.pi * 0.5, 7)]
    prof = [(r - tyre_w + tyre_w * math.cos(a), tyre_w * 0.55 * math.sin(a)) for a in np.linspace(-math.pi * 0.55, math.pi * 0.55, 9)]
    m.lathe(prof, np.zeros(3), ax, tyre, PLAIN, 32)
    m.lathe([(r - tyre_w * 1.9, -tyre_w * 0.3), (r - tyre_w * 0.9, -tyre_w * 0.35), (r - tyre_w * 0.9, tyre_w * 0.35), (r - tyre_w * 1.9, tyre_w * 0.3)],
            np.zeros(3), ax, rim, METAL, 32)
    m.lathe([(0.008, -0.055), (0.022, -0.05), (0.018, 0), (0.022, 0.05), (0.008, 0.055)], np.zeros(3), ax, hub, METAL, 10)
    for i in range(spokes):
        th = 2 * math.pi * i / spokes
        side = 1 if i % 2 == 0 else -1
        d = np.array([0, math.sin(th), math.cos(th)])
        d2 = np.array([0, math.sin(th + 0.25 * side), math.cos(th + 0.25 * side)])
        m.rod(np.array([0.045 * side, 0, 0]) + d2 * 0.02, d * (r - tyre_w * 1.8), 0.0022, rim, METAL, 3)
    return m


def moto_wheel(r, tyre_w, tyre, rim, spokes=5):
    m = Mesh()
    ax = np.array([1.0, 0, 0])
    prof = [(r - tyre_w * 0.9 + tyre_w * 0.9 * math.cos(a), tyre_w * 0.5 * math.sin(a)) for a in np.linspace(-math.pi * 0.6, math.pi * 0.6, 11)]
    m.lathe(prof, np.zeros(3), ax, tyre, PLAIN, 32)
    # tread blocks
    for i in range(28):
        th = 2 * math.pi * i / 28
        d = np.array([0, math.sin(th), math.cos(th)])
        R = np.array([ax, d, np.cross(ax, d)]).T
        m.box(d * (r - 0.004), [tyre_w * 0.75, 0.012, 0.025], tyre * 0.8, PLAIN, R)
    m.lathe([(r - tyre_w * 1.6, -tyre_w * 0.28), (r - tyre_w * 0.85, -tyre_w * 0.32), (r - tyre_w * 0.85, tyre_w * 0.32), (r - tyre_w * 1.6, tyre_w * 0.28)],
            np.zeros(3), ax, rim, METAL, 32)
    m.lathe([(0.01, -tyre_w * 0.5), (r * 0.22, -tyre_w * 0.45), (r * 0.22, tyre_w * 0.45), (0.01, tyre_w * 0.5)], np.zeros(3), ax, rim * 0.8, METAL, 14)
    for i in range(spokes):
        th = 2 * math.pi * i / spokes
        d = np.array([0, math.sin(th), math.cos(th)])
        m.rod(d * r * 0.2, d * (r - tyre_w * 1.55), 0.012, rim, METAL, 5)
    return m


# ------------------------------------------------------------------- glTF

class Scene:
    """Minimal glTF 2.0 writer: node tree, static or skinned meshes."""

    def __init__(self):
        self.buf = bytearray()
        self.views, self.accs, self.meshes, self.nodes, self.skins = [], [], [], [], []

    def _view(self, data, target=None):
        while len(self.buf) % 4:
            self.buf.append(0)
        v = {"buffer": 0, "byteOffset": len(self.buf), "byteLength": len(data)}
        if target:
            v["target"] = target
        self.buf.extend(data)
        self.views.append(v)
        return len(self.views) - 1

    def _acc(self, arr, ctype, typ, norm=False, target=None, mm=False):
        a = {"bufferView": self._view(arr.tobytes(), target), "componentType": ctype, "count": int(len(arr)), "type": typ}
        if norm:
            a["normalized"] = True
        if mm:
            a["min"] = arr.min(axis=0).tolist()
            a["max"] = arr.max(axis=0).tolist()
        self.accs.append(a)
        return len(self.accs) - 1

    def mesh(self, name, P, N, C, T, srgb_alpha=True, J=None, W=None):
        if srgb_alpha:
            Cq = np.clip(np.round(C * 255), 0, 255).astype(np.uint8)
        else:
            Cq = np.clip(np.round(C * 255), 0, 255).astype(np.uint8)
        attrs = {
            "POSITION": self._acc(P.astype("<f4"), 5126, "VEC3", target=34962, mm=True),
            "NORMAL": self._acc((N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9)).astype("<f4"), 5126, "VEC3", target=34962),
            "COLOR_0": self._acc(Cq, 5121, "VEC4", norm=True, target=34962),
        }
        if J is not None:
            Wq = np.round(W * 255).astype(np.int64)
            Wq[:, 0] += 255 - Wq.sum(axis=1)
            attrs["JOINTS_0"] = self._acc(J.astype(np.uint8), 5121, "VEC4", target=34962)
            attrs["WEIGHTS_0"] = self._acc(np.clip(Wq, 0, 255).astype(np.uint8), 5121, "VEC4", norm=True, target=34962)
        big = len(P) > 65535
        idx = self._acc(T.reshape(-1).astype("<u4" if big else "<u2"), 5125 if big else 5123, "SCALAR", target=34963)
        self.meshes.append({"name": name, "primitives": [{"attributes": attrs, "indices": idx, "material": 0}]})
        return len(self.meshes) - 1

    def node(self, name, t=(0, 0, 0), mesh=None, parent=None, skin=None):
        n = {"name": name, "translation": [float(x) for x in t]}
        if mesh is not None:
            n["mesh"] = mesh
        if skin is not None:
            n["skin"] = skin
        self.nodes.append(n)
        i = len(self.nodes) - 1
        if parent is not None:
            self.nodes[parent].setdefault("children", []).append(i)
        return i

    def skin(self, joints, inv_bind, root):
        a = self._acc(np.array(inv_bind, dtype="<f4"), 5126, "MAT4")
        self.skins.append({"joints": joints, "inverseBindMatrices": a, "skeleton": root})
        return len(self.skins) - 1

    def write(self, path, roots):
        g = {"asset": {"version": "2.0", "generator": "UP Chairman props_lib"}, "scene": 0, "scenes": [{"nodes": roots}],
             "nodes": self.nodes, "meshes": self.meshes,
             "materials": [{"name": "Prop", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.8}}],
             "accessors": self.accs, "bufferViews": self.views, "buffers": [{"byteLength": len(self.buf)}]}
        if self.skins:
            g["skins"] = self.skins
        js = json.dumps(g, separators=(",", ":")).encode()
        js += b" " * ((4 - len(js) % 4) % 4)
        while len(self.buf) % 4:
            self.buf.append(0)
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.buf)))
            f.write(struct.pack("<II", len(js), 0x4E4F534A) + js)
            f.write(struct.pack("<II", len(self.buf), 0x004E4942) + bytes(self.buf))


def static_mesh(scene, name, m, parent, t=(0, 0, 0)):
    """Adds mesh m (colours are sRGB + material id) as a child node."""
    if m.empty():
        return None
    P, N, C, T = m.arrays()
    return scene.node(name, t, scene.mesh(name, P, N, C, T), parent)
