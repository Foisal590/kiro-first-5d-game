// Procedural villagers: rigid-skinned parts merged into one SkinnedMesh (one draw call each).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atlasRect, characterAtlas } from '../world/textures';

export const B = {
  root: 0, hips: 1, spine: 2, chest: 3, neck: 4, head: 5,
  lSh: 6, lEl: 7, lHand: 8, rSh: 9, rEl: 10, rHand: 11,
  lHip: 12, lKnee: 13, lFoot: 14, rHip: 15, rKnee: 16, rFoot: 17,
} as const;

const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 3, 9, 10, 1, 12, 13, 1, 15, 16];
// bind-pose world positions (character faces +z, left = +x)
const BIND: [number, number, number][] = [
  [0, 0, 0], [0, 0.95, 0], [0, 1.08, 0], [0, 1.3, 0], [0, 1.52, 0], [0, 1.6, 0],
  [0.2, 1.45, 0], [0.22, 1.17, 0], [0.23, 0.92, 0], [-0.2, 1.45, 0], [-0.22, 1.17, 0], [-0.23, 0.92, 0],
  [0.1, 0.92, 0], [0.1, 0.5, 0], [0.1, 0.08, 0], [-0.1, 0.92, 0], [-0.1, 0.5, 0], [-0.1, 0.08, 0],
];

export type Outfit = 'panjabiLungi' | 'panjabi' | 'shirtLungi' | 'lungiFolded' | 'police' | 'salwar' | 'sari' | 'shirtPants' | 'kid';

export interface CharSpec {
  outfit: Outfit;
  skin: number;
  top: number;
  bottom: number;
  hair: number;
  height?: number;
  build?: number; // girth multiplier
  tupi?: boolean;
  beard?: number | null;
  moustache?: boolean;
  sunglasses?: boolean;
  chain?: boolean;
  gamcha?: number | null;
  cap?: boolean; // police cap
  glasses?: boolean;
  longHair?: boolean;
  headCover?: boolean;
  bald?: boolean;
  orna?: number | null;
}

interface Part {
  g: THREE.BufferGeometry;
  bone: number;
  color: number;
  region: number;
  cloth?: boolean;
}

function prep(p: Part): THREE.BufferGeometry {
  const g = p.g;
  const n = g.attributes.position.count;
  const [u0, v0, u1, v1] = atlasRect(p.region);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) uv.setXY(i, u0 + (u1 - u0) * Math.min(1, Math.max(0, uv.getX(i))), v0 + (v1 - v0) * Math.min(1, Math.max(0, uv.getY(i))));
  const col = new Float32Array(n * 3);
  const c = new THREE.Color(p.color);
  for (let i = 0; i < n; i++) {
    col[i * 3] = c.r;
    col[i * 3 + 1] = c.g;
    col[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const si = new Uint16Array(n * 4);
  const sw = new Float32Array(n * 4);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < n; i++) {
    si[i * 4] = p.bone;
    sw[i * 4] = 1;
    if (p.cloth) {
      // Skirt-like garments (lungi, sari, panjabi hem) follow the legs: lower vertices
      // blend toward the thigh bones so the cloth swings with each stride and kick.
      const y = pos.getY(i);
      const x = pos.getX(i);
      const t = Math.min(1, Math.max(0, (0.93 - y) / 0.8)) * 0.62;
      const l = Math.min(1, Math.max(0, 0.5 + x / 0.16));
      si[i * 4 + 1] = B.lHip;
      si[i * 4 + 2] = B.rHip;
      sw[i * 4] = 1 - t;
      sw[i * 4 + 1] = t * l;
      sw[i * 4 + 2] = t * (1 - l);
    }
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}

function lathe(profile: [number, number][], seg = 14): THREE.BufferGeometry {
  const pts = [...profile].sort((a, b) => a[1] - b[1]);
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

function limb(a: [number, number, number], b: [number, number, number], r0: number, r1: number, seg = 8): THREE.BufferGeometry {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const len = va.distanceTo(vb);
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  const mid = va.clone().add(vb).multiplyScalar(0.5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  g.applyQuaternion(q);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}

let sharedMat: THREE.MeshStandardMaterial | null = null;
export function characterMaterial(): THREE.MeshStandardMaterial {
  if (!sharedMat)
    sharedMat = new THREE.MeshStandardMaterial({ map: characterAtlas(), vertexColors: true, roughness: 0.82, metalness: 0.02 });
  return sharedMat;
}

export interface Rig {
  root: THREE.Group; // positioned in world; contains mesh
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  rest: THREE.Vector3[];
  material: THREE.MeshStandardMaterial;
  height: number;
  props: { lathi: THREE.Object3D; phone: THREE.Object3D; flag: THREE.Object3D; umbrella: THREE.Object3D; torch: THREE.Object3D };
}

const propMats = {
  lathi: new THREE.MeshStandardMaterial({ color: 0x8a6a3c, roughness: 0.7 }),
  phone: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.5, emissive: 0x223344, emissiveIntensity: 0.6 }),
  flagCloth: new THREE.MeshStandardMaterial({ color: 0x1e8449, roughness: 0.8, side: THREE.DoubleSide }),
  umbrella: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6, side: THREE.DoubleSide }),
  torch: new THREE.MeshStandardMaterial({ color: 0x444444, emissive: 0xfff2b0, emissiveIntensity: 1.5 }),
};

