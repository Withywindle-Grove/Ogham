// The GM place page's sitting C answers that change the screen (gpp-13; Francis, 19 Dec 2026, 14:48 UTC; #1416; no
// mockup: approved from these pictures), in a real browser on the layout page's invented harbour
// (`?as=gm&placePage=spots`, no session yet; src/testing/layoutHarness.tsx). gpp-9's turn tile across the card is checked
// in dungeonPlacePage.spec.ts. What it checks, in plain words:
//   (gpp-7, the check's sentence behind an ⓘ under its switch, left the GM's page with its Rules sheet, #1742; Region's
//   Rules has the Encounters switch instead, #1680: gmRulesTiles.spec.ts. gpp-12's Procedure, a row of the Scene's ⋯,
//   left it with #1670, scene-build SB2.)
//   1. gpp-13: before the first session the header has no session in it, not the campaign's name again; once a session
//      starts, "Session 1" stands there.
//   2. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function open(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
}

async function checked(page: Page, shot: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM place page's sitting C answers (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (gpp-13).
      test('gpp-13: no session in the header before the first one; it stands there once one starts', async ({ page }) => {
        await open(page, '/layout.html?as=gm&placePage=spots');
        await expect(page.getByRole('heading', { name: 'No session yet' })).toBeAttached();
        // The date stands in the header; the session does not.
        await expect(page.locator('.scene-bar__date')).toBeVisible();
        await expect(page.locator('.scene-bar__session')).toHaveCount(0);
        await checked(page, `gpp-13-no-session-line-${size.name}-${scheme}`);
        await page.getByRole('button', { name: 'Start session' }).click();
        await expect(page.locator('.scene-bar__session')).toContainText('Session 1');
      });
    });
  }
}
