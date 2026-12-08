// Depart at an Area (EB2, #799; spec encounter-loop-b; page 69 of december, frames 69-1, 69-2 C and D, 69-3, 69-8,
// 69-9 A to C, 69-16, approved 2026-12-07), in a real browser on the layout page's invented quay with the Sunken Mill
// adventure (`?places=mill`: the Mill, a `dungeon` Area that names "0. Arrival"; Fenwick Hole, which names none; a
// 44-letter Area of 999 places that names one). What it checks, in plain words:
//   1. 69-3 A, 69-9 B: "Where?" has Arrive on the open Mill's heading and on the folded long Area's, none on Fenwick
//      Hole; Arrive is 44 px tall, 8 px or more from the count and the fold mark, inside the list; the long name wraps
//      beside them (on a phone its count under it).
//   2. 69-3 B, 69-9 C: a search for "mill" lists one Area row, "Arrive at 0. Arrival", first and counted.
//   3. 69-1, 69-16 A, 69-19 A: a tap on Arrive puts "0. Arrival" in Where? with the Mill under it, the turn way chosen
//      and "Set by The Sunken Mill." under the methods; each method 44 px, 8 px apart; the line goes after a tap by hand.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openDepartWhere } from './depart.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'The Drowned Harbour and the Wreck of the Bar';

const box = async (l: Locator) => (await l.boundingBox())!;

/** Every pair of boxes on one row is 8 px or more apart; every box 44 px tall or more. */
function spaced(boxes: { x: number; y: number; width: number; height: number }[]) {
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(44);
  for (const [i, a] of boxes.entries()) {
    for (const b of boxes.slice(i + 1)) {
      const sameRow = Math.abs(a.y - b.y) < 1;
      const gap = sameRow ? Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width)) : Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
      expect(gap).toBeGreaterThanOrEqual(8 - 0.5);
    }
  }
}

async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Depart at an Area (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (69-3 A, 69-9 B): Arrive on a heading that names an arrival place, open or folded, none without one; 44 px, 8 px.
      test('Arrive on the Areas’ headings', async ({ page }) => {
        const picker = await openDepartWhere(page, 'mill');
        const mill = picker.getByRole('region', { name: 'The Sunken Mill' });
        await expect(mill.getByRole('button', { name: '0. Arrival', exact: true })).toBeVisible();
        await expect(picker.getByRole('region', { name: 'Fenwick Hole' }).getByRole('button', { name: /arrive/i })).toHaveCount(0);
        for (const [area, fold] of [
          ['The Sunken Mill', 'Fold The Sunken Mill'],
          [LONG, `Show ${LONG}`],
        ] as const) {
          const region = picker.getByRole('region', { name: area });
          const arrive = region.getByRole('button', { name: `${area}: arrive at 0. Arrival` });
          await expect(arrive).toHaveText('Arrive');
          const head = region.locator('.depart-pick__head');
          const [a, f, c, h] = await Promise.all([box(arrive), box(region.getByRole('button', { name: fold })), box(head.locator('.depart-pick__count')), box(head)]);
          spaced([a, f]);
          // Arrive clear of the count, on the same row or beside it on a phone, and inside its heading.
          expect(a.x).toBeGreaterThanOrEqual(c.x + c.width + 8 - 0.5);
          expect(a.x + a.width).toBeLessThanOrEqual(h.x + h.width + 1);
          expect(f.x + f.width).toBeLessThanOrEqual(h.x + h.width + 1);
        }
        if (size.name === 'phone') {
          // 69-9 B: on a phone the count sits under the long name.
          const head = picker.getByRole('region', { name: LONG }).locator('.depart-pick__head');
          const [name, count] = await Promise.all([box(head.locator('.depart-pick__area')), box(head.locator('.depart-pick__count'))]);
          expect(count.y).toBeGreaterThanOrEqual(name.y + name.height - 1);
        }
        await shoot(page, `${size.name === 'phone' ? '69-9B-where-375' : `69-3A-where-${size.name}`}-${scheme}`);
      });

      // Purpose 2 (69-3 B, 69-9 C): a search for the Area's name finds one Arrive row, first and counted.
      test("a search for an Area's name", async ({ page }) => {
        const picker = await openDepartWhere(page, 'mill');
        await picker.getByRole('textbox', { name: 'Search places by name or map number' }).fill('mill');
        const found = picker.getByRole('region', { name: 'Places found' });
        await expect(found.getByText('3 places.')).toBeVisible();
        const first = found.getByRole('button').first();
        await expect(first).toHaveAccessibleName('The Sunken Mill: arrive at 0. Arrival');
        await expect(first).toContainText('Arrive at 0. Arrival');
        expect((await box(first)).height).toBeGreaterThanOrEqual(44);
        await shoot(page, `${size.name === 'phone' ? '69-9C-search-375' : `69-3B-search-${size.name}`}-${scheme}`);
      });

      // Purpose 3 (69-1, 69-16 A, 69-19 A): Arrive fills Where? and the method, with "Set by The Sunken Mill." under it.
      test('Depart after Arrive', async ({ page }) => {
        const picker = await openDepartWhere(page, 'mill');
        await picker.getByRole('button', { name: 'The Sunken Mill: arrive at 0. Arrival' }).click();
        const sheet = page.getByRole('dialog', { name: /Depart$/ });
        await expect(sheet.getByRole('button', { name: 'Where?: 0. Arrival, The Sunken Mill' })).toBeVisible();
        const how = sheet.getByRole('group', { name: 'Exploration method' });
        await expect(how.getByRole('button', { name: 'Under the quay' })).toHaveAttribute('aria-pressed', 'true');
        const line = sheet.locator('.depart-sheet__source');
        await expect(line).toHaveText('Set by The Sunken Mill.');
        const options = await Promise.all((await how.getByRole('button').all()).map(box));
        spaced(options);
        expect((await box(line)).y).toBeGreaterThan((await box(how)).y + (await box(how)).height - 1);
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        await shoot(page, `${size.name === 'phone' ? '69-19A-depart-375' : `69-1-depart-${size.name}`}-${scheme}`);
        await how.getByRole('button', { name: 'Point to point' }).click();
        await expect(line).toHaveCount(0);
      });
    });
  }
}
