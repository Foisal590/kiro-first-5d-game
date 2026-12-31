// Third-person follow camera with cinematic shots, GTA-style switch flight and trauma shake.
import * as THREE from 'three';
import { groundAt, waterSurface } from '../world/height';

export class CameraRig {
  cam: THREE.PerspectiveCamera;
  yaw = Math.PI;
  pitch = 0.32;
  dist = 6;
  distTarget = 6;
  trauma = 0;
  private shakeT = 0;
  fovKick = 0;
  mode: 'follow' | 'cine' | 'fly' | 'orbit' = 'follow';
  private cinePos = new THREE.Vector3();
  private cineLook = new THREE.Vector3();
  private look = new THREE.Vector3();
  private pos = new THREE.Vector3();
  private fly: { from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; resolve: () => void; look: THREE.Vector3 } | null = null;
  autoT = 0;
  baseFov = 62;
  /** reduced camera motion: no dolly drift, handheld sway or establishing crane */
  calm = false;
  private cineT = 0;
  private crane: { t: number; dur: number; target: THREE.Vector3; yaw: number } | null = null;
  orbitT = 0;

  /** Optional obstruction test (building footprints) so the camera doesn't sit inside houses. */
  blocked: ((x: number, y: number, z: number) => boolean) | null = null;

  constructor(aspect: number) {
    this.cam = new THREE.PerspectiveCamera(this.baseFov, aspect, 0.1, 1200);
  }

  addLook(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = Math.max(-0.25, Math.min(1.2, this.pitch + dy));
    if (dx || dy) this.autoT = 2.5;
  }

