// The players' Scene in tiles (LA-T6 #902; la-7, la-13 to la-15; page 79, frames 79-12 and 79-9 A, approved
// 2026-12-09; the driver's ruling on #902's facts, 2026-12-11), in a real browser on the layout page's invented harbour.
// What it checks, in plain words:
//   * at the left the place's card across (Knowledge and Area Rules, sl-10, sl-11), then the time and the weather side
//     by side (the time across with no weather), then the player's own light across; at the right the map across, the
//     caller and Campaign Rules side by side on one line (sl-12; page 81, 81-1), then the marching order across; no
//     Marching tile, no Saved orders and no Rest there (sl-2, sl-4);
//   * while rest is due, the turn tile says "Rest due now" after the warning sign, with the Rest button (sl-2; 81-1 R);
//   * the band shows no row of facts on this page, and its heading names no place ("Dungeon, turn 1");
//   * before anything is shown, "Somewhere new" and the facts' tiles at the left, the empty map and "This place" at
//     the right, then the caller, Marching and the order;
//   * a split party, a town, and a place named at length keep the tiles;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem, at 1180
//     and 375 px, in light and dark. Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&session=running${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

const left = (page: Page) => page.locator('.players-page__column[data-column="left"]');
const right = (page: Page) => page.locator('.players-page__column[data-column="right"]');
const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/la6-${name}.png`, fullPage: true });

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Scene in tiles (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = width < 600;

      // Purpose (la-7, la-13; 79-12): the tiles stand in 79-12's order, the caller and Marching side by side, and the
      // band repeats neither the place's name nor the facts.
      test('in 79-12 order, with the place shown and a map', async ({ page }) => {
        await openScene(page, '&placePage=spots&map=shown');
        // The band: its heading names the mode and the turn, never the place; no row of facts on this page.
        await expect(page.getByRole('heading', { name: 'Dungeon, turn 1' })).toBeVisible();
        await expect(page.locator('.scene-band')).not.toContainText('The Drowned Harbour');
        await expect(page.locator('.scene-facts')).toHaveCount(0);
        // The left column: the place's card, then the time, then the light, each a tile of the grid.
        const place = await box(page, '.players-place__tile');
        const time = await box(page, '.players-facts__time');
        const light = await box(page, '.players-facts__light');
        await expect(left(page).locator('.players-facts__time')).toContainText('Turn 1');
        expect(time.y).toBeGreaterThanOrEqual(place.y + place.height);
        expect(light.y).toBeGreaterThanOrEqual(time.y + time.height);
        // With no weather to show, the time goes across, as the light does.
        expect(Math.abs(time.width - place.width)).toBeLessThanOrEqual(1);
        expect(Math.abs(light.width - place.width)).toBeLessThanOrEqual(1);
        // The right column: the map across, then the caller and Campaign Rules side by side (sl-12; 81-1), then the
        // order across; no Marching tile, no Saved orders and no Rest under the order (sl-2, sl-4).
        const map = await box(page, '.players-page__map');
        const caller = await box(page, '.players-marching__caller');
        const rules = await box(page, '.players-marching__beside');
        const order = await box(page, '.players-marching__order');
        expect(caller.y).toBeGreaterThanOrEqual(map.y + map.height);
        expect(Math.abs(caller.y - rules.y)).toBeLessThanOrEqual(1);
        expect(rules.x).toBeGreaterThan(caller.x + caller.width);
        expect(order.y).toBeGreaterThanOrEqual(caller.y + caller.height);
        expect(Math.abs(order.width - map.width)).toBeLessThanOrEqual(1);
        await expect(right(page).getByRole('button', { name: /^Caller: / })).toBeVisible();
        const campaignRules = right(page).locator('.players-marching__beside').getByRole('button', { name: 'Campaign Rules' });
        await expect(campaignRules).toBeVisible();
        expect((await campaignRules.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await expect(page.locator('.players-marching__buttons')).toHaveCount(0);
        await expect(right(page).getByRole('button', { name: 'Saved orders' })).toHaveCount(0);
        await expect(right(page).getByRole('button', { name: 'Rest', exact: true })).toHaveCount(0);
        // The place's tile: Knowledge and Area Rules (sl-10, sl-11).
        await expect(left(page).locator('.players-place__pair').getByRole('button', { name: 'Knowledge' })).toBeVisible();
        if (!phone) {
          // Two columns from 768 px, starting level.
          const [l, r] = [(await left(page).boundingBox())!, (await right(page).boundingBox())!];
          expect(Math.abs(l.y - r.y)).toBeLessThanOrEqual(1);
          expect(r.x).toBeGreaterThan(l.x + l.width);
        }
        await shot(page, `scene-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (LA6; mc-50, PL2): before anything of the place is shown, "Somewhere new" and the facts' tiles at the
      // left; the empty map and "This place" at the right, then the caller, Marching and the order.
      test('before anything is shown', async ({ page }) => {
        await openScene(page, '&placePage=spot');
        await expect(left(page).getByRole('heading', { name: 'Somewhere new' })).toBeVisible();
        await expect(left(page).locator('.players-facts__time')).toBeVisible();
        await expect(right(page).getByText('No map shared yet.')).toBeVisible();
        await expect(right(page).getByText('Nothing shared yet.')).toBeVisible();
        await expect(page.locator('.players-page')).not.toContainText(/jetty/i);
        await expect(page.locator('.scene-band')).not.toContainText(/jetty|harbour/i);
        const card = await box(page, '.players-page__column[data-column="right"] .players-page__tile:nth-child(2)');
        const caller = await box(page, '.players-marching__caller');
        expect(caller.y).toBeGreaterThanOrEqual(card.y + card.height);
        await shot(page, `before-shown-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (LA4's messy data): a place named at length wraps inside its tile; nothing is cut or scrolls sideways.
      test('a place named at length', async ({ page }) => {
        await openScene(page, '&placePage=spots&name=long');
        const name = left(page).locator('.players-place__name');
        await expect(name).toContainText('The Long Stair of the Drowned Customs House');
        const [nameBox, tile] = [(await name.boundingBox())!, await box(page, '.players-place__tile')];
        expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(tile.x + tile.width + 1);
        await expect(page.locator('.scene-band')).not.toContainText('Long Stair');
        await shot(page, `long-name-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (PL6 in tiles): split, a player's own group alone keeps its line; the caller's tile is the party's.
      test('a split party', async ({ page }) => {
        await openScene(page, '&placePage=spots&split=1');
        await expect(right(page).locator('.players-marching__order')).toContainText('elsewhere');
        await shot(page, `split-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose (sl-2; page 81, 81-1 R): while the rest is due, the turn tile reads "Rest due now" after the warning sign, with the Rest button
// (the tent beside the word, a 44 px tap) on the tile's last line, nothing past the tile's edge, at 1180 and 375 px, in
// light and dark.
for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Rest on the players' turn tile (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 900 }, colorScheme: scheme, reducedMotion: 'reduce' });
      test('while the rest is due', async ({ page }) => {
        await page.goto('/layout.html?as=player&restDue=1');
        await page.getByRole('button', { name: /The Weary Causeway/ }).click();
        await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
        const tile = page.locator('.players-facts__time');
        await expect(tile).toContainText('Rest due now');
        const rest = tile.getByRole('button', { name: 'Rest', exact: true });
        await expect(rest.locator('svg')).toBeVisible();
        const [restBox, tileBox] = [(await rest.boundingBox())!, (await tile.boundingBox())!];
        expect(restBox.height).toBeGreaterThanOrEqual(44);
        expect(restBox.x + restBox.width).toBeLessThanOrEqual(tileBox.x + tileBox.width + 0.5);
        // Rest is on the turn tile only: none under the marching order.
        await expect(right(page).getByRole('button', { name: 'Rest', exact: true })).toHaveCount(0);
        await shot(page, `rest-due-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose (LA6; K1, K2): a town keeps its built cards, "Places you know" in the place's tile and "In town" a tile of
// its own under it, at 1180 and 375 px.
for (const width of [1180, 375] as const) {
  test.describe(`the players' town in tiles (${width} px)`, () => {
    test.use({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    test('a town', async ({ page }) => {
      await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
      await page.goto('/layout.html?as=player&playersTown=12');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
      await expect(page.getByRole('group', { name: 'Places you know' })).toBeVisible();
      await expect(left(page).locator('.players-place__tile').getByRole('group', { name: 'Places you know' })).toBeVisible();
      await shot(page, `town-${width}`);
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
