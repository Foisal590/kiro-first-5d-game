import { SAVE_VERSION, newGame, type GameState } from '../game/state';

const KEY = 'village-gta-save';
const SETTINGS_KEY = 'village-gta-settings';

export interface SaveBlob {
  state: GameState;
  pos: { x: number; z: number; yaw: number };
  savedAt: number;
}

export interface Settings {
  lang: 'bn' | 'en';
  quality: 'auto' | 'low' | 'medium' | 'high';
  master: number;
  music: number;
  voice: number;
  sensitivity: number;
  invertY: boolean;
  subtitles: boolean;
  /** phone vibration on hits, thunder, greetings */
  haptics: boolean;
  /** reduced camera motion: no dolly drift, crane shots or strong shake */
  calmCamera: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  lang: 'bn',
  quality: 'auto',
  master: 0.9,
  music: 0.55,
  voice: 1,
  sensitivity: 1,
  invertY: false,
  subtitles: true,
  haptics: true,
  calmCamera: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
};

function storage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function saveGame(b: SaveBlob): void {
  storage()?.setItem(KEY, JSON.stringify(b));
}

export function loadGame(): SaveBlob | null {
  const raw = storage()?.getItem(KEY);
  if (!raw) return null;
  try {
    const b = JSON.parse(raw) as SaveBlob;
    if (!b.state || b.state.version !== SAVE_VERSION) return migrate(b);
    return b;
  } catch {
    return null;
  }
}

/** Fill any fields added in newer versions with defaults. */
function migrate(b: SaveBlob): SaveBlob | null {
  if (!b?.state) return null;
  const fresh = newGame(b.state.lang ?? 'bn');
  const state = { ...fresh, ...b.state, version: SAVE_VERSION } as GameState;
  state.side = { ...fresh.side, ...(b.state.side ?? {}) };
  state.meters = { ...fresh.meters, ...(b.state.meters ?? {}) };
  return { ...b, state };
}

export function hasSave(): boolean {
  return !!storage()?.getItem(KEY);
}

export function clearSave(): void {
  storage()?.removeItem(KEY);
}

export function loadSettings(): Settings {
  try {
    const raw = storage()?.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  storage()?.setItem(SETTINGS_KEY, JSON.stringify(s));
}