  shake(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  cine(pos: THREE.Vector3, look: THREE.Vector3): void {
    this.crane = null;
    if (this.mode !== 'cine' || this.cinePos.distanceToSquared(pos) > 0.25) this.cineT = 0;
    this.mode = 'cine';
    this.cinePos.copy(pos);
    this.cineLook.copy(look);
  }

  /** Establishing crane: starts high and wide over the target, sweeps down and around into the follow camera. */
  establish(target: THREE.Vector3, dur = 3.6): void {
    if (this.calm) return;
    this.crane = { t: 0, dur, target: target.clone(), yaw: this.yaw };
    this.mode = 'cine';
    this.cineT = 0;
  }

  /** Two speakers: over-the-shoulder framing. */
  dialogueShot(a: THREE.Vector3, b: THREE.Vector3 | null, speakerIsA: boolean): void {
    const s = speakerIsA ? a : b ?? a;
    const o = speakerIsA ? b ?? a.clone().add(new THREE.Vector3(0, 0, 3)) : a;
    const dir = s.clone().sub(o).setY(0);
    if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const pos = o.clone().addScaledVector(dir, -1.6).addScaledVector(side, 1.1).setY(o.y + 1.75);
    const look = s.clone().setY(s.y + 1.5);
    this.cine(pos, look);
  }

  orbit(center: THREE.Vector3): void {
    this.mode = 'orbit';
    this.cineLook.copy(center);
  }

  release(): void {
    this.crane = null;
    this.mode = 'follow';
  }

  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();

  flyTo(from: THREE.Vector3, to: THREE.Vector3, dur = 2.4): Promise<void> {
    return new Promise((resolve) => {
      this.crane = null;
      this.mode = 'fly';
      this.fly = { from: from.clone(), to: to.clone(), t: 0, dur, resolve, look: from.clone() };
    });
  }

  update(dt: number, target: THREE.Vector3, heading: number, speed: number, inVehicle: boolean, running: boolean): void {
    const cam = this.cam;
    if (this.mode === 'fly' && this.fly) {
      const f = this.fly;
      f.t += dt / f.dur;
      const t = Math.min(1, f.t);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const p = f.from.clone().lerp(f.to, e);
      p.y += Math.sin(t * Math.PI) * 90 + 3;
      cam.position.copy(p);
      f.look.copy(f.from).lerp(f.to, Math.min(1, e * 1.2));
      cam.lookAt(f.look.x, f.look.y + 1, f.look.z + (t < 0.95 ? 0.01 : 0));
      if (t >= 1) {
        this.fly = null;
        this.mode = 'follow';
        this.pos.copy(cam.position);
        f.resolve();
      }
      this.applyFov(dt, false, 0);
      return;
    }
    if (this.crane) {
      const c = this.crane;
      c.t += dt / c.dur;
      const t = Math.min(1, c.t);
      const e = 1 - Math.pow(1 - t, 3);
      const ang = c.yaw + (1 - e) * 1.4;
      const dist = 6 + (1 - e) * 38;
      const height = 2.4 + (1 - e) * 30;
      cam.position.set(c.target.x + Math.sin(ang) * dist, c.target.y + height, c.target.z + Math.cos(ang) * dist);
      this.look.set(c.target.x, c.target.y + 1.4, c.target.z);
      cam.lookAt(this.look);
      this.pos.copy(cam.position);
      if (t >= 1) {
        this.crane = null;
        this.mode = 'follow';
      }
      this.applyFov(dt, false, 0);
      return;
    }
    if (this.mode === 'cine') {
      if (this.blocked) for (let k = 0; k < 8 && this.blocked(this.cinePos.x, this.cinePos.y, this.cinePos.z); k++) this.cinePos.lerp(this.cineLook, 0.2);
      this.cineT += dt;
      // slow dolly-in toward the subject plus a faint handheld sway: shots breathe instead of freezing
      const want = this.tmpA.copy(this.cinePos);
      if (!this.calm) {
        const dir = this.tmpB.copy(this.cineLook).sub(this.cinePos);
        const len = dir.length();
        if (len > 1.2) want.addScaledVector(dir.normalize(), Math.min(len * 0.18, this.cineT * 0.09));
        want.x += Math.sin(this.cineT * 0.9) * 0.025;
        want.y += Math.sin(this.cineT * 1.3 + 1.1) * 0.018;
      }
      cam.position.lerp(want, 1 - Math.exp(-dt * 3));
      this.look.lerp(this.cineLook, 1 - Math.exp(-dt * 4));
      cam.lookAt(this.look);
      this.applyFov(dt, false, 0);
      return;
    }
    if (this.mode === 'orbit') {
      this.orbitT += dt * 0.12;
      const c = this.cineLook;
      cam.position.set(c.x + Math.cos(this.orbitT) * 60, c.y + 34, c.z + Math.sin(this.orbitT) * 60);
      cam.lookAt(c.x, c.y + 2, c.z);
      return;
    }
    this.distTarget = inVehicle ? 9 : 5.6;
    this.dist += (this.distTarget - this.dist) * Math.min(1, dt * 3);
    // gently swing behind the player when moving and not looking around
    this.autoT -= dt;
    if (this.autoT <= 0 && speed > 1.5) {
      let d = heading + Math.PI - this.yaw;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * (inVehicle ? 2.2 : 0.9));
    }
    const h = inVehicle ? 2.2 : 1.55;
    const look = new THREE.Vector3(target.x, target.y + h, target.z);
    const cp = Math.cos(this.pitch);
    const want = new THREE.Vector3(
      look.x + Math.sin(this.yaw) * cp * this.dist,
      look.y + Math.sin(this.pitch) * this.dist,
      look.z + Math.cos(this.yaw) * cp * this.dist,
    );
    const g = Math.max(groundAt(want.x, want.z), waterSurface(want.x, want.z)) + 0.5;
    if (want.y < g) want.y = g;
    if (this.blocked) {
      // pull in along the boom until the camera is clear of walls and roofs
      for (let k = 0; k < 8 && this.blocked(want.x, want.y, want.z); k++) want.lerp(look, 0.2);
    }
    this.pos.lerp(want, Math.min(1, dt * 10));
    cam.position.copy(this.pos);
    this.look.lerp(look, Math.min(1, dt * 14));
    // trauma shake: smooth (summed sines), quadratic in trauma, decays to rest
    if (this.trauma > 0) {
      this.shakeT += dt * 30;
      const s = this.trauma * this.trauma * (this.calm ? 0.08 : 0.3);
      cam.position.x += s * Math.sin(this.shakeT * 1.7) * 0.6;
      cam.position.y += s * Math.sin(this.shakeT * 2.3 + 1) * 0.5;
      cam.position.z += s * Math.sin(this.shakeT * 1.1 + 2) * 0.4;
      this.trauma = Math.max(0, this.trauma - dt * 1.8);
    }
    cam.lookAt(this.look);
    this.applyFov(dt, running, speed);
  }

  private applyFov(dt: number, running: boolean, speed: number): void {
    const target = this.baseFov + (running ? 6 : 0) + Math.min(10, speed * 0.4) * (running ? 1 : 0.3) + this.fovKick;
    this.fovKick *= Math.max(0, 1 - dt * 4);
    this.cam.fov += (target - this.cam.fov) * Math.min(1, dt * 4);
    this.cam.updateProjectionMatrix();
  }

  /** Forward/right vectors on the ground plane for camera-relative movement. */
  basis(): { fx: number; fz: number; rx: number; rz: number } {
    const fx = -Math.sin(this.yaw);
    const fz = -Math.cos(this.yaw);
    return { fx, fz, rx: -fz, rz: fx };
  }
}
