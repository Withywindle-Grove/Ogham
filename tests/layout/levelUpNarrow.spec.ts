// #2457, part 3: three faults of the level-up sheet, seen in the pictures of #2404: a name cut in the middle of a word
// beside its mark and its figures, a Read button that touched the line over it, and Done at half the foot's width. The app's
// own page, `layout.html?as=player&new=player&p1=1&levelUp=preview|previewmessy|previewroll` (src/testing/layoutHarness.tsx).
// Tablet 1180 × 820 and a phone 375 × 812, at the usual and at the Larger text. Invented names.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

async function openPreview(page: Page, size: (typeof SIZES)[number], larger: boolean, flag: string): Promise<Locator> {
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.setViewportSize(size);
  await page.goto(`/layout.html?as=player&new=player&p1=1&levelUp=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await page.locator('.player-page .level-tile').click();
  const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** The words of an element that stand on more than one line, though each would fit a line of its own: cut in the middle. */
const cutWords = (row: Locator) =>
  row.evaluate((element) => {
    const cut: string[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const word of (node.textContent ?? '').matchAll(/[^\s-]+/g)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        const lines = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
        if (lines.size > 1) cut.push(word[0]);
      }
    }
    return cut;
  });

for (const size of SIZES) {
  for (const larger of [false, true]) {
    const at = `${size.width}${larger ? ', Larger text' : ''}`;
    const end = `${size.width}${larger ? '-larger' : ''}`;

    // Purpose (#2457, part 3): a four-letter name with its mark and its figures, and a long name, are never cut in the
    // middle of a word; and each Read has the same space over and under it, which is never nothing.
    for (const flag of ['preview', 'previewmessy'] as const) {
      test(`no name is cut, and Read stands clear of the lines: ${flag} (${at})`, async ({ page }) => {
        const sheet = await openPreview(page, size, larger, flag);
        await expect(sheet.getByRole('button', { name: 'Read Hark' })).toBeVisible();
        const rows = await sheet.locator('.list-row').filter({ has: page.getByRole('button', { name: /^Read / }) }).all();
        expect(rows.length).toBeGreaterThanOrEqual(2);
        for (const row of rows) {
          const read = row.getByRole('button', { name: /^Read / });
          expect(await cutWords(row)).toEqual([]);
          const space = await row.evaluate((element, button) => {
            const a = element.getBoundingClientRect();
            const b = button!.getBoundingClientRect();
            return { over: b.top - a.top, under: a.bottom - b.bottom };
          }, await read.elementHandle());
          expect(space.over, 'space over Read').toBeGreaterThanOrEqual(4);
          expect(Math.abs(space.over - space.under), 'the same space over and under Read').toBeLessThanOrEqual(1.5);
        }
        await sheet.getByRole('button', { name: 'Read Hark' }).evaluate((element) => element.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/2457-${flag}-${end}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    }

    // Purpose (#2457, part 3): under a table to roll on, Done has the whole width of the foot, 56 px high, before and after
    // the roll. (In the pop-up of a pick, "Pick one" stands beside Done: approved 29 Dec, #2514.)
    test(`Done fills the foot under a roll table (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size, larger, 'previewroll');
      await sheet.getByRole('button', { name: 'Marsh rites, roll' }).click();
      const picker = page.getByRole('dialog', { name: 'Marsh rites: 1 more at level 4' });
      const foot = picker.locator('.dialog__actions').last();
      const done = picker.getByRole('button', { name: 'Done' });
      const fills = async () => {
        const inner = await foot.evaluate((element) => {
          const style = getComputedStyle(element);
          return element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        });
        const box = (await done.boundingBox())!;
        expect(Math.abs(box.width - inner)).toBeLessThanOrEqual(1);
        expect(box.height).toBeGreaterThanOrEqual(55.5);
      };
      await fills();
      await page.screenshot({ path: `test-results/layout-screens/2457-done-${end}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      // On the row's number: on a phone the middle of a row can be its ⓘ.
      await picker.getByRole('radio', { name: /^4 Fog Hand/ }).click({ position: { x: 20, y: 20 } });
      await expect(picker.getByRole('radio', { name: /^4 Fog Hand/ })).toHaveAttribute('aria-checked', 'true');
      await fills();
    });
  }

  // Purpose (#2457, part 4; Francis, 29 Dec: no words explain a screen): the table of a rolled power says the roll alone,
  // over the table and from Done tapped too early; Done stands alone and fills the foot.
  test(`the rolled power says its roll alone (${size.width})`, async ({ page }) => {
    const sheet = await openPreview(page, size, false, 'previewroll');
    await sheet.getByRole('button', { name: 'Marsh rites, roll' }).click();
    const picker = page.getByRole('dialog', { name: 'Marsh rites: 1 more at level 4' });
    await expect(picker.getByText('Roll d6', { exact: true })).toBeVisible();
    await expect(picker.getByText(/then tap the row/)).toHaveCount(0);
    await picker.getByRole('button', { name: 'Done' }).click();
    await expect(page.locator('body > .button-tip')).toContainText('Roll d6');
    await expect(page.locator('body > .button-tip')).not.toContainText('then tap');
    await page.screenshot({ path: `test-results/layout-screens/2457-roll-${size.width}.png` });
  });
}
