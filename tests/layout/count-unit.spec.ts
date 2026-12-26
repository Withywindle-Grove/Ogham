// A count names its unit (G-233, piece C of docs/specs/dec5-gaps.md; page 49 frame 49-1, approved 2026-11-28 with
// findings 2 and 3), among the pinned things of the new Player tab (page 99, 99-P2; #1835) of the shared P1-like
// character (`layout.html?as=player&new=player&p1=units|unitsmessy`, src/testing/layoutP1Character.ts). Purposes, at a
// phone (375) and a tablet held sideways (1180), light and dark:
//   Each row says its count in the item's unit ("2 of 3 portions"), a wand with no unit keeps "charges", and a hidden
//   count says "Portions: ?".
//   The button stays "Use"; its spoken name says the unit ("Use a portion of Rum bottle"; "an" before a vowel).
//   The messy data: "999 of 999 doses" under a long name, a full count of 1 as "1 dose left" (finding 3), "2 of 4
//   ounces"; Use stays at least 44 by 44 and nothing scrolls sideways.
//   The item's pop-up (99-P21, 100-P26) says the count in its unit beside its embers, and its button says the unit.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const;

const LONG = 'Black-water physic of the drowned abbey’s infirmary';

async function openPlayer(page: Page, head: string) {
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  const pinned = page.getByRole('region', { name: 'Pinned', exact: true });
  await expect(pinned).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return pinned;
}

const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} (${size.width} px), ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('each row says its count in its unit; Use keeps its word and says the unit aloud', async ({ page }, info) => {
        const pinned = await openPlayer(page, 'units');
        await expect(pinned.getByRole('button', { name: /^Rum bottle.*2 of 3 portions/ })).toBeVisible();
        await expect(pinned.getByText('2 of 3 portions', { exact: true })).toBeVisible();
        await expect(pinned.getByRole('button', { name: /^Glow wand.*3 of 5 charges/ })).toBeVisible();
        await expect(pinned.getByText('Portions: ?', { exact: true })).toBeVisible();
        const use = pinned.getByRole('button', { name: 'Use a portion of Rum bottle' });
        await expect(use).toHaveText(/^Use\b/);
        await expect(pinned.getByRole('button', { name: 'Use a charge of Glow wand' })).toHaveCount(1);
        await expect(pinned.getByRole('button', { name: 'Use a portion of Rum flask' })).toHaveCount(1);
        expect(await noSidewaysScroll(page)).toBe(false);
        await page.screenshot({ path: info.outputPath(`units-${size.width}-${scheme}.png`), fullPage: true });
      });

      test('the messy data: 999 of 999 doses, 1 dose left, 2 of 4 ounces, "Use an ounce"', async ({ page }, info) => {
        const pinned = await openPlayer(page, 'unitsmessy');
        await expect(pinned.getByRole('button', { name: /999 of 999 doses/ })).toBeVisible();
        await expect(pinned.getByRole('button', { name: /^Salve tin.*1 dose left/ })).toBeVisible();
        await expect(pinned.getByRole('button', { name: /^Lamp oil can.*2 of 4 ounces/ })).toBeVisible();
        for (const name of ['Use an ounce of Lamp oil can', 'Use a dose of Salve tin', `Use a dose of ${LONG}`]) {
          const box = (await pinned.getByRole('button', { name }).boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(43.5);
          expect(box.height).toBeGreaterThanOrEqual(43.5);
        }
        expect(await noSidewaysScroll(page)).toBe(false);
        await page.screenshot({ path: info.outputPath(`units-messy-${size.width}-${scheme}.png`), fullPage: true });
      });

      test('the item’s pop-up says the count in its unit, beside its embers', async ({ page }, info) => {
        const pinned = await openPlayer(page, 'units');
        await pinned.getByRole('button', { name: /^Rum bottle/ }).click();
        const popup = page.getByRole('dialog', { name: 'Rum bottle' });
        const left = popup.locator('.thing-popup__left');
        await expect(left).toHaveText('2 of 3 portions');
        await expect(left.locator('.embers__ember')).toHaveCount(2);
        await expect(popup.getByRole('button', { name: 'Use a portion of Rum bottle' })).toHaveText('Use a portion');
        expect(await noSidewaysScroll(page)).toBe(false);
        await page.screenshot({ path: info.outputPath(`units-popup-${size.width}-${scheme}.png`) });
      });
    });
  }
}
