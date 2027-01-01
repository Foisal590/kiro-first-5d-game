// Building and prop factories. Static parts go into the Batch; colliders into CollisionWorld.
import * as THREE from 'three';
import { Batch, box, type MatKey } from './kit';
import type { CollisionWorld } from './collide';
import { heightAt } from './height';
import { RNG } from '../core/rng';
import { signTexture } from './textures';
import { mergeStatic } from '../entities/vehicle';

export interface Ctx {
  batch: Batch;
  col: CollisionWorld;
  scene: THREE.Object3D;
  rng: RNG;
  lights: THREE.Vector3[]; // night light positions (glow cards)
  smoke: THREE.Vector3[];
}

const cyl = (r0: number, r1: number, h: number, s = 8) => new THREE.CylinderGeometry(r1, r0, h, s);

/** Rotate a local offset by yaw and add to origin. */
function at(ox: number, oz: number, lx: number, lz: number, rot: number): [number, number] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return [ox + lx * c + lz * s, oz - lx * s + lz * c];
}

/** Separate stream for decoration so adding props never shifts the placement RNG (ctx.rng). */
const deco = new RNG(5151);
let potGeo: THREE.BufferGeometry | null = null;
let jarGeo: THREE.BufferGeometry | null = null;
/** Terracotta pot (kolshi) and water jar profiles, built once and reused by the batcher. */
function pots(): { pot: THREE.BufferGeometry; jar: THREE.BufferGeometry } {
  if (!potGeo) {
    const V = THREE.Vector2;
    potGeo = new THREE.LatheGeometry([new V(0, 0), new V(0.16, 0.0), new V(0.24, 0.12), new V(0.27, 0.26), new V(0.2, 0.4), new V(0.12, 0.46), new V(0.15, 0.5), new V(0.13, 0.52)], 10);
    jarGeo = new THREE.LatheGeometry([new V(0, 0), new V(0.12, 0), new V(0.2, 0.1), new V(0.22, 0.22), new V(0.16, 0.34), new V(0.1, 0.4), new V(0.12, 0.43)], 10);
  }
  return { pot: potGeo, jar: jarGeo! };
}

/** Water pots, a basket and a bucket by a doorstep. */
export function doorstepClutter(ctx: Ctx, x: number, z: number, y: number, rot: number, lx: number, lz: number): void {
  const { pot, jar } = pots();
  const [a, b] = at(x, z, lx, lz, rot);
  ctx.batch.add(pot, 'mud', a, y, b, deco.range(0, 6), 0xb5653a);
  const [c, d] = at(x, z, lx + 0.42, lz + 0.1, rot);
  ctx.batch.add(jar, 'mud', c, y, d, deco.range(0, 6), 0x9a4f30);
  const [e, f] = at(x, z, lx - 0.5, lz + 0.05, rot);
  ctx.batch.add(cyl(0.2, 0.28, 0.3, 9), 'bamboo', e, y + 0.15, f, 0, 0xc8a870);
}

/** Window with frame, sill, lintel and two shutters on the local front (+z) face. */
export function windowAt(ctx: Ctx, x: number, z: number, y: number, rot: number, lx: number, lz: number, w: number, h: number, frameCol: number, glowCol = 0xffb347, open = 0.5): void {
  const [fx, fz] = at(x, z, lx, lz, rot);
  const t = 0.07;
  ctx.batch.add(box(w, h, 0.05), 'dark', fx, y, fz, rot, 0x1a1410);
  ctx.batch.add(box(w - 0.14, h - 0.14, 0.02), 'glow', ...at3(fx, y, fz, 0, 0.03, rot).map((v, i) => (i === 1 ? y : v)) as [number, number, number], rot, glowCol);
  for (const sy of [-1, 1]) ctx.batch.add(box(w + 0.1, t, 0.09), 'wood', ...at3(fx, y + (sy * (h - t)) / 2, fz, 0, 0.02, rot).map((v, i) => (i === 1 ? y + (sy * (h - t)) / 2 : v)) as [number, number, number], rot, frameCol);
  for (const sx of [-1, 1]) {
    const [px, pz] = at(fx, fz, (sx * (w - t)) / 2, 0.02, rot);
    ctx.batch.add(box(t, h, 0.09), 'wood', px, y, pz, rot, frameCol);
  }
  // cross bar and sill
  ctx.batch.add(box(0.03, h - 0.1, 0.06), 'wood', fx, y, fz, rot, frameCol);
  const [sx0, sz0] = at(fx, fz, 0, 0.1, rot);
  ctx.batch.add(box(w + 0.28, 0.06, 0.2), 'concrete', sx0, y - h / 2 - 0.04, sz0, rot, 0xcfc6b4);
  // shutters hinged open
  for (const sx of [-1, 1]) {
    const [hx, hz] = at(fx, fz, sx * (w / 2 + 0.03), 0.04, rot);
    const [cx, cz] = at(hx, hz, sx * (w / 4) * Math.cos(open), (w / 4) * Math.sin(open), rot);
    ctx.batch.add(box(w / 2, h, 0.04), 'wood', cx, y, cz, rot - sx * open, frameCol);
  }
}

/** Panelled door with frame, step and handle on the local front face. */
export function doorAt(ctx: Ctx, x: number, z: number, y: number, rot: number, lx: number, lz: number, w: number, h: number, col: number): void {
  const [dx, dz] = at(x, z, lx, lz, rot);
  ctx.batch.add(box(w, h, 0.06), 'wood', dx, y + h / 2, dz, rot, col);
  const [px, pz] = at(dx, dz, 0, 0.04, rot);
  for (const sy of [0.28, 0.74]) ctx.batch.add(box(w * 0.7, h * 0.3, 0.03), 'wood', px, y + h * sy + 0.1, pz, rot, col, 0, 0, 0.92, 0.92, 1);
  for (const sx of [-1, 1]) {
    const [fx, fz] = at(dx, dz, sx * (w / 2 + 0.05), 0.01, rot);
    ctx.batch.add(box(0.1, h + 0.1, 0.1), 'wood', fx, y + h / 2, fz, rot, 0x4a3320);
  }
  const [tx, tz] = at(dx, dz, 0, 0.01, rot);
  ctx.batch.add(box(w + 0.3, 0.1, 0.1), 'wood', tx, y + h + 0.05, tz, rot, 0x4a3320);
  const [kx, kz] = at(dx, dz, w * 0.34, 0.09, rot);
  ctx.batch.add(new THREE.SphereGeometry(0.035, 5, 4), 'metal', kx, y + h * 0.5, kz, 0, 0xc9a24a);
  const [sx, sz] = at(dx, dz, 0, 0.3, rot);
  ctx.batch.add(box(w + 0.4, 0.12, 0.55), 'concrete', sx, y + 0.06, sz, rot, 0xc9c0ae);
}

/** Sagging rope between two posts with a few hanging cloths. */
export function clothesline(ctx: Ctx, x: number, z: number, rot: number, len: number, y0: number): void {
  const y = heightAt(x, z);
  for (const s of [-1, 1]) {
    const [px, pz] = at(x, z, (s * len) / 2, 0, rot);
    ctx.batch.add(cyl(0.04, 0.05, 2.1, 5), 'bamboo', px, heightAt(px, pz) + 1.05, pz, 0, 0xd8c08a);
  }
  const cols = [0xe8e0d0, 0xd9534f, 0x4f81bd, 0xf0c040, 0x7fb069, 0xffffff];
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const [cx, cz] = at(x, z, (t - 0.5) * len, 0, rot);
    const sag = Math.sin(t * Math.PI) * 0.12;
    ctx.batch.add(box(0.1, 0.03, 0.03), 'dark', cx, y + y0 + 0.9 - sag, cz, rot, 0x222222);
    if (i % 3 !== 2) ctx.batch.add(box(0.45, 0.65, 0.02), 'cloth', cx, y + y0 + 0.55 - sag, cz, rot, deco.pick(cols));
  }
  ctx.batch.add(box(len, 0.012, 0.012), 'dark', x, y + y0 + 0.92, z, rot, 0x333333);
}

