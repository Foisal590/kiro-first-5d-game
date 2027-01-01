// Pure quality logic (no THREE or DOM imports, so vitest can run it): initial preset
// detection from device hints, and the adaptive scaler step used by Game.adapt().

export type QualityName = 'low' | 'medium' | 'high';
export type QualitySetting = 'auto' | QualityName;

export interface DetectInput {
  isMobile: boolean;
  isTablet: boolean;
  /** window.devicePixelRatio */
  dpr: number;
  /** navigator.hardwareConcurrency */
  cores?: number;
  /** navigator.deviceMemory in GB (Chromium only) */
  deviceMemory?: number;
  /** WEBGL_debug_renderer_info UNMASKED_RENDERER_WEBGL, empty if unavailable */
  gpuRenderer?: string;
  maxTextureSize?: number;
  /** ?quality= value, anything not low|medium|high is ignored */
  urlOverride?: string | null;
  /** Settings.quality */
  setting?: string | null;
}

const NAMES: QualityName[] = ['low', 'medium', 'high'];
export const isQualityName = (v: unknown): v is QualityName => typeof v === 'string' && (NAMES as string[]).includes(v);

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|microsoft basic render|basic render driver|mesa offscreen|lavapipe|virtualbox|vmware|svga3d|parallels/i;
// Old or very weak mobile GPUs.
const WEAK_MOBILE =
  /mali-?4\d\d|mali-?t[0-8]\d\d|mali-?g(31|51|52)\b|adreno\s*\(?tm\)?\s*[2345][0-4]\d\b|adreno\s*\(?tm\)?\s*5[01]\d\b|powervr\s*(sgx|ge8|rogue g)|vivante|videocore|tegra\s*[234]\b|apple a[5-9]\b|apple a1[0-1]\b/i;
// GPUs we know can hold 60 fps at High: discrete desktop cards, Apple Silicon, recent mobile GPUs.
const CAPABLE =
  /nvidia|geforce|\brtx\b|\bgtx\b|quadro|radeon\s*(rx|pro|vii|r9|hd\s*[5-9]\d\d\d)|amd radeon\s*(rx|pro)|intel\(r\)\s*arc|intel arc|iris\s*xe|iris\(r\)\s*xe|iris\s*pro|apple\s*(m\d|gpu)|apple a1[2-9]|adreno\s*\(?tm\)?\s*(6[3-9]\d|7\d\d|8\d\d)|mali-?g(57|68|71|72|76|77|78|310|510|610|615|710|715|720|810|910|925)|immortalis|xclipse|powervr\s*(bxm|cxt|dxt)/i;

export function isSoftwareRenderer(gpu: string | undefined): boolean {
  return !!gpu && SOFTWARE.test(gpu);
}

/** Picks the starting preset. Overrides always win: ?quality= first, then a non-auto setting. */
export function pickInitialQuality(i: DetectInput): QualityName {
  if (isQualityName(i.urlOverride)) return i.urlOverride;
  if (isQualityName(i.setting)) return i.setting;
  const gpu = i.gpuRenderer ?? '';
  if (isSoftwareRenderer(gpu)) return 'low';
  if (i.maxTextureSize !== undefined && i.maxTextureSize < 4096) return 'low';
  if (i.deviceMemory !== undefined && i.deviceMemory <= 1) return 'low';
  if (WEAK_MOBILE.test(gpu)) return 'low';
  const capable = CAPABLE.test(gpu);
  if (i.isMobile) {
    // Phones throttle under sustained load and their screens are small: smooth frames matter more than
    // the extra effects, so a phone never starts on High (it can still be chosen in Settings).
    if (capable) return i.deviceMemory !== undefined && i.deviceMemory <= 2 ? 'low' : 'medium';
    if ((i.cores ?? 0) >= 8 && (i.deviceMemory ?? 4) >= 6) return 'medium';
    return 'low';
  }
  if (i.isTablet) {
    if (capable) return 'high';
    // Unknown mobile GPU: trust CPU cores and memory as a rough proxy.
    if ((i.cores ?? 0) >= 8 && (i.deviceMemory ?? 4) >= 4) return 'high';
    if ((i.cores ?? 8) <= 4 || (i.deviceMemory ?? 4) <= 2) return 'low';
    return 'medium';
  }
  if (capable) return 'high';
  if (i.cores !== undefined && i.cores <= 2) return 'low';
  if (/intel.*(uhd|hd graphics|gma)|hd graphics/i.test(gpu)) return 'medium';
  return 'medium';
}

