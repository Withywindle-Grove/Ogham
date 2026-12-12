// A player's tabs stay drawn (SB-5, #883; docs/specs/speed-batch.md, Seam 3), in a real browser on the layout page's
// shared P1-like character (layout.html?as=player&p1=1). What it checks, in plain words: with every tab drawn (Player,
// Scene, Pack, then each again), after each tab change the keyboard's Tab reaches no control of a hidden tab, the
// hidden tabs are drawn but not shown, and axe finds no serious problem (axe reads the shown tab only: the hidden ones
// are out of the page's reading order). At a phone and a landscape tablet, light.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems } from './checks.ts';

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

async function showTab(page: Page, name: 'Player' | 'Scene' | 'Pack') {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: new RegExp(`^${name}\\b`) }).click();
}

/** Tabs through the page (60 stops) and gives back the stops that landed inside a hidden tab. */
async function stopsInHidden(page: Page): Promise<string[]> {
  const found: string[] = [];
  await page.locator('body').focus();
  for (let i = 0; i < 60; i += 1) {
    await page.keyboard.press('Tab');
    const where = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.closest('[hidden]') ? `${el.tagName} ${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? ''}` : null;
    });
    if (where) found.push(where);
  }
  return found;
}

for (const size of [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const) {
  test.describe(`the tabs stay drawn (${size.name} px)`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, colorScheme: 'light', reducedMotion: 'reduce' });

    // Purpose: after each tab change, focus reaches the shown tab only, and axe finds nothing in the hidden ones.
    test(`kept-tabs-${size.name}`, async ({ page }) => {
      await openPlayer(page);
      for (const name of ['Scene', 'Pack', 'Player', 'Scene', 'Pack'] as const) {
        await showTab(page, name);
        await page.waitForTimeout(300);
        if (name === 'Scene') await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
        if (name === 'Pack') await expect(page.locator('.player__tab:not([hidden]) .pack').first()).toBeVisible();
        if (name === 'Player') await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
        expect(await stopsInHidden(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      }
      // Every tab is drawn: two of the three are hidden at the end.
      expect(await page.locator('.player__tab[hidden]').count()).toBeGreaterThanOrEqual(2);
    });
  });
}