export function gableRoof(ctx: Ctx, x: number, y: number, z: number, rot: number, w: number, d: number, rise: number, key: MatKey, color: number, over = 0.45): void {
  const half = d / 2 + over;
  const slope = Math.hypot(half, rise);
  const ang = Math.atan2(rise, half);
  for (const side of [1, -1]) {
    const g = box(w + over * 2, 0.05, slope, 1.2);
    const [px, pz] = at(x, z, 0, (side * half) / 2, rot);
    ctx.batch.add(g, key, px, y + rise / 2, pz, rot, color, side * ang);
  }
  // rolled ridge cap, eave boards and (for tin) raised corrugation ribs
  ctx.batch.add(new THREE.CylinderGeometry(0.15, 0.15, w + over * 2 + 0.1, 6), key, x, y + rise + 0.05, z, rot, 0x8a8a8a, 0, Math.PI / 2);
  for (const side of [1, -1]) {
    const [ex, ez] = at(x, z, 0, side * (half - 0.02), rot);
    ctx.batch.add(box(w + over * 2, 0.14, 0.05), 'wood', ex, y + 0.02, ez, rot, 0x5a3f28);
  }
  if (key === 'tin' || key === 'tinPaint') {
    const n = Math.max(3, Math.floor((w + over * 2) / 0.8));
    for (let i = 0; i < n; i++) {
      const lx = -(w + over * 2) / 2 + ((i + 0.5) * (w + over * 2)) / n;
      for (const side of [1, -1]) {
        const [px, pz] = at(x, z, lx, (side * half) / 2, rot);
        ctx.batch.add(box(0.05, 0.04, slope), key, px, y + rise / 2 + 0.04, pz, rot, color, side * ang);
      }
    }
  }
  // gable triangles (tin or bamboo)
  const tri = new THREE.BufferGeometry();
  const hw = w / 2;
  const pos = new Float32Array([-hw, 0, d / 2, -hw, 0, -d / 2, -hw, rise, 0, hw, 0, -d / 2, hw, 0, d / 2, hw, rise, 0]);
  tri.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 1, 1, 0, 0, 2, 0, 1, 1]), 2));
  tri.computeVertexNormals();
  ctx.batch.add(tri, key === 'thatch' ? 'bamboo' : 'tin', x, y, z, rot, color);
}

export function hipRoof(ctx: Ctx, x: number, y: number, z: number, rot: number, w: number, d: number, rise: number, key: MatKey, color: number): void {
  const g = new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.6, rise, 4, 1, true);
  g.rotateY(Math.PI / 4);
  g.scale(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414);
  ctx.batch.add(g, key, x, y + rise / 2, z, rot, color);
}

/** Door + windows on the front (+z local) face. */
function openings(ctx: Ctx, x: number, z: number, y: number, rot: number, w: number, d: number, h: number, doorCol: number): void {
  doorAt(ctx, x, z, y, rot, 0, d / 2 + 0.03, 0.9, 1.9, doorCol);
  for (const sx of [-1, 1]) {
    windowAt(ctx, x, z, y + h * 0.58, rot, sx * w * 0.3, d / 2 + 0.03, 0.75, 0.7, doorCol, 0xffb347, 0.5);
    const [gx, gz] = at(x, z, sx * w * 0.3, d / 2 + 0.06, rot);
    if (ctx.rng.chance(0.25)) ctx.lights.push(new THREE.Vector3(gx, y + h * 0.58, gz));
  }
}

export type HouseStyle = 'tin' | 'tinPainted' | 'mud' | 'bamboo' | 'pucca';

const TIN_PAINTS = [0x3f7f6a, 0x2c5f8a, 0x9c3b30, 0x6a8f3a, 0x8a6a2a, 0x335577, 0xa0522d];

export function house(ctx: Ctx, x: number, z: number, rot: number, style: HouseStyle, w = 6, d = 4.5): void {
  const rng = ctx.rng;
  const y = heightAt(x, z);
  const plinth = 0.45;
  const h = 2.5;
  // plinth (mud/brick)
  ctx.batch.add(box(w + 1.4, plinth + 0.3, d + 1.6), style === 'pucca' ? 'brick' : 'mud', x, y + plinth / 2 - 0.15, z, rot, 0xe0c9a6);
  const wallKey: MatKey = style === 'tin' ? 'tin' : style === 'tinPainted' ? 'tinPaint' : style === 'mud' ? 'mud' : style === 'bamboo' ? 'bamboo' : 'plaster';
  const wallCol = style === 'tinPainted' ? rng.pick(TIN_PAINTS) : style === 'pucca' ? rng.pick([0xf2e6c8, 0xd8e8d0, 0xf0d0c0, 0xcfe0ea]) : style === 'tin' ? 0xd9d9d9 : 0xffffff;
  ctx.batch.add(box(w, h, d), wallKey, x, y + plinth + h / 2, z, rot, wallCol);
  openings(ctx, x, z, y + plinth, rot, w, d, h, rng.pick([0x5a3a22, 0x2f5e4e, 0x3b4f7a, 0x7a2f2f]));
  if (style === 'pucca') {
    ctx.batch.add(box(w + 0.3, 0.25, d + 0.3), 'concrete', x, y + plinth + h + 0.12, z, rot, 0xdddddd);
    ctx.batch.add(box(w + 0.3, 0.5, 0.15), 'plaster', ...at(x, z, 0, d / 2 + 0.08, rot).flatMap((v, i) => (i === 0 ? [v, y + plinth + h + 0.45] : [v])) as [number, number, number], rot, wallCol);
    // rooftop water tank and rods (very local!)
    const [tx, tz] = at(x, z, w * 0.3, -d * 0.2, rot);
    ctx.batch.add(cyl(0.5, 0.5, 0.9, 10), 'paint', tx, y + plinth + h + 0.7, tz, 0, 0x2a2a2a);
    for (let i = 0; i < 4; i++) {
      const [rx, rz] = at(x, z, -w / 2 + 0.2 + i * 0.3, -d / 2 + 0.2, rot);
      ctx.batch.add(cyl(0.015, 0.015, 0.8, 4), 'metal', rx, y + plinth + h + 0.6, rz, 0, 0x6b4a3a);
    }
  } else if (style === 'mud' && rng.chance(0.5)) {
    hipRoof(ctx, x, y + plinth + h, z, rot, w + 1.2, d + 1.2, 1.7, 'thatch', 0xffffff);
  } else {
    const roofCol = rng.chance(0.6) ? 0xcfcfcf : rng.pick([0x9a4a3a, 0x3a6a5a, 0x8a8a8a]);
    gableRoof(ctx, x, y + plinth + h, z, rot, w, d, 1.35, 'tin', roofCol);
  }
  // veranda with bamboo posts and lean-to
  if (style !== 'pucca' && rng.chance(0.6)) {
    for (const sx of [-0.45, 0, 0.45]) {
      const [px, pz] = at(x, z, sx * w, d / 2 + 1.3, rot);
      ctx.batch.add(cyl(0.06, 0.06, 2.2, 6), 'bamboo', px, y + plinth + 1.1, pz, 0, 0xd8c08a);
    }
    const [vx, vz] = at(x, z, 0, d / 2 + 0.8, rot);
    ctx.batch.add(box(w, 0.04, 1.8, 1.2), 'tin', vx, y + plinth + 2.25, vz, rot, 0xbdbdbd, -0.18);
  }
  // plinth trim, corner posts, eave beam
  ctx.batch.add(box(w + 0.1, 0.12, d + 0.1), 'concrete', x, y + plinth + 0.06, z, rot, style === 'pucca' ? 0xcfc8b8 : 0xbfae92);
  if (style !== 'pucca') {
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
      const [px, pz] = at(x, z, (lx * w) / 2, (lz * d) / 2, rot);
      ctx.batch.add(box(0.14, h, 0.14), 'wood', px, y + plinth + h / 2, pz, rot, 0x5a3f28);
    }
    ctx.batch.add(box(w + 0.2, 0.14, d + 0.2), 'wood', x, y + plinth + h - 0.07, z, rot, 0x5a3f28);
  } else {
    ctx.batch.add(box(w + 0.12, 0.18, d + 0.12), 'concrete', x, y + plinth + h * 0.55, z, rot, 0xe8e0d0);
  }
  doorstepClutter(ctx, x, z, y + plinth, rot, w * 0.32, d / 2 + 0.55);
  if (deco.chance(0.4)) { const [cx, cz] = at(x, z, 0, d / 2 + 3.2, rot); clothesline(ctx, cx, cz, rot, w * 0.8, 0.7); }
  ctx.col.addBox(x, z, w + 0.4, d + 0.4, -rot);
}

export function haystack(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  const g = new THREE.LatheGeometry([new THREE.Vector2(0, 0), new THREE.Vector2(1.5, 0.1), new THREE.Vector2(1.6, 1.4), new THREE.Vector2(1.1, 2.6), new THREE.Vector2(0.15, 3.4), new THREE.Vector2(0.0, 3.5)], 12);
  ctx.batch.add(g, 'straw', x, y, z, ctx.rng.range(0, 6), 0xe8d29a);
  ctx.batch.add(cyl(0.04, 0.04, 1, 4), 'wood', x, y + 3.8, z, 0, 0x5a4030);
  ctx.col.addCircle(x, z, 1.5);
}

export function tubewell(ctx: Ctx, x: number, z: number, safe = false): THREE.Group {
  const grp = new THREE.Group();
  const y = heightAt(x, z);
  const base = new THREE.Mesh(box(1.4, 0.15, 1.4), new THREE.MeshStandardMaterial({ color: 0x9a9a95, roughness: 0.9 }));
  base.position.set(0, 0.07, 0);
  const pipeMat = new THREE.MeshStandardMaterial({ color: safe ? 0x2e8b57 : 0xb03a2e, roughness: 0.5, metalness: 0.5 });
  const pipe = new THREE.Mesh(cyl(0.06, 0.06, 0.9, 8), pipeMat);
  pipe.position.y = 0.6;
  const head = new THREE.Mesh(box(0.18, 0.3, 0.4), pipeMat);
  head.position.set(0, 1.1, 0.08);
  const spout = new THREE.Mesh(cyl(0.035, 0.035, 0.3, 6), pipeMat);
  spout.rotation.x = Math.PI / 2;
  spout.position.set(0, 0.98, 0.32);
  const handle = new THREE.Mesh(cyl(0.02, 0.02, 0.9, 5), pipeMat);
  handle.rotation.x = Math.PI / 2 - 0.3;
  handle.position.set(0, 1.28, -0.4);
  grp.add(base, pipe, head, spout, handle);
  grp.position.set(x, y, z);
  grp.traverse((m) => ((m as THREE.Mesh).castShadow = true));
  mergeStatic(grp, []);
  ctx.scene.add(grp);
  ctx.col.addCircle(x, z, 0.45);
  return grp;
}

