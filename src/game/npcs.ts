// Villagers, story NPCs, crowds, fights, police chase, processions and road traffic.
import * as THREE from 'three';
import { Actor, ATTACKS, type AttackKind, type Team } from '../entities/actor';
import { PRESETS, randomVillager, type CharSpec } from '../entities/humanoid';
import { Vehicle, type VehicleType } from '../entities/vehicle';
import { LOC, ROADS, WARD_HUBS, type V2, distToRoad } from '../data/map';
import { RNG } from '../core/rng';
import type { World } from '../world/world';
import { groundAt, waterSurface } from '../world/height';
import type { CharId } from './state';

export interface PopHooks {
  onHit(att: Actor, vic: Actor, ko: boolean, kind: AttackKind): void;
  player(): Actor;
  mud(x: number, z: number): number;
}

export class Population {
  all: Actor[] = [];
  cast = new Map<CharId, Actor>();
  story = new Map<string, Actor>();
  ambient: Actor[] = [];
  crowd: Actor[] = [];
  fighters: Actor[] = [];
  police: Actor[] = [];
  procession: { leader: Actor; route: V2[]; idx: number; done: boolean; followers: Actor[] } | null = null;
  traffic: Vehicle[] = [];
  parked: Vehicle[] = [];
  private rng = new RNG(404);
  private crowdKind = 'none';
  /** draw-distance scale for people and vehicles (Low 0.65, Medium 0.85, High 1) */
  detail = 1;
  private vShadow = new WeakMap<Vehicle, { on: boolean; meshes: THREE.Mesh[] }>();

