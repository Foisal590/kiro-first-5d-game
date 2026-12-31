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