export function buildCharacter(spec: CharSpec): Rig {
  const parts: Part[] = [];
  const P = (g: THREE.BufferGeometry, bone: number, color: number, region = 0, cloth = false) => parts.push({ g, bone, color, region, cloth });
  const w = spec.build ?? 1;
  const isKid = spec.outfit === 'kid';
  const fem = spec.outfit === 'sari' || spec.outfit === 'salwar';
  const sk = spec.skin;

  // head + face
  const head = new THREE.SphereGeometry(0.115, 18, 14);
  head.scale(0.95, 1.12, 1.02);
  head.translate(0, 1.69, 0.005);
  P(head, B.head, sk, 3);
  if (!spec.bald) {
    const hair = new THREE.SphereGeometry(0.122, 16, 10, 0, Math.PI * 2, 0, spec.longHair ? 1.9 : 1.25);
    hair.scale(0.97, 1.1, 1.05);
    hair.rotateX(-0.25);
    hair.translate(0, 1.705, -0.012);
    P(hair, B.head, spec.hair, 5);
  }
  if (spec.longHair) {
    const bun = new THREE.SphereGeometry(0.06, 10, 8);
    bun.translate(0, 1.66, -0.13);
    P(bun, B.head, spec.hair, 5);
  }
  const nose = new THREE.ConeGeometry(0.018, 0.05, 6);
  nose.rotateX(Math.PI / 2);
  nose.translate(0, 1.675, 0.12);
  P(nose, B.head, sk, 0);
  const ears = [0.105, -0.105].map((x) => {
    const e = new THREE.SphereGeometry(0.025, 6, 6);
    e.scale(0.5, 1, 0.8);
    e.translate(x, 1.68, 0);
    return e;
  });
  ears.forEach((e) => P(e, B.head, sk, 0));
  if (spec.tupi) {
    const t = new THREE.CylinderGeometry(0.105, 0.115, 0.07, 16, 1, true);
    t.translate(0, 1.79, -0.005);
    P(t, B.head, 0xf6f6f2, 4);
    const top = new THREE.CircleGeometry(0.105, 16);
    top.rotateX(-Math.PI / 2);
    top.translate(0, 1.825, -0.005);
    P(top, B.head, 0xf6f6f2, 4);
  }
  if (spec.cap) {
    const c = new THREE.CylinderGeometry(0.13, 0.12, 0.08, 16);
    c.translate(0, 1.81, 0);
    P(c, B.head, 0x2b3a2a, 0);
    const brim = new THREE.BoxGeometry(0.2, 0.012, 0.1);
    brim.translate(0, 1.775, 0.12);
    P(brim, B.head, 0x111111, 0);
    const badge = new THREE.BoxGeometry(0.04, 0.035, 0.01);
    badge.translate(0, 1.82, 0.13);
    P(badge, B.head, 0xd4af37, 0);
  }
  if (spec.headCover) {
    const hc = new THREE.SphereGeometry(0.135, 14, 10, 0, Math.PI * 2, 0, 1.7);
    hc.scale(1, 1.12, 1.05);
    hc.rotateX(-0.45);
    hc.translate(0, 1.7, -0.02);
    P(hc, B.head, spec.top, 2);
  }
  if (spec.beard !== undefined && spec.beard !== null) {
    const b = new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55);
    b.scale(1.1, 1.3, 0.9);
    b.translate(0, 1.63, 0.05);
    P(b, B.head, spec.beard, 5);
  }
  if (spec.moustache) {
    const m = new THREE.BoxGeometry(0.07, 0.014, 0.02);
    m.translate(0, 1.648, 0.112);
    P(m, B.head, 0x161010, 5);
  }
  if (spec.sunglasses || spec.glasses) {
    const gl = new THREE.BoxGeometry(0.17, spec.sunglasses ? 0.035 : 0.022, 0.02);
    gl.translate(0, 1.705, 0.112);
    P(gl, B.head, spec.sunglasses ? 0x050505 : 0x3a2a1a, 0);
  }
  const neck = limb([0, 1.5, 0], [0, 1.6, 0], 0.052, 0.048);
  P(neck, B.neck, sk);

  // torso
  const top = spec.top;
  const topRegion = spec.outfit === 'police' ? 6 : spec.outfit === 'panjabi' || spec.outfit === 'panjabiLungi' ? 7 : 4;
  const abdomen = lathe([[0.135 * w, 0.95], [0.15 * w, 1.05], [0.152 * w, 1.2]]);
  abdomen.scale(1, 1, 0.72);
  P(abdomen, B.spine, top, topRegion);
  const chest = lathe([[0.152 * w, 1.2], [0.165 * w, 1.33], [0.15 * w, 1.44], [0.09, 1.5], [0.05, 1.52]]);
  chest.scale(1, 1, 0.72);
  P(chest, B.chest, top, topRegion);
  const shoulders = [0.19, -0.19].map((x) => {
    const s = new THREE.SphereGeometry(0.062, 10, 8);
    s.translate(x * w, 1.44, 0);
    return s;
  });
  P(shoulders[0], B.lSh, top, topRegion);
  P(shoulders[1], B.rSh, top, topRegion);

  // lower garment
  const o = spec.outfit;
  const longTop = o === 'panjabi' || o === 'salwar' || o === 'panjabiLungi';
  if (longTop) {
    const hem = o === 'salwar' ? 0.6 : 0.52;
    const flare = o === 'panjabiLungi' ? 0.235 : 0.21;
    const sk2 = lathe([[0.145 * w, 0.97], [0.19 * w, 0.8], [flare * w, hem], [(flare - 0.005) * w, hem - 0.01]], 18);
    sk2.scale(1, 1, 0.8);
    P(sk2, B.hips, top, topRegion, true);
    // side slits / hem trim line so the panjabi reads clearly over the lungi
    const trim = lathe([[flare * w + 0.003, hem], [flare * w + 0.003, hem + 0.03]], 18);
    trim.scale(1, 1, 0.8);
    P(trim, B.hips, 0xd9c48a, 0, true);
  }
  const lungi = o === 'shirtLungi' || o === 'lungiFolded' || o === 'panjabiLungi';
  if (lungi || o === 'sari') {
    const bottomY = o === 'lungiFolded' ? 0.5 : 0.1;
    const lg = lathe([[0.15 * w, 0.98], [0.175 * w, 0.75], [0.2 * w, bottomY + 0.2], [0.215 * w, bottomY]], 18);
    lg.scale(1, 1, 0.82);
    P(lg, B.hips, spec.bottom, o === 'sari' ? 2 : 1, true);
    if (o === 'shirtLungi' || o === 'lungiFolded') {
      const knot = new THREE.BoxGeometry(0.12, 0.05, 0.03);
      knot.translate(0, 0.96, 0.11 * w);
      P(knot, B.hips, spec.bottom, 1);
    }
  }
  if (o === 'shirtLungi' || o === 'lungiFolded' || o === 'kid' || o === 'shirtPants') {
    // shirt hem over the waist
    const hem = lathe([[0.15 * w, 1.0], [0.165 * w, 0.86], [0.165 * w, 0.85]]);
    hem.scale(1, 1, 0.76);
    P(hem, B.hips, top, 4);
  }
  if (o === 'sari') {
    const anchal = new THREE.BoxGeometry(0.1, 0.62, 0.02);
    anchal.rotateZ(-0.6);
    anchal.translate(0.02, 1.25, 0.115);
    P(anchal, B.chest, spec.bottom, 2);
    const back = new THREE.BoxGeometry(0.16, 0.7, 0.02);
    back.rotateZ(0.25);
    back.translate(0.06, 1.1, -0.12);
    P(back, B.chest, spec.bottom, 2);
  }
  if (spec.orna) {
    const orna = lathe([[0.17, 1.42], [0.2, 1.36], [0.21, 1.32]], 14);
    orna.scale(1, 1, 0.78);
    P(orna, B.chest, spec.orna, 2);
    const tail = new THREE.BoxGeometry(0.12, 0.5, 0.015);
    tail.translate(0.12, 1.15, -0.13);
    P(tail, B.chest, spec.orna, 2);
  }
  if (spec.gamcha) {
    const gm = new THREE.BoxGeometry(0.12, 0.5, 0.02);
    gm.rotateZ(0.12);
    gm.translate(0.12 * w, 1.24, 0.115);
    P(gm, B.chest, spec.gamcha, 1);
    const gm2 = new THREE.BoxGeometry(0.12, 0.45, 0.02);
    gm2.translate(0.12 * w, 1.26, -0.115);
    P(gm2, B.chest, spec.gamcha, 1);
    const gm3 = new THREE.BoxGeometry(0.12, 0.03, 0.24);
    gm3.translate(0.14 * w, 1.47, 0);
    P(gm3, B.chest, spec.gamcha, 1);
  }
  if (spec.chain) {
    const ch = new THREE.TorusGeometry(0.09, 0.008, 6, 20);
    ch.scale(1, 1, 0.8);
    ch.rotateX(Math.PI / 2 - 0.5);
    ch.translate(0, 1.43, 0.06);
    P(ch, B.chest, 0xd4af37, 0);
  }
  if (o === 'police') {
    const belt = lathe([[0.155 * w, 0.95], [0.158 * w, 1.01]]);
    belt.scale(1, 1, 0.74);
    P(belt, B.spine, 0x2a1a10, 0);
    const buckle = new THREE.BoxGeometry(0.05, 0.04, 0.01);
    buckle.translate(0, 0.98, 0.118 * w);
    P(buckle, B.spine, 0xd4af37, 0);
  }

  // arms
  const shortSleeve = o === 'shirtLungi' || o === 'lungiFolded' || o === 'kid' || o === 'police';
  const sleeve = top;
  for (const side of [1, -1]) {
    const sh = side > 0 ? B.lSh : B.rSh;
    const el = side > 0 ? B.lEl : B.rEl;
    const hd = side > 0 ? B.lHand : B.rHand;
    const x0 = 0.2 * side * w;
    const x1 = 0.22 * side * w;
    const x2 = 0.23 * side * w;
    if (shortSleeve) {
      P(limb([x0, 1.45, 0], [x0 + 0.01 * side, 1.3, 0], 0.06, 0.055), sh, sleeve, topRegion);
      P(limb([x0 + 0.01 * side, 1.31, 0], [x1, 1.17, 0], 0.045, 0.042), sh, sk);
      P(limb([x1, 1.17, 0], [x2, 0.95, 0], 0.04, 0.034), el, sk);
    } else {
      P(limb([x0, 1.45, 0], [x1, 1.17, 0], 0.056, 0.05), sh, sleeve, topRegion);
      P(limb([x1, 1.17, 0], [x2, 0.96, 0], 0.048, 0.044), el, sleeve, topRegion);
      P(limb([x2, 0.97, 0], [x2, 0.94, 0], 0.036, 0.034), el, sk);
    }
    const hand = new THREE.SphereGeometry(0.042, 8, 6);
    hand.scale(0.8, 1.2, 0.7);
    hand.translate(x2, 0.9, 0.005);
    P(hand, hd, sk);
  }

  // legs
  const showLegs = !(o === 'sari' || o === 'shirtLungi' || o === 'panjabiLungi');
  const legCloth = o === 'police' || o === 'shirtPants' || o === 'panjabi' || o === 'salwar' || o === 'kid';
  for (const side of [1, -1]) {
    const hp = side > 0 ? B.lHip : B.rHip;
    const kn = side > 0 ? B.lKnee : B.rKnee;
    const ft = side > 0 ? B.lFoot : B.rFoot;
    const x = 0.1 * side;
    if (showLegs) {
      const thighCol = legCloth ? spec.bottom : sk;
      P(limb([x, 0.94, 0], [x, 0.5, 0], 0.075 * w, 0.058), hp, thighCol, legCloth ? 4 : 0);
      const shinCol = o === 'kid' || o === 'lungiFolded' ? sk : spec.bottom;
      P(limb([x, 0.5, 0], [x, 0.1, 0], 0.055, 0.04), kn, shinCol, shinCol === sk ? 0 : 4);
    } else {
      P(limb([x, 0.5, 0], [x, 0.1, 0], 0.05, 0.038), kn, sk);
    }
    const foot = new THREE.BoxGeometry(0.085, 0.05, 0.22);
    foot.translate(x, 0.03, 0.05);
    P(foot, ft, o === 'police' ? 0x111111 : 0x4a2f1f);
  }

  const geos = parts.map(prep);
  // normalise attribute sets: all have position, normal, uv, color, skinIndex, skinWeight
  const merged = mergeGeometries(geos, false)!;
  geos.forEach((g) => g.dispose());

  const scale = (spec.height ?? 1) * (isKid ? 0.66 : fem ? 0.95 : 1);
  const bones: THREE.Bone[] = [];
  for (let i = 0; i < BIND.length; i++) {
    const b = new THREE.Bone();
    const p = BIND[i];
    const pp = PARENT[i] >= 0 ? BIND[PARENT[i]] : [0, 0, 0];
    b.position.set(p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]);
    if (PARENT[i] >= 0) bones[PARENT[i]].add(b);
    bones.push(b);
  }
  const material = characterMaterial().clone();
  const mesh = new THREE.SkinnedMesh(merged, material);
  mesh.add(bones[0]);
  mesh.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton(bones));
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;

  const root = new THREE.Group();
  root.add(mesh);
  mesh.scale.setScalar(scale);

  // hand props
  const lathi = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.5, 6), propMats.lathi);
  lathi.position.set(0, -0.02, 0.0);
  lathi.rotation.x = Math.PI / 2;
  lathi.position.z = 0.35;
  const phone = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.008), propMats.phone);
  phone.position.set(0, -0.04, 0.03);
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.2, 5), propMats.lathi);
  pole.position.y = 0.8;
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55, 6, 1), propMats.flagCloth);
  cloth.position.set(0.45, 1.6, 0);
  flag.add(pole, cloth);
  flag.userData.cloth = cloth;
  const umbrella = new THREE.Group();
  const ushaft = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 5), propMats.lathi);
  ushaft.position.y = 0.4;
  const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.22, 10, 1, true), propMats.umbrella);
  canopy.position.y = 0.85;
  umbrella.add(ushaft, canopy);
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.16, 6), propMats.torch);
  torch.rotation.x = Math.PI / 2;
  for (const p of [lathi, phone, flag, umbrella, torch]) {
    p.visible = false;
    p.traverse((m) => ((m as THREE.Mesh).castShadow = true));
    bones[B.rHand].add(p);
  }
  root.userData.rig = true;
  return {
    root,
    mesh,
    bones,
    rest: bones.map((b) => b.position.clone()),
    material,
    height: 1.75 * scale,
    props: { lathi, phone, flag, umbrella, torch },
  };
}