export function sign(ctx: Ctx, x: number, z: number, rot: number, text: string, sub = '', h = 2.4, bg = '#0f5132', w = 2.6): THREE.Mesh {
  const y = heightAt(x, z);
  for (const s of [-1, 1]) {
    const [px, pz] = at(x, z, (s * w) / 2 - s * 0.1, 0, rot);
    ctx.batch.add(cyl(0.05, 0.05, h, 6), 'metal', px, y + h / 2, pz, 0, 0x555555);
  }
  const mat = new THREE.MeshStandardMaterial({ map: signTexture(text, sub, bg), roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.31), mat);
  m.position.set(x, y + h - 0.2, z);
  m.rotation.y = rot;
  ctx.scene.add(m);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.31), new THREE.MeshStandardMaterial({ color: 0x333333 }));
  back.position.copy(m.position);
  back.rotation.y = rot + Math.PI;
  ctx.scene.add(back);
  return m;
}

export function wallSign(ctx: Ctx, x: number, y: number, z: number, rot: number, text: string, sub: string, w: number, bg = '#0f5132'): void {
  const mat = new THREE.MeshStandardMaterial({ map: signTexture(text, sub, bg, '#ffffff', 768, 160), roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.21), mat);
  m.position.set(x, y, z);
  m.rotation.y = rot;
  ctx.scene.add(m);
}

export function bdFlag(ctx: Ctx, x: number, z: number, h = 7): THREE.Mesh {
  const y = heightAt(x, z);
  ctx.batch.add(cyl(0.05, 0.07, h, 8), 'metal', x, y + h / 2, z, 0, 0xcccccc);
  const c = document.createElement('canvas');
  c.width = 200;
  c.height = 120;
  const g = c.getContext('2d')!;
  g.fillStyle = '#006a4e';
  g.fillRect(0, 0, 200, 120);
  g.fillStyle = '#f42a41';
  g.beginPath();
  g.arc(90, 60, 40, 0, 7);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9, 10, 1), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
  flag.position.set(x + 0.78, y + h - 0.5, z);
  flag.userData.wave = true;
  flag.castShadow = true;
  ctx.scene.add(flag);
  ctx.col.addCircle(x, z, 0.2);
  return flag;
}

export function upOffice(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  const w = 18;
  const d = 9;
  const rot = 0;
  ctx.batch.add(box(w + 2, 0.7, d + 4), 'concrete', x, y + 0.2, z, rot, 0xcfc8b8);
  for (let f = 0; f < 2; f++) {
    const fy = y + 0.55 + f * 3.3;
    ctx.batch.add(box(w, 3.2, d), 'plaster', x, fy + 1.6, z, rot, 0xf3dfa2);
    ctx.batch.add(box(w + 0.4, 0.25, d + 3.2), 'concrete', x, fy + 3.25, z + 1.4, rot, 0xe6e6e0);
    // green trim band
    ctx.batch.add(box(w + 0.05, 0.3, d + 0.05), 'paint', x, fy + 2.9, z, rot, 0x2e7d4f);
    for (let i = 0; i < 7; i++) {
      const wx = x - w / 2 + 1.5 + i * 2.5;
      ctx.batch.add(box(1.1, 1.4, 0.08), 'wood', wx, fy + 1.7, z + d / 2 + 0.03, rot, 0x2e5e4e);
      ctx.batch.add(box(0.9, 1.2, 0.02), 'glow', wx, fy + 1.7, z + d / 2 + 0.08, rot, 0xfff1c0);
      // veranda columns with base and capital, window sill, lintel and frame
      ctx.batch.add(box(0.35, 3.2, 0.35), 'plaster', wx + 1.25, fy + 1.6, z + d / 2 + 2.8, 0, 0xf7f0e0);
      ctx.batch.add(box(0.55, 0.22, 0.55), 'concrete', wx + 1.25, fy + 0.11, z + d / 2 + 2.8, 0, 0xe6e0d0);
      ctx.batch.add(box(0.55, 0.22, 0.55), 'concrete', wx + 1.25, fy + 3.1, z + d / 2 + 2.8, 0, 0xe6e0d0);
      ctx.batch.add(box(1.5, 0.08, 0.26), 'concrete', wx, fy + 0.95, z + d / 2 + 0.12, 0, 0xe6e0d0);
      ctx.batch.add(box(1.4, 0.14, 0.14), 'concrete', wx, fy + 2.48, z + d / 2 + 0.08, 0, 0xe6e0d0);
      for (const fx of [-0.6, 0.6]) ctx.batch.add(box(0.1, 1.5, 0.12), 'wood', wx + fx, fy + 1.7, z + d / 2 + 0.08, 0, 0x244d3e);
      ctx.batch.add(box(1.1, 0.06, 0.12), 'wood', wx, fy + 1.7, z + d / 2 + 0.08, 0, 0x244d3e);
    }
    // railing
    if (f === 1) ctx.batch.add(box(w, 0.9, 0.12), 'plaster', x, fy + 0.45, z + d / 2 + 2.9, 0, 0xf7f0e0);
  }
  doorAt(ctx, x - 0.5, z, y + 0.55, rot, 0, d / 2 + 0.04, 1.4, 2.3, 0x5a3a22);
  // entrance steps, roof parapet and cornice
  for (let i = 0; i < 3; i++) ctx.batch.add(box(5 - i * 0.5, 0.2, 1 + (2 - i) * 0.5), 'concrete', x - 0.5, y + 0.1 + i * 0.1, z + d / 2 + 3.4 - i * 0.3 + 1.2, 0, 0xd6d0c0);
  ctx.batch.add(box(w + 0.8, 0.5, d + 0.8), 'concrete', x, y + 0.55 + 6.6 + 0.25, z, rot, 0xe6e6e0);
  ctx.batch.add(box(w + 1.0, 0.12, d + 1.0), 'paint', x, y + 0.55 + 6.6 + 0.56, z, rot, 0x2e7d4f);
  wallSign(ctx, x, y + 7.6, z + d / 2 + 2.9, 0, 'নিজামপুর ইউনিয়ন পরিষদ', 'কার্যালয় · স্থাপিত ১৯৬২', 9, '#0f5132');
  ctx.lights.push(new THREE.Vector3(x, y + 3.2, z + d / 2 + 2));
  bdFlag(ctx, x + 12, z + 9, 9);
  // boundary wall with gate gap
  for (const [wx, wz, ww, wd] of [
    [x - 15, z + 13, 12, 0.4], [x + 15, z + 13, 12, 0.4], [x - 21, z, 0.4, 26], [x + 21, z, 0.4, 26], [x, z - 13, 42, 0.4],
  ] as [number, number, number, number][]) {
    ctx.batch.add(box(ww, 1.3, wd), 'plaster', wx, heightAt(wx, wz) + 0.6, wz, 0, 0xe8e0c8);
    ctx.col.addBox(wx, wz, ww, wd);
  }
  ctx.col.addBox(x, z, w + 0.4, d + 0.4);
  // notice board: the open budget wall
  ctx.batch.add(box(3, 1.6, 0.12), 'wood', x + 6, y + 1.8, z + d / 2 + 3.6, 0, 0x4a3020);
}

