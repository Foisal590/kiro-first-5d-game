import '@fontsource/hind-siliguri/400.css';
import '@fontsource/hind-siliguri/500.css';
import '@fontsource/hind-siliguri/700.css';
import './ui/style.css';
import { Game } from './game/game';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLElement;

function fail(msg: string): void {
  ui.innerHTML = `<div class="loading"><div style="max-width:480px;text-align:center;padding:20px">WebGL could not start.<br/><small>${msg}</small></div></div>`;
}

try {
  const game = new Game(canvas, ui);
  game.boot().catch((e) => {
    console.error(e);
    fail(String(e));
  });
} catch (e) {
  console.error(e);
  fail(String(e));
}

// Installable PWA: register the offline service worker in production builds served over https or localhost.
if (import.meta.env.PROD && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch((e) => console.warn('service worker', e));
  });
}
