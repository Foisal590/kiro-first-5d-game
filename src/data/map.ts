// Village layout in metres. +x east, +z south (north is -z).

export type V2 = [number, number];

export const WORLD_HALF = 250;

export const LOC = {
  ghat: [44, 14] as V2,
  bridge: [62, 0] as V2,
  chaDokan: [4, 6] as V2,
  upOffice: [-42, -24] as V2,
  bazar: [26, 34] as V2,
  school: [-78, -96] as V2,
  field: [-78, -62] as V2,
  mosque: [-52, 74] as V2,
  pond: [-104, 12] as V2,
  rickshawStand: [16, -16] as V2,
  thana: [26, 104] as V2,
  boroMath: [124, 40] as V2,
  stage: [124, 22] as V2,
  kaluHouse: [152, -62] as V2,
  rahimHouse: [-128, 128] as V2,
  botGach: [-22, 40] as V2,
  kendroLine: [-78, -80] as V2,
  ballotRoom: [-70, -86] as V2,
  constructionRoad: [-120, -14] as V2,
  constructionBridge: [40, -6] as V2,
  devHouse: [-74, 128] as V2,
} as const;

export type LocId = keyof typeof LOC;

/** Ward centres, index = ward number - 1. Ward 9 (south-west) is Rahim's home ward. */
export const WARD_HUBS: V2[] = [
  [-150, -150],
  [0, -150],
  [150, -150],
  [-165, -24],
  [-8, -72],
  [168, 8],
  [150, 150],
  [4, 160],
  [-150, 150],
];

export interface Village {
  id: string;
  bn: string;
  en: string;
  at: V2;
  ward: number;
}

/** The 11 villages (mouza) of Nijampur Union. Nine sit on the ward centres; Laksmipur and Kendua are outlying hamlets. */
export const VILLAGES: Village[] = [
  { id: 'islampur', bn: 'ইসলামপুর', en: 'Islampur', at: [-150, -150], ward: 1 },
  { id: 'dogachi', bn: 'দোগাছী', en: 'Dogachi', at: [0, -150], ward: 2 },
  { id: 'hatbakoil', bn: 'হাটবাকৈল', en: 'Hatbakoil', at: [150, -150], ward: 3 },
  { id: 'amritapur', bn: 'অমৃতপুর', en: 'Amritapur', at: [-165, -24], ward: 4 },
  { id: 'durgapur', bn: 'দুর্গাপুর', en: 'Durgapur', at: [-8, -72], ward: 5 },
  { id: 'borobakoil', bn: 'বড় বাকৈল', en: 'Boro Bakoil', at: [168, 8], ward: 6 },
  { id: 'gosaipur', bn: 'গোসাইপুর', en: 'Gosaipur', at: [150, 150], ward: 7 },
  { id: 'jagdoil', bn: 'জগদইল', en: 'Jagdoil', at: [4, 160], ward: 8 },
  { id: 'nijampur', bn: 'নিজামপুর', en: 'Nijampur', at: [-150, 150], ward: 9 },
  { id: 'laksmipur', bn: 'লক্ষ্মীপুর', en: 'Laksmipur', at: [-205, 95], ward: 9 },
  { id: 'kendua', bn: 'কেন্দুয়া', en: 'Kendua', at: [98, -98], ward: 3 },
];

/** Outlying hamlets that need their own houses, mound and sign (the rest share the ward centres). */
export const HAMLETS: V2[] = [VILLAGES[9].at, VILLAGES[10].at];

/** Village whose centre is nearest to (x,z). */
export function villageAt(x: number, z: number): Village {
  let best = VILLAGES[0];
  let bd = Infinity;
  for (const v of VILLAGES) {
    const d = (v.at[0] - x) ** 2 + (v.at[1] - z) ** 2;
    if (d < bd) {
      bd = d;
      best = v;
    }
  }
  return best;
}