// ───────────────────────── procedural animation ─────────────────────────

export type Pose =
  | 'idle' | 'move' | 'punch' | 'push' | 'lathi' | 'hit' | 'down' | 'pedal' | 'sit' | 'cheer'
  | 'talk' | 'phone' | 'flag' | 'crouch' | 'kick' | 'carry' | 'sleep' | 'drive' | 'wave' | 'fish';

export interface AnimState {
  pose: Pose;
  t: number; // time in current pose
  phase: number; // locomotion phase
  speed: number;
  blend: number;
}

const tmpE = new THREE.Euler();
function setRot(b: THREE.Bone, x: number, y: number, z: number, k: number) {
  tmpE.set(x, y, z);
  const q = new THREE.Quaternion().setFromEuler(tmpE);
  b.quaternion.slerp(q, k);
}

/** Apply a pose to bones. k = smoothing factor for this frame (0..1). */
export function animate(rig: Rig, a: AnimState, dt: number, time: number): void {
  const b = rig.bones;
  const k = Math.min(1, dt * 14);
  const s = a.speed;
  const run = Math.min(1, Math.max(0, (s - 2.2) / 3));
  a.phase += dt * (s > 0.1 ? 2.2 + s * 1.45 : 0);
  const ph = a.phase;
  const sw = Math.sin(ph);
  const cw = Math.cos(ph);
  const breathe = Math.sin(time * 1.7) * 0.02;
  let hipY = 0;
  const p = a.pose;
  const lt = a.t;

  // defaults
  let spineX = 0, chestX = breathe, chestY = 0, headX = 0, headY = 0, hipsX = 0, hipsZ = 0, hipsY = 0;
  let lShX = 0, lShZ = 0.08, lElX = 0, rShX = 0, rShZ = -0.08, rElX = 0, lShY = 0, rShY = 0;
  let lHipX = 0, rHipX = 0, lKneeX = 0, rKneeX = 0, lFootX = 0, rFootX = 0;
  let rootX = 0;

  if (p === 'move' || p === 'idle' || p === 'talk' || p === 'phone' || p === 'flag' || p === 'carry' || p === 'wave') {
    const amp = Math.min(1, s / 1.6);
    const legA = (0.5 + run * 0.35) * amp;
    lHipX = sw * legA;
    rHipX = -sw * legA;
    lKneeX = Math.max(0, -cw) * (0.7 + run * 0.6) * amp + 0.05;
    rKneeX = Math.max(0, cw) * (0.7 + run * 0.6) * amp + 0.05;
    lFootX = -lHipX * 0.3;
    rFootX = -rHipX * 0.3;
    lShX = -sw * (0.45 + run * 0.5) * amp;
    rShX = sw * (0.45 + run * 0.5) * amp;
    lElX = -(0.15 + run * 0.9) * amp - 0.05;
    rElX = -(0.15 + run * 0.9) * amp - 0.05;
    spineX = run * 0.22 * amp;
    hipY = Math.abs(Math.sin(ph)) * 0.04 * amp * (1 + run);
    chestY = sw * 0.12 * amp;
    hipsY = -sw * 0.08 * amp;
    if (p === 'talk') {
      rShX = -0.5 + Math.sin(time * 3.1) * 0.25;
      rElX = -0.9;
      lShX = -0.2 + Math.sin(time * 2.3) * 0.1;
      headY = Math.sin(time * 1.3) * 0.2;
      headX = Math.sin(time * 2.7) * 0.05;
    }
    if (p === 'phone') {
      rShX = -1.25;
      rShZ = -0.25;
      rElX = -1.1;
      headX = 0.15;
    }
    if (p === 'flag') {
      rShX = -1.0;
      rElX = -1.1;
      lShX = -0.9;
      lElX = -1.1;
    }
    if (p === 'carry') {
      lShX = rShX = -1.2;
      lElX = rElX = -0.6;
      lShZ = 0.25;
      rShZ = -0.25;
    }
    if (p === 'wave') {
      rShZ = -2.6;
      rElX = -0.3 + Math.sin(time * 9) * 0.35;
    }
  } else if (p === 'punch') {
    const tt = Math.min(1, lt / 0.32);
    const ext = tt < 0.35 ? -tt / 0.35 * 0.4 : Math.sin(((tt - 0.35) / 0.65) * Math.PI);
    rShX = -1.5 * Math.max(0, ext) + 0.3 * Math.min(0, ext);
    rElX = -1.6 * (1 - Math.max(0, ext));
    lShX = -0.9;
    lElX = -1.6;
    chestY = -0.45 * Math.max(0, ext) + 0.2;
    lHipX = 0.35;
    rHipX = -0.25;
    lKneeX = 0.3;
    rKneeX = 0.2;
    spineX = 0.1;
  } else if (p === 'push') {
    const tt = Math.min(1, lt / 0.38);
    const ext = Math.sin(tt * Math.PI);
    lShX = rShX = -1.45 * ext - 0.2;
    lElX = rElX = -1.2 * (1 - ext) - 0.1;
    lShZ = 0.15;
    rShZ = -0.15;
    spineX = 0.3 * ext;
    lHipX = 0.45 * ext;
    rHipX = -0.3 * ext;
    lKneeX = 0.35;
    rKneeX = 0.15;
  } else if (p === 'lathi') {
    const tt = Math.min(1, lt / 0.55);
    const wind = tt < 0.4 ? tt / 0.4 : 1 - (tt - 0.4) / 0.6;
    const strike = tt < 0.4 ? 0 : Math.sin(((tt - 0.4) / 0.6) * Math.PI);
    rShX = -2.6 * wind - 0.6 * strike;
    rShZ = -0.3;
    rElX = -0.6 * wind;
    chestY = 0.6 * wind - 0.7 * strike;
    spineX = 0.25 * strike;
    lShX = -0.8;
    lElX = -1.2;
    lHipX = 0.4;
    lKneeX = 0.3;
    rHipX = -0.2;
  } else if (p === 'kick') {
    const tt = Math.min(1, lt / 0.4);
    const e = Math.sin(tt * Math.PI);
    rHipX = -1.3 * e;
    rKneeX = 0.9 * (1 - e);
    lKneeX = 0.15;
    lShX = 0.4 * e;
    rShX = -0.4 * e;
    spineX = -0.15 * e;
  } else if (p === 'hit') {
    const e = Math.exp(-lt * 6);
    spineX = -0.45 * e;
    headX = -0.5 * e;
    lShZ = 0.6 * e + 0.1;
    rShZ = -0.6 * e - 0.1;
    lShX = rShX = -0.3 * e;
    lKneeX = rKneeX = 0.2 * e;
  } else if (p === 'down') {
    const e = Math.min(1, lt / 0.45);
    rootX = -Math.PI / 2 * e;
    hipY = -0.75 * e;
    lShZ = 1.2;
    rShZ = -1.2;
    lKneeX = 0.4;
    rKneeX = 0.1;
    headY = Math.sin(time * 2) * 0.2;
  } else if (p === 'sleep') {
    rootX = -Math.PI / 2;
    hipY = -0.55;
    lShZ = 0.2;
    rShZ = -0.2;
  } else if (p === 'pedal' || p === 'drive') {
    const pp = a.phase * 1.0;
    lHipX = -1.2 + Math.sin(pp) * 0.35;
    rHipX = -1.2 - Math.sin(pp) * 0.35;
    lKneeX = 1.3 + Math.cos(pp) * 0.35;
    rKneeX = 1.3 - Math.cos(pp) * 0.35;
    lShX = rShX = -0.9;
    lElX = rElX = -0.5;
    spineX = 0.25;
    hipY = 0;
    if (p === 'drive') {
      lHipX = rHipX = -1.45;
      lKneeX = rKneeX = 1.45;
      lShX = rShX = -1.0;
      spineX = 0.05;
    }
  } else if (p === 'sit') {
    lHipX = rHipX = -1.5;
    lKneeX = rKneeX = 1.5;
    hipY = -0.42;
    lShX = rShX = -0.4;
    lElX = rElX = -0.8;
    headY = Math.sin(time * 0.7) * 0.3;
    rShX = -0.6 + Math.sin(time * 1.9) * 0.15;
  } else if (p === 'cheer') {
    const up = 0.5 + 0.5 * Math.sin(time * 7 + a.phase);
    lShZ = 2.4 + up * 0.4;
    rShZ = -2.4 - up * 0.4;
    lElX = rElX = -0.3;
    hipY = up * 0.08;
    lKneeX = rKneeX = (1 - up) * 0.3;
    headX = -0.2;
  } else if (p === 'crouch') {
    const amp = Math.min(1, s / 1.2);
    lHipX = -0.9 + sw * 0.4 * amp;
    rHipX = -0.9 - sw * 0.4 * amp;
    lKneeX = rKneeX = 1.4;
    hipY = -0.32;
    spineX = 0.6;
    headX = -0.5;
    lShX = rShX = -0.4;
  } else if (p === 'fish') {
    rShX = lShX = -1.1;
    rElX = lElX = -0.4;
    spineX = 0.1;
    lHipX = rHipX = -1.5;
    lKneeX = rKneeX = 1.5;
    hipY = -0.42;
  }

  setRot(b[B.root], rootX, 0, 0, k);
  b[B.hips].position.y = rig.rest[B.hips].y + hipY;
  setRot(b[B.hips], hipsX, hipsY, hipsZ, k);
  setRot(b[B.spine], spineX, 0, 0, k);
  setRot(b[B.chest], chestX, chestY, 0, k);
  setRot(b[B.head], headX, headY, 0, k);
  setRot(b[B.lSh], lShX, lShY, lShZ, k);
  setRot(b[B.rSh], rShX, rShY, rShZ, k);
  setRot(b[B.lEl], lElX, 0, 0, k);
  setRot(b[B.rEl], rElX, 0, 0, k);
  setRot(b[B.lHip], lHipX, 0, 0, k);
  setRot(b[B.rHip], rHipX, 0, 0, k);
  setRot(b[B.lKnee], lKneeX, 0, 0, k);
  setRot(b[B.rKnee], rKneeX, 0, 0, k);
  setRot(b[B.lFoot], lFootX, 0, 0, k);
  setRot(b[B.rFoot], rFootX, 0, 0, k);
  a.t += dt;
}

