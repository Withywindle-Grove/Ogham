// #840 (ap4-1, the setting in play's book view): its visible change, in a real browser on the layout page with a
// supplement attached (`?supplement=1`: The Reed Zine, its toolkit articles and adventure left switched off, its three
// pick lists with nothing picked). Purposes:
//   The GM's Reference lists only what is in play: The Reed Zine has no tab (nothing of it is in play), and no entry of
//   a switched-off article (Marsh creatures' marsh-beast-1) or an unpicked pick-list member (Reed witch) is there;
//   River Rules and Fen Rules have theirs, and on a tablet the open panel shows Fen Rules' Lantern Warden, in play.
//   A campaign's ⋯ → Setting rules (a player's, the one way to it in a campaign) lists the same: no entry of the
//   switched-off article or the unpicked pick list, and Lantern Warden.
//   At 375 px and on a tablet held sideways (1180 px), light: nothing scrolls sideways, axe finds no serious problem.
//   Saves `test-results/layout-screens/setting-in-play-reference-*.png` and `setting-in-play-rules-*.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ });

/** Not there: an entry of a switched-off article, an unpicked pick-list member, the supplement's name. There: what is in play. */
async function onlyInPlay(part: Locator, inPlay: Locator) {
  await expect(inPlay).toBeVisible();
  await expect(part).not.toContainText('marsh-beast-1');
  await expect(part).not.toContainText('Reed witch');
  await expect(part).not.toContainText('Reed Zine');
}

/** The checks, then the picture of the part, in a window as tall as it needs. */
async function picture(page: Page, part: Locator, name: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: 2400 });
  await part.screenshot({ path: `test-results/layout-screens/setting-in-play-${name}-${size.width}.png` });
  await page.setViewportSize(size);
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
]) {
  test.describe(`the setting in play (${size.width} px, light)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    test("the GM's Reference: only what is in play", async ({ page }) => {
      await page.goto('/layout.html?as=gm&supplement=1');
      await campaignRow(page).click();
      await page.getByRole('button', { name: 'Reference', exact: true }).click();
      await expect(page.getByRole('navigation', { name: 'Panels' }).getByRole('heading', { name: 'From the rules' })).toBeVisible();
      const reference = page.locator('.gm-reference');
      // Each pack in play has its tab; the open panel (beside the list from 600 px) shows Lantern Warden.
      await expect(reference.getByRole('button', { name: 'River Rules', exact: true })).toBeVisible();
      await onlyInPlay(reference, size.width < 600 ? reference.getByRole('button', { name: 'Fen Rules', exact: true }) : reference.getByText('Lantern Warden').first());
      await picture(page, reference, 'reference');
    });

    test("a campaign's Setting rules: only what is in play", async ({ page }) => {
      await page.goto('/layout.html?as=player&supplement=1');
      await campaignRow(page).click();
      if (size.width < 600) await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
      else await page.getByRole('button', { name: 'Character options' }).click();
      await page.getByRole('button', { name: 'Setting rules' }).click();
      const browser = page.locator('.rules-browser');
      await expect(browser).toBeVisible();
      for (const kind of await browser.locator('details summary').all()) await kind.click();
      await onlyInPlay(browser, browser.getByText('Lantern Warden').first());
      await picture(page, page.locator('.rules-screen').first(), 'rules');
    });
  });
}
