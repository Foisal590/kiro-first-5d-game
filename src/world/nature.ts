// Terrain, water, paddy and trees.
import * as THREE from 'three';
import { POND, RIVER_HALF_WIDTH, WORLD_HALF, distToRoad, inRiver, isPaddy, nearSettlement, riverX } from '../data/map';
import type { Season } from '../game/state';
import { RNG, fbm, hash2 } from '../core/rng';
import { Tex } from './textures';
import { WATER_LEVEL, heightAt } from './height';
import type { CollisionWorld } from './collide';

export const SEASON_PADDY: Record<Season, [number, number]> = {
  hemonto: [0xc9a43a, 0xe0bf55], // ripe golden paddy
  sheet: [0xd9c63a, 0x8aa83a], // mustard flowers / young winter crops
  boshonto: [0x7fb348, 0x9ccc5a],
  grishmo: [0x9fa85a, 0xb3a55a],
  borsha: [0x4f9a3a, 0x67b246], // lush aman paddy
  shorat: [0x5aa53e, 0x7cbf4c],
};

const GRASS: Record<Season, number> = {
  hemonto: 0x7a8f3e, sheet: 0x7f8a4a, boshonto: 0x6a9a3a, grishmo: 0x8a8a48, borsha: 0x4f8a32, shorat: 0x5e9638,
};

