// The left of the new Player tab (#1835; docs/specs/player-tab.md, PLT3; page 99, 99-P1, P2, P3, Q2), the app's own screen
// on the layout page (`?new=player&p1=spells&left=…`, src/testing/layoutPlayerLeft.ts), in light and dark. In plain words:
//   1. The ten pinned things of 99-P2 stand under the weapon in hand, 8 px apart, each in one shape: the icon left of the
//      words, the marks, then the button, every button the same width at the same right edge.
//   2. Two weapons in hand, marks up to five and counts past it, long names, 999 and larger text keep inside the screen:
//      no sideways scroll, targets of 44 px, nothing cut, axe clean. Each is saved as a picture.
//   3. With nothing in hand and nothing pinned, no gap is left for them.
//   4. A row held lifts, and a dashed box shows where it lands; a thing's pop-up has no moves (#2528).
//   5. In an ability's pop-up the star of a pinned one is the accent red with no ground, as a spell's (99-P20).
//   6. A worn thing the class may not use says "Not allowed" with the warning sign on a line of its own, a weapon in hand
//      in its line; with no light burning, a pinned light's button is Light, and its tap lights it.
//   7. A turning with no numbers by kind is one short row (its die and its limit). Its pop-up has the die at the right of
//      the limit's line and red labels, with nothing cut.
//   8. Gear that can be thrown (a flask of oil) stands as gear, in hand and pinned; each roll has its die before it and
//      keeps to one line where it has room.
import { expect, type Page } from '@playwright/test';
import { NOTED, TURNING } from '../../src/testing/layoutPlayerLeft.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, PINNED_STAR, pinStarLook } from './checks.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&new=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
  await expect(page.locator('.player-page .vitals__hp')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const rects = (page: Page, selector: string) =>
  page.locator(`.player-page ${selector}`).evaluateAll((all) =>
    all.map((e) => {
      const r = e.getBoundingClientRect();
      return { x: r.x, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    }),
  );
const gaps = (boxes: { top: number; bottom: number }[]) => boxes.slice(1).map((b, i) => Math.round(b.top - boxes[i]!.bottom));

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`the new Player tab's left (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: 99-P2's ten rows, in one shape.
      test('ten pinned things in one row shape', async ({ page }) => {
        await openPage(page, 'p1=spells&left=ten&away=nomap');
        await expect(page.locator('.player-page .hand-row')).toHaveCount(10);
        await save(page, `player-left-ten-${at}`);
        const rows = await rects(page, '.hand-row');
        expect(gaps(rows)).toEqual(Array.from({ length: 9 }, () => 8));
        for (const row of rows) expect(Math.round(row.height)).toBeGreaterThanOrEqual(58);
        const weapon = (await rects(page, '.weapon-tile'))[0]!;
        expect(Math.round(rows[0]!.top - weapon.bottom)).toBe(12);
        expect([Math.round(rows[0]!.x), Math.round(rows[0]!.right)]).toEqual([Math.round(weapon.x), Math.round(weapon.right)]);
        const acts = await rects(page, '.hand-row__act');
        expect(new Set(acts.map((a) => Math.round(a.right))).size).toBe(1);
        expect(new Set(acts.map((a) => Math.round(a.width))).size).toBe(1);
        for (const row of await allOf(page.locator('.player-page .hand-row'), { atLeast: 10 })) {
          const [icon, words] = [await row.locator('.hand-row__icon').boundingBox(), await row.locator('.hand-row__words').boundingBox()];
          expect(icon!.x + icon!.width).toBeLessThanOrEqual(words!.x);
        }
        // The weapon's rolls stand at the right of its name; on a phone under it.
        const [name, rolls] = [(await rects(page, '.weapon-tile__name'))[0]!, (await rects(page, '.weapon-tile__rolls'))[0]!];
        if (phone) expect(rolls.top).toBeGreaterThanOrEqual(name.bottom - 1);
        else expect(rolls.x).toBeGreaterThanOrEqual(name.right - 1);
        await clean(page);
      });

      // Purpose 2: two weapons in hand, one a torch; 0, 5, 6 and 28 uses; a thing with no act.
      test('two weapons in hand, and uses as marks or a count', async ({ page }) => {
        await openPage(page, 'p1=spells&left=uses');
        await expect(page.locator('.player-page .weapon-tile')).toHaveCount(2);
        await save(page, `player-left-uses-${at}`);
        expect(gaps(await rects(page, '.weapon-tile'))).toEqual([8]);
        await clean(page);
      });

      // Purpose 7: no roll of a pinned thing is broken over two lines where it has room on one.
      test('gear that can be thrown, with the die before each roll', async ({ page }) => {
        await openPage(page, 'p1=spells&left=flask');
        const oil = page.locator('.player-page .hand-row').filter({ hasText: 'Oil flask' });
        await expect(oil.locator('.die-glyph')).toHaveCount(2);
        const knife = page.locator('.player-page .hand-row').filter({ hasText: 'Eel knife' });
        for (const roll of await allOf(knife.locator('.quiet-roll'), { atLeast: 2 })) expect((await roll.boundingBox())!.height).toBeLessThanOrEqual(24);
        await save(page, `player-left-flask-${at}`);
        await clean(page);
      });

      // Purpose 2: long names, 999 of a thing.
      test('long names and 999', async ({ page }) => {
        await openPage(page, 'p1=spells&left=long');
        await expect(page.locator('.player-page .hand-row').filter({ hasText: 'Stoppered flask' })).toContainText('999 left');
        await save(page, `player-left-long-${at}`);
        await clean(page);
      });

      // Purpose 2: the app's larger text, on long names and on five marks.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'p1=spells&left=long');
        await save(page, `player-left-larger-${at}`);
        await clean(page);
        await openPage(page, 'p1=spells&left=uses');
        await clean(page);
      });

      // Purpose 3: nothing in hand, nothing pinned: the next thing follows at the page's own gap (99-P3).
      test('nothing in hand and nothing pinned leaves no gap', async ({ page }) => {
        await openPage(page, 'p1=bare');
        await save(page, `player-left-none-${at}`);
        await expect(page.locator('.player-page :is(.weapon-tile, .hand-row)')).toHaveCount(0);
        // What stands above the left and under it, at each width: the page's one gap between them, 12 px.
        const above = (await rects(page, size.width >= 1024 ? '.vitals__hp' : ".page-figures[aria-label='Saves']"))[0]!;
        const under = (await rects(page, size.width >= 1024 ? '.player-page__level' : '.page-movement'))[0]!;
        expect(gaps([above, under])).toEqual([12]);
        await clean(page);
      });

      // Purpose 6: short, then with long names.
      for (const left of ['notes', 'noteslong'] as const) {
        test(`"Not allowed" on a row, and a light to light (${left})`, async ({ page }) => {
          await openPage(page, `p1=unlit&left=${left}`);
          const row = (name: string) => page.locator('.player-page .hand-row').filter({ hasText: name });
          const warning = row(NOTED[left].coat).locator('.hand-row__line').first();
          await expect(warning).toHaveText(/^Not allowed\s*$/);
          await expect(warning.locator('svg')).toBeVisible();
          await expect(page.locator('.player-page .weapon-tile').filter({ hasText: NOTED[left].fork })).toContainText('Not allowed');
          await save(page, `player-left-${left}-${at}`);
          await clean(page);
          await row(NOTED[left].lantern).getByRole('button', { name: `Light ${NOTED[left].lantern}` }).click();
          // The light's tile names the kind of light, whole again: the one put out had 4 turns left.
          await expect(page.locator('.player-page .player-tiles__light')).toContainText('6 turns left');
          await expect(page.getByRole('button', { name: `Light ${NOTED[left].lantern}` })).toHaveCount(0);
          await clean(page);
        });
      }

      // Purpose 5: the star in an ability's head.
      test('an ability’s pin star is the accent with no ground', async ({ page }) => {
        await openPage(page, 'p1=spells&left=ten');
        await page.locator('.player-page .hand-row__open').filter({ hasText: 'Steady flame' }).click();
        const sheet = page.getByRole('dialog', { name: /Steady flame/ });
        await expect.poll(() => pinStarLook(sheet.getByRole('button', { name: 'Unpin' }))).toEqual(PINNED_STAR);
      });

      // Purpose 7: a turning's short row, and its whole text in the pop-up.
      test('a turning is one short row, its text behind the tap', async ({ page }) => {
        await openPage(page, 'p1=spells&left=turning');
        const row = page.locator('.player-page .hand-row').filter({ hasText: TURNING });
        await expect(row.locator('.hand-row__line')).toHaveText('3d8, once a turn');
        // One line of words under the name, at every width.
        expect(await row.locator('.hand-row__line').evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)))).toBe(1);
        await clean(page);
        await save(page, `player-left-turning-${at}`);
        await row.locator('.hand-row__open').click();
        const sheet = page.getByRole('dialog', { name: new RegExp(TURNING) });
        await expect(sheet.locator('.turn-die')).toHaveCount(1);
        // The die ends where the line ends, once the pop-up stands still.
        await expect
          .poll(async () => {
            const [line, die] = [await sheet.locator('.thing-popup__now').boundingBox(), await sheet.locator('.turn-die').boundingBox()];
            return line && die && Math.round(die.x + die.width - line.x - line.width);
          })
          .toBe(0);
        const label = sheet.locator('.rule-text .book-label').first();
        expect(await label.evaluate((e) => getComputedStyle(e).color)).toBe(await sheet.locator('.dialog__title').evaluate((e) => getComputedStyle(e).color));
        await clean(page);
        await save(page, `player-left-turning-open-${at}`, false);
      });

      // Purpose 4: hold to move, and no moves in a pop-up.
      test('a held row lifts, and its pop-up has no moves', async ({ page }) => {
        await openPage(page, 'p1=spells&left=ten');
        const first = page.locator('.player-page .hand-row').first();
        await first.scrollIntoViewIfNeeded();
        const box = (await first.locator('.hand-row__name').boundingBox())!;
        await page.mouse.move(box.x + 20, box.y + 8);
        await page.mouse.down();
        await page.mouse.move(box.x + 20, box.y + 80, { steps: 6 });
        await expect(page.locator('.player-page .sortable__row--lifted')).toBeVisible();
        await expect(page.locator('.player-page .sortable__landing')).toBeVisible();
        await save(page, `player-left-held-${at}`, false);
        await page.mouse.up();
        await expect(page.locator('.player-page .hand-row__name').first()).toContainText('Hush');
        await page.locator('.player-page .hand-row__open').first().click();
        const sheet = page.getByRole('dialog', { name: /Hush/ });
        await expect(sheet).toBeVisible();
        await expect(sheet.getByRole('button', { name: /^Move / })).toHaveCount(0);
        await save(page, `player-left-spell-${at}`, false);
        await clean(page);
        await page.keyboard.press('Escape');
        await page.locator('.player-page .hand-row__open').filter({ hasText: 'Heron thoughts' }).click();
        const ability = page.getByRole('dialog', { name: /Heron thoughts/ });
        await expect(ability).toBeVisible();
        await expect(ability.getByRole('button', { name: /^Move / })).toHaveCount(0);
        await save(page, `player-left-ability-${at}`, false);
        await clean(page);
      });
    });
  }
}
