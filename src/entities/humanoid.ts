// Procedural villagers: rigid-skinned parts merged into one SkinnedMesh (one draw call each).
import * as THREE from 'three';
import { DEPTH_SKINNED } from '../world/depth';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { atlasRect, characterAtlas } from '../world/textures';
import { LOCO_TAU, Spring, StateBlender, attackCurve, clamp, easeOutCubic, locomotionTarget, strideRate } from './animblend';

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
  props: { lathi: THREE.Object3D; phone: THREE.Object3D; flag: THREE.Object3D; umbrella: THREE.Object3D; torch: THREE.Object3D; gift: THREE.Object3D };
}

const propMats = {
  lathi: new THREE.MeshStandardMaterial({ color: 0x8a6a3c, roughness: 0.7 }),
  phone: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.5, emissive: 0x223344, emissiveIntensity: 0.6 }),
  flagCloth: new THREE.MeshStandardMaterial({ color: 0x1e8449, roughness: 0.8, side: THREE.DoubleSide }),
  umbrella: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6, side: THREE.DoubleSide }),
  torch: new THREE.MeshStandardMaterial({ color: 0x444444, emissive: 0xfff2b0, emissiveIntensity: 1.5 }),
  wrapper: new THREE.MeshStandardMaterial({ color: 0x6b2d1a, roughness: 0.35, metalness: 0.2 }),
  foil: new THREE.MeshStandardMaterial({ color: 0xd9b45a, roughness: 0.25, metalness: 0.8 }),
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
  mesh.customDepthMaterial = DEPTH_SKINNED;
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
  // chocolate bar for the children (chairman's visit)
  const gift = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.05), propMats.wrapper);
  const foilEnd = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.052), propMats.foil);
  foilEnd.position.x = 0.055;
  gift.add(bar, foilEnd);
  gift.position.set(0, -0.05, 0.04);
  for (const p of [lathi, phone, flag, umbrella, torch, gift]) {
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
    props: { lathi, phone, flag, umbrella, torch, gift },
  };
}

// ───────────────────────── procedural animation ─────────────────────────
// Locomotion is a weighted blend of idle / walk / run parameter sets (StateBlender), the stride phase
// follows ground speed so feet don't slide, attacks use wind-up / strike / recovery curves that peak
// exactly at the gameplay hit time, and springs add lean into acceleration and turns, head lag and
// landing bob. Bone rotations are smoothed with frame-rate independent damping.

export type Pose =
  | 'idle' | 'move' | 'punch' | 'push' | 'lathi' | 'hit' | 'down' | 'pedal' | 'sit' | 'cheer'
  | 'talk' | 'phone' | 'flag' | 'crouch' | 'kick' | 'carry' | 'sleep' | 'drive' | 'wave' | 'fish'
  | 'swim' | 'row' | 'ride' | 'hug' | 'handshake' | 'give' | 'receive' | 'winded';

interface AnimMix {
  loco: StateBlender<'idle' | 'walk' | 'run'>;
  lean: Spring;
  bank: Spring;
  headLag: Spring;
  bob: Spring;
  wasAir: boolean;
}

export interface AnimState {
  pose: Pose;
  t: number; // time in current pose
  phase: number; // locomotion phase
  speed: number;
  blend: number;
  /** yaw rate (rad/s), set by the controller */
  turn?: number;
  /** forward acceleration (m/s²), set by the controller */
  accel?: number;
  /** 1 while airborne (jumping / falling) */
  air?: number;
  /** 0..1 exhaustion (stamina empty) */
  tired?: number;
  mix?: AnimMix;
}

/** Duration, wind-up end and normalised hit time per attack (hit = ATTACKS.hitAt / dur in actor.ts). */
export const ATTACK_SHAPE: Record<'punch' | 'push' | 'lathi' | 'kick', { dur: number; wind: number; hit: number }> = {
  punch: { dur: 0.32, wind: 0.22, hit: 0.5 },
  push: { dur: 0.38, wind: 0.2, hit: 0.18 / 0.38 },
  lathi: { dur: 0.55, wind: 0.36, hit: 0.32 / 0.55 },
  kick: { dur: 0.4, wind: 0.22, hit: 0.5 },
};

