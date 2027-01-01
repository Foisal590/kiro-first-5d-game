import { describe, expect, it } from 'vitest';
import { STAMINA, stepStamina, type StaminaState } from '../src/game/stamina';
import { waterSurface, SWIM_DEPTH, WATER_LEVEL, baseHeight } from '../src/world/height';
import { riverX, POND } from '../src/data/map';

const run = (s: StaminaState, secs: number, i: Parameters<typeof stepStamina>[2]) => {
  const evs: string[] = [];
  for (let t = 0; t < secs; t += 1 / 60) {
    const e = stepStamina(s, 1 / 60, i);
    if (e) evs.push(e);
  }
  return evs;
};

describe('stamina', () => {
  it('sprinting from full runs out in about 9 seconds and leaves you winded', () => {
    const s: StaminaState = { value: 100, winded: false, rest: 0 };
    const evs = run(s, 8.5, { sprinting: true, moving: true, swimming: false, speed: 5.6 });
    expect(s.winded).toBe(false);
    expect(s.value).toBeGreaterThan(0);
    run(s, 1, { sprinting: true, moving: true, swimming: false, speed: 5.6 });
    expect(s.winded).toBe(true);
    expect(evs).toEqual([]);
  });

  it('winded sprint costs nothing and breath recovers at the threshold after a rest', () => {
    const s: StaminaState = { value: 0, winded: true, rest: 0 };
    run(s, 0.5, { sprinting: true, moving: true, swimming: false, speed: 3 });
    expect(s.value).toBe(0);
    const evs = run(s, 3, { sprinting: false, moving: false, swimming: false, speed: 0 });
    expect(evs).toContain('recovered');
    expect(s.value).toBeGreaterThanOrEqual(STAMINA.recoverAt);
  });

  it('walking does not drain; slow swimming drains slowly, sprint swimming fast', () => {
    const a: StaminaState = { value: 50, winded: false, rest: 0 };
    run(a, 2, { sprinting: false, moving: true, swimming: false, speed: 1.7 });
    expect(a.value).toBeGreaterThan(50);
    const b: StaminaState = { value: 100, winded: false, rest: 0 };
    run(b, 4, { sprinting: false, moving: true, swimming: true, speed: 1.5 });
    const c: StaminaState = { value: 100, winded: false, rest: 0 };
    run(c, 4, { sprinting: true, moving: true, swimming: true, speed: 2.6 });
    expect(100 - b.value).toBeCloseTo(STAMINA.swimDrain * 4, 0);
    expect(c.value).toBeLessThan(b.value - 20);
  });
});

describe('water', () => {
  it('the river centre is deep enough to swim and dry land is not', () => {
    const z = 120;
    const x = riverX(z);
    expect(waterSurface(x, z)).toBe(WATER_LEVEL);
    expect(waterSurface(x, z) - baseHeight(x, z)).toBeGreaterThan(SWIM_DEPTH);
    expect(waterSurface(-150, 150)).toBe(-99);
    expect(waterSurface(POND.x, POND.z) - baseHeight(POND.x, POND.z)).toBeGreaterThan(SWIM_DEPTH);
  });
});
