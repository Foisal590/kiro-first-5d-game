// Day-night cycle, sky dome, sun/moon lighting, fog, rain and lightning.
import * as THREE from 'three';
import { mergeGeometries as mergeBufferGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Season } from '../game/state';
import type { QualityProfile } from './world';
import { heightAt } from './height';
import { RIVER_HALF_WIDTH, riverX } from '../data/map';
import { WATER_LEVEL } from './height';

const skyVert = `
varying vec3 vDir;
void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`;
const skyFrag = `
uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunCol; uniform float uNight; uniform float uTime; uniform float uCloud; uniform vec3 uMoon;
varying vec3 vDir;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ float s=0.0,a=0.5; for(int i=0;i<5;i++){ s+=a*n(p); p*=2.03; a*=0.5;} return s; }
void main(){
  vec3 d = normalize(vDir);
  float y = max(d.y, -0.1);
  vec3 col = mix(uHorizon, uZenith, pow(clamp(y,0.0,1.0), 0.55));
  float sd = max(dot(d, uSun), 0.0);
  col += uSunCol * (pow(sd, 900.0) * 18.0 + pow(sd, 12.0) * 0.45 + pow(sd, 3.0) * 0.12) * (1.0 - uNight*0.9);
  // clouds
  vec2 cp = d.xz / max(0.08, d.y) * 0.9 + vec2(uTime*0.004, uTime*0.002);
  float c = smoothstep(0.55 - uCloud*0.35, 0.95, fbm(cp));
  vec3 cloudCol = mix(vec3(1.0), uSunCol, 0.35) * (1.0 - uNight*0.85) + uHorizon*0.15;
  cloudCol = mix(cloudCol, vec3(0.35,0.37,0.4), uCloud*0.7);
  col = mix(col, cloudCol, c * smoothstep(0.0, 0.18, d.y) * 0.85);
  // stars and moon
  if (uNight > 0.01) {
    vec2 sp = d.xz / max(0.05, d.y + 0.3) * 120.0;
    float st = step(0.996, h(floor(sp))) * smoothstep(0.0, 0.3, d.y) * (1.0 - c);
    col += vec3(st) * uNight * (0.6 + 0.4*sin(uTime*3.0 + h(floor(sp))*20.0));
    float md = max(dot(d, uMoon), 0.0);
    col += vec3(0.9,0.92,1.0) * (smoothstep(0.9996, 0.9998, md) * 2.0 + pow(md, 60.0) * 0.15) * uNight;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

interface Palette {
  zenith: THREE.Color;
  horizon: THREE.Color;
  sun: THREE.Color;
  intensity: number;
  hemi: number;
  night: number;
}

const tmp = new THREE.Color();

export class Environment {
  sky: THREE.Mesh;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  fog: THREE.FogExp2;
  uniforms: Record<string, { value: unknown }>;
  hour = 8;
  rain = 0;
  rainTarget = 0;
  fogAmount = 0.15;
  fogTarget = 0.15;
  season: Season = 'hemonto';
  night = 0;
  lightning = 0;
  private rainFar: THREE.InstancedMesh;
  private rainNear: THREE.InstancedMesh;
  private farOff: Float32Array;
  private nearOff: Float32Array;
  private farCount: number;
  private nearCount: number;
  /** wind-driven slant of the falling rain: horizontal metres per metre of fall */
  wind = new THREE.Vector2(0.16, 0.06);
  private rings: THREE.InstancedMesh | null = null;
  private ringState: Float32Array = new Float32Array(0);
  private ringCount = 0;
  private flashT = 0;
  onThunder: (() => void) | null = null;
  sunDir = new THREE.Vector3();
  exposure = 1;

  /** 0..1 how directly the camera faces a visible sun (drives sun shafts and fog tint) */
  sunFacing = 0;
  private shadowRange = 55;
  private shadowTexel = 0.1;
  private fogSunTint = 0;
  private readonly tmpRight = new THREE.Vector3();
  private readonly tmpUp = new THREE.Vector3();
  private readonly tmpFocus = new THREE.Vector3();
  private readonly tmpCamDir = new THREE.Vector3();
  private readonly tmpRainDir = new THREE.Vector3();
  private readonly tmpRainQ = new THREE.Quaternion();
  private readonly tmpQ0 = new THREE.Quaternion();
  private readonly tmpM = new THREE.Matrix4();
  private readonly tmpS = new THREE.Vector3();
  private readonly tmpV = new THREE.Vector3();
  private readonly tmpC = new THREE.Color();

  constructor(scene: THREE.Scene, q: QualityProfile, maxTex: number) {
    const rainCount = q.rain;
    this.uniforms = {
      uSun: { value: new THREE.Vector3(0, 1, 0) },
      uMoon: { value: new THREE.Vector3(0, 1, 0) },
      uZenith: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uSunCol: { value: new THREE.Color() },
      uNight: { value: 0 },
      uTime: { value: 0 },
      uCloud: { value: 0.2 },
    };
    const mat = new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: this.uniforms, side: THREE.BackSide, depthWrite: false, fog: false });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
    this.sky.renderOrder = -1;
    this.sky.frustumCulled = false;
    scene.add(this.sky);

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 260;
    this.setProfile(q, maxTex);
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x5a4a30, 1.0);
    scene.add(this.hemi);
    this.fog = new THREE.FogExp2(0xcfd8e0, 0.004);
    scene.fog = this.fog;

    // rain: a far layer (thin, fogged) and a near layer (longer, brighter) of crossed gradient quads, slanted by the wind
    this.farCount = Math.floor(rainCount * 0.62);
    this.nearCount = Math.max(1, rainCount - this.farCount);
    const grad = document.createElement('canvas');
    grad.width = 4;
    grad.height = 64;
    const gg = grad.getContext('2d')!;
    const lg = gg.createLinearGradient(0, 0, 0, 64);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.7, 'rgba(255,255,255,0.55)');
    lg.addColorStop(1, 'rgba(255,255,255,1)');
    gg.fillStyle = lg;
    gg.fillRect(0, 0, 4, 64);
    const streakTex = new THREE.CanvasTexture(grad);
    streakTex.colorSpace = THREE.SRGBColorSpace;
    const crossed = (w: number, h: number) => {
      const a = new THREE.PlaneGeometry(w, h);
      const b = new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2);
      return mergeBufferGeometries([a, b]);
    };
    const farMat = new THREE.MeshBasicMaterial({ map: streakTex, color: 0xb8c6d4, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
    const nearMat = new THREE.MeshBasicMaterial({ map: streakTex, color: 0xe6eef6, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.rainFar = new THREE.InstancedMesh(crossed(0.022, 1.0), farMat, this.farCount);
    this.rainNear = new THREE.InstancedMesh(crossed(0.022, 1.4), nearMat, this.nearCount);
    this.farOff = new Float32Array(this.farCount * 4);
    this.nearOff = new Float32Array(this.nearCount * 4);
    for (let i = 0; i < this.farCount; i++) {
      this.farOff[i * 4] = Math.random() * 60 - 30;
      this.farOff[i * 4 + 1] = Math.random() * 30;
      this.farOff[i * 4 + 2] = Math.random() * 60 - 30;
      this.farOff[i * 4 + 3] = 17 + Math.random() * 7;
    }
    for (let i = 0; i < this.nearCount; i++) {
      this.nearOff[i * 4] = Math.random() * 20 - 10;
      this.nearOff[i * 4 + 1] = Math.random() * 14;
      this.nearOff[i * 4 + 2] = Math.random() * 20 - 10;
      this.nearOff[i * 4 + 3] = 22 + Math.random() * 8;
    }
    for (const m of [this.rainFar, this.rainNear]) {
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
    }

    // splash rings on the ground near the player (instanced, count by preset)
    if (q.rainSplash) {
      this.ringCount = q.name === 'high' ? 120 : 56;
      const ringGeo = new THREE.RingGeometry(0.62, 1, 14).rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      this.rings = new THREE.InstancedMesh(ringGeo, ringMat, this.ringCount);
      this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.ringCount * 3), 3);
      this.rings.frustumCulled = false;
      this.rings.visible = false;
      this.ringState = new Float32Array(this.ringCount * 4); // x, z, age, rate
      for (let i = 0; i < this.ringCount; i++) {
        this.ringState[i * 4 + 2] = Math.random();
        this.ringState[i * 4 + 3] = 1.6 + Math.random() * 1.2;
        this.ringState[i * 4] = 1e9;
      }
      scene.add(this.rings);
    }
  }

  /** Applies the preset's shadow size and frustum. Safe to call at runtime. */
  setProfile(q: QualityProfile, maxTex: number): void {
    const size = q.shadow > 0 ? Math.min(q.shadow, maxTex >= 8192 ? 4096 : maxTex >= 4096 ? 2048 : 1024) : 0;
    this.setShadowSize(size, q.shadowRange);
  }

  setShadowSize(n: number, range = this.shadowRange): void {
    this.sun.castShadow = n > 0;
    this.shadowRange = range;
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -range;
    sc.right = sc.top = range;
    sc.updateProjectionMatrix();
    if (n > 0) {
      // texel-sized normal bias: no acne on slopes, little peter-panning on thin props
      this.shadowTexel = (2 * range) / n;
      this.sun.shadow.bias = -0.00015;
      this.sun.shadow.normalBias = THREE.MathUtils.clamp(this.shadowTexel * 1.8, 0.03, 0.14);
      if (this.sun.shadow.mapSize.x !== n) {
        this.sun.shadow.mapSize.set(n, n);
        this.sun.shadow.map?.dispose();
        this.sun.shadow.map = null as unknown as THREE.WebGLRenderTarget;
      }
    }
  }

  private palette(h: number): Palette {
    // key-frames through the day; golden hour around 6-7 and 17-18
    const keys: [number, number, number, number, number, number][] = [
      // hour, zenith, horizon, sun colour, intensity, hemi
      [0, 0x05070f, 0x121a2c, 0x8899cc, 0.25, 0.25],
      [4.8, 0x0a1020, 0x1d2438, 0x8899cc, 0.2, 0.25],
      [5.8, 0x2b3a66, 0xee8a55, 0xff7e3c, 1.0, 0.5],
      [6.4, 0x3d5a9a, 0xf6ad6c, 0xffa95c, 1.7, 0.7],
      [7.2, 0x4f7fc0, 0xf2c48a, 0xffc884, 2.4, 0.88],
      [9.0, 0x3d7ad0, 0xbcd7ee, 0xfff1d6, 3.0, 1.0],
      [13.0, 0x2f6ed0, 0xc6ddf0, 0xffffff, 3.3, 1.05],
      [15.8, 0x3f78c8, 0xe0d2b0, 0xffe2b0, 2.9, 0.97],
      [16.8, 0x46629f, 0xf2b46c, 0xffb264, 2.4, 0.82],
      [17.6, 0x4a5688, 0xf59a55, 0xff8a42, 1.8, 0.7],
      [18.3, 0x2a2f5a, 0xd05a3c, 0xff5e32, 0.8, 0.5],
      [19.3, 0x0b1022, 0x2a2440, 0x8899cc, 0.25, 0.3],
      [24, 0x05070f, 0x121a2c, 0x8899cc, 0.25, 0.25],
    ];
    let i = 0;
    while (i < keys.length - 2 && keys[i + 1][0] <= h) i++;
    const a = keys[i];
    const b = keys[i + 1];
    const t = (h - a[0]) / Math.max(0.001, b[0] - a[0]);
    const lerpC = (x: number, y: number) => new THREE.Color(x).lerp(tmp.set(y), t);
    const night = h < 5.5 || h > 19 ? 1 : h < 6.5 ? 1 - (h - 5.5) : h > 18 ? h - 18 : 0;
    return {
      zenith: lerpC(a[1], b[1]),
      horizon: lerpC(a[2], b[2]),
      sun: lerpC(a[3], b[3]),
      intensity: a[4] + (b[4] - a[4]) * t,
      hemi: a[5] + (b[5] - a[5]) * t,
      night: Math.min(1, Math.max(0, night)),
    };
  }

  update(dt: number, focus: THREE.Vector3, camPos: THREE.Vector3, camDir?: THREE.Vector3): void {
    this.uniforms.uTime.value = (this.uniforms.uTime.value as number) + dt;
    this.rain += (this.rainTarget - this.rain) * Math.min(1, dt * 0.4);
    this.fogAmount += (this.fogTarget - this.fogAmount) * Math.min(1, dt * 0.3);
    const h = this.hour;
    const p = this.palette(h);
    this.night = p.night;
    // sun path: rises east (+x) sets west (-x), tilted south
    const ang = ((h - 6) / 12) * Math.PI;
    const elev = Math.sin(ang);
    this.sunDir.set(Math.cos(ang), Math.max(-0.3, elev), 0.35).normalize();
    const moon = new THREE.Vector3(-Math.cos(ang), Math.max(0.15, -elev), -0.3).normalize();
    (this.uniforms.uSun.value as THREE.Vector3).copy(this.sunDir);
    (this.uniforms.uMoon.value as THREE.Vector3).copy(moon);
    const overcast = Math.max(this.rain, this.fogAmount * 0.6);
    const grey = new THREE.Color(0x7d8690);
    const z = p.zenith.clone().lerp(grey.clone().multiplyScalar(1 - p.night * 0.85), overcast * 0.8);
    const hz = p.horizon.clone().lerp(new THREE.Color(0xa8b0b8).multiplyScalar(1 - p.night * 0.85), overcast * 0.75);
    (this.uniforms.uZenith.value as THREE.Color).copy(z);
    (this.uniforms.uHorizon.value as THREE.Color).copy(hz);
    (this.uniforms.uSunCol.value as THREE.Color).copy(p.sun);
    this.uniforms.uNight.value = p.night;
    this.uniforms.uCloud.value = 0.15 + this.rain * 0.85 + (this.season === 'borsha' ? 0.25 : 0);

    const day = elev > -0.05;
    const lightDir = day ? this.sunDir : moon;
    // Camera-following shadow frustum, snapped to whole shadow-map texels in light space so
    // the shadow edges do not crawl while the player moves.
    const right = this.tmpRight.set(0, 1, 0).cross(lightDir).normalize();
    const up = this.tmpUp.copy(lightDir).cross(right).normalize();
    const texel = this.shadowTexel;
    const fr = Math.round(focus.dot(right) / texel) * texel;
    const fu = Math.round(focus.dot(up) / texel) * texel;
    const fd = focus.dot(lightDir);
    const snapped = this.tmpFocus.set(0, 0, 0).addScaledVector(right, fr).addScaledVector(up, fu).addScaledVector(lightDir, fd);
    this.sun.target.position.copy(snapped);
    this.sun.position.copy(snapped).addScaledVector(lightDir, 120);
    this.sun.target.updateMatrixWorld();
    this.sun.color.copy(day ? p.sun : new THREE.Color(0x8fa6d8));
    this.sun.intensity = (day ? p.intensity : 0.35) * (1 - overcast * 0.6);
    this.hemi.intensity = p.hemi * (1 - overcast * 0.2) + 0.08;
    // Golden hour: low sun is warm and strong, the sky fill stays cool, and the ground bounce picks up the sun's warmth.
    const low = day ? THREE.MathUtils.clamp(1 - elev / 0.45, 0, 1) : 0;
    this.hemi.color.copy(z).lerp(new THREE.Color(0xdfe8ff), 0.35 + low * 0.1);
    this.hemi.groundColor.set(this.season === 'hemonto' ? 0x6a5a30 : 0x4a5a30).multiplyScalar(0.6 + (1 - p.night) * 0.4)
      .lerp(p.sun, low * 0.22 * (1 - overcast));
    if (day) this.sun.intensity *= 1 + low * 0.12 * (1 - overcast);

    // lightning
    if (this.rain > 0.75) {
      this.flashT -= dt;
      if (this.flashT < 0) {
        this.flashT = 6 + Math.random() * 12;
        this.lightning = 1;
        this.onThunder?.();
      }
    }
    if (this.lightning > 0) {
      this.lightning = Math.max(0, this.lightning - dt * 3);
      const f = this.lightning > 0.6 || (this.lightning > 0.2 && this.lightning < 0.35) ? 1 : 0;
      this.hemi.intensity += f * 2.5;
    }

    this.fog.color.copy(hz).lerp(new THREE.Color(0xdde3e8).multiplyScalar(1 - p.night * 0.85), this.fogAmount * 0.6);
    // Fog tinted toward the sun: facing a visible sun warms the haze (the sky dome already glows there).
    const visible = day ? THREE.MathUtils.clamp(elev * 4 + 0.6, 0, 1) * (1 - overcast * 0.85) : 0;
    let facing = 0;
    if (camDir) facing = Math.pow(Math.max(0, this.tmpCamDir.copy(camDir).normalize().dot(this.sunDir)), 2.5) * visible;
    this.sunFacing = facing;
    this.fogSunTint += (facing - this.fogSunTint) * Math.min(1, dt * 3);
    this.fog.color.lerp(p.sun, this.fogSunTint * 0.38);
    this.fog.density = 0.0018 + this.fogAmount * 0.02 + this.rain * 0.006;
    this.fog.density *= 1 + this.fogSunTint * 0.35 + low * 0.2 * (1 - overcast);
    this.exposure = 1.0 + p.night * 0.35;
    this.sky.position.copy(camPos);

    // rain streaks follow the camera
    const vis = this.rain > 0.03;
    this.rainFar.visible = this.rainNear.visible = vis;
    if (vis) {
      const dir = this.tmpRainDir.set(this.wind.x, -1, this.wind.y).normalize();
      const q = this.tmpRainQ.setFromUnitVectors(this.tmpUp.set(0, 1, 0), dir.clone().negate());
      const m = this.tmpM;
      const s1 = this.tmpS.set(1, 1, 1);
      const v = this.tmpV;
      const k = Math.min(1, this.rain * 1.2);
      const layer = (mesh: THREE.InstancedMesh, o: Float32Array, total: number, depth: number, below: number) => {
        const n = Math.floor(total * k);
        for (let i = 0; i < n; i++) {
          o[i * 4 + 1] -= o[i * 4 + 3] * dt;
          if (o[i * 4 + 1] < 0) o[i * 4 + 1] += depth;
          v.set(camPos.x + o[i * 4], camPos.y - below + o[i * 4 + 1], camPos.z + o[i * 4 + 2]);
          m.compose(v, q, s1);
          mesh.setMatrixAt(i, m);
        }
        mesh.count = n;
        mesh.instanceMatrix.needsUpdate = true;
      };
      layer(this.rainFar, this.farOff, this.farCount, 30, 8);
      layer(this.rainNear, this.nearOff, this.nearCount, 14, 5);
      (this.rainFar.material as THREE.MeshBasicMaterial).opacity = 0.2 + this.rain * 0.28;
      (this.rainNear.material as THREE.MeshBasicMaterial).opacity = (0.2 + this.rain * 0.3) * (0.5 + 0.5 * (1 - this.night * 0.6));
    }
    this.updateRings(dt, focus, vis);
  }

  private updateRings(dt: number, focus: THREE.Vector3, rainOn: boolean): void {
    const r = this.rings;
    if (!r) return;
    r.visible = rainOn && this.rain > 0.15;
    if (!r.visible) return;
    const m = this.tmpM;
    const c = this.tmpC;
    const st = this.ringState;
    const strength = Math.min(1, (this.rain - 0.1) * 1.4);
    for (let i = 0; i < this.ringCount; i++) {
      st[i * 4 + 2] += dt * st[i * 4 + 3];
      if (st[i * 4 + 2] >= 1 || st[i * 4] > 1e8) {
        st[i * 4 + 2] = 0;
        const a = Math.random() * Math.PI * 2;
        const d = Math.sqrt(Math.random()) * 11;
        st[i * 4] = focus.x + Math.cos(a) * d;
        st[i * 4 + 1] = focus.z + Math.sin(a) * d;
      }
      const x = st[i * 4];
      const z = st[i * 4 + 1];
      const age = st[i * 4 + 2];
      const inRiver = Math.abs(x - riverX(z)) < RIVER_HALF_WIDTH - 1;
      const y = (inRiver ? WATER_LEVEL : Math.max(heightAt(x, z), WATER_LEVEL)) + 0.06;
      const sc = 0.05 + age * 0.36;
      m.compose(this.tmpV.set(x, y, z), this.tmpQ0, this.tmpS.set(sc, 1, sc));
      r.setMatrixAt(i, m);
      const f = (1 - age) * (1 - age) * 0.5 * strength;
      r.setColorAt(i, c.setRGB(f, f * 1.02, f * 1.06));
    }
    r.instanceMatrix.needsUpdate = true;
    if (r.instanceColor) r.instanceColor.needsUpdate = true;
  }
}