// ───────────────────────── cast presets ─────────────────────────
export const SKINS = [0xc68a5e, 0xb07450, 0x9a6442, 0xd29a6e, 0x8a5a3a, 0xbd8460];

export const PRESETS: Record<string, CharSpec> = {
  rahim: { outfit: 'panjabiLungi', skin: 0xc48a60, top: 0xf3f0e8, bottom: 0x2f5d8a, hair: 0x15100c, moustache: true, gamcha: 0xb83227, height: 1.02 },
  sumon: { outfit: 'lungiFolded', skin: 0x9e6844, top: 0x2f6fb0, bottom: 0x1e7a4a, hair: 0x0c0a08, gamcha: 0xc0392b, build: 1.15, height: 1.03 },
  mitu: { outfit: 'salwar', skin: 0xc99068, top: 0xd6336c, bottom: 0xf7e1ea, hair: 0x0c0806, longHair: true, orna: 0xffc107 },
  kalu: { outfit: 'panjabiLungi', skin: 0x8f5c3c, top: 0x1b1b1f, bottom: 0x6b1f2a, hair: 0x050505, moustache: true, sunglasses: true, chain: true, build: 1.25, height: 1.02 },
  oc: { outfit: 'police', skin: 0xb07a52, top: 0x8f8a5a, bottom: 0x5e5a3a, hair: 0x0a0a0a, moustache: true, cap: true, build: 1.2 },
  murobbi: { outfit: 'panjabiLungi', skin: 0xb98058, top: 0xfafaf5, bottom: 0x3d6b4f, hair: 0xe8e8e8, tupi: true, beard: 0xf2f2f2, height: 0.97 },
  nani: { outfit: 'sari', skin: 0xb07a55, top: 0xf2efe6, bottom: 0xf2efe6, hair: 0xdedede, headCover: true, height: 0.93 },
  krishok: { outfit: 'lungiFolded', skin: 0x8a5a3a, top: 0xe8e2d0, bottom: 0x3a5f8a, hair: 0x101010, gamcha: 0x2e8b57, moustache: true },
  jele: { outfit: 'shirtLungi', skin: 0x7d5034, top: 0x7a3e2a, bottom: 0x6a2f6a, hair: 0x0a0a0a, gamcha: 0xd35400 },
  contractor: { outfit: 'shirtPants', skin: 0xc28a60, top: 0xf1c40f, bottom: 0x2c3e50, hair: 0x111111, moustache: true, build: 1.35, sunglasses: false, chain: true },
  dudok: { outfit: 'shirtPants', skin: 0xb88660, top: 0xdfe8f0, bottom: 0x1f2a36, hair: 0x202020, glasses: true },
  bolta: { outfit: 'shirtLungi', skin: 0x8a5a3a, top: 0xe74c3c, bottom: 0x2c3e50, hair: 0x0a0a0a, build: 0.9 },
  hashem: { outfit: 'shirtLungi', skin: 0xa46a44, top: 0xffffff, bottom: 0x1f6f5f, hair: 0x9a9a9a, gamcha: 0xc0392b, moustache: true, build: 1.2 },
  presiding: { outfit: 'shirtPants', skin: 0xb98058, top: 0xffffff, bottom: 0x333333, hair: 0x333333, glasses: true },
  teacher: { outfit: 'panjabi', skin: 0xb98058, top: 0xe9dcc0, bottom: 0xf5f5f5, hair: 0xb0b0b0, glasses: true },
  kerani: { outfit: 'shirtPants', skin: 0xc49060, top: 0x9ec5e8, bottom: 0x3b3b3b, hair: 0x101010, moustache: true },
  boy: { outfit: 'kid', skin: 0xa86e48, top: 0xf39c12, bottom: 0x1f4f8f, hair: 0x080808 },
  constable: { outfit: 'police', skin: 0x9a6442, top: 0x8f8a5a, bottom: 0x5e5a3a, hair: 0x0a0a0a, cap: true },
  goon: { outfit: 'lungiFolded', skin: 0x8a5a3a, top: 0x111111, bottom: 0x7b241c, hair: 0x050505, gamcha: 0x111111, build: 1.1 },
  narrator: { outfit: 'shirtPants', skin: 0xb98058, top: 0xffffff, bottom: 0x333333, hair: 0x333333 },
};

