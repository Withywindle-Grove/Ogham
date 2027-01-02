// End expedition's pop-up away from a town (#2496; docs/specs/town.md, TWN6; the drawing `near-and-tree`, approved
// 2026-12-29 14:41 UTC, in place of page 87's 87-D1), in a real browser on the layout page's invented quay. What it checks:
//   1. As it opens: the path, Near here with its first place picked, Recently visited, New place, Transit time at "No
//      time", Cancel · End at Mossford; the foot's buttons 56 px tall, the main one at the right (last on a phone), the
//      sheet's one accent, its words in one line.
//   2. A dungeon in a hex: that hex picked, then the hexes beside it, and no heading over nothing.
//   3. A name of the path opens its level over Near here; World too.
//   4. A level longer than its room, with a long name picked: the list alone scrolls, and cuts a row.
//   5. New place as a field, with a name and 2 days; on a phone the field stays in view over the keyboard.
//   6. No places to pick: the field from the start; End expedition says why above itself, and the pop-up stays.
//   7. The messy case: a long typed name and 99 days fit.
//   8. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures, called as the drawing's frames, go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart, openDepart, timeOption } from './depart.ts';
import { endButton, endSheet, typeEndPlace } from './endExpedition.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => (await l.boundingBox())!;

/** End expedition's pop-up: in the world `places` the party is at The Drowned Chapel; with none, at a typed field, and no pack has places. */
async function open(page: Page, places?: 'end' | 'end-long' | 'end-hex'): Promise<Locator> {
  await page.goto(`/layout.html?as=gm&town=town${places ? `&places=${places}` : ''}`);
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  await expect(page.locator('.skeleton')).toHaveCount(0);
  if (!places) {
    await openDepart(page);
    await departStart(page);
  }
  await expect(page.getByRole('heading', { name: places ? 'The Drowned Chapel' : 'The Mustering Field' })).toBeVisible();
  await timeOption(page, 'End expedition');
  const sheet = endSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.skeleton')).toHaveCount(0);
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

/** How many lines the main button's words take. */
const buttonLines = (page: Page) =>
  endButton(page).evaluate((el) => {
    const words = document.createRange();
    words.selectNodeContents([...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!);
    return words.getClientRects().length;
  });

/**
 * On a phone, a list that goes on is seen to go on: it ends inside a row or a tile, or at a heading whose own rows are
 * all past the edge. It never ends just under a row with nothing after it.
 */
async function cutsARow(sheet: Locator) {
  const cut = await sheet.locator('.end-list').evaluate((list) => {
    const edge = list.getBoundingClientRect().bottom;
    const headed = [...list.querySelectorAll('section')].some((part) => {
      const [heading, row] = [part.querySelector('h3'), part.querySelector('.place-row, .end-place')];
      return !!heading && !!row && heading.getBoundingClientRect().top + 12 <= edge && row.getBoundingClientRect().top >= edge;
    });
    return headed || [...list.querySelectorAll('.place-row, .end-place')].some((row) => {
      const { top, bottom } = row.getBoundingClientRect();
      return top + 12 <= edge && bottom - 12 >= edge;
    });
  });
  expect(cut).toBe(true);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    const phone = size.name === 'phone';
    const frame = `${size.name}-${scheme}`;
    test.describe(`End expedition (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });

      // Purpose 1 and 3 (near-opens, near-tree-area, near-tree-world): the pop-up as it opens, its foot, and two levels.
      test('opens with the nearest place picked; the path opens its levels', async ({ page }) => {
        const sheet = await open(page, 'end');
        await expect(endButton(page)).toHaveText('End at Mossford');
        await expect(sheet.getByRole('navigation').getByRole('button')).toHaveText(['World', 'Saltmere Fen', 'The Sallow Banks']);
        await expect(sheet.getByRole('region', { name: 'Near here' }).getByRole('button')).toHaveText(['Mossford Small town, Saltmere Fen', 'Thornwick Ferry Inn Wayside inn, Saltmere Fen']);
        await expect(sheet.getByRole('region', { name: 'Recently visited' }).getByRole('button')).toHaveText(['Greywater Keep Keep, The Long Shore', 'Camp by the Weir Added by you']);
        await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('No time');
        const [left, right] = await Promise.all([box(sheet.getByRole('button', { name: 'Cancel' })), box(endButton(page))]);
        for (const b of [left, right]) expect(b.height).toBeGreaterThanOrEqual(56);
        // On a phone the foot is a list, the main one last (prt-6).
        if (phone) expect(right.y).toBeGreaterThanOrEqual(left.y + left.height);
        else {
          expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
          expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
        }
        expect(await buttonLines(page)).toBe(1);
        await expect(sheet.locator('.button-primary')).toHaveCount(1);
        if (phone) await cutsARow(sheet);
        await shoot(page, `near-opens-${frame}`);

        await sheet.getByRole('button', { name: 'The Sallow Banks' }).click();
        const area = sheet.getByRole('region', { name: 'The Sallow Banks' });
        await expect(area.getByRole('button')).toHaveText(['1 Mossford Small town', '2 Thornwick Ferry Inn Wayside inn', /^3 Low Sallow \w/, '4 The Drowned Chapel Location Party here']);
        await expect(sheet.getByRole('button', { pressed: true })).toHaveCount(2);
        // The level stands over Near here, at the list's top.
        expect((await box(area)).y).toBeLessThan((await box(sheet.getByRole('region', { name: 'Near here' }))).y);
        if (phone) await cutsARow(sheet);
        await shoot(page, `near-tree-area-${frame}`);

        await sheet.getByRole('navigation').getByRole('button', { name: 'World' }).click();
        await expect(sheet.getByRole('region', { name: 'World' }).getByRole('button')).toHaveText(['Saltmere Fen Region Party here', 'The Long Shore Region', 'Camp by the Weir Added by you']);
        await expect(sheet.getByRole('navigation')).toHaveCount(0);
        await shoot(page, `near-tree-world-${frame}`);
      });

      // Purpose 2 and 4 (near-hex, near-tree-hexes): the hex outside the dungeon, then those beside it; The Far Holm is
      // not beside it. The Region's level holds its hexes, forty at first.
      test('picks the hex round a dungeon with no settlement near', async ({ page }) => {
        const sheet = await open(page, 'end-hex');
        await expect(sheet.getByRole('region', { name: 'Near here' }).getByRole('button')).toHaveText(['Reedwater Hex 0412, Saltmere Fen', 'Gallows Rise Hex 0312, Saltmere Fen', 'The Black Mere Hex 0413, Saltmere Fen']);
        await expect(endButton(page)).toHaveText('End at Reedwater');
        await expect(sheet.getByRole('region', { name: 'Recently visited' })).toHaveCount(0);
        await shoot(page, `near-hex-${frame}`);

        // near-tree-hexes: the Region's hexes by map number, forty of its 59, and "Show 19 more" brings the rest.
        await sheet.getByRole('navigation').getByRole('button', { name: 'Saltmere Fen' }).click();
        const fen = sheet.getByRole('region', { name: 'Saltmere Fen' });
        await expect(fen.getByRole('button').first()).toHaveText('0312 Gallows Rise Hex');
        await expect(fen.locator('.place-row')).toHaveCount(40);
        const more = fen.getByRole('button', { name: 'Show 19 more hexes, by map number' });
        await more.scrollIntoViewIfNeeded();
        await shoot(page, `near-tree-hexes-${frame}`);
        await more.click();
        await expect(fen.locator('.place-row')).toHaveCount(59);
      });

      // Purpose 4 (near-tree-long): the path, Transit time and the buttons stay while the list scrolls; a long name is
      // picked, and the button says "End expedition".
      test('a long level scrolls alone, with a long name picked', async ({ page }) => {
        const sheet = await open(page, 'end-long');
        await sheet.getByRole('button', { name: 'The Sallow Banks' }).click();
        await sheet.getByRole('region', { name: 'The Sallow Banks' }).getByRole('button', { name: /The Customs Shed/ }).click();
        await expect(endButton(page)).toHaveText('End expedition');
        const list = sheet.locator('.end-list');
        await expect(list).toHaveClass(/end-list--long/);
        // The line stands at the list's end, not over its rows.
        const [ends, under] = [await box(list), await box(sheet.locator('.end-expedition__transit'))];
        expect(Math.abs(under.y - (ends.y + ends.height))).toBeLessThanOrEqual(1);
        if (phone) await cutsARow(sheet);
        await shoot(page, `near-tree-long-${frame}`);
        const [path, foot] = [await box(sheet.getByRole('navigation')), await box(endButton(page))];
        await list.evaluate((el) => el.scrollTo(0, el.scrollHeight));
        expect(await box(sheet.getByRole('navigation'))).toEqual(path);
        expect(await box(endButton(page))).toEqual(foot);
        // The list's last row is whole in view at its end.
        const [last, room] = [await box(sheet.getByRole('button', { name: 'New place' })), await box(list)];
        expect(last.y + last.height).toBeLessThanOrEqual(room.y + room.height + 0.5);
      });

      // Purpose 5 (near-new-place): a typed name takes the pick, with two days on the way.
      test('a new place by name, and 2 days', async ({ page }) => {
        const sheet = await open(page, 'end');
        await typeEndPlace(page, 'Camp at the Old Weir');
        await expect(sheet.getByRole('button', { pressed: true })).toHaveCount(0);
        for (let i = 0; i < 2; i++) await sheet.getByRole('button', { name: 'More Transit time' }).click();
        await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('2 days');
        await expect(endButton(page)).toHaveText('End at Camp at the Old Weir');
        expect(await buttonLines(page)).toBe(1);
        const [field, room] = [await box(sheet.getByRole('textbox', { name: 'New place' })), await box(sheet.locator('.end-list'))];
        expect(field.y).toBeGreaterThanOrEqual(room.y);
        expect(field.y + field.height).toBeLessThanOrEqual(room.y + room.height);
        await shoot(page, `near-new-place-${frame}`);
      });

      // Purpose 6 (near-no-places): no pack has places and nothing was visited; tapped with no place, End expedition says
      // why above itself, in the screen, and the pop-up stays.
      test('with no places, the field from the start, and what End expedition says then', async ({ page }) => {
        const sheet = await open(page);
        await expect(sheet.getByRole('textbox', { name: 'New place' })).toBeVisible();
        await expect(sheet.getByRole('region')).toHaveCount(0);
        await expect(endButton(page)).toHaveText('End expedition');
        // No room is kept for a list that is not there: Transit time stands as near the field as the buttons to it.
        const [input, transit] = [await box(sheet.getByRole('textbox', { name: 'New place' })), await box(sheet.locator('.end-expedition__transit'))];
        expect(transit.y - (input.y + input.height)).toBeLessThanOrEqual(20);
        await shoot(page, `near-no-places-${frame}`);
        await endButton(page).click();
        const why = page.getByRole('status').filter({ hasText: 'Pick a place first' });
        await expect(why).toContainText('The expedition ends at a place.');
        const said = await box(why);
        expect(said.x).toBeGreaterThanOrEqual(0);
        expect(said.x + said.width).toBeLessThanOrEqual(size.width);
        expect(said.y).toBeGreaterThanOrEqual(0);
        await expect(sheet).toBeVisible();
        await shoot(page, `near-says-why-${frame}`);
      });

      // Purpose 7: a long typed name stays inside its field, and the most days fit.
      test('a long typed name and 99 days', async ({ page }) => {
        const sheet = await open(page, 'end');
        await typeEndPlace(page, 'The Customs Shed of the Old Lantern Wardens, Long Since Flooded');
        const more = sheet.getByRole('button', { name: 'More Transit time' });
        for (let i = 0; i < 99; i++) await more.click();
        await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('99 days');
        await expect(endButton(page)).toHaveText('End expedition');
        await shoot(page, `near-long-name-${frame}`);
      });
    });
  }
}

// Purpose 5, the keyboard: a phone's keyboard covers the page's lower part and shrinks only what is seen, which a test
// browser can't do, so the page is told of a view 336 px shorter, as a phone tells it. The field and the buttons then
// stand clear of the keyboard; the picture shows the covered part as grey.
test.describe('End expedition with the keyboard open (phone, light)', () => {
  test.use({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce', deviceScaleFactor: 2 });
  test('the field stays in view', async ({ page }) => {
    const KEYBOARD = 336;
    const sheet = await open(page, 'end');
    await sheet.getByRole('button', { name: 'New place' }).click();
    await page.evaluate((covered) => {
      const seen = window.visualViewport!;
      Object.defineProperty(seen, 'height', { configurable: true, get: () => window.innerHeight - covered });
      seen.dispatchEvent(new Event('resize'));
      const keyboard = document.createElement('div');
      keyboard.setAttribute('aria-hidden', 'true');
      keyboard.style.cssText = `position:fixed;inset:auto 0 0;height:${covered}px;background:#8a8a8a;z-index:99999`;
      document.body.append(keyboard);
    }, KEYBOARD);
    const field = sheet.getByRole('textbox', { name: 'New place' });
    await field.pressSequentially('Reed Cross');
    await expect(endButton(page)).toHaveText('End at Reed Cross');
    const [name, room, foot] = [await box(field), await box(sheet.locator('.end-list')), await box(endButton(page))];
    await page.screenshot({ path: 'test-results/layout-screens/near-keyboard-phone-light.png' });
    expect(name.y).toBeGreaterThanOrEqual(room.y);
    expect(name.y + name.height).toBeLessThanOrEqual(room.y + room.height);
    expect(foot.y + foot.height).toBeLessThanOrEqual(812 - KEYBOARD);
    // Transit time is not lost behind the buttons: the pop-up scrolls to it, over them.
    const more = sheet.getByRole('button', { name: 'More Transit time' });
    await sheet.evaluate((el) => {
      const card = el.closest('.dialog')!;
      card.scrollTo(0, card.scrollHeight);
    });
    const [step, cancel] = [await box(more), await box(sheet.getByRole('button', { name: 'Cancel' }))];
    expect(step.y + step.height).toBeLessThanOrEqual(cancel.y);
    await more.click();
    await expect(sheet.getByRole('group', { name: 'Transit time' })).toContainText('1 day');
  });
});
