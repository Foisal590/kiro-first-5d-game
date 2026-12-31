// Pooled GPU point particles: dust, mud, splashes, impact stars, confetti, smoke, fireflies.
import * as THREE from 'three';

export type PKind = 'dust' | 'mud' | 'splash' | 'star' | 'confetti' | 'smoke' | 'spark' | 'firefly' | 'paper' | 'petal';

interface P {
  x: number; y: number; z: number; vx: number; vy: number; vz: number;
  life: number; max: number; size: number; r: number; g: number; b: number; grav: number; drag: number; kind: PKind;
}

const vert = `
attribute float aSize; attribute vec4 aColor; varying vec4 vColor;
void main(){ vColor = aColor; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * (300.0 / -mv.z); gl_Position = projectionMatrix * mv; }`;
const frag = `
varying vec4 vColor;
void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; float a = smoothstep(0.5, 0.15, d); gl_FragColor = vec4(vColor.rgb, vColor.a * a); }`;

export class Particles {
  private pool: P[] = [];
  private geo: THREE.BufferGeometry;
  private pos: Float32Array;
  private col: Float32Array;
  private size: Float32Array;
  points: THREE.Points;
  constructor(scene: THREE.Scene, private max = 2500) {
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4));
    this.geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  emit(kind: PKind, x: number, y: number, z: number, n = 8, spread = 1): void {
    for (let i = 0; i < n && this.pool.length < this.max; i++) {
      const p: P = { x, y, z, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0.3, r: 1, g: 1, b: 1, grav: 0, drag: 1, kind };
      const rnd = () => (Math.random() - 0.5) * 2;
      switch (kind) {
        case 'dust': p.vx = rnd() * 1.2 * spread; p.vz = rnd() * 1.2 * spread; p.vy = Math.random() * 0.8; p.max = 0.9; p.size = 0.5; p.r = 0.72; p.g = 0.62; p.b = 0.48; p.drag = 2; break;
        case 'mud': p.vx = rnd() * 2 * spread; p.vz = rnd() * 2 * spread; p.vy = 1.5 + Math.random() * 2.5; p.max = 0.7; p.size = 0.16; p.r = 0.33; p.g = 0.24; p.b = 0.14; p.grav = 12; break;
        case 'splash': p.vx = rnd() * 1.8 * spread; p.vz = rnd() * 1.8 * spread; p.vy = 2 + Math.random() * 2.5; p.max = 0.6; p.size = 0.15; p.r = 0.75; p.g = 0.85; p.b = 0.9; p.grav = 12; break;
        case 'star': p.vx = rnd() * 3; p.vz = rnd() * 3; p.vy = 1 + Math.random() * 2.5; p.max = 0.5; p.size = 0.28; p.r = 1; p.g = 0.85; p.b = 0.25; p.grav = 4; p.drag = 3; break;
        case 'spark': p.vx = rnd() * 5; p.vz = rnd() * 5; p.vy = Math.random() * 3; p.max = 0.25; p.size = 0.12; p.r = 1; p.g = 1; p.b = 0.8; p.drag = 5; break;
        case 'confetti': { p.vx = rnd() * 3; p.vz = rnd() * 3; p.vy = 4 + Math.random() * 4; p.max = 3; p.size = 0.18; const c = [[0.9, 0.2, 0.25], [0.15, 0.6, 0.35], [1, 0.82, 0.2], [0.25, 0.5, 0.95], [1, 1, 1]][Math.floor(Math.random() * 5)]; [p.r, p.g, p.b] = c; p.grav = 3; p.drag = 1.2; break; }
        case 'petal': p.vx = rnd() * 2; p.vz = rnd() * 2; p.vy = 3 + Math.random() * 3; p.max = 3; p.size = 0.16; p.r = 1; p.g = 0.55 + Math.random() * 0.3; p.b = 0.1; p.grav = 2; p.drag = 1.4; break;
        case 'smoke': p.vx = rnd() * 0.2; p.vz = rnd() * 0.2; p.vy = 0.5 + Math.random() * 0.4; p.max = 3.5; p.size = 0.6; p.r = p.g = p.b = 0.85; p.drag = 0.2; break;
        case 'firefly': p.vx = rnd() * 0.3; p.vz = rnd() * 0.3; p.vy = rnd() * 0.2; p.max = 4; p.size = 0.12; p.r = 0.8; p.g = 1; p.b = 0.3; p.drag = 0; break;
        case 'paper': p.vx = rnd() * 1.5; p.vz = rnd() * 1.5; p.vy = 1 + Math.random(); p.max = 1.5; p.size = 0.2; p.r = p.g = p.b = 0.97; p.grav = 2; p.drag = 1.5; break;
      }
      p.x += rnd() * 0.2 * spread;
      p.z += rnd() * 0.2 * spread;
      this.pool.push(p);
    }
  }

  update(dt: number): void {
    const pool = this.pool;
    let w = 0;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      p.life += dt;
      if (p.life >= p.max) continue;
      p.vy -= p.grav * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vz *= d;
      if (p.kind === 'confetti' || p.kind === 'petal') p.vx += Math.sin(p.life * 6 + i) * dt * 2;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      pool[w++] = p;
    }
    pool.length = w;
    for (let i = 0; i < w; i++) {
      const p = pool[i];
      const t = p.life / p.max;
      this.pos[i * 3] = p.x;
      this.pos[i * 3 + 1] = p.y;
      this.pos[i * 3 + 2] = p.z;
      this.col[i * 4] = p.r;
      this.col[i * 4 + 1] = p.g;
      this.col[i * 4 + 2] = p.b;
      const fade = p.kind === 'firefly' ? Math.sin(t * Math.PI) * (0.6 + 0.4 * Math.sin(p.life * 9)) : p.kind === 'smoke' ? (1 - t) * 0.35 : 1 - t * t;
      this.col[i * 4 + 3] = fade;
      this.size[i] = p.size * (p.kind === 'smoke' || p.kind === 'dust' ? 1 + t * 2.5 : 1);
    }
    this.geo.setDrawRange(0, w);
    (this.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
    (this.geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
  }

  get count(): number {
    return this.pool.length;
  }
}