export const ROADS: V2[][] = [
  [[-240, -18], [-160, -20], [-42, -14], [4, 0], [48, 0], [76, 0], [120, 10], [168, 8], [240, 10]],
  [[0, -240], [0, -150], [-6, -72], [4, 0], [2, 60], [4, 160], [6, 240]],
  [[-42, -14], [-62, -50], [-78, -78]],
  [[2, 52], [-22, 40], [-52, 70]],
  [[-150, -150], [-104, -96], [-62, -50]],
  [[150, -150], [136, -70], [120, 10]],
  [[-150, 150], [-100, 110], [-52, 70]],
  [[150, 150], [134, 80], [120, 10]],
  [[3, 104], [26, 104]],
  [[4, 0], [18, 28], [40, 32]],
  [[136, -70], [152, -62]],
  [[-100, 110], [-128, 128]],
  [[-160, -20], [-120, 10], [-104, 12]],
  [[-150, 150], [-180, 122], [-205, 95]],
  [[136, -70], [98, -98]],
];

/** River centre line x as a function of z. */
export function riverX(z: number): number {
  return 62 + 14 * Math.sin(z / 55) + 4 * Math.sin(z / 17);
}
export const RIVER_HALF_WIDTH = 13;
export const BRIDGE = { z: 0, halfWidth: 3.2, x0: 44, x1: 80 };

export function inRiver(x: number, z: number, margin = 0): boolean {
  return Math.abs(x - riverX(z)) < RIVER_HALF_WIDTH + margin;
}
export function onBridge(x: number, z: number): boolean {
  return Math.abs(z - BRIDGE.z) < BRIDGE.halfWidth && x > BRIDGE.x0 - 2 && x < BRIDGE.x1 + 2;
}

export const POND = { x: -104, z: 12, r: 17 };

export function wardOf(x: number, z: number): number {
  let best = 0;
  let bd = Infinity;
  for (let i = 0; i < WARD_HUBS.length; i++) {
    const d = (WARD_HUBS[i][0] - x) ** 2 + (WARD_HUBS[i][1] - z) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  return best + 1;
}

export function distToSegment(px: number, pz: number, a: V2, b: V2): number {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const l2 = dx * dx + dz * dz || 1;
  let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / l2;
  t = Math.max(0, Math.min(1, t));
  const x = a[0] + t * dx - px;
  const z = a[1] + t * dz - pz;
  return Math.sqrt(x * x + z * z);
}

export function distToRoad(x: number, z: number): number {
  let d = Infinity;
  for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) d = Math.min(d, distToSegment(x, z, r[i], r[i + 1]));
  return d;
}

/** Areas reserved for buildings so paddy and trees stay out. */
export function nearSettlement(x: number, z: number, pad = 0): boolean {
  for (const k in LOC) {
    const p = LOC[k as LocId];
    if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < (26 + pad) ** 2) return true;
  }
  for (const h of WARD_HUBS) if ((h[0] - x) ** 2 + (h[1] - z) ** 2 < (34 + pad) ** 2) return true;
  for (const h of HAMLETS) if ((h[0] - x) ** 2 + (h[1] - z) ** 2 < (24 + pad) ** 2) return true;
  if ((x - POND.x) ** 2 + (z - POND.z) ** 2 < (POND.r + 8) ** 2) return true;
  if (Math.abs(x - LOC.field[0]) < 40 && Math.abs(z - LOC.field[1]) < 50) return true;
  return false;
}

export function isPaddy(x: number, z: number): boolean {
  if (Math.abs(x) > WORLD_HALF - 6 || Math.abs(z) > WORLD_HALF - 6) return false;
  if (inRiver(x, z, 8)) return false;
  if (distToRoad(x, z) < 6) return false;
  return !nearSettlement(x, z, 4);
}

/** Collectible kissa lantern spots (3 per ward). */
export function kissaSpots(): V2[] {
  const out: V2[] = [];
  const offs: V2[] = [
    [18, 14],
    [-20, 10],
    [6, -22],
  ];
  WARD_HUBS.forEach((h) => offs.forEach((o) => out.push([h[0] + o[0], h[1] + o[1]])));
  return out;
}

/** Wall spots for ward posters (one per ward). */
export function posterSpot(ward: number): V2 {
  const h = WARD_HUBS[ward - 1];
  return [h[0] + 9, h[1] - 3];
}

export type GreetKind = 'hug' | 'handshake' | 'chocolate';

/** Chairman's visit to his home village, Nijampur (Ward 9): who waits where. */
export const VISIT_SPOTS: { at: V2; kind: GreetKind }[] = [
  { at: [-146, 150], kind: 'hug' },
  { at: [-153, 152.5], kind: 'handshake' },
  { at: [-148.5, 156], kind: 'chocolate' },
];
