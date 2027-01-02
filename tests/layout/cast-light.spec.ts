// A cast that starts a light (the magic loop, MG6 #668; page 68, frames 68-F1 to 68-F3, approved 2026-12-06), at
// 1180 × 820, 1440 × 900 and 375 × 812, light and dark. The world is layout.html's ?magic=1&glimmers=light…: Wren's
// glimmer names the light type "fen-glow" (6 turns), always ready, a rushlight lit. Purposes, each a plain sentence:
//   1. After Cast on the glimmer (68-F1, 68-F3 left), with no "<spell> cast" toast (page 92 part 2, 92-7), the new Player
//      tab's light tile (page 99; `?new=player`) shows the spell's light: the 76 px ring "Put out
//      <spell>" (lsc-1, page 91; its size, page 99) with its 6 turns inside it, the spell's name a tap of 44 px or more, no Keep lit row;
//      the page fits (no sideways scroll, every target 44 px, nothing cut, accessible).
//   2. The light ended (68-F2, 68-F3 right): "Ended" under the name, the ring "Light <spell>" the tile's one control and
//      no Light another on the tile (lsc-4, page 91); the page fits. In 68-F2 it runs out while the player watches: no
//      toast now (sitting C of notices-for-the-gm, 19 Dec: 92-T over the frame's toast); the "!" is on, and its Urgent
//      pop-up holds "Your <spell> ended" with Light another.
//   3. The 44-letter glimmer wraps beside the ring, inside the block.
//   4. The spell symbol stands before the name, lit and ended, on the name's first line however long it is (#2371).
//   5. A cast that is refused from the ring's "Light which?" is said at its row, with the pop-up still open and no toast (#1398).
// Each frame is saved to layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;
const SPARK = 'Spark of the Fen';
const LONG = 'The small green spark of the Lantern Wardens';

async function open(page: Page, glimmers: string, scheme: 'light' | 'dark', tab: 'Magic' | 'Player') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&new=player&magic=1&glimmers=${glimmers}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, tab);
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

