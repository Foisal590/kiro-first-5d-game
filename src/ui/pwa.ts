// Phone web-app helpers: fullscreen + landscape lock, install prompt, rotate-to-landscape hint.
import { getLang } from '../core/i18n';
import { icon } from './icons';

type InstallEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallEvent;
  listeners.forEach((f) => f());
});
addEventListener('appinstalled', () => {
  deferred = null;
  listeners.forEach((f) => f());
});

export function canInstall(): boolean {
  return deferred !== null;
}
export function onInstallChange(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const d = deferred;
  deferred = null;
  await d.prompt();
  const r = await d.userChoice.catch(() => ({ outcome: 'dismissed' }));
  listeners.forEach((f) => f());
  return r.outcome === 'accepted';
}

export function isStandalone(): boolean {
  return matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Fullscreen then landscape lock. Must run inside a tap; silently does nothing where unsupported (iOS Safari). */
export async function fullscreenLandscape(): Promise<void> {
  try {
    const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
    if (!document.fullscreenElement) {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else await el.webkitRequestFullscreen?.();
    }
    const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await o.lock?.('landscape');
  } catch {
    /* not allowed here: the rotate hint covers it */
  }
}

export function toggleFullscreen(): void {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  else void fullscreenLandscape();
}

/** Portrait phones get a hint to turn sideways (the HUD and touch controls are laid out for landscape). */
export function rotateHint(root: HTMLElement): void {
  const e = document.createElement('div');
  e.className = 'rotate';
  const render = () => {
    const bn = getLang() === 'bn';
    e.innerHTML = `<div class="rot-card"><svg class="phone-ico" viewBox="0 0 48 48" aria-hidden="true"><rect x="16" y="6" width="16" height="30" rx="3"/><path d="M8 34a16 16 0 0 0 24 8M32 42l-1-5 5 1"/></svg>
      <p>${bn ? 'ফোনটা আড়াআড়ি ঘোরাও' : 'Turn your phone sideways'}</p><small>${bn ? 'গেমটা ল্যান্ডস্কেপে খেলার জন্য বানানো' : 'The game is built for landscape'}</small>
      <button class="btn" type="button">${icon('play', 16)}${bn ? 'এভাবেই চালাও' : 'Play anyway'}</button></div>`;
    (e.querySelector('button') as HTMLElement).onclick = () => e.classList.add('dismissed');
  };
  render();
  root.appendChild(e);
  addEventListener('orientationchange', render);
}
