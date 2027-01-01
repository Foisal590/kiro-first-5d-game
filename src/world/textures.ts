// Procedural canvas textures. Everything is generated at load time; no image files ship.
import * as THREE from 'three';
import { RNG } from '../core/rng';

export const FONT = '"Hind Siliguri", "Noto Sans Bengali", system-ui, sans-serif';

let res = 1;
/**
 * Texture resolution multiplier from the quality profile (1 = 256px base, 2 = 512, 4 = 1024).
 * Only the surface textures that fill the screen (ground, road, tin, brick, mud, wood) use the full factor.
 */
export function setTextureRes(n: number): void {
  res = Math.max(1, Math.round(n));
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Canvas at logical size w x h that is physically w*k x h*k; draw code keeps logical coordinates. */
function mk(w: number, h: number, k = res): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const [c, g] = canvas(w * k, h * k);
  g.scale(k, k);
  return [c, g];
}

let aniso = 4;
const made = new Set<THREE.Texture>();
/** Applies to textures made later and to every texture already created (some modules build theirs at import time). */
export function setTextureAnisotropy(n: number): void {
  aniso = Math.max(1, n);
  for (const t of made) if (t.anisotropy !== 1) t.anisotropy = aniso;
}

function tex(c: HTMLCanvasElement, repeat = true, srgb = true): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  made.add(t);
  return t;
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, amt: number, rng: RNG, size = 1): void {
  for (let i = 0; i < (w * h) / (size * size * 6); i++) {
    const v = rng.next();
    ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${amt * rng.next()})` : `rgba(0,0,0,${amt * rng.next()})`;
    ctx.fillRect(rng.next() * w, rng.next() * h, size, size);
  }
}

/** Tileable multi-octave value noise in 0..1, w x h samples. fx, fy are the lattice cells of the first octave. */
function fbmField(w: number, h: number, seed: number, oct = 4, fx = 4, fy = fx): Float32Array {
  const out = new Float32Array(w * h);
  const rng = new RNG(seed);
  let amp = 0.5;
  let total = 0;
  const xi0 = new Int32Array(w);
  const xi1 = new Int32Array(w);
  const xf = new Float32Array(w);
  for (let o = 0; o < oct; o++) {
    const cx = fx << o;
    const cy = fy << o;
    const lat = new Float32Array(cx * cy);
    for (let i = 0; i < lat.length; i++) lat[i] = rng.next();
    for (let x = 0; x < w; x++) {
      const u = (x / w) * cx;
      const i0 = Math.floor(u);
      const f = u - i0;
      xi0[x] = i0 % cx;
      xi1[x] = (i0 + 1) % cx;
      xf[x] = f * f * (3 - 2 * f);
    }
    for (let y = 0; y < h; y++) {
      const v = (y / h) * cy;
      const j0 = Math.floor(v);
      const f = v - j0;
      const fv = f * f * (3 - 2 * f);
      const r0 = (j0 % cy) * cx;
      const r1 = ((j0 + 1) % cy) * cx;
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const a = lat[r0 + xi0[x]];
        const b = lat[r0 + xi1[x]];
        const c = lat[r1 + xi0[x]];
        const d = lat[r1 + xi1[x]];
        const t = xf[x];
        out[row + x] += amp * (a + (b - a) * t + (c - a) * fv + (a - b - c + d) * t * fv);
      }
    }
    total += amp;
    amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Multiplies the canvas by tileable fbm grain: colour * (1 + amt * (n - 0.5) * 2). Optional per-channel tint of the dark parts. */
function grain(c: HTMLCanvasElement, g: CanvasRenderingContext2D, amt: number, seed: number, oct = 4, fx = 4, fy = fx): void {
  const img = g.getImageData(0, 0, c.width, c.height);
  const f = fbmField(c.width, c.height, seed, oct, fx, fy);
  const d = img.data;
  for (let i = 0, p = 0; i < f.length; i++, p += 4) {
    const m = 1 + amt * (f[i] - 0.5) * 2;
    d[p] = d[p] * m;
    d[p + 1] = d[p + 1] * m;
    d[p + 2] = d[p + 2] * m;
  }
  g.putImageData(img, 0, 0);
}

/** Fine per-pixel grit (physical pixels) so close-ups never look smooth. */
function grit(c: HTMLCanvasElement, g: CanvasRenderingContext2D, amt: number, seed: number): void {
  const img = g.getImageData(0, 0, c.width, c.height);
  const rng = new RNG(seed);
  const d = img.data;
  for (let p = 0; p < d.length; p += 4) {
    const m = 1 + (rng.next() - 0.5) * 2 * amt;
    d[p] *= m;
    d[p + 1] *= m;
    d[p + 2] *= m;
  }
  g.putImageData(img, 0, 0);
}

/** Linear-space data texture helpers derived from a colour canvas: luminance acts as the height. */
function heightOf(src: HTMLCanvasElement, size: number): { h: Float32Array; w: number } {
  const [, g] = canvas(size, size);
  g.drawImage(src, 0, 0, size, size);
  const d = g.getImageData(0, 0, size, size).data;
  const h = new Float32Array(size * size);
  for (let i = 0, p = 0; i < h.length; i++, p += 4) h[i] = (d[p] * 0.3 + d[p + 1] * 0.59 + d[p + 2] * 0.11) / 255;
  return { h, w: size };
}

function normalFrom(src: HTMLCanvasElement, strength: number, maxSize = 512): THREE.CanvasTexture {
  const size = Math.min(maxSize, Math.max(src.width, src.height));
  const { h, w } = heightOf(src, size);
  const [c, g] = canvas(w, w);
  const img = g.createImageData(w, w);
  const o = img.data;
  for (let y = 0; y < w; y++) {
    const ym = ((y + w - 1) % w) * w;
    const yp = ((y + 1) % w) * w;
    const yc = y * w;
    for (let x = 0; x < w; x++) {
      const xm = (x + w - 1) % w;
      const xp = (x + 1) % w;
      const dx = (h[yc + xp] - h[yc + xm]) * strength;
      const dy = (h[yp + x] - h[ym + x]) * strength;
      const il = 1 / Math.hypot(dx, dy, 1);
      const p = (yc + x) * 4;
      o[p] = (-dx * il * 0.5 + 0.5) * 255;
      o[p + 1] = (dy * il * 0.5 + 0.5) * 255;
      o[p + 2] = (il * 0.5 + 0.5) * 255;
      o[p + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return tex(c, true, false);
}

/** Roughness in the green channel (three.js reads G): base + (0.5 - luminance) * contrast, so dark/dirty areas are rougher. */
function roughFrom(src: HTMLCanvasElement, base: number, contrast: number, maxSize = 512): THREE.CanvasTexture {
  const size = Math.min(maxSize, Math.max(src.width, src.height));
  const { h, w } = heightOf(src, size);
  const [c, g] = canvas(w, w);
  const img = g.createImageData(w, w);
  const o = img.data;
  for (let i = 0, p = 0; i < h.length; i++, p += 4) {
    const r = Math.min(1, Math.max(0.05, base + (0.5 - h[i]) * contrast));
    o[p] = 255;
    o[p + 1] = r * 255;
    o[p + 2] = 0;
    o[p + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, true, false);
}

const cache = new Map<string, THREE.Texture>();
function memo(key: string, f: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) {
    t = f();
    cache.set(key, t);
  }
  return t;
}

/** Colour canvases kept so normal and roughness maps can be derived once. */
const sources = new Map<string, HTMLCanvasElement>();
function colour(key: string, c: HTMLCanvasElement): THREE.CanvasTexture {
  sources.set(key, c);
  return tex(c);
}
function derived(key: string, color: () => THREE.Texture, kind: 'n' | 'r', a: number, b = 0, maxSize = 512): THREE.Texture {
  return memo(`${key}:${kind}`, () => {
    color();
    const src = sources.get(key)!;
    return kind === 'n' ? normalFrom(src, a, maxSize) : roughFrom(src, a, b, maxSize);
  });
}

export const Tex = {
  tin: () =>
    memo('tin', () => {
      const [c, g] = mk(256, 256);
      const rng = new RNG(11);
      // corrugation: sinusoidal profile gives a lit crest and a shaded trough
      for (let x = 0; x < 256; x++) {
        const v = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 2 * 16);
        const l = 132 + v * 98;
        g.fillStyle = `rgb(${l},${l + 2},${l + 8})`;
        g.fillRect(x, 0, 1, 256);
      }
      grain(c, g, 0.22, 111, 5, 3, 3);
      // rust: blotches concentrated near seams, nail heads and lower edges, with run-off streaks
      const rust = fbmField(c.width, c.height, 112, 5, 3, 3);
      const img = g.getImageData(0, 0, c.width, c.height);
      const d = img.data;
      const w = c.width;
      for (let i = 0, p = 0; i < rust.length; i++, p += 4) {
        const y = Math.floor(i / w) / c.height;
        const k = Math.max(0, rust[i] - 0.52) * 4.2 * (0.55 + y * 0.9);
        const a = Math.min(0.85, k);
        d[p] = d[p] * (1 - a) + 142 * a * (0.8 + rust[i] * 0.4);
        d[p + 1] = d[p + 1] * (1 - a) + 74 * a * (0.8 + rust[i] * 0.4);
        d[p + 2] = d[p + 2] * (1 - a) + 34 * a;
      }
      g.putImageData(img, 0, 0);
      for (let i = 0; i < 70; i++) {
        const x = rng.range(0, 256);
        const y = rng.range(0, 190);
        const grd = g.createLinearGradient(x, y, x, y + rng.range(20, 110));
        grd.addColorStop(0, 'rgba(120,58,26,0.5)');
        grd.addColorStop(1, 'rgba(120,58,26,0)');
        g.fillStyle = grd;
        g.fillRect(x, y, rng.range(1, 6), 110);
      }
      // overlap seams and fasteners on the ridges
      g.fillStyle = 'rgba(0,0,0,0.4)';
      g.fillRect(0, 0, 256, 2.5);
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.fillRect(0, 2.5, 256, 1.5);
      for (let x = 8; x < 256; x += 32) {
        for (const y of [20, 130, 236]) {
          g.fillStyle = 'rgba(60,40,30,0.7)';
          g.beginPath();
          g.arc(x, y, 1.9, 0, 7);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,0.45)';
          g.fillRect(x - 0.9, y - 1.1, 1.2, 0.8);
          const rg = g.createLinearGradient(x, y, x, y + 26);
          rg.addColorStop(0, 'rgba(110,50,20,0.55)');
          rg.addColorStop(1, 'rgba(110,50,20,0)');
          g.fillStyle = rg;
          g.fillRect(x - 0.9, y, 1.8, 26);
        }
      }
      grit(c, g, 0.06, 113);
      return colour('tin', c);
    }),
  tinNormal: () => derived('tin', Tex.tin, 'n', 5, 0, 1024),
  tinRough: () => derived('tin', Tex.tin, 'r', 0.5, 0.75, 512),
  mud: () =>
    memo('mud', () => {
      const [c, g] = mk(256, 256);
      const rng = new RNG(12);
      g.fillStyle = '#d9c3a0';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 380; i++) {
        g.fillStyle = `rgba(${120 + rng.int(0, 60)},${90 + rng.int(0, 40)},${60 + rng.int(0, 30)},${rng.range(0.05, 0.2)})`;
        g.beginPath();
        g.ellipse(rng.range(0, 256), rng.range(0, 256), rng.range(4, 30), rng.range(3, 14), rng.range(0, 3), 0, 7);
        g.fill();
      }
      grain(c, g, 0.26, 121, 5, 3, 3);
      // trowel strokes and straw flecks
      for (let i = 0; i < 260; i++) {
        g.strokeStyle = `rgba(${rng.chance(0.5) ? '255,240,210' : '90,60,35'},${rng.range(0.08, 0.22)})`;
        g.lineWidth = rng.range(0.4, 1.2);
        const x = rng.range(0, 256);
        const y = rng.range(0, 256);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + rng.range(4, 18), y + rng.range(-3, 3));
        g.stroke();
      }
      g.strokeStyle = 'rgba(70,45,25,0.4)';
      g.lineWidth = 0.9;
      for (let i = 0; i < 16; i++) {
        g.beginPath();
        let x = rng.range(0, 256);
        let y = rng.range(0, 256);
        g.moveTo(x, y);
        for (let k = 0; k < 7; k++) {
          x += rng.range(-14, 14);
          y += rng.range(4, 16);
          g.lineTo(x, y);
          if (rng.chance(0.25)) {
            g.moveTo(x, y);
            g.lineTo(x + rng.range(-10, 10), y + rng.range(2, 9));
            g.moveTo(x, y);
          }
        }
        g.stroke();
      }
      // dado band at the bottom (painted base) with splash-back darkening above it
      const sp = g.createLinearGradient(0, 196, 0, 226);
      sp.addColorStop(0, 'rgba(90,60,35,0)');
      sp.addColorStop(1, 'rgba(90,60,35,0.35)');
      g.fillStyle = sp;
      g.fillRect(0, 196, 256, 30);
      g.fillStyle = 'rgba(90,60,35,0.55)';
      g.fillRect(0, 226, 256, 30);
      grit(c, g, 0.1, 122);
      return colour('mud', c);
    }),
  mudNormal: () => derived('mud', Tex.mud, 'n', 3.2),
  mudRough: () => derived('mud', Tex.mud, 'r', 0.92, 0.2),
  brick: () =>
    memo('brick', () => {
      const [c, g] = mk(256, 256);
      const rng = new RNG(13);
      g.fillStyle = '#8c8074';
      g.fillRect(0, 0, 256, 256);
      const bh = 16;
      const bw = 42;
      for (let r = 0; r < 256 / bh; r++)
        for (let k = -1; k < 256 / bw + 1; k++) {
          const x = k * bw + (r % 2 ? bw / 2 : 0);
          const l = rng.range(0.7, 1.08);
          const warm = rng.range(-12, 12);
          g.fillStyle = `rgb(${Math.round(168 * l + warm)},${Math.round(72 * l)},${Math.round(52 * l - warm * 0.4)})`;
          g.fillRect(x + 1.5, r * bh + 1.5, bw - 3, bh - 3);
          // lit top edge and shaded bottom edge give each brick a face
          g.fillStyle = 'rgba(255,230,200,0.16)';
          g.fillRect(x + 1.5, r * bh + 1.5, bw - 3, 1.2);
          g.fillStyle = 'rgba(0,0,0,0.2)';
          g.fillRect(x + 1.5, r * bh + bh - 2.7, bw - 3, 1.2);
          if (rng.chance(0.2)) {
            g.fillStyle = 'rgba(30,15,10,0.25)';
            g.fillRect(x + rng.range(3, bw - 10), r * bh + rng.range(3, bh - 7), rng.range(3, 9), rng.range(2, 4));
          }
        }
      grain(c, g, 0.28, 131, 5, 4, 4);
      // soot and efflorescence streaks
      for (let i = 0; i < 30; i++) {
        const x = rng.range(0, 256);
        const grd = g.createLinearGradient(x, 0, x, 120);
        grd.addColorStop(0, rng.chance(0.5) ? 'rgba(30,25,20,0.3)' : 'rgba(235,235,225,0.22)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grd;
        g.fillRect(x, rng.range(0, 140), rng.range(1, 5), 120);
      }
      grit(c, g, 0.09, 132);
      return colour('brick', c);
    }),
  brickNormal: () => derived('brick', Tex.brick, 'n', 5.5, 0, 1024),
  brickRough: () => derived('brick', Tex.brick, 'r', 0.88, 0.25),
  plaster: () =>
    memo('plaster', () => {
      const [c, g] = mk(256, 256, Math.min(res, 2));
      const rng = new RNG(14);
      g.fillStyle = '#f2efe6';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 70; i++) {
        const x = rng.range(0, 256);
        const grd = g.createLinearGradient(x, 0, x, 256);
        grd.addColorStop(0, 'rgba(60,70,50,0.0)');
        grd.addColorStop(0.6, 'rgba(60,70,50,0.12)');
        grd.addColorStop(1, 'rgba(60,70,50,0.35)');
        g.fillStyle = grd;
        g.fillRect(x, rng.range(0, 120), rng.range(1, 6), 256);
      }
      grain(c, g, 0.07, 141, 4, 3, 3);
      noise(g, 256, 256, 0.1, rng);
      return tex(c);
    }),
  bamboo: () =>
    memo('bamboo', () => {
      const [c, g] = mk(256, 256, Math.min(res, 2));
      const rng = new RNG(15);
      g.fillStyle = '#b89a5c';
      g.fillRect(0, 0, 256, 256);
      const s = 16;
      for (let y = 0; y < 256; y += s)
        for (let x = 0; x < 256; x += s) {
          const horiz = ((x / s + y / s) | 0) % 2 === 0;
          const l = rng.range(0.8, 1.1);
          g.fillStyle = `rgb(${Math.round(196 * l)},${Math.round(165 * l)},${Math.round(104 * l)})`;
          if (horiz) g.fillRect(x, y + 2, s, s - 4);
          else g.fillRect(x + 2, y, s - 4, s);
          g.fillStyle = 'rgba(255,240,200,0.18)';
          if (horiz) g.fillRect(x, y + 2, s, 1.2);
          else g.fillRect(x + 2, y, 1.2, s);
          g.fillStyle = 'rgba(60,40,15,0.35)';
          if (horiz) g.fillRect(x, y + s - 3, s, 1);
          else g.fillRect(x + s - 3, y, 1, s);
        }
      grain(c, g, 0.12, 151, 4, 4, 4);
      noise(g, 256, 256, 0.1, rng);
      return tex(c);
    }),
  wood: () =>
    memo('wood', () => {
      const [c, g] = mk(128, 256);
      const rng = new RNG(16);
      g.fillStyle = '#7a5434';
      g.fillRect(0, 0, 128, 256);
      for (let x = 0; x < 128; x += 32) {
        g.fillStyle = `rgba(${rng.int(90, 130)},${rng.int(60, 80)},${rng.int(30, 50)},0.6)`;
        g.fillRect(x + 1, 0, 30, 256);
        g.strokeStyle = 'rgba(40,25,10,0.4)';
        g.lineWidth = 0.8;
        for (let k = 0; k < 12; k++) {
          g.beginPath();
          const ox = x + rng.range(3, 28);
          g.moveTo(ox, 0);
          g.bezierCurveTo(ox + rng.range(-5, 5), 80, ox + rng.range(-5, 5), 170, ox, 256);
          g.stroke();
        }
        if (rng.chance(0.6)) {
          const kx = x + rng.range(8, 24);
          const ky = rng.range(20, 236);
          g.fillStyle = 'rgba(35,20,8,0.7)';
          g.beginPath();
          g.ellipse(kx, ky, 3, 5, 0, 0, 7);
          g.fill();
          g.strokeStyle = 'rgba(35,20,8,0.3)';
          g.beginPath();
          g.ellipse(kx, ky, 5.5, 9, 0, 0, 7);
          g.stroke();
        }
        g.fillStyle = 'rgba(20,10,5,0.75)';
        g.fillRect(x, 0, 1.5, 256);
        g.fillStyle = 'rgba(255,230,190,0.1)';
        g.fillRect(x + 1.5, 0, 1, 256);
      }
      grain(c, g, 0.2, 161, 5, 2, 8);
      grit(c, g, 0.08, 162);
      return colour('wood', c);
    }),
  woodNormal: () => derived('wood', Tex.wood, 'n', 3.5),
  thatch: () =>
    memo('thatch', () => {
      const [c, g] = mk(256, 256, Math.min(res, 2));
      const rng = new RNG(17);
      g.fillStyle = '#8f7442';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 3200; i++) {
        const x = rng.range(0, 256);
        const y = rng.range(0, 256);
        g.strokeStyle = `rgba(${rng.int(150, 220)},${rng.int(120, 180)},${rng.int(60, 100)},${rng.range(0.3, 0.8)})`;
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + rng.range(-3, 3), y + rng.range(10, 26));
        g.stroke();
      }
      grain(c, g, 0.14, 171, 4, 3, 3);
      return tex(c);
    }),
  /** Grayscale detail map for terrain; the shader remaps it around 1.0. Also read at a 1/11 scale as a macro layer. */
  ground: () =>
    memo('ground', () => {
      const [c, g] = mk(512, 512, Math.max(1, res / 2));
      const rng = new RNG(18);
      g.fillStyle = '#808080';
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) {
        const v = rng.int(90, 170);
        g.fillStyle = `rgba(${v},${v},${v},${rng.range(0.15, 0.5)})`;
        const s = rng.range(1, 4);
        g.fillRect(rng.range(0, 512), rng.range(0, 512), s, s);
      }
      // pebbles with a lit edge and a contact shadow
      for (let i = 0; i < 420; i++) {
        const x = rng.range(0, 512);
        const y = rng.range(0, 512);
        const r = rng.range(1, 3.2);
        g.fillStyle = 'rgba(40,40,40,0.35)';
        g.beginPath();
        g.ellipse(x + 0.8, y + 0.9, r * 1.1, r * 0.9, 0, 0, 7);
        g.fill();
        const v = rng.int(130, 200);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.beginPath();
        g.ellipse(x, y, r, r * 0.85, 0, 0, 7);
        g.fill();
      }
      for (let i = 0; i < 2400; i++) {
        g.strokeStyle = `rgba(${rng.int(40, 90)},${rng.int(40, 90)},${rng.int(40, 90)},0.35)`;
        g.lineWidth = 0.8;
        const x = rng.range(0, 512);
        const y = rng.range(0, 512);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + rng.range(-2, 2), y - rng.range(3, 8));
        g.stroke();
      }
      grain(c, g, 0.38, 181, 6, 3, 3);
      return colour('ground', c);
    }),
  groundNormal: () => derived('ground', Tex.ground, 'n', 4.5, 0, 1024),
  road: () =>
    memo('road', () => {
      const [c, g] = mk(128, 512);
      const rng = new RNG(19);
      g.fillStyle = '#a88a64';
      g.fillRect(0, 0, 128, 512);
      for (let i = 0; i < 4200; i++) {
        const v = rng.range(0.7, 1.2);
        g.fillStyle = `rgba(${Math.round(130 * v)},${Math.round(100 * v)},${Math.round(70 * v)},0.5)`;
        g.fillRect(rng.range(0, 128), rng.range(0, 512), rng.range(1, 3), rng.range(1, 3));
      }
      grain(c, g, 0.22, 191, 5, 2, 8);
      // wheel ruts, packed edges and loose gravel
      g.fillStyle = 'rgba(70,50,30,0.28)';
      g.fillRect(34, 0, 10, 512);
      g.fillRect(84, 0, 10, 512);
      g.fillStyle = 'rgba(255,235,200,0.1)';
      g.fillRect(44, 0, 3, 512);
      g.fillRect(94, 0, 3, 512);
      for (let i = 0; i < 520; i++) {
        const v = rng.int(110, 190);
        g.fillStyle = `rgba(${v},${v - 10},${v - 30},0.85)`;
        const r = rng.range(0.5, 1.5);
        g.beginPath();
        g.ellipse(rng.range(8, 120), rng.range(0, 512), r, r * 0.8, 0, 0, 7);
        g.fill();
      }
      // grass edges
      for (let i = 0; i < 700; i++) {
        g.fillStyle = `rgba(${rng.int(60, 100)},${rng.int(110, 150)},${rng.int(40, 70)},0.8)`;
        const side = rng.chance(0.5) ? rng.range(0, 12) : rng.range(116, 128);
        g.fillRect(side, rng.range(0, 512), 1.6, rng.range(3, 9));
      }
      grit(c, g, 0.08, 192);
      return colour('road', c);
    }),
  roadNormal: () => derived('road', Tex.road, 'n', 3.5, 0, 1024),
  roadRough: () => derived('road', Tex.road, 'r', 0.9, 0.25),
  asphalt: () =>
    memo('asphalt', () => {
      const [c, g] = mk(128, 512, Math.min(res, 2));
      const rng = new RNG(20);
      g.fillStyle = '#3d3d40';
      g.fillRect(0, 0, 128, 512);
      noise(g, 128, 512, 0.35, rng, 2);
      grain(c, g, 0.18, 201, 4, 2, 8);
      g.fillStyle = '#d8d2c0';
      g.fillRect(3, 0, 3, 512);
      g.fillRect(122, 0, 3, 512);
      g.fillStyle = '#e9c34a';
      for (let y = 0; y < 512; y += 64) g.fillRect(62, y, 4, 34);
      return tex(c);
    }),
  /** Tileable ripple normals; the water shader samples this twice at different scales and speeds. */
  waterNormal: () =>
    memo('waterNormal', () => {
      const S = 128 * Math.min(res, 4);
      const [c, g] = canvas(S, S);
      const img = g.createImageData(S, S);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const a = (x / S) * Math.PI * 2;
          const b = (y / S) * Math.PI * 2;
          const nx =
            Math.sin(a * 3 + Math.sin(b * 2) * 1.5) * 0.5 + Math.sin(a * 7 + b * 5) * 0.25 + Math.sin(a * 13 - b * 9 + Math.sin(b * 3)) * 0.12 + Math.sin(a * 23 + b * 17) * 0.05;
          const ny =
            Math.cos(b * 4 + Math.sin(a * 3) * 1.2) * 0.5 + Math.cos(b * 9 - a * 4) * 0.2 + Math.cos(b * 15 + a * 11) * 0.1 + Math.cos(b * 27 - a * 21) * 0.04;
          const i = (y * S + x) * 4;
          img.data[i] = 128 + nx * 90;
          img.data[i + 1] = 128 + ny * 90;
          img.data[i + 2] = 255;
          img.data[i + 3] = 255;
        }
      g.putImageData(img, 0, 0);
      return tex(c, true, false);
    }),
  rickshawArt: () =>
    memo('rickshawArt', () => {
      const [c, g] = canvas(256, 128);
      const rng = new RNG(21);
      const cols = ['#e63946', '#f4a261', '#2a9d8f', '#e9c46a', '#3a86ff', '#ff006e', '#8ac926'];
      g.fillStyle = '#1d3557';
      g.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 24; i++) {
        g.fillStyle = rng.pick(cols);
        g.beginPath();
        const x = rng.range(0, 256);
        const y = rng.range(0, 128);
        const r = rng.range(6, 18);
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          const rr = k % 2 ? r * 0.45 : r;
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        g.fill();
      }
      g.lineWidth = 6;
      g.strokeStyle = '#e9c46a';
      g.strokeRect(4, 4, 248, 120);
      g.lineWidth = 2;
      g.strokeStyle = '#e63946';
      g.strokeRect(12, 12, 232, 104);
      g.fillStyle = '#ffffff';
      g.font = `700 30px ${FONT}`;
      g.textAlign = 'center';
      g.fillText('মায়ের দোয়া', 128, 76);
      return tex(c, false);
    }),
};

export function signTexture(text: string, sub = '', bg = '#0f5132', fg = '#ffffff', w = 512, h = 160): THREE.CanvasTexture {
  const [c, g] = canvas(w, h);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(255,255,255,0.8)';
  g.lineWidth = 6;
  g.strokeRect(8, 8, w - 16, h - 16);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `700 ${Math.round(h * 0.34)}px ${FONT}`;
  g.fillText(text, w / 2, sub ? h * 0.4 : h / 2, w - 40);
  if (sub) {
    g.font = `500 ${Math.round(h * 0.18)}px ${FONT}`;
    g.fillText(sub, w / 2, h * 0.75, w - 40);
  }
  return tex(c, false);
}

/** Rahim's campaign poster: portrait silhouette, symbol (tea cup) and name. */
export function posterTexture(kalu = false): THREE.CanvasTexture {
  return memo(kalu ? 'posterK' : 'posterR', () => {
    const [c, g] = canvas(256, 360);
    g.fillStyle = kalu ? '#f1f1f1' : '#ffffff';
    g.fillRect(0, 0, 256, 360);
    g.fillStyle = '#111';
    g.font = `700 28px ${FONT}`;
    g.textAlign = 'center';
    g.fillText(kalu ? 'কালু ভাই' : 'রহিম ভাই', 128, 300);
    g.font = `500 17px ${FONT}`;
    g.fillText('চেয়ারম্যান পদপ্রার্থী', 128, 326);
    g.fillText(kalu ? 'মার্কা: ছাতা' : 'মার্কা: চায়ের কাপ', 128, 348);
    // portrait
    g.fillStyle = '#222';
    g.beginPath();
    g.ellipse(128, 120, 54, 66, 0, 0, 7);
    g.fill();
    g.fillStyle = '#ddd';
    g.beginPath();
    g.ellipse(128, 118, 46, 58, 0, 0, 7);
    g.fill();
    g.fillStyle = '#222';
    g.fillRect(70, 186, 116, 60);
    g.beginPath();
    g.ellipse(128, 70, 48, 24, 0, Math.PI, 0);
    g.fill();
    g.fillRect(104, 126, 18, 4);
    g.fillRect(136, 126, 18, 4);
    g.fillRect(108, 108, 12, 6);
    g.fillRect(136, 108, 12, 6);
    if (kalu) {
      g.fillRect(100, 104, 56, 12); // sunglasses
      g.fillRect(110, 150, 36, 7); // moustache
    }
    g.fillRect(118, 158, 22, 3);
    // symbol
    g.save();
    g.translate(212, 230);
    g.fillStyle = '#111';
    if (kalu) {
      g.beginPath();
      g.arc(0, 0, 26, Math.PI, 0);
      g.fill();
      g.fillRect(-1.5, 0, 3, 28);
    } else {
      g.fillRect(-18, -12, 30, 26);
      g.beginPath();
      g.arc(14, 0, 8, -1.4, 1.4);
      g.lineWidth = 4;
      g.strokeStyle = '#111';
      g.stroke();
      g.fillRect(-24, 14, 42, 4);
    }
    g.restore();
    g.strokeStyle = '#111';
    g.lineWidth = 4;
    g.strokeRect(4, 4, 248, 352);
    return tex(c, false);
  }) as THREE.CanvasTexture;
}

/** Bunting flags strip texture. */
export function buntingTexture(): THREE.Texture {
  return memo('bunting', () => {
    const [c, g] = canvas(512, 64);
    const cols = ['#e63946', '#2a9d8f', '#e9c46a', '#ffffff', '#3a86ff', '#ff7b00'];
    for (let i = 0; i < 16; i++) {
      g.fillStyle = cols[i % cols.length];
      g.beginPath();
      g.moveTo(i * 32 + 2, 4);
      g.lineTo(i * 32 + 30, 4);
      g.lineTo(i * 32 + 16, 60);
      g.fill();
    }
    g.fillStyle = '#333';
    g.fillRect(0, 0, 512, 4);
    const t = tex(c);
    return t;
  });
}

/**
 * Character atlas (512x512) in 4x4 cells of 128px:
 * 0 plain, 1 check (lungi/gamcha), 2 sari border, 3 face, 4 fabric weave, 5 hair, 6 police khaki, 7 panjabi embroidery.
 */
export function characterAtlas(): THREE.Texture {
  return memo('charAtlas', () => {
    const [c, g] = canvas(512, 512);
    const rng = new RNG(31);
    const cell = (i: number) => [(i % 4) * 128, Math.floor(i / 4) * 128] as const;
    // 0 plain
    let [x, y] = cell(0);
    g.fillStyle = '#fff';
    g.fillRect(x, y, 128, 128);
    // 1 check
    [x, y] = cell(1);
    g.fillStyle = '#fff';
    g.fillRect(x, y, 128, 128);
    for (let k = 0; k < 128; k += 16) {
      g.fillStyle = 'rgba(0,0,0,0.38)';
      g.fillRect(x + k, y, 7, 128);
      g.fillRect(x, y + k, 128, 7);
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(x + k + 10, y, 2, 128);
      g.fillRect(x, y + k + 10, 128, 2);
    }
    // 2 sari border
    [x, y] = cell(2);
    g.fillStyle = '#fff';
    g.fillRect(x, y, 128, 128);
    for (let k = 0; k < 128; k += 12) {
      g.fillStyle = 'rgba(0,0,0,0.12)';
      g.beginPath();
      g.arc(x + k + 6, y + 40, 4, 0, 7);
      g.fill();
    }
    g.fillStyle = 'rgba(120,10,10,0.85)';
    g.fillRect(x, y + 96, 128, 32);
    g.fillStyle = 'rgba(255,215,80,0.95)';
    g.fillRect(x, y + 100, 128, 4);
    g.fillRect(x, y + 118, 128, 3);
    // 3 face: sphere u=0.25 is front; cell spans full u range so face drawn at 25% width.
    [x, y] = cell(3);
    g.fillStyle = '#fff';
    g.fillRect(x, y, 128, 128);
    const fx = x + 32;
    const fy = y + 64;
    g.fillStyle = 'rgba(0,0,0,0.08)';
    g.beginPath();
    g.ellipse(fx, fy + 10, 14, 20, 0, 0, 7);
    g.fill();
    g.fillStyle = '#f4f1ec';
    g.beginPath();
    g.ellipse(fx - 7, fy - 4, 4.2, 2.6, 0, 0, 7);
    g.ellipse(fx + 7, fy - 4, 4.2, 2.6, 0, 0, 7);
    g.fill();
    g.fillStyle = '#1a0f08';
    g.beginPath();
    g.arc(fx - 7, fy - 4, 1.9, 0, 7);
    g.arc(fx + 7, fy - 4, 1.9, 0, 7);
    g.fill();
    g.fillStyle = 'rgba(30,15,5,0.85)';
    g.fillRect(fx - 11, fy - 10, 8, 1.8);
    g.fillRect(fx + 3, fy - 10, 8, 1.8);
    g.fillStyle = 'rgba(120,40,30,0.7)';
    g.fillRect(fx - 4.5, fy + 9, 9, 1.8);
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(fx - 1, fy - 2, 2, 8);
    // 4 fabric weave
    [x, y] = cell(4);
    g.fillStyle = '#fff';
    g.fillRect(x, y, 128, 128);
    for (let k = 0; k < 900; k++) {
      g.fillStyle = `rgba(0,0,0,${rng.range(0.02, 0.09)})`;
      g.fillRect(x + rng.range(0, 128), y + rng.range(0, 128), rng.range(1, 3), 1);
    }
    // 5 hair
    [x, y] = cell(5);
    g.fillStyle = '#ddd';
    g.fillRect(x, y, 128, 128);
    for (let k = 0; k < 500; k++) {
      g.strokeStyle = `rgba(0,0,0,${rng.range(0.1, 0.4)})`;
      const sx = x + rng.range(0, 128);
      g.beginPath();
      g.moveTo(sx, y + rng.range(0, 128));
      g.lineTo(sx + rng.range(-4, 4), y + rng.range(0, 128));
      g.stroke();
    }
    // 6 khaki with pockets
    [x, y] = cell(6);
    g.fillStyle = '#fff';
    g.fillRect(x, y, 128, 128);
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    g.lineWidth = 2;
    g.strokeRect(x + 18, y + 30, 26, 22);
    g.strokeRect(x + 84, y + 30, 26, 22);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x + 62, y, 3, 128);
    for (let k = 0; k < 5; k++) g.fillRect(x + 60, y + 14 + k * 22, 7, 7);
    // 7 panjabi embroidery placket
    [x, y] = cell(7);
    g.fillStyle = '#fff';
    g.fillRect(x, y, 128, 128);
    g.fillStyle = 'rgba(0,0,0,0.05)';
    for (let k = 0; k < 400; k++) g.fillRect(x + rng.range(0, 128), y + rng.range(0, 128), 2, 1);
    g.strokeStyle = 'rgba(150,110,30,0.75)';
    g.lineWidth = 1.5;
    for (let k = 0; k < 8; k++) {
      g.beginPath();
      g.arc(x + 32, y + 8 + k * 8, 3, 0, 7);
      g.stroke();
    }
    const t = tex(c, false);
    t.anisotropy = 2;
    return t;
  });
}

export function atlasRect(i: number): [number, number, number, number] {
  // u0, v0, u1, v1 in texture space (v flipped for three.js)
  const cx = i % 4;
  const cy = Math.floor(i / 4);
  const pad = 1 / 512;
  return [cx / 4 + pad, 1 - (cy + 1) / 4 + pad, (cx + 1) / 4 - pad, 1 - cy / 4 - pad];
}

export function glowSprite(): THREE.Texture {
  return memo('glow', () => {
    const [c, g] = canvas(64, 64);
    const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    return tex(c, false);
  });
}

export function starSprite(): THREE.Texture {
  return memo('starSprite', () => {
    const [c, g] = canvas(64, 64);
    g.fillStyle = '#ffd23f';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
      const r = k % 2 ? 12 : 30;
      g.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r);
    }
    g.fill();
    g.strokeStyle = '#7a4b00';
    g.lineWidth = 3;
    g.stroke();
    return tex(c, false);
  });
}

/** Builds the large surface textures up front so the loading screen can name this step (they dominate texture time on High). */
export function warmTextures(): void {
  Tex.ground();
  Tex.groundNormal();
  Tex.tin();
  Tex.tinNormal();
  Tex.tinRough();
  Tex.brick();
  Tex.brickNormal();
  Tex.brickRough();
  Tex.mud();
  Tex.mudNormal();
  Tex.mudRough();
  Tex.road();
  Tex.roadNormal();
  Tex.roadRough();
  Tex.wood();
  Tex.woodNormal();
  Tex.waterNormal();
}