const KEYS = [
  'rootX', 'rootZ', 'hipY', 'hipsX', 'hipsY', 'hipsZ', 'spineX', 'spineZ', 'chestX', 'chestY', 'headX', 'headY',
  'lShX', 'lShY', 'lShZ', 'lElX', 'rShX', 'rShY', 'rShZ', 'rElX',
  'lHipX', 'lHipZ', 'rHipX', 'rHipZ', 'lKneeX', 'rKneeX', 'lFootX', 'rFootX',
] as const;
type BP = Record<(typeof KEYS)[number], number>;

// Pose params are built and applied within one animate() call, so a small ring of reused objects
// replaces several fresh 28-field objects per character per frame (less garbage, fewer GC pauses).
const POOL: BP[] = [];
let poolI = 0;
function zero(): BP {
  let o = POOL[poolI];
  if (!o) POOL[poolI] = o = {} as BP;
  poolI = (poolI + 1) % 32;
  for (let i = 0; i < KEYS.length; i++) {
    const k = KEYS[i];
    o[k] = 0;
  }
  o.lShZ = 0.08;
  o.rShZ = -0.08;
  return o;
}
function addW(dst: BP, src: BP, w: number): void {
  for (let i = 0; i < KEYS.length; i++) {
    const k = KEYS[i];
    dst[k] += src[k] * w;
  }
}
function blendInto(src: BP, w: number): BP {
  const o = zero();
  for (let i = 0; i < KEYS.length; i++) {
    const k = KEYS[i];
    o[k] = src[k] * w;
  }
  return o;
}

/** Standing: breathing, slow weight shift, relaxed arms, occasional glance. tired 1 = hands on knees. */
export function idleParams(time: number, seed: number, tired: number): BP {
  const p = zero();
  const br = Math.sin(time * (1.7 + tired * 2.6));
  p.chestX = br * (0.02 + tired * 0.05);
  const shift = Math.sin(time * 0.55 + seed);
  p.hipsZ = shift * 0.035;
  p.spineZ = -shift * 0.02;
  p.lHipZ = shift * 0.03;
  p.rHipZ = shift * 0.03;
  p.lKneeX = 0.04 + Math.max(0, -shift) * 0.08;
  p.rKneeX = 0.04 + Math.max(0, shift) * 0.08;
  p.headY = Math.sin(time * 0.37 + seed * 2) * 0.16;
  p.headX = Math.sin(time * 0.23 + seed) * 0.04;
  p.lShX = p.rShX = 0.04 + br * 0.01;
  p.lElX = p.rElX = -0.12;
  if (tired > 0) {
    p.spineX += 0.65 * tired;
    p.headX -= 0.35 * tired;
    p.lShX += -0.85 * tired;
    p.rShX += -0.85 * tired;
    p.lHipX = p.rHipX = -0.25 * tired;
    p.lKneeX += 0.35 * tired;
    p.rKneeX += 0.35 * tired;
    p.hipY = -0.06 * tired;
  }
  return p;
}

