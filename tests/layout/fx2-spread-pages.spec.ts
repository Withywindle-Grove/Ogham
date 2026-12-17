// FX2-11a (#752): the spread on screen, a class's and a kindred's pages from the Player tab's Details, as page 72 draws
// them (docs/design/mockups/december/72-fixes-loop-2-sitting-a.html, frames 72-B6, B6b and P3, approved 2026-12-07;
// the PC does not differ), on the shared P1-like character (src/testing/layoutP1Spread.ts, heads spread and
// spreadmessy), at 1180 × 820, the PC and 375, light and dark. Purposes, each a plain sentence:
//   1. 72-B6 and P3: the class opens on page 1; on a tablet and a PC a 44 px chevron sits at each side of the words
//      (none before page 1, none after the last) and the foot says "Page 1 of N" beside Got it; on a phone the chevrons
//      sit in the foot beside "1 of N", every page the same sheet height. The chevrons turn every page, and the last
//      page ends with the after-level text under "After reaching level 8".
//   2. 72-B6b: the page with the advancement table shows the character's own level's row (3) bold, and the saves
//      table's "1 to 4" row too; a table rolled on (Quelling, 2d6) has no bold row.
//   3. The source line reads the pack's pages, "Fen sample, pp. 18 to 19".
//   4. A link to a thing the setting holds (the storm lantern) opens its entry.
//   5. The kindred's entry takes the same pages and chevrons.
//   6. The messy data: the class named at 45 letters, its table running to level 999; nothing runs past the screen.
//   7. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'Lantern Warden of the Seven Drowned Causeways';
/** The page shown (not the copy measured out of sight). */
const shown = (dialog: Locator) => dialog.locator('.spread-pages__column > .spread-pages__stack');

async function openEntry(page: Page, head: string, size: { width: number; height: number }, scheme: 'light' | 'dark', row: RegExp, name: string) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const details = page.getByRole('region', { name: 'Details' });
  const fold = details.getByRole('button', { name: 'Details' });
  await fold.scrollIntoViewIfNeeded();
  await fold.click();
  await details.getByRole('button', { name: row }).click();
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  await expect(shown(dialog)).not.toBeEmpty();
  return dialog;
}

const box44 = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  return box;
};

/** A round 44 px chevron (es-5): 44 by 44, its corners the pill's, so it reads as a circle. */
const round44 = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  expect(Math.round(box.width)).toBe(44);
  expect(Math.round(box.height)).toBe(44);
  expect(await target.evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(22);
  return box;
};

/** The page count in the foot: "Page 2 of 4" (tablet, PC) or "2 of 4" (phone), as numbers. */
const pageCount = async (dialog: Locator) => {
  // One page: no count and no chevrons.
  if ((await dialog.locator('.spread-pages__count').count()) === 0) return { at: 1, of: 1, words: '' };
  const words = (await dialog.locator('.spread-pages__count').textContent()) ?? '';
  const m = /(\d+) of (\d+)/.exec(words)!;
  return { at: Number(m[1]), of: Number(m[2]), words };
};

// Purpose (cef-7; 78-3): with one page (a window tall enough for the whole kindred), the foot has no count and no
// chevrons, and Got it stands alone at the foot's right.
test('cef-7: one page on the Player tab, Got it alone at the foot’s right', async ({ page }) => {
  const dialog = await openEntry(page, 'spread', { width: 1440, height: 1600 }, 'light', /^Kindred: Bog folk/, 'Bog folk');
  expect((await pageCount(dialog)).of).toBe(1);
  await expect(dialog.locator('.spread-pages__count')).toHaveCount(0);
  const foot = (await dialog.locator('.spread-pages__foot').boundingBox())!;
  const gotIt = (await dialog.locator('.spread-pages__foot').getByRole('button', { name: 'Got it' }).boundingBox())!;
  const padEnd = await dialog.locator('.spread-pages__foot').evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
  expect(Math.abs(gotIt.x + gotIt.width - (foot.x + foot.width - padEnd))).toBeLessThanOrEqual(1);
  expect(gotIt.x).toBeGreaterThan(foot.x + foot.width / 2);
  expect(await layoutProblems(page)).toEqual([]);
});

