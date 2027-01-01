// Character controller: locomotion, collision, combat state, simple AI hooks.
import * as THREE from 'three';
import { animate, buildCharacter, type AnimState, type CharSpec, type Pose, type Rig } from './humanoid';
import type { CollisionWorld } from '../world/collide';
import { groundAt, waterSurface, SWIM_DEPTH } from '../world/height';
import type { Vehicle } from './vehicle';

export type Team = 'rahim' | 'kalu' | 'police' | 'neutral';
export type AttackKind = 'punch' | 'push' | 'lathi' | 'kick';

export const ATTACKS: Record<AttackKind, { dur: number; hitAt: number; range: number; arc: number; dmg: number; knock: number; cd: number }> = {
  punch: { dur: 0.32, hitAt: 0.16, range: 1.5, arc: 1.0, dmg: 12, knock: 2.2, cd: 0.38 },
  push: { dur: 0.38, hitAt: 0.18, range: 1.7, arc: 1.2, dmg: 5, knock: 7.5, cd: 0.55 },
  lathi: { dur: 0.55, hitAt: 0.32, range: 2.5, arc: 1.4, dmg: 22, knock: 4.5, cd: 0.85 },
  kick: { dur: 0.4, hitAt: 0.2, range: 1.4, arc: 0.9, dmg: 8, knock: 3, cd: 0.5 },
};

export type AIMode = 'idle' | 'wander' | 'follow' | 'fight' | 'flee' | 'goto' | 'sit' | 'cheer' | 'chase' | 'scripted' | 'queue';

let nextId = 1;

export class Actor {
  id = nextId++;
  rig: Rig;
  anim: AnimState = { pose: 'idle', t: 0, phase: Math.random() * 6, speed: 0, blend: 1 };
  x = 0;
  z = 0;
  y = 0;
  vy = 0;
  yaw = 0;
  vx = 0;
  vz = 0;
  speed = 0;
  hp = 100;
  maxHp = 100;
  team: Team = 'neutral';
  name: string;
  state: 'normal' | 'attack' | 'hit' | 'down' | 'vehicle' | 'scripted' | 'slip' = 'normal';
  stateT = 0;
  attack: AttackKind | null = null;
  attackHit = false;
  cooldown = 0;
  holdPose: Pose | null = null;
  vehicle: Vehicle | null = null;
  radius = 0.35;
  // AI
  ai: AIMode = 'idle';
  target: Actor | null = null;
  goal: THREE.Vector2 | null = null;
  home = new THREE.Vector2();
  aiT = Math.random() * 3;
  telegraph = 0;
  aggression = 1;
  isBoss = false;
  speedMul = 1;
  knockX = 0;
  knockZ = 0;
  flash = 0;
  downTimes = 0;
  talking = 0;
  storyTag = '';
  variant = '';
  lodSkip = 0;
  walkSpeed = 1.7;
  runSpeed = 5.6;
  splash = 0;
  /** in deep water (river / pond / flood): swimming instead of walking */
  swimming = false;
  /** 0..100, spent by sprinting and swimming (player only) */
  stamina = 100;
  /** stamina ran out: no sprint until it recovers */
  winded = false;
  swimSpeed = 1.5;
  swimSprint = 2.6;
  private prevYaw = 0;
  private prevSpeed = 0;

  spec: CharSpec;
  constructor(spec: CharSpec, name: string) {
    this.spec = spec;
    this.rig = buildCharacter(spec);
    this.name = name;
  }

  get root(): THREE.Group {
    return this.rig.root;
  }

  place(x: number, z: number, yaw = this.yaw): void {
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.y = groundAt(x, z);
    this.vx = this.vz = 0;
    this.syncRoot();
  }

  syncRoot(): void {
    this.rig.root.position.set(this.x, this.y, this.z);
    this.rig.root.rotation.y = this.yaw;
  }

  setProp(p: keyof Rig['props'] | null): void {
    for (const k of Object.keys(this.rig.props) as Array<keyof Rig['props']>) this.rig.props[k].visible = k === p;
  }