export function school(ctx: Ctx, x: number, z: number): { roof: THREE.Group } {
  const y = heightAt(x, z);
  const w = 30;
  const d = 7;
  ctx.batch.add(box(w + 2, 0.6, d + 4), 'brick', x, y + 0.15, z, 0, 0xffffff);
  ctx.batch.add(box(w, 3, d), 'brick', x, y + 0.45 + 1.5, z, 0, 0xffffff);
  for (let i = 0; i < 6; i++) {
    const wx = x - w / 2 + 2.5 + i * 5;
    ctx.batch.add(box(1.2, 2.1, 0.08), 'wood', wx, y + 1.5, z + d / 2 + 0.04, 0, 0x2a5d8a);
    ctx.batch.add(box(1.4, 1.2, 0.08), 'wood', wx + 2.3, y + 2.0, z + d / 2 + 0.04, 0, 0x2a5d8a);
    ctx.batch.add(box(0.3, 3, 0.3), 'plaster', wx + 1.2, y + 1.95, z + d / 2 + 2, 0, 0xf0f0e8);
    // sills, lintels and window grilles
    for (const [gx, gw, gy, gh] of [[wx, 1.2, 1.5, 2.1], [wx + 2.3, 1.4, 2.0, 1.2]] as [number, number, number, number][]) {
      ctx.batch.add(box(gw + 0.3, 0.08, 0.24), 'concrete', gx, gy - gh / 2 - 0.02, z + d / 2 + 0.12, 0, 0xe0dccd);
      ctx.batch.add(box(gw + 0.3, 0.12, 0.2), 'concrete', gx, gy + gh / 2 + 0.06, z + d / 2 + 0.1, 0, 0xe0dccd);
    }
    for (let k = -2; k <= 2; k++) ctx.batch.add(box(0.025, 1.2, 0.03), 'metal', wx + 2.3 + k * 0.26, 2.0 + y, z + d / 2 + 0.1, 0, 0x2a2a2a);
  }
  ctx.batch.add(box(w + 0.6, 0.25, d + 0.6), 'concrete', x, y + 3.55, z, 0, 0xcfc8b8);
  ctx.batch.add(box(w + 0.1, 0.12, d + 0.1), 'paint', x, y + 0.75, z, 0, 0xcdb89a);
  ctx.batch.add(box(10, 0.2, 1.2), 'concrete', x, y + 0.1, z + d / 2 + 2.6, 0, 0xcfc8b8);
  // roof is a separate group: the leaking patched version swaps for a fresh one in Ch6
  const roof = new THREE.Group();
  ctx.scene.add(roof);
  ctx.col.addBox(x, z, w + 0.4, d + 0.4);
  wallSign(ctx, x, y + 4.0, z + d / 2 + 3.2, 0, 'নিজামপুর সরকারি প্রাথমিক বিদ্যালয়', 'ভোটকেন্দ্র ও বন্যা আশ্রয়কেন্দ্র', 10, '#7a1f1f');
  bdFlag(ctx, x + 18, z + 10, 8);
  return { roof };
}

export function schoolRoof(x: number, z: number, fresh: boolean): THREE.Group {
  const g = new THREE.Group();
  const y = heightAt(x, z) + 3.45;
  const mat = new THREE.MeshStandardMaterial({ color: fresh ? 0xb8c8d8 : 0x8a7f74, roughness: fresh ? 0.35 : 0.7, metalness: fresh ? 0.7 : 0.3 });
  const geo = box(32, 0.06, 6.2, 1.2);
  for (const side of [1, -1]) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y + 0.6, z + side * 2.9);
    m.rotation.x = side * 0.35;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }
  const ver = new THREE.Mesh(box(30, 0.05, 4), mat);
  ver.position.set(x, y - 0.4, z + 5.4);
  ver.rotation.x = -0.12;
  ver.castShadow = true;
  g.add(ver);
  if (!fresh) {
    const patchMat = new THREE.MeshStandardMaterial({ color: 0x3a5f9a, roughness: 0.9 });
    const rng = new RNG(5);
    for (let i = 0; i < 9; i++) {
      const p = new THREE.Mesh(box(rng.range(1, 2.4), 0.03, rng.range(0.8, 1.6)), patchMat);
      const side = rng.chance(0.5) ? 1 : -1;
      p.position.set(x + rng.range(-14, 14), y + 0.66, z + side * 2.9);
      p.rotation.x = side * 0.35;
      g.add(p);
    }
  }
  return g;
}

