// The new Player tab's page (#1833; docs/specs/player-tab.md, PLT2; page 99, 99-P1, P3, G1, U1, W1, Q2, H3, approved
// 2026-12-22), the app's own screen on the layout page (`?new=player&p1=…&away=…`, src/testing/layoutPlayerPage.ts), in
// light and dark. What it checks, in plain words:
//   1. Two columns at 1440, 1180 and 1024 px, one at 820 and 375 px, in the order of page 99's notes; the keyboard
//      goes down each column in the order it shows.
//   2. The portrait, the rings and the map tile are 84 px high and top level; four rings, then "+N", on one line on a
//      tablet; Down first. On a phone the map stands beside the portrait and the rings under both.
//   3. Long names, 0 and 999, larger text, and the GM's view keep inside the screen: no sideways scroll, targets of 44
//      px, nothing cut, axe clean. Each is saved as a picture.
//   4. The vitals, scores, saves and load (#1834): their shares of the width, one Movement, the load at the foot.
//   5. On a PC the Player tab, its header with it, is as wide as 99-W1 draws it: 1,376 px at 1440, and no wider on a
//      wider screen; the Pack tab too (100-W1). The Scene and Magic tabs keep their 1,176 px, before and after the
//      Player tab is shown. The header has that width from its first draw: its menu button stands still while the page
//      loads, on the Player tab and on the Pack tab.
//   6. The page starts 12 px under its header, as close as its own things stand to each other.
//   7. A load counted in slots (`&load=slots|bands|over`) says its level or its speed and its slots, with no bar.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, query: string, as: 'player' | 'gm' = 'player') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=${as}&new=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  if (as === 'gm') {
    await openTab(page, 'Players');
    await page.getByRole('button', { name: /^View Brannoch.*sheet$/ }).click();
  }
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
  if (query.includes('away=')) await expect(page.locator('.scene-bar__session')).toContainText('Session');
  if (as === 'player' && /away=(1|long)/.test(query)) await expect(page.locator('.player-page__map img[data-ready]')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage: true });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Each part's place on the page, by its name in the order given. */
async function tops(page: Page, parts: Record<string, string>) {
  const out: { name: string; x: number; y: number; right: number; height: number }[] = [];
  for (const [name, selector] of Object.entries(parts)) {
    const box = (await page.locator(`.player-page ${selector}`).first().boundingBox())!;
    out.push({ name, x: box.x, y: box.y, right: box.x + box.width, height: box.height });
  }
  return out;
}

const HP = { 'hit points': '.vitals__hp' };
const LEFT = { weapon: '.weapon-tile', rows: '.hand-row' };
const LIGHT = { light: '.player-tiles__light' };
const SCORES = { scores: ".page-figures[aria-label='Scores']" };
const SAVES = { saves: ".page-figures[aria-label='Saves']" };
const RIGHT = { groups: '.page-groups' };
const LEVEL = { level: '.player-page__level' };