  get alive(): boolean {
    return this.state !== 'down';
  }

  canAct(): boolean {
    return this.state === 'normal' && this.cooldown <= 0;
  }

  startAttack(kind: AttackKind): boolean {
    if (!this.canAct()) return false;
    this.state = 'attack';
    this.attack = kind;
    this.attackHit = false;
    this.stateT = 0;
    this.anim.pose = kind;
    this.anim.t = 0;
    if (kind === 'lathi') this.setProp('lathi');
    return true;
  }

  takeHit(dmg: number, fromX: number, fromZ: number, knock: number): boolean {
    if (this.state === 'down' || this.state === 'vehicle') return false;
    this.hp -= dmg;
    this.flash = 0.18;
    const dx = this.x - fromX;
    const dz = this.z - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    this.knockX = (dx / l) * knock;
    this.knockZ = (dz / l) * knock;
    this.yaw = Math.atan2(-dx, -dz);
    if (this.hp <= 0) {
      this.hp = 0;
      this.state = 'down';
      this.stateT = 0;
      this.anim.pose = 'down';
      this.anim.t = 0;
      this.downTimes++;
      return true;
    }
    this.state = 'hit';
    this.stateT = 0;
    this.anim.pose = 'hit';
    this.anim.t = 0;
    return false;
  }

  slip(): void {
    if (this.state !== 'normal') return;
    this.state = 'slip';
    this.stateT = 0;
    this.anim.pose = 'down';
    this.anim.t = 0;
  }

  revive(hp = this.maxHp): void {
    this.hp = hp;
    this.state = 'normal';
    this.anim.pose = 'idle';
    this.anim.t = 0;
  }

