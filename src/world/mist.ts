// Low ground mist: a second fog layer that hangs over the river and, faintly, the paddy at dawn, dusk and in rain.
// The river sheets reuse the water geometry and fade out with water depth, so they never cut into the banks.
import * as THREE from 'three';
import type { Environment } from './sky';

const vert = /* glsl */ `
attribute float aDepth;
varying float vDepth; varying vec3 vW;
void main(){ vDepth = aDepth; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const frag = /* glsl */ `
uniform float uTime; uniform float uAmount; uniform vec3 uColor; uniform float uMaxA; uniform float uUseDepth; uniform float uSeed;
varying float vDepth; varying vec3 vW;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
void main(){
  vec2 p = vW.xz * 0.045 + vec2(uTime * 0.012, uTime * 0.007) + uSeed;
  float d = n(p) * 0.55 + n(p * 2.1 - uTime * 0.01) * 0.3 + n(p * 4.3 + uTime * 0.02) * 0.15;
  float m = smoothstep(0.3, 0.8, d);
  float dist = length(vW.xz - cameraPosition.xz);
  float fade = smoothstep(140.0, 30.0, dist) * smoothstep(1.5, 9.0, dist);
  float depthMask = mix(1.0, smoothstep(0.12, 0.7, vDepth), uUseDepth);
  float a = m * uAmount * uMaxA * fade * depthMask;
  // thin out when the camera is above the sheet so it reads as a haze below, not a lid
  a *= clamp(1.6 - (cameraPosition.y - vW.y) * 0.12, 0.35, 1.0);
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
}`;

export class GroundMist {
  private sheets: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; follow: boolean }[] = [];
  amount = 0;

  constructor(parent: THREE.Object3D, private env: Environment, riverGeo: THREE.BufferGeometry, layers: number) {
    const mk = (geo: THREE.BufferGeometry, y: number, maxA: number, useDepth: number, follow: boolean, seed: number) => {
      const mat = new THREE.ShaderMaterial({
        vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color(0xdde3e8) }, uMaxA: { value: maxA }, uUseDepth: { value: useDepth }, uSeed: { value: seed },
        },
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = y;
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      mesh.visible = false;
      parent.add(mesh);
      this.sheets.push({ mesh, mat, follow });
    };
    if (layers >= 2) {
      mk(riverGeo, 0.55, 0.5, 1, false, 0);
      mk(riverGeo, 1.35, 0.32, 1, false, 7.3);
      const disc = new THREE.CircleGeometry(95, 24);
      disc.rotateX(-Math.PI / 2);
      disc.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(disc.attributes.position.count), 1));
      mk(disc, 0.42, 0.16, 0, true, 3.1);
    }
  }

  update(dt: number, camPos: THREE.Vector3, rain: number): void {
    if (!this.sheets.length) return;
    const h = this.env.hour;
    const bump = (c: number, w: number) => Math.max(0, 1 - Math.abs(h - c) / w);
    const dawnDusk = Math.max(bump(6.2, 1.9), bump(17.8, 1.8));
    const target = THREE.MathUtils.clamp(dawnDusk * 0.85 + rain * 0.7 + this.env.fogAmount * 0.9, 0, 1);
    this.amount += (target - this.amount) * Math.min(1, dt * 0.5);
    const col = this.env.fog.color;
    for (const s of this.sheets) {
      s.mesh.visible = this.amount > 0.02;
      if (!s.mesh.visible) continue;
      const u = s.mat.uniforms;
      u.uTime.value += dt;
      u.uAmount.value = this.amount;
      (u.uColor.value as THREE.Color).copy(col).lerp(new THREE.Color(0xffffff), 0.25);
      if (s.follow) s.mesh.position.set(camPos.x, s.mesh.position.y, camPos.z);
    }
  }
}
