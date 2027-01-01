import { describe, expect, it } from 'vitest';
import { ATTACKS } from '../src/entities/actor';
import { ATTACK_SHAPE, gaitParams, idleParams } from '../src/entities/humanoid';
import { attackCurve } from '../src/entities/animblend';

describe('pose timing', () => {
  it('attack animations peak exactly at the gameplay hit time', () => {
    for (const k of ['punch', 'push', 'lathi', 'kick'] as const) {
      expect(ATTACK_SHAPE[k].dur).toBeCloseTo(ATTACKS[k].dur, 6);
      expect(ATTACK_SHAPE[k].hit).toBeCloseTo(ATTACKS[k].hitAt / ATTACKS[k].dur, 6);
      const peak = attackCurve(ATTACKS[k].hitAt / ATTACKS[k].dur, ATTACK_SHAPE[k].wind, ATTACK_SHAPE[k].hit);
      expect(peak.ext).toBeCloseTo(1, 3);
    }
  });

  it('gait legs alternate and running strides are longer than walking', () => {
    const w = gaitParams(Math.PI / 2, 0, 1);
    const r = gaitParams(Math.PI / 2, 1, 1);
    expect(Math.sign(w.lHipX)).toBe(-Math.sign(w.rHipX));
    expect(Math.abs(r.lHipX)).toBeGreaterThan(Math.abs(w.lHipX));
    expect(r.spineX).toBeGreaterThan(w.spineX);
    // zero amplitude = standing still: legs neutral
    expect(Math.abs(gaitParams(1, 0, 0).lHipX)).toBeLessThan(1e-9);
  });

  it('winded idle bends forward with hands toward the knees', () => {
    const fresh = idleParams(1, 0, 0);
    const tired = idleParams(1, 0, 1);
    expect(tired.spineX).toBeGreaterThan(fresh.spineX + 0.5);
    expect(tired.lShX).toBeLessThan(fresh.lShX - 0.6);
  });
});