  /**
   * Locomotion step. (dx,dz) desired world-space direction (length 0..1).
   */
  step(dt: number, dx: number, dz: number, run: boolean, col: CollisionWorld, crouch = false, floodY = -99, canSwim = false): void {
    this.cooldown -= dt;
    this.stateT += dt;
    this.flash = Math.max(0, this.flash - dt);
    this.talking = Math.max(0, this.talking - dt);
    if (this.state === 'vehicle' || this.state === 'scripted') return;

    let mx = dx;
    let mz = dz;
    if (this.state === 'attack') {
      const a = ATTACKS[this.attack!];
      mx *= 0.15;
      mz *= 0.15;
      if (this.stateT >= a.dur) {
        this.state = 'normal';
        this.cooldown = a.cd - a.dur;
        if (this.attack === 'lathi' && this.holdPose !== 'flag') this.setProp(null);
        this.attack = null;
      }
    } else if (this.state === 'hit') {
      mx = mz = 0;
      if (this.stateT > 0.35) this.state = 'normal';
    } else if (this.state === 'down' || this.state === 'slip') {
      mx = mz = 0;
      if (this.state === 'slip' && this.stateT > 1.3) {
        this.state = 'normal';
        this.anim.pose = 'idle';
      }
    }

    const g0 = groundAt(this.x, this.z);
    const surf = canSwim ? waterSurface(this.x, this.z, floodY) : floodY;
    const depth = surf - g0;
    // enter deep water: swim; climb out once the bank is shallow enough to stand
    if (canSwim && this.state !== 'down') this.swimming = this.swimming ? depth > SWIM_DEPTH - 0.2 : depth > SWIM_DEPTH;
    else this.swimming = false;
    const wading = !this.swimming && surf > g0 + 0.15;
    const wadeMul = wading ? Math.max(0.45, 1 - (surf - g0) * 0.5) : 1;
    const targetSpeed = this.swimming
      ? (run ? this.swimSprint : this.swimSpeed) * (this.winded ? 0.6 : 1)
      : (crouch ? 1.1 : run ? this.runSpeed : this.walkSpeed) * this.speedMul * wadeMul;
    const len = Math.hypot(mx, mz);
    const want = len > 0.05 ? targetSpeed * Math.min(1, len) : 0;
    const acc = want > this.speed ? 12 : 16;
    this.speed += Math.sign(want - this.speed) * Math.min(Math.abs(want - this.speed), acc * dt);
    if (len > 0.05 && this.state !== 'down') {
      const targetYaw = Math.atan2(mx, mz);
      let dy = targetYaw - this.yaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this.yaw += dy * Math.min(1, dt * (this.state === 'attack' ? 4 : 12));
    }
    let nx = this.x + Math.sin(this.yaw) * this.speed * dt + this.knockX * dt;
    let nz = this.z + Math.cos(this.yaw) * this.speed * dt + this.knockZ * dt;
    this.knockX *= Math.max(0, 1 - dt * 6);
    this.knockZ *= Math.max(0, 1 - dt * 6);
    if (!canSwim && !col.walkable(nx, nz)) {
      if (col.walkable(nx, this.z)) nz = this.z;
      else if (col.walkable(this.x, nz)) nx = this.x;
      else {
        nx = this.x;
        nz = this.z;
      }
      this.speed *= 0.5;
    }
    const out = { x: nx, z: nz };
    col.resolve(nx, nz, this.radius, out);
    const moved = Math.hypot(out.x - this.x, out.z - this.z);
    this.x = out.x;
    this.z = out.z;
    const g = groundAt(this.x, this.z);
    const realSpeed = dt > 0 ? moved / dt : 0;
    if (this.swimming) {
      // float: torso just under the surface when stroking, head above when treading water
      const surfNow = waterSurface(this.x, this.z, floodY);
      const want = surfNow - (realSpeed > 0.4 ? 0.32 : 1.38);
      this.vy = 0;
      this.y += (want - this.y) * (1 - Math.exp(-dt / 0.25));
      this.y = Math.max(this.y, g);
    } else {
      // simple gravity so jumps/drops look right
      this.vy -= 22 * dt;
      this.y += this.vy * dt;
      if (this.y <= g) {
        this.y = g;
        this.vy = 0;
      }
    }
    // signals for secondary animation: turn rate, acceleration, airborne
    let dyaw = this.yaw - this.prevYaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    this.prevYaw = this.yaw;
    if (dt > 0) {
      this.anim.turn = (this.anim.turn ?? 0) + (dyaw / dt - (this.anim.turn ?? 0)) * Math.min(1, dt * 10);
      this.anim.accel = (this.anim.accel ?? 0) + ((realSpeed - this.prevSpeed) / dt - (this.anim.accel ?? 0)) * Math.min(1, dt * 8);
    }
    this.prevSpeed = realSpeed;
    this.anim.air = this.vy !== 0 && this.y > g + 0.05 ? 1 : 0;
    this.anim.tired = this.winded ? 1 : 0;
    const prevPose = this.anim.pose;
    if (this.state === 'normal') {
      if (this.swimming) this.anim.pose = 'swim';
      else if (this.holdPose) this.anim.pose = this.holdPose;
      else if (crouch) this.anim.pose = 'crouch';
      else this.anim.pose = realSpeed > 0.2 ? 'move' : this.talking > 0 ? 'talk' : 'idle';
    }
    if (this.anim.pose !== prevPose && this.state === 'normal') this.anim.t = 0;
    this.anim.speed = this.state === 'normal' ? realSpeed : 0;
    if (this.anim.speed > 0.5) this.splash += dt * this.anim.speed;
  }

  jump(): void {
    if (this.state === 'normal' && this.vy === 0 && !this.swimming) this.vy = 6.5;
  }

  /** Visual update: animation + material flash. skip = frames to skip for far LOD. */
  render(dt: number, time: number): void {
    animate(this.rig, this.anim, dt, time);
    this.syncRoot();
    const m = this.rig.material;
    m.emissive.setRGB(this.flash * 5, this.flash * 2, this.flash * 1.5);
  }

  distTo(o: { x: number; z: number }): number {
    return Math.hypot(this.x - o.x, this.z - o.z);
  }

  faceTo(o: { x: number; z: number }): void {
    this.yaw = Math.atan2(o.x - this.x, o.z - this.z);
  }
}
