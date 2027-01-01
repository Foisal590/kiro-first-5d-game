// Assembles the village: terrain, water, roads, buildings, nature, dynamic story props.
import * as THREE from 'three';
import { BRIDGE, HAMLETS, LOC, ROADS, VILLAGES, WARD_HUBS, kissaSpots, posterSpot, riverX, type V2, type Village } from '../data/map';
import { RNG } from '../core/rng';
import { CollisionWorld } from './collide';
import { Batch, box, materials } from './kit';
import * as Bd from './buildings';
import { mergeStatic } from '../entities/vehicle';
import { Environment } from './sky';
import { Grass, Paddy, Terrain, Trees } from './nature';
import { Water, injectWetSky } from './water';
import { GroundMist } from './mist';
import { BRIDGE_DECK, heightAt } from './height';
import { Tex, buntingTexture, glowSprite, posterTexture } from './textures';
import type { Season } from '../game/state';

export interface QualityProfile {
  terrainSegs: number;
  /** shadow map edge in texels (0 = off) */
  shadow: number;
  /** half extent in metres of the camera-following shadow frustum */
  shadowRange: number;
  paddy: number;
  trees: number;
  rain: number;
  crowd: number;
  /** upper bound for min(devicePixelRatio, pixelRatio) */
  pixelRatio: number;
  /** MSAA samples for the composer target (clamped to renderer.capabilities.maxSamples) */
  msaaSamples: number;
  anisotropy: number;
  /** procedural canvas texture size multiplier: 1 = 256px base, 2 = 512, 4 = 1024 for the key surfaces */
  textureRes: number;
  bloom: boolean;
  bloomStrength: number;
  bloomRadius: number;
  contactShadows: boolean;
  sunShafts: boolean;
  /** 0..1 strength of vignette and grade split-toning */
  vignette: number;
  grade: number;
  grassDensity: number;
  waterReflections: boolean;
  fogLayers: number;
  rainSplash: boolean;
  /** trees farther than this (metres) or well outside the view are not drawn */
  treeRange: number;
  /** draw-distance scale for people and vehicles */
  drawScale: number;
  /** multiplier on character/vehicle curved-geometry segments */
  charSegScale: number;
  name: 'low' | 'medium' | 'high';
}

export const QUALITY: Record<'low' | 'medium' | 'high', QualityProfile> = {
  low: {
    name: 'low', terrainSegs: 160, shadow: 1024, shadowRange: 56, paddy: 7000, trees: 0.45, rain: 900, crowd: 0.5, pixelRatio: 1,
    msaaSamples: 0, anisotropy: 2, textureRes: 1, bloom: false, bloomStrength: 0, bloomRadius: 0.4, contactShadows: false, sunShafts: false,
    vignette: 0.6, grade: 0.6, grassDensity: 0.4, waterReflections: false, fogLayers: 1, rainSplash: false, charSegScale: 0.75, treeRange: 170, drawScale: 0.65,
  },
  medium: {
    name: 'medium', terrainSegs: 240, shadow: 2048, shadowRange: 48, paddy: 16000, trees: 0.75, rain: 1800, crowd: 0.8, pixelRatio: 1.5,
    msaaSamples: 2, anisotropy: 4, textureRes: 2, bloom: true, bloomStrength: 0.6, bloomRadius: 0.5, contactShadows: false, sunShafts: false,
    vignette: 0.85, grade: 0.85, grassDensity: 0.7, waterReflections: false, fogLayers: 1, rainSplash: true, charSegScale: 1, treeRange: 240, drawScale: 0.85,
  },
  high: {
    name: 'high', terrainSegs: 320, shadow: 4096, shadowRange: 40, paddy: 30000, trees: 1, rain: 3000, crowd: 1, pixelRatio: 2,
    msaaSamples: 4, anisotropy: 8, textureRes: 4, bloom: true, bloomStrength: 1, bloomRadius: 0.6, contactShadows: true, sunShafts: true,
    vignette: 1, grade: 1, grassDensity: 1, waterReflections: true, fogLayers: 2, rainSplash: true, charSegScale: 1.25, treeRange: 360, drawScale: 1,
  },
};