const TOPS = [0xe74c3c, 0x3498db, 0x2ecc71, 0xf1c40f, 0xecf0f1, 0x9b59b6, 0xe67e22, 0x1abc9c, 0x34495e, 0xd35400, 0xfafafa, 0x7f8c8d];
const LUNGIS = [0x2e4a7d, 0x1e7a4a, 0x6a2f6a, 0x7b241c, 0x2c3e50, 0x16a085, 0x8e44ad, 0x34495e];
const SARIS = [0xc0392b, 0x16a085, 0x8e44ad, 0xf39c12, 0x2980b9, 0xd35400, 0x27ae60, 0xe84393];

export function randomVillager(r: () => number): CharSpec {
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const kind = r();
  const skin = pick(SKINS);
  if (kind < 0.24) return { outfit: 'sari', skin, top: pick(SARIS), bottom: pick(SARIS), hair: 0x0a0806, headCover: r() < 0.6, longHair: true };
  if (kind < 0.34) return { outfit: 'salwar', skin, top: pick(SARIS), bottom: 0xf5f0e6, hair: 0x0a0806, longHair: true, orna: pick(SARIS) };
  if (kind < 0.46) return { outfit: 'kid', skin, top: pick(TOPS), bottom: pick(LUNGIS), hair: 0x080808 };
  if (kind < 0.66) return { outfit: 'shirtLungi', skin, top: pick(TOPS), bottom: pick(LUNGIS), hair: r() < 0.2 ? 0xb5b5b5 : 0x0a0a0a, moustache: r() < 0.5, gamcha: r() < 0.3 ? pick(SARIS) : null, build: 0.9 + r() * 0.3 };
  if (kind < 0.8) return { outfit: 'lungiFolded', skin, top: pick(TOPS), bottom: pick(LUNGIS), hair: 0x0a0a0a, gamcha: r() < 0.5 ? pick(SARIS) : null, moustache: r() < 0.4 };
  if (kind < 0.86) return { outfit: 'panjabiLungi', skin, top: pick([0xf5f5f0, 0xe9dcc0, 0xbfd7ea, 0xd5e8d4, 0xf6e7b0]), bottom: pick(LUNGIS), hair: r() < 0.3 ? 0xd0d0d0 : 0x0a0a0a, tupi: r() < 0.4, beard: r() < 0.3 ? 0xdedede : null, gamcha: r() < 0.35 ? pick(SARIS) : null, moustache: r() < 0.4 };
  if (kind < 0.93) return { outfit: 'panjabi', skin, top: pick([0xf5f5f0, 0xe9dcc0, 0xbfd7ea, 0xfadbd8]), bottom: 0xf0f0f0, hair: r() < 0.3 ? 0xd0d0d0 : 0x0a0a0a, tupi: r() < 0.5, beard: r() < 0.35 ? (r() < 0.5 ? 0xe0e0e0 : 0x111111) : null };
  return { outfit: 'shirtPants', skin, top: pick(TOPS), bottom: pick([0x2c3e50, 0x34495e, 0x5d4037]), hair: 0x0a0a0a };
}
