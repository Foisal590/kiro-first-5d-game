// Post-processing shaders: colour grade (split-toning, contrast, vignette, dithered grain) and screen-space sun shafts.
// Both run on linear HDR before OutputPass, which applies ACES tone mapping and sRGB exactly once.

export const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as unknown },
    uVig: { value: 0.3 },
    uWarm: { value: 0.03 },
    uTime: { value: 0 },
    uSat: { value: 1.08 },
    uContrast: { value: 1.06 },
    uSplit: { value: 0.6 },
    uGrain: { value: 0.012 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uVig, uWarm, uTime, uSat, uContrast, uSplit, uGrain; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = max(c.rgb, 0.0);
      // contrast around middle grey (0.18 linear), safe for HDR values
      col = 0.18 * pow(col / 0.18 + 1e-5, vec3(uContrast));
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, uSat);
      // split-toning: cool shadows, warm highlights; golden hour pushes the whole frame warm
      vec3 cool = vec3(0.93, 0.99, 1.07);
      vec3 warm = vec3(1.07, 1.0, 0.92);
      col *= mix(vec3(1.0), mix(cool, warm, smoothstep(0.03, 0.7, l)), uSplit);
      col *= vec3(1.0 + uWarm, 1.0 + uWarm * 0.35, 1.0 - uWarm * 0.7);
      // vignette, mildly aspect-aware via the same radial falloff
      float d = distance(vUv, vec2(0.5));
      col *= 1.0 - smoothstep(0.42, 0.95, d) * uVig;
      // triangular-PDF grain, weighted toward mid-tones, breaks up 8-bit banding in the sky gradient
      vec2 g = vUv * vec2(1920.0, 1080.0);
      float n = h(g + fract(uTime) * 91.7) + h(g * 1.31 + fract(uTime * 1.7) * 37.1) - 1.0;
      col += n * uGrain * (0.3 + sqrt(l));
      gl_FragColor = vec4(max(col, 0.0), c.a);
    }`,
};

export const ShaftShader = {
  uniforms: {
    tDiffuse: { value: null as unknown },
    uSun: { value: [0.5, 0.5] as [number, number] },
    uIntensity: { value: 0 },
    uTint: { value: [1, 0.85, 0.6] as [number, number, number] },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uIntensity; uniform vec3 uTint; varying vec2 vUv;
    const int NS = 20;
    void main(){
      vec4 base = texture2D(tDiffuse, vUv);
      vec2 delta = (uSun - vUv) * (0.85 / float(NS));
      vec2 uv = vUv + delta * fract(sin(dot(vUv, vec2(12.9898,78.233))) * 43758.5453); // jitter hides stepping
      float w = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < NS; i++) {
        uv += delta;
        vec3 s = texture2D(tDiffuse, uv).rgb;
        float lum = dot(s, vec3(0.2126, 0.7152, 0.0722));
        acc += s * smoothstep(0.9, 2.5, lum) * w;
        w *= 0.94;
      }
      float fall = 1.0 - smoothstep(0.2, 1.1, distance(vUv, uSun));
      gl_FragColor = vec4(base.rgb + acc / float(NS) * uTint * uIntensity * (0.35 + fall), base.a);
    }`,
};

/**
 * "5D" lens: rain drops that bead, refract and run down the lens while it rains (camera exposed),
 * and a sheet of water that streams off after a splash (diving into the river, boat spray, puddles).
 * Procedural: a grid of cells, each with one drop whose position, size and slide speed come from a hash.
 */
export const LensShader = {
  uniforms: {
    tDiffuse: { value: null as unknown },
    uTime: { value: 0 },
    uRain: { value: 0 },
    uWet: { value: 0 },
    uAspect: { value: 16 / 9 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uRain, uWet, uAspect; varying vec2 vUv;
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    vec2 h2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
    // returns xy = refraction offset, z = drop mask
    vec3 drops(vec2 uv, float scale, float t, float amount){
      vec2 p = vec2(uv.x * uAspect, uv.y) * scale;
      vec2 id = floor(p);
      vec2 f = fract(p) - 0.5;
      vec2 r = h2(id);
      if (r.x > amount) return vec3(0.0);
      // drop slides down in bursts, wobbling sideways
      float life = fract(t * (0.08 + r.y * 0.12) + r.x * 7.0);
      vec2 c = vec2((r.y - 0.5) * 0.5 + sin(t * 2.0 + r.x * 9.0) * 0.04, 0.4 - life * 0.9);
      float size = 0.12 + r.x * 0.18;
      vec2 d = (f - c) / vec2(1.0, 1.25);
      float m = smoothstep(size, size * 0.55, length(d));
      // trail of tiny beads behind the drop
      float trail = smoothstep(0.035, 0.0, abs(f.x - c.x)) * smoothstep(c.y, c.y + 0.5, f.y) * smoothstep(0.9, 0.2, f.y - c.y) * 0.35;
      return vec3(d * m * 1.6, max(m, trail * step(0.5, r.y)));
    }
    void main(){
      vec2 uv = vUv;
      vec3 a = drops(uv, 6.0, uTime, uRain * 0.55);
      vec3 b = drops(uv + 0.37, 11.0, uTime * 1.3, uRain * 0.45);
      vec2 off = (a.xy + b.xy * 0.6) * 0.055;
      float mask = max(a.z, b.z);
      // splash sheet: wavy streaks that drain downward
      float sheet = uWet * smoothstep(0.0, 1.0, uv.y + uWet * 0.6 - 0.25);
      float streak = sin(uv.x * 90.0 + sin(uv.y * 7.0 + uTime * 3.0) * 2.0) * 0.5 + 0.5;
      off += vec2(streak - 0.5, -0.4) * 0.03 * sheet;
      vec4 c = texture2D(tDiffuse, uv + off);
      // drops catch light and soften the image slightly
      c.rgb = mix(c.rgb, c.rgb * 1.15 + 0.03, mask * 0.7);
      // dark rim on the lower edge of each bead reads as a lens drop, not a smear
      c.rgb *= 1.0 - mask * (1.0 - mask) * 0.5;
      c.rgb = mix(c.rgb, c.rgb * vec3(0.92, 0.97, 1.02) + 0.02, sheet * 0.5);
      gl_FragColor = c;
    }`,
};