export class Terrain {
  mesh: THREE.Mesh;
  wetU = { value: 0 };
  private geo: THREE.PlaneGeometry;
  constructor(parent: THREE.Object3D, segs: number) {
    const size = WORLD_HALF * 2 + 40;
    this.geo = new THREE.PlaneGeometry(size, size, segs, segs);
    this.geo.rotateX(-Math.PI / 2);
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
    this.geo.computeVertexNormals();
    const uv = this.geo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 90, uv.getY(i) * 90);
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, map: Tex.ground(), normalMap: Tex.groundNormal(), normalScale: new THREE.Vector2(0.65, 0.65), roughness: 0.95, metalness: 0,
    });
    const wet = this.wetU;
    mat.onBeforeCompile = (s) => {
      s.uniforms.uWet = wet;
      s.fragmentShader = 'uniform float uWet;\n' + s.fragmentShader;
      // ground texture is a grayscale detail map, so remap it around 1.0 instead of darkening;
      // two more reads at lower frequency break up the tiling, and wet ground gets darker and glossier
      s.fragmentShader = s.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          float gDetail = texture2D( map, vMapUv ).r;
          float gMacro = texture2D( map, vMapUv * 0.0917 + vec2(0.37, 0.11) ).r;
          float gMid = texture2D( map, vMapUv * 0.31 + vec2(0.71, 0.53) ).r;
          diffuseColor.rgb *= (0.55 + gDetail * 0.9) * (0.7 + gMacro * 0.6) * (0.88 + gMid * 0.24);
          diffuseColor.rgb *= 1.0 - uWet * 0.3;
        #endif`,
      );
      s.fragmentShader = s.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         roughnessFactor = mix(roughnessFactor, 0.38, uWet * 0.85);`,
      );
    };
    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.receiveShadow = true;
    this.mesh.name = 'terrain';
    parent.add(this.mesh);
  }

  setSeason(season: Season, wet: number): void {
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const col = this.geo.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color();
    const pa = new THREE.Color(SEASON_PADDY[season][0]);
    const pb = new THREE.Color(SEASON_PADDY[season][1]);
    const grass = new THREE.Color(GRASS[season]);
    const earth = new THREE.Color(0x9a7b55);
    const mud = new THREE.Color(0x6a5a42);
    const sand = new THREE.Color(0xb8a27a);
    const ail = new THREE.Color(0x6f7a3a);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = pos.getY(i);
      const n = fbm(x * 0.08, z * 0.08, 2);
      if (y < -1.2) c.copy(mud).multiplyScalar(0.8);
      else if (inRiver(x, z, 3)) c.copy(sand).lerp(mud, n);
      else if (isPaddy(x, z)) {
        // plot grid with raised ail (bunds)
        const gx = Math.abs(((x + 1000) % 18) - 9);
        const gz = Math.abs(((z + 1000) % 13) - 6.5);
        const plot = hash2(Math.floor((x + 1000) / 18), Math.floor((z + 1000) / 13));
        c.copy(pa).lerp(pb, plot);
        if (season === 'sheet' && plot < 0.45) c.setHex(0xe6cf2a); // mustard
        if (season === 'hemonto' && plot < 0.2) c.setHex(0xb8a070); // harvested stubble
        if (gx > 8.4 || gz > 5.9) c.copy(ail);
        c.multiplyScalar(0.85 + n * 0.3);
      } else if (distToRoad(x, z) < 3.2) c.copy(earth).multiplyScalar(0.9 + n * 0.2);
      else if (nearSettlement(x, z, -14)) c.copy(earth).lerp(grass, 0.35 + n * 0.3);
      else c.copy(grass).multiplyScalar(0.8 + n * 0.4);
      if (wet > 0) c.multiplyScalar(1 - wet * 0.25);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }
}

/** River ribbon + pond + flood sheet sharing one animated water material. */
export class Water {
  material: THREE.MeshStandardMaterial;
  flood: THREE.Mesh;
  private normal: THREE.Texture;
  uniforms = { uTime: { value: 0 }, uRain: { value: 0 } };
  constructor(parent: THREE.Object3D) {
    this.normal = Tex.waterNormal();
    this.normal.repeat.set(10, 10);
    this.material = new THREE.MeshStandardMaterial({
      color: 0x3f6f6a, roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.9,
      normalMap: this.normal, normalScale: new THREE.Vector2(0.45, 0.45),
    });
    const u = this.uniforms;
    this.material.onBeforeCompile = (s) => {
      s.uniforms.uTime = u.uTime;
      s.uniforms.uRain = u.uRain;
      s.fragmentShader = 'uniform float uTime;\nuniform float uRain;\n' + s.fragmentShader;
      s.fragmentShader = s.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
         float fres = pow(1.0 - clamp(dot(normalize(vViewPosition), vec3(0.0,0.0,1.0)), 0.0, 1.0), 3.0);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 1.25 + vec3(0.06,0.08,0.09), fres * 0.6);
         gl_FragColor.a = mix(0.82, 0.97, fres);`,
      );
    };
    // river ribbon along the centre line
    const segs = 220;
    const pts: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    const hw = RIVER_HALF_WIDTH + 4;
    for (let i = 0; i <= segs; i++) {
      const z = -WORLD_HALF - 20 + (i / segs) * (WORLD_HALF * 2 + 40);
      const x = riverX(z);
      pts.push(x - hw, WATER_LEVEL, z, x + hw, WATER_LEVEL, z);
      uvs.push(0, z / 30, hw / 15, z / 30);
      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const river = new THREE.Mesh(g, this.material);
    river.receiveShadow = true;
    river.name = 'river';
    parent.add(river);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 1, 40), this.material);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(POND.x, WATER_LEVEL + 0.15, POND.z);
    pond.receiveShadow = true;
    parent.add(pond);
    const fg = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 1, 1);
    fg.rotateX(-Math.PI / 2);
    const fuv = fg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 16, fuv.getY(i) * 16);
    this.flood = new THREE.Mesh(fg, this.material);
    this.flood.position.y = -0.6;
    this.flood.visible = false;
    this.flood.receiveShadow = true;
    parent.add(this.flood);
  }

  update(dt: number, floodLevel: number, rain: number): void {
    this.uniforms.uTime.value += dt;
    this.uniforms.uRain.value = rain;
    this.normal.offset.x += dt * 0.012;
    this.normal.offset.y += dt * (0.03 + rain * 0.03);
    this.material.normalScale.setScalar(0.35 + rain * 0.5);
    // flood rises over the low paddy plots but stays below the raised homesteads and roads
    const target = -0.6 + floodLevel * 0.95;
    this.flood.position.y += (target - this.flood.position.y) * Math.min(1, dt * 0.6);
    this.flood.visible = this.flood.position.y > -0.5;
  }

  floodY(): number {
    return this.flood.visible ? this.flood.position.y : -99;
  }
}