export function mosque(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  ctx.batch.add(box(16, 0.6, 14), 'concrete', x, y + 0.2, z, 0, 0xe8e8e0);
  ctx.batch.add(box(12, 5, 10), 'plaster', x, y + 3, z, 0, 0xfafaf5);
  for (let i = 0; i < 5; i++) {
    const ax = x - 4.8 + i * 2.4;
    ctx.batch.add(box(1.4, 2.8, 0.1), 'dark', ax, y + 1.9, z + 5.04, 0, 0x3b4a3b);
    const arch = new THREE.CircleGeometry(0.7, 12, 0, Math.PI);
    ctx.batch.add(arch, 'dark', ax, y + 3.3, z + 5.05, 0, 0x3b4a3b);
  }
  ctx.batch.add(box(12.3, 0.35, 10.3), 'paint', x, y + 5.65, z, 0, 0xd8d8cc); // parapet band
  ctx.batch.add(cyl(3.5, 3.5, 0.9, 20), 'plaster', x, y + 6.1, z, 0, 0xf5f5ee); // drum
  ctx.batch.add(new THREE.TorusGeometry(3.52, 0.07, 5, 24), 'paint', x, y + 6.55, z, 0, 0xd4af37, Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.batch.add(box(0.5, 0.6, 0.06), 'dark', x + Math.cos(a) * 3.5, y + 6.1, z + Math.sin(a) * 3.5, -a + Math.PI / 2, 0x3b4a3b);
  }
  const dome = new THREE.SphereGeometry(3.6, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  ctx.batch.add(dome, 'paint', x, y + 6.55, z, 0, 0x2e8b57);
  ctx.batch.add(cyl(0.06, 0.06, 1.4, 5), 'metal', x, y + 10.4, z, 0, 0xd4af37);
  ctx.batch.add(new THREE.SphereGeometry(0.22, 8, 6), 'metal', x, y + 10.2, z, 0, 0xd4af37);
  ctx.batch.add(new THREE.TorusGeometry(0.28, 0.04, 5, 14, Math.PI * 1.5), 'metal', x, y + 11.2, z, 0, 0xd4af37, 0, 0.8);
  // arch trim around each door arch
  for (let i = 0; i < 5; i++) {
    const ax = x - 4.8 + i * 2.4;
    ctx.batch.add(box(0.14, 2.9, 0.12), 'paint', ax - 0.78, y + 1.95, z + 5.08, 0, 0x2e8b57);
    ctx.batch.add(box(0.14, 2.9, 0.12), 'paint', ax + 0.78, y + 1.95, z + 5.08, 0, 0x2e8b57);
    ctx.batch.add(new THREE.TorusGeometry(0.78, 0.07, 5, 12, Math.PI), 'paint', ax, y + 3.3, z + 5.1, 0, 0x2e8b57);
  }
  for (const sx of [-1, 1]) {
    ctx.batch.add(box(1.5, 0.5, 1.5), 'paint', x + sx * 6.2, y + 5.7, z + 4.2, 0, 0x2e8b57);
    const sd = new THREE.SphereGeometry(0.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    ctx.batch.add(sd, 'paint', x + sx * 6.2, y + 5.9, z + 4.2, 0, 0x2e8b57);
  }
  // minaret
  ctx.batch.add(cyl(0.9, 0.7, 13, 10), 'plaster', x + 8.5, y + 6.5, z - 3, 0, 0xfafaf5);
  ctx.batch.add(cyl(1.3, 1.3, 0.3, 12), 'paint', x + 8.5, y + 10.5, z - 3, 0, 0x2e8b57);
  ctx.batch.add(new THREE.TorusGeometry(1.2, 0.04, 4, 16), 'metal', x + 8.5, y + 11.2, z - 3, 0, 0xd4af37, Math.PI / 2);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.batch.add(cyl(0.03, 0.03, 0.7, 4), 'metal', x + 8.5 + Math.cos(a) * 1.2, y + 10.85, z - 3 + Math.sin(a) * 1.2, 0, 0xd4af37);
  }
  ctx.batch.add(cyl(0.8, 0.8, 1.8, 10), 'plaster', x + 8.5, y + 12.1, z - 3, 0, 0xf5f5ee);
  ctx.batch.add(cyl(0.95, 1.0, 1.0, 10), 'paint', x + 8.5, y + 0.9, z - 3, 0, 0xd8d8cc);
  for (let k = 0; k < 4; k++) ctx.batch.add(box(0.14, 0.7, 0.05), 'dark', x + 8.5 + (k % 2 ? 0.78 : -0.78) * 0.0, y + 3 + k * 2.2, z - 3 + 0.78 - (k % 2) * 0, 0, 0x2a3a2a);
  const md = new THREE.SphereGeometry(0.9, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  ctx.batch.add(md, 'paint', x + 8.5, y + 13, z - 3, 0, 0x2e8b57);
  ctx.batch.add(cyl(0.03, 0.03, 0.8, 4), 'metal', x + 8.5, y + 14.3, z - 3, 0, 0xd4af37);
  ctx.col.addBox(x, z, 12.4, 10.4);
  ctx.col.addCircle(x + 8.5, z - 3, 1);
  ctx.lights.push(new THREE.Vector3(x, y + 3, z + 5.5));
  // ablution pond steps hint
  ctx.batch.add(box(6, 0.3, 2), 'concrete', x, y + 0.2, z + 8.5, 0, 0xd0d0c8);
}

export function chaDokan(ctx: Ctx, x: number, z: number): { kettle: THREE.Vector3 } {
  const y = heightAt(x, z);
  const rot = 0.2;
  // shack
  ctx.batch.add(box(4.2, 0.4, 3.2), 'wood', x, y + 0.2, z, rot, 0x6b4a2a);
  ctx.batch.add(box(4.2, 2.4, 0.1), 'tinPaint', ...at3(x, y + 1.6, z, 0, -1.55, rot), rot, 0x2c6e8a);
  for (const sx of [-1, 1]) ctx.batch.add(box(0.1, 2.4, 3.2), 'tinPaint', ...at3(x, y + 1.6, z, sx * 2.05, 0, rot), rot, 0x2c6e8a);
  ctx.batch.add(box(5.2, 0.05, 4.4, 1.2), 'tin', ...at3(x, y + 2.95, z, 0, 0.4, rot), rot, 0xb0b0b0, -0.12);
  // counter with jars
  ctx.batch.add(box(3.8, 1, 0.6), 'wood', ...at3(x, y + 0.9, z, 0, 1.1, rot), rot, 0x5a3a22);
  for (let i = 0; i < 5; i++) {
    ctx.batch.add(cyl(0.14, 0.14, 0.3, 10), 'paint', ...at3(x, y + 1.55, z, -1.4 + i * 0.6, 1.1, rot), 0, [0xf1c40f, 0xe67e22, 0xd35400, 0xf39c12, 0xe74c3c][i]);
    ctx.batch.add(cyl(0.15, 0.15, 0.06, 10), 'paint', ...at3(x, y + 1.72, z, -1.4 + i * 0.6, 1.1, rot), 0, 0xd0d0d0);
  }
  // chalk menu board, cups, hanging lantern, back shelf
  ctx.batch.add(box(0.9, 0.6, 0.04), 'dark', ...at3(x, y + 2.0, z, 1.5, 1.45, rot), rot, 0x20301f);
  ctx.batch.add(box(0.7, 0.04, 0.01), 'paint', ...at3(x, y + 2.15, z, 1.5, 1.48, rot), rot, 0xf0f0e0);
  ctx.batch.add(box(0.5, 0.03, 0.01), 'paint', ...at3(x, y + 1.95, z, 1.5, 1.48, rot), rot, 0xf0f0e0);
  for (let i = 0; i < 6; i++) ctx.batch.add(cyl(0.05, 0.04, 0.07, 8), 'paint', ...at3(x, y + 1.45 + (i % 3 === 2 ? 0.07 : 0), z, 0.9 + (i % 3) * 0.12, 1.1 - Math.floor(i / 3) * 0.2, rot), 0, 0xf4f1e8);
  ctx.batch.add(new THREE.SphereGeometry(0.1, 8, 6), 'metal', ...at3(x, y + 2.35, z, 0.3, 1.25, rot), 0, 0xd8b86a, 0, 0, 1, 1.3, 1);
  for (let r = 0; r < 2; r++) ctx.batch.add(box(3.4, 0.05, 0.3), 'wood', ...at3(x, y + 1.5 + r * 0.5, z, 0, -1.4, rot), rot, 0x5a3a22);
  for (const sx of [-1, 1]) ctx.batch.add(cyl(0.07, 0.07, 2.6, 6), 'bamboo', ...at3(x, y + 1.3, z, sx * 2.5, 1.9, rot), 0, 0xd8c08a);
  // clay stove + kettle
  const [kx, kz] = at(x, z, 1.4, 0.2, rot);
  ctx.batch.add(cyl(0.35, 0.45, 0.6, 10), 'mud', kx, y + 0.7, kz, 0, 0xb07a50);
  ctx.batch.add(new THREE.SphereGeometry(0.22, 10, 8), 'metal', kx, y + 1.15, kz, 0, 0x888888);
  ctx.batch.add(cyl(0.03, 0.04, 0.25, 5), 'metal', kx + 0.2, y + 1.2, kz, 0, 0x888888, 0, -0.8);
  // hanging banana bunch
  ctx.batch.add(new THREE.SphereGeometry(0.25, 8, 6), 'paint', ...at3(x, y + 2.2, z, -1.6, 1.3, rot), 0, 0x9acd32, 0, 0, 1, 1.4, 1);
  // benches
  for (const [bx, bz, br] of [
    [0, 3, 0], [-3, 1.5, Math.PI / 2], [3.2, 1.8, Math.PI / 2],
  ] as [number, number, number][]) {
    const [px, pz] = at(x, z, bx, bz, rot);
    ctx.batch.add(box(2.6, 0.08, 0.45), 'wood', px, y + 0.45, pz, rot + br, 0x7a5434);
    for (const s of [-1, 1]) {
      const [lx, lz] = at(px, pz, s * 1.1, 0, rot + br);
      ctx.batch.add(box(0.08, 0.45, 0.4), 'wood', lx, y + 0.22, lz, rot + br, 0x5a3a22);
    }
    ctx.col.addBox(px, pz, br ? 0.5 : 2.6, br ? 2.6 : 0.5, -(rot + br));
  }
  ctx.col.addBox(x, z, 4.4, 3.4, -rot);
  wallSign(ctx, ...at3(x, y + 3.25, z, 0, 1.75, rot), rot, 'হাশেম মামার চা স্টল', 'দুধ চা · রং চা · আড্ডা ফ্রি', 3.6, '#8a1c1c');
  ctx.lights.push(new THREE.Vector3(...at3(x, y + 2.4, z, 0, 1.2, rot)));
  ctx.smoke.push(new THREE.Vector3(kx, y + 1.45, kz));
  return { kettle: new THREE.Vector3(kx, y + 1.2, kz) };
}

function at3(x: number, y: number, z: number, lx: number, lz: number, rot: number): [number, number, number] {
  const [a, b] = at(x, z, lx, lz, rot);
  return [a, y, b];
}

const TARPS = [0x1f5fa8, 0xe67e22, 0x2e8b57, 0xc0392b, 0x8e44ad, 0xf1c40f];
const PRODUCE = [0xd35400, 0x27ae60, 0xc0392b, 0xf1c40f, 0x8e44ad, 0xecf0f1, 0x7f8c8d];

export function bazar(ctx: Ctx, x: number, z: number): void {
  const rng = ctx.rng;
  // permanent hat shed
  const sy = heightAt(x, z);
  for (let i = 0; i < 6; i++)
    for (const sz of [-3, 3]) ctx.batch.add(cyl(0.12, 0.12, 3.4, 6), 'concrete', x - 10 + i * 4, sy + 1.7, z - 10 + sz, 0, 0xbbbbbb);
  gableRoof(ctx, x - 0, sy + 3.4, z - 10, 0, 22, 6.5, 1.2, 'tin', 0xa8a8a8);
  ctx.batch.add(box(22, 0.3, 7), 'concrete', x, sy + 0.1, z - 10, 0, 0xc8c0b0);
  // stalls under tarps in rows
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 5; c++) {
      const px = x - 11 + c * 5.5 + rng.range(-0.5, 0.5);
      const pz = z - 1 + r * 6;
      const y = heightAt(px, pz);
      const rot = rng.range(-0.08, 0.08);
      for (const [lx, lz] of [[-1.6, -1.4], [1.6, -1.4], [-1.6, 1.4], [1.6, 1.4]] as [number, number][]) {
        const [bx, bz] = at(px, pz, lx, lz, rot);
        ctx.batch.add(cyl(0.05, 0.05, 2.6, 5), 'bamboo', bx, y + 1.3, bz, 0, 0xd8c08a);
      }
      const tarp = rng.pick(TARPS);
      ctx.batch.add(box(3.8, 0.03, 3.6), 'cloth', px, y + 2.7, pz, rot, tarp, 0.08);
      ctx.batch.add(box(2.8, 0.7, 1.4), 'wood', ...at3(px, y + 0.35, pz, 0, 0.3, rot), rot, 0x6b4a2a);
      // produce piles
      for (let k = 0; k < 4; k++) {
        const col = rng.pick(PRODUCE);
        const pile = new THREE.SphereGeometry(rng.range(0.22, 0.35), 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
        ctx.batch.add(pile, 'paint', ...at3(px, y + 0.7, pz, -1 + k * 0.66, 0.3, rot), 0, col, 0, 0, 1, 0.8, 1);
      }
      // valance along the tarp edge, hanging bunches, crates and a pair of scales
      ctx.batch.add(box(3.8, 0.32, 0.03), 'cloth', ...at3(px, y + 2.55, pz, 0, 1.82, rot), rot, deco.pick(TARPS));
      for (let k = 0; k < 3; k++) {
        const [hx, hz] = at(px, pz, -1.2 + k * 1.2, 1.5, rot);
        ctx.batch.add(cyl(0.008, 0.008, 0.5, 3), 'dark', hx, y + 2.4, hz, 0, 0x222222);
        ctx.batch.add(new THREE.SphereGeometry(0.13, 6, 5), 'paint', hx, y + 2.1, hz, 0, deco.pick(PRODUCE), 0, 0, 1, 1.3, 1);
      }
      ctx.batch.add(box(0.6, 0.35, 0.45), 'wood', ...at3(px, y + 0.18, pz, -1.6, 1.6, rot), rot + 0.3, 0x8a6a3a);
      ctx.batch.add(box(0.55, 0.3, 0.42), 'wood', ...at3(px, y + 0.5, pz, -1.6, 1.6, rot), rot - 0.2, 0x7a5a30);
      ctx.batch.add(box(0.5, 0.02, 0.02), 'metal', ...at3(px, y + 1.0, pz, 0.6, 0.75, rot), rot, 0x777777);
      // baskets on ground
      ctx.batch.add(cyl(0.3, 0.38, 0.35, 10), 'bamboo', ...at3(px, y + 0.17, pz, 1.4, 1.4, rot), 0, 0xc8a870);
      ctx.batch.add(cyl(0.34, 0.34, 0.04, 10), 'bamboo', ...at3(px, y + 0.36, pz, 1.4, 1.4, rot), 0, 0xb89a60);
      ctx.col.addBox(px, pz + 0.3, 2.9, 1.5, -rot);
    }
  // fish sellers with big aluminium bowls by the river side
  for (let i = 0; i < 6; i++) {
    const px = x + 16 + rng.range(-1, 1);
    const pz = z - 8 + i * 3;
    ctx.batch.add(cyl(0.45, 0.3, 0.2, 12), 'metal', px, heightAt(px, pz) + 0.1, pz, 0, 0xcfd6dc);
    ctx.batch.add(new THREE.SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 'paint', px, heightAt(px, pz) + 0.16, pz, 0, 0x9fb5c0, 0, 0, 1.2, 0.3, 0.6);
  }
  sign(ctx, x - 14, z - 16, 0.3, 'নিজামপুর হাট', 'হাটবার: শনি ও মঙ্গল', 2.8, '#7a4b00', 3);
  ctx.lights.push(new THREE.Vector3(x, sy + 3, z - 10), new THREE.Vector3(x, sy + 2.5, z + 5));
}

export function thana(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  ctx.batch.add(box(16, 0.5, 9), 'concrete', x, y + 0.2, z, 0, 0xcfcfcf);
  ctx.batch.add(box(14, 3.4, 7), 'plaster', x, y + 2.1, z, 0, 0xf2e1c8);
  ctx.batch.add(box(14.05, 0.5, 7.05), 'paint', x, y + 3.2, z, 0, 0x8b1e1e);
  ctx.batch.add(box(14.6, 0.25, 7.6), 'concrete', x, y + 3.9, z, 0, 0xdddddd);
  for (let i = 0; i < 5; i++) {
    ctx.batch.add(box(1, 1.3, 0.08), 'metal', x - 5.6 + i * 2.8, y + 2, z - 3.54, 0, 0x2a2a2a);
    ctx.batch.add(box(0.8, 1.1, 0.02), 'glow', x - 5.6 + i * 2.8, y + 2, z - 3.6, 0, 0xfff1c0);
  }
  ctx.batch.add(box(1.4, 2.3, 0.1), 'metal', x, y + 1.6, z - 3.55, 0, 0x5a5a5a);
  wallSign(ctx, x, y + 4.6, z - 3.9, Math.PI, 'নিজামপুর থানা', 'জরুরি সেবা ৯৯৯', 6, '#1c2e5a');
  ctx.col.addBox(x, z, 14.4, 7.4);
  // lock-up bars on side
  for (let i = 0; i < 8; i++) ctx.batch.add(cyl(0.025, 0.025, 1.8, 4), 'metal', x + 7.05, y + 1.6, z - 2 + i * 0.3, 0, 0x333333);
  ctx.lights.push(new THREE.Vector3(x, y + 3, z - 4));
  bdFlag(ctx, x - 9, z - 6, 7);
}

export function stage(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  ctx.batch.add(box(12, 1.4, 6), 'wood', x, y + 0.7, z, 0, 0x7a5434);
  ctx.batch.add(box(12, 0.06, 6), 'cloth', x, y + 1.43, z, 0, 0xb03030);
  // backdrop banner frame
  for (const sx of [-6, 6]) ctx.batch.add(cyl(0.08, 0.08, 5, 6), 'bamboo', x + sx, y + 2.5, z - 3, 0, 0xd8c08a);
  ctx.batch.add(box(12, 3, 0.05), 'cloth', x, y + 3.4, z - 3, 0, 0x1e6b45);
  wallSign(ctx, x, y + 3.6, z - 2.95, 0, 'বিশাল জনসভা', 'প্রধান অতিথি: রহিম ভাই · মার্কা চায়ের কাপ', 10, '#1e6b45');
  // loudspeaker horns on poles
  for (const sx of [-7, 7]) {
    ctx.batch.add(cyl(0.06, 0.06, 5, 5), 'bamboo', x + sx, y + 2.5, z, 0, 0xd8c08a);
    const horn = new THREE.ConeGeometry(0.4, 0.8, 10, 1, true);
    ctx.batch.add(horn, 'metal', x + sx, y + 4.8, z + 0.3, 0, 0xc0c0c0, Math.PI / 2 + 0.3);
  }
  // mic stand
  ctx.batch.add(cyl(0.02, 0.02, 1.3, 4), 'metal', x, y + 2.1, z + 2, 0, 0x222222);
  ctx.col.addBox(x, z, 12.2, 6.2);
  ctx.lights.push(new THREE.Vector3(x, y + 4, z + 2));
}

export function kaluHouse(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  ctx.batch.add(box(14, 0.6, 12), 'concrete', x, y + 0.2, z, 0, 0xdddddd);
  ctx.batch.add(box(11, 6.4, 8), 'plaster', x, y + 3.6, z, 0, 0xf4a6c6);
  ctx.batch.add(box(11.3, 0.25, 8.3), 'paint', x, y + 3.4, z, 0, 0xd4af37);
  ctx.batch.add(box(11.3, 0.6, 8.3), 'paint', x, y + 7.0, z, 0, 0xd4af37);
  for (let f = 0; f < 2; f++)
    for (let i = 0; i < 4; i++) {
      ctx.batch.add(box(1.2, 1.4, 0.08), 'metal', x - 3.9 + i * 2.6, y + 2 + f * 3.2, z + 4.04, 0, 0x4682b4);
      ctx.batch.add(box(1, 1.2, 0.02), 'glow', x - 3.9 + i * 2.6, y + 2 + f * 3.2, z + 4.09, 0, 0xffe0f0);
    }
  // three dish antennas and no TV
  for (let i = 0; i < 3; i++) {
    const dish = new THREE.SphereGeometry(0.6, 12, 6, 0, Math.PI * 2, 0, 0.9);
    ctx.batch.add(dish, 'metal', x - 3 + i * 3, y + 8.1, z - 2, 0, 0xeeeeee, -0.9);
  }
  // gaudy gate with lions (blocks)
  for (const sx of [-4, 4]) {
    ctx.batch.add(box(1, 2.6, 1), 'plaster', x + sx, y + 1.3, z + 10, 0, 0xd4af37);
    ctx.batch.add(new THREE.SphereGeometry(0.45, 8, 6), 'paint', x + sx, y + 2.9, z + 10, 0, 0xd4af37);
    ctx.col.addBox(x + sx, z + 10, 1, 1);
  }
  wallSign(ctx, x, y + 3.7, z + 10, 0, 'কালু ভিলা', 'অনুমতি ছাড়া প্রবেশ নিষেধ', 6, '#5a1a3a');
  ctx.col.addBox(x, z, 11.4, 8.4);
  ctx.lights.push(new THREE.Vector3(x, y + 3, z + 5));
}

export function rahimHouse(ctx: Ctx, x: number, z: number): void {
  house(ctx, x - 4, z - 5, 0.1, 'tinPainted', 7, 5);
  house(ctx, x + 6, z + 2, -Math.PI / 2 + 0.1, 'tin', 5, 4);
  haystack(ctx, x - 9, z + 6);
  tubewell(ctx, x + 2, z + 6);
  // chouki bed on the veranda
  const y = heightAt(x - 3, z + 3);
  ctx.batch.add(box(2, 0.12, 1.2), 'wood', x - 3, y + 0.95, z + 3, 0.1, 0x6b4a2a);
  for (const [lx, lz] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) ctx.batch.add(box(0.1, 0.5, 0.1), 'wood', x - 3 + lx, y + 0.7, z + 3 + lz, 0, 0x4a3020);
  ctx.batch.add(box(1.8, 0.1, 1.0), 'cloth', x - 3, y + 1.05, z + 3, 0.1, 0x3a7bd5);
  ctx.col.addBox(x - 3, z + 3, 2, 1.2);
  sign(ctx, x + 8, z + 10, -0.6, 'রহিম ভাইয়ের বাড়ি', '৭ নং ওয়ার্ড', 2, '#2c6e8a', 2.4);
}

export function ghat(ctx: Ctx, x: number, z: number): void {
  for (let i = 0; i < 7; i++) {
    const px = x + 3 + i * 1.1;
    ctx.batch.add(box(1.2, 0.35, 6), 'brick', px, heightAt(px, z) + 0.1 - i * 0.05, z, 0, 0xffffff);
  }
  // tin shelter
  for (const sz of [-2.5, 2.5]) for (const sx of [-1.5, 1.5]) ctx.batch.add(cyl(0.06, 0.06, 2.6, 5), 'bamboo', x + sx, heightAt(x, z) + 1.3, z + sz, 0, 0xd8c08a);
  ctx.batch.add(box(4, 0.04, 6.4, 1.2), 'tin', x, heightAt(x, z) + 2.65, z, 0, 0xb0b0b0, 0, 0.1);
  sign(ctx, x - 3, z - 4, Math.PI / 2, 'খেয়া ঘাট', 'নৌকা পারাপার ১০ টাকা', 2.2, '#1c4f6a', 2.4);
}

export function rickshawStand(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  for (const sx of [-4, 0, 4]) ctx.batch.add(cyl(0.07, 0.07, 2.6, 6), 'bamboo', x + sx, y + 1.3, z - 2, 0, 0xd8c08a);
  ctx.batch.add(box(10, 0.04, 3.2, 1.2), 'tin', x, y + 2.6, z - 1.2, 0, 0xb5b5b5, 0.12);
  sign(ctx, x + 6, z - 3, 0, 'রিকশা স্ট্যান্ড', 'রেস প্রতিযোগিতা প্রতি শুক্রবার', 2.4, '#7a2f8a', 2.8);
}

export function electricPole(ctx: Ctx, x: number, z: number): THREE.Vector3 {
  const y = heightAt(x, z);
  ctx.batch.add(cyl(0.12, 0.09, 8, 6), 'concrete', x, y + 4, z, 0, 0xbdbdb5);
  ctx.batch.add(box(1.4, 0.1, 0.1), 'metal', x, y + 7.6, z, 0, 0x555555);
  ctx.col.addCircle(x, z, 0.25);
  return new THREE.Vector3(x, y + 7.6, z);
}

export function wire(ctx: Ctx, a: THREE.Vector3, b: THREE.Vector3): void {
  for (const off of [-0.6, 0.6]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * 0.8;
      p.x += off * 0.3;
      pts.push(p);
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 8, 0.012, 3, false);
    ctx.batch.add(g, 'dark', 0, 0, 0, 0, 0x111111);
  }
}

export function banyan(ctx: Ctx, x: number, z: number): void {
  const y = heightAt(x, z);
  // platform (chatal)
  ctx.batch.add(cyl(4.2, 4.4, 0.6, 16), 'brick', x, y + 0.3, z, 0, 0xffffff);
  ctx.batch.add(cyl(1.4, 1.9, 6, 10), 'trunk', x, y + 3, z, 0, 0x6a5a48);
  // aerial roots
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = 3 + (i % 3);
    ctx.batch.add(cyl(0.08, 0.12, 6, 5), 'trunk', x + Math.cos(a) * r, y + 3, z + Math.sin(a) * r, 0, 0x7a6a58);
  }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const g = new THREE.IcosahedronGeometry(4.2, 1);
    ctx.batch.add(g, 'leaf', x + Math.cos(a) * 5, y + 8 + (i % 3), z + Math.sin(a) * 5, a, 0x2f6b2a, 0, 0, 1.2, 0.7, 1.2);
  }
  ctx.batch.add(new THREE.IcosahedronGeometry(5, 1), 'leaf', x, y + 10.5, z, 0, 0x356f2e, 0, 0, 1.3, 0.7, 1.3);
  ctx.col.addCircle(x, z, 2.2);
}