for (const size of SIZES) {
  const phone = size.name === 'phone';
  for (const scheme of SCHEMES) {
    test(`72-B6${phone ? ', P3' : ''}: the class's pages, the chevrons and the count (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Class: Lantern Warden/, 'Lantern Warden');
      const first = await pageCount(dialog);
      expect(first.at).toBe(1);
      expect(first.of).toBeGreaterThanOrEqual(phone ? 3 : 2);
      expect(first.words).toBe(phone ? `1 of ${first.of}` : `Page 1 of ${first.of}`);
      // None before page 1.
      await expect(dialog.getByRole('button', { name: phone ? 'Previous page' : /^Page 0$/ })).toHaveCount(0);
      const next = () => dialog.getByRole('button', { name: phone ? 'Next page' : `Page ${first.at + 1}` });
      const nextOn = (n: number) => dialog.getByRole('button', { name: phone ? 'Next page' : `Page ${n + 1}` });
      const nextBox = await box44(next());
      const words = (await dialog.locator('.spread-pages__column').boundingBox())!;
      if (phone) {
        // The chevrons in the foot, beside the count, Got it at the right.
        const got = (await dialog.getByRole('button', { name: 'Got it' }).boundingBox())!;
        expect(Math.abs(nextBox.y - got.y)).toBeLessThanOrEqual(2);
      } else {
        // A side chevron, outside the words, at their right.
        expect(nextBox.x).toBeGreaterThanOrEqual(words.x + words.width);
      }
      await expect(dialog.getByText('From your setting’s rules: Fen sample, pp. 18 to 19.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B6-class-page-1-${size.name}-${scheme}.png` });
      // Every page turns, the sheet keeps its height on a phone, and the last has no next chevron.
      const height = (await dialog.boundingBox())!.height;
      for (let n = 1; n < first.of; n += 1) {
        await nextOn(n).click();
        expect((await pageCount(dialog)).at).toBe(n + 1);
        if (phone) expect(Math.abs((await dialog.boundingBox())!.height - height)).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        if ((await shown(dialog).getByRole('table', { name: /advancement/ }).count()) > 0) {
          await page.screenshot({ path: `test-results/layout-screens/72-B6b-class-page-${n + 1}-${size.name}-${scheme}.png` });
        }
      }
      await expect(nextOn(first.of)).toHaveCount(0);
      await expect(shown(dialog).getByRole('heading', { name: 'After reaching level 8' })).toBeVisible();
      await expect(shown(dialog).getByText(/A warden may raise a lantern-house/)).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/72-B6-class-last-page-${size.name}-${scheme}.png` });
      // And back to the first.
      await dialog.getByRole('button', { name: phone ? 'Previous page' : `Page ${first.of - 1}` }).click();
      expect((await pageCount(dialog)).at).toBe(first.of - 1);
    });

    test(`72-B6b: the character's level's row is bold; a rolled table has none (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Class: Lantern Warden/, 'Lantern Warden');
      const { of } = await pageCount(dialog);
      const seen = new Set<string>();
      for (let n = 1; n <= of; n += 1) {
        // A page may hold no table; `seen` below proves the three tables were found.
        for (const table of await allOf(shown(dialog).locator('table'), { atLeast: 0 })) {
          const caption = ((await table.locator('caption').textContent()) ?? '').trim();
          const marked = table.locator('tr.book-table__marked');
          if (/advancement/.test(caption) && (await table.locator('tbody tr td:first-child', { hasText: /^3(, your level)?$/ }).count()) > 0) {
            await expect(marked).toHaveCount(1);
            await expect(marked.locator('td').first()).toHaveText(/^3/);
            expect(await marked.locator('td').first().evaluate((td) => Number(getComputedStyle(td).fontWeight))).toBeGreaterThanOrEqual(600);
            seen.add('advancement');
          }
          if (/saves/.test(caption)) {
            await expect(marked).toHaveCount(1);
            await expect(marked.locator('td').first()).toHaveText(/^1 to 4/);
            seen.add('saves');
          }
          if (/Quelling/.test(caption)) {
            await expect(marked).toHaveCount(0);
            seen.add('quelling');
          }
        }
        if (n < of) await dialog.getByRole('button', { name: size.name === 'phone' ? 'Next page' : `Page ${n + 1}` }).click();
      }
      expect([...seen].sort()).toEqual(['advancement', 'quelling', 'saves']);
    });

    test(`a link in the text opens its entry (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Class: Lantern Warden/, 'Lantern Warden');
      const link = shown(dialog).getByRole('link', { name: 'storm lantern' });
      await link.click();
      await expect(page.getByRole('dialog', { name: /Storm lantern/ })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      // A rule has no ids yet (07 Links): its cross-reference is its label.
      await expect(dialog.getByRole('link', { name: 'Light and dark' })).toHaveCount(0);
    });

    test(`es-5, 78-3${phone ? ', 78-P3' : ''}: the chevrons are round 44 px buttons, and nothing moves when the page turns (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Class: Lantern Warden/, 'Lantern Warden');
      const { of } = await pageCount(dialog);
      expect(of).toBeGreaterThanOrEqual(2);
      const prev = dialog.getByRole('button', { name: phone ? 'Previous page' : 'Page 1' });
      const next = (n: number) => dialog.getByRole('button', { name: phone ? 'Next page' : `Page ${n + 1}` });
      // Page 1: the next chevron round; the previous one's place kept empty, the same size.
      const nextOne = await round44(next(1));
      const empty = (await dialog.locator('.spread-pages__side--none').first().boundingBox())!;
      expect(Math.round(empty.width)).toBe(44);
      expect(Math.round(empty.height)).toBe(44);
      const column = (await dialog.locator('.spread-pages__column').boundingBox())!;
      await page.screenshot({ path: `test-results/layout-screens/78-3-round-chevrons-class-page-1-${size.name}-${scheme}.png` });
      // Page 2: both chevrons round; the previous one where the empty place was; the next one and the words unmoved.
      await next(1).click();
      expect((await pageCount(dialog)).at).toBe(2);
      const prevBox = await round44(prev);
      expect(Math.abs(prevBox.x - empty.x)).toBeLessThanOrEqual(1);
      expect(Math.abs((await dialog.locator('.spread-pages__column').boundingBox())!.x - column.x)).toBeLessThanOrEqual(1);
      if (of > 2) expect(Math.abs((await round44(next(2))).x - nextOne.x)).toBeLessThanOrEqual(1);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/78-3-round-chevrons-class-page-2-${size.name}-${scheme}.png` });
    });

    test(`fx2-27: the kindred takes the same pages (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spread', size, scheme, /^Kindred: Bog folk/, 'Bog folk');
      const { of, words } = await pageCount(dialog);
      expect(of).toBeGreaterThanOrEqual(1);
      // One page: no count and no chevrons; more: the count, as the class's, and round chevrons (es-5).
      if (of === 1) await expect(dialog.locator('.spread-pages__side')).toHaveCount(0);
      else {
        expect(words).toMatch(/1 of /);
        await round44(dialog.getByRole('button', { name: phone ? 'Next page' : 'Page 2' }));
      }
      await expect(dialog.getByText('From your setting’s rules: Fen sample, p. 7.')).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B7-kindred-page-1-${size.name}-${scheme}.png` });
    });

    test(`the messy data: a 45-letter class, a table to level 999 (${size.name}, ${scheme})`, async ({ page }) => {
      const dialog = await openEntry(page, 'spreadmessy', size, scheme, new RegExp(`^Class: ${LONG}`), LONG);
      const { of } = await pageCount(dialog);
      let found = false;
      for (let n = 1; n <= of; n += 1) {
        expect(await layoutProblems(page)).toEqual([]);
        if ((await shown(dialog).getByRole('cell', { name: '999,999,999' }).count()) > 0) {
          found = true;
          await expect(shown(dialog).getByRole('cell', { name: '999,999,999' })).toBeVisible();
          await page.screenshot({ path: `test-results/layout-screens/72-B6-messy-999-${size.name}-${scheme}.png` });
        }
        if (n < of) await dialog.getByRole('button', { name: size.name === 'phone' ? 'Next page' : `Page ${n + 1}` }).click();
      }
      expect(found).toBe(true);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });
  }
}
