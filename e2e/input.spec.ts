import { expect, test } from '@playwright/test';
import { advance, boot, g } from './helpers';

test('real keyboard input: walk, run, talk, punch, ride, switch', async ({ page }) => {
  const errors: string[] = [];
  await boot(page, errors);
  await page.click('[data-a="new"]');
  // play through the arrival cutscene with real key presses
  for (let i = 0; i < 80; i++) {
    if ((await g(page, (x) => x.objective())) === 'c1_sumon' && (await g(page, (x) => x.busy())) === 0) break;
    await advance(page);
    await page.waitForTimeout(250);
  }
  expect(await g(page, (x) => x.objective())).toBe('c1_sumon');
  // the first-run controls card opens a frame after the objective goes live; close it before moving
  const helpPending = () => page.evaluate(() => (window as unknown as { __game: { game: { helpPending: boolean } } }).__game.game.helpPending);
  for (let i = 0; i < 40 && (await helpPending()); i++) await page.waitForTimeout(250);
  await page.waitForTimeout(500);
  for (let i = 0; i < 20 && (await g(page, (x) => x.busy())) !== 0; i++) {
    await advance(page);
    await page.waitForTimeout(400);
  }
  const before = await g(page, (x) => x.player());
  // software GL in CI renders a few frames per second, so movement is measured in game time
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(3000);
  await page.keyboard.down('ShiftLeft');
  // game time runs slower than real time when frames are clamped, so poll instead of a fixed wait
  const speed = () => page.evaluate(() => (window as unknown as { __game: { game: { player(): { speed: number } } } }).__game.game.player().speed);
  const moved = async () => {
    const p = await g(page, (x) => x.player());
    return Math.hypot(p.x - before.x, p.z - before.z);
  };
  let running = 0;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    running = Math.max(running, await speed());
    if (i >= 5 && running > 3 && (await moved()) > 0.8) break;
  }
  await page.keyboard.up('ShiftLeft');
  await page.keyboard.up('KeyW');
  const after = await g(page, (x) => x.player());
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(0.8);
  expect(running).toBeGreaterThan(3);
  // walk to Sumon and talk with E
  await g(page, (x) => x.teleport(36, 10.5));
  await page.waitForTimeout(400);
  await page.keyboard.press('KeyE');
  for (let i = 0; i < 40 && (await g(page, (x) => x.objective())) === 'c1_sumon'; i++) {
    await advance(page);
    await page.waitForTimeout(250);
  }
  expect(await g(page, (x) => x.objective())).toBe('c1_cha');
  expect((await g(page, (x) => x.state())).unlocked).toContain('sumon');
  // punch / push / lathi keys trigger attacks without errors
  for (const k of ['KeyJ', 'KeyK', 'KeyL']) {
    await page.keyboard.press(k);
    await page.waitForTimeout(700);
  }
  // ride a rickshaw from the stand with F, pedal with W
  await g(page, (x) => x.teleport(13, -14.5));
  await page.waitForTimeout(400);
  // at a few fps the key can land while the last lathi swing still blocks input; retry the press
  for (let i = 0; i < 8 && (await g(page, (x) => x.player())).vehicle === null; i++) {
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(600);
  }
  expect((await g(page, (x) => x.player())).vehicle).not.toBeNull();
  const v0 = await g(page, (x) => x.player());
  await page.keyboard.down('KeyW');
  let v1 = v0;
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(500);
    v1 = await g(page, (x) => x.player());
    if (i >= 7 && Math.hypot(v1.x - v0.x, v1.z - v0.z) > 0.5) break;
  }
  await page.keyboard.up('KeyW');
  expect(Math.hypot(v1.x - v0.x, v1.z - v0.z)).toBeGreaterThan(0.5);
  for (let i = 0; i < 8 && (await g(page, (x) => x.player())).vehicle !== null; i++) {
    await page.keyboard.press('KeyF');
    await page.waitForTimeout(600);
  }
  expect((await g(page, (x) => x.player())).vehicle).toBeNull();
  // character switch wheel
  await page.keyboard.press('Tab');
  await page.waitForSelector('.wheel', { timeout: 30000 });
  await page.click('.wheel .slot:not(.locked) >> nth=1', { timeout: 30000 });
  for (let i = 0; i < 60 && (await g(page, (x) => x.player())).active !== 'sumon'; i++) await page.waitForTimeout(500);
  expect((await g(page, (x) => x.player())).active).toBe('sumon');
  await page.screenshot({ path: 'artifacts/shots/e2e-input.png' });
  expect(errors).toEqual([]);
});
