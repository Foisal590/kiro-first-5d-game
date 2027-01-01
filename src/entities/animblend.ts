// Pure animation maths (no THREE): smoothing, weighted state blending, stride sync,
// attack easing and a stable spring for secondary motion (cloth, gamchha, hair).

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeInOut = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
export const easeOutCubic = (t: number): number => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const easeInCubic = (t: number): number => clamp(t, 0, 1) ** 3;

/** Frame-rate independent exponential smoothing toward target with time constant tau (seconds). */
export function damp(current: number, target: number, tau: number, dt: number): number {
  if (tau <= 1e-5) return target;
  return current + (target - current) * (1 - Math.exp(-dt / tau));
}

/** Shortest-arc angle smoothing (radians). */
export function dampAngle(current: number, target: number, tau: number, dt: number): number {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return current + d * (1 - Math.exp(-dt / Math.max(1e-5, tau)));
}

// ───────────────────────── spring ─────────────────────────

/**
 * Damped spring integrated with implicit Euler: stable for any dt and any stiffness.
 * freq in Hz, zeta = damping ratio (<1 overshoots). Implicit Euler adds a little numerical damping,
 * which suits cloth.
 */
export class Spring {
  x: number;
  v = 0;
  constructor(x = 0) {
    this.x = x;
  }

  step(dt: number, target: number, freq: number, zeta: number): number {
    const h = Math.min(dt, 0.1);
    if (h <= 0) return this.x;
    const w = freq * Math.PI * 2;
    const f = 1 + 2 * h * zeta * w;
    const hoo = h * w * w;
    const hhoo = h * hoo;
    const inv = 1 / (f + hhoo);
    const nx = (f * this.x + h * this.v + hhoo * target) * inv;
    const nv = (this.v + hoo * (target - this.x)) * inv;
    this.x = nx;
    this.v = nv;
    return nx;
  }

  reset(x = 0): void {
    this.x = x;
    this.v = 0;
  }
}

// ───────────────────────── state blender ─────────────────────────

export type LocoState = 'idle' | 'walk' | 'run' | 'fight' | 'ride' | 'talk';

/**
 * Weighted state blender. Each key has a cross-fade time constant (seconds, applied while the key
 * is gaining weight). Weights are exponentially smoothed toward the target and renormalised to sum 1,
 * so a state change always fades instead of snapping.
 */
export class StateBlender<K extends string> {
  w: Record<K, number>;
  private keys: K[];
  private tau: Record<K, number>;

  constructor(keys: readonly K[], tau: Partial<Record<K, number>> | number, initial: K) {
    this.keys = [...keys];
    this.w = {} as Record<K, number>;
    this.tau = {} as Record<K, number>;
    for (const k of this.keys) {
      this.w[k] = k === initial ? 1 : 0;
      this.tau[k] = typeof tau === 'number' ? tau : tau[k] ?? 0.15;
    }
  }

  /** target: one key (weight 1) or a partial weight map (normalised internally). */
  private tmp = {} as Record<K, number>;

  update(dt: number, target: K | Partial<Record<K, number>>): void {
    const t = this.tmp;
    let sum = 0;
    for (const k of this.keys) {
      const v = typeof target === 'string' ? (k === target ? 1 : 0) : Math.max(0, target[k] ?? 0);
      t[k] = v;
      sum += v;
    }
    if (sum <= 1e-9) {
      t[this.keys[0]] = 1;
      sum = 1;
    }
    let tot = 0;
    for (const k of this.keys) {
      t[k] /= sum;
      // gaining keys fade in with their own constant; losing keys follow the keys that gain
      const tau = t[k] >= this.w[k] ? this.tau[k] : Math.max(this.tau[k], 0.04);
      this.w[k] = damp(this.w[k], t[k], tau, dt);
      tot += this.w[k];
    }
    if (tot <= 1e-9) this.w[this.keys[0]] = 1;
    else for (const k of this.keys) this.w[k] /= tot;
  }

  get(k: K): number {
    return this.w[k];
  }

  /** Key with the largest weight. */
  dominant(): K {
    let best = this.keys[0];
    for (const k of this.keys) if (this.w[k] > this.w[best]) best = k;
    return best;
  }
}

export const LOCO_TAU: Record<LocoState, number> = { idle: 0.18, walk: 0.14, run: 0.12, fight: 0.05, ride: 0.2, talk: 0.16 };

/** Locomotion weights from ground speed (m/s): idle below ~0.2, walk around 1.7, run from ~4.8. Sums to 1. */
export function locomotionTarget(speed: number): { idle: number; walk: number; run: number } {
  const w = smoothstep(0.12, 1.2, speed);
  const r = smoothstep(2.4, 4.8, speed);
  return { idle: 1 - w, walk: w * (1 - r), run: w * r };
}

// ───────────────────────── stride sync ─────────────────────────

/** Distance covered by one full stride cycle (both feet) when walking and when running. */
export const STRIDE_WALK = 1.9;
export const STRIDE_RUN = 3.3;

/** Phase rate (rad/s) that keeps the feet from sliding: speed / stride length, stride length grows with run weight. */
export function strideRate(speed: number, run: number): number {
  if (speed < 0.05) return 0;
  const len = lerp(STRIDE_WALK, STRIDE_RUN, clamp(run, 0, 1));
  return (Math.PI * 2 * speed) / len;
}

// ───────────────────────── attack easing ─────────────────────────

/**
 * Splits an attack into wind-up, strike and recovery. p = progress 0..1, windEnd = end of wind-up,
 * hitAt = progress at which the hit lands (peak extension, never moved from the gameplay timing).
 * wind: 0..1 pull-back amount; ext: 0..1 strike extension (1 at hitAt). Both continuous.
 */
export function attackCurve(p: number, windEnd: number, hitAt: number): { wind: number; ext: number } {
  const x = clamp(p, 0, 1);
  const we = clamp(windEnd, 0.01, hitAt - 0.01);
  let wind = 0;
  let ext = 0;
  if (x < we) {
    wind = easeInOut(x / we);
  } else if (x < hitAt) {
    const u = (x - we) / (hitAt - we);
    wind = 1 - easeOutCubic(u);
    ext = easeOutCubic(u);
  } else {
    const u = (x - hitAt) / Math.max(1e-4, 1 - hitAt);
    ext = 1 - easeInOut(u);
  }
  return { wind, ext };
}