/** One gait sample at phase ph. run 0 = walk, 1 = run. amp scales the stride at low speed. */
export function gaitParams(ph: number, run: number, amp: number): BP {
  const p = zero();
  const sw = Math.sin(ph);
  const cw = Math.cos(ph);
  const legA = (0.48 + run * 0.4) * amp;
  p.lHipX = sw * legA;
  p.rHipX = -sw * legA;
  // knee flexes in the swing and a little at heel strike
  p.lKneeX = (Math.max(0, -cw) * (0.75 + run * 0.75) + 0.08 + Math.max(0, sw) * 0.12 * (1 - run)) * amp + 0.04;
  p.rKneeX = (Math.max(0, cw) * (0.75 + run * 0.75) + 0.08 + Math.max(0, -sw) * 0.12 * (1 - run)) * amp + 0.04;
  // ankle: toe-off push and heel strike
  p.lFootX = (-p.lHipX * 0.35 + Math.max(0, -cw) * 0.25) * amp;
  p.rFootX = (-p.rHipX * 0.35 + Math.max(0, cw) * 0.25) * amp;
  // arms counter-swing; elbows tuck when running
  p.lShX = -sw * (0.42 + run * 0.55) * amp;
  p.rShX = sw * (0.42 + run * 0.55) * amp;
  p.lElX = -(0.18 + run * 1.05) * amp - 0.06 - Math.max(0, sw) * 0.2 * amp;
  p.rElX = -(0.18 + run * 1.05) * amp - 0.06 - Math.max(0, -sw) * 0.2 * amp;
  p.lShZ = 0.08 + run * 0.08;
  p.rShZ = -0.08 - run * 0.08;
  // body: lean, bob twice per stride, pelvis rotation and drop, shoulders counter-rotate
  p.spineX = (0.04 + run * 0.2) * amp;
  p.hipY = (Math.abs(Math.cos(ph)) - 0.6) * (0.035 + run * 0.05) * amp;
  p.hipsY = -sw * (0.09 + run * 0.05) * amp;
  p.hipsZ = cw * 0.04 * amp * (1 - run * 0.5);
  p.chestY = sw * (0.11 + run * 0.08) * amp;
  p.headY = -p.chestY * 0.6;
  p.headX = -p.spineX * 0.5;
  return p;
}

const tmpE = new THREE.Euler();
const tmpQ = new THREE.Quaternion();
function setRot(b: THREE.Bone, x: number, y: number, z: number, k: number) {
  tmpE.set(x, y, z);
  tmpQ.setFromEuler(tmpE);
  b.quaternion.slerp(tmpQ, k);
}

const LOCO_POSES = new Set<Pose>(['move', 'idle', 'talk', 'phone', 'flag', 'carry', 'wave', 'winded']);

