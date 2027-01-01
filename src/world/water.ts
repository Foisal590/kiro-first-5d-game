// River, pond and flood water: one shared material with scrolling ripple normals, Fresnel sky reflection,
// sun/moon glints, depth tint, bank foam, rain ripples and a muddier flood variant. Also the shared sky-reflection
// shader injection used by wet ground and puddles.
import * as THREE from 'three';
import { POND, RIVER_HALF_WIDTH, WORLD_HALF, riverX } from '../data/map';
import { Tex } from './textures';
import { WATER_LEVEL, heightAt } from './height';
import type { Environment } from './sky';
import type { QualityProfile } from './world';

/** GLSL for an analytic sky colour in a reflected direction, matching the colours of the sky dome (without clouds). */
export const SKY_REFL_GLSL = /* glsl */ `
uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunCol; uniform vec3 uSun; uniform float uNight;
vec3 skyReflAnalytic(vec3 R){
  float y = max(R.y, -0.1);
  vec3 col = mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.55));
  float sd = max(dot(R, uSun), 0.0);
  col += uSunCol * (pow(sd, 12.0) * 0.45 + pow(sd, 3.0) * 0.12) * (1.0 - uNight * 0.9);
  return col;
}`;

type SharedUniforms = Record<string, { value: unknown }>;

function shareSkyUniforms(s: { uniforms: SharedUniforms }, env: Environment): void {
  for (const k of ['uZenith', 'uHorizon', 'uSunCol', 'uSun', 'uNight']) s.uniforms[k] = env.uniforms[k];
}

/**
 * Adds a Fresnel sky reflection to a standard material's lit result, scaled by `strength` (a live uniform).
 * Call from inside onBeforeCompile. `minF` is the reflectance looking straight down.
 */
export function injectWetSky(s: { uniforms: SharedUniforms; vertexShader: string; fragmentShader: string }, env: Environment, strength: { value: number }, minF = 0.06): void {
  shareSkyUniforms(s, env);
  s.uniforms.uWetSky = strength;
  if (!s.vertexShader.includes('vWPosS')) {
    s.vertexShader = 'varying vec3 vWPosS;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWPosS = (modelMatrix * vec4(transformed, 1.0)).xyz;');
  }
  s.fragmentShader = 'varying vec3 vWPosS; uniform float uWetSky;\n' + SKY_REFL_GLSL + '\n' + s.fragmentShader.replace(
    '#include <dithering_fragment>',
    `#include <dithering_fragment>
     {
       vec3 Nw = inverseTransformDirection(normal, viewMatrix);
       vec3 Vw = normalize(cameraPosition - vWPosS);
       float ndv = clamp(dot(Nw, Vw), 0.0, 1.0);
       float F = ${minF.toFixed(3)} + (1.0 - ${minF.toFixed(3)}) * pow(1.0 - ndv, 4.0);
       vec3 Rw = reflect(-Vw, Nw); Rw.y = abs(Rw.y);
       gl_FragColor.rgb = mix(gl_FragColor.rgb, skyReflAnalytic(Rw), clamp(F * uWetSky, 0.0, 0.85));
     }`,
  );
}

const waterVert = /* glsl */ `
attribute float aDepth; attribute float aMud;
varying float vDepth; varying float vMud; varying vec3 vWPos;
`;

const waterFragHead = /* glsl */ `
uniform float uTime; uniform float uRain; uniform float uRefl; uniform vec3 uGlintDir; uniform vec3 uGlintCol; uniform float uDay;
varying float vDepth; varying float vMud; varying vec3 vWPos;
#ifdef USE_SKY_CUBE
uniform samplerCube uSkyCube;
#endif
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
vec2 rainRipple(vec2 p, float t){
  vec2 acc = vec2(0.0);
  for (int k = 0; k < 2; k++) {
    vec2 q = p * (0.9 + float(k) * 0.55) + float(k) * 17.3;
    vec2 id = floor(q); vec2 f = fract(q) - 0.5;
    float h = h21(id);
    float on = step(h, uRain * 0.8);
    float ph = fract(t * (0.55 + 0.3 * h) + h * 7.0);
    vec2 c = (vec2(h21(id + 1.7), h21(id + 4.3)) - 0.5) * 0.5;
    vec2 d = f - c;
    float r = length(d);
    float ring = exp(-pow((r - ph * 0.42) * 26.0, 2.0)) * (1.0 - ph);
    acc += normalize(d + vec2(1e-4)) * ring * on;
  }
  return acc;
}
vec3 skyReflWater(vec3 R){
#ifdef USE_SKY_CUBE
  return textureCube(uSkyCube, R).rgb;
#else
  return skyReflAnalytic(R);
#endif
}
`;

