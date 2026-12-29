// End expedition's sheet away from a town (#2251; docs/specs/town.md, TWN6; page 87 of december, frame 87-D1, approved
// 2026-12-22 for its parts; the Asynchronous switch left out, MT4), in a real browser on the layout page's invented quay
// with the isle adventure. What it checks:
//   1. With no place: Where "Pick a place", Transit time at "No time", Cancel · End expedition; the foot fills its row,
//      56 px tall, End expedition at the right, the sheet's one accent; the title is the standard red one.
//   2. With a place of the pack: its name bold over its Area; the place picker itself, open.
//   3. With a typed name and 2 days.
//   4. End expedition with no place says why above itself, inside the screen, and the sheet stays.
//   5. The messy case: a long name wraps inside its box, and 99 days fit.
//   6. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart, openDepart, timeOption } from './depart.ts';
import { endSheet, typeEndPlace } from './endExpedition.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => (await l.boundingBox())!;

/** An expedition at a typed field, and End expedition's sheet open on it. */
async function open(page: Page): Promise<Locator> {
  await page.goto('/layout.html?as=gm&town=town&places=isle');
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  await expect(page.locator('.skeleton')).toHaveCount(0);
  await openDepart(page);
  await departStart(page);
  await expect(page.getByRole('heading', { name: 'The Mustering Field' })).toBeVisible();
  await timeOption(page, 'End expedition');
  const sheet = endSheet(page);
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // Start's toast goes first: it covers the sheet's foot on a phone.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  return sheet;
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`End expedition (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (87-D1): the sheet as it opens, its parts and its foot.
      test('with no place yet, and what End expedition says then', async ({ page }) => {
        const sheet = await open(page);
        await expect(sheet.getByRole('button', { name: 'Where: Pick a place' })).toBeVisible();
        await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('No time');
        const cancel = sheet.getByRole('button', { name: 'Cancel' });
        const end = sheet.getByRole('button', { name: 'End expedition' });
        const [left, right] = await Promise.all([box(cancel), box(end)]);
        for (const b of [left, right]) expect(b.height).toBeGreaterThanOrEqual(56);
        // On a phone the words do not fit half the row, by 0.4 px: the foot is a list, the main one last (prt-6). No word breaks.
        if (size.name === 'phone') expect(right.y).toBeGreaterThanOrEqual(left.y + left.height);
        else {
          expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
          expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
        }
        const lines = await end.evaluate((el) => {
          const words = document.createRange();
          words.selectNodeContents([...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!);
          return words.getClientRects().length;
        });
        expect(lines).toBe(1);
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        await shoot(page, `87-D1-end-no-place-${size.name}-${scheme}`);
        // Purpose 4: tapped with no place, it says why above itself, in the screen; the sheet stays.
        await end.click();
        const why = page.getByRole('status').filter({ hasText: 'Pick a place first' });
        await expect(why).toContainText('The expedition ends at a place.');
        const said = await box(why);
        expect(said.x).toBeGreaterThanOrEqual(0);
        expect(said.x + said.width).toBeLessThanOrEqual(size.width);
        expect(said.y).toBeGreaterThanOrEqual(0);
        await expect(sheet).toBeVisible();
        await shoot(page, `87-D1-end-says-why-${size.name}-${scheme}`);
      });

      // Purpose 2: the built place picker opens over the sheet; a pack's place stands in Where, bold over its Area.
      test('with a place of the pack, through the place picker', async ({ page }) => {
        const sheet = await open(page);
        await sheet.getByRole('button', { name: 'Where: Pick a place' }).click();
        const picker = page.getByRole('dialog', { name: /Where\?$/ });
        await picker.getByRole('textbox', { name: 'Search places by name or map number' }).waitFor();
        await shoot(page, `87-D1-end-picker-${size.name}-${scheme}`);
        await picker.getByRole('textbox', { name: 'Search places by name or map number' }).fill('The Wreck');
        await picker.getByRole('button', { name: 'The Wreck (Location)', exact: true }).click();
        const where = sheet.getByRole('button', { name: 'Where: 2. The Wreck, The Drowned Harbour', exact: true });
        await expect(where).toBeVisible();
        await shoot(page, `87-D1-end-place-${size.name}-${scheme}`);
      });

      // Purpose 3: a typed name, and two days on the way.
      test('with a typed name and 2 days', async ({ page }) => {
        const sheet = await open(page);
        await typeEndPlace(page, 'Fenwick');
        await sheet.getByRole('button', { name: 'More Transit time' }).click();
        await sheet.getByRole('button', { name: 'More Transit time' }).click();
        await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('2 days');
        await expect(sheet.getByRole('button', { name: 'Where: Fenwick' })).toBeVisible();
        await shoot(page, `87-D1-end-typed-2-days-${size.name}-${scheme}`);
      });

      // Purpose 5: a long name wraps inside its box with the chevron still in it, and the most days fit.
      test('a long name and 99 days', async ({ page }) => {
        const sheet = await open(page);
        await typeEndPlace(page, 'The Customs Shed of the Old Lantern Wardens, Long Since Flooded');
        const more = sheet.getByRole('button', { name: 'More Transit time' });
        for (let i = 0; i < 99; i++) await more.click();
        await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('99 days');
        const where = sheet.getByRole('button', { name: /^Where: / });
        const [outer, chevron] = await Promise.all([box(where), box(where.locator('svg').last())]);
        expect(chevron.x + chevron.width).toBeLessThanOrEqual(outer.x + outer.width);
        await shoot(page, `end-long-name-${size.name}-${scheme}`);
      });
    });
  }
}