export function boatGeometry(): THREE.Group {
  const g = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.8 });
  const shape = new THREE.Shape();
  shape.moveTo(-3.2, 0.6);
  shape.quadraticCurveTo(-2.4, -0.3, 0, -0.35);
  shape.quadraticCurveTo(2.4, -0.3, 3.2, 0.7);
  shape.lineTo(-3.2, 0.6);
  const hull = new THREE.ExtrudeGeometry(shape, { depth: 1.3, bevelEnabled: false, steps: 1 });
  hull.translate(0, 0, -0.65);
  const hm = new THREE.Mesh(hull, hullMat);
  hm.castShadow = true;
  g.add(hm);
  // chhoi (bamboo canopy)
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2, 10, 1, true, 0, Math.PI), new THREE.MeshStandardMaterial({ color: 0x9a7a4a, side: THREE.DoubleSide, roughness: 1 }));
  canopy.rotation.z = Math.PI / 2;
  canopy.position.y = 0.55;
  canopy.castShadow = true;
  g.add(canopy);
  return g;
}

/** Village name board: "<village> · ওয়ার্ড নং N" over "নিজামপুর ইউনিয়ন". */
export function wardSign(ctx: Ctx, x: number, z: number, n: number, village: string, rot = 0): void {
  const bn = '০১২৩৪৫৬৭৮৯';
  sign(ctx, x, z, rot, `${village} · ওয়ার্ড ${bn[n]}`, 'নিজামপুর ইউনিয়ন পরিষদ', 2.4, '#1e5631', 2.8);
}