export class World {
  col = new CollisionWorld();
  env: Environment;
  water: Water;
  terrain: Terrain;
  paddy: Paddy;
  grass: Grass;
  mist: GroundMist;
  trees: Trees;
  root = new THREE.Group();
  flags: THREE.Mesh[] = [];
  smoke: THREE.Vector3[] = [];
  lightSpots: THREE.Vector3[] = [];
  private glowPoints: THREE.Points;
  private pointLights: THREE.PointLight[] = [];
  private bridgeBamboo = new THREE.Group();
  private bridgeConcrete = new THREE.Group();
  private paved = new THREE.Group();
  private potholes = new THREE.Group();
  private sites = new Map<string, THREE.Group>();
  private schoolRoofOld: THREE.Group;
  private schoolRoofNew: THREE.Group;
  private newWells = new THREE.Group();
  posters = new Map<number, THREE.Group>();
  lanterns: { pos: V2; mesh: THREE.Group; id: string; collected: boolean }[] = [];
  private posterGroups: THREE.Group[] = [];
  boats: { g: THREE.Group; z: number; speed: number; dir: number }[] = [];
  goat: THREE.Group;
  bridgeSign!: THREE.Mesh;
  devVisit!: THREE.Vector3;
  stats = { batchedTris: 0, colliders: 0, trees: 0 };

