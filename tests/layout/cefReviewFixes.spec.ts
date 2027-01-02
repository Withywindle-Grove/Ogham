// The review of the creation entry format loop (PR 713, 2026-12-09), its Important findings, in a real browser at
// 1180 × 820 and 375 × 812, light and dark. Purposes, in plain words:
//   (1 was of At hand's light pop-up, gone with #1850: the item's pop-up has no labelled lines, 99-P21.)
//   2. A status's pop-up on the Player tab (frame M2k): "Source" and "Set by" sit 8 px apart. The harness has no status
//      with a log line, so the check draws a second copy of the sheet's own Source line under it.
//   (3 was the old stock table's names, gone with it in #2279.)
// Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openPlayer(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The space between each labelled line and the next one under it, in px. */
async function gaps(scope: Locator) {
  return scope.locator('.book-line').evaluateAll((lines) =>
    lines.flatMap((line) => {
      const next = line.nextElementSibling;
      if (!next || !next.classList.contains('book-line')) return [];
      return [Math.round(next.getBoundingClientRect().top - line.getBoundingClientRect().bottom)];
    }),
  );
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose 2.
    test(`a status's pop-up: Source and Set by 8 px apart (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, size.width, size.height, scheme);
      await page.getByRole('button', { name: /^Chilled, .*Details$/ }).first().click();
      const sheet = page.getByRole('dialog', { name: 'Chilled' }).locator('.status-sheet');
      await expect(sheet.locator('.book-line')).toHaveCount(1);
      await sheet.locator('.book-line').evaluate((source) => {
        const setBy = source.cloneNode(true) as HTMLElement;
        setBy.querySelector('.book-label')!.textContent = 'Set by';
        source.after(setBy);
      });
      expect(await gaps(sheet)).toEqual([8]);
    });
  }
}

// Purpose (review of PR 713, nit 7; frame 70's `.pop .sh`): in a pop-up, a book sub-heading has 12 px above it and
// 4 px under it, after a labelled line or after a list, as the frame draws, not 20 and 12. It reads a class's entry at
// creation: the Details book's class page (99-P12) has no sub-heading.
for (const size of SIZES) {
  test(`a class's entry pop-up: 12 px over each sub-heading and 4 px under it (${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/layout.html?as=new&creation=full');
    await page.getByRole('button', { name: /The Fen Census/ }).click();
    await page.getByRole('button', { name: 'Create your character' }).click();
    await page.getByRole('button', { name: /^Guided/ }).click();
    await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Wit', { exact: true }).fill('10');
    await page.getByLabel('Lore', { exact: true }).fill('13');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
    await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText('Class');
    await page.getByRole('button', { name: 'Lantern Warden', exact: true }).click();
    const entry = page.locator('.entry-panel, .dialog').last();
    await expect(entry.locator('.book-subhead')).toHaveCount(2);
    await page.evaluate(() => document.fonts.ready);
    const spaces = await entry.locator('.book-subhead').evaluateAll((heads) =>
      heads.map((h) => {
        const r = h.getBoundingClientRect();
        return [Math.round(r.top - h.previousElementSibling!.getBoundingClientRect().bottom), Math.round(h.nextElementSibling!.getBoundingClientRect().top - r.bottom)];
      }),
    );
    expect(spaces).toEqual([
      [12, 4],
      [12, 4],
    ]);
  });
}