  /** Vehicles cast shadows only close to the camera, like people do. */
  private vehicleShadow(v: Vehicle, d2: number): void {
    let e = this.vShadow.get(v);
    if (!e) {
      const meshes: THREE.Mesh[] = [];
      v.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && o.castShadow) meshes.push(o as THREE.Mesh);
      });
      e = { on: true, meshes };
      this.vShadow.set(v, e);
    }
    const on = d2 < 45 * 45;
    if (on === e.on) return;
    e.on = on;
    for (const m of e.meshes) m.castShadow = on;
  }
  chaseCaughtT = 0;

  constructor(private scene: THREE.Scene, private world: World, private hooks: PopHooks, private density: number) {
    for (const id of ['rahim', 'sumon', 'mitu', 'kalu', 'oc', 'murobbi'] as CharId[]) {
      const a = this.add(PRESETS[id], id);
      a.team = id === 'kalu' ? 'kalu' : id === 'oc' ? 'police' : 'rahim';
      a.maxHp = a.hp = id === 'sumon' ? 140 : id === 'kalu' ? 160 : id === 'oc' ? 130 : 100;
      if (id === 'sumon') a.runSpeed = 6.2;
      this.cast.set(id, a);
    }
    const homes: Record<CharId, V2> = {
      rahim: [44, 14], sumon: [36, 8], mitu: [-122, 124], kalu: [150, -54], oc: [26, 98], murobbi: [8, 10],
    };
    for (const [id, p] of Object.entries(homes)) {
      const a = this.cast.get(id as CharId)!;
      a.place(p[0], p[1], Math.PI);
      a.home.set(p[0], p[1]);
    }
    this.spawnAmbient(Math.round(34 * density));
    this.spawnTraffic(density);
  }

  add(spec: CharSpec, name: string): Actor {
    const a = new Actor(spec, name);
    this.scene.add(a.root);
    this.all.push(a);
    return a;
  }

  remove(a: Actor): void {
    this.scene.remove(a.root);
    a.rig.mesh.geometry.dispose();
    a.rig.material.dispose();
    this.all = this.all.filter((o) => o !== a);
  }

  private spawnAmbient(n: number): void {
    const spots: V2[] = [...WARD_HUBS, LOC.chaDokan as V2, LOC.bazar as V2, LOC.mosque as V2, LOC.ghat as V2, LOC.rickshawStand as V2, LOC.upOffice as V2, LOC.field as V2];
    for (let i = 0; i < n; i++) {
      const r = () => this.rng.next();
      const a = this.add(randomVillager(r), 'villager');
      const s = spots[i % spots.length];
      const x = s[0] + this.rng.range(-10, 10);
      const z = s[1] + this.rng.range(-10, 10);
      a.place(x, z, this.rng.range(0, 6));
      a.home.set(s[0], s[1]);
      a.ai = this.rng.chance(0.2) ? 'sit' : 'wander';
      a.walkSpeed = this.rng.range(1.1, 1.6);
      a.radius = 0.3;
      this.ambient.push(a);
    }
  }

  private spawnTraffic(density: number): void {
    const kinds: VehicleType[] = ['rickshaw', 'cycle', 'cng', 'thela', 'gorur', 'bike', 'rickshaw', 'cycle', 'cng', 'rickshaw', 'gorur', 'cycle', 'thela', 'bike'];
    const count = Math.round(kinds.length * Math.max(0.5, density));
    for (let i = 0; i < count; i++) {
      const type = kinds[i % kinds.length];
      const route = ROADS[i % ROADS.length].filter(() => true);
      const v = new Vehicle(type, route[0][0], route[0][1], 0, this.rng.pick([0x2e8b57, 0xc0392b, 0x2a6fdb, 0x111111]));
      v.ai = { route, idx: 1, dir: 1 };
      const t = this.rng.next();
      const a0 = route[0];
      const a1 = route[1];
      v.x = a0[0] + (a1[0] - a0[0]) * t;
      v.z = a0[1] + (a1[1] - a0[1]) * t;
      const driver = this.add(randomVillager(() => this.rng.next() * 0.66 + 0.46), 'driver');
      driver.state = 'vehicle';
      driver.vehicle = v;
      v.driver = driver;
      // passengers on rickshaws and CNGs
      if ((type === 'rickshaw' || type === 'cng') && this.rng.chance(0.6)) {
        const p = this.add(randomVillager(() => this.rng.next()), 'passenger');
        p.state = 'vehicle';
        p.vehicle = v;
        p.storyTag = 'passenger';
      }
      this.scene.add(v.root);
      this.traffic.push(v);
    }
  }

  /** Player-usable parked vehicles at the stand and around the village. */
  park(type: VehicleType, x: number, z: number, yaw: number): Vehicle {
    const v = new Vehicle(type, x, z, yaw);
    this.scene.add(v.root);
    this.parked.push(v);
    v.updateVisual(0, 0, v.spec.water ? waterSurface(x, z) - 0.12 : groundAt(x, z));
    return v;
  }

  setCrowd(kind: string): void {
    if (kind === this.crowdKind) return;
    this.crowdKind = kind;
    for (const a of this.crowd) this.remove(a);
    this.crowd = [];
    const n = Math.round((kind === 'rally' ? 46 : kind === 'bazar' ? 30 : kind === 'kendro' ? 18 : kind === 'michil' ? 22 : kind === 'cha' ? 8 : 0) * Math.max(0.5, this.density));
    for (let i = 0; i < n; i++) {
      const a = this.add(randomVillager(() => this.rng.next()), 'crowd');
      a.radius = 0.28;
      let p: V2 = [0, 0];
      if (kind === 'rally') {
        const row = Math.floor(i / 8);
        p = [LOC.stage[0] - 9 + (i % 8) * 2.4 + this.rng.range(-0.5, 0.5), LOC.stage[1] + 8 + row * 2 + this.rng.range(-0.4, 0.4)];
        a.ai = 'cheer';
        a.target = null;
        if (i % 5 === 0) a.holdPose = 'flag';
      } else if (kind === 'bazar') {
        p = [LOC.bazar[0] + this.rng.range(-14, 14), LOC.bazar[1] + this.rng.range(-8, 14)];
        a.ai = 'wander';
        a.home.set(LOC.bazar[0], LOC.bazar[1] + 2);
      } else if (kind === 'kendro') {
        p = [LOC.kendroLine[0] + 1, LOC.kendroLine[1] + 2 + i * 1.1];
        a.ai = 'queue';
        a.goal = new THREE.Vector2(p[0], p[1]);
      } else if (kind === 'michil') {
        p = [LOC.chaDokan[0] + this.rng.range(-4, 4), LOC.chaDokan[1] + this.rng.range(3, 10)];
        a.ai = 'follow';
        if (i % 3 === 0) a.holdPose = 'flag';
        if (i % 4 === 1) a.holdPose = 'cheer';
      } else if (kind === 'cha') {
        const seats: V2[] = [[8, 9], [9.5, 9], [5, 9.5], [1.5, 2.5], [1.5, 4], [11, 4.5], [11, 6], [6.5, 9.2]];
        p = seats[i % seats.length];
        a.ai = 'sit';
      }
      a.place(p[0], p[1], kind === 'rally' ? Math.PI : this.rng.range(0, 6));
      a.home.set(p[0], p[1]);
      if (a.holdPose === 'flag') a.setProp('flag');
      this.crowd.push(a);
    }
  }

  // ───────── fights ─────────
  spawnFight(at: V2, enemies: number, allies: number, boss: boolean): void {
    this.endFight();
    for (let i = 0; i < enemies; i++) {
      const a = this.add({ ...PRESETS.goon, top: [0x111111, 0x7b241c, 0x34495e][i % 3] }, 'goon');
      const ang = (i / enemies) * Math.PI * 2;
      a.place(at[0] + Math.cos(ang) * 7, at[1] + Math.sin(ang) * 5);
      a.team = 'kalu';
      a.ai = 'fight';
      a.maxHp = a.hp = 55;
      a.aggression = 0.8 + this.rng.next() * 0.4;
      if (i % 2 === 1) a.storyTag = 'lathi';
      this.fighters.push(a);
    }
    if (boss) {
      const k = this.cast.get('kalu')!;
      k.place(at[0] + 8, at[1] + 2);
      k.revive(200);
      k.maxHp = 200;
      k.team = 'kalu';
      k.ai = 'fight';
      k.isBoss = true;
      k.storyTag = 'lathi';
      this.fighters.push(k);
    }
    for (let i = 0; i < allies; i++) {
      const a = this.add({ ...PRESETS.krishok, top: [0x2f6fb0, 0x27ae60, 0xf1c40f][i % 3], gamcha: 0xc0392b }, 'supporter');
      a.place(at[0] - 5 + i, at[1] - 6);
      a.team = 'rahim';
      a.ai = 'fight';
      a.maxHp = a.hp = 70;
      a.storyTag = 'ally';
      this.fighters.push(a);
    }
  }

  enemiesLeft(): number {
    return this.fighters.filter((f) => f.team === 'kalu' && f.alive && f.storyTag !== 'beaten').length;
  }

  endFight(): void {
    for (const f of this.fighters) {
      if (f === this.cast.get('kalu')) {
        f.isBoss = false;
        f.ai = 'idle';
        f.revive();
        f.team = 'kalu';
        continue;
      }
      this.remove(f);
    }
    this.fighters = [];
  }

  // ───────── police ─────────
  startChase(target: Actor): void {
    this.stopChase();
    const oc = this.cast.get('oc')!;
    const ps = [oc, this.add(PRESETS.constable, 'constable'), this.add(PRESETS.constable, 'constable')];
    ps.forEach((p, i) => {
      p.team = 'police';
      p.ai = 'chase';
      p.target = target;
      p.runSpeed = 5.0 + i * 0.15;
      if (p !== oc) p.place(target.x - 20 - i * 3, target.z + 14);
      else p.place(target.x - 18, target.z + 10);
      p.storyTag = p === oc ? '' : 'constable';
      this.police.push(p);
    });
    this.chaseCaughtT = 0;
  }

  stopChase(): void {
    for (const p of this.police) {
      if (p.storyTag === 'constable') this.remove(p);
      else {
        p.ai = 'idle';
        p.target = null;
      }
    }
    this.police = [];
  }

  // ───────── procession ─────────
  startProcession(route: V2[]): void {
    this.stopProcession();
    const leader = this.add({ ...PRESETS.krishok, top: 0xffffff, gamcha: 0x1e8449 }, 'flag');
    leader.place(route[0][0], route[0][1]);
    leader.holdPose = 'flag';
    leader.setProp('flag');
    leader.ai = 'scripted';
    leader.walkSpeed = 1.5;
    const followers = this.crowd.filter((c) => c.ai === 'follow');
    this.procession = { leader, route, idx: 1, done: false, followers };
  }

  stopProcession(): void {
    if (this.procession) this.remove(this.procession.leader);
    this.procession = null;
  }

  // ───────── combat ─────────
  resolveAttack(att: Actor): void {
    if (!att.attack || att.attackHit) return;
    const a = ATTACKS[att.attack];
    if (att.stateT < a.hitAt) return;
    att.attackHit = true;
    const fx = Math.sin(att.yaw);
    const fz = Math.cos(att.yaw);
    for (const v of this.all) {
      if (v === att || !v.alive || v.state === 'vehicle') continue;
      if (att.team !== 'neutral' && v.team === att.team && att !== this.hooks.player()) continue;
      if (att === this.hooks.player() && v.team === 'rahim' && v.storyTag === 'ally') continue;
      const dx = v.x - att.x;
      const dz = v.z - att.z;
      const d = Math.hypot(dx, dz);
      if (d > a.range + v.radius) continue;
      const dot = (dx * fx + dz * fz) / (d || 1);
      if (dot < Math.cos(a.arc / 2) && d > 0.6) continue;
      const dmg = a.dmg * (att.isBoss ? 1.2 : 1) * (att.name === 'sumon' ? 1.25 : 1);
      const ko = v.takeHit(dmg, att.x, att.z, a.knock);
      if (ko && v.storyTag !== 'ally' && v.team === 'kalu' && v !== this.cast.get('kalu')) v.storyTag = 'beaten';
      if (ko && v === this.cast.get('kalu') && v.isBoss) v.storyTag = 'beaten';
      this.hooks.onHit(att, v, ko, att.attack);
    }
  }

  private nearestFoe(a: Actor): Actor | null {
    let best: Actor | null = null;
    let bd = 1e9;
    const pl = this.hooks.player();
    const cands = [...this.fighters, pl];
    for (const o of cands) {
      if (o === a || !o.alive || o.team === a.team || o.team === 'neutral' || o.state === 'vehicle') continue;
      if (a.team === 'kalu' && o.team !== 'rahim') continue;
      const d = a.distTo(o);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  update(dt: number, time: number, player: Actor, camPos: THREE.Vector3): void {
    const col = this.world.col;
    const floodY = this.world.water.floodY();
    for (const a of this.all) {
      if (a === player) continue;
      if (a.state === 'vehicle') continue;
      if (a.ai === 'scripted') continue;
      let dx = 0;
      let dz = 0;
      let run = false;
      a.aiT -= dt;
      a.speedMul = 1 - this.hooks.mud(a.x, a.z) * 0.3;
      switch (a.ai) {
        case 'wander': {
          if (!a.goal || a.aiT < 0 || a.distTo({ x: a.goal.x, z: a.goal.y }) < 1) {
            a.aiT = 4 + Math.random() * 6;
            a.goal = Math.random() < 0.3 ? null : new THREE.Vector2(a.home.x + (Math.random() - 0.5) * 24, a.home.y + (Math.random() - 0.5) * 24);
          }
          if (a.goal) {
            dx = a.goal.x - a.x;
            dz = a.goal.y - a.z;
            const l = Math.hypot(dx, dz);
            dx /= l || 1;
            dz /= l || 1;
          }
          // flee from fights nearby
          const pd = a.distTo(player);
          if (player.state === 'attack' && pd < 6) {
            dx = (a.x - player.x) / pd;
            dz = (a.z - player.z) / pd;
            run = true;
          } else if (pd < 4 && player.speed < 0.5) {
            a.faceTo(player);
            dx = dz = 0;
            if (a.aiT > 3.5 && Math.random() < 0.01) a.anim.pose = 'wave';
          }
          break;
        }
        case 'sit':
          a.holdPose = 'sit';
          break;
        case 'cheer':
          a.holdPose = a.holdPose === 'flag' ? 'flag' : 'cheer';
          a.faceTo({ x: LOC.stage[0], z: LOC.stage[1] });
          break;
        case 'queue':
          if (a.goal) {
            dx = a.goal.x - a.x;
            dz = a.goal.y - a.z;
            const l = Math.hypot(dx, dz);
            if (l < 0.3) {
              dx = dz = 0;
              a.yaw = Math.PI;
            } else {
              dx /= l;
              dz /= l;
            }
          }
          break;
        case 'follow': {
          const lead = this.procession?.leader ?? (a.target ?? player);
          const d = a.distTo(lead);
          if (d > 3 + (a.id % 5)) {
            dx = (lead.x - a.x) / d;
            dz = (lead.z - a.z) / d;
            run = d > 10;
            // spread sideways
            dx += Math.sin(a.id * 1.7) * 0.3;
            dz += Math.cos(a.id * 1.3) * 0.3;
          }
          break;
        }
        case 'fight': {
          if (!a.alive) break;
          const foe = this.nearestFoe(a);
          if (!foe) break;
          const d = a.distTo(foe);
          if (a.telegraph > 0) {
            a.telegraph -= dt;
            a.faceTo(foe);
            if (a.telegraph <= 0) {
              const kind: AttackKind = a.storyTag === 'lathi' || a.isBoss ? (Math.random() < 0.6 ? 'lathi' : 'punch') : Math.random() < 0.7 ? 'punch' : 'push';
              a.startAttack(kind);
            }
          } else if (d > 1.4) {
            dx = (foe.x - a.x) / d;
            dz = (foe.z - a.z) / d;
            run = d > 4;
            // circle a little
            const side = Math.sin(time * 0.7 + a.id) * 0.5;
            dx += -dz * side;
            dz += dx * side;
          } else if (a.canAct() && a.aiT < 0) {
            a.aiT = (0.9 + Math.random() * 1.1) / a.aggression;
            a.telegraph = a.isBoss ? 0.45 : 0.32;
          }
          break;
        }
        case 'chase': {
          const t = a.target;
          if (!t) break;
          const d = a.distTo(t);
          dx = (t.x - a.x) / (d || 1);
          dz = (t.z - a.z) / (d || 1);
          run = true;
          if (d < 1.4) this.chaseCaughtT += dt / this.police.length;
          break;
        }
        case 'idle':
        case 'goto':
        default:
          if (a.goal && a.ai === 'goto') {
            dx = a.goal.x - a.x;
            dz = a.goal.y - a.z;
            const l = Math.hypot(dx, dz);
            if (l < 0.6) {
              dx = dz = 0;
              a.goal = null;
              a.ai = 'idle';
            } else {
              dx /= l;
              dz /= l;
            }
          }
          break;
      }
      // KO'd fighters get up later (allies) or crawl away (goons)
      if (a.state === 'down' && a.stateT > 6) {
        if (a.storyTag === 'ally') a.revive(40);
        else if (a.storyTag === 'beaten' && a !== this.cast.get('kalu')) {
          a.revive(1);
          a.ai = 'flee';
          a.team = 'neutral';
        } else if (a.ai !== 'fight') a.revive();
      }
      if (a.ai === 'flee') {
        const d = a.distTo(player) || 1;
        dx = (a.x - player.x) / d;
        dz = (a.z - player.z) / d;
        run = true;
        if (d > 60 && this.fighters.includes(a)) a.root.visible = false;
      }
      // keep apart from other actors (cheap local separation)
      a.step(dt, dx, dz, run, col, false, floodY);
      this.resolveAttack(a);
    }
    this.separate(player);
    // procession leader walks the route and waits for the player
    const pr = this.procession;
    if (pr && !pr.done) {
      const L = pr.leader;
      const tgt = pr.route[pr.idx];
      const d = Math.hypot(tgt[0] - L.x, tgt[1] - L.z);
      const pd = L.distTo(player);
      if (d < 1.2) {
        pr.idx++;
        if (pr.idx >= pr.route.length) pr.done = true;
      } else if (pd < 14) L.step(dt, (tgt[0] - L.x) / d, (tgt[1] - L.z) / d, false, col, false, floodY);
      else L.step(dt, 0, 0, false, col);
      L.holdPose = 'flag';
    }
    this.updateTraffic(dt, time, player);
    const vr = 140 * this.detail;
    for (const v of this.parked) {
      const vd2 = (v.x - camPos.x) ** 2 + (v.z - camPos.z) ** 2;
      v.root.visible = vd2 < vr * vr || v.driver === player;
      this.vehicleShadow(v, vd2);
      if (v.spec.water && v.root.visible && v.driver !== player) {
        v.speed *= Math.max(0, 1 - dt * 0.5);
        v.updateVisual(dt, time, waterSurface(v.x, v.z) - 0.12);
      }
    }
    // render with distance LOD
    const ar = 160 * this.detail;
    for (const a of this.all) {
      if (a.state === 'vehicle' && a.vehicle) {
        const v = a.vehicle;
        const isPass = a.storyTag === 'passenger' || (a !== v.driver && v.driver !== null);
        const sp = v.spec;
        const s = Math.sin(v.yaw);
        const c = Math.cos(v.yaw);
        const lz = isPass ? (v.type === 'cng' ? -0.6 : -0.4) : sp.seatZ;
        const ly = isPass ? (v.type === 'rickshaw' ? 0.55 : 0.45) : sp.seatY;
        a.x = v.x + s * lz;
        a.z = v.z + c * lz;
        a.y = v.y + ly;
        a.yaw = v.yaw;
        a.anim.pose = isPass ? 'sit' : sp.pose;
        a.anim.speed = v.speed;
        if (sp.pose === 'carry') a.y = v.y;
        if (v.type === 'gorur' && !isPass) a.anim.pose = 'sit';
      }
      const d2 = (a.x - camPos.x) ** 2 + (a.z - camPos.z) ** 2;
      a.root.visible = (d2 < ar * ar || a === player) && (a.root.visible || !(a.ai === 'flee' && d2 > 3600));
      if (!a.root.visible) continue;
      a.lodSkip++;
      const skip = d2 > 70 * 70 ? 4 : d2 > 35 * 35 ? 2 : 1;
      if (a.lodSkip % skip === 0) a.render(dt * skip, time);
      else a.syncRoot();
      a.rig.mesh.castShadow = d2 < 50 * 50;
    }
  }

  private separate(player: Actor): void {
    const list = this.all;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.state === 'vehicle' || !a.root.visible) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.state === 'vehicle') continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const m = a.radius + b.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < m * m && d2 > 1e-6) {
          const d = Math.sqrt(d2);
          const push = (m - d) * 0.5;
          const nx = dx / d;
          const nz = dz / d;
          const wa = a === player ? 0.2 : 1;
          const wb = b === player ? 0.2 : 1;
          a.x -= nx * push * wa;
          a.z -= nz * push * wa;
          b.x += nx * push * wb;
          b.z += nz * push * wb;
        }
      }
    }
  }

  private updateTraffic(dt: number, time: number, player: Actor): void {
    for (const v of this.traffic) {
      const ai = v.ai!;
      const tgt = ai.route[ai.idx];
      const dx = tgt[0] - v.x;
      const dz = tgt[1] - v.z;
      const d = Math.hypot(dx, dz);
      if (d < 2) {
        ai.idx += ai.dir;
        if (ai.idx >= ai.route.length || ai.idx < 0) {
          ai.dir *= -1;
          ai.idx += ai.dir * 2;
        }
        continue;
      }
      const want = Math.atan2(dx, dz);
      let dy = want - v.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      v.yaw += Math.sign(dy) * Math.min(Math.abs(dy), v.spec.turn * 0.6 * dt);
      // keep left (Bangladesh drives on the left): offset target laterally
      const mud = this.hooks.mud(v.x, v.z);
      let target = v.spec.maxSpeed * 0.55 * (1 - mud * 0.5);
      const pdx = player.x - v.x;
      const pdz = player.z - v.z;
      const ahead = pdx * Math.sin(v.yaw) + pdz * Math.cos(v.yaw);
      const lat = Math.abs(pdx * Math.cos(v.yaw) - pdz * Math.sin(v.yaw));
      if (ahead > 0 && ahead < 6 && lat < 1.8) {
        target = 0;
        if (Math.random() < dt * 0.8) v.wobble = 1; // honk handled by game via flag
        v.stuckCharge = 1;
      }
      // traffic also gets stuck in borsha mud now and then
      if (v.stuck > 0) {
        v.stuck -= dt;
        target = 0;
      } else if (mud > 0.6 && (v.type === 'rickshaw' || v.type === 'thela' || v.type === 'gorur') && Math.random() < dt * 0.03) v.stuck = 2 + Math.random() * 2;
      v.speed += (target - v.speed) * Math.min(1, dt * 1.5);
      v.x += Math.sin(v.yaw) * v.speed * dt;
      v.z += Math.cos(v.yaw) * v.speed * dt;
      v.wobble = Math.max(mud * 0.6, v.wobble - dt);
      v.updateVisual(dt, time, groundAt(v.x, v.z));
      const td2 = (v.x - player.x) ** 2 + (v.z - player.z) ** 2;
      const tr = 170 * this.detail;
      v.root.visible = td2 < tr * tr;
      this.vehicleShadow(v, td2);
    }
  }

  /** Spawn or move a story NPC (by speaker id) to a spot. */
  placeStory(id: string, at: V2, variant = ''): Actor {
    const castId = id as CharId;
    let a: Actor | undefined = this.cast.get(castId);
    if (!a) {
      const key = variant ? `${id}:${at[0]},${at[1]}` : id;
      a = this.story.get(key);
      if (!a) {
        const spec = PRESETS[id] ?? randomVillager(() => this.rng.next());
        a = this.add(spec, id);
        this.story.set(key, a);
      }
    }
    if (a.state === 'vehicle') a.state = 'normal';
    a.revive(a.maxHp);
    a.place(at[0], at[1], a.yaw);
    a.ai = 'idle';
    a.variant = variant;
    a.holdPose = variant === 'phone' ? 'phone' : null;
    a.setProp(variant === 'phone' ? 'phone' : null);
    a.root.visible = true;
    return a;
  }

  clearStory(): void {
    for (const [, a] of this.story) this.remove(a);
    this.story.clear();
  }

  mudAt(x: number, z: number): number {
    return this.hooks.mud(x, z);
  }

  roadNear(x: number, z: number): boolean {
    return distToRoad(x, z) < 3.5;
  }

  dots(): { x: number; z: number; color: string; size?: number }[] {
    const out: { x: number; z: number; color: string; size?: number }[] = [];
    for (const f of this.fighters) if (f.alive && f.team === 'kalu') out.push({ x: f.x, z: f.z, color: '#e63946', size: 4 });
    for (const p of this.police) out.push({ x: p.x, z: p.z, color: '#3a86ff', size: 4 });
    return out;
  }
}

export type { Team };
