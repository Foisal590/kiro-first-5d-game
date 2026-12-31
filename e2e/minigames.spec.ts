import { expect, test, type Page } from "@playwright/test";
import { advance, boot } from './helpers';

// Drives every story mini-game and side mission through its real code path with key presses.
const ev = <T>(page: Page, f: string): Promise<T> => page.evaluate(f) as Promise<T>;

async function startRun(page: Page, expr: string): Promise<void> {
  await page.evaluate(`window.__mg = { done: false, res: null }; (${expr}).then((r) => { window.__mg.done = true; window.__mg.res = r; }).catch((e) => { window.__mg.done = true; window.__mg.err = String(e); }); 0`);
}
const done = (page: Page) => ev<boolean>(page, 'window.__mg.done');

test.skip(!process.env.MINIGAMES, 'slow on software GL: set MINIGAMES=1 to run');
test('story mini-games and side missions run with real input', async ({ page }) => {
  test.setTimeout(25 * 60 * 1000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./?debug&quality=low&speed=6');
  await page.evaluate(() => localStorage.clear());
  await boot(page, errors);
  await page.goto('./?debug&quality=low&speed=6');
  await page.waitForSelector('.title [data-a="new"]');
  await page.click('[data-a="new"]');
  // reach free movement, then park the story so mini-games run in isolation
  for (let i = 0; i < 60; i++) {
    const o = await ev<string | null>(page, 'window.__game.objective()');
    if (o === 'c1_sumon' && (await ev<number>(page, 'window.__game.busy()')) === 0) break;
    await advance(page);
    await page.waitForTimeout(200);
  }
  await ev(page, "(() => { const G = window.__game.game; G.director.phase = 'idle'; ['sumon','mitu','oc','kalu','murobbi'].forEach(c => G.state.unlocked.push(c)); })()");

  // Facebook live: answer every question with key 1 or 2 alternately
  await ev(page, "window.__game.game.switchTo('mitu')");
  await page.waitForTimeout(3000);
  await startRun(page, "window.__game.game.minigame('live', false)");
  for (let i = 0; i < 400 && !(await done(page)); i++) {
    await page.keyboard.press(i % 2 ? 'Digit1' : 'Digit2');
    await page.waitForTimeout(150);
  }
  expect(await done(page), 'live').toBe(true);

  // Speech: pick option 1, then hit E
  await ev(page, "window.__game.game.switchTo('rahim')");
  await page.waitForTimeout(3000);
  await ev(page, "window.__game.game.setEnv({ crowd: 'rally' })");
  await startRun(page, "window.__game.game.minigame('speech', false)");
  for (let i = 0; i < 600 && !(await done(page)); i++) {
    await page.keyboard.press(i % 3 === 0 ? 'Digit1' : 'KeyE');
    await page.waitForTimeout(150);
  }
  expect(await done(page), 'speech').toBe(true);
  const sc = await ev<{ score: number }>(page, 'window.__mg.res');
  expect(sc.score).toBeGreaterThanOrEqual(0);

  // Budget: use the remainder button, pass
  await startRun(page, "window.__game.game.minigame('budget', false)");
  await page.waitForSelector('[data-auto]');
  await page.click('[data-auto]');
  await page.click('[data-ok]');
  await page.waitForTimeout(500);
  expect(await done(page), 'budget').toBe(true);
  const b = await ev<{ budget: Record<string, number> }>(page, 'window.__mg.res');
  expect(Object.values(b.budget).reduce((a, v) => a + v, 0)).toBe(10_000_000);

  // Ballot guard as OC: punch whoever approaches, arrest the downed
  await ev(page, "window.__game.game.switchTo('oc')");
  await page.waitForTimeout(3000);
  await ev(page, 'window.__game.game.teleport([-70, -84])');
  await startRun(page, "window.__game.game.minigame('ballot', false)");
  for (let i = 0; i < 1500 && !(await done(page)); i++) {
    await ev(page, `(() => { const G = window.__game.game; const p = G.player(); const f = G.pop.fighters.filter(a => a.alive && a.team === 'kalu').sort((a,b)=>a.distTo(p)-b.distTo(p))[0]; if (f && f.distTo(p) < 12) { p.place(f.x + 1.1, f.z + 0.2); p.faceTo(f); } })()`);
    await page.keyboard.press(i % 4 === 3 ? 'KeyE' : 'KeyJ');
    await page.waitForTimeout(120);
  }
  expect(await done(page), 'ballot').toBe(true);

  // Voter queue: escort elders and push line-cutters
  await ev(page, "window.__game.game.switchTo('rahim')");
  await page.waitForTimeout(3000);
  await ev(page, "window.__game.game.setEnv({ crowd: 'kendro' })");
  await startRun(page, "window.__game.game.minigame('line', false)");
  for (let i = 0; i < 2500 && !(await done(page)); i++) {
    const act = await ev<string>(page, `(() => {
      const G = window.__game.game; const p = G.player(); const pop = G.pop;
      const cutter = pop.all.find(a => a.name === 'cutter' && a.ai !== 'flee' && a.root.visible);
      if (cutter && cutter.distTo(p) < 40) { p.place(cutter.x + 1, cutter.z); p.faceTo(cutter); return 'push'; }
      const esc = pop.all.find(a => a.name === 'elder' && a.ai === 'follow');
      if (esc) { const L = G.markerList[0]; if (L && p.distTo({x: L[0], z: L[1]}) > 2) { p.place(L[0] + 1.5, L[1]); } return 'wait'; }
      const el = pop.all.find(a => a.name === 'elder' && a.ai === 'idle');
      if (el) { p.place(el.x + 1.2, el.z); return 'escort'; }
      return 'idle';
    })()`);
    if (act === 'push') await page.keyboard.press('KeyK');
    if (act === 'escort') await page.keyboard.press('KeyE');
    await page.waitForTimeout(120);
  }
  expect(await done(page), 'line').toBe(true);

  // Stealth: grab the three files (detection may or may not trigger; both outcomes resolve)
  await ev(page, "window.__game.game.setEnv({ time: 23.2 })");
  await startRun(page, "window.__game.game.minigame('stealth', false)");
  const files = [[-56, -37.5], [-28, -37.5], [-42, -40]];
  for (let i = 0; i < 400 && !(await done(page)); i++) {
    const f = files[Math.floor(i / 6) % 3];
    await ev(page, `window.__game.game.teleport([${f[0]}, ${f[1]}])`);
    await page.keyboard.down('KeyC');
    await page.keyboard.press('KeyE');
    await page.keyboard.up('KeyC');
    if (await page.locator('.dialogue:not([hidden])').count()) await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
  }
  expect(await done(page), 'stealth').toBe(true);

  // Side missions
  const sides: Array<[string, string]> = [['tea', 'teaShift'], ['fish', 'fishing'], ['football', 'football'], ['race', 'rickshawRace']];
  for (const [id] of sides) {
    await ev(page, `(() => { const G = window.__game.game; G.state.chapter = 2; G.runSide('${id}').then(() => (window.__side = 'done')); window.__side = 'run'; return 0; })()`);
    for (let i = 0; i < 2500 && (await ev<string>(page, 'window.__side')) !== 'done'; i++) {
      if (id === 'tea') await page.keyboard.press(['Digit1', 'Digit2', 'Digit3', 'KeyE'][i % 4]);
      if (id === 'fish') {
        await page.keyboard.down('KeyE');
        await page.waitForTimeout(60);
        await page.keyboard.up('KeyE');
      }
      if (id === 'football') {
        await ev(page, `(() => { const G = window.__game.game; const p = G.player(); const ball = G.scene.children.find(o => o.geometry && o.geometry.type === 'IcosahedronGeometry' && o.parent === G.scene); if (ball) { p.place(ball.position.x - 1, ball.position.z); p.yaw = Math.PI / 2; } })()`);
        await page.keyboard.press('KeyJ');
      }
      if (id === 'race') {
        await ev(page, `(() => { const G = window.__game.game; const v = G.playerVehicle; const c = G.checkpointRing; if (v && c.visible) { v.x += (c.position.x - v.x) * 0.25; v.z += (c.position.z - v.z) * 0.25; } })()`);
        await page.keyboard.down('KeyW');
        await page.waitForTimeout(80);
        await page.keyboard.up('KeyW');
      }
      await page.waitForTimeout(100);
    }
    expect(await ev<string>(page, 'window.__side'), id).toBe('done');
    const s = await ev<Record<string, number>>(page, 'window.__game.state().side');
    console.log('side', id, JSON.stringify(s));
  }
  await page.screenshot({ path: 'artifacts/shots/e2e-minigames.png' });
  expect(errors).toEqual([]);
});
