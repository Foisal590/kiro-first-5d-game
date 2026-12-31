import { expect, test } from '@playwright/test';

test('installable PWA: manifest, icons, service worker, offline start', async ({ page, context }) => {
  await page.goto('./?quality=low');
  const href = await page.getAttribute('link[rel="manifest"]', 'href');
  expect(href).toBe('./manifest.webmanifest');
  const m = await (await page.request.get('./manifest.webmanifest')).json();
  expect(m.display).toBe('fullscreen');
  expect(m.orientation).toBe('landscape');
  expect(m.start_url).toBe('./');
  for (const i of m.icons) expect((await page.request.get(`./${i.src}`)).status()).toBe(200);
  expect(m.icons.some((i: { purpose: string; sizes: string }) => i.purpose === 'maskable' && i.sizes === '512x512')).toBe(true);
  // service worker installs, precaches the build and takes control
  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
  expect(scope).toMatch(/127\.0\.0\.1:4173\/$/);
  const cached = await page.evaluate(async () => {
    const keys = await caches.keys();
    const c = await caches.open(keys.find((k) => k.startsWith('village-gta-'))!);
    return (await c.keys()).map((r) => new URL(r.url).pathname);
  });
  expect(cached.some((p) => p.endsWith('.js'))).toBe(true);
  expect(cached.some((p) => p.includes('/voices/') && p.endsWith('.mp3'))).toBe(true);
  // offline: the game still boots to the title screen from cache
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('.title [data-a="new"]', { timeout: 180000 });
  await context.setOffline(false);
});

test('portrait phone shows the rotate hint; landscape hides it', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  await p.goto('./?quality=low');
  await p.waitForSelector('.rotate', { state: 'attached' });
  expect(await p.isVisible('.rotate')).toBe(true);
  await p.screenshot({ path: 'artifacts/features/mobile-portrait-rotate.png' });
  await p.setViewportSize({ width: 844, height: 390 });
  await p.waitForTimeout(300);
  expect(await p.isVisible('.rotate')).toBe(false);
  await ctx.close();
});
