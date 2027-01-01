import { describe, expect, it } from 'vitest';
import { isAdaptive, newScaler, pickInitialQuality, scalerStep, SCALER_DEFAULTS, type DetectInput, type ScalerState } from '../src/game/quality';

const base: DetectInput = { isMobile: false, isTablet: false, dpr: 1, cores: 8, deviceMemory: 8, maxTextureSize: 16384, urlOverride: null, setting: 'auto' };
const pick = (o: Partial<DetectInput>) => pickInitialQuality({ ...base, ...o });

describe('pickInitialQuality', () => {
  it('sends software renderers to low', () => {
    expect(pick({ gpuRenderer: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)' })).toBe('low');
    expect(pick({ gpuRenderer: 'llvmpipe (LLVM 15.0.7, 256 bits)' })).toBe('low');
    expect(pick({ gpuRenderer: 'Mesa Software Rasterizer' })).toBe('low');
    expect(pick({ gpuRenderer: 'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0)' })).toBe('low');
  });
  it('sends a desktop with a capable GPU to high', () => {
    expect(pick({ gpuRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)' })).toBe('high');
    expect(pick({ gpuRenderer: 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)' })).toBe('high');
    expect(pick({ gpuRenderer: 'AMD Radeon RX 6700 XT' })).toBe('high');
  });
  it('starts a phone with a capable GPU on medium (never high) and a weak phone on low', () => {
    expect(pick({ isMobile: true, dpr: 3, cores: 8, deviceMemory: 6, gpuRenderer: 'Adreno (TM) 740' })).toBe('medium');
    expect(pick({ isMobile: true, dpr: 3, gpuRenderer: 'Apple GPU' })).toBe('medium');
    expect(pick({ isMobile: true, dpr: 2, cores: 8, deviceMemory: 4, gpuRenderer: 'Mali-G57 MC2' })).toBe('medium');
    expect(pick({ isMobile: true, dpr: 2, cores: 8, deviceMemory: 4, gpuRenderer: 'Some Phone GPU' })).toBe('low');
    expect(pick({ isMobile: true, dpr: 2, gpuRenderer: 'Mali-T720' })).toBe('low');
    expect(pick({ isMobile: true, dpr: 2, gpuRenderer: 'Adreno (TM) 308' })).toBe('low');
    expect(pick({ isMobile: true, deviceMemory: 1, gpuRenderer: 'Adreno (TM) 740' })).toBe('low');
  });
  it('sends a tablet with a capable GPU to high', () => {
    expect(pick({ isTablet: true, dpr: 2, gpuRenderer: 'Apple GPU' })).toBe('high');
  });
  it('picks medium for unknown or integrated desktop GPUs', () => {
    expect(pick({ gpuRenderer: 'Some Unknown GPU 9000' })).toBe('medium');
    expect(pick({ gpuRenderer: '' })).toBe('medium');
    expect(pick({ gpuRenderer: 'ANGLE (Intel, Intel(R) UHD Graphics 620)' })).toBe('medium');
  });
  it('picks low when texture size is tiny', () => {
    expect(pick({ gpuRenderer: 'NVIDIA GeForce RTX 3060', maxTextureSize: 2048 })).toBe('low');
  });
  it('lets ?quality= and a non-auto setting win over detection', () => {
    const sw = 'SwiftShader';
    expect(pick({ gpuRenderer: sw, urlOverride: 'high' })).toBe('high');
    expect(pick({ gpuRenderer: sw, setting: 'medium' })).toBe('medium');
    expect(pick({ gpuRenderer: 'NVIDIA GeForce RTX 3060', urlOverride: 'low', setting: 'high' })).toBe('low');
    expect(pick({ gpuRenderer: sw, urlOverride: 'bogus' })).toBe('low');
  });
  it('adapts only when nothing pins the level', () => {
    expect(isAdaptive(null, 'auto')).toBe(true);
    expect(isAdaptive('high', 'auto')).toBe(false);
    expect(isAdaptive(null, 'low')).toBe(false);
  });
});

function run(s: ScalerState, fps: number, n: number): { s: ScalerState; actions: string[] } {
  const actions: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = scalerStep(s, fps);
    s = r.state;
    if (r.action !== 'none') actions.push(r.action);
  }
  return { s, actions };
}

describe('scalerStep', () => {
  it('ignores a single slow sample', () => {
    const r = run(newScaler('high'), 20, 1);
    expect(r.actions).toEqual([]);
  });
  it('lowers resolution first, then quality, with a cool-down between steps', () => {
    const r = run(newScaler('high'), 20, SCALER_DEFAULTS.downSamples);
    expect(r.actions).toEqual(['dprDown']);
    // cool-down: more slow samples right after do nothing
    const r2 = run(r.s, 20, SCALER_DEFAULTS.cooldownSamples);
    expect(r2.actions).toEqual([]);
    // drain dpr to the floor, then quality drops one level at a time
    const all = run(newScaler('high'), 20, 200);
    expect(all.actions.filter((a) => a === 'qualityDown')).toHaveLength(2);
    expect(all.s.level).toBe('low');
    expect(all.actions.indexOf('dprDown')).toBeLessThan(all.actions.indexOf('qualityDown'));
  });
  it('resets dprScale to 1 after a quality drop', () => {
    let s = newScaler('high');
    let dropped = false;
    for (let i = 0; i < 100 && !dropped; i++) {
      const r = scalerStep(s, 20);
      s = r.state;
      dropped = r.action === 'qualityDown';
    }
    expect(dropped).toBe(true);
    expect(s.level).toBe('medium');
    expect(s.dprScale).toBe(1);
  });
  it('does not step up after short good streaks (hysteresis)', () => {
    let s: ScalerState = { ...newScaler('medium', 'high'), downs: 0 };
    const r = run(s, 60, SCALER_DEFAULTS.upSamples - 1);
    expect(r.actions).toEqual([]);
    s = r.s;
  });
  it('steps quality up conservatively and never above the ceiling', () => {
    const r = run(newScaler('low', 'medium'), 60, 200);
    expect(r.actions).toEqual(['qualityUp']);
    expect(r.s.level).toBe('medium');
  });
  it('restores dpr quickly when fps recovers', () => {
    const down = run(newScaler('high'), 20, SCALER_DEFAULTS.downSamples);
    expect(down.s.dprScale).toBeLessThan(1);
    const up = run(down.s, 60, 40);
    expect(up.actions[0]).toBe('dprUp');
    expect(up.s.dprScale).toBe(1);
  });
  it('stops stepping up after two quality drops, to avoid flapping', () => {
    const down = run(newScaler('high'), 20, 200);
    expect(down.s.downs).toBe(2);
    const up = run({ ...down.s, ceiling: 'high' }, 60, 300);
    expect(up.actions.filter((a) => a === 'qualityUp')).toEqual([]);
  });
  it('stops stepping up once a step up had to be undone, so resizes do not repeat', () => {
    let s = run(newScaler('high'), 20, SCALER_DEFAULTS.downSamples).s;
    expect(s.dprScale).toBeLessThan(1);
    let stepped = false;
    for (let i = 0; i < 40 && !stepped; i++) {
      const r = scalerStep(s, 60);
      s = r.state;
      stepped = r.action === 'dprUp';
    }
    expect(stepped).toBe(true);
    // slow again right after the step up: it steps down and locks
    const again = run(s, 20, SCALER_DEFAULTS.downSamples + SCALER_DEFAULTS.cooldownSamples);
    expect(again.actions).toContain('dprDown');
    expect(again.s.upLocked).toBe(true);
    const later = run(again.s, 60, 300);
    expect(later.actions).toEqual([]);
  });
  it('stays quiet in the dead band', () => {
    const r = run(newScaler('high'), 52, 100);
    expect(r.actions).toEqual([]);
  });
});
