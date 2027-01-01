// Terrain height field shared by rendering, physics and AI.
import { BRIDGE, HAMLETS, LOC, POND, RIVER_HALF_WIDTH, WARD_HUBS, distToRoad, isPaddy, riverX, type LocId } from '../data/map';
import { fbm } from '../core/rng';

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

export const RIVER_BED = -3.2;
export const WATER_LEVEL = -0.7;

/** Raised homestead mounds (bhita) and settlement pads. */
function mound(x: number, z: number): number {
  let m = 0;
  for (const h of WARD_HUBS) {
    const d = Math.hypot(h[0] - x, h[1] - z);
    m = Math.max(m, 0.75 * (1 - smooth(22, 36, d)));
  }
  for (const h of HAMLETS) {
    const d = Math.hypot(h[0] - x, h[1] - z);
    m = Math.max(m, 0.7 * (1 - smooth(16, 26, d)));
  }
  for (const k of ['upOffice', 'school', 'mosque', 'chaDokan', 'bazar', 'thana', 'rahimHouse', 'kaluHouse', 'boroMath', 'field', 'botGach', 'rickshawStand', 'devHouse'] as LocId[]) {
    const p = LOC[k];
    const d = Math.hypot(p[0] - x, p[1] - z);
    m = Math.max(m, 0.6 * (1 - smooth(18, 30, d)));
  }
  return m;
}

export function baseHeight(x: number, z: number): number {
  let h = (fbm(x * 0.012, z * 0.012, 3) - 0.5) * 1.4;
  // gentle levee toward the river
  const dr = Math.abs(x - riverX(z));
  h += 0.5 * (1 - smooth(RIVER_HALF_WIDTH + 2, RIVER_HALF_WIDTH + 30, dr));
  h = Math.max(h, mound(x, z) + (fbm(x * 0.05, z * 0.05, 2) - 0.5) * 0.25);
  // paddy fields sit low with flat water-holding plots
  if (isPaddy(x, z)) h = Math.min(h, -0.15 + (fbm(x * 0.03, z * 0.03, 2) - 0.5) * 0.2);
  // roads are raised embankments
  const rd = distToRoad(x, z);
  h = h * smooth(2.6, 6, rd) + 0.35 * (1 - smooth(2.6, 6, rd));
  // river channel
  const ch = 1 - smooth(RIVER_HALF_WIDTH - 6, RIVER_HALF_WIDTH + 2.5, dr);
  h = h * (1 - ch) + RIVER_BED * ch;
  // pond
  const dp = Math.hypot(x - POND.x, z - POND.z);
  const pc = 1 - smooth(POND.r - 5, POND.r + 1.5, dp);
  h = h * (1 - pc) + -2.4 * pc;
  // world edge rises a bit to hide the boundary
  const edge = Math.max(Math.abs(x), Math.abs(z));
  h += smooth(230, 260, edge) * 3;
  return h;
}

// Cached grid for fast runtime lookup.
const N = 501;
const HALF = 260;
const STEP = (HALF * 2) / (N - 1);
let grid: Float32Array | null = null;

export function buildHeightCache(): void {
  grid = new Float32Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) grid[j * N + i] = baseHeight(-HALF + i * STEP, -HALF + j * STEP);
}

export function heightAt(x: number, z: number): number {
  if (!grid) return baseHeight(x, z);
  const fx = (x + HALF) / STEP;
  const fz = (z + HALF) / STEP;
  const i = Math.max(0, Math.min(N - 2, Math.floor(fx)));
  const j = Math.max(0, Math.min(N - 2, Math.floor(fz)));
  const u = Math.min(1, Math.max(0, fx - i));
  const v = Math.min(1, Math.max(0, fz - j));
  const a = grid[j * N + i];
  const b = grid[j * N + i + 1];
  const c = grid[(j + 1) * N + i];
  const d = grid[(j + 1) * N + i + 1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const BRIDGE_DECK = 1.1;

/** Ground height for walking actors, including the bridge deck. */
export function groundAt(x: number, z: number): number {
  if (Math.abs(z - BRIDGE.z) < BRIDGE.halfWidth && x > BRIDGE.x0 - 4 && x < BRIDGE.x1 + 4) {
    const t = Math.min(1, Math.min(x - (BRIDGE.x0 - 4), BRIDGE.x1 + 4 - x) / 7);
    return Math.max(heightAt(x, z), heightAt(x, z) * (1 - t) + BRIDGE_DECK * t);
  }
  return heightAt(x, z);
}

/** Height of standing water at (x,z): river, pond or flood. -99 where there is none. */
export function waterSurface(x: number, z: number, floodY = -99): number {
  let w = -99;
  if (Math.abs(x - riverX(z)) < RIVER_HALF_WIDTH + 1) w = WATER_LEVEL;
  else if (Math.hypot(x - POND.x, z - POND.z) < POND.r + 1) w = WATER_LEVEL + 0.15;
  return Math.max(w, floodY);
}

/** Depth at which a character stops wading and starts swimming (metres of water above the ground). */
export const SWIM_DEPTH = 1.15;
