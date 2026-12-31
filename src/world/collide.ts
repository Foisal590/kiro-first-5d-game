// Static collision: circles and oriented boxes in a uniform grid, plus river blocking.
import { inRiver, onBridge, WORLD_HALF } from '../data/map';

export interface Circle { kind: 'c'; x: number; z: number; r: number }
export interface Box { kind: 'b'; x: number; z: number; hw: number; hd: number; rot: number; cos: number; sin: number }
export type Collider = Circle | Box;

const CELL = 12;
const DIM = Math.ceil((WORLD_HALF * 2 + 40) / CELL);
const OFF = WORLD_HALF + 20;

export class CollisionWorld {
  private cells: Collider[][] = Array.from({ length: DIM * DIM }, () => []);
  all: Collider[] = [];
  /** River water blocks walking unless flood relief boats... we keep it simple: bridge only. */
  blockRiver = true;

  addCircle(x: number, z: number, r: number): Collider {
    const c: Circle = { kind: 'c', x, z, r };
    this.insert(c, r);
    return c;
  }

  addBox(x: number, z: number, w: number, d: number, rot = 0): Collider {
    const b: Box = { kind: 'b', x, z, hw: w / 2, hd: d / 2, rot, cos: Math.cos(rot), sin: Math.sin(rot) };
    this.insert(b, Math.hypot(w, d) / 2);
    return b;
  }

  remove(c: Collider): void {
    this.all = this.all.filter((o) => o !== c);
    for (const cell of this.cells) {
      const i = cell.indexOf(c);
      if (i >= 0) cell.splice(i, 1);
    }
  }

  private insert(c: Collider, rad: number): void {
    this.all.push(c);
    const x0 = Math.floor((c.x - rad + OFF) / CELL);
    const x1 = Math.floor((c.x + rad + OFF) / CELL);
    const z0 = Math.floor((c.z - rad + OFF) / CELL);
    const z1 = Math.floor((c.z + rad + OFF) / CELL);
    for (let i = Math.max(0, x0); i <= Math.min(DIM - 1, x1); i++)
      for (let j = Math.max(0, z0); j <= Math.min(DIM - 1, z1); j++) this.cells[j * DIM + i].push(c);
  }

  /** Push a circle of radius r at (x,z) out of all colliders. Returns corrected position. */
  resolve(x: number, z: number, r: number, out: { x: number; z: number }): { x: number; z: number } {
    const i = Math.floor((x + OFF) / CELL);
    const j = Math.floor((z + OFF) / CELL);
    let px = x;
    let pz = z;
    if (i >= 0 && j >= 0 && i < DIM && j < DIM) {
      for (const c of this.cells[j * DIM + i]) {
        if (c.kind === 'c') {
          const dx = px - c.x;
          const dz = pz - c.z;
          const d2 = dx * dx + dz * dz;
          const m = c.r + r;
          if (d2 < m * m && d2 > 1e-8) {
            const d = Math.sqrt(d2);
            px = c.x + (dx / d) * m;
            pz = c.z + (dz / d) * m;
          }
        } else {
          // to box local space
          const dx = px - c.x;
          const dz = pz - c.z;
          const lx = dx * c.cos + dz * c.sin;
          const lz = -dx * c.sin + dz * c.cos;
          const cx = Math.max(-c.hw, Math.min(c.hw, lx));
          const cz = Math.max(-c.hd, Math.min(c.hd, lz));
          let ox = lx - cx;
          let oz = lz - cz;
          const d2 = ox * ox + oz * oz;
          if (d2 < r * r) {
            let nlx: number;
            let nlz: number;
            if (d2 > 1e-8) {
              const d = Math.sqrt(d2);
              nlx = cx + (ox / d) * r;
              nlz = cz + (oz / d) * r;
            } else {
              // centre inside box: push out along the smallest axis
              const pxp = c.hw - lx;
              const pxn = lx + c.hw;
              const pzp = c.hd - lz;
              const pzn = lz + c.hd;
              const m = Math.min(pxp, pxn, pzp, pzn);
              ox = m === pxp ? 1 : m === pxn ? -1 : 0;
              oz = m === pzp ? 1 : m === pzn ? -1 : 0;
              nlx = ox ? ox * (c.hw + r) : lx;
              nlz = oz ? oz * (c.hd + r) : lz;
            }
            px = c.x + nlx * c.cos - nlz * c.sin;
            pz = c.z + nlx * c.sin + nlz * c.cos;
          }
        }
      }
    }
    // world bounds
    const lim = WORLD_HALF - 8;
    px = Math.max(-lim, Math.min(lim, px));
    pz = Math.max(-lim, Math.min(lim, pz));
    out.x = px;
    out.z = pz;
    return out;
  }

  /** True if (x,z) lies inside a box collider (used to keep the camera out of buildings). */
  insideBox(x: number, z: number, pad = 0.3): boolean {
    const i = Math.floor((x + OFF) / CELL);
    const j = Math.floor((z + OFF) / CELL);
    if (i < 0 || j < 0 || i >= DIM || j >= DIM) return false;
    for (const c of this.cells[j * DIM + i]) {
      if (c.kind !== 'b' || c.hw < 1.2 || c.hd < 1.2) continue;
      const dx = x - c.x;
      const dz = z - c.z;
      const lx = dx * c.cos + dz * c.sin;
      const lz = -dx * c.sin + dz * c.cos;
      if (Math.abs(lx) < c.hw + pad && Math.abs(lz) < c.hd + pad) return true;
    }
    return false;
  }

  /** True if this point is walkable water-wise. */
  walkable(x: number, z: number): boolean {
    if (!this.blockRiver) return true;
    return !inRiver(x, z, -1.5) || onBridge(x, z);
  }
}
