// A cast that starts a light (the magic loop, MG6 #668; page 68, frames 68-F1 to 68-F3, approved 2026-12-06), at
// 1180 × 820, 1440 × 900 and 375 × 812, light and dark. The world is layout.html's ?magic=1&glimmers=light…: Wren's
// glimmer names the light type "fen-glow" (6 turns), always ready, a rushlight lit. Purposes, each a plain sentence:
//   1. After Cast on the glimmer (68-F1, 68-F3 left), At hand's light block shows the spell's light: the ring over
//      "Put out" one target of 72 by 76 at least, the spell's name a tap of 44 px or more, "Lit, 6 turns left", no Keep
//      lit row; the page fits (no sideways scroll, every target 44 px, nothing cut, accessible).
//   2. The light ended (68-F2, 68-F3 right): the still ring read "<spell>, ended", "Ended" under the name, Light another
//      a 44 px target at the block's right edge; the page fits. In 68-F2 it runs out while the player watches, so the
//      toast "<spell> ended" with Light another shows as the frame draws it (sitting C, M1).
//   3. The 44-letter glimmer wraps beside the ring, which keeps its 72 px column, inside the block.
// Each frame is saved to layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;
const SPARK = 'Spark of the Fen';
const LONG = 'The small green spark of the Lantern Wardens';

async function open(page: Page, glimmers: string, scheme: 'light' | 'dark', tab: 'Magic' | 'Player') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&glimmers=${glimmers}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('button', { name: tab, exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
}

/** The light block, once it shows: on the Player tab in its own tile, beside the level (la-5, #900). */
async function lightBlock(page: Page): Promise<Locator> {
  const block = page.locator('.player-tiles__light .light-block--at-hand');
  await expect(block).toBeVisible();
  return block;
}

const boxOf = async (target: Locator) => (await target.boundingBox())!;

async function fits(page: Page, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(width);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const screenshot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });

/** The name beside the ring: a tap of 44 px at least, its text inside the block, right of the ring's column. */
async function nameBesideRing(block: Locator, ring: Locator, name: string) {
  const ringBox = await boxOf(ring);
  const nameBox = await boxOf(block.getByRole('button', { name, exact: true }));
  expect(nameBox.height).toBeGreaterThanOrEqual(43.5);
  expect(nameBox.x).toBeGreaterThanOrEqual(ringBox.x + ringBox.width);
  const blockBox = await boxOf(block);
  expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(blockBox.x + blockBox.width + 0.5);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    for (const size of SIZES) {
      test.describe(`${size.name}`, () => {
        test.use({ viewport: { width: size.width, height: size.height } });

        for (const [flag, name, frame] of [['light', SPARK, '68-F1-cast-light'], ['lightlong', LONG, '68-F3-cast-light-long']] as const) {
          test(`1, 3. after Cast: the spell's light in At hand, no Keep lit, fits (${flag}, ${size.name}, ${scheme})`, async ({ page }) => {
            await open(page, flag, scheme, 'Magic');
            await page.getByRole('button', { name: `Cast ${name}` }).click();
            await expect(page.getByText(`${name} cast`)).toBeVisible();
            await page.getByRole('button', { name: 'Player', exact: true }).click();
            const block = await lightBlock(page);
            const ring = block.getByRole('button', { name: `Put out ${name}` });
            const ringBox = await boxOf(ring);
            expect(ringBox.width).toBeGreaterThanOrEqual(71.5);
            expect(ringBox.height).toBeGreaterThanOrEqual(75.5);
            await nameBesideRing(block, ring, name);
            await expect(block.getByText('Lit, 6 turns left')).toBeVisible();
            await expect(block.getByRole('switch')).toHaveCount(0);
            await fits(page, size.width);
            await screenshot(page, `${frame}-${size.name}-${scheme}`);
          });
        }

        for (const [flag, name, frame] of [['light', SPARK, '68-F2-light-ended'], ['lightlongended', LONG, '68-F3-light-ended-long']] as const) {
          test(`2, 3. ended: "Ended" under the name, Light another, fits (${flag}, ${size.name}, ${scheme})`, async ({ page }) => {
            if (flag === 'light') {
              // 68-F2 draws the toast: the light runs out while the player watches (sitting C, M1), so cast it, then the
              // GM moves the clock past its 6 turns.
              await open(page, flag, scheme, 'Magic');
              await page.getByRole('button', { name: `Cast ${name}` }).click();
              await expect(page.getByText(`${name} cast`)).toBeVisible();
              await page.getByRole('button', { name: 'Player', exact: true }).click();
              await lightBlock(page);
              expect(await page.evaluate(() => (window as unknown as { __gmMovesTime: (turns: number) => Promise<string | null> }).__gmMovesTime(7))).toBeNull();
              const toast = page.locator('.toast').filter({ hasText: `${name} ended` });
              await expect(toast).toBeVisible();
              await expect(toast.getByRole('button', { name: 'Light another' })).toBeVisible();
              // Saved at once: the toast lasts 6 seconds, the checks below can take longer.
              await screenshot(page, `${frame}-${size.name}-${scheme}`);
            } else await open(page, flag, scheme, 'Player');
            const block = await lightBlock(page);
            const still = block.getByRole('img', { name: `${name}, ended` });
            await expect(still).toBeVisible();
            await expect(block.getByText('Ended', { exact: true })).toBeVisible();
            await expect(block.getByText(/Burnt out/)).toHaveCount(0);
            await nameBesideRing(block, still, name);
            const another = await boxOf(block.getByRole('button', { name: 'Light another' }));
            expect(Math.min(another.width, another.height)).toBeGreaterThanOrEqual(43.5);
            const blockBox = await boxOf(block);
            expect(Math.abs(another.x + another.width - (blockBox.x + blockBox.width))).toBeLessThanOrEqual(1);
            await fits(page, size.width);
            if (flag !== 'light') await screenshot(page, `${frame}-${size.name}-${scheme}`);
          });
        }
      });
    }
  });
}
