// Cheap blob contact shadows under characters and vehicles: one instanced quad mesh (one draw call).
import * as THREE from 'three';
import { groundAt } from '../world/height';
import type { Population } from './npcs';

const MAX = 160;

export class ContactShadows {
  private mesh: THREE.InstancedMesh;
  private mat: THREE.MeshBasicMaterial;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grd.addColorStop(0, 'rgba(0,0,0,0.85)');
    grd.addColorStop(0.45, 'rgba(0,0,0,0.5)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c);
    this.mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, this.mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.count = 0;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  setEnabled(on: boolean): void {
    this.mesh.visible = on;
  }

  /** strength 0..1 scales opacity with how much direct light there is (night, overcast, rain). */
  update(pop: Population, camPos: THREE.Vector3, strength: number): void {
    if (!this.mesh.visible) return;
    this.mat.opacity = 0.55 * strength;
    let n = 0;
    const near2 = 45 * 45;
    const put = (x: number, y: number, z: number, w: number, l: number, yaw: number) => {
      if (n >= MAX) return;
      this.p.set(x, y + 0.04, z);
      this.q.setFromAxisAngle(this.up, yaw);
      this.s.set(w, 1, l);
      this.m.compose(this.p, this.q, this.s);
      this.mesh.setMatrixAt(n++, this.m);
    };
    for (const a of pop.all) {
      if (!a.root.visible || a.state === 'vehicle') continue;
      if ((a.x - camPos.x) ** 2 + (a.z - camPos.z) ** 2 > near2) continue;
      put(a.x, a.y, a.z, 1.0, 0.8, a.yaw);
    }
    for (const list of [pop.traffic, pop.parked]) {
      for (const v of list) {
        if (!v.root.visible || (v.x - camPos.x) ** 2 + (v.z - camPos.z) ** 2 > near2) continue;
        put(v.x, groundAt(v.x, v.z), v.z, v.spec.radius * 1.3, v.spec.radius * 2.4, v.yaw);
      }
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