function poseParams(p: Pose, a: AnimState, time: number, ph: number, amp: number, lean: number, bank: number, seed: number): BP {
  const P = zero();
  const lt = a.t;
  const s = a.speed;
  P.chestX = Math.sin(time * 1.7) * 0.02;
  if (p === 'punch' || p === 'push' || p === 'lathi' || p === 'kick') {
    const sh = ATTACK_SHAPE[p];
    const { wind, ext } = attackCurve(lt / sh.dur, sh.wind, sh.hit);
    if (p === 'punch') {
      // right cross: guard up, hips and shoulders drive through
      P.lShX = -0.95;
      P.lElX = -1.7;
      P.rShX = 0.35 * wind - 1.55 * ext;
      P.rElX = -1.7 * (1 - ext) - 0.1;
      P.rShZ = -0.1 - 0.15 * ext;
      P.chestY = 0.3 * wind - 0.55 * ext + 0.1;
      P.hipsY = 0.12 * wind - 0.22 * ext;
      P.spineX = 0.08 + 0.12 * ext;
      P.lHipX = -0.3;
      P.rHipX = 0.25;
      P.lKneeX = 0.35;
      P.rKneeX = 0.25 + 0.1 * ext;
      P.rFootX = -0.2 * ext;
      P.headX = -0.06;
    } else if (p === 'push') {
      P.lShX = P.rShX = 0.25 * wind - 1.5 * ext - 0.15;
      P.lElX = P.rElX = -1.4 * (1 - ext) - 0.1;
      P.lShZ = 0.18;
      P.rShZ = -0.18;
      P.spineX = -0.08 * wind + 0.35 * ext;
      P.lHipX = -0.45 * ext;
      P.rHipX = 0.3 * ext;
      P.lKneeX = 0.35 + 0.2 * ext;
      P.rKneeX = 0.15;
    } else if (p === 'lathi') {
      P.rShX = -2.7 * wind - 0.55 * ext;
      P.rShZ = -0.3;
      P.rElX = -0.7 * wind - 0.1;
      P.chestY = 0.65 * wind - 0.75 * ext;
      P.hipsY = 0.2 * wind - 0.25 * ext;
      P.spineX = -0.1 * wind + 0.32 * ext;
      P.lShX = -0.8;
      P.lElX = -1.2;
      P.lHipX = -0.4;
      P.lKneeX = 0.35;
      P.rHipX = 0.2;
      P.rKneeX = 0.15;
    } else {
      P.rHipX = 0.35 * wind - 1.35 * ext;
      P.rKneeX = 1.1 * wind + 0.35 * (1 - ext) * (1 - wind);
      P.lKneeX = 0.18;
      P.lShX = 0.4 * ext;
      P.rShX = -0.4 * ext;
      P.lShZ = 0.35;
      P.rShZ = -0.35;
      P.spineX = -0.18 * ext;
    }
  } else if (p === 'hit') {
    const e = Math.exp(-lt * 6);
    P.spineX = -0.45 * e;
    P.headX = -0.5 * e;
    P.lShZ = 0.6 * e + 0.1;
    P.rShZ = -0.6 * e - 0.1;
    P.lShX = P.rShX = -0.3 * e;
    P.lKneeX = P.rKneeX = 0.2 * e;
  } else if (p === 'down') {
    const e = easeOutCubic(Math.min(1, lt / 0.45));
    P.rootX = (-Math.PI / 2) * e;
    P.hipY = -0.75 * e;
    P.lShZ = 1.2;
    P.rShZ = -1.2;
    P.lKneeX = 0.4;
    P.rKneeX = 0.1;
    P.headY = Math.sin(time * 2) * 0.2;
  } else if (p === 'sleep') {
    P.rootX = -Math.PI / 2;
    P.hipY = -0.55;
    P.lShZ = 0.2;
    P.rShZ = -0.2;
  } else if (p === 'pedal' || p === 'drive') {
    P.lHipX = -1.2 + Math.sin(ph) * 0.35;
    P.rHipX = -1.2 - Math.sin(ph) * 0.35;
    P.lKneeX = 1.3 + Math.cos(ph) * 0.35;
    P.rKneeX = 1.3 - Math.cos(ph) * 0.35;
    P.lShX = P.rShX = -0.9;
    P.lElX = P.rElX = -0.5;
    P.spineX = 0.25 + lean * 0.5;
    P.rootZ = bank * 0.6;
    if (p === 'drive') {
      P.lHipX = P.rHipX = -1.45;
      P.lKneeX = P.rKneeX = 1.45;
      P.lShX = P.rShX = -1.0;
      P.spineX = 0.05;
    }
  } else if (p === 'ride') {
    // motorbike: knees grip the tank, hands on the bars, lean into turns
    P.lHipX = P.rHipX = -1.3;
    P.lHipZ = 0.12;
    P.rHipZ = -0.12;
    P.lKneeX = P.rKneeX = 1.5;
    P.lFootX = P.rFootX = 0.3;
    P.lShX = P.rShX = -1.05;
    P.lShZ = 0.22;
    P.rShZ = -0.22;
    P.lElX = P.rElX = -0.45;
    P.spineX = 0.28;
    P.headX = -0.22;
    P.rootZ = bank * 1.6;
  } else if (p === 'row') {
    // nouka: sit and pull the boitha (oar) through the water
    const st = Math.sin(ph);
    P.lHipX = P.rHipX = -1.45;
    P.lKneeX = P.rKneeX = 1.4;
    P.hipY = -0.42;
    P.spineX = 0.2 + st * 0.22;
    P.lShX = P.rShX = -1.2 - st * 0.45;
    P.lElX = P.rElX = -0.5 + st * 0.35;
    P.lShZ = 0.4;
    P.rShZ = -0.05;
    P.chestY = 0.35 + st * 0.12;
  } else if (p === 'swim') {
    // front crawl when moving, treading water when still
    const k = clamp(s / 1.2, 0, 1);
    const st = Math.sin(ph);
    const ct = Math.cos(ph);
    const crawl = zero();
    crawl.rootX = 1.3;
    crawl.hipY = -0.25;
    crawl.headX = -0.9 + Math.max(0, st) * 0.15;
    crawl.headY = Math.max(0, st) * 0.6; // breathe to the side
    crawl.lShX = -1.6 + 1.5 * st;
    crawl.rShX = -1.6 - 1.5 * st;
    crawl.lShZ = 0.25 + Math.max(0, ct) * 0.5;
    crawl.rShZ = -0.25 - Math.max(0, -ct) * 0.5;
    crawl.lElX = -0.9 * Math.max(0, ct);
    crawl.rElX = -0.9 * Math.max(0, -ct);
    crawl.chestY = st * 0.25;
    crawl.lHipX = Math.sin(ph * 3) * 0.28;
    crawl.rHipX = -Math.sin(ph * 3) * 0.28;
    crawl.lKneeX = 0.25 + Math.max(0, Math.sin(ph * 3)) * 0.3;
    crawl.rKneeX = 0.25 + Math.max(0, -Math.sin(ph * 3)) * 0.3;
    crawl.lFootX = crawl.rFootX = 0.7;
    const tread = zero();
    tread.spineX = 0.1;
    tread.lShX = tread.rShX = -0.55;
    tread.lShZ = 0.7 + Math.sin(time * 3.2) * 0.35;
    tread.rShZ = -0.7 - Math.sin(time * 3.2) * 0.35;
    tread.lElX = tread.rElX = -0.6;
    tread.lHipX = -0.6 + Math.sin(time * 2.6) * 0.35;
    tread.rHipX = -0.6 - Math.sin(time * 2.6) * 0.35;
    tread.lKneeX = 0.9 + Math.cos(time * 2.6) * 0.3;
    tread.rKneeX = 0.9 - Math.cos(time * 2.6) * 0.3;
    tread.headX = -0.15;
    tread.hipY = Math.sin(time * 2.2) * 0.03;
    const out = blendInto(crawl, k);
    addW(out, tread, 1 - k);
    return out;
  } else if (p === 'sit') {
    P.lHipX = P.rHipX = -1.5;
    P.lKneeX = P.rKneeX = 1.5;
    P.hipY = -0.42;
    P.lShX = -0.4;
    P.lElX = P.rElX = -0.8;
    P.headY = Math.sin(time * 0.7 + seed) * 0.3;
    P.rShX = -0.6 + Math.sin(time * 1.9) * 0.15;
  } else if (p === 'cheer') {
    const up = 0.5 + 0.5 * Math.sin(time * 7 + a.phase);
    P.lShZ = 2.4 + up * 0.4;
    P.rShZ = -2.4 - up * 0.4;
    P.lElX = P.rElX = -0.3;
    P.hipY = up * 0.08;
    P.lKneeX = P.rKneeX = (1 - up) * 0.3;
    P.headX = -0.2;
  } else if (p === 'crouch') {
    const sw = Math.sin(ph);
    P.lHipX = -0.9 + sw * 0.4 * amp;
    P.rHipX = -0.9 - sw * 0.4 * amp;
    P.lKneeX = P.rKneeX = 1.4;
    P.hipY = -0.32;
    P.spineX = 0.6;
    P.headX = -0.5;
    P.lShX = P.rShX = -0.4;
  } else if (p === 'fish') {
    P.rShX = P.lShX = -1.1;
    P.rElX = P.lElX = -0.4;
    P.spineX = 0.1;
    P.lHipX = P.rHipX = -1.5;
    P.lKneeX = P.rKneeX = 1.5;
    P.hipY = -0.42;
  } else if (p === 'hug') {
    // kolakuli: chest to chest, one arm over the partner's shoulder and one around the back,
    // the head moves to the right shoulder, then the left, then the right again
    const beat = Math.floor(lt / 0.75) % 3;
    const side = beat === 1 ? -1 : 1;
    const inA = easeOutCubic(Math.min(1, lt / 0.35));
    P.rShX = -1.55 * inA;
    P.lShX = -1.0 * inA;
    P.rShY = 0.45 * inA;
    P.lShY = -0.55 * inA;
    P.rElX = -1.0 * inA;
    P.lElX = -0.75 * inA;
    P.rShZ = -0.05;
    P.lShZ = 0.05;
    P.chestY = 0.22 * side * inA;
    P.headY = 0.6 * side * inA;
    P.headX = 0.1 * inA;
    P.spineX = 0.14 * inA;
    P.chestX = Math.sin(lt * 8) * 0.015;
  } else if (p === 'handshake') {
    const inA = easeOutCubic(Math.min(1, lt / 0.3));
    const pump = lt > 0.35 ? Math.sin((lt - 0.35) * 14) * Math.exp(-(lt - 0.35) * 1.5) : 0;
    P.rShX = -0.85 * inA + pump * 0.12;
    P.rShZ = -0.05;
    P.rElX = -0.55 * inA - pump * 0.1;
    // left hand comes over the shake: a warm two-handed village handshake
    P.lShX = -0.3 * inA;
    P.lElX = -1.2 * inA;
    P.lShY = -0.35 * inA;
    P.spineX = 0.12 * inA;
    P.headX = 0.12 * inA;
    P.lKneeX = P.rKneeX = 0.06;
  } else if (p === 'give') {
    // crouch to a child's height and hold out the chocolate
    const inA = easeOutCubic(Math.min(1, lt / 0.45));
    P.lHipX = P.rHipX = -0.95 * inA;
    P.lKneeX = P.rKneeX = 1.5 * inA;
    P.lFootX = P.rFootX = -0.5 * inA;
    P.hipY = -0.42 * inA;
    P.spineX = 0.25 * inA;
    P.rShX = -1.15 * inA;
    P.rElX = -0.35 * inA;
    P.lShX = -0.2;
    P.lElX = -0.5;
    P.headX = 0.15 * inA;
  } else if (p === 'receive') {
    // child: reaches up with both hands, then hops with joy
    const inA = easeOutCubic(Math.min(1, lt / 0.4));
    const hop = lt > 1.0 ? Math.abs(Math.sin((lt - 1.0) * 7)) : 0;
    P.lShX = P.rShX = -1.4 * inA;
    P.lShZ = 0.15;
    P.rShZ = -0.15;
    P.lElX = P.rElX = -0.6 * inA;
    P.headX = -0.3 * inA;
    P.hipY = hop * 0.1;
    P.lKneeX = P.rKneeX = (1 - hop) * 0.2;
    if (lt > 1.0) {
      P.lShZ = 2.3;
      P.rShZ = -2.3;
    }
  }
  return P;
}

