import { chromium } from '@playwright/test';
const q = process.argv[2] ?? 'medium';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await page.goto(`http://127.0.0.1:4173/?debug&quality=${q}`);
await page.evaluate(() => localStorage.clear());
await page.goto(`http://127.0.0.1:4173/?debug&quality=${q}`);
await page.waitForSelector('.title [data-a="new"]', { timeout: 120000 });
await page.click('[data-a="new"]');
await page.waitForTimeout(2500);
for (const [name, x, z] of [['ghat', 40, 14], ['bazar', 20, 40], ['upOffice', -40, -4], ['ward7', -140, 150], ['devHouse', -74, 140]]) {
  await page.evaluate(([x, z]) => { const G = window.__game.game; G.busy = 99; G.teleport([x, z]); G.cam.release(); }, [x, z]);
  await page.waitForTimeout(2500);
  const i = await page.evaluate(() => window.__game.info());
  console.log(name, JSON.stringify(i));
  await page.screenshot({ path: `artifacts/shots/perf-${name}.png` });
}
await browser.close();
