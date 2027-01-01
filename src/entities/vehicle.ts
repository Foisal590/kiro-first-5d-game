// Village vehicles: bicycle, rickshaw, CNG auto-rickshaw, miking van, motorbike, nouka (row boat),
// thela gari (push cart), gorur gari (bullock cart).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tex } from '../world/textures';

/** Merge every static child mesh (not wheels / animated parts) into one mesh per material. */
export function mergeStatic(root: THREE.Group, keep: THREE.Object3D[]): void {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const keepSet = new Set<THREE.Object3D>();
  keep.forEach((k) => k.traverse((o) => keepSet.add(o)));
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const victims: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || keepSet.has(m) || Array.isArray(m.material)) return;
    let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g = g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const mat = m.material as THREE.Material;
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat)!.push(g);
    victims.push(m);
  });
  for (const v of victims) v.parent?.remove(v);
  for (const [mat, list] of byMat) {
    const merged = mergeGeometries(list, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    root.add(mesh);
  }
}

export type VehicleType = 'cycle' | 'rickshaw' | 'cng' | 'van' | 'bike' | 'nouka' | 'thela' | 'gorur';

export interface VehicleSpec {
  maxSpeed: number;
  accel: number;
  turn: number;
  radius: number;
  seatY: number;
  seatZ: number;
  pose: 'pedal' | 'drive' | 'carry' | 'sit' | 'ride' | 'row';
  drivable: boolean;
  bell: 'bell' | 'horn' | 'none';
  /** floats on the river instead of driving on land */
  water?: boolean;
  /** extra reach when getting on (boats are boarded from the bank) */
  reach?: number;
}

export const VSPEC: Record<VehicleType, VehicleSpec> = {
  cycle: { maxSpeed: 9, accel: 6, turn: 2.6, radius: 0.7, seatY: 0.45, seatZ: -0.15, pose: 'pedal', drivable: true, bell: 'bell' },
  rickshaw: { maxSpeed: 7.5, accel: 4, turn: 1.9, radius: 1.1, seatY: 0.55, seatZ: 0.35, pose: 'pedal', drivable: true, bell: 'bell' },
  cng: { maxSpeed: 14, accel: 7, turn: 1.8, radius: 1.3, seatY: 0.25, seatZ: 0.45, pose: 'drive', drivable: true, bell: 'horn' },
  van: { maxSpeed: 13, accel: 6, turn: 1.5, radius: 1.8, seatY: 0.55, seatZ: 0.9, pose: 'drive', drivable: true, bell: 'horn' },
  bike: { maxSpeed: 16, accel: 8, turn: 2.4, radius: 0.8, seatY: 0.42, seatZ: -0.18, pose: 'ride', drivable: true, bell: 'horn' },
  nouka: { maxSpeed: 3.4, accel: 1.4, turn: 0.85, radius: 1.5, seatY: 0.25, seatZ: -1.5, pose: 'row', drivable: true, bell: 'none', water: true, reach: 7 },
  thela: { maxSpeed: 1.6, accel: 1, turn: 1.2, radius: 1.1, seatY: 0, seatZ: -1.6, pose: 'carry', drivable: false, bell: 'none' },
  gorur: { maxSpeed: 1.4, accel: 0.8, turn: 0.9, radius: 1.6, seatY: 0.9, seatZ: 0.2, pose: 'sit', drivable: false, bell: 'none' },
};

