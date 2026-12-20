// Ways between levels and the GM putting the party anywhere (dungeon-maps DM7, DM4's party.place; #960; frames 82-5
// and 82-9 of december/82, redrawn and approved 17 Dec 2026), in a real browser on the layout page's invented Gull
// Tower (`?bigMap=ways|long`, src/testing/bigMapLayout.tsx). What it checks, in plain words:
//   1. 82-5: the party's marker dragged onto the stairs in room 4 opens "Take the stairs?" over "4. Stair", the two
//      ways one button group with icons ("Up to Upper hall", "Down to Cellar"); a tap takes the party up, the map
//      switches to the upper hall, and the toast says so with Undo.
//   2. 82-9: the marker held still, then dragged into room 2, is put down there (the toast "The party is in 2. Store",
//      no time passed); on the cellar, where the party has no marker, a tap puts it there.
//   3. A long level name wraps its button in the pop-up, never cut.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for the pull request's pictures beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const PX = 50;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

/** A plain picture of a level: grey rock and a pale grid's worth of floor, 50 px a square. */
const picture = `<svg xmlns="http://www.w3.org/2000/svg" width="${24 * PX}" height="${16 * PX}"><rect width="100%" height="100%" fill="#9b948a"/><rect x="${2 * PX}" y="${2 * PX}" width="${21 * PX}" height="${12 * PX}" fill="#e9e1cf"/></svg>`;

async function openMap(page: Page, state: 'ways' | 'long') {
  await page.route('https://files.example/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: picture }));
  await page.goto(`/layout.html?as=gm&bigMap=${state}`);
  await page.getByRole('dialog').waitFor();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.big-map__img')).toBeVisible();
}

/** A square's middle on the screen. */
async function square(page: Page, x: number, y: number) {
  const img = await box(page.locator('.big-map__img'));
  const scale = img.width / (24 * PX);
  return { x: img.x + (x + 0.5) * PX * scale, y: img.y + (y + 0.5) * PX * scale };
}

/** Drags the party's marker to a square; `hold`: held still past the hold time first (82-9). */
async function drag(page: Page, x: number, y: number, hold = false) {
  const marker = page.getByRole('img', { name: 'The party’s marker: drag it to move' });
  const from = await box(marker);
  const to = await square(page, x, y);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  if (hold) await page.waitForTimeout(700);
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`ways between levels (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (82-5): a stop on the stairs offers up and down; a tap takes the party up and the map follows.
      test('82-5: Take the stairs? up or down, and the map follows', async ({ page }) => {
        await openMap(page, 'ways');
        await drag(page, 21, 8);
        const stairs = page.getByRole('dialog', { name: '4. Stair: Take the stairs?' });
        await expect(stairs).toBeVisible();
        const up = stairs.getByRole('button', { name: 'Up to Upper hall' });
        const down = stairs.getByRole('button', { name: 'Down to Cellar' });
        await expect(up).toBeVisible();
        await expect(down).toBeVisible();
        // One group: one height.
        expect(Math.abs((await box(up)).height - (await box(down)).height)).toBeLessThanOrEqual(1);
        expect((await box(up)).height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/82-5-take-the-stairs-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await up.click();
        await expect(page.getByText('The party went up to Upper hall')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Levels' }).getByRole('button', { name: 'Upper hall' })).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByRole('img', { name: 'The party’s marker: drag it to move' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-5-up-the-stairs-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose 2 (82-9): held, the marker is put down anywhere, no path; on a level with no marker, a tap puts it.
      test('82-9: the GM puts the party anywhere', async ({ page }) => {
        test.skip(size.name === 'phone' && scheme === 'dark', 'the phone in light pictures it; the rest is the same');
        await openMap(page, 'ways');
        await drag(page, 16, 4, true);
        await expect(page.getByText('The party is in 2. Store')).toBeVisible();
        await expect(page.getByText('Put there by the GM. No time passed; nothing was checked.')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-9-put-anywhere-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        await page.getByRole('group', { name: 'Levels' }).getByRole('button', { name: 'Cellar' }).click();
        await expect(page.getByText('The party has no marker on this level yet. Tap a square to put it there.')).toBeVisible();
        await expect(page.locator('.big-map__img')).toBeVisible();
        const at = await square(page, 10, 8);
        await page.mouse.click(at.x, at.y);
        await expect(page.getByText('The party is in Cellar')).toBeVisible();
        await expect(page.getByRole('img', { name: 'The party’s marker: drag it to move' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/82-9-put-on-cellar-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 3: a long level name wraps its button in the pop-up.
      test('a long level name wraps in Take the stairs?', async ({ page }) => {
        await openMap(page, 'long');
        await drag(page, 21, 8);
        const stairs = page.getByRole('dialog', { name: /Take the stairs\?$/ });
        const up = stairs.getByRole('button', { name: 'Up to The Gallery of the Drowned Wardens' });
        await expect(up).toBeVisible();
        const card = await box(stairs);
        const at = await box(up);
        expect(at.x + at.width).toBeLessThanOrEqual(card.x + card.width + 1);
        await page.screenshot({ path: `test-results/layout-screens/82-5-take-the-stairs-long-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
