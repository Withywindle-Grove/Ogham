// The GM's Scene page (scene-build SB2, "Layouts"; #1669; page 97: 97-G1, 97-U1, 97-G2, 97-G22, 97-G25, approved
// 2026-12-21; the phone's 97-H1, 97-H2, 97-H10 by Claude), in a real browser on the layout page's invented harbour, at
// 1180, 1024, 820, 1440 and 375 px, light and dark, with the spec's messy data (`&scene=messy`: the caller Bartholomew
// Underhill, Freezing fog, session 12, turn 148, day 999). What it checks, in plain words:
//   * wide, the card at the left and at the right, one under another, the top row, the map, the marching order and the
//     bottom row; upright, the map the top row's fourth tile, then the card, the marching order, the bottom row; on a
//     phone the two rows of tiles, the marching order, the card, the map;
//   * the tiles' words are whole, never cut; in a dungeon Caller and Encounter alone fill the row (#2357);
//   * one tile glows at a time: Encounter when a check is due, none while the encounter's own card stands;
//   * Rules, the step and Move on are one row of one size (#2357): Rules opens its small tiles (97-G67, #1742), Move on
//     the ways on at once;
//   * a split party shows one group; a settlement and downtime keep their parts and their time under the card;
//   * outside a dungeon, "Hidden here" stands on the card where the pack hides a way, and nowhere else;
//   * a day's travel keeps the header's day on one line, however long the place's name (#1063, #1670);
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { stepTile } from './gmTiles.ts';

const DAY = '&placePage=spot&map=added&party=six&caller=1&outdoors=1&daylight=1&scene=messy';
const DUNGEON = '&placePage=spot&map=added&party=six&caller=1&check=none&dungeon=1&scene=messy';