/** Paddy tufts instanced in a ring around the player and re-laid when the player moves. */
export class Paddy {
  mesh: THREE.InstancedMesh;
  private center = new THREE.Vector2(1e9, 1e9);
  private radius: number;
  material: THREE.MeshStandardMaterial;
  windU = { value: 0 };
  constructor(parent: THREE.Object3D, private count: number) {
    this.radius = Math.sqrt(count) * 0.62;
    // tapered, slightly arched blades with a dark base and bright tip; 2 segments keeps the triangle count flat
    const blade = new THREE.PlaneGeometry(0.085, 0.75, 1, 2);
    blade.translate(0, 0.37, 0);
    const bp = blade.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const t = bp.getY(i) / 0.75;
      bp.setX(i, bp.getX(i) * (1 - t * 0.9));
      bp.setZ(i, t * t * 0.12);
    }
    colorize(blade, (_x, y) => {
      const k = 0.5 + 0.65 * (y / 0.75);
      return [k, k, k * 0.9];
    });
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const b = blade.clone();
      b.rotateZ((i - 3) * 0.14);
      b.rotateY((i / 7) * Math.PI * 1.9 + i * 0.4);
      b.translate((i - 3) * 0.025, 0, ((i * 7) % 3) * 0.025 - 0.025);
      parts.push(b);
    }
    // grain head drooping
    const head = new THREE.PlaneGeometry(0.06, 0.2);
    head.rotateZ(0.9);
    head.translate(0.1, 0.72, 0);
    colorize(head, flat(0xffffff));
    parts.push(head);
    const g = mergeSimple(parts);
    this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    const wind = this.windU;
    this.material.onBeforeCompile = (s) => {
      s.uniforms.uWind = wind;
      s.vertexShader = 'uniform float uWind;\n' + s.vertexShader;
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
         float gust = sin(uWind * 0.55 - wp.x * 0.045 - wp.z * 0.03) * 0.5 + 0.5;
         float sway = sin(uWind * 1.7 + wp.x * 0.35 + wp.z * 0.21) * (0.08 + gust * 0.1) + sin(uWind * 3.1 + wp.x * 1.3) * 0.035 + gust * 0.06;
         transformed.x += sway * position.y * position.y;
         transformed.z += sway * 0.6 * position.y * position.y;`,
      );
    };
    this.mesh = new THREE.InstancedMesh(g, this.material, count);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'paddy';
    parent.add(this.mesh);
  }

  private season: Season = 'hemonto';
  setSeason(s: Season): void {
    this.season = s;
    this.center.set(1e9, 1e9);
  }

  update(px: number, pz: number, time: number, floodY: number): void {
    this.windU.value = time;
    if (this.center.distanceTo(new THREE.Vector2(px, pz)) < 12) return;
    this.center.set(px, pz);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    const [ca, cb] = SEASON_PADDY[this.season];
    const A = new THREE.Color(ca);
    const Bc = new THREE.Color(cb);
    const step = 0.62 * 1.4;
    let n = 0;
    const r = this.radius;
    const x0 = Math.floor((px - r) / step);
    const z0 = Math.floor((pz - r) / step);
    const cells = Math.ceil((r * 2) / step);
    const tall = this.season === 'hemonto' || this.season === 'borsha' || this.season === 'shorat' ? 1.15 : this.season === 'sheet' ? 0.6 : 0.85;
    for (let j = 0; j < cells && n < this.count; j++)
      for (let i = 0; i < cells && n < this.count; i++) {
        const gx = x0 + i;
        const gz = z0 + j;
        const h1 = hash2(gx, gz);
        const h2 = hash2(gz + 99, gx - 7);
        const x = gx * step + (h1 - 0.5) * step * 0.6;
        const z = gz * step + (h2 - 0.5) * step * 0.6;
        if ((x - px) ** 2 + (z - pz) ** 2 > r * r) continue;
        if (!isPaddy(x, z)) continue;
        // skip bunds
        const bx = Math.abs(((x + 1000) % 18) - 9);
        const bz = Math.abs(((z + 1000) % 13) - 6.5);
        if (bx > 8.2 || bz > 5.7) continue;
        const plot = hash2(Math.floor((x + 1000) / 18), Math.floor((z + 1000) / 13));
        if (this.season === 'hemonto' && plot < 0.2) continue; // harvested
        const y = Math.max(heightAt(x, z), floodY - 0.5);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h1 * 6.28);
        const sc = (0.8 + h2 * 0.45) * tall;
        m.compose(p.set(x, y, z), q, s.set(sc, sc, sc));
        this.mesh.setMatrixAt(n, m);
        c.copy(A).lerp(Bc, plot);
        if (this.season === 'sheet' && plot < 0.45) c.setHex(0xf0d820);
        c.multiplyScalar(0.8 + h1 * 0.35);
        this.mesh.setColorAt(n, c);
        n++;
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

/** Short grass tufts instanced around the player on non-paddy ground (density from the quality profile). */
export class Grass {
  mesh: THREE.InstancedMesh;
  private center = new THREE.Vector2(1e9, 1e9);
  private radius = 20;
  private wind = { value: 0 };
  private season: Season = 'hemonto';
  constructor(parent: THREE.Object3D, private count: number) {
    const blade = new THREE.PlaneGeometry(0.06, 0.3, 1, 1);
    blade.translate(0, 0.15, 0);
    const bp = blade.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const t = bp.getY(i) / 0.3;
      bp.setX(i, bp.getX(i) * (1 - t * 0.95));
      bp.setZ(i, t * 0.07);
    }
    colorize(blade, (_x, y) => {
      const k = 0.45 + 0.75 * (y / 0.3);
      return [k, k, k * 0.85];
    });
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const b = blade.clone();
      b.rotateZ((i % 3 - 1) * 0.3);
      b.rotateY((i / 5) * Math.PI * 2 + 0.3);
      b.translate(Math.cos(i * 1.7) * 0.06, 0, Math.sin(i * 1.7) * 0.06);
      parts.push(b);
    }
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    const wind = this.wind;
    mat.onBeforeCompile = (s) => {
      s.uniforms.uWind = wind;
      s.vertexShader = 'uniform float uWind;\n' + s.vertexShader;
      s.vertexShader = s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
         float sw = sin(uWind * 1.9 + wp.x * 0.5 + wp.z * 0.37) * 0.09 + sin(uWind * 0.6 - wp.x * 0.05) * 0.06;
         transformed.x += sw * position.y * position.y * 3.0;
         transformed.z += sw * 0.5 * position.y * position.y * 3.0;`,
      );
    };
    this.mesh = new THREE.InstancedMesh(mergeSimple(parts), mat, count);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'grass';
    this.mesh.count = 0;
    parent.add(this.mesh);
  }

  setSeason(s: Season): void {
    this.season = s;
    this.center.set(1e9, 1e9);
  }

  update(px: number, pz: number, time: number, floodY: number): void {
    this.wind.value = time;
    if (this.center.distanceTo(new THREE.Vector2(px, pz)) < 5) return;
    this.center.set(px, pz);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const c = new THREE.Color();
    const base = new THREE.Color(GRASS[this.season]).multiplyScalar(1.15);
    const up = new THREE.Vector3(0, 1, 0);
    const step = Math.sqrt((Math.PI * this.radius * this.radius) / this.count) * 0.9;
    const cells = Math.ceil((this.radius * 2) / step);
    const x0 = Math.floor((px - this.radius) / step);
    const z0 = Math.floor((pz - this.radius) / step);
    let n = 0;
    for (let j = 0; j < cells && n < this.count; j++)
      for (let i = 0; i < cells && n < this.count; i++) {
        const gx = x0 + i;
        const gz = z0 + j;
        const h1 = hash2(gx + 31, gz);
        const h2 = hash2(gz + 7, gx - 91);
        const x = gx * step + (h1 - 0.5) * step;
        const z = gz * step + (h2 - 0.5) * step;
        const d2 = (x - px) ** 2 + (z - pz) ** 2;
        if (d2 > this.radius * this.radius) continue;
        if (isPaddy(x, z) || inRiver(x, z, 2) || distToRoad(x, z) < 2.6 || nearSettlement(x, z, -14)) continue;
        if ((x - POND.x) ** 2 + (z - POND.z) ** 2 < (POND.r + 0.5) ** 2) continue;
        // thin out with distance so the ring fades instead of ending in a hard edge
        if (h1 > 1 - (d2 / (this.radius * this.radius)) * 0.9) continue;
        const y = heightAt(x, z);
        if (y < floodY) continue;
        q.setFromAxisAngle(up, h2 * 6.28);
        const sc = 0.6 + h1 * 0.6;
        m.compose(p.set(x, y - 0.02, z), q, s.set(sc, sc * (0.7 + h2 * 0.5), sc));
        this.mesh.setMatrixAt(n, m);
        c.copy(base).multiplyScalar(0.7 + h2 * 0.5).offsetHSL((h1 - 0.5) * 0.04, 0, 0);
        this.mesh.setColorAt(n, c);
        n++;
      }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

function mergeSimple(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const anyColor = list.some((g) => g.attributes.color);
  for (const g0 of list) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    pos.push(...(g.attributes.position.array as Float32Array));
    nor.push(...(g.attributes.normal.array as Float32Array));
    uv.push(...(g.attributes.uv.array as Float32Array));
    if (anyColor) {
      if (g.attributes.color) col.push(...(g.attributes.color.array as Float32Array));
      else for (let i = 0; i < g.attributes.position.count; i++) col.push(1, 1, 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (anyColor) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** Per-vertex colour from a function of the vertex position. */
function colorize(g: THREE.BufferGeometry, f: (x: number, y: number, z: number) => [number, number, number]): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute;
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [r, gg, b] = f(p.getX(i), p.getY(i), p.getZ(i));
    c[i * 3] = r;
    c[i * 3 + 1] = gg;
    c[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const flat = (hex: number) => {
  const c = new THREE.Color(hex);
  return (): [number, number, number] => [c.r, c.g, c.b];
};

// ───────────────────────── trees (instanced) ─────────────────────────

function leafTexture(kind: 'palm' | 'banana'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 128, 256);
  if (kind === 'palm') {
    g.strokeStyle = '#3c5a1e';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(64, 256);
    g.lineTo(64, 0);
    g.stroke();
    for (let y = 8; y < 250; y += 7) {
      const len = 58 * Math.sin((y / 256) * Math.PI) + 6;
      g.strokeStyle = `rgb(${50 + (y % 20)},${100 + (y % 30)},${30})`;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(64, y);
      g.lineTo(64 - len, y - 12);
      g.moveTo(64, y);
      g.lineTo(64 + len, y - 12);
      g.stroke();
    }
  } else {
    g.fillStyle = '#4f8f2e';
    g.beginPath();
    g.ellipse(64, 128, 54, 124, 0, 0, 7);
    g.fill();
    g.strokeStyle = '#a9c46a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(64, 4);
    g.lineTo(64, 252);
    g.stroke();
    g.strokeStyle = 'rgba(40,70,20,0.6)';
    g.lineWidth = 1;
    for (let y = 10; y < 250; y += 8) {
      g.beginPath();
      g.moveTo(64, y);
      g.lineTo(14, y + 14);
      g.moveTo(64, y);
      g.lineTo(114, y + 14);
      g.stroke();
    }
    // torn edges
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) g.fillRect(i % 2 ? 0 : 100, 30 + i * 24, 28, 3);
    g.globalCompositeOperation = 'source-over';
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function leafCluster(kind: 'broad' | 'bamboo'): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const rng = new RNG(kind === 'broad' ? 301 : 302);
  if (kind === 'broad') {
    for (let i = 0; i < 46; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = rng.range(0, 44);
      const x = 64 + Math.cos(a) * r;
      const y = 64 + Math.sin(a) * r;
      const l = rng.range(0.7, 1.15);
      g.save();
      g.translate(x, y);
      g.rotate(rng.range(0, 6.28));
      g.fillStyle = `rgb(${Math.round(60 * l)},${Math.round(125 * l)},${Math.round(45 * l)})`;
      g.beginPath();
      g.ellipse(0, 0, rng.range(11, 17), rng.range(5, 8), 0, 0, 7);
      g.fill();
      g.strokeStyle = `rgba(190,220,120,0.5)`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(-10, 0);
      g.lineTo(12, 0);
      g.stroke();
      g.restore();
    }
  } else {
    for (let i = 0; i < 34; i++) {
      const a = -Math.PI / 2 + rng.range(-1.3, 1.3);
      const len = rng.range(40, 62);
      g.save();
      g.translate(64, 118);
      g.rotate(a + Math.PI / 2);
      const l = rng.range(0.75, 1.15);
      g.fillStyle = `rgb(${Math.round(110 * l)},${Math.round(150 * l)},${Math.round(50 * l)})`;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(5, -len * 0.5, 0, -len);
      g.quadraticCurveTo(-5, -len * 0.5, 0, 0);
      g.fill();
      g.restore();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Crossed alpha-tested cards scattered on an ellipsoid shell; each faces outward and tilts for a ragged silhouette. */
function leafCards(n: number, rx: number, ry: number, cy: number, size: number, seed: number, tint = 1): THREE.BufferGeometry {
  const rng = new RNG(seed);
  const list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const u = rng.next() * Math.PI * 2;
    const v = Math.acos(rng.range(-0.25, 1));
    const px = Math.sin(v) * Math.cos(u) * rx;
    const py = Math.cos(v) * ry;
    const pz = Math.sin(v) * Math.sin(u) * rx;
    const card = new THREE.PlaneGeometry(size * rng.range(0.8, 1.25), size * rng.range(0.8, 1.25));
    card.rotateX(rng.range(-0.9, 0.2) - 0.4);
    card.rotateY(-u + Math.PI / 2 + rng.range(-0.5, 0.5));
    card.translate(px, cy + py, pz);
    const k = tint * (0.78 + 0.3 * (py / ry + 1) * 0.5);
    colorize(card, () => [k, k, k]);
    list.push(card);
  }
  return mergeSimple(list);
}

interface TreeType {
  trunk: THREE.InstancedMesh;
  crown: THREE.InstancedMesh;
  n: number;
}

export class Trees {
  types: Record<'palm' | 'betel' | 'banana' | 'mango' | 'bamboo', TreeType>;
  windU = { value: 0 };
  constructor(parent: THREE.Object3D, col: CollisionWorld, density: number) {
    const rng = new RNG(77);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, map: Tex.wood(), normalMap: Tex.woodNormal(), normalScale: new THREE.Vector2(0.8, 0.8) });
    const bambooMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.6 });
    const wind = this.windU;
    const windify = (m: THREE.Material, amp: number) => {
      m.onBeforeCompile = (s) => {
        s.uniforms.uWind = wind;
        s.vertexShader = 'uniform float uWind;\n' + s.vertexShader;
        s.vertexShader = s.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 wpos = instanceMatrix * vec4(0.0,0.0,0.0,1.0);
           float sw = sin(uWind * 1.3 + wpos.x * 0.2 + wpos.z * 0.13);
           transformed.x += sw * ${amp.toFixed(3)} * max(0.0, position.y);
           transformed.z += cos(uWind * 1.1 + wpos.z * 0.2) * ${(amp * 0.6).toFixed(3)} * max(0.0, position.y);`,
        );
      };
      return m;
    };
    const palmLeaf = windify(new THREE.MeshStandardMaterial({ map: leafTexture('palm'), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.75 }), 0.05);
    const bananaLeaf = windify(new THREE.MeshStandardMaterial({ map: leafTexture('banana'), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.7 }), 0.08);
    const canopyMat = windify(new THREE.MeshStandardMaterial({ color: 0x3f7a2e, vertexColors: true, roughness: 0.85, flatShading: true }), 0.03);
    const broadCards = windify(new THREE.MeshStandardMaterial({ map: leafCluster('broad'), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), 0.035);
    const bambooCards = windify(new THREE.MeshStandardMaterial({ map: leafCluster('bamboo'), vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8 }), 0.05);

    // geometries
    const BARK = (y: number, ring: number): [number, number, number] => {
      const band = Math.sin(y * ring) > 0.55 ? 0.62 : 1;
      const v = (0.82 + 0.18 * Math.sin(y * 3.1)) * band;
      return [0.55 * v, 0.46 * v, 0.36 * v];
    };
    const nuts = (cx: number, cy: number, cz: number, n: number, r: number, hex: number): THREE.BufferGeometry[] =>
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        const g = new THREE.SphereGeometry(r, 5, 3);
        g.translate(cx + Math.cos(a) * r * 1.5, cy - 0.15 + (i % 2) * 0.12, cz + Math.sin(a) * r * 1.5);
        return colorize(g, flat(hex));
      });
    const palmTrunk = mergeSimple([colorize(curvedTrunk(9, 0.2, 0.13, 0.9), (_x, y) => BARK(y, 17)), ...nuts(0.9, 8.9, 0, 6, 0.14, 0x7a8f30), colorize(new THREE.SphereGeometry(0.28, 6, 5).translate(0.9, 8.95, 0), flat(0x4a5a22))]);
    const palmCrown = fronds(13, 3.5, 0.9, 9);
    const betelTrunk = mergeSimple([colorize(curvedTrunk(11, 0.09, 0.065, 0.25), (_x, y) => BARK(y, 11)), ...nuts(0.23, 10.3, 0, 5, 0.07, 0xd9852a)]);
    const betelCrown = fronds(8, 2.2, 0.55, 11);
    const stem = new THREE.CylinderGeometry(0.11, 0.17, 2.2, 8).translate(0, 1.1, 0);
    const bananaHands = Array.from({ length: 5 }, (_, i) => {
      const hnd = new THREE.CylinderGeometry(0.05, 0.035, 0.5, 5).rotateZ(0.5).translate(0.18, 1.85 - i * 0.06, 0);
      hnd.rotateY((i / 5) * Math.PI * 2);
      hnd.translate(0, -0.15, 0);
      return colorize(hnd, flat(i % 2 ? 0x7fae3a : 0x6e9e30));
    });
    const bananaTrunk = mergeSimple([
      colorize(stem, (_x, y) => (Math.sin(y * 20) > 0.7 ? [0.28, 0.4, 0.14] : [0.42, 0.56, 0.22])),
      ...bananaHands,
      colorize(new THREE.SphereGeometry(0.1, 6, 5).scale(1, 1.5, 1).translate(0.12, 1.45, 0), flat(0x6a2a4a)),
    ]);
    const bananaCrown = fronds(9, 2.3, 0.75, 2.2, true);
    const branch = (ang: number, lean: number) => {
      const g = new THREE.CylinderGeometry(0.08, 0.16, 1.9, 5).translate(0, 0.95, 0).rotateZ(lean).rotateY(ang).translate(0, 2.7, 0);
      return colorize(g, (_x, y) => BARK(y, 5));
    };
    const mangoTrunk = mergeSimple([
      colorize(new THREE.CylinderGeometry(0.2, 0.42, 3.4, 8).translate(0, 1.7, 0), (_x, y) => BARK(y, 7)),
      colorize(new THREE.CylinderGeometry(0.46, 0.55, 0.5, 8, 1, false).translate(0, 0.2, 0), (_x, y) => BARK(y, 9)),
      branch(0.2, 0.8), branch(2.3, 0.7), branch(4.4, 0.9),
    ]);
    const mangoCrown = blobCanopy();
    const mangoCards = leafCards(46, 3.4, 1.9, 5.0, 1.7, 41);
    const bambooStalks = bambooClump();
    const bambooLeaves = leafCards(34, 1.5, 1.8, 7.3, 2.4, 43);

    // placement
    const spots: Record<string, [number, number, number][]> = { palm: [], betel: [], banana: [], mango: [], bamboo: [] };
    const tryPlace = (x: number, z: number, kind: string) => {
      if (inRiver(x, z, 4) || distToRoad(x, z) < 3.5) return;
      if ((x - POND.x) ** 2 + (z - POND.z) ** 2 < (POND.r + 2) ** 2) return;
      spots[kind].push([x, z, rng.range(0.8, 1.25)]);
    };
    // dense homestead groves around settlements
    for (let i = 0; i < 2600 * density; i++) {
      const x = rng.range(-WORLD_HALF + 10, WORLD_HALF - 10);
      const z = rng.range(-WORLD_HALF + 10, WORLD_HALF - 10);
      const nearS = nearSettlement(x, z, 6) && !nearSettlement(x, z, -12);
      const paddy = isPaddy(x, z);
      if (paddy) {
        if (rng.chance(0.012)) tryPlace(x, z, rng.chance(0.5) ? 'palm' : 'mango');
        continue;
      }
      if (!nearS && !rng.chance(0.25)) continue;
      const r = rng.next();
      tryPlace(x, z, r < 0.25 ? 'palm' : r < 0.45 ? 'betel' : r < 0.65 ? 'banana' : r < 0.85 ? 'mango' : 'bamboo');
    }
    // palms along the river bank
    for (let z = -WORLD_HALF + 10; z < WORLD_HALF - 10; z += 9) {
      if (Math.abs(z) < 8) continue;
      for (const side of [-1, 1]) if (rng.chance(0.55)) tryPlace(riverX(z) + side * (RIVER_HALF_WIDTH + rng.range(5, 10)), z + rng.range(-3, 3), rng.chance(0.6) ? 'palm' : 'bamboo');
    }
    const make = (geo: THREE.BufferGeometry, mat: THREE.Material, list: [number, number, number][], shadow: boolean, tint = 0) => {
      const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const c = new THREE.Color();
      list.forEach(([x, z, s], i) => {
        const h1 = hash2(Math.round(x * 10), Math.round(z * 10));
        const h2 = hash2(Math.round(z * 10) + 5, Math.round(x * 10) - 3);
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h1 * 6.28);
        // same hash for trunk and crown of one tree keeps the pair consistent
        m.compose(new THREE.Vector3(x, heightAt(x, z) - 0.05, z), q, new THREE.Vector3(s * (0.9 + h2 * 0.22), s * (0.88 + h1 * 0.3), s * (0.9 + h2 * 0.22)));
        im.setMatrixAt(i, m);
        if (tint > 0) im.setColorAt(i, c.setRGB(1 - tint * h2 * 0.5 + tint * 0.1, 1 + tint * (h1 - 0.5) * 0.4, 1 - tint * h1 * 0.6));
      });
      im.count = list.length;
      im.castShadow = shadow;
      im.receiveShadow = true;
      parent.add(im);
      return im;
    };
    const bananaMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.8 });
    const mango = { trunk: make(mangoTrunk, trunkMat, spots.mango, true), crown: make(mangoCrown, canopyMat, spots.mango, true, 0.5), n: spots.mango.length };
    const mangoLeaf = make(mangoCards, broadCards, spots.mango, true, 0.5);
    const bambooLeaf = make(bambooLeaves, bambooCards, spots.bamboo, false, 0.5);
    this.types = {
      palm: { trunk: make(palmTrunk, trunkMat, spots.palm, true), crown: make(palmCrown, palmLeaf, spots.palm, true, 0.4), n: spots.palm.length },
      betel: { trunk: make(betelTrunk, trunkMat, spots.betel, true), crown: make(betelCrown, palmLeaf, spots.betel, true, 0.4), n: spots.betel.length },
      banana: { trunk: make(bananaTrunk, bananaMat, spots.banana, true), crown: make(bananaCrown, bananaLeaf, spots.banana, true, 0.5), n: spots.banana.length },
      mango,
      bamboo: { trunk: make(bambooStalks, windify(bambooMat, 0.04), spots.bamboo, true), crown: bambooLeaf, n: spots.bamboo.length },
    };
    void mangoLeaf;
    for (const k of ['palm', 'betel', 'mango'] as const) for (const [x, z, s] of spots[k]) col.addCircle(x, z, k === 'mango' ? 0.45 * s : 0.25 * s);
    for (const [x, z, s] of spots.bamboo) col.addCircle(x, z, 1.1 * s);
  }

  get count(): number {
    return Object.values(this.types).reduce((a, t) => a + t.n, 0);
  }
}

function curvedTrunk(h: number, r0: number, r1: number, lean: number): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    pts.push(new THREE.Vector3(Math.sin(t * 1.4) * lean, t * h, 0));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const g = new THREE.TubeGeometry(curve, 10, 1, 7, false);
  // taper
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = y / h;
    const c = curve.getPoint(Math.min(1, Math.max(0, t)));
    const r = r0 + (r1 - r0) * t;
    pos.setX(i, c.x + (pos.getX(i) - c.x) * r);
    pos.setZ(i, (pos.getZ(i) - c.z) * r);
  }
  g.computeVertexNormals();
  return g;
}

function fronds(n: number, len: number, width: number, topY: number, upright = false): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const p = new THREE.PlaneGeometry(width, len, 1, 4);
    const pos = p.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k) + len / 2;
      pos.setY(k, y);
      pos.setZ(k, -(y * y) * (upright ? 0.06 : 0.16));
    }
    p.rotateX(upright ? -1.0 : -0.5 + (i % 3) * 0.15);
    p.rotateY((i / n) * Math.PI * 2);
    p.translate(upright ? 0 : 0.9, topY, 0);
    list.push(p);
  }
  return mergeSimple(list);
}

function blobCanopy(): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [];
  const rng = new RNG(3);
  for (let i = 0; i < 6; i++) {
    const g = new THREE.IcosahedronGeometry(rng.range(1.4, 2.1), 1);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const s = 0.85 + rng.next() * 0.3;
      pos.setXYZ(k, pos.getX(k) * s, pos.getY(k) * s * 0.85, pos.getZ(k) * s);
    }
    const a = (i / 6) * Math.PI * 2;
    g.translate(Math.cos(a) * 1.4, 3.8 + rng.range(0, 1.4), Math.sin(a) * 1.4);
    list.push(g);
  }
  const top = new THREE.IcosahedronGeometry(2.2, 1);
  top.translate(0, 5, 0);
  list.push(top);
  const out = mergeSimple(list);
  out.computeVertexNormals();
  // lighter on top, darker and bluer in the shade underneath
  return colorize(out, (_x, y) => {
    const t = Math.min(1, Math.max(0, (y - 2.4) / 4.2));
    return [0.55 + 0.5 * t, 0.62 + 0.45 * t, 0.5 + 0.35 * t];
  });
}

function bambooClump(): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = [];
  const rng = new RNG(9);
  for (let i = 0; i < 14; i++) {
    const h = rng.range(6, 9);
    const parts: THREE.BufferGeometry[] = [];
    const stalk = new THREE.CylinderGeometry(0.04, 0.06, h, 5);
    stalk.translate(0, h / 2, 0);
    parts.push(colorize(stalk, (_x, y) => (y / h > 0.82 ? [0.7, 0.75, 0.3] : [0.78, 0.82, 0.4])));
    // nodes: slightly fatter dark rings along the stalk
    for (let k = 1; k < 5; k++) {
      const ring = new THREE.CylinderGeometry(0.07 - k * 0.003, 0.07 - k * 0.003, 0.05, 5);
      ring.translate(0, (h * k) / 5, 0);
      parts.push(colorize(ring, flat(0x6d7a2a)));
    }
    const g = mergeSimple(parts);
    g.rotateZ(rng.range(-0.2, 0.2));
    g.rotateX(rng.range(-0.2, 0.2));
    g.translate(rng.range(-0.8, 0.8), 0, rng.range(-0.8, 0.8));
    list.push(g);
  }
  return mergeSimple(list);
}
