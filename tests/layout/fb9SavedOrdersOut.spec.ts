// FB-9 (#1379; Francis, 18 Dec 2026, after F-052: "saved marching orders leave the whole app"), in a real browser on
// the layout page. No mockup: a removal in Francis's words, approved from these pictures at sitting C. Purposes, each a
// plain sentence:
//   1. The GM's Scene shows the marching order card with no Saved orders, and the card lays out clean.
//   2. A player's Scene shows the marching order card with no Saved orders either.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { expectTab, openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820, scheme: 'light' },
  { name: 'tablet', width: 1180, height: 820, scheme: 'dark' },
  { name: 'phone', width: 375, height: 812, scheme: 'light' },
] as const;

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches/ });

async function marchingCard(page: Page, as: 'gm' | 'player') {
  await page.goto(`/layout.html?as=${as}`);
  await campaignRow(page).click();
  if (as === 'gm') await expectTab(page, 'Scene');
  else await openTab(page, 'Scene');
  const card = page.locator('section.marching').first();
  // The card's title is for a screen reader only since #1656.
  await expect(card.getByRole('heading', { level: 2 })).toHaveCount(1);
  await page.evaluate(() => document.fonts.ready);
  return card;
}

for (const size of SIZES) {
  test.describe(`No saved orders, ${size.name}, ${size.scheme}`, () => {
    test.use({ colorScheme: size.scheme, viewport: { width: size.width, height: size.height } });

    for (const as of ['gm', 'player'] as const) {
      test(`${as === 'gm' ? 1 : 2}. the ${as}'s marching order card has no Saved orders (${size.name}, ${size.scheme})`, async ({ page }) => {
        const card = await marchingCard(page, as);
        await card.scrollIntoViewIfNeeded();
        await expect(page.getByRole('button', { name: 'Saved orders' })).toHaveCount(0);
        await expect(card.getByText(/Saved orders|Save as…/)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await card.screenshot({ path: `test-results/layout-screens/fb-9-marching-${as}-${size.name}-${size.scheme}.png` });
      });
    }
  });
}
