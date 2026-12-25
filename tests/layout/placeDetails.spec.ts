// What the place card's boxes hold (spec scene-pack, piece B, #205, as #1671 changes it; scene-build SB3), on the layout
// page's wreck (`layout.html?as=gm&placePage=wreck&details=…`; src/testing/layoutHarness.tsx), in a real browser at
// 1024 px and 375 px, light and dark, and with Larger text at 375 px. Test pictures under
// test-results/layout-screens/details-*.png. Purposes, in plain words:
//   The words. The book's own text stands whole on the card, a list under the words it belongs to, then a box for each
//        creature, hoard and thing; the old detail rows ("Ferryman: read it") and book mode are gone.
//   The taps. The Ferryman's box opens his encounter's panel; the lamp oil's box opens its entry, its words whole.
//   Messy. A long name and a creature no pack has keep every word, with nothing cut or scrolling sideways.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function open(page: Page, scheme: 'light' | 'dark', details: string, larger = false) {
  await page.emulateMedia({ colorScheme: scheme });
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&details=${details}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Open the encounter: Mud crab' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const shot = (page: Page, frame: string, width: number, scheme: string) => page.screenshot({ path: `test-results/layout-screens/details-${frame}-${width}-${scheme}.png`, fullPage: true });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`what the place card's boxes hold (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: the words, whole and in the book's order, with no old detail row and no book mode beside them.
      test('the book’s words, then a box for each creature, hoard and thing', async ({ page }) => {
        await open(page, scheme, '1');
        const card = page.locator('.place-page__card');
        await expect(card.getByText(/A cog on her side/)).toBeVisible();
        await expect(card.getByText('Wants: the wreck stripped before the tide turns.')).toBeVisible();
        for (const name of ['Open the encounter: Ferryman', 'Open the treasure: Strongbox', 'Open Lamp oil']) await expect(card.getByRole('button', { name })).toBeVisible();
        await expect(page.getByRole('button', { name: /: read it$/ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'From the book', exact: true })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'boxes', size.width, scheme);
      });

      // Purpose: the lamp oil's box opens the thing's own entry, its words whole; the Ferryman's box opens his encounter's panel.
      test('a thing’s box opens its entry, a creature’s opens the encounter panel', async ({ page }) => {
        await open(page, scheme, '1');
        await page.getByRole('button', { name: 'Open Lamp oil' }).click();
        await expect(page.getByRole('dialog', { name: 'Lamp oil' }).getByText(/One flask fills a lantern once\./)).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await page.getByRole('button', { name: 'Open the encounter: Ferryman' }).click();
        // The panel over the place's card, with no sheet of the run yet (97-G13; #1679).
        const panel = page.locator('.encounter-stage__panel');
        await expect(panel.getByRole('heading', { name: /Ferryman/ })).toBeVisible();
        await expect(panel.getByRole('button', { name: 'Start encounter' })).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // The box tapped is out of reach now, so the focus is on the panel, for the keyboard and a screen reader.
        await expect(panel).toBeFocused();
      });
    });
  }
}

// Purpose: messy data at 375 px, with Larger text too: a long name wraps whole in its box, a creature no pack has keeps
// the book's words, and nothing is cut or scrolls sideways.
for (const scheme of ['light', 'dark'] as const) {
  for (const larger of [false, true]) {
    test(`messy boxes stay whole (375 px, ${scheme}${larger ? ', Larger text' : ''})`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await open(page, scheme, 'messy', larger);
      await expect(page.getByText('Something big turns over in the silt.').first()).toBeVisible();
      const long = page.locator('.book-rows__box').filter({ hasText: 'Ferryman of the Nine Drowned Tides and the Long Sedge Causeway' });
      await expect(long).toHaveCount(1);
      expect(await long.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      expect(await layoutProblems(page)).toEqual([]);
      await long.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/details-messy${larger ? '-larger' : ''}-375-${scheme}.png`, fullPage: true });
    });
  }
}
