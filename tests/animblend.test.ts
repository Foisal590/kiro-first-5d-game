import { describe, expect, it } from 'vitest';
import { Spring, StateBlender, LOCO_TAU, attackCurve, damp, dampAngle, locomotionTarget, strideRate, STRIDE_RUN, STRIDE_WALK, type LocoState } from '../src/entities/animblend';

const KEYS: LocoState[] = ['idle', 'walk', 'run', 'fight', 'ride', 'talk'];
const sum = (b: StateBlender<LocoState>) => KEYS.reduce((s, k) => s + b.w[k], 0);

describe('smoothing', () => {
  it('damp converges and does not overshoot', () => {
    let x = 0;
    for (let i = 0; i < 200; i++) {
      x = damp(x, 1, 0.1, 1 / 60);
      expect(x).toBeLessThanOrEqual(1);
    }
    expect(x).toBeGreaterThan(0.999);
  });
  it('damp is frame-rate independent', () => {
    let a = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 1, 0.2, 1 / 60);
    let b = 0;
    for (let i = 0; i < 15; i++) b = damp(b, 1, 0.2, 1 / 15);
    expect(a).toBeCloseTo(b, 6);
  });
  it('dampAngle takes the short way round', () => {
    const r = dampAngle(3.0, -3.0, 0.1, 0.05);
    expect(r).toBeGreaterThan(3.0);
  });
});

describe('StateBlender', () => {
  it('weights always sum to 1 and stay in 0..1', () => {
    const b = new StateBlender<LocoState>(KEYS, LOCO_TAU, 'idle');
    const seq: Array<LocoState | Partial<Record<LocoState, number>>> = ['walk', 'run', 'fight', { walk: 0.3, run: 0.9 }, 'ride', 'talk', 'idle'];
    for (const t of seq) {
      for (let i = 0; i < 40; i++) {
        b.update(1 / 30, t);
        expect(sum(b)).toBeCloseTo(1, 6);
        for (const k of KEYS) {
          expect(b.w[k]).toBeGreaterThanOrEqual(0);
          expect(b.w[k]).toBeLessThanOrEqual(1 + 1e-9);
        }
      }
    }
  });
  it('converges to the target state', () => {
    const b = new StateBlender<LocoState>(KEYS, LOCO_TAU, 'idle');
    for (let i = 0; i < 120; i++) b.update(1 / 30, 'run');
    expect(b.w.run).toBeGreaterThan(0.99);
    expect(b.dominant()).toBe('run');
  });
  it('does not snap on a state change: per frame step stays small', () => {
    const b = new StateBlender<LocoState>(KEYS, LOCO_TAU, 'idle');
    for (let i = 0; i < 30; i++) b.update(1 / 60, 'walk');
    let prev = b.w.walk;
    let maxStep = 0;
    for (let i = 0; i < 60; i++) {
      b.update(1 / 60, 'fight');
      maxStep = Math.max(maxStep, Math.abs(b.w.walk - prev));
      prev = b.w.walk;
    }
    expect(maxStep).toBeLessThan(0.4);
    // and it genuinely takes more than one frame
    const c = new StateBlender<LocoState>(KEYS, LOCO_TAU, 'walk');
    c.update(1 / 60, 'fight');
    expect(c.w.fight).toBeGreaterThan(0);
    expect(c.w.fight).toBeLessThan(0.5);
    expect(c.w.walk).toBeGreaterThan(0.5);
  });
  it('an all-zero target falls back to the first key', () => {
    const b = new StateBlender<LocoState>(KEYS, 0.1, 'run');
    for (let i = 0; i < 100; i++) b.update(1 / 30, {});
    expect(b.w.idle).toBeGreaterThan(0.99);
  });
});

