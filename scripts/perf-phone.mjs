// Phone-landscape frame-time check: boots at a preset, walks at three spots, prints fps, frame-time
// percentiles, draw calls and triangles. Usage: node scripts/perf-phone.mjs [--url http://127.0.0.1:4173] [--quality low]
// Needs `npx vite preview` running. On SwiftShader the absolute fps is far below a real phone; compare builds.
import { chromium } from '@playwright/test';
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const base = opt('url', 'http://127.0.0.1:4173');
const q = opt('quality', 'low');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const url = `${base}/?debug&quality=${q}`;
await p.goto(url);
await p.evaluate(() => { localStorage.clear(); localStorage.setItem('village-gta-help', '1'); });
await p.goto(url);
await p.waitForSelector('.title [data-a="new"]', { timeout: 180000 });
await p.click('[data-a="new"]');
for (let i = 0; i < 80; i++) {
  if ((await p.evaluate('window.__game.objective()')) === 'c1_sumon' && (await p.evaluate('window.__game.busy()')) === 0) break;
  await p.keyboard.press('Enter');
  await p.waitForTimeout(250);
}
const out = [];
for (const [name, at] of [['bazar', [26, 30]], ['home', [-128, 128]], ['ghat', [44, 14]]]) {
  await p.evaluate((at) => { const G = window.__game.game; G.setEnv({ time: 14, rain: 0 }); G.teleport(at); G.cam.release(); }, at);
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const ft = (window.__ft = []); let last = performance.now(); const f = (t) => { if (window.__ft !== ft) return; ft.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await p.keyboard.down('KeyW');
  await p.waitForTimeout(8000);
  await p.keyboard.up('KeyW');
  const r = await p.evaluate(() => { const ft = window.__ft.slice(1).sort((a, b) => a - b); const pc = (x) => Math.round(ft[Math.min(ft.length - 1, Math.floor(ft.length * x))]); const info = window.__game.info(); return { frames: ft.length, fps: +(1000 / (ft.reduce((a, v) => a + v, 0) / ft.length)).toFixed(2), p50: pc(0.5), p95: pc(0.95), max: Math.round(ft.at(-1)), calls: info.calls, tris: info.tris }; });
  out.push({ name, ...r });
}
console.log(JSON.stringify(out));
await b.close();
