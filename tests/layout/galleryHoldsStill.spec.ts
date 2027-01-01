// The gallery holds still while its pictures are taken. In plain words: once the page is drawn and its fonts are in, no
// part changes its height. A part that does moves every later section, and a picture taken at that moment shows its
// section too high or too low ("− and +" on PR 2768, 55 px). Each part that changes is named, with when and between
// which heights, the innermost part first.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { allOf } from './checks.ts';

test.use({ viewport: { width: 375, height: 812 }, reducedMotion: 'no-preference' });

for (const theme of ['light', 'dark'] as const) {
  // Purpose: taking the pictures of the sections, one after another, changes no part's height.
  test(`no part changes its height while the pictures are taken (phone, ${theme})`, async ({ page, browserName }) => {
    test.skip(browserName === 'chromium', 'Chromium draws the page in another window size for a picture of a tall section');
    test.setTimeout(600_000);
    await page.goto(`/gallery.html?theme=${theme}`);
    await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => {
      const sections = [...document.querySelectorAll('.gallery__section')];
      const parts = [...document.querySelectorAll('.gallery__section *')];
      const heightOf = (el: Element) => el.getBoundingClientRect().height;
      let sectionHeights = sections.map(heightOf);
      let partHeights = parts.map(heightOf);
      const seen = { now: 'the start', lines: [] as string[] };
      Object.assign(window, { gallerySeen: seen });
      const look = () => {
        const heights = sections.map(heightOf);
        if (seen.lines.length < 40 && heights.some((h, i) => Math.abs(h - sectionHeights[i]!) > 1)) {
          const now = parts.map(heightOf);
          const changed = parts.filter((_, i) => Math.abs(now[i]! - partHeights[i]!) > 1);
          for (const el of changed.filter((one) => !changed.some((other) => other !== one && one.contains(other)))) {
            const i = parts.indexOf(el);
            const where = `${el.closest('.gallery__section')?.id}, ${el.tagName} ${el.getAttribute('class')} "${(el.textContent ?? '').slice(0, 40)}"`;
            seen.lines.push(`${Math.round(performance.now())} ms, at ${seen.now}: ${where}: ${partHeights[i]} to ${now[i]}`);
          }
          partHeights = now;
          sectionHeights = heights;
        }
        requestAnimationFrame(look);
      };
      look();
    });
    const shoot = async (id: string) => {
      await page.evaluate((now) => {
        (window as unknown as { gallerySeen: { now: string } }).gallerySeen.now = now;
      }, id);
      await page.locator(`#${id}`).screenshot({ animations: 'disabled' });
    };
    for (const section of await allOf(page.locator('.gallery__section'), { atLeast: 1 })) await shoot((await section.getAttribute('id'))!);
    // The section that was caught, some times more: it stands low on the page, so it shows what moves above it.
    for (let time = 0; time < 10; time++) await shoot('minus-plus');
    expect(await page.evaluate(() => (window as unknown as { gallerySeen: { lines: string[] } }).gallerySeen.lines)).toEqual([]);
  });
}