async function openScene(page: Page, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.scene-page')).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

type Area = 'top' | 'bottom' | 'marching' | 'card' | 'map';
const area = (page: Page, name: Area) => page.locator(`.scene-page__area[data-area="${name}"]`);
const words = (page: Page, name: Area) => area(page, name).locator('.raised-tile__word');
const tile = (page: Page, name: string | RegExp) => page.locator('.scene-page__tiles').getByRole('button', { name });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-scene-${name}.png`, fullPage: true });

/** The areas' boxes, read in one go, so a page that still settles cannot move between two reads. */
const areas = (page: Page) =>
  page.evaluate(
    () =>
      Object.fromEntries(
        [...document.querySelectorAll<HTMLElement>('.scene-page__area')].map((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [el.dataset.area, { x, y, width, height }];
        }),
      ) as Record<Area, { x: number; y: number; width: number; height: number }>,
  );

/** The named areas stand one under another, in this order. */
async function oneUnderAnother(page: Page, names: Area[]) {
  const boxes = await areas(page);
  for (const [i, name] of names.entries()) if (i > 0) expect(boxes[name].y, name).toBeGreaterThanOrEqual(boxes[names[i - 1]!].y + boxes[names[i - 1]!].height - 0.5);
  return boxes;
}

/** No tile's word runs past its tile, and no line of it breaks inside a word that would fit a line. */
const wordsCut = (page: Page) =>
  page.locator('.raised-tile__word').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent));

async function clean(page: Page) {
  expect(await wordsCut(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's Scene (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const wide = width >= 1024;
      const phone = width < 600;

      // Purpose (SB2; 97-G1, 97-U1, 97-H2): each area stands as its frame draws it, the tiles hold their words whole, and
      // Move on is the page's one accent.
      test('a day in the fog', async ({ page }) => {
        await openScene(page, DAY);
        await expect(area(page, 'map').locator('.map-tile img')).toBeVisible();
        await expect(words(page, 'top')).toHaveText(['Bartholomew Underhill', 'Freezing fog', 'Encounter']);
        await expect(words(page, 'bottom')).toHaveText(['Rules', 'Next day', 'Move on']);
        await expect(page.locator('.scene-bar__date')).toContainText('Day 999');
        if (wide) {
          const boxes = await oneUnderAnother(page, ['top', 'map', 'marching', 'bottom']);
          expect(Math.abs(boxes.card.y - boxes.top.y)).toBeLessThanOrEqual(1);
          for (const name of ['top', 'map', 'marching', 'bottom'] as const) expect(boxes[name].x).toBeGreaterThan(boxes.card.x + boxes.card.width);
          // 7 to 5.
          expect(boxes.card.width / boxes.top.width).toBeCloseTo(7 / 5, 1);
        } else if (phone) await oneUnderAnother(page, ['top', 'bottom', 'marching', 'card', 'map']);
        else {
          const boxes = await oneUnderAnother(page, ['top', 'card', 'marching', 'bottom']);
          // The map is the top row's fourth tile, of the others' size.
          expect(boxes.map.x).toBeGreaterThan(boxes.top.x + boxes.top.width);
          expect(Math.abs(boxes.map.y - boxes.top.y)).toBeLessThanOrEqual(1);
          const [map, encounter] = [(await area(page, 'map').locator('.map-tile').boundingBox())!, (await tile(page, /^Encounter/).boundingBox())!];
          expect(Math.abs(map.width - encounter.width)).toBeLessThanOrEqual(1);
          expect(Math.abs(map.height - encounter.height)).toBeLessThanOrEqual(1);
        }
        // The map tile: no words and no zoom (SB5).
        await expect(area(page, 'map').getByRole('button')).toHaveCount(1);
        await expect(area(page, 'map')).toHaveText('');
        await expect(page.locator('.scene-page .button-primary, .scene-page .raised-tile--accent')).toHaveText(['Move on']);
        await expect(page.locator('.raised-tile--glowing')).toHaveCount(0);
        await shot(page, `day-${width}-${scheme}`);
        await clean(page);
      });

      // Purpose (SB6; 97-G2; #2357): in a dungeon the top row is Caller and Encounter, and the turn's own parts stand under
      // the card.
      test('a dungeon at turn 148', async ({ page }) => {
        await openScene(page, DUNGEON);
        await expect(words(page, 'top')).toHaveText(['Bartholomew Underhill', 'Encounter']);
        await expect(page.locator('.scene-bar__session')).toHaveText('Session 12, turn 148');
        const card = (await page.locator('.place-page__card').boundingBox())!;
        const turn = (await page.getByRole('group', { name: 'The turn' }).boundingBox())!;
        expect(turn.y).toBeGreaterThanOrEqual(card.y + card.height);
        await shot(page, `dungeon-${width}-${scheme}`);
        await clean(page);
      });

      // Purpose (97-G67, #2357): Rules opens its small tiles under the row, and a second tap hides them; Move on opens the
      // ways on at once, with no small tile, and puts Rules' away. (Their sheets and pictures: gmRulesTiles.spec.ts.)
      test('Rules opens its small tiles, Move on the ways on', async ({ page }) => {
        await openScene(page, DAY);
        const small = area(page, 'bottom').locator('.raised-tiles').nth(1).locator('.raised-tile__word');
        await tile(page, 'Rules').click();
        await expect(small).toHaveText(['Region', 'Adventure']);
        await shot(page, `rules-open-${width}-${scheme}`);
        await clean(page);
        await tile(page, 'Rules').click();
        await expect(small).toHaveCount(0);
        await tile(page, 'Rules').click();
        await tile(page, 'Move on').click();
        await expect(page.getByRole('dialog', { name: 'Move on', exact: true })).toBeVisible();
        await expect(small).toHaveCount(0);
      });

      // Purpose (#2357, F5): the bottom row's three tiles are of one size on one line, and the longest step word stands
      // whole on one line, smaller rather than broken.
      test('the bottom row: three of one size, the step word on one line', async ({ page }) => {
        await openScene(page, `${DAY}&hour=16&hours=4`);
        await expect(words(page, 'bottom')).toHaveText(['Rules', 'Next 4 hours', 'Move on']);
        await shot(page, `long-step-${width}-${scheme}`);
        const row = await area(page, 'bottom').locator('.raised-tile').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as { y: number; width: number }));
        expect(row).toHaveLength(3);
        for (const b of row) {
          expect(Math.abs(b.y - row[0]!.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(b.width - row[0]!.width)).toBeLessThanOrEqual(1);
        }
        const lines = await words(page, 'bottom').evaluateAll((els) =>
          els.map((el) => {
            const range = document.createRange();
            range.selectNodeContents(el.firstChild!);
            return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
          }),
        );
        expect(lines).toEqual([1, 1, 1]);
      });

      // Purpose (SB2, "Only one tile glows at a time"; SB7): with a check due the Encounter tile glows, and it alone; the
      // tile's own name says why.
      test('a check due: the Encounter tile glows alone', async ({ page }) => {
        await openScene(page, DUNGEON);
        const encounter = tile(page, /^Encounter/);
        // A turn on from 148, the setting's wandering check comes due.
        // Scrolled down (an upright tablet) the header is folded to its strip, which has a Next turn too: the tile's is last.
        // Folded, the strip says the turn; whole, the header's words do.
        await (await stepTile(page)).last().click();
        await expect(page.locator('.scene-bar__session, .top-row__fold-turn').first()).toContainText('turn 149', { ignoreCase: true });
        await expect(page.locator('.raised-tile--glowing')).toHaveCount(1);
        await expect(encounter).toHaveClass(/raised-tile--glowing/);
        await expect(encounter).toHaveAccessibleName('Encounter: a check is due');
        await expect(page.locator('.toast-host').getByRole('button', { name: 'Undo' })).toHaveCount(0, { timeout: 12_000 });
        await shot(page, `check-due-${width}-${scheme}`);
        await clean(page);
        // A tap opens the check's own table (SB7; 97-G11), so the glow leads somewhere.
        await encounter.click();
        await expect(page.getByRole('dialog', { name: 'Encounter' }).getByRole('radio', { name: /Bog lurkers/ })).toBeVisible();
      });
    });
  }
}

test.describe("the GM's Scene, its other states (1180 px)", () => {
  test.use({ viewport: { width: 1180, height: 820 }, reducedMotion: 'reduce' });

  // Purpose (SB7; SB2's one glow): while the encounter's panel is over the place's card, the Encounter tile does not glow
  // too.
  test('an encounter waiting: its panel over the place’s card, no glow on the tile', async ({ page }) => {
    await openScene(page, '&placePage=spot&map=added&party=six&caller=1&encounter=before');
    const waiting = page.locator('.encounter-stage__panel');
    await expect(waiting).toBeVisible();
    expect((await waiting.boundingBox())!.y).toBeLessThan((await page.locator('.place-page__card').boundingBox())!.y);
    await expect(page.locator('.raised-tile--glowing')).toHaveCount(0);
    await shot(page, 'encounter-waiting-1180');
    await clean(page);
  });

  // Purpose (SB2, "A split party shows one group, chosen as built"): one page, the shown group's, whichever is chosen.
  test('a split party: one group’s page', async ({ page }) => {
    await openScene(page, '&placePage=spot&map=added&party=six&caller=1&split=1');
    await expect(page.locator('.scene-page')).toHaveCount(1);
    await expect(page.locator('.place-page__card')).toHaveCount(1);
    await shot(page, 'split-1180');
    await clean(page);
  });

  // Purpose (#2246): in a settlement, during an expedition and between them, the town's own page stands in place of the
  // Scene's, its tiles to the right of the card (its own checks: townPageGm.spec.ts).
  for (const when of ['under', 'between'] as const)
    test(`a settlement, ${when === 'under' ? 'during an expedition' : 'in downtime'}`, async ({ page }) => {
      await page.goto(`/layout.html?as=gm&session=running&gmTown=${when}`);
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.locator('.town-page')).toBeVisible();
      await expect(page.locator('.scene-page')).toHaveCount(0);
      const [card, shops] = [(await page.locator('.place-page__card').boundingBox())!, (await page.getByRole('button', { name: 'Shops' }).boundingBox())!];
      expect(shops.x).toBeGreaterThanOrEqual(card.x + card.width);
      await shot(page, `town-${when}-1180`);
      await clean(page);
    });

  // Purpose (#1669, added 22 Dec; 82-3): outside a dungeon the card offers "Hidden here" where the pack hides a way, its
  // pop-up lists the way, and the eye shows it; at a place that hides nothing there is no button and no gap.
  test('Hidden here outside a dungeon, only where the pack hides something', async ({ page }) => {
    await openScene(page, '&placePage=spot&map=added&party=six&caller=1&outdoors=1&daylight=1&ways=1');
    const hidden = page.locator('.place-page__card').getByRole('button', { name: 'Hidden here' });
    await expect(hidden).toBeVisible();
    await shot(page, 'hidden-way-1180');
    await clean(page);
    await hidden.click();
    const popUp = page.getByRole('dialog', { name: 'Hidden here' });
    await expect(popUp).toContainText('A hidden way, to 5. The sea cave');
    await page.screenshot({ path: 'test-results/layout-screens/gm-scene-hidden-way-open-1180.png' });
    await openScene(page, DAY);
    await expect(page.locator('.place-page__card .book-rows')).toBeVisible();
    await expect(hidden).toHaveCount(0);
  });

  // Purpose (SB5): a map the pack names and the campaign has not added is asked for in the map's place.
  test('a map to add', async ({ page }) => {
    await openScene(page, '&placePage=spots&map=wanted&party=six&caller=1');
    await expect(area(page, 'map').getByRole('button', { name: '+ Map' })).toBeVisible();
    await shot(page, 'map-wanted-1180');
    await clean(page);
  });

  // Purpose (#1063, one word a line in the old band's heading; #1670): on a day of travel, at a place named at length, the
  // header does not name the place, and its day stays on one line.
  test('a day’s travel at a place named at length: the header’s day on one line', async ({ page }) => {
    await openScene(page, '&placePage=spots&name=long&party=six&caller=1&outdoors=1&daylight=1&travel=1');
    await expect(page.getByRole('region', { name: "The party's travel" })).toBeVisible();
    await expect(page.locator('.top-row').first().getByText('Drowned Customs House')).toHaveCount(0);
    // The text nodes' rects, not the day's: a range over it also returns its spans' boxes.
    const lines = await page.locator('.scene-bar__date').evaluate((el) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const bottoms = new Set<number>();
      while (walk.nextNode()) {
        range.selectNodeContents(walk.currentNode);
        for (const r of range.getClientRects()) if (r.width > 1) bottoms.add(Math.round(r.bottom));
      }
      return bottoms.size;
    });
    await shot(page, 'travel-long-name-1180');
    expect(lines).toBe(1);
    await clean(page);
  });
});