const matCache = new Map<string, THREE.MeshStandardMaterial>();
const cached = (key: string, f: () => THREE.MeshStandardMaterial) => {
  let m = matCache.get(key);
  if (!m) matCache.set(key, (m = f()));
  return m;
};
const M = {
  frame: (c: number) => cached(`f${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.6 })),
  paint: (c: number) => cached(`p${c}`, () => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.2 })),
  rubber: new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xdddddd, roughness: 0.2, metalness: 1 }),
  get wood() {
    return cached('wood', () => new THREE.MeshStandardMaterial({ map: Tex.wood(), roughness: 0.85 }));
  },
  hood: new THREE.MeshStandardMaterial({ color: 0x1d3557, roughness: 0.8, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ color: 0x223344, roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.6 }),
};

function wheel(r: number, spokes: boolean, w = 0.05): THREE.Group {
  const g = new THREE.Group();
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 18), M.rubber);
  g.add(tyre);
  if (spokes) {
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, r * 2, 3), M.chrome);
      s.rotation.z = (i / 6) * Math.PI;
      g.add(s);
    }
  } else {
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.55, r * 0.55, w * 1.6, 10), M.frame(0x888888));
    hub.rotation.x = Math.PI / 2;
    g.add(hub);
  }
  g.rotation.y = Math.PI / 2;
  return g;
}

function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export interface VehicleModel {
  root: THREE.Group;
  wheels: THREE.Object3D[];
  wheelR: number;
  extra?: THREE.Object3D[]; // animated legs (bullock) etc.
}

export function buildVehicle(type: VehicleType, color = 0x2e8b57): VehicleModel {
  const g = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const extra: THREE.Object3D[] = [];
  let wheelR = 0.35;
  if (type === 'cycle') {
    const fr = M.frame(color);
    wheelR = 0.34;
    for (const z of [0.55, -0.55]) {
      const w = wheel(wheelR, true, 0.025);
      w.position.set(0, wheelR, z);
      g.add(w);
      wheels.push(w);
    }
    g.add(tube(V(0, 0.34, -0.55), V(0, 0.75, -0.05), 0.02, fr), tube(V(0, 0.75, -0.05), V(0, 0.8, 0.45), 0.02, fr), tube(V(0, 0.34, 0.55), V(0, 0.85, 0.45), 0.02, fr));
    g.add(tube(V(0, 0.75, -0.05), V(0, 0.38, 0.05), 0.02, fr), tube(V(0, 0.38, 0.05), V(0, 0.34, -0.55), 0.018, fr));
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.25), M.rubber);
    seat.position.set(0, 0.82, -0.1);
    const bar = tube(V(-0.28, 0.95, 0.42), V(0.28, 0.95, 0.42), 0.015, M.chrome);
    const carrier = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.02, 0.35), M.chrome);
    carrier.position.set(0, 0.7, -0.5);
    g.add(seat, bar, carrier, tube(V(0, 0.85, 0.45), V(0, 0.95, 0.42), 0.02, fr));
  } else if (type === 'rickshaw') {
    wheelR = 0.36;
    const fr = M.frame(0x333333);
    const front = wheel(wheelR, true, 0.03);
    front.position.set(0, wheelR, 1.25);
    g.add(front);
    wheels.push(front);
    for (const x of [-0.6, 0.6]) {
      const w = wheel(wheelR, true, 0.03);
      w.position.set(x, wheelR, -0.4);
      g.add(w);
      wheels.push(w);
    }
    g.add(tube(V(0, 0.36, 1.25), V(0, 0.95, 1.1), 0.025, fr), tube(V(0, 0.75, 1.15), V(0, 0.65, -0.3), 0.03, fr));
    g.add(tube(V(-0.6, 0.36, -0.4), V(0.6, 0.36, -0.4), 0.025, fr));
    g.add(tube(V(-0.3, 1.0, 1.1), V(0.3, 1.0, 1.1), 0.015, M.chrome));
    const dseat = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.28), M.rubber);
    dseat.position.set(0, 0.98, 0.45);
    g.add(dseat, tube(V(0, 0.65, 0.2), V(0, 0.98, 0.45), 0.02, fr));
    // passenger box with rickshaw art
    const art = new THREE.MeshStandardMaterial({ map: Tex.rickshawArt(), roughness: 0.6 });
    const boxM = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.4, 0.7), M.paint(0x1d3557));
    boxM.position.set(0, 0.75, -0.35);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.5), art);
    back.position.set(0, 0.85, -0.71);
    back.rotation.y = Math.PI;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.12, 0.55), M.paint(0xc0392b));
    seat.position.set(0, 1.0, -0.4);
    const rest = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.45, 0.08), M.paint(0xc0392b));
    rest.position.set(0, 1.25, -0.68);
    g.add(boxM, back, seat, rest);
    // folding hood
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.15, 12, 1, true, -Math.PI / 2, Math.PI * 0.9), M.hood);
    hood.rotation.z = Math.PI / 2;
    hood.position.set(0, 1.45, -0.55);
    g.add(hood);
    for (let i = 0; i < 6; i++) {
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4), M.paint([0xe63946, 0xffd166, 0x06d6a0][i % 3]));
      tassel.position.set(-0.5 + i * 0.2, 1.4, 0.05);
      g.add(tassel);
    }
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), M.chrome);
    bell.position.set(0.25, 1.02, 1.1);
    g.add(bell);
  } else if (type === 'cng' || type === 'van') {
    const isVan = type === 'van';
    wheelR = isVan ? 0.4 : 0.3;
    const body = M.paint(isVan ? 0xf5f5f5 : 0x1e8449);
    if (isVan) {
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.4), body);
      cab.position.set(0, 1.25, 1.2);
      const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), M.glass);
      ws.position.set(0, 1.5, 1.91);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 2.6), M.paint(0x2e86c1));
      bed.position.set(0, 0.85, -0.8);
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.25, 4.2), M.paint(0x222222));
      chassis.position.set(0, 0.55, 0.2);
      g.add(cab, ws, bed, chassis);
      // loudspeaker horns + banner
      for (const x of [-0.5, 0.5]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.6, 10, 1, true), M.chrome);
        horn.rotation.x = Math.PI / 2 + (x > 0 ? 0 : Math.PI);
        horn.position.set(x, 2.2, 1.2);
        g.add(horn);
      }
      g.add(tube(V(0, 1.85, 1.2), V(0, 2.2, 1.2), 0.03, M.chrome));
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.7), new THREE.MeshStandardMaterial({ map: bannerTex(), side: THREE.DoubleSide }));
      banner.position.set(0.97, 1.25, -0.8);
      banner.rotation.y = Math.PI / 2;
      g.add(banner);
      const b2 = banner.clone();
      b2.position.x = -0.97;
      g.add(b2);
      for (const [x, z] of [[-0.9, 1.3], [0.9, 1.3], [-0.9, -1.3], [0.9, -1.3]]) {
        const w = wheel(wheelR, false, 0.12);
        w.position.set(x, wheelR, z);
        g.add(w);
        wheels.push(w);
      }
    } else {
      // CNG: three-wheeler with green body and caged cabin
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), body);
      shell.scale.set(0.75, 1.05, 1.25);
      shell.position.set(0, 0.55, 0);
      const floor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 2.4), M.paint(0x14532d));
      floor.position.set(0, 0.5, 0);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 1.9), M.paint(0x14532d));
      roof.position.set(0, 1.62, -0.15);
      const ws = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.5), M.glass);
      ws.position.set(0, 1.25, 1.0);
      ws.rotation.x = -0.3;
      g.add(shell, floor, roof, ws);
      // cage bars (the famous grille)
      for (let i = 0; i < 6; i++) for (const x of [-0.68, 0.68]) g.add(tube(V(x, 0.7, -0.9 + i * 0.3), V(x, 1.6, -0.9 + i * 0.3), 0.012, M.chrome));
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.15, 0.5), M.paint(0x111111));
      seat.position.set(0, 0.85, -0.6);
      g.add(seat);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.18), new THREE.MeshStandardMaterial({ color: 0xffffff }));
      plate.position.set(0, 0.7, -1.21);
      plate.rotation.y = Math.PI;
      g.add(plate);
      const fw = wheel(wheelR, false, 0.1);
      fw.position.set(0, wheelR, 1.05);
      g.add(fw);
      wheels.push(fw);
      for (const x of [-0.65, 0.65]) {
        const w = wheel(wheelR, false, 0.1);
        w.position.set(x, wheelR, -0.8);
        g.add(w);
        wheels.push(w);
      }
      const light = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xffffaa, emissiveIntensity: 0.6 }));
      light.position.set(0, 0.95, 1.2);
      g.add(light);
    }
  } else if (type === 'bike') {
    // 100cc commuter motorbike: red tank, black seat, chrome exhaust, round headlight
    wheelR = 0.3;
    for (const z of [0.62, -0.62]) {
      const w = wheel(wheelR, false, 0.06);
      w.position.set(0, wheelR, z);
      g.add(w);
      wheels.push(w);
    }
    const fr = M.frame(0x1a1a1a);
    const paint = M.paint(color === 0x2e8b57 ? 0xb3202a : color);
    g.add(tube(V(0, 0.3, 0.62), V(0, 0.95, 0.42), 0.025, M.chrome), tube(V(0, 0.95, 0.42), V(0, 0.62, -0.2), 0.035, fr), tube(V(0, 0.62, -0.2), V(0, 0.3, -0.62), 0.03, fr));
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.3, 4, 10), paint);
    tank.rotation.x = Math.PI / 2 - 0.15;
    tank.position.set(0, 0.8, 0.18);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.62), M.rubber);
    seat.position.set(0, 0.78, -0.3);
    const engine = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.3), M.frame(0x555555));
    engine.position.set(0, 0.42, 0.02);
    const exhaust = tube(V(0.14, 0.32, 0.05), V(0.16, 0.4, -0.7), 0.035, M.chrome);
    const bar = tube(V(-0.34, 1.02, 0.4), V(0.34, 1.02, 0.4), 0.016, M.chrome);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0xffffee, emissive: 0xffffaa, emissiveIntensity: 0.6 }));
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.92, 0.5);
    const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12, 1, true, -0.3, Math.PI * 0.9), paint);
    guard.rotation.z = Math.PI / 2;
    guard.position.set(0, 0.3, -0.62);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.11), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
    plate.position.set(0, 0.55, -0.86);
    plate.rotation.y = Math.PI;
    g.add(tank, seat, engine, exhaust, bar, lamp, guard, plate);
  } else if (type === 'nouka') {
    // country boat: tarred wooden hull, bamboo chhoi (canopy), thwarts and a steering oar (boitha)
    wheelR = 1;
    const hullMat = cached('hull', () => new THREE.MeshStandardMaterial({ map: Tex.wood(), color: 0x9a6a42, roughness: 0.7, side: THREE.DoubleSide }));
    // U-shaped hull: tapered to a point at bow and stern, rising sheer line at both ends
    const NL = 28;
    const NU = 10;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= NL; i++) {
      const t = (i / NL) * 2 - 1; // stern -1 .. bow +1
      const half = 0.7 * Math.pow(Math.max(0, 1 - t * t), 0.55);
      const keel = -0.3 + 0.55 * t * t * t * t;
      const gun = 0.42 + 0.35 * t * t;
      for (let j = 0; j <= NU; j++) {
        const u = (j / NU) * 2 - 1;
        pos.push(half * u, keel + (gun - keel) * Math.pow(Math.abs(u), 2.2), t * 2.9);
      }
    }
    for (let i = 0; i < NL; i++)
      for (let j = 0; j < NU; j++) {
        const q = i * (NU + 1) + j;
        idx.push(q, q + NU + 1, q + 1, q + 1, q + NU + 1, q + NU + 2);
      }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    hg.setIndex(idx);
    hg.computeVertexNormals();
    g.add(new THREE.Mesh(hg, hullMat));
    const rim = M.paint(0x2b1a0f);
    for (const side of [-1, 1]) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= NL; i++) {
        const t = (i / NL) * 2 - 1;
        pts.push(V(side * 0.7 * Math.pow(Math.max(0, 1 - t * t), 0.55), 0.42 + 0.35 * t * t, t * 2.9));
      }
      g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.035, 5, false), rim));
    }
    for (const z of [-1.6, 0.2, 1.7]) {
      const thwart = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.05, 0.26), M.wood);
      thwart.position.set(0, 0.3, z);
      thwart.scale.x = Math.pow(Math.max(0.05, 1 - (z / 2.9) ** 2), 0.55);
      g.add(thwart);
    }
    const chhoi = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.66, 1.6, 12, 1, true, -Math.PI / 2, Math.PI), new THREE.MeshStandardMaterial({ map: Tex.thatch(), color: 0xb89a62, side: THREE.DoubleSide, roughness: 1 }));
    chhoi.geometry.rotateX(Math.PI / 2);
    chhoi.geometry.rotateZ(Math.PI / 2);
    chhoi.position.set(0, 0.45, 0.5);
    g.add(chhoi);
    const oar = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6), M.wood);
    shaft.rotation.x = Math.PI / 2 - 0.45;
    shaft.position.z = -1.1;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.7), M.wood);
    blade.position.set(0, -0.52, -2.2);
    blade.rotation.x = -0.45;
    oar.add(shaft, blade);
    oar.position.set(0.52, 0.65, -1.7);
    g.add(oar);
    extra.push(oar);
    oar.userData.oar = true;
  } else if (type === 'thela') {
    wheelR = 0.4;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 2.0), M.wood);
    bed.position.set(0, 0.75, 0);
    g.add(bed);
    for (const x of [-0.62, 0.62]) {
      const w = wheel(wheelR, true, 0.03);
      w.position.set(x, wheelR, 0.1);
      g.add(w);
      wheels.push(w);
    }
    for (const x of [-0.4, 0.4]) g.add(tube(V(x, 0.75, -1), V(x, 0.95, -1.7), 0.025, M.wood));
    // load: sacks and vegetables
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), M.paint([0xe8dcc0, 0xd35400, 0x27ae60][i % 3]));
      s.scale.y = 0.7;
      s.position.set(-0.3 + (i % 2) * 0.6, 0.95, -0.6 + i * 0.3);
      g.add(s);
    }
  } else if (type === 'gorur') {
    wheelR = 0.7;
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 2.2), M.wood);
    bed.position.set(0, 0.9, -0.6);
    g.add(bed);
    for (const x of [-0.8, 0.8]) {
      const w = new THREE.Group();
      const rim = new THREE.Mesh(new THREE.TorusGeometry(wheelR, 0.06, 6, 16), M.wood);
      w.add(rim);
      for (let i = 0; i < 8; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, wheelR * 2, 0.05), M.wood);
        s.rotation.z = (i / 8) * Math.PI;
        w.add(s);
      }
      w.rotation.y = Math.PI / 2;
      w.position.set(x, wheelR, -0.6);
      g.add(w);
      wheels.push(w);
    }
    g.add(tube(V(0, 0.9, 0.4), V(0, 1.0, 2.0), 0.05, M.wood));
    const straw = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.6, 1.9), new THREE.MeshStandardMaterial({ map: Tex.thatch(), roughness: 1 }));
    straw.position.set(0, 1.25, -0.7);
    g.add(straw);
    // two bullocks
    const hide = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.95 });
    for (const x of [-0.5, 0.5]) {
      const ox = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 4, 10), hide);
      body.rotation.x = Math.PI / 2;
      body.position.y = 1.0;
      const hump = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), hide);
      hump.position.set(0, 1.32, 0.35);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.45), hide);
      head.position.set(0, 1.1, 0.85);
      head.rotation.x = 0.4;
      ox.add(body, hump, head);
      for (const hx of [-0.1, 0.1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 5), M.paint(0x3a2a1a));
        horn.position.set(hx, 1.33, 0.82);
        horn.rotation.z = hx * 4;
        ox.add(horn);
      }
      const legs: THREE.Object3D[] = [];
      for (const [lx, lz] of [[-0.15, 0.45], [0.15, 0.45], [-0.15, -0.45], [0.15, -0.45]]) {
        const leg = new THREE.Group();
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.75, 5), hide);
        l.position.y = -0.37;
        leg.add(l);
        leg.position.set(lx, 0.8, lz);
        ox.add(leg);
        legs.push(leg);
      }
      ox.position.set(x, 0, 2.1);
      ox.userData.legs = legs;
      g.add(ox);
      extra.push(ox);
    }
    g.add(tube(V(-0.8, 1.35, 2.5), V(0.8, 1.35, 2.5), 0.05, M.wood));
  }
  g.traverse((m) => {
    if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).castShadow = true;
  });
  // fewer draw calls: wheels and animal legs stay separate, everything else merges per material
  mergeStatic(g, [...wheels, ...extra]);
  for (const w of wheels) mergeStatic(w as THREE.Group, []);
  for (const o of extra) {
    const legs = (o.userData.legs as THREE.Object3D[] | undefined) ?? [];
    mergeStatic(o as THREE.Group, legs);
  }
  return { root: g, wheels, wheelR, extra };
}

function bannerTex(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 150;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1e6b45';
  g.fillRect(0, 0, 512, 150);
  g.fillStyle = '#ffd166';
  g.fillRect(0, 0, 512, 10);
  g.fillRect(0, 140, 512, 10);
  g.fillStyle = '#fff';
  g.font = '700 46px "Hind Siliguri", sans-serif';
  g.textAlign = 'center';
  g.fillText('রহিম ভাইকে ভোট দিন', 256, 70);
  g.font = '500 28px "Hind Siliguri", sans-serif';
  g.fillText('মার্কা: চায়ের কাপ ☕', 256, 118);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Runtime vehicle with arcade physics. */
export class Vehicle {
  model: VehicleModel;
  spec: VehicleSpec;
  x: number;
  z: number;
  y = 0;
  yaw: number;
  speed = 0;
  steer = 0;
  driver: unknown = null; // Actor
  ai: { route: [number, number][]; idx: number; dir: number } | null = null;
  stuck = 0; // seconds stuck in mud
  stuckCharge = 0;
  wobble = 0;
  wheelRot = 0;
  constructor(public type: VehicleType, x: number, z: number, yaw: number, color?: number) {
    this.model = buildVehicle(type, color);
    this.spec = VSPEC[type];
    this.x = x;
    this.z = z;
    this.yaw = yaw;
  }

  get root(): THREE.Group {
    return this.model.root;
  }

  updateVisual(dt: number, time: number, groundY: number): void {
    this.y = groundY;
    const r = this.model.root;
    r.position.set(this.x, groundY, this.z);
    r.rotation.set(0, this.yaw, 0);
    if (this.spec.water) {
      // floats: bob on the swell, pitch with each stroke, sway the oar
      r.position.y = groundY + Math.sin(time * 1.6 + this.x) * 0.04;
      r.rotation.x = Math.sin(time * 1.1 + this.z) * 0.02 + Math.sin(this.wheelRot * 2) * 0.015 * Math.min(1, Math.abs(this.speed));
      r.rotation.z = Math.sin(time * 1.3) * 0.025 - this.steer * this.speed * 0.01;
      this.wheelRot += dt * (0.6 + Math.abs(this.speed) * 0.9);
      for (const o of this.model.extra ?? []) {
        if (!o.userData.oar) continue;
        o.rotation.y = Math.sin(this.wheelRot) * 0.5 * Math.min(1, Math.abs(this.speed) + 0.15) - this.steer * 0.4;
        o.rotation.x = Math.max(0, Math.cos(this.wheelRot)) * 0.25;
      }
      return;
    }
    // stuck rocking and mud wobble
    if (this.stuck > 0) r.rotation.z = Math.sin(time * 18) * 0.05;
    else r.rotation.z = this.wobble * Math.sin(time * 7) * 0.04 - this.steer * this.speed * 0.006;
    this.wheelRot += (this.speed * dt) / this.model.wheelR;
    for (const w of this.model.wheels) w.rotation.x = this.wheelRot;
    for (const o of this.model.extra ?? []) {
      const legs = (o.userData.legs as THREE.Object3D[] | undefined) ?? [];
      legs.forEach((l, i) => (l.rotation.x = Math.sin(time * 4 + (i % 2) * Math.PI + (i > 1 ? Math.PI / 2 : 0)) * 0.4 * Math.min(1, this.speed)));
      o.position.y = Math.abs(Math.sin(time * 4)) * 0.03 * Math.min(1, this.speed);
    }
  }
}
