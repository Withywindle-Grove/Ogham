// The review of the creation entry format loop (PR 713, 2026-12-09), its Important findings, in a real browser at
// 1180 × 820 and 375 × 812, light and dark. Purposes, in plain words:
//   1. At hand's pop-up for a burning light (page M2, frame M2n): its labelled lines ("Light", "Refills") sit 8 px
//      apart, as every book reader's (spec docs/specs/creation-entry-format.md, "Labelled lines. 8 px apart").
//   2. A status's pop-up on the Player tab (frame M2k): "Source" and "Set by" sit 8 px apart. The harness has no status
//      with a log line, so the check draws a second copy of the sheet's own Source line under it.
//   3. The GM's stock table: a thing's name is in the book's brick (`--book-label`), as frame TW8 draws it (Francis,
//      2026-12-09: "back to red").
// Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

/** `more`: "&new=player" opens the new Player tab (page 99). */
async function openPlayer(page: Page, width: number, height: number, scheme: 'light' | 'dark', more = '') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&p1=1${more}`);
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
    // Purpose 1. It goes with #1850: the new page's pop-up (99-P21, 100-P26) has no labelled lines.
    test(`At hand's light pop-up: its labelled lines 8 px apart (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, size.width, size.height, scheme);
      // The light's own tile, beside the level (79-11, la-5).
      await page.locator('.player-tiles__light').getByRole('button', { name: 'Storm lantern', exact: true }).click();
      const pop = page.getByRole('dialog').last();
      await expect(pop.locator('.at-hand-sheet .book-line')).toHaveCount(2);
      expect(await gaps(pop.locator('.at-hand-sheet'))).toEqual([8]);
    });

    // Purpose 2.
    test(`a status's pop-up: Source and Set by 8 px apart (${size.name}, ${scheme})`, async ({ page }) => {
      await openPlayer(page, size.width, size.height, scheme, '&new=player');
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

    // Purpose 3.
    test(`the stock table: a thing's name in the book's brick (${size.name}, ${scheme})`, async ({ page }) => {
      if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=gm&gmTown=under&townPlaces=8&stock=3');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      const places = page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
      await expect(places.getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
      const all = places.getByRole('button', { name: 'Show all 8' });
      if (await all.isVisible()) await all.click();
      await places.getByRole('button', { name: 'Open 3. The Reed Market' }).click();
      const table = page.getByRole('dialog').last().getByRole('table', { name: 'Market goods' });
      await expect(table).toBeVisible();
      const name = table.locator('.stock-table__name').first();
      const colours = await name.evaluate((el) => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--book-label)';
        el.parentElement!.appendChild(probe);
        const want = getComputedStyle(probe).color;
        probe.remove();
        return { got: getComputedStyle(el).color, want };
      });
      expect(colours.got).toBe(colours.want);
    });
  }
}

// Purpose (review of PR 713, nit 7; frame 70's `.pop .sh`): in a pop-up, a book sub-heading has 12 px above it and
// 4 px under it, after a labelled line or after a list, as the frame draws, not 20 and 12. It reads today's Details: the
// new page's class page (99-P12) has no sub-heading here, so #1850 must open another pop-up for this rule.
for (const size of SIZES) {
  test(`a class's entry pop-up: 12 px over each sub-heading and 4 px under it (${size.name})`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/layout.html?as=player&p1=details');
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    await expect(page.locator('.player-level')).toBeVisible();
    const fold = page.getByRole('region', { name: 'Details' }).getByRole('button', { name: 'Details' });
    await fold.scrollIntoViewIfNeeded();
    await fold.click();
    await page.getByRole('button', { name: 'Class: Lantern Warden. Open' }).click();
    const entry = page.getByRole('dialog').last();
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
