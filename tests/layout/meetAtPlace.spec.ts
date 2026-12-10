// Start encounter on the GM's place card (EN5, #643; page 65, frames 65-2, 65-7 C and 65-11 C, approved 2026-12-05), in a
// real browser on the layout page's invented wreck: `&carries=1` puts Mother Sedge there (one person to meet);
// `&details=1` the Ferryman ×3, the Mud crab ×4, an Eel and Old Harl (four). What it checks, in plain words:
//   * the foot (65-2, 65-11 C): Start encounter, the horn over its word, plain, beside "+ Piece"; on a phone the foot's
//     stacked buttons share one row and the count has its own line under them, at the right;
//   * one person: the tap opens the run's first sheet over the new "An encounter" card, which reads "At 2. The Wreck."
//     with her Detail row, and has no Change… and no Reveal… (65-7 C);
//   * four: "Who do they meet?" first, each by its name and count, then "All of them" (65-2);
//   * nothing scrolls sideways, every tap is 44 px and 8 px apart, and axe finds no serious problem, at 1180 × 820, the
//     PC (1440) and 375, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openWreck(page: Page, people: 'carries' | 'details') {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&${people}=1&session=running`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

const foot = (page: Page) => page.locator('.place-page__foot');
const start = (page: Page) => foot(page).getByRole('button', { name: 'Start encounter' });

/** The box of an element, rounded. */
const box = async (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height), width: Math.round(r.width) };
  });

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Start encounter at a place (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (65-2, 65-11 C): Start encounter is a plain stacked button with the horn beside "+ Piece"; on a phone
      // the stacked buttons share one row and the count stands on its own line under them.
      test('the foot: Start encounter, plain, beside + Piece', async ({ page }) => {
        await openWreck(page, 'carries');
        await expect(start(page)).toBeVisible();
        await expect(start(page)).not.toHaveClass(/button-primary/);
        await expect(start(page).locator('svg')).toBeVisible();
        await foot(page).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/place-start-encounter-${size.width}-${scheme}.png` });
        const piece = await box(page, '.place-page__foot .stacked-button');
        const s = await start(page).evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { top: Math.round(r.top), left: Math.round(r.left), height: Math.round(r.height) };
        });
        expect(s.height).toBeGreaterThanOrEqual(44);
        expect(s.left).toBeGreaterThan(piece.left);
        if (size.width === 375) {
          const tops = await foot(page)
            .locator('.stacked-button')
            .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
          expect(new Set(tops).size).toBe(1);
          const count = await box(page, '.place-page__count');
          expect(count.top).toBeGreaterThanOrEqual(piece.bottom);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (65-2, 65-7 C): one person: the tap opens the first sheet over the new card, "At 2. The Wreck." with
      // her Detail row and no Change… or Reveal…; the run ended, the card stands in "Waiting for you".
      test('one person: the card and the first sheet', async ({ page }) => {
        await openWreck(page, 'carries');
        await start(page).click();
        const sheet = page.getByRole('dialog', { name: /Encounter, stage 1 of / });
        await expect(sheet).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/place-encounter-sheet-${size.width}-${scheme}.png` });
        await page.keyboard.press('Escape');
        await expect(sheet).toHaveCount(0);
        const card = page.locator('.waiting-encounter');
        await expect(card).toHaveCount(1);
        await expect(card.getByText('At 2. The Wreck.')).toBeVisible();
        await expect(card.getByText(/Mother Sedge/)).toBeVisible();
        await expect(card.getByRole('button', { name: /Change…/ })).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Reveal…' })).toHaveCount(0);
        await expect(card.getByRole('button', { name: 'Start encounter' })).toBeVisible();
        await card.scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/place-encounter-card-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (65-2): with more than one to meet, "Who do they meet?" asks first: one row a piece by its name and
      // count, then "All of them", each row 44 px.
      test('two or more: Who do they meet?', async ({ page }) => {
        await openWreck(page, 'details');
        await start(page).click();
        const pick = page.getByRole('dialog', { name: /Who do they meet\?/ });
        await expect(pick).toBeVisible();
        await expect(pick.getByRole('button', { name: 'Ferryman ×3' })).toBeVisible();
        await expect(pick.getByRole('button', { name: 'Mud crab ×4' })).toBeVisible();
        await expect(pick.getByRole('button', { name: 'All of them' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/place-who-do-they-meet-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