describe('locomotion and stride sync', () => {
  it('locomotion weights sum to 1 and are continuous in speed', () => {
    let prev = locomotionTarget(0);
    for (let s = 0.01; s < 8; s += 0.01) {
      const t = locomotionTarget(s);
      expect(t.idle + t.walk + t.run).toBeCloseTo(1, 9);
      expect(Math.abs(t.walk - prev.walk)).toBeLessThan(0.05);
      prev = t;
    }
    expect(locomotionTarget(0).idle).toBe(1);
    expect(locomotionTarget(1.7).walk).toBeGreaterThan(0.9);
    expect(locomotionTarget(6).run).toBe(1);
  });
  it('stride rate matches speed over stride length (no foot slide) and has no jump at the walk/run join', () => {
    expect(strideRate(1.9, 0)).toBeCloseTo(Math.PI * 2, 6);
    expect((strideRate(3.3, 1) * STRIDE_RUN) / (Math.PI * 2)).toBeCloseTo(3.3, 6);
    expect(strideRate(0, 0)).toBe(0);
    // feet travel the same distance per cycle in both gaits
    const walkDist = (strideRate(2, 0) * STRIDE_WALK) / (Math.PI * 2) / 2;
    expect(walkDist).toBeCloseTo(1, 6);
  });
  it('phase integrated from a speed ramp is continuous and monotonic', () => {
    let ph = 0;
    let prev = 0;
    let maxJump = 0;
    for (let i = 0; i < 600; i++) {
      const s = Math.min(6, i * 0.02);
      const run = locomotionTarget(s).run;
      ph += strideRate(s, run) / 60;
      expect(ph).toBeGreaterThanOrEqual(prev);
      maxJump = Math.max(maxJump, ph - prev);
      prev = ph;
    }
    expect(maxJump).toBeLessThan(0.35);
    expect(STRIDE_RUN).toBeGreaterThan(STRIDE_WALK);
  });
});

describe('attackCurve', () => {
  it('is continuous, starts and ends at rest and peaks at the hit time', () => {
    const hit = 0.5;
    let prev = attackCurve(0, 0.25, hit);
    expect(prev.wind).toBe(0);
    expect(prev.ext).toBe(0);
    let peak = { p: 0, ext: 0 };
    for (let i = 1; i <= 1000; i++) {
      const p = i / 1000;
      const c = attackCurve(p, 0.25, hit);
      expect(Math.abs(c.wind - prev.wind)).toBeLessThan(0.05);
      expect(Math.abs(c.ext - prev.ext)).toBeLessThan(0.05);
      if (c.ext > peak.ext) peak = { p, ext: c.ext };
      prev = c;
    }
    expect(prev.ext).toBeCloseTo(0, 6);
    expect(peak.p).toBeCloseTo(hit, 2);
    expect(peak.ext).toBeCloseTo(1, 2);
  });
  it('winds up before the hit and recovers slower than it strikes', () => {
    expect(attackCurve(0.25, 0.25, 0.5).wind).toBeCloseTo(1, 6);
    expect(attackCurve(0.6, 0.25, 0.5).ext).toBeGreaterThan(0.5);
  });
});

describe('Spring', () => {
  it('settles on the target without blowing up, even with huge dt or stiffness', () => {
    for (const [freq, zeta, dt] of [[3, 0.3, 1 / 60], [8, 0.2, 1 / 15], [40, 0.05, 0.1], [100, 0.01, 1]]) {
      const s = new Spring(0);
      let maxAbs = 0;
      for (let i = 0; i < 600; i++) {
        const x = s.step(dt, 1, freq, zeta);
        expect(Number.isFinite(x)).toBe(true);
        maxAbs = Math.max(maxAbs, Math.abs(x));
      }
      expect(maxAbs).toBeLessThan(2.5);
      expect(s.x).toBeCloseTo(1, 1);
    }
  });
  it('underdamped spring overshoots, critically damped does not', () => {
    const a = new Spring(0);
    let over = 0;
    for (let i = 0; i < 120; i++) over = Math.max(over, a.step(1 / 120, 1, 3, 0.15));
    expect(over).toBeGreaterThan(1.05);
    const b = new Spring(0);
    let over2 = 0;
    for (let i = 0; i < 240; i++) over2 = Math.max(over2, b.step(1 / 120, 1, 3, 1.4));
    expect(over2).toBeLessThanOrEqual(1.0001);
  });
  it('lags a moving target (secondary motion trails)', () => {
    const s = new Spring(0);
    s.step(1 / 60, 1, 4, 0.4);
    expect(s.x).toBeLessThan(0.2);
    expect(s.x).toBeGreaterThan(0);
  });
});
