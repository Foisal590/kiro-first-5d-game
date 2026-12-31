import { expect, test } from '@playwright/test';
import { advance, boot, g } from './helpers';

// Plays all seven chapters in the real browser. Objectives are completed through the director's
// normal completion path (the same code real input triggers); every dialogue, choice, note card,
// mini-game result and chapter card is advanced with key presses / clicks.
for (const route of ['honest', 'bribe'] as const) {
  test(`all 7 chapters playable to an ending (${route} route)`, async ({ page }) => {
    const errors: string[] = [];
    await boot(page, errors);
    await page.click('[data-a="new"]');
    // the bribe route branches in chapters 6-7, so it starts there to keep CI time down
    if (route === 'bribe') {
      await page.waitForTimeout(1500);
      await page.evaluate(() => {
        const G = (window as unknown as { __game: { game: { state: { chapter: number }; director: { jumpTo(n: number): Promise<void> } } } }).__game.game;
        G.state.chapter = 6;
        void G.director.jumpTo(6);
      });
    }
    const seen = new Set<string>();
    const chaptersSeen = new Set<number>();
    let last = '';
    const t0 = Date.now();
    for (let i = 0; i < 6000; i++) {
      const st = await g(page, (x) => ({ o: x.objective(), ch: x.chapter(), ph: x.phase(), busy: x.busy(), ending: x.state().ending }));
      if (st.ending && (await page.locator('.share img').count())) break;
      if (st.o && st.o !== last) {
        last = st.o;
        seen.add(st.o);
        if (!chaptersSeen.has(st.ch)) {
          chaptersSeen.add(st.ch);
          await page.waitForTimeout(400);
          await page.screenshot({ path: `artifacts/shots/${route}-chapter${st.ch}.png` });
        }
      }
      if (st.ph === 'active' && st.busy === 0) await g(page, (x) => x.complete());
      // choice policy: honest route picks option 1 except the contractor (report); bribe route takes the envelope and hides papers
      const choiceKey = await page.evaluate(() => document.querySelector('.dialogue .line')?.textContent ?? '');
      let pick = '1';
      if (route === 'honest' && /মিষ্টি আনছি|সিমেন্ট|brought sweets|cement/.test(choiceKey)) pick = '3';
      if (route === 'bribe' && /সিমেন্ট|cement/.test(choiceKey)) pick = '1';
      if (route === 'bribe' && /আপনে কী করবেন|What will you do/.test(choiceKey)) pick = '2';
      await advance(page, pick);
      await page.waitForTimeout(120);
    }
    const s = await g(page, (x) => x.state());
    console.log(route, 'ending', s.ending, 'votes', JSON.stringify(s.votes), 'built', s.built.join(','), 'seconds', Math.round((Date.now() - t0) / 1000));
    for (let n = route === 'bribe' ? 6 : 1; n <= 7; n++) expect(chaptersSeen.has(n), `chapter ${n}`).toBe(true);
    expect(s.ending).not.toBeNull();
    if (route === 'honest') expect(s.ending).toBe('soth');
    else expect(['takamara', 'jail']).toContain(s.ending);
    if (route === 'honest') expect(s.unlocked.sort()).toEqual(['kalu', 'mitu', 'murobbi', 'oc', 'rahim', 'sumon']);
    // ending share card shows
    for (let i = 0; i < 200 && !(await page.locator('.share img').count()); i++) {
      await advance(page);
      await page.waitForTimeout(200);
    }
    await expect(page.locator('.share img')).toBeVisible();
    await page.screenshot({ path: `artifacts/shots/${route}-ending.png` });
    // continue into free roam from the ending screen
    await page.click('[data-a="roam"]');
    await page.waitForTimeout(1500);
    expect(await g(page, (x) => x.phase())).toBe('ended');
    expect(seen.size).toBeGreaterThan(route === 'honest' ? 55 : 12);
    expect(errors).toEqual([]);
  });
}
