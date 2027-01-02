// Areas, Locations, reading ahead, Relocate party and the map pop-up (scene-build SB5, #1676; page 97, frames 97-G35 to
// 97-G38 and the phone's 97-H8, approved 2026-12-21; no line over a sheet's title and no title over the map, #1745), at
// the jetty of the layout page's invented harbour (`&kinds=p2p&areas=1`: the island a Region with five lettered Areas,
// the harbour's Locations numbered to 999, one with no number, one named at length). In a real browser on a tablet both
// ways up, a PC and a phone, light and dark. Test pictures under test-results/layout-screens/97-*.png, to be set beside
// the frames. Purposes, in plain words, stand over each test; in each, nothing scrolls sideways, no tap target is under
// 44 px, and axe finds no serious problem (it measures "Party here" against its row, both modes).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tab', width: 1180, height: 820 },
  { name: 'upright', width: 820, height: 1180 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'ph', width: 375, height: 812 },
] as const;

const NARROW = 599;

async function openScene(page: Page, more = '') {
  // The stand-in's file link is no picture: the gallery's invented harbour stands in for it.
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p&areas=1&map=added&party=six&caller=1&check=none&bookRows=1' + more);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('heading', { name: '1. The jetty' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const trail = (page: Page) => page.getByRole('navigation', { name: 'Where it sits' });

async function clean(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`finding a place (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.width <= NARROW;
      const shot = (frame: string) => `test-results/layout-screens/${frame}-${size.name}-${size.width}-${scheme}.png`;

      // Purpose: 97-G35. The Region's link, 44 px high, opens its Areas in the letters' order, with the title and no line
      // over it; the party's Area says "Party here"; an Area opens its Locations under it, set in, in the same sheet,
      // whose width does not change.
      test('the Region opens its Areas, and an Area its Locations in the sheet', async ({ page }) => {
        await openScene(page);
        for (const link of await allOf(trail(page).getByRole('button'), { atLeast: 2 })) expect(Math.round((await link.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
        await trail(page).getByRole('button', { name: 'Saltwick Island' }).click();
        const sheet = page.getByRole('dialog', { name: 'Saltwick Island: Areas' });
        await expect(sheet.getByRole('heading', { name: 'Areas' })).toBeVisible();
        await expect(sheet.getByText('Saltwick Island')).toHaveCount(0);
        expect(await sheet.locator('.place-row__name').allTextContents()).toEqual(['The Drowned Harbour', 'Gull Cliffs', 'Smugglers’ Caves', 'The Old Lighthouse', 'Saltmarsh']);
        await expect(sheet.getByRole('button', { name: 'A The Drowned Harbour Party here' })).toBeVisible();
        const width = (await sheet.boundingBox())!.width;
        await clean(page);
        await page.screenshot({ path: shot('97-G35-areas') });

        const cliffs = sheet.getByRole('button', { name: 'B Gull Cliffs' });
        await cliffs.click();
        await expect(cliffs).toHaveAttribute('aria-expanded', 'true');
        const foot = sheet.getByRole('button', { name: '1 The cliff foot' });
        const [holder, inside] = await Promise.all([cliffs.boundingBox(), foot.boundingBox()]);
        expect(inside!.x).toBeGreaterThan(holder!.x);
        expect(inside!.y).toBeGreaterThanOrEqual(holder!.y + holder!.height - 1);
        expect(Math.abs((await sheet.boundingBox())!.width - width)).toBeLessThan(1);
        await clean(page);
        await page.screenshot({ path: shot('97-G35-areas-open') });
      });

      // Purpose: 97-G36, with messy data. The Area's link opens its Locations by number, 10 after 9 and 999 last, then the
      // one with no number; a long name wraps, no name is cut, and "999" stays whole in its disc.
      test('the Area opens its Locations by number, long names whole', async ({ page }) => {
        await openScene(page);
        await trail(page).getByRole('button', { name: 'The Drowned Harbour' }).click();
        const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' });
        await expect(sheet.getByRole('heading', { name: 'Locations' })).toBeVisible();
        expect(await sheet.locator('.place-row__number').allTextContents()).toEqual(['1', '2', '3', '4', '5', '9', '10', '999', '']);
        for (const cut of await sheet.locator('.place-row__name, .place-row__number').evaluateAll((els) => els.map((el) => el.scrollWidth - el.clientWidth))) expect(cut).toBeLessThanOrEqual(1);
        // The names stand in one line, the one with no number too.
        const lefts = await sheet.locator('.place-row__name').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
        expect(lefts.at(-1)).toBe(lefts[0]);
        await clean(page);
        await page.screenshot({ path: shot('97-G36-locations') });
      });

      // Purpose (#2387; mbm-2, mbm-3; drawings R1 and R2, approved 2026-12-28; before them 97-G37). A Location read ahead has
      // the two buttons over its trail, side by side and of one size, Relocate party the page's one red one. It opens "Turns
      // of travel" on the way's own turn, − and + in the middle over a button as wide as the pop-up, a sheet from the foot
      // on a phone. One turn moves the party with the time: the toast says so.
      test('a Location read ahead; Relocate party asks the turns and moves the party', async ({ page }) => {
        await openScene(page, '&ways=1');
        await trail(page).getByRole('button', { name: 'The Drowned Harbour' }).click();
        await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name: '3 The breakwater' }).click();
        await expect(page.getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
        const back = page.getByRole('button', { name: 'Back to the Scene' });
        const relocate = page.getByRole('button', { name: 'Relocate party' });
        const [b, r, t] = await Promise.all([back.boundingBox(), relocate.boundingBox(), trail(page).boundingBox()]);
        if (!b || !r || !t) throw new Error('not drawn');
        expect(Math.abs(b.width - r.width)).toBeLessThan(1);
        expect(Math.abs(b.height - r.height)).toBeLessThan(1);
        expect(Math.round(b.height)).toBeGreaterThanOrEqual(phone ? 48 : 56);
        if (!phone) expect(Math.abs(b.y - r.y)).toBeLessThan(1);
        expect(t.y).toBeGreaterThanOrEqual(r.y + r.height - 1);
        // One red button: Move on is quiet while the place is read ahead.
        await expect(page.locator('.scene-page').locator('.button-primary, .raised-tile--accent')).toHaveText(['Relocate party']);
        await clean(page);
        await page.screenshot({ path: shot('R1-read-ahead') });

        await relocate.click();
        const sheet = page.getByRole('dialog', { name: 'Turns of travel' });
        const turns = sheet.getByRole('group', { name: 'turns of travel' });
        await expect(turns.locator('output')).toHaveText('1');
        const go = sheet.getByRole('button', { name: 'Relocate party' });
        const [card, n, g] = await Promise.all([sheet.boundingBox(), turns.boundingBox(), go.boundingBox()]);
        if (!card || !n || !g) throw new Error('not drawn');
        expect(Math.abs(n.x + n.width / 2 - (card.x + card.width / 2))).toBeLessThan(1);
        expect(g.y).toBeGreaterThan(n.y + n.height);
        expect(Math.round(g.height)).toBeGreaterThanOrEqual(56);
        expect(Math.abs(g.x - card.x - (card.x + card.width - g.x - g.width))).toBeLessThan(1);
        expect(g.width).toBeGreaterThan(card.width * 0.8);
        if (phone) expect(Math.round(card.y + card.height)).toBe(size.height);
        await clean(page);
        await page.screenshot({ path: shot('R2-turns-of-travel') });

        await go.click();
        await expect(page.getByRole('region', { name: 'Where the party is' }).getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
        await expect(relocate).toHaveCount(0);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.locator('.toast').getByText('Moved to 3. The breakwater')).toBeVisible();
      });

      // Purpose (#2387; mbm-3): − at 0 says why from its button; 0 turns put the party there at once, the clock's words as
      // they were and no toast.
      test('Relocate party with 0 turns: at once, no time', async ({ page }) => {
        await openScene(page);
        await trail(page).getByRole('button', { name: 'The Drowned Harbour' }).click();
        await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name: '3 The breakwater' }).click();
        const relocate = page.getByRole('button', { name: 'Relocate party' });
        await relocate.click();
        const sheet = page.getByRole('dialog', { name: 'Turns of travel' });
        await expect(sheet.locator('output')).toHaveText('0');
        await sheet.getByRole('button', { name: 'Less turns of travel' }).click();
        const why = page.getByText('With 0 turns the party is there at once and no time passes.');
        await expect(why).toBeVisible();
        await clean(page);
        await page.screenshot({ path: shot('2387-no-less-than-0') });
        await page.keyboard.press('Escape');
        await expect(why).toHaveCount(0);
        const clock = await page.locator('.scene-page').getByText(/turn \d+/i).allTextContents();
        await sheet.getByRole('button', { name: 'Relocate party' }).click();
        await expect(page.getByRole('region', { name: 'Where the party is' }).getByRole('heading', { name: '3. The breakwater' })).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.locator('.toast')).toHaveCount(0);
        expect(await page.locator('.scene-page').getByText(/turn \d+/i).allTextContents()).toEqual(clock);
      });

      // Purpose (#2387): ways that can't be read are said in a toast, over the pop-up that opens on 0.
      test('Relocate party when the ways can’t be read says so', async ({ page }) => {
        await openScene(page, '&ways=1&waysRead=failed');
        await trail(page).getByRole('button', { name: 'The Drowned Harbour' }).click();
        await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name: '3 The breakwater' }).click();
        await page.getByRole('button', { name: 'Relocate party' }).click();
        await expect(page.getByRole('dialog', { name: 'Turns of travel' }).locator('output')).toHaveText('0');
        await expect(page.getByText("Couldn't read the ways on from here.", { exact: false })).toBeVisible();
        await clean(page);
        await page.screenshot({ path: shot('2387-ways-unread') });
      });

      // Purpose: 97-G38, 97-H8. The map tile opens the map with no title; the eye and the ✕ stand on one line; the zoom is
      // over the picture's foot, inside it; the key is beside the map (under it on a phone, where the whole is a sheet from
      // the foot), the party's row marked, each row a tap 44 px high at the least. A row's tap closes the map and opens its
      // place read ahead, its first line on the screen; the party's own row only closes the map (#2387; mbm-1).
      test('the map tile opens the map with its key, and a row reads its place ahead', async ({ page }) => {
        await openScene(page);
        await page.getByRole('button', { name: /show the map whole/ }).click();
        const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: The map' });
        await expect(sheet.locator('img.map-picture__img[data-ready]')).toBeVisible();
        await expect(sheet.getByRole('heading')).toHaveCount(0);
        const key = sheet.getByRole('region', { name: 'Key' });
        await expect(key.getByRole('listitem').first()).toHaveText(/The jetty\s+Party here/);
        for (const row of await allOf(key.getByRole('button'), { atLeast: 6 })) expect(Math.round((await row.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
        const eye = sheet.getByRole('switch', { name: 'The map shown to the players' });
        await expect(eye).toBeVisible();
        const [card, map, zoom, k, e, x] = await Promise.all([sheet.boundingBox(), sheet.locator('.map-picture').boundingBox(), sheet.getByRole('group', { name: 'Zoom' }).boundingBox(), key.boundingBox(), eye.boundingBox(), sheet.getByRole('button', { name: 'Close' }).boundingBox()]);
        if (!card || !map || !zoom || !k || !e || !x) throw new Error('not drawn');
        expect(Math.abs(e.y + e.height / 2 - (x.y + x.height / 2))).toBeLessThan(2);
        expect(zoom.x).toBeGreaterThanOrEqual(map.x);
        expect(zoom.x + zoom.width).toBeLessThanOrEqual(map.x + map.width);
        expect(zoom.y + zoom.height).toBeLessThanOrEqual(map.y + map.height);
        if (phone) {
          expect(k.y).toBeGreaterThanOrEqual(map.y + map.height - 1);
          expect(Math.round(card.y + card.height)).toBe(size.height);
          expect(card.y).toBeGreaterThan(size.height * 0.08);
        } else {
          expect(k.x).toBeGreaterThanOrEqual(map.x + map.width - 1);
          expect(map.width).toBeGreaterThan(k.width);
        }
        await clean(page);
        await page.screenshot({ path: shot(phone ? '97-H8-map' : '97-G38-map') });

        await key.getByRole('button', { name: '1 The jetty Party here' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Where the party is' })).toBeVisible();
        await page.getByRole('button', { name: /show the map whole/ }).click();
        await key.getByRole('button', { name: '3 The breakwater' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByRole('region', { name: /^Reading ahead: 3\. The breakwater/ })).toBeVisible();
        // Both buttons are on the screen, the card's inset over them clear of the top row.
        const back = page.getByRole('button', { name: 'Back to the Scene' });
        await expect.poll(() => back.evaluate((el) => { const b = el.getBoundingClientRect(); return el.closest('.place-page__card')!.contains(document.elementFromPoint(b.x + b.width / 2, b.y - 12)); })).toBe(true);
        await page.screenshot({ path: shot('2387-from-the-key') });
      });

      // Purpose (#2389; mbm-1): a tap on a number of the picture opens its place read ahead, fitted and one step in; a drag
      // that ends on the number, and a tap on open water, open nothing. The numbers stand where the drawing prints them.
      test('a tap on a number of the map reads its place ahead', async ({ page }) => {
        const picture = page.locator('img.map-picture__img[data-ready]');
        const open = async () => {
          await page.getByRole('button', { name: /show the map whole/ }).click();
          await expect(picture).toBeVisible();
        };
        /** Where a point of the drawing (1200 by 800) stands on the screen now. */
        const pointOf = async (x: number, y: number) => {
          const box = (await picture.boundingBox())!;
          return [box.x + (x / 1200) * box.width, box.y + (y / 800) * box.height] as const;
        };
        const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: The map' });
        const ahead = page.getByRole('region', { name: /^Reading ahead: 3\. The breakwater/ });
        await openScene(page);
        await open();
        await page.mouse.click(...(await pointOf(560, 200)));
        const [toX, toY] = await pointOf(640, 450);
        await page.mouse.move(toX - 60, toY);
        await page.mouse.down();
        await page.mouse.move(toX, toY, { steps: 5 });
        await page.mouse.up();
        await expect(sheet).toBeVisible();
        // 20 px beside the number's middle is still its tap area.
        const [fitX, fitY] = await pointOf(640, 450);
        await page.mouse.click(fitX + 20, fitY);
        await expect(sheet).toHaveCount(0);
        await expect(ahead).toBeVisible();
        await page.getByRole('button', { name: 'Back to the Scene' }).click();
        await open();
        await page.getByRole('button', { name: 'Zoom in' }).click();
        await page.mouse.click(...(await pointOf(640, 450)));
        await expect(sheet).toHaveCount(0);
        await expect(ahead).toBeVisible();
      });
    });
  }
}
