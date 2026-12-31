// Dev tool: drive the story in a real browser, logging each objective and dumping where it stalls.
import { chromium } from '@playwright/test';
const startCh = +(process.argv[2] ?? 1);
const maxIter = +(process.argv[3] ?? 1500);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message, e.stack?.split('\n').slice(0, 3).join(' | ')));
page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE', m.text()));
await page.goto('http://127.0.0.1:4173/?debug&quality=low');
await page.evaluate(() => localStorage.clear());
await page.goto('http://127.0.0.1:4173/?debug&quality=low');
await page.waitForSelector('.title [data-a="new"]', { timeout: 120000 });
await page.click('[data-a="new"]');
if (startCh > 1) {
  await page.waitForTimeout(1500);
  await page.evaluate((n) => { window.__game.game.state.chapter = n; window.__game.game.director.jumpTo(n); }, startCh);
}
let last = '';
let same = 0;
const t0 = Date.now();
for (let i = 0; i < maxIter; i++) {
  const st = await page.evaluate(() => ({ o: window.__game.objective(), ch: window.__game.chapter(), ph: window.__game.phase(), busy: window.__game.busy(), end: window.__game.state().ending }));
  if (st.ph === 'ended') { console.log('ENDED', st.end, Math.round((Date.now() - t0) / 1000), 's'); break; }
  if (st.o !== last) {
    console.log(`${Math.round((Date.now() - t0) / 1000)}s ch${st.ch} ${st.o}`); last = st.o; same = 0;
    if (process.env.SHOTS && st.o) { await page.waitForTimeout(900); await page.screenshot({ path: `artifacts/shots/obj-${st.o}.png` }); }
  }
  else same++;
  if (same === 80) {
    const dump = await page.evaluate(() => ({ html: [...document.querySelectorAll('#ui > *:not([hidden])')].map((e) => e.className + ':' + (e.textContent ?? '').slice(0, 80)).join(' || '), busy: window.__game.busy(), ph: window.__game.phase() }));
    console.log('STALL', JSON.stringify(dump));
    const hit = await page.evaluate(() => { const b = document.querySelector('.modal-wrap .btn'); if (!b) return 'nobtn'; const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return [r.x, r.y, e?.className, e?.tagName, document.querySelectorAll('.modal-wrap').length]; });
    console.log('HIT', JSON.stringify(hit));
    await page.screenshot({ path: `artifacts/shots/stall-${st.o}.png` });
  }
  if (st.ph === 'active' && st.busy === 0) await page.evaluate(() => window.__game.complete());
  const line = await page.evaluate(() => document.querySelector('.dialogue .line')?.textContent ?? '');
  const choices = await page.locator('.dialogue:not([hidden]) .choices .choice').count();
  let pick = '1';
  if (/মিষ্টি আনছি/.test(line)) pick = process.env.BRIBE ? '1' : '3';
  if (/আপনে কী করবেন/.test(line)) pick = process.env.HIDE ? '2' : '1';
  if (choices) await page.keyboard.press(`Digit${pick}`);
  else if (await page.locator('.chapter-card').count()) await page.locator('.chapter-card').first().click({ force: true, timeout: 1500 }).catch(() => {});
  else if (await page.locator('.modal-wrap .btn.primary:not([disabled]):not([hidden])').count()) await page.locator('.modal-wrap .btn.primary:not([disabled]):not([hidden])').first().click({ force: true, timeout: 1500 }).catch(() => {});
  else if (await page.locator('.modal-wrap button:not([disabled]):not([hidden])').count()) await page.locator('.modal-wrap button:not([disabled]):not([hidden])').first().click({ force: true, timeout: 1500 }).catch(() => {});
  else await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
}
console.log(JSON.stringify(await page.evaluate(() => { const s = window.__game.state(); return { ch: s.chapter, end: s.ending, votes: s.votes, built: s.built, m: s.meters, flags: Object.keys(s.flags) }; })));
await browser.close();
