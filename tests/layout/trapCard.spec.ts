// A trap as the party enters its place, now that the old Scene's trap card is gone (DT5, #951; scene-build SB18, SB24,
// #1693), in a real browser on the layout page's invented jetty (`&bookRows=1&traps=1&caught=1`; `bookRows=long`, the
// messy one). The trap's pop-up has its own checks in trapPopUp.spec.ts; this one holds what the old card promised, at
// the old card's three sizes, the PC's 1440 px included. What it checks, in plain words:
//   1. Nothing opens by itself; the trap's name in the text opens its pop-up: the trap's name, its kind, its chance with
//      its die, Armed, Disarmed and Sprung, no accent button; every target 44 px or more.
//   2. The trap's own words stand in the place's text beside its name, with nothing to unfold.
//   3. Messy words (a long trap name, a d20's many faces): everything wraps inside the pop-up.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px (a sheet from the foot), light and dark.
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

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};
/** The pop-up at rest: a sheet slides up on a phone, measured once it has stopped. */
const settled = (dialog: Locator) => dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

async function openPlace(page: Page, rows: '1' | 'long') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=${rows}&caught=1&traps=1`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}
async function openTrap(page: Page, tap: string | RegExp, name: string | RegExp) {
  // Its name in the text; a row with no name of its own is a button whole.
  await page.getByRole('link', { name: tap }).or(page.getByRole('button', { name: tap })).click();
  const popUp = page.getByRole('dialog', { name });
  await expect(popUp.getByRole('button', { pressed: true })).toHaveText('Armed');
  await settled(popUp);
  return popUp;
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a trap on entering (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (SB24): the old card's facts, in the pop-up the GM opens.
      test('nothing opens by itself; the pop-up says the trap, its chance with its die, and its states', async ({ page }) => {
        await openPlace(page, '1');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        const popUp = await openTrap(page, 'Open the trap: Loose planks', 'Room trap: Loose planks');
        await expect(popUp.getByText('Springs on 1–2 on d6')).toBeVisible();
        await expect(popUp.locator('svg[data-die="6"]')).toHaveCount(1);
        await expect(popUp.getByRole('group', { name: 'The trap' }).getByRole('button')).toHaveText(['Armed', 'Disarmed', 'Sprung']);
        await expect(popUp.locator('.button-primary')).toHaveCount(0);
        for (const b of await allOf(popUp.locator('button, [role="switch"]'), { atLeast: 5 })) expect((await box(b)).height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/trap-on-entering-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose 2 (SB24, reading 1): the trap's words are the place's own text, read with no tap.
      test('the trap’s words stand in the place’s text', async ({ page }) => {
        await openPlace(page, '1');
        const row = page.locator('.book-rows').first();
        await expect(row.getByRole('link', { name: 'Open the trap: Loose planks' })).toBeVisible();
        await expect(row).toContainText(/Loose planks\W+\w+/);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 3: messy words wrap inside the pop-up.
      test('messy words wrap inside the pop-up', async ({ page }) => {
        await openPlace(page, 'long');
        const inside = async (popUp: Locator) => {
          const edge = await box(popUp);
          for (const part of await allOf(popUp.locator('p, button, h2'), { atLeast: 1 })) {
            const b = await box(part);
            expect(b.x + b.width).toBeLessThanOrEqual(edge.x + edge.width + 1);
          }
        };
        // Six faces of a d20, not in a row, on a trap that stands under a folded heading.
        await page.getByRole('button', { name: /Under the seaward half/ }).click();
        const pile = await openTrap(page, /^Open the trap: Saltmarsh/, /^Room trap: /);
        await expect(pile).toContainText(/Springs on 1\D+3\D+5\D+7\D+9\D+11 on d20/);
        await inside(pile);
        await pile.getByRole('button', { name: 'Close' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        // A very long name.
        await inside(await openTrap(page, /^Open the trap: The ledger of/, /^Trap: The ledger of/));
        await page.screenshot({ path: `test-results/layout-screens/trap-on-entering-messy-${size.name}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }
}
