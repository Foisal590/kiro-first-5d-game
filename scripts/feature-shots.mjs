// Feature verification shots: drives real key input in a production build and saves screenshots + JSON.
// Usage: node scripts/feature-shots.mjs [--only swim,sprint] [--profile desktop|mobile] [--quality low|medium|high] [--out artifacts/features]
// Needs `npx vite preview --host 127.0.0.1 --port 4173 --strictPort` running.
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const opt = (k, d) => {
  const i = argv.indexOf(`--${k}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const out = opt('out', 'artifacts/features');
const profile = opt('profile', 'desktop');
const quality = opt('quality', 'medium');
const only = opt('only', '') ? opt('only', '').split(',') : null;
fs.mkdirSync(out, { recursive: true });
const riverX = (z) => 62 + 14 * Math.sin(z / 55) + 4 * Math.sin(z / 17);

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext(profile === 'mobile' ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: +opt('w', '1280'), height: +opt('h', '720') } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const url = `http://127.0.0.1:4173/?debug&quality=${quality}&speed=${opt("speed", "8")}`;
await page.goto(url);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('village-gta-help', '1'); });
await page.goto(url);
await page.waitForSelector('.title [data-a="new"]', { timeout: 180000 });
const result = {};
const want = (n) => !only || only.includes(n);
const ev = (f, a) => page.evaluate(f, a);
const shot = (n) => page.screenshot({ path: path.join(out, `${profile}-${n}.png`) });
const frames = (n) => ev((n) => new Promise((res) => { let c = 0; const f = () => (++c >= n ? res() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

if (want('title')) {
  await page.waitForTimeout(2000);
  await shot('title');
}
await page.click('[data-a="new"]');
await page.waitForTimeout(2500);
for (let i = 0; i < 10; i++) {
  await page.keyboard.press('Enter');
  await page.waitForTimeout(700);
}
// free control: day, clear, no story NPC interference
const free = (at, hour = 14) => ev(({ at, hour }) => {
  const G = window.__game.game;
  G.setEnv({ time: hour, rain: 0, fog: 0.1 });
  G.world.env.rain = 0;
  G.teleport(at);
  G.cam.release();
}, { at, hour });
const pstate = () => ev(() => { const p = window.__game.game.player(); return { x: p.x, y: p.y, z: p.z, speed: p.speed, swimming: p.swimming, stamina: Math.round(p.stamina), winded: p.winded, pose: p.anim.pose, fps: Math.round(window.__game.fps() * 10) / 10, busy: window.__game.busy() }; });

if (want('sprint')) {
  await free([-10, -100]);
  await frames(5);
  await page.keyboard.down('KeyW');
  await page.keyboard.down('ShiftLeft');
  const samples = [];
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(700);
    samples.push(await pstate());
    if (samples.at(-1).winded) break;
  }
  await shot('sprint-winded-moving');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(1200);
  const still = await pstate();
  await ev(() => { const G = window.__game.game; const p = G.player(); G.cam.yaw = p.yaw + 2.4; G.cam.pitch = 0.15; });
  await frames(10);
  await shot('sprint-winded-still');
  result.sprint = { samples, still };
}

if (want('swim')) {
  const z = 130;
  await free([riverX(z) - 20, z]);
  await ev(() => { const G = window.__game.game; G.cam.yaw = -Math.PI / 2; });
  await frames(5);
  await page.keyboard.down('KeyW');
  const samples = [];
  for (let i = 0; i < 18; i++) {
    await page.waitForTimeout(600);
    samples.push(await pstate());
    if (samples.at(-1).swimming && i > 8) break;
  }
  await page.keyboard.down('ShiftLeft');
  await page.waitForTimeout(1500);
  samples.push(await pstate());
  await ev(() => { const G = window.__game.game; const p = G.player(); G.cam.yaw = p.yaw + 2.2; G.cam.pitch = 0.25; G.cam.autoT = 5; });
  await frames(8);
  await shot('swim-crawl');
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(1500);
  samples.push(await pstate());
  await shot('swim-tread');
  result.swim = { samples };
}

const vstate = () => ev(() => { const G = window.__game.game; const v = G.playerVehicle; const p = G.player(); return { vehicle: v ? v.type : null, x: v ? v.x : p.x, z: v ? v.z : p.z, speed: v ? Math.round(v.speed * 100) / 100 : 0, pose: p.anim.pose, swimming: p.swimming }; });
const ride = async (name, at, yaw, holdMs) => {
  await free(at);
  await ev((yaw) => { const G = window.__game.game; G.cam.yaw = yaw; }, yaw);
  await frames(4);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(800);
  const s0 = { ...(await vstate()), busy: await ev(() => window.__game.busy()), controls: await ev(() => window.__game.game.controls), prompt: await ev(() => document.querySelector('.prompt:not([hidden])')?.textContent ?? null), modal: await ev(() => document.querySelector('.modal-wrap, .dialogue:not([hidden])')?.className ?? null) };
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(holdMs);
  const s1 = await vstate();
  await ev(() => { const G = window.__game.game; const v = G.playerVehicle; if (v) { G.cam.yaw = v.yaw + 2.0; G.cam.pitch = 0.22; G.cam.autoT = 6; } });
  await frames(6);
  await shot(name);
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(800);
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(800);
  const s2 = await vstate();
  result[name] = { s0, s1, s2 };
};
if (want('bike')) await ride('bike', [-28, -14 + 2], Math.PI, 5000);
if (want('boat')) await ride('boat', [58, 18], -Math.PI / 2, 7000);

const look = (pos, at) => ev(({ pos, at }) => { const w = window.__game; w.shot([pos[0], w.ground(pos[0], pos[1]) + pos[2], pos[1]], [at[0], w.ground(at[0], at[1]) + at[2], at[1]]); }, { pos, at });
if (want('villages')) {
  await free([-150, 140]);
  await frames(6);
  await free([150, 140]);
  await frames(4);
  await page.waitForTimeout(400);
  result.place = await ev(() => ({ text: document.querySelector('.place')?.textContent, on: document.querySelector('.place')?.classList.contains('on') }));
  await shot('place-banner');
  await page.keyboard.press('KeyN');
  await page.waitForSelector('.mapview', { timeout: 20000 });
  await page.waitForTimeout(600);
  result.mapLabels = await ev(() => [...document.querySelectorAll('.mapbox .vl b')].map((e) => e.textContent));
  await shot('map');
  await page.keyboard.press('KeyN');
  await page.waitForTimeout(800);
  result.mapClosed = await ev(() => !document.querySelector('.mapview'));
  // welcome gate into Nijampur and the hamlet sign at Laksmipur
  await free([-96, 104]);
  await ev(() => { window.__game.game.busy = 99; });
  await look([-98, 106, 2.2], [-108, 116.4, 3.2]);
  await frames(8);
  await shot('gate');
  await look([-197, 107, 2.5], [-202, 101, 1.8]);
  await frames(8);
  await shot('hamlet-laksmipur');
  await ev(() => { const G = window.__game.game; G.busy = 0; G.cam.release(); });
}

if (want('visit')) {
  // jump to chapter 6 and fast-forward the director to the chairman's visit objective
  await ev(() => { window.__game.game.director.jumpTo(6); });
  for (let i = 0; i < 160; i++) {
    const o = await ev(() => window.__game.objective());
    if (o === 'c6_visit') break;
    if (o && (await ev(() => window.__game.phase())) === 'active') await ev(() => window.__game.complete());
    const btn = page.locator('.modal-wrap .btn.primary, .chapter-card');
    if (await btn.count()) await btn.first().click({ force: true, timeout: 1500 }).catch(() => {});
    else await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
  }
  result.visitObjective = await ev(() => window.__game.objective());
  const spots = [[-146, 150, 'hug'], [-153, 152.5, 'handshake'], [-148.5, 156, 'chocolate']];
  result.visit = [];
  for (const [x, z, kind] of spots) {
    await ev(({ x, z }) => { const G = window.__game.game; G.setEnv({ time: 15, rain: 0 }); G.world.env.rain = 0; G.teleport([x + 1.6, z + 1.2]); }, { x, z });
    await frames(4);
    const prompt = await ev(() => document.querySelector('.prompt:not([hidden])')?.textContent ?? null);
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(kind === 'chocolate' ? 2600 : 2200);
    await shot(`visit-${kind}`);
    for (let i = 0; i < 30 && (await ev(() => window.__game.busy())) > 0; i++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(500);
    }
    result.visit.push({ kind, prompt, after: await ev(() => window.__game.objective()) });
  }
  result.visitDone = await ev(() => window.__game.state().flags.homeVisit === true);
}

if (want('lens')) {
  await free([4, -4]);
  await ev(() => { const G = window.__game.game; G.setEnv({ rain: 1, season: 'borsha' }); G.world.env.rain = 1; G.world.env.rainTarget = 1; });
  await page.waitForTimeout(2500);
  result.lensRain = await ev(() => { const L = window.__game.game.lens; return L ? { enabled: L.enabled, rain: L.uniforms.uRain.value } : null; });
  await shot('lens-rain');
  await ev(() => { const G = window.__game.game; G.setEnv({ rain: 0, season: 'hemonto' }); G.world.env.rain = 0; G.world.env.rainTarget = 0; G.lensWet = 1; });
  await frames(3);
  result.lensWet = await ev(() => window.__game.game.lensWet);
  await shot('lens-splash');
  await ev(() => { const G = window.__game.game; const p = G.player(); G.cam.establish({ x: p.x, y: p.y, z: p.z, clone() { return { ...this }; } }); });
  await page.waitForTimeout(900);
  await shot('crane');
}

if (want('ui')) {
  await free([-150, 146]);
  await frames(6);
  await shot('hud');
  await page.locator('.iconbar .ibtn').first().click({ force: true });
  await page.waitForSelector('.modal', { timeout: 20000 });
  await page.waitForTimeout(400);
  await shot('pause');
  await page.click('[data-a="settings"]');
  await page.waitForTimeout(500);
  await shot('settings');
  await page.click('[data-close]');
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const left = await page.locator('.modal').count();
  if (left) await page.click('[data-a="resume"]').catch(() => {});
  await page.waitForTimeout(400);
  result.overlap = await ev(() => {
    const r = (sel) => document.querySelector(sel)?.getBoundingClientRect();
    const a = r('.meters'), b = r('.iconbar'), m = r('.minimap'), o = r('.objective');
    const hit = (x, y) => x && y && !(x.right <= y.left || y.right <= x.left || x.bottom <= y.top || y.bottom <= x.top);
    return { metersIconbar: hit(a, b), minimapMeters: hit(m, a), minimapIconbar: hit(m, b), objectiveMeters: hit(o, a) };
  });
}

result.errors = errors;
fs.writeFileSync(path.join(out, `${profile}-result.json`), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify(result, null, 1).slice(0, 3000));
await browser.close();