/** Apply a pose to bones. */
export function animate(rig: Rig, a: AnimState, dt: number, time: number): void {
  const b = rig.bones;
  if (!a.mix) {
    a.mix = {
      loco: new StateBlender(['idle', 'walk', 'run'] as const, { idle: LOCO_TAU.idle, walk: LOCO_TAU.walk, run: LOCO_TAU.run }, 'idle'),
      lean: new Spring(),
      bank: new Spring(),
      headLag: new Spring(),
      bob: new Spring(),
      wasAir: false,
    };
  }
  const mx = a.mix;
  const s = a.speed;
  const p = a.pose;
  const seed = (rig.height * 7.3) % 3;
  const tired = clamp(a.tired ?? 0, 0, 1);

  // locomotion weights and stride phase locked to ground speed
  mx.loco.update(dt, locomotionTarget(s));
  const wIdle = mx.loco.get('idle');
  const wWalk = mx.loco.get('walk');
  const wRun = mx.loco.get('run');
  const runness = wWalk + wRun > 1e-4 ? wRun / (wWalk + wRun) : 0;
  if (p === 'pedal' || p === 'drive' || p === 'row' || p === 'ride') a.phase += dt * (Math.abs(s) > 0.1 ? 1.2 + Math.abs(s) * 0.9 : 0);
  else if (p === 'swim') a.phase += dt * (1.6 + s * 1.1);
  else a.phase += dt * strideRate(s, runness);
  const ph = a.phase;
  const amp = clamp(s / 1.4, 0, 1);

  // secondary motion
  const accel = clamp(a.accel ?? 0, -12, 12);
  const lean = mx.lean.step(dt, clamp(accel * 0.018, -0.18, 0.22), 2.2, 0.55);
  const bank = mx.bank.step(dt, clamp(-(a.turn ?? 0) * Math.min(1, Math.abs(s) / 4) * 0.07, -0.22, 0.22), 2.0, 0.6);
  const headLag = mx.headLag.step(dt, clamp((a.turn ?? 0) * 0.12, -0.5, 0.5), 3.0, 0.7);
  const air = (a.air ?? 0) > 0;
  if (mx.wasAir && !air) mx.bob.v -= 1.4; // landing squash
  mx.wasAir = air;
  const bob = mx.bob.step(dt, 0, 4.5, 0.45);

  let P: BP;
  if (LOCO_POSES.has(p)) {
    P = idleParams(time, seed, p === 'winded' ? 1 : tired * (1 - amp));
    for (let i = 0; i < KEYS.length; i++) {
      const k = KEYS[i];
      P[k] *= wIdle;
    }
    addW(P, gaitParams(ph, 0, amp), wWalk);
    addW(P, gaitParams(ph, 1, amp), wRun);
    P.lShZ += 0.08 * (1 - wIdle - wWalk - wRun);
    P.rShZ -= 0.08 * (1 - wIdle - wWalk - wRun);
    P.spineX += lean + 0.12 * tired * amp;
    P.rootZ = bank;
    P.headY += headLag;
    P.hipY += bob * 0.08;
    if (air) {
      P.lHipX = -0.5;
      P.rHipX = -0.2;
      P.lKneeX = 0.9;
      P.rKneeX = 0.6;
      P.lShX = P.rShX = -0.5;
      P.lShZ = 0.5;
      P.rShZ = -0.5;
    }
    // upper-body overlays on top of the gait
    if (p === 'talk') {
      P.rShX = -0.5 + Math.sin(time * 3.1) * 0.25;
      P.rElX = -0.9;
      P.lShX = -0.2 + Math.sin(time * 2.3) * 0.1;
      P.headY = Math.sin(time * 1.3) * 0.2;
      P.headX = Math.sin(time * 2.7) * 0.05;
    } else if (p === 'phone') {
      P.rShX = -1.25;
      P.rShZ = -0.25;
      P.rElX = -1.1;
      P.headX = 0.15;
    } else if (p === 'flag') {
      P.rShX = -1.0;
      P.rElX = -1.1;
      P.lShX = -0.9;
      P.lElX = -1.1;
    } else if (p === 'carry') {
      P.lShX = P.rShX = -1.2;
      P.lElX = P.rElX = -0.6;
      P.lShZ = 0.25;
      P.rShZ = -0.25;
    } else if (p === 'wave') {
      P.rShZ = -2.6;
      P.rElX = -0.3 + Math.sin(time * 9) * 0.35;
      P.headX = -0.08;
    }
  } else P = poseParams(p, a, time, ph, amp, lean, bank, seed);

  // bone smoothing: fast for strikes and hits, softer elsewhere (frame-rate independent)
  const strike = p === 'punch' || p === 'push' || p === 'lathi' || p === 'kick';
  const tau = strike ? 0.03 : p === 'hit' ? 0.025 : p === 'swim' ? 0.05 : 0.07;
  const k = 1 - Math.exp(-dt / tau);
  setRot(b[B.root], P.rootX, 0, P.rootZ, k);
  b[B.hips].position.y = rig.rest[B.hips].y + P.hipY;
  setRot(b[B.hips], P.hipsX, P.hipsY, P.hipsZ, k);
  setRot(b[B.spine], P.spineX, 0, P.spineZ, k);
  setRot(b[B.chest], P.chestX, P.chestY, 0, k);
  setRot(b[B.head], P.headX, P.headY, 0, k);
  setRot(b[B.lSh], P.lShX, P.lShY, P.lShZ, k);
  setRot(b[B.rSh], P.rShX, P.rShY, P.rShZ, k);
  setRot(b[B.lEl], P.lElX, 0, 0, k);
  setRot(b[B.rEl], P.rElX, 0, 0, k);
  setRot(b[B.lHip], P.lHipX, 0, P.lHipZ, k);
  setRot(b[B.rHip], P.rHipX, 0, P.rHipZ, k);
  setRot(b[B.lKnee], P.lKneeX, 0, 0, k);
  setRot(b[B.rKnee], P.rKneeX, 0, 0, k);
  setRot(b[B.lFoot], P.lFootX, 0, 0, k);
  setRot(b[B.rFoot], P.rFootX, 0, 0, k);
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
  elder: { outfit: 'panjabiLungi', skin: 0xa8754e, top: 0xf2efe4, bottom: 0x4a5d3a, hair: 0xe0e0e0, tupi: true, beard: 0xf0f0f0, gamcha: 0x8e2b2b, height: 0.96 },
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
