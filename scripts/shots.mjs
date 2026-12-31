// Screenshot + renderer.info capture for before/after graphics comparison.
// Usage: node scripts/shots.mjs --out artifacts/graphics --prefix before --profile desktop --quality high [--only title,ghat] [--nopng] [--url http://127.0.0.1:4173]
// Needs `npx vite preview --host 127.0.0.1 --port 4173 --strictPort` running. SwiftShader is slow (3-9 fps), so waits are frame based.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d;
};
const out = opt('out', 'artifacts/graphics');
const prefix = opt('prefix', 'before');
const profile = opt('profile', 'desktop');
const quality = opt('quality', 'high');
const base = opt('url', 'http://127.0.0.1:4173');
const only = opt('only', '') ? opt('only', '').split(',') : null;
const noPng = argv.includes('--nopng');
if (!['desktop', 'mobile'].includes(profile) || !['low', 'medium', 'high'].includes(quality)) throw new Error('bad --profile or --quality');
fs.mkdirSync(out, { recursive: true });

// same formulas as src/data/map.ts (riverX) and LOC
const riverX = (z) => 62 + 14 * Math.sin(z / 55) + 4 * Math.sin(z / 17);
const LOC = { ghat: [44, 14], bazar: [26, 34], chaDokan: [4, 6], devHouse: [-74, 128] };
// first dotola matir bari of ward hub 0 (i=1 of 6 houses, angle ~60 deg, radius 13-20)
const HUB0 = [-150, -150];
const dotolaAngle = Math.PI / 3;