/** Bamboo welcome gate (torun) over a road: "স্বাগতম <village>". */
export function welcomeGate(ctx: Ctx, x: number, z: number, rot: number, village: string): void {
  const y = heightAt(x, z);
  const span = 6.4;
  for (const s of [-1, 1]) {
    const [px, pz] = at(x, z, (s * span) / 2, 0, rot);
    ctx.batch.add(cyl(0.11, 0.13, 4.6, 8), 'bamboo', px, y + 2.3, pz, 0, 0xd8c08a);
    ctx.col.addCircle(px, pz, 0.18);
  }
  const mat = new THREE.MeshStandardMaterial({ map: signTexture(`স্বাগতম · ${village}`, 'নিজামপুর ইউনিয়ন', '#7a1f1f', '#ffe9a8', 768, 160), roughness: 0.7, side: THREE.DoubleSide });
  const board = new THREE.Mesh(new THREE.PlaneGeometry(span + 0.2, (span + 0.2) * 0.21), mat);
  board.position.set(x, y + 4.1, z);
  board.rotation.y = rot;
  ctx.scene.add(board);
}

/** Dotola matir bari: traditional two-storey mud house with wooden balcony and tin or thatch roof. */
export function dotolaMatirBari(ctx: Ctx, x: number, z: number, rot: number): void {
  const rng = ctx.rng;
  const y = heightAt(x, z);
  const w = 8;
  const d = 5.5;
  ctx.batch.add(box(w + 1.6, 0.6, d + 2.4), 'mud', x, y + 0.15, z, rot, 0xd8bf98);
  // ground floor thick mud walls, slightly tapered look via two stacked boxes
  ctx.batch.add(box(w, 2.6, d), 'mud', x, y + 0.45 + 1.3, z, rot, 0xe2c9a2);
  ctx.batch.add(box(w + 0.1, 0.18, d + 0.1), 'wood', x, y + 0.45 + 2.6, z, rot, 0x6b4a2a);
  ctx.batch.add(box(w - 0.2, 2.4, d - 0.2), 'mud', x, y + 0.45 + 2.7 + 1.2, z, rot, 0xd9bf96);
  // white lime band and painted alpana motif strip
  ctx.batch.add(box(w + 0.02, 0.25, d + 0.02), 'paint', x, y + 0.6, z, rot, 0xf3efe4);
  ctx.batch.add(box(w + 0.03, 0.12, d + 0.03), 'paint', x, y + 0.45 + 2.45, z, rot, 0xb03a2e);
  // doors and windows both floors
  doorAt(ctx, x, z, y + 0.45, rot, 0, d / 2 + 0.03, 1.0, 2.0, 0x4a3020);
  for (const sx of [-1, 1]) {
    windowAt(ctx, x, z, y + 1.8, rot, sx * 2.6, d / 2 + 0.03, 0.8, 0.8, 0x2f5e4e, 0xffb347, 0.6);
    windowAt(ctx, x, z, y + 4.4, rot, sx * 1.8, d / 2 - 0.05, 0.9, 1.1, 0x2f5e4e, 0xffb347, 0.7);
  }
  doorAt(ctx, x, z, y + 3.2, rot, 0, d / 2 - 0.05, 1.0, 1.9, 0x4a3020);
  doorstepClutter(ctx, x, z, y + 0.45, rot, w * 0.3, d / 2 + 0.6);
  // corner posts and a carved eave beam
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as [number, number][]) {
    const [px, pz] = at(x, z, (lx * w) / 2, (lz * d) / 2, rot);
    ctx.batch.add(box(0.2, 5, 0.2), 'wood', px, y + 0.45 + 2.5, pz, rot, 0x5a3f28);
  }
  ctx.batch.add(box(w + 0.4, 0.2, d + 0.4), 'wood', x, y + 0.45 + 4.95, z, rot, 0x5a3f28);
  for (let i = 0; i < 8; i++) {
    const [px, pz] = at(x, z, -w / 2 + 0.5 + i * ((w - 1) / 7), d / 2 + 0.08, rot);
    ctx.batch.add(box(0.12, 0.14, 0.2), 'wood', px, y + 0.45 + 4.78, pz, rot, 0x6b4a2a);
  }
  // wooden balcony (baranda) on the upper floor with rail and posts
  const [bx, bz] = at(x, z, 0, d / 2 + 0.75, rot);
  ctx.batch.add(box(w, 0.14, 1.5), 'wood', bx, y + 3.15, bz, rot, 0x7a5434);
  ctx.batch.add(box(w, 0.08, 0.08), 'wood', ...at3(x, y + 4.0, z, 0, d / 2 + 1.45, rot), rot, 0x5a3a22);
  for (let i = 0; i <= 8; i++) {
    const [px, pz] = at(x, z, -w / 2 + i * (w / 8), d / 2 + 1.45, rot);
    ctx.batch.add(box(0.06, 0.85, 0.06), 'wood', px, y + 3.6, pz, rot, 0x5a3a22);
    if (i % 2 === 0) ctx.batch.add(cyl(0.08, 0.08, 3.0, 6), 'wood', px, y + 1.6, pz, 0, 0x5a3a22);
  }
  // roof: tin or thatch
  if (rng.chance(0.5)) gableRoof(ctx, x, y + 0.45 + 5.1, z, rot, w + 0.4, d + 2.6, 1.6, 'tin', 0xbdbdbd, 0.6);
  else hipRoof(ctx, x, y + 0.45 + 5.1, z, rot, w + 1.4, d + 3.2, 2.0, 'thatch', 0xffffff);
  ctx.lights.push(new THREE.Vector3(...at3(x, y + 4.4, z, 0, d / 2 + 0.8, rot)));
  ctx.col.addBox(x, z, w + 0.4, d + 0.4, -rot);
  // balcony posts
  for (const sx of [-1, 1]) {
    const [px, pz] = at(x, z, sx * w * 0.5, d / 2 + 1.45, rot);
    ctx.col.addCircle(px, pz, 0.15);
  }
}

