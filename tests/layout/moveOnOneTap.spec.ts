// The GM's Move on in one tap (sl-9, ticket #910; page 81 of december, frames 81-4, 81-4 L, 81-4 T and 81-P3, approved
// 2026-12-09), in a real browser. What it checks, in plain words:
//   1. 81-4, 81-P3: on the layout page's list (`?moveOn=way-crossing`), "Then …" under each row where the move puts a
//      check and the crossing line under the landing's, each one muted line inside its row (the long name and 999 turns
//      too); a tap on a plain way opens no second step.
//   2. 81-4 T: on the GM's Scene with the jetty's ways (`?as=gm&placePage=spot&ways=1`), one tap on a way moves the
//      party: the sheet closes and the toast says where, with Undo; Undo puts the party back. Under "Moved to …", the
//      way, its time and what follows (SL2b, #1055), the long place name's toast too (`ways=messy`).
//   3. 81-4 L: a locked way's tap still opens its step and its question (`?moveOn=locked`, the step as encounter loop B
//      built it).
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820 and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C (81-4-…, 81-P3-…, 81-4T-…, 81-4L-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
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

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM’s Move on in one tap (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (sl-9; 81-4, 81-P3): the row says what follows the move ("Then …") and what the crossing changes, each a
      // muted line inside its row, the long row's too; a tap on a plain way opens no step.
      test('the rows’ Then and crossing lines; no second step', async ({ page }) => {
        await page.goto('/layout.html?moveOn=way-crossing');
        const list = page.getByRole('dialog', { name: 'Move on: From the jetty, where to?' });
        await list.waitFor();
        await settled(list);
        await page.evaluate(() => document.fonts.ready);
        const wreck = list.getByRole('group', { name: '2. The wreck' });
        await expect(wreck.locator('.destination-row__sub--then')).toHaveText('Then Encounter check, 1 in 6');
        const landing = list.getByRole('group', { name: '0. The landing' });
        await expect(landing.locator('.destination-row__sub--changes')).toHaveText('Changes to Wilderness, as The Shingle Beach below the Drowned Customs House is played');
        await expect(wreck.locator('.destination-row__sub--changes')).toHaveCount(0);
        // Muted, as the row's other quiet lines.
        const [then, eye] = await Promise.all([
          wreck.locator('.destination-row__sub--then').evaluate((el) => getComputedStyle(el).color),
          list.locator('.destination-row__sub--unshown').first().evaluate((el) => getComputedStyle(el).color),
        ]);
        expect(then).toBe(eye);
        // Each line stays inside its row, the long name's and the crossing's long Area too.
        for (const row of [landing, list.getByRole('group', { name: '6. The Long Stair of the Drowned Customs House' })]) {
          const [outer, line] = await Promise.all([box(row), box(row.locator('.destination-row__sub--then, .destination-row__sub--changes').last())]);
          expect(line.x + line.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
        }
        await expect(list.getByRole('button', { name: 'Climbing, 999 turns, to 6. The Long Stair of the Drowned Customs House' })).toBeVisible();
        await shoot(page, size.name === 'phone' ? `81-P3-sheet-375-${scheme}` : `81-4-sheet-${size.name}-${scheme}`);
        // One tap, no step: the layout page moves nothing, so the list stays and no way's pop-up opens.
        await wreck.getByRole('button', { name: 'Rowing, 1 turn, to 2. The wreck' }).click();
        await expect(page.getByRole('dialog', { name: 'Move on: Rowing to 2. The wreck' })).toHaveCount(0);
        await expect(page.locator('.move-summary')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Move', exact: true })).toHaveCount(0);
      });

      // Purpose 2 (sl-9; 81-4 T): on the GM's Scene a tap on a way moves the party at once; the toast says where, with
      // Undo (la-6), and Undo puts the party back where it stood.
      test('one tap moves; the toast with Undo', async ({ page }) => {
        test.setTimeout(90_000);
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&ways=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        // The toasts of the set-up go first, so the picture shows the move's own.
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await page.getByRole('button', { name: 'Move on' }).first().click();
        const list = page.getByRole('dialog', { name: /where to\?$/ });
        await list.getByRole('button', { name: 'Rowing, 1 turn, to 2. The wreck' }).click();
        await expect(list).toHaveCount(0);
        const toast = page.locator('.toast').filter({ hasText: /^Moved to The wreck/ });
        await expect(toast).toBeVisible();
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        expect((await box(toast.getByRole('button', { name: 'Undo' }))).height).toBeGreaterThanOrEqual(44);
        // SL2b (#1055; 81-4 T): under "Moved to …", the way, its time and what follows.
        await expect(toast.locator('.toast__detail')).toHaveText('Rowing, 1 turn. Then Encounter check, 1 in 6.');
        await page.evaluate(() => document.fonts.ready);
        await shoot(page, `81-4T-toast-${size.name}-${scheme}`);
        await toast.getByRole('button', { name: 'Undo' }).click();
        // Back at the jetty: its ways on are offered again.
        await page.getByRole('button', { name: 'Move on' }).first().click();
        await expect(page.getByRole('dialog', { name: /where to\?$/ }).getByRole('button', { name: 'Rowing, 1 turn, to 2. The wreck' })).toBeVisible();
      });

      // Purpose 2b (SL2b, #1055; 81-4 T): a move to a place with a long name (59 letters) keeps both of the toast's lines
      // inside the toast, wrapped, with Undo still 44 px.
      test('the move’s toast with a long place name', async ({ page }) => {
        test.setTimeout(90_000);
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&ways=messy');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        await page.getByRole('button', { name: 'Move on' }).first().click();
        const list = page.getByRole('dialog', { name: /where to\?$/ });
        await list.getByRole('button', { name: /^Swimming, 12 turns, to / }).click();
        await expect(list).toHaveCount(0);
        const toast = page.locator('.toast').filter({ hasText: /^Moved to The water stair under the customs house, by the tarred door/ });
        await expect(toast).toBeVisible();
        const line = toast.locator('.toast__detail');
        await expect(line).toHaveText(/^Swimming, 12 turns/);
        const [outer, inner] = await Promise.all([box(toast), box(line)]);
        expect(inner.x + inner.width).toBeLessThanOrEqual(outer.x + outer.width + 1);
        expect((await box(toast.getByRole('button', { name: 'Undo' }))).height).toBeGreaterThanOrEqual(44);
        await page.evaluate(() => document.fonts.ready);
        await shoot(page, `81-4T-toast-long-${size.name}-${scheme}`);
      });

      // Purpose 3 (elb-6; 81-4 L): a locked way still opens its step first, with "Do they get through?", as built.
      test('a locked way still asks', async ({ page }) => {
        await page.goto('/layout.html?moveOn=locked');
        const step = page.getByRole('dialog', { name: 'Move on: Walk to 7. The Strongroom' });
        await step.getByRole('button', { name: 'Yes' }).waitFor();
        await settled(step);
        await page.evaluate(() => document.fonts.ready);
        await expect(step.getByText('Do they get through?')).toBeVisible();
        await expect(step.getByRole('button', { name: 'Move', exact: true })).toHaveCount(0);
        await shoot(page, `81-4L-locked-${size.name}-${scheme}`);
      });
    });
  }
}