/** The spell symbol, 20 px, stands before the name, its middle on the name's first line of words. */
async function symbolBeforeName(block: Locator, name: string) {
  const symbol = await boxOf(block.locator('.spark svg'));
  const line = await block.getByRole('button', { name, exact: true }).evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents([...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!);
    const { left, top, bottom } = range.getClientRects()[0]!;
    return { left, top, bottom };
  });
  expect(symbol.width).toBe(20);
  expect(symbol.x + symbol.width, 'the symbol is before the name').toBeLessThanOrEqual(line.left);
  expect(Math.abs(symbol.y + symbol.height / 2 - (line.top + line.bottom) / 2), 'in the middle of its first line').toBeLessThanOrEqual(2);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    for (const size of SIZES) {
      test.describe(`${size.name}`, () => {
        test.use({ viewport: { width: size.width, height: size.height } });

        for (const [flag, name, frame] of [['light', SPARK, '68-F1-cast-light'], ['lightlong', LONG, '68-F3-cast-light-long']] as const) {
          test(`1, 3. after Cast: the spell's light in the light tile, no Keep lit, fits (${flag}, ${size.name}, ${scheme})`, async ({ page }) => {
            await open(page, flag, scheme, 'Magic');
            await page.getByRole('button', { name: `Cast ${name}` }).click();
            // No "<spell> cast" toast since page 92 part 2 (#1337: the light shows it): the light itself is waited for.
            await openTab(page, 'Player');
            await expect(page.getByRole('button', { name: `Put out ${name}` })).toBeVisible();
            await expect(page.getByText(`${name} cast`)).toHaveCount(0);
            const block = await lightBlock(page);
            const ring = block.getByRole('button', { name: `Put out ${name}` });
            const ringBox = await boxOf(ring);
            // The light tile's 76 px ring (page 99), its 6 turns inside it.
            expect(Math.round(ringBox.width)).toBe(76);
            expect(Math.round(ringBox.height)).toBe(76);
            await nameBesideRing(block, ring, name);
            await symbolBeforeName(block, name);
            await expect(block.locator('.light-ring__figure')).toHaveText('6');
            await expect(block.getByRole('switch')).toHaveCount(0);
            await fits(page, size.width);
            await screenshot(page, `${frame}-${size.name}-${scheme}`);
          });
        }

        // Purpose 5: the refusal beside the row, the pop-up still open behind it, on the screen whole.
        // From the light tile, and from the "!"'s Light another, which opens the pop-up in its other form (page 91).
        for (const from of ['tile', 'urgent'] as const) test(`5. a refused cast from "Light which?" is said at its row (${from}, ${size.name}, ${scheme})`, async ({ page }) => {
          await open(page, 'lightlongended&refusable=1', scheme, 'Player');
          if (from === 'tile') await (await lightBlock(page)).getByRole('button', { name: `Light ${LONG}` }).click();
          else {
            await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).first().click();
            await page.getByRole('dialog', { name: 'Urgent', exact: true }).getByRole('button', { name: 'Light another' }).click();
          }
          const which = page.getByRole('dialog', { name: 'Light which?' });
          const row = which.getByRole('button', { name: new RegExp(`^Cast ${LONG}`) });
          await expect(row).toBeVisible();
          await page.evaluate(() => (window.__refused = ['cast_spell']));
          await row.click();
          const tip = page.locator('.button-tip');
          await expect(tip).toBeInViewport({ ratio: 1 });
          await expect(page.locator('.toast')).toHaveCount(0);
          await expect(which).toBeVisible();
          const [said, tapped] = [await boxOf(tip), await boxOf(row)];
          expect(said.y + said.height <= tapped.y || said.y >= tapped.y + tapped.height, 'beside the row, not over it').toBe(true);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/1398-refused-cast-${from === 'tile' ? '' : 'urgent-'}${size.name}-${scheme}.png` });
          // A tap outside closes the words, then the pop-up, as everywhere.
          await page.mouse.click(4, 4);
          await expect(tip).toHaveCount(0);
          await expect(which).toBeVisible();
          await page.mouse.click(4, 4);
          await expect(which).toHaveCount(0);
        });

        for (const [flag, name, frame] of [['light', SPARK, '68-F2-light-ended'], ['lightlongended', LONG, '68-F3-light-ended-long']] as const) {
          test(`2, 3. ended: "Ended" under the name, the ring the tap and no Light another on the tile, fits (${flag}, ${size.name}, ${scheme})`, async ({ page }) => {
            if (flag === 'light') {
              // 68-F2: the light runs out while the player watches (sitting C, M1), so cast it, then the GM moves the
              // clock past its 6 turns. The frame's toast is gone (92-T, 19 Dec): the "!" holds it.
              await open(page, flag, scheme, 'Magic');
              await page.getByRole('button', { name: `Cast ${name}` }).click();
              // No "<spell> cast" toast since page 92 part 2 (#1337): the light itself is waited for.
              await openTab(page, 'Player');
              await expect(page.getByRole('button', { name: `Put out ${name}` })).toBeVisible();
              await lightBlock(page);
              expect(await page.evaluate(() => (window as unknown as { __gmMovesTime: (turns: number) => Promise<string | null> }).__gmMovesTime(7))).toBeNull();
              await expect(page.getByText('Ended', { exact: true }).first()).toBeVisible();
              await expect(page.locator('.toast').filter({ hasText: `${name} ended` })).toHaveCount(0);
              await screenshot(page, `${frame}-${size.name}-${scheme}`);
              const door = page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).first();
              await door.click();
              const urgent = page.getByRole('dialog', { name: 'Urgent', exact: true });
              const item = urgent.locator('.player-urgent__item').filter({ hasText: `Your ${name} ended` });
              await expect(item.getByRole('button', { name: 'Light another' })).toBeVisible();
              await urgent.getByRole('button', { name: 'Close' }).click();
              await expect(urgent).toBeHidden();
            } else await open(page, flag, scheme, 'Player');
            const block = await lightBlock(page);
            // The ring is the tile's one control (lsc-3, lsc-4): no Light another on the tile; the ring's pop-up lights.
            const ring = block.getByRole('button', { name: `Light ${name}` });
            await expect(ring).toBeVisible();
            await expect(block.getByText('Ended', { exact: true })).toBeVisible();
            await expect(block.getByText(/Burnt out/)).toHaveCount(0);
            await nameBesideRing(block, ring, name);
            await symbolBeforeName(block, name);
            await expect(block.getByRole('button', { name: 'Light another' })).toHaveCount(0);
            await fits(page, size.width);
            if (flag !== 'light') await screenshot(page, `${frame}-${size.name}-${scheme}`);
          });
        }
      });
    }
  });
}