/** Adaptation runs only when nothing pins the level. */
export function isAdaptive(urlOverride: string | null | undefined, setting: string | null | undefined): boolean {
  return !isQualityName(urlOverride) && !isQualityName(setting);
}

export type ScalerAction = 'none' | 'dprDown' | 'dprUp' | 'qualityDown' | 'qualityUp';

export interface ScalerState {
  level: QualityName;
  /** highest level the adaptive scaler may step back up to */
  ceiling: QualityName;
  dprScale: number;
  lowRun: number;
  highRun: number;
  cooldown: number;
  /** number of qualityDown steps so far; after two, stepping up is disabled to stop flapping */
  downs: number;
  /** samples since the last step up (large when there was none) */
  sinceUp: number;
  /** set once a step up had to be undone soon after: no more steps up, so the game stops hitching on resizes */
  upLocked: boolean;
}

export interface ScalerConfig {
  /** fps below this counts as a slow sample */
  lowFps: number;
  /** fps above this counts as a fast sample */
  highFps: number;
  downSamples: number;
  upSamples: number;
  /** samples to ignore after any action */
  cooldownSamples: number;
  /** a step down within this many samples of a step up counts as a failed step up */
  upProbation: number;
  minDpr: number;
  dprStepDown: number;
  dprStepUp: number;
}

export const SCALER_DEFAULTS: ScalerConfig = {
  lowFps: 46,
  highFps: 58,
  downSamples: 3,
  upSamples: 20,
  cooldownSamples: 4,
  upProbation: 20,
  minDpr: 0.62,
  dprStepDown: 0.12,
  dprStepUp: 0.08,
};

export function newScaler(level: QualityName, ceiling: QualityName = level): ScalerState {
  return { level, ceiling, dprScale: 1, lowRun: 0, highRun: 0, cooldown: 0, downs: 0, sinceUp: 1e6, upLocked: false };
}

const rank = (q: QualityName) => NAMES.indexOf(q);

/** Feed one fps sample (roughly one per second). Returns the new state and the action to apply. */
export function scalerStep(s: ScalerState, fps: number, cfg: ScalerConfig = SCALER_DEFAULTS): { state: ScalerState; action: ScalerAction } {
  const n: ScalerState = { ...s };
  n.sinceUp++;
  const down = (): void => {
    if (n.sinceUp <= cfg.upProbation) n.upLocked = true;
  };
  if (n.cooldown > 0) {
    n.cooldown--;
    n.lowRun = 0;
    n.highRun = 0;
    return { state: n, action: 'none' };
  }
  if (fps < cfg.lowFps) {
    n.lowRun++;
    n.highRun = 0;
  } else if (fps > cfg.highFps) {
    n.highRun++;
    n.lowRun = 0;
  } else {
    // dead band: neither run grows, but a slow streak is not cleared by one decent sample
    n.highRun = 0;
  }
  if (n.lowRun >= cfg.downSamples) {
    n.lowRun = 0;
    if (n.dprScale - cfg.dprStepDown >= cfg.minDpr - 1e-6) {
      n.dprScale = Math.max(cfg.minDpr, +(n.dprScale - cfg.dprStepDown).toFixed(3));
      n.cooldown = cfg.cooldownSamples;
      down();
      return { state: n, action: 'dprDown' };
    }
    if (n.level !== 'low') {
      n.level = NAMES[rank(n.level) - 1];
      n.dprScale = 1;
      n.downs++;
      n.cooldown = cfg.cooldownSamples;
      down();
      return { state: n, action: 'qualityDown' };
    }
    return { state: n, action: 'none' };
  }
  if (!n.upLocked && n.highRun >= cfg.upSamples * (n.dprScale < 1 ? 0.3 : 1)) {
    if (n.dprScale < 1) {
      n.highRun = 0;
      n.dprScale = Math.min(1, +(n.dprScale + cfg.dprStepUp).toFixed(3));
      n.cooldown = cfg.cooldownSamples;
      n.sinceUp = 0;
      return { state: n, action: 'dprUp' };
    }
    if (n.downs < 2 && rank(n.level) < rank(n.ceiling)) {
      n.highRun = 0;
      n.level = NAMES[rank(n.level) + 1];
      n.cooldown = cfg.cooldownSamples * 2;
      n.sinceUp = 0;
      return { state: n, action: 'qualityUp' };
    }
  }
  return { state: n, action: 'none' };
}
