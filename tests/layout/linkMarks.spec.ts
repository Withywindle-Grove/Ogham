// A pack's link marks where its words are only read (#2071; docs/07 Links; the Link in text, docs/06 Components), in a real
// browser with `linkMarks=1` (src/testing/layoutHarness.tsx). No new look: the approved Link in text (mockup page 55,
// frame 55-8 A; the dotted line, page 94, frame 94-9B) in three more places. Francis approved it there from pictures on
// 24 Dec 2026. Test pictures: test-results/layout-screens/link-marks-<place>-<width>.png. Purposes, in plain words:
//   In the table library, the GM's Reference and the rules browser (the GM's and a player's), a mark whose thing the
//   setting has is a link, one whose thing it lacks is plain words, and no raw mark shows. A link opens its thing in the
//   book's pop-up. Nothing scrolls sideways; axe finds no serious problem.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openBarItem, openTab } from './playerTabs.ts';

const TABLET = { width: 1180, height: 820 };
const PHONE = { width: 375, height: 812 };

const start = async (page: Page, as: 'gm' | 'player', size: { width: number; height: number }) => {
  await page.setViewportSize(size);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.goto(`/layout.html?as=${as}&linkMarks=1`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
};

/** The part's links are these, in order; it says the ferryman as plain words; no raw mark is left on the screen. */
const reads = async (page: Page, part: Locator, links: string[]) => {
  await expect(part.getByRole('link')).toHaveText(links);
  await expect(part).toContainText('the ferryman');
  await expect(page.locator('body')).not.toContainText('[[');
};

const picture = async (page: Page, name: string) => {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/link-marks-${name}.png` });
};

const opensTheHook = async (page: Page, link: Locator) => {
  await link.click();
  await expect(page.getByRole('dialog', { name: 'Reed hook' })).toContainText('A long pole with a blunt hook');
};

/** Opens Moss rope in the rules browser, from its list of items. */
const openRope = async (page: Page) => {
  await page.getByText(/^Items: \d+/).click();
  await page.getByRole('button', { name: /^Moss rope/ }).click();
  const entry = page.getByRole('article', { name: 'Moss rope' });
  await expect(entry).toBeVisible();
  await entry.scrollIntoViewIfNeeded();
  return entry;
};

// Purpose: the fault itself. A table that is only read showed its marks raw; now its lead, its rows and their notes draw
// the links that open, and the rest as words.
test('a table in the table library draws its links', async ({ page }) => {
  await start(page, 'gm', TABLET);
  await page.getByRole('button', { name: /^Table library/ }).click();
  await page.getByRole('button', { name: /^What the fen gives back/ }).click();
  const rows = page.locator('.table-rows', { hasText: 'Nothing but mud' });
  await reads(page, rows, ['a reed hook', 'moss rope', 'Reed hooks']);
  await picture(page, 'table-1180');
  await opensTheHook(page, rows.getByRole('link', { name: 'Reed hooks' }));
});

// Purpose: the same in the GM's Reference, in an entry's notes.
test('the GM’s Reference draws an entry’s links', async ({ page }) => {
  await start(page, 'gm', TABLET);
  await openBarItem(page, 'Reference');
  await page.getByRole('button', { name: 'Fen Rules' }).click();
  await page.getByRole('navigation', { name: 'Panels' }).getByRole('button', { name: 'Equipment' }).click();
  const words = page.getByRole('paragraph').filter({ hasText: 'Plaited by' });
  await reads(page, words, ['a reed hook']);
  await picture(page, 'reference-1180');
  await opensTheHook(page, words.getByRole('link'));
});

// Purpose: the same in the rules browser as the GM opens it.
test('the GM’s rules browser draws an entry’s links', async ({ page }) => {
  await start(page, 'gm', TABLET);
  await openTab(page, 'Rules');
  await page.getByRole('button', { name: 'Browse these rules' }).click();
  const entry = await openRope(page);
  await reads(page, entry, ['a reed hook']);
  await picture(page, 'rules-gm-1180');
  await opensTheHook(page, entry.getByRole('link'));
});

// Purpose: the same as a player opens it, on a tablet and on a phone.
for (const size of [TABLET, PHONE]) {
  test(`a player’s rules browser draws an entry’s links (${size.width} px)`, async ({ page }) => {
    await start(page, 'player', size);
    await page.getByRole('button', { name: 'Menu' }).first().click();
    await page.getByRole('button', { name: 'Setting rules' }).click();
    const entry = await openRope(page);
    await reads(page, entry, ['a reed hook']);
    await picture(page, `rules-player-${size.width}`);
    await opensTheHook(page, entry.getByRole('link'));
  });
}