export class Water {
  material: THREE.MeshStandardMaterial;
  flood: THREE.Mesh;
  private normal: THREE.Texture;
  uniforms = {
    uTime: { value: 0 }, uRain: { value: 0 }, uRefl: { value: 1 },
    uGlintDir: { value: new THREE.Vector3(0, 1, 0) }, uGlintCol: { value: new THREE.Color(1, 1, 1) }, uDay: { value: 1 },
    uSkyCube: { value: null as THREE.Texture | null },
  };
  private cube: THREE.WebGLCubeRenderTarget | null = null;
  private cubeCam: THREE.CubeCamera | null = null;
  private skyScene: THREE.Scene | null = null;
  private cubeT = 99;
  private cubeHour = -1;
  private cubeRain = 0;

  constructor(parent: THREE.Object3D, private env: Environment, q: QualityProfile) {
    this.normal = Tex.waterNormal();
    this.normal.repeat.set(10, 10);
    this.material = new THREE.MeshStandardMaterial({
      color: 0x3f6f6a, roughness: 0.1, metalness: 0.0, transparent: true, opacity: 0.9,
      normalMap: this.normal, normalScale: new THREE.Vector2(0.45, 0.45),
    });
    if (q.waterReflections) (this.material as unknown as { defines: Record<string, string> }).defines = { USE_SKY_CUBE: '' };
    const u = this.uniforms;
    const env0 = env;
    this.material.onBeforeCompile = (s) => {
      for (const k of Object.keys(u)) s.uniforms[k] = (u as Record<string, { value: unknown }>)[k];
      shareSkyUniforms(s, env0);
      s.vertexShader = waterVert + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz; vDepth = aDepth; vMud = aMud;');
      s.fragmentShader = SKY_REFL_GLSL + '\n' + waterFragHead + s.fragmentShader;
      // depth tint (shallow green to deep teal) and muddy flood colour from per-vertex attributes
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         vec3 shallowC = mix(vec3(0.26, 0.46, 0.40), vec3(0.36, 0.28, 0.18), vMud);
         vec3 deepC = mix(vec3(0.05, 0.22, 0.26), vec3(0.27, 0.2, 0.13), vMud);
         float dpt = smoothstep(0.0, 1.0, vDepth);
         diffuseColor.rgb = mix(shallowC, deepC, dpt);
         diffuseColor.a = mix(0.8, 0.96, dpt) * smoothstep(0.0, 0.1, vDepth);`,
      );
      // two ripple layers plus a slow swell, and expanding rain rings
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#ifdef USE_NORMALMAP_TANGENTSPACE
           float tt = uTime * (1.0 + vMud * 0.7);
           vec3 nA = texture2D(normalMap, vNormalMapUv + vec2(tt * 0.012, tt * 0.032)).xyz * 2.0 - 1.0;
           vec3 nB = texture2D(normalMap, vNormalMapUv * 2.7 + vec2(-tt * 0.03, tt * 0.05)).xyz * 2.0 - 1.0;
           vec3 nC = texture2D(normalMap, vNormalMapUv * 0.37 + vec2(tt * 0.004, -tt * 0.01)).xyz * 2.0 - 1.0;
           float dFade = 1.0 / (1.0 + length(vViewPosition) * 0.025);
           vec2 nxy = (nA.xy + nB.xy * 0.4 + nC.xy * 0.9) * (0.45 + 0.55 * dFade);
           nxy += rainRipple(vWPos.xz, uTime) * uRain * 1.6;
           normal = normalize(tbn * normalize(vec3(nxy * normalScale, 1.0)));
         #endif`,
      );
      s.fragmentShader = s.fragmentShader.replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
         {
           vec3 Nw = inverseTransformDirection(normal, viewMatrix);
           vec3 Vw = normalize(cameraPosition - vWPos);
           float ndv = clamp(dot(Nw, Vw), 0.0, 1.0);
           float F = 0.2 + 0.8 * pow(1.0 - ndv, 3.0);
           vec3 Rw = reflect(-Vw, Nw); Rw.y = abs(Rw.y);
           float reflK = clamp(F * uRefl * (1.0 - vMud * 0.7), 0.0, 0.92);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, skyReflWater(Rw), reflK);
           // sun or moon glitter, broken up by the ripples
           float gl = pow(max(dot(Rw, uGlintDir), 0.0), 500.0) * 9.0 + pow(max(dot(Rw, uGlintDir), 0.0), 60.0) * 0.45;
           gl_FragColor.rgb += uGlintCol * gl * (1.0 - vMud * 0.5) * smoothstep(0.0, 0.15, vDepth);
           // foam hugging the banks and drifting streaks on the flood
           float nz = vn(vWPos.xz * 1.7 + uTime * 0.15) * 0.6 + vn(vWPos.xz * 5.5 - uTime * 0.22) * 0.4;
           float bank = smoothstep(0.22, 0.02, vDepth + (nz - 0.5) * 0.24) * smoothstep(0.0, 0.03, vDepth + 0.04);
           float streak = vMud * smoothstep(0.72, 0.9, vn(vec2(vWPos.x * 0.35 + uTime * 0.25, vWPos.z * 1.3)) * 0.7 + nz * 0.3) * 0.5;
           float foam = clamp(bank * (1.0 - vMud) + streak, 0.0, 1.0);
           vec3 foamC = mix(vec3(0.55, 0.52, 0.45), vec3(0.95, 0.96, 0.93), uDay);
           gl_FragColor.rgb = mix(gl_FragColor.rgb, foamC, foam * 0.8);
           gl_FragColor.a = max(gl_FragColor.a, foam * 0.85);
         }`,
      );
    };

    // river ribbon along the centre line, 29 columns across so the bank depth tint and foam resolve
    const segs = 220;
    const cols = 28;
    const hw = RIVER_HALF_WIDTH + 4;
    const pts: number[] = [];
    const uvs: number[] = [];
    const dep: number[] = [];
    const idx: number[] = [];
    const stride = cols + 1;
    for (let i = 0; i <= segs; i++) {
      const z = -WORLD_HALF - 20 + (i / segs) * (WORLD_HALF * 2 + 40);
      const cx = riverX(z);
      for (let k = 0; k <= cols; k++) {
        const x = cx - hw + (k / cols) * hw * 2;
        pts.push(x, WATER_LEVEL, z);
        uvs.push((k / cols) * ((hw * 2) / 30), z / 30);
        dep.push(THREE.MathUtils.clamp((WATER_LEVEL - heightAt(x, z)) / 1.3, 0, 1));
      }
      if (i < segs)
        for (let k = 0; k < cols; k++) {
          const a = i * stride + k;
          idx.push(a, a + stride, a + 1, a + 1, a + stride, a + stride + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
    g.setAttribute('aMud', new THREE.Float32BufferAttribute(new Float32Array(dep.length), 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    const river = new THREE.Mesh(g, this.material);
    river.receiveShadow = true;
    river.name = 'river';
    parent.add(river);
    this.riverGeo = g;

    const pondGeo = new THREE.RingGeometry(0.01, POND.r + 1, 40, 6);
    pondGeo.rotateX(-Math.PI / 2);
    const pp = pondGeo.attributes.position as THREE.BufferAttribute;
    const pd = new Float32Array(pp.count);
    for (let i = 0; i < pp.count; i++) pd[i] = THREE.MathUtils.clamp((WATER_LEVEL + 0.15 - heightAt(POND.x + pp.getX(i), POND.z + pp.getZ(i))) / 1.2, 0, 1);
    pondGeo.setAttribute('aDepth', new THREE.BufferAttribute(pd, 1));
    pondGeo.setAttribute('aMud', new THREE.BufferAttribute(new Float32Array(pp.count), 1));
    const pond = new THREE.Mesh(pondGeo, this.material);
    pond.position.set(POND.x, WATER_LEVEL + 0.15, POND.z);
    pond.receiveShadow = true;
    parent.add(pond);

    const fg = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 1, 1);
    fg.rotateX(-Math.PI / 2);
    const fuv = fg.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getX(i) * 16, fuv.getY(i) * 16);
    fg.setAttribute('aDepth', new THREE.BufferAttribute(new Float32Array(fuv.count).fill(0.8), 1));
    fg.setAttribute('aMud', new THREE.BufferAttribute(new Float32Array(fuv.count).fill(1), 1));
    this.flood = new THREE.Mesh(fg, this.material);
    this.flood.position.y = -0.6;
    this.flood.visible = false;
    this.flood.receiveShadow = true;
    parent.add(this.flood);
  }

  /** River geometry, used by the ground-mist layer so it hugs the water and never meets the banks. */
  riverGeo: THREE.BufferGeometry;

  /** Sky-only cube map for the reflection (high). The sky is drawn in its own scene so nothing else is re-rendered. */
  initReflection(renderer: THREE.WebGLRenderer, sky: THREE.Mesh): void {
    if (!(this.material as unknown as { defines?: Record<string, string> }).defines?.USE_SKY_CUBE) return;
    this.cube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: false });
    this.cubeCam = new THREE.CubeCamera(1, 2000, this.cube);
    this.skyScene = new THREE.Scene();
    const m = new THREE.Mesh(sky.geometry, sky.material);
    m.frustumCulled = false;
    m.renderOrder = -1;
    this.skyScene.add(m);
    this.uniforms.uSkyCube.value = this.cube.texture;
    this.refreshReflection(renderer);
  }

  private refreshReflection(renderer: THREE.WebGLRenderer): void {
    if (!this.cubeCam || !this.skyScene) return;
    const prev = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    this.cubeCam.update(renderer, this.skyScene);
    renderer.toneMapping = prev;
    this.cubeT = 0;
    this.cubeHour = this.env.hour;
    this.cubeRain = this.env.rain;
  }

  update(dt: number, floodLevel: number, rain: number, renderer?: THREE.WebGLRenderer): void {
    const u = this.uniforms;
    u.uTime.value += dt;
    u.uRain.value = rain;
    const env = this.env;
    const day = env.sunDir.y > -0.02;
    u.uDay.value = 1 - env.night;
    const moon = env.uniforms.uMoon.value as THREE.Vector3;
    u.uGlintDir.value.copy(day ? env.sunDir : moon);
    u.uGlintCol.value.copy(env.sun.color).multiplyScalar(day ? Math.max(0, env.sun.intensity) * 0.35 : 0.12).multiplyScalar(1 - rain * 0.8);
    u.uRefl.value = 1 - rain * 0.25;
    this.material.normalScale.setScalar(0.3 + rain * 0.45);
    this.cubeT += dt;
    // refresh at a low rate, and right away after a jump in time of day or weather (teleports, skips)
    const changed = Math.abs(env.hour - this.cubeHour) > 0.08 || Math.abs(env.rain - this.cubeRain) > 0.12;
    if (renderer && this.cubeCam && (this.cubeT > 1.5 || (changed && this.cubeT > 0.1))) this.refreshReflection(renderer);
    // flood rises over the low paddy plots but stays below the raised homesteads and roads
    const target = -0.6 + floodLevel * 0.95;
    this.flood.position.y += (target - this.flood.position.y) * Math.min(1, dt * 0.6);
    this.flood.visible = this.flood.position.y > -0.5;
  }

  floodY(): number {
    return this.flood.visible ? this.flood.position.y : -99;
  }
}