const SPOTS = [
  { name: 'title' },
  { name: 'ghat', at: LOC.ghat, hour: 14 },
  { name: 'bazar', at: LOC.bazar, hour: 14 },
  { name: 'closeup', at: [30, -6], hour: 14, kind: 'closeup' },
  { name: 'dotola', at: HUB0, hour: 14, kind: 'dotola' },
  { name: 'devhouse', at: LOC.devHouse, hour: 14, kind: 'devhouse' },
  { name: 'devsign', at: LOC.devHouse, hour: 14, kind: 'devsign' },
  { name: 'river', at: [riverX(20) - 22, 20], hour: 14, kind: 'river' },
  { name: 'rain', at: LOC.chaDokan, hour: 14, kind: 'rain' },
  { name: 'night', at: LOC.bazar, hour: 23 },
  { name: 'golden', at: LOC.ghat, hour: 17.3 },
];

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(profile === 'mobile' ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const url = `${base}/?debug&quality=${quality}`;
await page.goto(url);
await page.evaluate(() => localStorage.clear());
const t0 = Date.now();
await page.goto(url);
await page.waitForSelector('.title [data-a="new"]', { timeout: 180000 });
const bootMs = Date.now() - t0;
console.log(`boot to title ${bootMs} ms (${profile}/${quality})`);

// pin the preset: with settings.quality 'auto' the game lowers quality/dpr when SwiftShader is slow
await page.evaluate((q) => { const G = window.__game.game; G.settings.quality = q; G.dprScale = 1; G.resize(); }, quality);
const frames = (n) => page.evaluate((n) => new Promise((res) => { let c = 0; const f = () => (++c >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const result = { bootMs, spots: {} };

async function capture(name) {
  await frames(14);
  await page.waitForTimeout(600);
  const info = await page.evaluate(() => ({ ...window.__game.info(), fps: Math.round(window.__game.fps() * 10) / 10 }));
  result.spots[name] = info;
  console.log(name, JSON.stringify(info));
  if (!noPng) await page.screenshot({ path: path.join(out, `${prefix}-${profile}-${name}.png`) });
}

const want = (n) => !only || only.includes(n);
if (want('title')) {
  await page.waitForTimeout(2500);
  await capture('title');
}
await page.click('[data-a="new"]');
await page.waitForTimeout(3000);
// skip the arrival cutscene dialogue so no letterbox/dialogue box covers the shots
for (let i = 0; i < 8; i++) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(900);
}

// the controls help modal can open late on a slow renderer; close it so it never covers a shot
const closeHelp = async () => {
  for (let i = 0; i < 3; i++) {
    const b = page.locator('button:has-text("বুঝেছি")');
    if (!(await b.count())) return;
    await b.first().click().catch(() => {});
    await page.waitForTimeout(400);
  }
};
// on a slow software renderer the chapter card (and its establishing crane) can land after the
// cutscene keys above; wait until the game is idle so it cannot replace the first scripted camera
for (let i = 0; i < 40 && (await page.evaluate(() => window.__game.busy())); i++) {
  await page.keyboard.press('Enter');
  await closeHelp();
  await page.waitForTimeout(500);
}
await page.waitForTimeout(800);
for (const s of SPOTS.slice(1)) {
  if (!want(s.name)) continue;
  await closeHelp();
  await page.evaluate(({ s, dotolaAngle }) => {
    const w = window.__game, G = w.game;
    G.busy = 99;
    G.setEnv({ time: s.hour, rain: 0, season: s.kind === 'rain' ? 'borsha' : 'hemonto', fog: 0.15 });
    G.world.env.rain = s.kind === 'rain' ? 1 : 0;
    G.world.env.rainTarget = s.kind === 'rain' ? 1 : 0;
    G.mud = s.kind === 'rain' ? 1 : 0;
    G.teleport(s.at);
    G.cam.release();
    const gy = (x, z) => w.ground(x, z);
    if (s.kind === 'closeup') w.cast('rahim', 30, -6, Math.PI / 2);
    if (s.kind === 'devhouse') {
      // the landmark point is inside the house; view it from outside
      const [x, z] = s.at;
      G.teleport([x - 9, z + 9]);
      w.shot([x - 17, gy(x - 17, z + 17) + 5, z + 17], [x, gy(x, z) + 3, z]);
    } else if (s.kind === 'devsign') {
      // the yard sign (x+6.5, z+7.2) and the wall sign over the door, from the front
      const [x, z] = s.at;
      G.teleport([x + 4, z + 14]);
      w.shot([x + 3, gy(x + 3, z + 14) + 3.2, z + 15], [x + 1.5, gy(x, z) + 2.3, z + 5]);
    } else if (s.kind === 'dotola') {
      const r = 16.5;
      const hx = s.at[0] + Math.cos(dotolaAngle) * r, hz = s.at[1] + Math.sin(dotolaAngle) * r;
      const cx = s.at[0] + Math.cos(dotolaAngle) * 2, cz = s.at[1] + Math.sin(dotolaAngle) * 2;
      G.teleport([cx, cz]);
      w.shot([cx - 5, gy(cx, cz) + 3.6, cz - 1], [hx, gy(hx, hz) + 3, hz]);
    } else if (s.kind === 'river') {
      const [x, z] = s.at;
      const rx = (zz) => 62 + 14 * Math.sin(zz / 55) + 4 * Math.sin(zz / 17);
      w.shot([x, gy(x, z) + 5, z], [rx(z - 12) + 2, 0.5, z - 12]);
    }
  }, { s, dotolaAngle });
  if (s.kind === 'closeup') {
    await frames(6);
    await page.evaluate(() => {
      const w = window.__game;
      const r = w.actorPos('rahim');
      const G = w.game;
      const f = [Math.sin(r.yaw), Math.cos(r.yaw)];
      const side = [f[1], -f[0]];
      w.cast('sumon', r.x + side[0] * 1.1 - f[0] * 0.2, r.z + side[1] * 1.1 - f[1] * 0.2, r.yaw + 0.3);
      // follow camera orbiting to the front of Rahim (cam yaw = his yaw puts the boom ahead of him)
      G.cam.release();
      G.cam.yaw = r.yaw;
      G.cam.pitch = 0.1;
    });
  }
  await capture(s.name);
}
console.log('errors:', errors.slice(0, 10).join(' | ') || 'none');
await browser.close();

// merge into <out>/<prefix>-info.json keyed by profile -> quality
const file = path.join(out, `${prefix}-info.json`);
const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
all[profile] ??= {};
all[profile][quality] = { ...(all[profile][quality] ?? {}), bootMs, spots: { ...(all[profile][quality]?.spots ?? {}), ...result.spots } };
fs.writeFileSync(file, JSON.stringify(all, null, 2) + '\n');
if (errors.length) process.exitCode = 0;
