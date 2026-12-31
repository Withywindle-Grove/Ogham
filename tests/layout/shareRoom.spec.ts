// Share the room, a player's (#2270; docs/specs/town.md, TWN11; mockups M92 and M93, approved 2026-12-27; the phone's by
// Claude), in a real browser on the layout page's invented lake town (src/testing/innScenes.tsx), at 1180 and 375 px, light
// and dark. What it checks, in plain words:
//   * a room that the character has, with two beds or more, has Share under the list; its pop-up shows the others as
//     circles, the beds and Share;
//   * who shares a room is a row of small circles in the room's own row, also with nine of them on a phone;
//   * each state: loading, not read, nobody else in the town, too few beds;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}
async function openShare(page: Page, query: string) {
  await page.goto(`/layout.html?inn=player&${query}`);
  await page.getByRole('button', { name: 'Share', exact: true }).click();
  const share = page.getByRole('dialog', { name: 'Share the room' });
  await expect(share).toBeVisible();
  return share;
}

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`share the room (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, deviceScaleFactor: 2 });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/share-room-${name}-${width}-${scheme}.png` });

      // Purpose (M93, M92): pick one, share, and the circles stand in the room's row; the pop-up is gone.
      test('sharing with one', async ({ page }) => {
        const share = await openShare(page, 'state=taken');
        await share.getByRole('button', { name: 'Briar of the Nine Wet Steps' }).click();
        await clean(page);
        await shot(page, 'picked');
        await share.getByRole('button', { name: 'Share' }).click();
        await expect(page.getByText('Wren shares Shared room with Briar of the Nine Wet Steps.')).toBeVisible();
        await expect(share).toHaveCount(0);
        await expect(page.getByRole('row', { name: /Shared room/ }).getByRole('img')).toHaveCount(2);
        await clean(page);
        await shot(page, 'shared');
      });

      // Purpose: nine beds full: the circles wrap in the row and in the pop-up, and no name pushes anything out.
      test('a crowd', async ({ page }) => {
        const share = await openShare(page, 'state=crowd');
        await expect(share.getByRole('button', { pressed: true })).toHaveCount(8);
        await clean(page);
        await shot(page, 'crowd');
        await share.getByRole('button', { name: /close/i }).click();
        await page.getByRole('row', { name: /The long loft/ }).scrollIntoViewIfNeeded();
        await clean(page);
        await shot(page, 'crowd-row');
      });

      // Purpose: too few beds is said in the database's words at the button, and what was picked stands.
      test('too few beds', async ({ page }) => {
        const share = await openShare(page, 'state=taken&more=1');
        for (const name of ['Ash', 'Moss']) await share.getByRole('button', { name, exact: true }).last().click();
        await share.getByRole('button', { name: 'Share' }).click();
        await expect(page.getByText("There aren't enough beds in that room: it has 2.")).toBeVisible();
        await shot(page, 'beds');
      });

      // Purpose (M92, M129): Rest here stands beside the other acts and opens its pop-up; the GM reads who rests here.
      test('a rest from the inn', async ({ page }) => {
        await page.goto('/layout.html?inn=player&state=shared');
        const rest = page.getByRole('button', { name: 'Rest here' });
        await rest.scrollIntoViewIfNeeded();
        await clean(page);
        await shot(page, 'rest-act');
        await rest.click();
        await expect(page.getByRole('radio', { name: /^Sleep/ })).toBeAttached();
        await clean(page);
        await shot(page, 'rest-here');
        await page.goto('/layout.html?inn=gm&state=resting');
        await expect(page.getByRole('heading', { name: 'Resting' })).toBeVisible();
        await clean(page);
        await shot(page, 'gm-rests');
      });

      // Purpose: what stands while the people are read, when they can't be read, and with nobody else in the town.
      test('the other states', async ({ page }) => {
        for (const [name, query, says] of [
          ['wait', 'state=taken&people=wait', null],
          ['fail', 'state=taken&people=fail', 'Couldn’t read who is in this town.'],
          ['alone', 'state=alone', 'Nobody else is in this town now.'],
        ] as const) {
          const share = await openShare(page, query);
          if (says) await expect(share.getByText(says)).toBeVisible();
          await clean(page);
          await shot(page, name);
        }
        // The line drops before the people are read.
        const share = await openShare(page, 'state=taken&people=wait');
        await page.context().setOffline(true);
        await expect(share.getByText('You’re offline. Try again when you’re back.')).toBeVisible();
        await shot(page, 'offline');
        await page.context().setOffline(false);
      });
    });
  }
}
