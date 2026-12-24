// PR 1182 review, finding 8 (#1169, ruling mpd-7; frame 89-D5, approved 2026-12-11): the "Edit the campaign" pop-up
// that the campaign's name in the GM's Menu bar opens, drawn for sitting C. Purposes, each a plain sentence:
//   1. At 820 and 1180, light and dark, the name in the bar opens the pop-up with the campaign's name, the sigil, Save
//      and Cancel, each with its icon left of the word (#1133 R3-2); nothing runs off the page and the shared checks
//      pass. Named pictures go to
//      test-results/layout-screens (mpa3-rename-<width>-<scheme>.png).
//   2. The pop-up names its form once: the dialog is "Edit the campaign", and the form inside it takes no second name.
// It opens from Players: on the Scene the bar holds the session and the day in the campaign's name's place (#1670).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SCHEMES = ['light', 'dark'] as const;
const CAMPAIGN = 'The Drowned Marches of the Lantern Coast';
// The stand-in files' address serves an invented sigil picture, so the sigil shows as a picture, not a letter.
const SIGIL = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#5b3a29"/><path d="M12 8h16v22l-8-5-8 5z" fill="#e8d9b5"/></svg>';

const bar = (page: Page) => page.locator('.top-row--menu-bar');

async function openPopUp(page: Page) {
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: SIGIL }));
  await page.goto('/layout.html?as=gm&railSigil=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await bar(page).getByRole('button', { name: `Rename ${CAMPAIGN} and change its sigil` }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit the campaign' });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return dialog;
}

for (const width of [820, 1180]) {
  for (const scheme of SCHEMES) {
    test.describe(`${width}×820, ${scheme}`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme });

      test('1. the pop-up holds the name, the sigil, Save and Cancel; nothing overflows', async ({ page }) => {
        const dialog = await openPopUp(page);
        await expect(dialog.locator('#campaign-rename')).toHaveValue(CAMPAIGN);
        await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
        await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
        // #1133 R3-2 (Francis, 2026-12-19): Save and Cancel each draw their icon left of the word.
        for (const name of ['Save', 'Cancel']) await expect(dialog.getByRole('button', { name, exact: true }).locator('svg.icon:first-child')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/mpa3-rename-${width}-${scheme}.png` });
      });
    });
  }
}

test.describe('the form inside the pop-up (1180×820)', () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  test('2. the dialog names the form; the form takes no second name', async ({ page }) => {
    const dialog = await openPopUp(page);
    await expect(dialog.getByRole('form')).toHaveCount(0);
    await expect(dialog.locator('form')).toHaveCount(1);
  });
});
