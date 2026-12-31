import type { Page } from '@playwright/test';

export interface G {
  objective(): string | null;
  chapter(): number;
  phase(): string;
  complete(): void;
  started(): boolean;
  busy(): number;
  player(): { x: number; z: number; active: string; vehicle: string | null };
  state(): { chapter: number; ending: string | null; meters: Record<string, number>; flags: Record<string, boolean>; unlocked: string[]; built: string[]; votes: { rahim: number; kalu: number } | null };
  info(): Record<string, number | string>;
  teleport(x: number, z: number): void;
}

export async function boot(page: Page, errors: string[]): Promise<void> {
  page.on('pageerror', (e) => errors.push(`${e.message}\n${e.stack}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./?debug&quality=low');
  await page.evaluate(() => localStorage.clear());
  await page.goto('./?debug&quality=low');
  await page.waitForSelector('.title [data-a="new"]', { timeout: 120000 });
}

export const g = <T>(page: Page, f: (g: G) => T): Promise<T> =>
  page.evaluate((src) => {
    const fn = new Function('g', `return (${src})(g)`);
    return fn((window as unknown as { __game: G }).__game);
  }, f.toString()) as Promise<T>;

/** Advance whatever overlay is open: dialogue lines, choices, modals, chapter cards. */
export async function advance(page: Page, choice = '1'): Promise<void> {
  const hasChoices = await page.locator('.dialogue:not([hidden]) .choices .choice').count();
  if (hasChoices) {
    await page.keyboard.press(`Digit${choice}`);
    return;
  }
  const card = page.locator('.chapter-card').first();
  if (await card.count()) {
    await card.click({ force: true, timeout: 1500 }).catch(() => {});
    return;
  }
  const btn = page.locator('.modal-wrap .btn.primary:not([disabled]):not([hidden])');
  if (await btn.count()) {
    await btn.first().click({ force: true, timeout: 1500 }).catch(() => {});
    return;
  }
  const anyBtn = page.locator('.modal-wrap button:not([disabled]):not([hidden])');
  if (await anyBtn.count()) {
    await anyBtn.first().click({ force: true, timeout: 1500 }).catch(() => {});
    return;
  }
  await page.keyboard.press('Enter');
}
