// Shared material library and a static batcher that merges world geometry per material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tex } from './textures';

export type MatKey =
  | 'tin' | 'tinPaint' | 'mud' | 'brick' | 'plaster' | 'bamboo' | 'wood' | 'thatch' | 'paint' | 'metal' | 'dark'
  | 'leaf' | 'trunk' | 'concrete' | 'glow' | 'cloth' | 'straw' | 'stone';

let mats: Record<MatKey, THREE.MeshStandardMaterial> | null = null;

export function materials(): Record<MatKey, THREE.MeshStandardMaterial> {
  if (mats) return mats;
  const M = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  mats = {
    tin: M({ map: Tex.tin(), normalMap: Tex.tinNormal(), roughnessMap: Tex.tinRough(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.9, metalness: 0.55 }),
    tinPaint: M({ map: Tex.tin(), normalMap: Tex.tinNormal(), roughnessMap: Tex.tinRough(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1, metalness: 0.25 }),
    mud: M({ map: Tex.mud(), normalMap: Tex.mudNormal(), roughnessMap: Tex.mudRough(), normalScale: new THREE.Vector2(0.8, 0.8), roughness: 1 }),
    brick: M({ map: Tex.brick(), normalMap: Tex.brickNormal(), roughnessMap: Tex.brickRough(), normalScale: new THREE.Vector2(0.9, 0.9), roughness: 1 }),
    plaster: M({ map: Tex.plaster(), roughness: 0.88 }),
    bamboo: M({ map: Tex.bamboo(), roughness: 0.85 }),
    wood: M({ map: Tex.wood(), normalMap: Tex.woodNormal(), normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.8 }),
    thatch: M({ map: Tex.thatch(), roughness: 1 }),
    straw: M({ map: Tex.thatch(), roughness: 1 }),
    paint: M({ roughness: 0.75 }),
    metal: M({ roughness: 0.35, metalness: 0.8 }),
    dark: M({ roughness: 0.9, color: 0x222222 }),
    leaf: M({ roughness: 0.7, side: THREE.DoubleSide }),
    trunk: M({ map: Tex.wood(), roughness: 0.95 }),
    concrete: M({ map: Tex.plaster(), roughness: 0.92 }),
    glow: M({ emissive: 0xffc46b, emissiveIntensity: 0, roughness: 0.6 }),
    cloth: M({ roughness: 0.9, side: THREE.DoubleSide }),
    stone: M({ roughness: 0.95 }),
  };
  // the glow material uses vertex colour as its emissive tint
  mats.glow.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor;');
  };
  return mats;
}

/** Scale box UVs so textures tile at `tile` metres. */
export function box(w: number, h: number, d: number, tile = 2): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  const dims: [number, number][] = [
    [d, h], [d, h], [w, d], [w, d], [w, h], [w, h],
  ];
  for (let f = 0; f < 6; f++)
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
    }
  return g;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export class Batch {
  /** geometry per material and map cell, so distant or off-screen parts of the village can be culled */
  private buckets = new Map<string, { key: MatKey; list: THREE.BufferGeometry[] }>();
  tris = 0;

  /** @param cell edge of a culling cell in metres; one merged mesh per material per cell */
  constructor(private cell = 200) {}

  add(
    geo: THREE.BufferGeometry, key: MatKey, x: number, y: number, z: number,
    rotY = 0, color: number | THREE.Color = 0xffffff, rotX = 0, rotZ = 0, sx = 1, sy = 1, sz = 1,
  ): void {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    _e.set(rotX, rotY, rotZ, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
    g.applyMatrix4(_m);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    if (typeof color === 'number') _c.setHex(color);
    else _c.copy(color);
    for (let i = 0; i < n; i++) {
      col[i * 3] = _c.r;
      col[i * 3 + 1] = _c.g;
      col[i * 3 + 2] = _c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // keep only the attributes all buckets share
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    const c = this.cell;
    const bk = `${key}|${Math.floor((x + c / 2) / c)},${Math.floor((z + c / 2) / c)}`;
    let b = this.buckets.get(bk);
    if (!b) this.buckets.set(bk, (b = { key, list: [] }));
    b.list.push(g);
    this.tris += n / 3;
    if (g !== geo && geo.index === null) {
      /* cloned non-indexed */
    }
  }

  build(parent: THREE.Object3D, shadows = true): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    const M = materials();
    for (const { key, list } of this.buckets.values()) {
      // merge in chunks to keep individual buffers reasonable
      for (let i = 0; i < list.length; i += 1500) {
        const merged = mergeGeometries(list.slice(i, i + 1500), false);
        if (!merged) continue;
        merged.computeBoundingSphere();
        const mesh = new THREE.Mesh(merged, M[key]);
        mesh.castShadow = shadows && key !== 'glow';
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        mesh.name = `batch_${key}`;
        parent.add(mesh);
        out.push(mesh);
      }
      list.forEach((g) => g.dispose());
    }
    this.buckets.clear();
    return out;
  }
}