/** Easter egg: the developer's house, open door, walk-in room. Returns the interior "visit" spot. */
export function developerHouse(ctx: Ctx, x: number, z: number): THREE.Vector3 {
  const y = heightAt(x, z);
  const w = 10;
  const d = 8;
  const h = 3.2;
  const wall = 0.25;
  const fy = y + 0.5;
  ctx.batch.add(box(w + 6, 0.5, d + 7), 'concrete', x, y + 0.25, z + 1.5, 0, 0xd8d4c8);
  ctx.batch.add(box(w - 0.2, 0.06, d - 0.2), 'wood', x, fy + 0.03, z, 0, 0x8a6a48); // floor
  const walls: [number, number, number, number][] = [
    [x, z - d / 2, w, wall], // back
    [x - w / 2, z, wall, d], // left
    [x + w / 2, z, wall, d], // right
    [x - w / 4 - 0.7, z + d / 2, w / 2 - 1.4, wall], // front left of door
    [x + w / 4 + 0.7, z + d / 2, w / 2 - 1.4, wall], // front right
  ];
  for (const [wx, wz, ww, wd] of walls) {
    ctx.batch.add(box(ww, h, wd), 'plaster', wx, fy + h / 2, wz, 0, 0x2f4858);
    ctx.col.addBox(wx, wz, ww, wd);
  }
  ctx.batch.add(box(2.8, 0.7, wall), 'plaster', x, fy + h - 0.35, z + d / 2, 0, 0x2f4858); // lintel
  ctx.batch.add(box(w + 0.6, 0.3, d + 0.6), 'concrete', x, fy + h + 0.15, z, 0, 0xf0f0ea);
  ctx.batch.add(box(w + 0.6, 0.6, 0.15), 'paint', x, fy + h + 0.5, z + d / 2 + 0.25, 0, 0xffb703);
  // large glass windows with warm glow
  for (const sx of [-1, 1]) {
    ctx.batch.add(box(2.2, 1.5, 0.05), 'glow', x + sx * 3.1, fy + 1.7, z + d / 2 + 0.14, 0, 0x9fd8ff);
    ctx.lights.push(new THREE.Vector3(x + sx * 3.1, fy + 1.7, z + d / 2 + 0.4));
  }
  // door frame with the door standing open, window frames, skirting and wall lamps
  for (const sx of [-1, 1]) ctx.batch.add(box(0.14, h - 0.6, 0.34), 'paint', x + sx * 1.47, fy + (h - 0.6) / 2, z + d / 2, 0, 0x1d2b3a);
  ctx.batch.add(box(2.9, 0.14, 0.34), 'paint', x, fy + h - 0.7, z + d / 2, 0, 0x1d2b3a);
  ctx.batch.add(box(1.3, 2.4, 0.06), 'wood', x - 1.0, fy + 1.2, z + d / 2 + 0.55, -1.2, 0x7a5434);
  for (const sx of [-1, 1]) {
    const wx = x + sx * 3.1;
    ctx.batch.add(box(2.4, 0.1, 0.12), 'paint', wx, fy + 2.5, z + d / 2 + 0.14, 0, 0x1d2b3a);
    ctx.batch.add(box(2.4, 0.1, 0.12), 'paint', wx, fy + 0.92, z + d / 2 + 0.14, 0, 0x1d2b3a);
    ctx.batch.add(box(2.6, 0.08, 0.28), 'concrete', wx, fy + 0.84, z + d / 2 + 0.2, 0, 0xe0dccd);
    for (const k of [-1, 0, 1]) ctx.batch.add(box(0.07, 1.6, 0.1), 'paint', wx + k * 1.15, fy + 1.7, z + d / 2 + 0.14, 0, 0x1d2b3a);
    ctx.batch.add(cyl(0.07, 0.07, 0.25, 6), 'metal', wx + sx * 1.6, fy + 2.3, z + d / 2 + 0.2, 0, 0x2a2a2a);
    ctx.batch.add(new THREE.SphereGeometry(0.1, 8, 6), 'glow', wx + sx * 1.6, fy + 2.1, z + d / 2 + 0.2, 0, 0xfff0c0);
  }
  ctx.batch.add(box(w, 0.14, wall + 0.06), 'wood', x, fy + 0.07, z + d / 2 + 0.01, 0, 0x1d2b3a);
  // interior: desk, monitors, chair, bookshelf, bean bag, server rack with glowing LEDs
  ctx.batch.add(box(3.2, 0.08, 1.1), 'wood', x - 1.5, fy + 0.78, z - d / 2 + 1.0, 0, 0x5a3a22);
  for (const sx of [-1.3, 1.3]) ctx.batch.add(box(0.08, 0.76, 1.0), 'wood', x - 1.5 + sx * 1.15, fy + 0.38, z - d / 2 + 1.0, 0, 0x3a2614);
  for (const mx of [-2.3, -1.5, -0.7]) {
    ctx.batch.add(box(0.75, 0.45, 0.04), 'dark', x + mx, fy + 1.15, z - d / 2 + 0.75, 0, 0x111111);
    ctx.batch.add(box(0.68, 0.38, 0.01), 'glow', x + mx, fy + 1.15, z - d / 2 + 0.78, 0, 0x5ad1ff);
  }
  ctx.batch.add(box(0.5, 0.9, 0.5), 'paint', x - 1.5, fy + 0.45, z - d / 2 + 2.0, 0, 0xd62828);
  ctx.batch.add(box(1.6, 2.4, 0.4), 'wood', x + 3.6, fy + 1.2, z - d / 2 + 0.4, 0, 0x6b4a2a);
  for (let r = 0; r < 4; r++)
    for (let b = 0; b < 6; b++)
      ctx.batch.add(box(0.18, 0.4, 0.3), 'paint', x + 3.0 + b * 0.23, fy + 0.4 + r * 0.58, z - d / 2 + 0.45, 0, [0xe63946, 0x457b9d, 0xf4a261, 0x2a9d8f, 0xe9c46a][(r + b) % 5]);
  ctx.batch.add(box(0.6, 1.8, 0.6), 'dark', x + 4.3, fy + 0.9, z + 1.5, 0, 0x1a1a1a);
  for (let i = 0; i < 6; i++) ctx.batch.add(box(0.05, 0.03, 0.01), 'glow', x + 4.1 + (i % 2) * 0.2, fy + 0.5 + i * 0.22, z + 1.81, 0, i % 2 ? 0x00ff88 : 0x00aaff);
  ctx.batch.add(new THREE.SphereGeometry(0.6, 10, 8), 'cloth', x - 3.6, fy + 0.4, z + 2, 0, 0xffb703, 0, 0, 1, 0.6, 1);
  ctx.batch.add(box(2.4, 0.03, 1.6), 'cloth', x, fy + 0.07, z + 1.2, 0, 0x8e44ad); // rug
  ctx.col.addBox(x - 1.5, z - d / 2 + 1.0, 3.2, 1.1);
  ctx.col.addBox(x + 3.6, z - d / 2 + 0.4, 1.6, 0.4);
  ctx.col.addBox(x + 4.3, z + 1.5, 0.6, 0.6);
  // garden: palms in pots and a little lamp path
  for (const sx of [-1, 1]) {
    ctx.batch.add(cyl(0.35, 0.28, 0.6, 10), 'brick', x + sx * 3.6, y + 0.8, z + d / 2 + 2.2, 0, 0xffffff);
    ctx.batch.add(new THREE.IcosahedronGeometry(0.7, 0), 'leaf', x + sx * 3.6, y + 1.6, z + d / 2 + 2.2, 0, 0x2f8a3a);
  }
  const s = sign(ctx, x + 6.5, z + d / 2 + 3.2, 0, 'Developers House', 'FS FOISAL IQBAL', 2.6, '#14213d', 3.2);
  s.name = 'devSign';
  wallSign(ctx, x, fy + h + 0.5, z + d / 2 + 0.34, 0, 'Developers House', 'FS FOISAL IQBAL · স্বাগতম', 5, '#14213d');
  return new THREE.Vector3(x - 1.5, fy, z - d / 2 + 2.4);
}