  constructor(public scene: THREE.Scene, q: QualityProfile, maxTex = 4096) {
    scene.add(this.root);
    this.env = new Environment(scene, q, maxTex);
    this.terrain = new Terrain(this.root, q.terrainSegs, this.env);
    this.water = new Water(this.root, this.env, q);
    this.mist = new GroundMist(this.root, this.env, this.water.riverGeo, q.fogLayers);
    const rng = new RNG(2024);
    const batch = new Batch();
    const ctx: Bd.Ctx = { batch, col: this.col, scene: this.root, rng, lights: this.lightSpots, smoke: this.smoke };

    this.buildRoads();
    // landmarks
    Bd.upOffice(ctx, LOC.upOffice[0], LOC.upOffice[1] - 6);
    const sch = Bd.school(ctx, LOC.school[0], LOC.school[1]);
    void sch;
    this.schoolRoofOld = Bd.schoolRoof(LOC.school[0], LOC.school[1], false);
    this.schoolRoofNew = Bd.schoolRoof(LOC.school[0], LOC.school[1], true);
    this.schoolRoofNew.visible = false;
    this.root.add(this.schoolRoofOld, this.schoolRoofNew);
    this.footballField(ctx);
    Bd.mosque(ctx, LOC.mosque[0], LOC.mosque[1] - 4);
    Bd.chaDokan(ctx, LOC.chaDokan[0] + 4, LOC.chaDokan[1] - 5);
    Bd.bazar(ctx, LOC.bazar[0], LOC.bazar[1]);
    Bd.thana(ctx, LOC.thana[0], LOC.thana[1] + 8);
    Bd.stage(ctx, LOC.stage[0], LOC.stage[1]);
    Bd.kaluHouse(ctx, LOC.kaluHouse[0], LOC.kaluHouse[1] - 8);
    Bd.rahimHouse(ctx, LOC.rahimHouse[0], LOC.rahimHouse[1]);
    Bd.ghat(ctx, LOC.ghat[0], LOC.ghat[1] + 4);
    Bd.rickshawStand(ctx, LOC.rickshawStand[0], LOC.rickshawStand[1]);
    Bd.banyan(ctx, LOC.botGach[0] - 4, LOC.botGach[1] + 4);
    this.devVisit = Bd.developerHouse(ctx, LOC.devHouse[0], LOC.devHouse[1]);
    Bd.banyan(ctx, LOC.bazar[0] - 18, LOC.bazar[1] + 14);
    // ward settlements
    WARD_HUBS.forEach((h, i) => this.ward(ctx, h, i + 1));
    // a few scattered homesteads between wards
    for (let i = 0; i < 26; i++) {
      const x = rng.range(-220, 220);
      const z = rng.range(-220, 220);
      if (Math.abs(x - riverX(z)) < 30) continue;
      let ok = true;
      for (const k in LOC) {
        const p = LOC[k as keyof typeof LOC];
        if ((p[0] - x) ** 2 + (p[1] - z) ** 2 < 40 * 40) ok = false;
      }
      if (!ok) continue;
      Bd.house(ctx, x, z, rng.range(0, 6), rng.pick(['tin', 'mud', 'tinPainted', 'bamboo'] as const));
      Bd.haystack(ctx, x + 6, z + 4);
    }
    // electric poles along the main road
    const main = ROADS[0];
    let prev: THREE.Vector3 | null = null;
    for (let i = 0; i < main.length - 1; i++) {
      const a = main[i];
      const b = main[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let d = 0; d < len; d += 32) {
        const t = d / len;
        const x = a[0] + (b[0] - a[0]) * t;
        const z = a[1] + (b[1] - a[1]) * t + 4.2;
        if (Math.abs(x - riverX(z)) < 20) {
          prev = null;
          continue;
        }
        const top = Bd.electricPole(ctx, x, z);
        if (prev && prev.distanceTo(top) < 45) Bd.wire(ctx, prev, top);
        prev = top;
      }
    }
    Bd.wardSign(ctx, LOC.chaDokan[0] - 8, LOC.chaDokan[1] + 10, 5, VILLAGES[4].bn);
    // outlying hamlets: Laksmipur and Kendua
    HAMLETS.forEach((h, i) => this.hamlet(ctx, h, VILLAGES[9 + i]));
    // welcome gate on the road into Rahim's village
    Bd.welcomeGate(ctx, -108, 116.4, Math.atan2(50, -40), VILLAGES[8].bn);
    this.buildBridges();
    this.buildProjectsHidden();
    this.bunting(ctx);
    this.stats.batchedTris = batch.tris;
    batch.build(this.root);
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).userData.wave) this.flags.push(o as THREE.Mesh);
    });

    this.trees = new Trees(this.root, this.col, q.trees);
    this.trees.cullRange = q.treeRange;
    this.stats.trees = this.trees.count;
    this.paddy = new Paddy(this.root, q.paddy);
    this.grass = new Grass(this.root, Math.round(7000 * q.grassDensity));

    // night glow cards for windows / lamps
    const gp = new THREE.BufferGeometry().setFromPoints(this.lightSpots);
    this.glowPoints = new THREE.Points(gp, new THREE.PointsMaterial({ map: glowSprite(), color: 0xffb860, size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.root.add(this.glowPoints);
    for (let i = 0; i < 4; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 18, 1.6);
      this.root.add(l);
      this.pointLights.push(l);
    }

    this.posterProps();
    this.kissaLanterns();
    this.boatsOnRiver();
    this.goat = this.makeGoat();
    this.goat.visible = false;
    this.root.add(this.goat);
    this.stats.colliders = this.col.all.length;
  }

  private ribbon(points: V2[], width: number, mat: THREE.Material, lift: number, uvLen = 8): THREE.Mesh {
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    let acc = 0;
    const samples: V2[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.ceil(len / 2.5));
      for (let k = 0; k < n; k++) samples.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    }
    samples.push(points[points.length - 1]);
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i];
      const q = samples[Math.min(samples.length - 1, i + 1)];
      const o = samples[Math.max(0, i - 1)];
      let dx = q[0] - o[0];
      let dz = q[1] - o[1];
      const l = Math.hypot(dx, dz) || 1;
      dx /= l;
      dz /= l;
      const nx = -dz * width * 0.5;
      const nz = dx * width * 0.5;
      if (i > 0) acc += Math.hypot(p[0] - samples[i - 1][0], p[1] - samples[i - 1][1]);
      for (const s of [-1, 1]) {
        const x = p[0] + nx * s;
        const z = p[1] + nz * s;
        let y = heightAt(x, z) + lift;
        if (Math.abs(z - BRIDGE.z) < 4 && x > BRIDGE.x0 - 3 && x < BRIDGE.x1 + 3) y = -50;
        pos.push(x, y, z);
        uv.push(s < 0 ? 0 : 1, acc / uvLen);
      }
      if (i < samples.length - 1) {
        const a = i * 2;
        idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat);
    m.receiveShadow = true;
    return m;
  }

  private roadMat!: THREE.MeshStandardMaterial;
  private puddles = new THREE.Group();
  private puddleMat = new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0 });
  mudLevel = 0;
  /** wet-sky reflection strength on roads and puddles */
  private roadSky = { value: 0 };
  private puddleSky = { value: 1 };
  private wetNow = 0;
  private renderer: THREE.WebGLRenderer | null = null;

  /** Lets the river render its sky reflection cube (high quality only). */
  attachRenderer(r: THREE.WebGLRenderer): void {
    this.renderer = r;
    this.water.initReflection(r, this.env.sky);
  }

  /** Borsha kada: wet dark roads with standing puddles. */
  setMud(level: number): void {
    if (Math.abs(level - this.mudLevel) < 0.01) return;
    this.mudLevel = level;
    const dry = new THREE.Color(0xffffff);
    const wet = new THREE.Color(0x6a5238);
    this.roadMat.color.copy(dry).lerp(wet, level);
    this.roadMat.roughness = 0.95 - level * 0.55;
    this.puddleMat.opacity = Math.min(0.92, level * 1.1);
    this.puddles.visible = level > 0.05;
    this.roadSky.value = level * 0.7;
    this.terrain.skyU.value = level * 0.5;
  }

  private buildRoads(): void {
    const mat = new THREE.MeshStandardMaterial({ map: Tex.road(), normalMap: Tex.roadNormal(), normalScale: new THREE.Vector2(0.7, 0.7), roughnessMap: Tex.roadRough(), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 });
    this.roadMat = mat;
    mat.onBeforeCompile = (s) => injectWetSky(s, this.env, this.roadSky, 0.05);
    this.puddleMat.onBeforeCompile = (s) => injectWetSky(s, this.env, this.puddleSky, 0.3);
    const prng = new RNG(99);
    for (const r of ROADS)
      for (let i = 0; i < r.length - 1; i++) {
        const a = r[i];
        const b = r[i + 1];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        for (let d = 4; d < len; d += prng.range(7, 16)) {
          const t = d / len;
          const x = a[0] + (b[0] - a[0]) * t + prng.range(-1.4, 1.4);
          const z = a[1] + (b[1] - a[1]) * t + prng.range(-1.4, 1.4);
          if (Math.abs(z) < 5 && x > 40 && x < 84) continue;
          const pm = new THREE.Mesh(new THREE.CircleGeometry(prng.range(0.5, 1.4), 12), this.puddleMat);
          pm.scale.set(1, prng.range(0.5, 1), 1);
          pm.rotation.x = -Math.PI / 2;
          pm.rotation.z = prng.range(0, 3);
          pm.position.set(x, heightAt(x, z) + 0.075, z);
          pm.receiveShadow = true;
          this.puddles.add(pm);
        }
      }
    this.puddles.visible = false;
    this.root.add(this.puddles);
    for (const r of ROADS) this.root.add(this.ribbon(r, r === ROADS[0] || r === ROADS[1] ? 5.5 : 4, mat, 0.03));
    // paved overlay of the western main road (built in chapter 6)
    const amat = new THREE.MeshStandardMaterial({ map: Tex.asphalt(), roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4 });
    this.paved.add(this.ribbon([[-240, -18], [-160, -20], [-42, -14], [4, 0], [44, 0]], 6, amat, 0.06, 12));
    this.paved.add(this.ribbon([[4, 0], [2, 60], [4, 160]], 5.5, amat, 0.06, 12));
    this.paved.visible = false;
    this.root.add(this.paved);
    // potholes for the cheap road
    const ph = new THREE.MeshStandardMaterial({ color: 0x4a3f30, roughness: 0.2, metalness: 0.1 });
    const rng = new RNG(4);
    for (let i = 0; i < 40; i++) {
      const t = rng.next();
      const x = -160 + t * 200;
      const z = -20 + t * 6 + rng.range(-1.6, 1.6);
      const m = new THREE.Mesh(new THREE.CircleGeometry(rng.range(0.4, 0.9), 10), ph);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, heightAt(x, z) + 0.09, z);
      this.potholes.add(m);
    }
    this.potholes.visible = false;
    this.root.add(this.potholes);
  }

  private buildBridges(): void {
    const M = materials();
    // bamboo bridge: wobbly slats, uneven posts
    const slat = new THREE.MeshStandardMaterial({ map: Tex.bamboo(), color: 0xd0b070, roughness: 0.9 });
    const pole = new THREE.MeshStandardMaterial({ color: 0xb89a5c, roughness: 0.8 });
    const len = BRIDGE.x1 - BRIDGE.x0;
    for (let i = 0; i < len / 0.5; i++) {
      const x = BRIDGE.x0 + i * 0.5;
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 3.2 + Math.sin(i) * 0.3), slat);
      s.position.set(x, BRIDGE_DECK - 0.05 + Math.sin(i * 1.7) * 0.04, Math.sin(i * 0.7) * 0.1);
      s.rotation.z = Math.sin(i * 2.3) * 0.05;
      s.receiveShadow = s.castShadow = true;
      this.bridgeBamboo.add(s);
    }
    for (let i = 0; i <= len / 3; i++) {
      const x = BRIDGE.x0 + i * 3;
      for (const sz of [-1.7, 1.7]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 6.5, 6), pole);
        p.position.set(x, BRIDGE_DECK - 2.3, sz);
        p.rotation.z = Math.sin(i * 3.1) * 0.12;
        p.castShadow = true;
        this.bridgeBamboo.add(p);
      }
    }
    for (const sz of [-1.7, 1.7]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, len, 5), pole);
      rail.rotation.z = Math.PI / 2;
      rail.position.set((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE_DECK + 0.9, sz);
      this.bridgeBamboo.add(rail);
    }
    // concrete bridge
    const conc = new THREE.MeshStandardMaterial({ map: Tex.plaster(), color: 0xc9c5bb, roughness: 0.9 });
    const deck = new THREE.Mesh(box(len + 4, 0.5, 6.4, 3), conc);
    deck.position.set((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE_DECK - 0.25, 0);
    deck.castShadow = deck.receiveShadow = true;
    this.bridgeConcrete.add(deck);
    const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(len + 4, 5), new THREE.MeshStandardMaterial({ map: Tex.asphalt(), roughness: 0.8 }));
    asphalt.rotation.x = -Math.PI / 2;
    asphalt.rotation.z = Math.PI / 2;
    asphalt.position.set(deck.position.x, BRIDGE_DECK + 0.01, 0);
    asphalt.receiveShadow = true;
    this.bridgeConcrete.add(asphalt);
    for (let i = 0; i < 4; i++) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.8, 6, 12), conc);
      pier.position.set(BRIDGE.x0 + 6 + i * 8, BRIDGE_DECK - 3.2, 0);
      pier.castShadow = true;
      this.bridgeConcrete.add(pier);
    }
    for (const sz of [-3.1, 3.1]) {
      const rail = new THREE.Mesh(box(len + 4, 0.9, 0.2), new THREE.MeshStandardMaterial({ color: 0xe8e8e0, roughness: 0.6 }));
      rail.position.set(deck.position.x, BRIDGE_DECK + 0.45, sz);
      rail.castShadow = true;
      this.bridgeConcrete.add(rail);
      for (let i = 0; i < len / 2; i++) {
        const stripe = new THREE.Mesh(box(0.9, 0.92, 0.22), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xd33 : 0xf5f5f5 }));
        stripe.position.set(BRIDGE.x0 + i * 2, BRIDGE_DECK + 0.45, sz);
        if (i % 2) this.bridgeConcrete.add(stripe);
      }
    }
    this.bridgeConcrete.visible = false;
    this.root.add(this.bridgeBamboo, this.bridgeConcrete);
    mergeStatic(this.bridgeBamboo, []);
    mergeStatic(this.bridgeConcrete, []);
    void M;
  }

  private buildProjectsHidden(): void {
    const mk = (id: string, x: number, z: number) => {
      const g = new THREE.Group();
      const brick = new THREE.MeshStandardMaterial({ map: Tex.brick(), roughness: 0.9 });
      const bam = new THREE.MeshStandardMaterial({ color: 0xc8a870, roughness: 0.9 });
      const y = heightAt(x, z);
      for (let i = 0; i < 4; i++) {
        const pile = new THREE.Mesh(box(1.6, 0.8, 1.0), brick);
        pile.position.set(x + (i % 2) * 2 - 1, y + 0.4, z + Math.floor(i / 2) * 1.6 - 0.8);
        pile.castShadow = true;
        g.add(pile);
      }
      for (let i = 0; i < 6; i++) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 4, 5), bam);
        p.position.set(x + 3 + (i % 3) * 0.8, y + 2, z - 1 + Math.floor(i / 3) * 2);
        g.add(p);
      }
      const sand = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.2, 10), new THREE.MeshStandardMaterial({ color: 0xc8b080, roughness: 1 }));
      sand.position.set(x - 3, y + 0.6, z);
      g.add(sand);
      const sgn = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.7), new THREE.MeshStandardMaterial({ map: signTex(id), roughness: 0.6 }));
      sgn.position.set(x, y + 2.2, z + 2.2);
      g.add(sgn);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2, 4), bam);
      post.position.set(x, y + 1, z + 2.18);
      g.add(post);
      g.visible = false;
      this.root.add(g);
      this.sites.set(id, g);
    };
    mk('road', LOC.constructionRoad[0], LOC.constructionRoad[1] - 7);
    mk('roadCheap', LOC.constructionRoad[0], LOC.constructionRoad[1] - 7);
    mk('bridge', LOC.constructionBridge[0] - 2, LOC.constructionBridge[1] - 4);
    mk('tubewell', WARD_HUBS[0][0] + 12, WARD_HUBS[0][1] + 6);
    mk('school', LOC.school[0] + 14, LOC.school[1] + 10);
    // new green tubewells in each ward
    for (let w = 0; w < 9; w++) {
      const h = WARD_HUBS[w];
      const ctx = { batch: new Batch(), col: this.col, scene: this.newWells, rng: new RNG(w), lights: [], smoke: [] };
      Bd.tubewell(ctx, h[0] + 12, h[1] + 10, true);
    }
    this.newWells.visible = false;
    this.root.add(this.newWells);
  }

  private footballField(ctx: Bd.Ctx): void {
    const [x, z] = LOC.field;
    const y = heightAt(x, z);
    const lines = new THREE.MeshStandardMaterial({ color: 0xf5f5f0, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3 });
    const add = (w: number, d: number, px: number, pz: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lines);
      m.rotation.x = -Math.PI / 2;
      m.position.set(px, heightAt(px, pz) + 0.05, pz);
      this.root.add(m);
    };
    add(56, 0.15, x, z - 17);
    add(56, 0.15, x, z + 17);
    add(0.15, 34, x - 28, z);
    add(0.15, 34, x + 28, z);
    add(0.15, 34, x, z);
    // goals (bamboo)
    for (const s of [-1, 1]) {
      const gx = x + s * 28;
      for (const gz of [-3, 3]) ctx.batch.add(new THREE.CylinderGeometry(0.06, 0.06, 2.3, 6), 'bamboo', gx, y + 1.15, z + gz, 0, 0xe8d8a8);
      ctx.batch.add(new THREE.CylinderGeometry(0.06, 0.06, 6, 6), 'bamboo', gx, y + 2.3, z, 0, 0xe8d8a8, Math.PI / 2);
      ctx.col.addCircle(gx, z - 3, 0.12);
      ctx.col.addCircle(gx, z + 3, 0.12);
    }
  }

  private ward(ctx: Bd.Ctx, h: V2, n: number): void {
    const rng = ctx.rng;
    const count = 6 + (n % 3);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rng.range(-0.2, 0.2);
      const r = rng.range(13, 20);
      const x = h[0] + Math.cos(a) * r;
      const z = h[1] + Math.sin(a) * r;
      if (i === 1 || (i === 4 && n % 2 === 0)) {
        Bd.dotolaMatirBari(ctx, x, z, -a - Math.PI / 2);
        continue;
      }
      const style = rng.pick(['tin', 'tin', 'tinPainted', 'mud', 'bamboo', 'pucca'] as const);
      Bd.house(ctx, x, z, -a - Math.PI / 2, style, rng.range(5, 7), rng.range(4, 5));
    }
    Bd.haystack(ctx, h[0] - 8, h[1] + 6);
    if (rng.chance(0.6)) Bd.haystack(ctx, h[0] + 7, h[1] - 8);
    Bd.tubewell(ctx, h[0] - 3, h[1] - 6, false);
    Bd.wardSign(ctx, h[0] + 4, h[1] + 9, n, VILLAGES[n - 1].bn);
    // clay stove and drying paddy on the courtyard
    ctx.batch.add(box(5, 0.03, 3), 'cloth', h[0] - 2, heightAt(h[0] - 2, h[1] + 2) + 0.03, h[1] + 2, 0.3, 0xd8b84a);
  }

  private hamlet(ctx: Bd.Ctx, h: V2, v: Village): void {
    const rng = ctx.rng;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const r = rng.range(10, 14);
      const x = h[0] + Math.cos(a) * r;
      const z = h[1] + Math.sin(a) * r;
      if (i === 2) Bd.dotolaMatirBari(ctx, x, z, -a - Math.PI / 2);
      else Bd.house(ctx, x, z, -a - Math.PI / 2, rng.pick(['tin', 'mud', 'bamboo'] as const), rng.range(5, 6.5), 4.2);
    }
    Bd.haystack(ctx, h[0] - 4, h[1] + 3);
    Bd.tubewell(ctx, h[0] + 2, h[1] - 3, false);
    Bd.wardSign(ctx, h[0] + 3, h[1] + 6, v.ward, v.bn);
  }

  private bunting(ctx: Bd.Ctx): void {
    const mat = new THREE.MeshStandardMaterial({ map: buntingTexture(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 });
    const lines: [V2, V2, number][] = [
      [[LOC.bazar[0] - 12, LOC.bazar[1] - 4], [LOC.bazar[0] + 12, LOC.bazar[1] - 4], 4.2],
      [[LOC.bazar[0] - 12, LOC.bazar[1] + 8], [LOC.bazar[0] + 12, LOC.bazar[1] + 8], 4.2],
      [[LOC.stage[0] - 7, LOC.stage[1]], [LOC.stage[0] + 7, LOC.stage[1]], 5],
      [[LOC.chaDokan[0] - 6, LOC.chaDokan[1] + 2], [LOC.chaDokan[0] + 10, LOC.chaDokan[1] - 2], 3.6],
      [[-50, -2], [-34, -2], 4],
    ];
    for (const [a, b, hgt] of lines) {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.5, 12, 1), mat);
      const pos = m.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const t = pos.getX(i) / len + 0.5;
        pos.setY(i, pos.getY(i) - Math.sin(t * Math.PI) * 0.6);
      }
      m.position.set((a[0] + b[0]) / 2, heightAt(a[0], a[1]) + hgt, (a[1] + b[1]) / 2);
      m.rotation.y = -Math.atan2(b[1] - a[1], b[0] - a[0]);
      m.userData.wave = true;
      this.root.add(m);
      for (const p of [a, b]) ctx.batch.add(new THREE.CylinderGeometry(0.05, 0.05, hgt + 0.3, 5), 'bamboo', p[0], heightAt(p[0], p[1]) + hgt / 2, p[1], 0, 0xd8c08a);
    }
  }

  private posterProps(): void {
    const pmat = new THREE.MeshStandardMaterial({ map: posterTexture(false), roughness: 0.8, side: THREE.DoubleSide });
    const kmat = new THREE.MeshStandardMaterial({ map: posterTexture(true), roughness: 0.8, side: THREE.DoubleSide });
    const bam = new THREE.MeshStandardMaterial({ color: 0xd8c08a, roughness: 0.8 });
    const rope = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const hang = (x: number, z: number, mat: THREE.Material, rot: number) => {
      const g = new THREE.Group();
      const y = heightAt(x, z);
      for (const s of [-1.8, 1.8]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 5), bam);
        p.position.set(s, 1.4, 0);
        p.castShadow = true;
        g.add(p);
      }
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 3.6, 3), rope);
      r.rotation.z = Math.PI / 2;
      r.position.y = 2.6;
      g.add(r);
      const sheets: THREE.Mesh[] = [];
      for (const s of [-0.95, 0, 0.95]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.87), mat);
        p.position.set(s, 2.12, 0);
        p.userData.wave = true;
        p.castShadow = true;
        g.add(p);
        sheets.push(p);
        this.flags.push(p);
      }
      mergeStatic(g, sheets);
      g.position.set(x, y, z);
      g.rotation.y = rot;
      this.root.add(g);
      this.posterGroups.push(g);
      return g;
    };
    for (let w = 1; w <= 9; w++) {
      const [x, z] = posterSpot(w);
      const g = hang(x, z, pmat, 0.4 * w);
      g.visible = false;
      g.userData.on = false;
      this.posters.set(w, g);
    }
    // Kalu's posters are everywhere already (satire)
    const rng = new RNG(66);
    for (let i = 0; i < 14; i++) {
      const h = WARD_HUBS[i % 9];
      hang(h[0] + rng.range(-12, 12), h[1] + rng.range(14, 22), kmat, rng.range(0, 6));
    }
    hang(LOC.bazar[0] + 4, LOC.bazar[1] - 16, kmat, 0.1);
  }

  private kissaLanterns(): void {
    const glass = new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffa640, emissiveIntensity: 2.2, transparent: true, opacity: 0.85 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8a1c1c, roughness: 0.5, metalness: 0.6 });
    kissaSpots().forEach((p, i) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.12, 10), metal);
      const gl = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), glass);
      gl.scale.y = 1.4;
      gl.position.y = 0.25;
      const top = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 10), metal);
      top.position.y = 0.48;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 5, 12), metal);
      ring.position.y = 0.6;
      g.add(base, gl, top, ring);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowSprite(), color: 0xffb050, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      sp.scale.setScalar(1.6);
      sp.position.y = 0.3;
      g.add(sp);
      g.userData.glow = sp;
      mergeStatic(g, [sp]);
      g.position.set(p[0], heightAt(p[0], p[1]) + 0.05, p[1]);
      this.root.add(g);
      this.lanterns.push({ pos: p, mesh: g, id: `kissa${i}`, collected: false });
    });
  }

  private boatsOnRiver(): void {
    for (let i = 0; i < 6; i++) {
      const g = Bd.boatGeometry();
      const z = -200 + i * 70;
      g.position.set(riverX(z) + (i % 2 ? 5 : -5), -0.7, z);
      this.root.add(g);
      this.boats.push({ g, z, speed: 0.8 + (i % 3) * 0.4, dir: i % 2 ? 1 : -1 });
    }
  }

  private makeGoat(): THREE.Group {
    const g = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0x2a2420, roughness: 1 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.5, 4, 8), fur);
    body.rotation.z = Math.PI / 2;
    body.position.y = 0.55;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), fur);
    head.position.set(0.45, 0.75, 0);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.15, 5), new THREE.MeshStandardMaterial({ color: 0xd8c8a8 }));
    horn.position.set(0.45, 0.9, 0);
    g.add(body, head, horn);
    for (const [x, z] of [[0.25, 0.12], [0.25, -0.12], [-0.25, 0.12], [-0.25, -0.12]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 5), fur);
      l.position.set(x, 0.2, z);
      g.add(l);
    }
    g.traverse((m) => ((m as THREE.Mesh).castShadow = true));
    return g;
  }

  // ───────── dynamic state ─────────
  setSeason(s: Season, wet: number): void {
    this.env.season = s;
    this.terrain.setSeason(s, wet);
    this.paddy.setSeason(s);
    this.grass.setSeason(s);
  }

  showPoster(ward: number): void {
    const p = this.posters.get(ward);
    if (p) {
      p.userData.on = true;
      p.visible = true;
    }
  }

  build(project: string): void {
    if (project.startsWith('site_')) {
      const s = this.sites.get(project.slice(5));
      if (s) s.visible = true;
      return;
    }
    const site = this.sites.get(project);
    if (site) site.visible = false;
    if (project === 'bridge') {
      this.bridgeBamboo.visible = false;
      this.bridgeConcrete.visible = true;
    }
    if (project === 'road') this.paved.visible = true;
    if (project === 'roadCheap') {
      this.paved.visible = true;
      this.potholes.visible = true;
    }
    if (project === 'school') {
      this.schoolRoofOld.visible = false;
      this.schoolRoofNew.visible = true;
    }
    if (project === 'tubewell') this.newWells.visible = true;
  }

  isBuilt(project: string): boolean {
    if (project === 'bridge') return this.bridgeConcrete.visible;
    return false;
  }

  private lightTimer = 0;
  update(dt: number, time: number, focus: THREE.Vector3, camPos: THREE.Vector3, flood: number, camDir?: THREE.Vector3): void {
    this.env.update(dt, focus, camPos, camDir);
    this.water.update(dt, flood, this.env.rain, this.renderer ?? undefined);
    // ground gets darker and glossier with rain or mud
    this.wetNow += (Math.max(this.mudLevel * 0.85, this.env.rain) - this.wetNow) * Math.min(1, dt * 0.5);
    this.terrain.wetU.value = this.wetNow;
    this.mist.update(dt, camPos, this.env.rain);
    this.paddy.update(focus.x, focus.z, time, this.water.floodY());
    this.grass.update(focus.x, focus.z, time, this.water.floodY());
    this.trees.windU.value = time * (1 + this.env.rain);
    if (camDir) this.trees.cull(camPos.x, camPos.z, camDir.x, camDir.z);
    else this.trees.cull(camPos.x, camPos.z, 0, 1, true);
    const night = this.env.night;
    const M = materials();
    M.glow.emissiveIntensity = night * 1.6;
    (this.glowPoints.material as THREE.PointsMaterial).opacity = night * 0.85;
    // flags and posters flutter
    for (const f of this.flags) {
      f.rotation.x = Math.sin(time * 2.3 + f.position.x) * 0.06 * (1 + this.env.rain);
    }
    // nearest practical lights at night
    this.lightTimer -= dt;
    if (this.lightTimer < 0) {
      this.lightTimer = 0.8;
      const sorted = this.lightSpots
        .map((p) => ({ p, d: p.distanceToSquared(focus) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, this.pointLights.length);
      this.pointLights.forEach((l, i) => {
        const s = sorted[i];
        if (s) l.position.copy(s.p).add(new THREE.Vector3(0, 0.3, 0.6));
        l.intensity = s && s.d < 60 * 60 ? night * 6 : 0;
      });
    }
    for (const b of this.boats) {
      b.z += b.speed * b.dir * dt;
      if (b.z > 240) b.dir = -1;
      if (b.z < -240) b.dir = 1;
      if (Math.abs(b.z) < 8) b.z += b.dir * 16; // pass under the bridge
      b.g.position.set(riverX(b.z) + (b.dir > 0 ? 5 : -5), this.water.floodY() > -0.5 ? this.water.floodY() : -0.72, b.z);
      b.g.rotation.y = b.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      b.g.rotation.z = Math.sin(time * 1.3 + b.z) * 0.03;
    }
    for (const l of this.lanterns) {
      if (l.collected) continue;
      l.mesh.visible = (l.pos[0] - focus.x) ** 2 + (l.pos[1] - focus.z) ** 2 < 110 * 110;
      if (l.mesh.visible) (l.mesh.userData.glow as THREE.Sprite).scale.setScalar(1.3 + Math.sin(time * 3 + l.pos[0]) * 0.2 + night);
    }
    for (const g of this.posterGroups) g.visible = g.userData.on !== false && (g.position.x - focus.x) ** 2 + (g.position.z - focus.z) ** 2 < 130 * 130;
  }
}

function signTex(id: string): THREE.Texture {
  const names: Record<string, string> = {
    road: 'পাকা রাস্তা নির্মাণ', roadCheap: 'রাস্তা মেরামত', bridge: 'নতুন সেতু নির্মাণ', tubewell: 'গভীর নলকূপ স্থাপন', school: 'স্কুল ভবন সংস্কার',
  };
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f1c40f';
  g.fillRect(0, 0, 384, 128);
  g.fillStyle = '#111';
  g.font = '700 34px "Hind Siliguri", sans-serif';
  g.textAlign = 'center';
  g.fillText(names[id] ?? id, 192, 56);
  g.font = '500 20px "Hind Siliguri", sans-serif';
  g.fillText('ইউনিয়ন পরিষদ প্রকল্প · কাজ চলছে', 192, 96);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