// Purpose 5: the Player and Pack tabs' width on a PC, and the other tabs'.
for (const width of [1440, 1920]) {
  test(`the Player and Pack tabs are 1,376 px wide, the other tabs 1,176 (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await openPage(page, 'p1=spells&away=1');
    const main = async () => Math.round((await page.locator('.shell__main').boundingBox())!.width);
    for (const tab of ['Scene', 'Pack', 'Magic']) {
      await openTab(page, tab);
      await expect(page.locator('.player-page')).toBeHidden();
      expect(await main(), tab).toBe(tab === 'Pack' ? 1376 : 1176);
      await openTab(page, 'Player');
      await expect(page.locator('.player-page')).toBeVisible();
      expect(await main(), `Player after ${tab}`).toBe(1376);
    }
    const [shown, header] = [(await page.locator('.player-page').boundingBox())!, (await page.locator('.top-row').first().boundingBox())!];
    for (const box of [shown, header]) {
      expect(Math.round(box.width)).toBe(1376);
      expect(Math.round(box.x)).toBe((width - 1376) / 2);
    }
    await clean(page);
  });

  // Purpose 5: the header's menu button stands in one place from its first draw until the page is loaded, for a player
  // who opens the campaign and for a GM who opens the player's page, so a quick tap finds it. The Pack tab the same: a
  // player comes to it from the Player tab, a GM straight from the Players list.
  for (const [tab, as] of [['Player', 'player'], ['Player', 'gm'], ['Pack', 'player'], ['Pack', 'gm']] as const) {
    test(`the menu button stands still while the ${tab} tab loads (${width} px, ${as})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      // Its place after every change the app draws, not only the ones a frame paints: a load here takes few frames.
      // The GM's own bar, on the list the GM comes from, is another screen's.
      await page.addInitScript(({ place, page }) => {
        const places: string[] = [];
        Object.assign(window, { menuPlaces: places });
        new MutationObserver(() => {
          const menu = document.querySelector(place);
          if (!menu) return;
          const { x, y } = menu.getBoundingClientRect();
          const loaded = document.querySelector(page) !== null;
          places.push(`${loaded ? 'loaded' : 'loading'} ${Math.round(x)},${Math.round(y)}`);
        }).observe(document, { subtree: true, childList: true, attributes: true });
      }, { place: as === 'gm' ? '.player .top-row__menu' : '.top-row__menu', page: tab === 'Pack' ? '.player .pack-page .pack-place' : '.player .player__opened:not([hidden])' });
      if (tab === 'Pack' && as === 'gm') {
        await page.goto('/layout.html?as=gm&new=player&p1=spells&away=1');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await openTab(page, 'Players');
        await page.getByRole('button', { name: /^Open Brannoch.*pack$/ }).click();
      } else {
        await openPage(page, 'p1=spells&away=1', as);
        if (tab === 'Pack') await openTab(page, 'Pack');
      }
      if (tab === 'Pack') await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
      const places = [...new Set(await page.evaluate(() => (window as unknown as { menuPlaces: string[] }).menuPlaces))];
      expect(places.filter((p) => p.startsWith('loading')), 'seen before the page is loaded').not.toEqual([]);
      expect(new Set(places.map((p) => p.split(' ')[1])).size, places.join('; ')).toBe(1);
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const wide = size.width >= 1024;
    const phone = size.width < 600;

    test.describe(`the new Player tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2: the page as page 99 draws it, on an expedition with a map.
      test('the parts stand in page 99’s order, the first row 84 px high', async ({ page }) => {
        await openPage(page, 'p1=1&away=1');
        await save(page, `player-page-${at}`);
        const orders = wide ? [{ ...HP, ...LEFT, ...LEVEL }, { ...LIGHT, ...SCORES, ...SAVES, ...RIGHT }] : [{ ...HP, ...SAVES, ...LEFT, ...LIGHT, ...SCORES, ...RIGHT, ...LEVEL }];
        for (const order of orders) {
          const shown = await tops(page, order);
          expect([...shown].sort((a, b) => a.y - b.y).map((p) => p.name)).toEqual(Object.keys(order));
        }
        if (wide) {
          const [hp, light] = await tops(page, { ...HP, ...LIGHT });
          expect(Math.abs(hp!.y - light!.y)).toBeLessThanOrEqual(1);
          expect(light!.x).toBeGreaterThan(hp!.right);
        }
        const [portrait, map, ring] = await tops(page, { portrait: '.portrait--head', map: '.map-tile__open', ring: '.status-ring__mark' });
        for (const part of [portrait!, map!, ring!]) expect(Math.round(part.height)).toBe(84);
        expect(Math.abs(portrait!.y - map!.y)).toBeLessThanOrEqual(1);
        if (phone) expect(ring!.y).toBeGreaterThan(portrait!.y + 84);
        else expect(Math.abs(ring!.y - portrait!.y)).toBeLessThanOrEqual(1);
        // Purpose 6: the page's own gap under the header (99-P1).
        const [header, head] = [(await page.locator('.top-row--menu-bar, .top-row').first().boundingBox())!, (await page.locator('.player-page').boundingBox())!];
        expect(Math.round(head.y - header.y - header.height)).toBe(12);
        // The document's order of the taps is the shown order, column by column.
        const down = await page.locator(wide ? '.player-page__columns > .player-page__column' : '.player-page > .player-page__column').evaluateAll((columns) =>
          columns.map((column) => {
            const rows = [...column.querySelectorAll('button')].map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0);
            return rows.every((r, i) => i === 0 || r.bottom > rows[i - 1]!.top);
          }),
        );
        expect(down).toEqual(wide ? [true, true] : [true]);
        await clean(page);
      });

      // Purpose 2, 3: more statuses than four, long names, a big session number and a long map title.
      test('long names and many statuses: four rings, then "+N"', async ({ page }) => {
        await openPage(page, 'p1=messy&down=1&away=long&notices=many');
        await save(page, `player-page-messy-${at}`);
        const rings = page.locator('.player-page .status-ring-row .status-ring');
        await expect(rings).toHaveCount(4);
        await expect(rings.first()).toHaveAttribute('aria-label', /^Down/);
        const more = (await page.locator('.player-page .status-ring-more').boundingBox())!;
        const last = (await rings.last().boundingBox())!;
        // One line on a tablet and a PC; on a phone three to a line.
        const first = (await rings.first().boundingBox())!;
        if (phone) expect(last.y).toBeGreaterThan(first.y + 80);
        else expect(Math.abs(last.y - first.y)).toBeLessThanOrEqual(1);
        expect(more.y).toBeGreaterThanOrEqual(last.y - 1);
        expect(more.y + more.height).toBeLessThanOrEqual(last.y + last.height + 1);
        await clean(page);
      });

      // Purpose 3: 0 hit points and nothing at hand, then 999 of 999 and no light.
      test('0 and 999', async ({ page }) => {
        await openPage(page, 'p1=bare&away=nomap');
        await save(page, `player-page-zero-${at}`);
        await clean(page);
        await openPage(page, 'p1=packless');
        await save(page, `player-page-999-${at}`);
        await clean(page);
      });

      // Purpose 3: with no light in the pack the tile still stands (99-P3), and its tap says why nothing lights.
      test('no light in the pack: the tile stays, and says so', async ({ page }) => {
        await openPage(page, 'p1=bare&away=nomap');
        const tile = page.locator('.player-tiles__light');
        await expect(tile).toBeVisible();
        await save(page, `player-page-no-light-${at}`);
        await clean(page);
        await tile.getByRole('button', { name: 'Light' }).click();
        await expect(page.getByRole('dialog', { name: 'Nothing to light' })).toContainText('No light in your pack.');
      });

      // Purpose 4: a figure with no line under it stands level with its neighbour's (the Armour class fault).
      test('Armour class and Attack figures stand level', async ({ page }) => {
        await openPage(page, 'p1=1&away=1');
        const figures = page.locator('.player-page .vitals__tiles .stat-tile__value');
        await expect(figures).toHaveCount(2);
        const top = async () => Promise.all((await figures.all()).map(async (f) => (await f.boundingBox())!.y));
        // Taken away here, as for a character with no shield and no bonus: the line under Armour class.
        await page.locator('.player-page .vitals__tiles .stat-tile').first().locator('.stat-tile__caption, .stat-tile__at-times').evaluateAll((lines) => lines.forEach((l) => l.remove()));
        const [ac, attack] = await top();
        expect(Math.abs(ac! - attack!)).toBeLessThanOrEqual(2);
        await save(page, `player-page-ac-level-${at}`);
      });

      // Purpose 3: the app's larger text.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'p1=spells&away=1');
        await save(page, `player-page-larger-${at}`);
        // Five saves, three and two (page 99, finding 6).
        const tiles = await page.locator('.player-page .save-tiles > .stat-tile').evaluateAll((all) => all.map((t) => Math.round(t.getBoundingClientRect().y)));
        expect(tiles.map((y) => y === tiles[0])).toEqual([true, true, true, false, false]);
        await clean(page);
      });

      // Purpose 4 (#1834): the vitals as 99-P1, U1, W1 and Q2 share the width; one Movement beside the light; Load at the
      // foot by the level; the labels in small capitals; the at-times line; the book at Saves and none at Scores.
      test('the vitals, scores, saves and load stand as page 99 draws them', async ({ page }) => {
        await openPage(page, 'p1=savenotes&away=1');
        await save(page, `player-page-figures-${at}`);
        const [hp, ac, attack] = await page.locator('.player-page .vitals__tiles > .tile').evaluateAll((tiles) => tiles.map((t) => ({ y: t.getBoundingClientRect().y, width: t.getBoundingClientRect().width })));
        expect(Math.abs(ac!.y - attack!.y)).toBeLessThanOrEqual(1);
        if (phone) expect(ac!.y).toBeGreaterThan(hp!.y);
        else {
          expect(Math.abs(hp!.y - ac!.y)).toBeLessThanOrEqual(1);
          expect(hp!.width / ac!.width).toBeCloseTo(1.9, 1);
        }
        const [light, movement, level, load] = await tops(page, { ...LIGHT, movement: '.page-movement', ...LEVEL, load: '.load-tile' });
        expect(Math.abs(light!.y - movement!.y)).toBeLessThanOrEqual(1);
        expect(movement!.x).toBeGreaterThan(light!.right);
        if (phone) expect(load!.y).toBeGreaterThan(level!.y + level!.height);
        else expect(Math.abs(load!.y - level!.y)).toBeLessThanOrEqual(1);
        const rows = (selector: string) => page.locator(`.player-page ${selector} > .stat-tile`).evaluateAll((tiles) => Object.values(Object.groupBy(tiles, (t) => Math.round(t.getBoundingClientRect().y))).map((row) => row!.length));
        expect(await rows('.score-row')).toEqual(size.width === 820 ? [6] : [3, 3]);
        expect(await rows('.save-tiles')).toEqual(phone ? [3, 2] : [5]);
        for (const label of await allOf(page.locator('.player-page :is(.stat-tile__label, .page-tile__label)'), { atLeast: 16 })) await expect(label).toHaveCSS('font-family', /Alegreya Sans SC/);
        await expect(page.getByRole('button', { name: 'Saves rule' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Scores rule' })).toHaveCount(0);
        await clean(page);
        await page.getByRole('button', { name: /^Movement 120 paces/ }).click();
        await expect(page.getByRole('dialog', { name: 'Movement' })).toContainText('In a fight: 40 paces.');
        await page.screenshot({ path: `test-results/layout-screens/player-page-movement-${at}.png` });
        await clean(page);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Saves rule' }).click();
        await expect(page.getByRole('dialog', { name: 'Saves' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/player-page-saves-rule-${at}.png` });
        await clean(page);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Put out Storm lantern' }).click();
        await expect(page.getByRole('button', { name: 'Light Storm lantern' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/player-page-put-out-${at}.png` });
        await clean(page);
      });

      // Purpose 4 (#1834): a figure that holds only at times grows the Armour class tile; over the most, the words stand for the speed.
      test('at-times lines, and a load over the most', async ({ page }) => {
        await openPage(page, 'p1=saves&away=1');
        // The Armour class tile's alone; a Save tile has none (#2568).
        await expect(page.locator('.player-page .vitals__tiles .stat-tile__at-times')).toBeVisible();
        await expect(page.locator('.player-page .stat-tile__at-times')).toHaveCount(1);
        await save(page, `player-page-at-times-${at}`);
        await clean(page);
        await openPage(page, 'p1=heavy');
        await expect(page.locator('.load-tile__level--over')).toBeVisible();
        await save(page, `player-page-over-${at}`);
        await clean(page);
      });

      // Purpose 7: slots with levels, slots in two bands, and more slots than fit; each its own test, as the device keeps
      // the rules it read.
      for (const [load, words] of [['slots', /Nimble.*6 of 16 slots/], ['bands', /Speed 120.*Equipped 3 of 9, Stowed 3 of 16/], ['over', /Rooted to the spot.*6 of 2 slots/]] as const) {
        test(`a load counted in slots (${load})`, async ({ page }) => {
          await openPage(page, `p1=1&load=${load}`);
          const tile = page.locator('.player-page .load-tile');
          await expect(tile).toHaveText(words);
          await expect(tile.locator('.load-bar')).toHaveCount(0);
          await expect(page.locator('.load-tile__level--over')).toHaveCount(load === 'over' ? 1 : 0);
          await save(page, `player-page-load-${load}-${at}`);
          await clean(page);
        });
      }

      // Purpose 3: the GM's view: the band, the way back, the + at the rings' end.
      test('the GM’s view', async ({ page }) => {
        await openPage(page, 'p1=1&away=1', 'gm');
        await save(page, `player-page-gm-${at}`);
        await expect(page.getByRole('note')).toContainText('What you do here is logged as yours.');
        await expect(page.getByRole('button', { name: '‹ Players' })).toBeVisible();
        await clean(page);
      });

      // Purpose 2, 3: on a dungeon level the map tile is the players' copy of it, in the same place and height.
      test('the map tile on a dungeon level', async ({ page }) => {
        await openPage(page, 'p1=1&away=level');
        const tile = page.locator('.player-page__map');
        await expect(tile.getByRole('button', { name: /the map: open the Scene$/ })).toBeVisible();
        await expect(tile.locator('img')).toBeVisible();
        await save(page, `player-page-level-${at}`);
        const [portrait, map] = await tops(page, { portrait: '.portrait--head', map: '.map-tile__open' });
        expect(Math.round(map!.height)).toBe(84);
        expect(Math.abs(portrait!.y - map!.y)).toBeLessThanOrEqual(1);
        await clean(page);
      });

      // Purpose 3: the banner’s list, open (⋯ is playerEdit.spec.ts's).
      test('the banner’s list', async ({ page }) => {
        await openPage(page, 'p1=1&notices=many');
        await page.getByRole('button', { name: /^Notices, \d+ new$/ }).click();
        await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/player-page-banner-${at}.png` });
        await clean(page);
      });

      // Purpose 3: the tab's own notices, which end with their matter, stand in the same list as one row, "More notices".
      test('the banner’s list with "More notices"', async ({ page }) => {
        await openPage(page, 'p1=finish&notices=many');
        await page.getByRole('button', { name: /^Notices, \d+ new$/ }).click();
        const list = page.getByRole('dialog', { name: 'Notifications' });
        await expect(list.getByText('More notices')).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/player-page-banner-more-${at}.png` });
        await clean(page);
      });
    });
  }
}
