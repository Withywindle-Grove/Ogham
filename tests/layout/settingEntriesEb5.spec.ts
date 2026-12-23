// An entry of the setting named from a place (encounter loop B, EB5, #802; page 69, frames 69-14 B and D, approved
// 2026-12-07, and 69-15 D, the phone), on the layout page's wreck with `details=1&eb5=1` (src/testing/layoutHarness.tsx):
// the hold's creature is the setting's (River Rules); a Loft names a creature of a pack not attached. In a real browser
// on a tablet held sideways (1180 × 820), the PC (1440) and a phone (375), light and dark. Test pictures under
// test-results/layout-screens/eb5-*.png. Purposes, in plain words:
//   69-14 B. The setting's creature reads by its name in its box, and the box's tap meets it. (Until #1671 its Detail
//        row, with the line's own hit points, stood under its piece on the place card.)
//   69-14 D. The Loft's creature shows only the pack's words; its tap says it isn't in the packs. No id is on the page.
//   Messy (`eb5=messy`): a long name at 375 px and on the tablet, on the card and in the encounter.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const IDS = /river-rules|farshore|bar-lurker|rag-nester/;

async function open(page: Page, scheme: 'light' | 'dark', eb5: '1' | 'messy' = '1') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&details=1&eb5=${eb5}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: /^Start the encounter: Bar lurker/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The encounter's own card, once its first step is closed. */
async function metCard(page: Page) {
  await expect(page.getByRole('dialog', { name: /Encounter, stage 1 of / })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Urgent, 1 waiting' }).click();
  return page.getByRole('dialog', { name: 'Urgent' }).locator('.waiting-encounter');
}

const shot = (page: Page, name: string, width: number, scheme: string) => page.screenshot({ path: `test-results/layout-screens/eb5-${name}-${width}-${scheme}.png`, fullPage: true });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`an entry of the setting named from a place (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });

      // Purpose: 69-14 B and D, the setting's creature by its name, met from its box; the Loft's in the pack's words
      // alone, its tap saying why nothing opens; no id anywhere.
      test("the setting's creature is met from its box", async ({ page }) => {
        await open(page, scheme);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, '69-14B', size.width, scheme);
        await page.getByRole('button', { name: /^Start the encounter: The loft/ }).click();
        await expect(page.getByText('That isn’t in your packs.')).toBeVisible();
        expect(await page.locator('body').innerText()).not.toMatch(IDS);
        await page.screenshot({ path: `test-results/layout-screens/eb5-not-in-packs-${size.width}-${scheme}.png` });
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Start the encounter: Bar lurker' }).click();
        const card = await metCard(page);
        await expect(card).toContainText('Bar lurker');
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: messy, a long name fits in its box and on the encounter's card with nothing past the edge.
      test('a long name fits', async ({ page }) => {
        await open(page, scheme, 'messy');
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, '69-14D-messy', size.width, scheme);
        await page.getByRole('button', { name: 'Start the encounter: Bar lurker of the Outer Sands and the Drowned Bell' }).click();
        await expect(await metCard(page)).toContainText('Bar lurker of the Outer Sands and the Drowned Bell');
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
