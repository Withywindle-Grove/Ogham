// The GM's Caller and Weather tiles and what they open (scene-build SB6; #1677; page 97: 97-G5 to 97-G10, approved
// 2026-12-21; the phone's 97-H5 and 97-H7 by Claude), and GM notes in the app menu, in a real browser on the layout
// page's invented harbour, at 1180, 1024, 820, 1440 and 375 px, light and dark. What it checks, in plain words:
//   * Caller opens two small tiles under the row, side by side; Elect caller is a sheet of circles on the ✕'s row, none
//     named, the one now ringed; Notes is one writing box the width of its sheet, and the words are saved as typed;
//   * the weather's tile asks for the roll while it is due, whole words, glowing; its sheet is the table, the head's
//     columns over the rows', a long name wrapping in its column; once rolled the sheet is the rule and Change weather;
//   * on a phone, at 375 and 360 px, no word of the weather's table breaks inside (#2108);
//   * GM notes lists places, a long name whole and a long first line in three lines at most (its look: gmNotesLook.spec.ts);
//   * no sheet draws a title; nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no
//     serious problem.
// Each test saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const DAY = '&placePage=spot&map=added&party=six&caller=1&outdoors=1&daylight=1';

async function openScene(page: Page, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running${DAY}${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.scene-page')).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

const tile = (page: Page, name: string | RegExp) => page.locator('.scene-page__tiles').getByRole('button', { name });
const sheet = (page: Page, name: string) => page.getByRole('dialog', { name, exact: true });
const box = async (l: Locator) => (await l.boundingBox())!;

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** A sheet as the headers rule asks (Francis, 2026-12-22): no title, and what it begins with on the ✕'s row. */
async function noTitle(popUp: Locator) {
  await expect(popUp.getByRole('heading')).toHaveCount(0);
  const [first, close] = [await box(popUp.locator('.dialog__first-row')), await box(popUp.getByRole('button', { name: 'Close' }))];
  expect(first.x + first.width).toBeLessThanOrEqual(close.x + 0.5);
  expect(first.y).toBeLessThan(close.y + close.height);
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's top tiles (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-top-${name}-${width}-${scheme}.png` });

      // Purpose (97-G5, 97-H5, 97-G6): the two small tiles stand side by side under the row, and a second tap hides them;
      // Elect caller's circles show no name, "No caller" among them, and a pick is the tile's name at once.
      test('Caller: Elect caller', async ({ page }) => {
        await openScene(page, '&scene=messy');
        const caller = tile(page, /^Caller: /);
        await caller.click();
        const [elect, notes, row] = [await box(tile(page, 'Elect caller')), await box(tile(page, 'Notes')), await box(caller)];
        expect(elect.y).toBeGreaterThanOrEqual(row.y + row.height);
        expect(Math.abs(elect.y - notes.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(elect.width - notes.width)).toBeLessThanOrEqual(1);
        expect(notes.x).toBeGreaterThan(elect.x + elect.width);
        await shot(page, 'caller');
        await clean(page);
        await caller.click();
        await expect(tile(page, 'Notes')).toHaveCount(0);
        await caller.click();
        await tile(page, 'Elect caller').click();
        const popUp = sheet(page, 'Elect caller');
        await expect(popUp.getByRole('button', { name: 'Bartholomew Underhill, the caller now' })).toBeVisible();
        await noTitle(popUp);
        await expect(popUp.locator('.caller__pick-name')).toHaveCount(0);
        await shot(page, 'elect');
        await clean(page);
        await popUp.getByRole('button', { name: 'No caller' }).click();
        await expect(popUp).toHaveCount(0);
        await expect(tile(page, 'Caller: No caller')).toBeVisible();
      });

      // Purpose (97-G7): one box, the width of its sheet and at least eight lines high, that grows with nothing typed in
      // it; "Saved" stands beside the ✕ once the words are in the place's notes.
      test('Caller: Notes', async ({ page }) => {
        await openScene(page, '');
        await tile(page, /^Caller: /).click();
        await tile(page, 'Notes').click();
        const popUp = sheet(page, 'Notes');
        const writing = popUp.getByRole('textbox');
        await expect(writing).toHaveCount(1);
        await noTitle(popUp);
        const before = await box(popUp);
        await writing.fill('The keeper lies about the bell. It rang nine times, not eight.\nAsk the ferryman who paid for the rope, and why it was wet.');
        await expect(popUp.getByText('Saved', { exact: true })).toBeVisible({ timeout: 10_000 });
        expect(Math.abs((await box(popUp)).height - before.height)).toBeLessThanOrEqual(1);
        const [b, s] = [await box(writing), await box(popUp)];
        expect(b.width).toBeGreaterThan(s.width * 0.85);
        await shot(page, 'notes');
        await clean(page);
      });

      // Purpose (97-G9, 97-G10): the due roll's tile glows, its words whole; the table's three columns stand under their
      // heads, and a tap on a row makes it today's weather.
      test('Weather: the roll due, then rolled', async ({ page }) => {
        await openScene(page, '&sky=due');
        const due = tile(page, 'Roll for weather');
        await expect(due).toHaveClass(/raised-tile--glowing/);
        await expect(page.locator('.raised-tile--glowing')).toHaveCount(1);
        const cut = await page.locator('.raised-tile__word').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent));
        expect(cut).toEqual([]);
        await shot(page, 'weather-due');
        await clean(page);
        await due.click();
        const popUp = sheet(page, 'Weather');
        await expect(popUp.getByText('Roll 1d6', { exact: true })).toBeVisible();
        await noTitle(popUp);
        const heads = popUp.locator('.book-tap-head__row > span');
        await expect(heads).toHaveText(['1d6', 'Weather', 'Effect']);
        const row = popUp.getByRole('radio').nth(3);
        for (const [i, part] of ['.option-row__range', '.option-row__name', '.option-row__summary'].entries())
          expect(Math.abs((await box(heads.nth(i))).x - (await box(row.locator(part))).x), part).toBeLessThanOrEqual(2);
        await shot(page, 'weather-table');
        await clean(page);
        await row.click();
        await expect(popUp).toHaveCount(0);
        await expect(tile(page, 'Weather: Drizzle')).toBeVisible();
        await expect(page.locator('.raised-tile--glowing')).toHaveCount(0);
      });

      // Purpose (#2416; tsr-11): drizzle rolled before this session began stands for the day: the tile says it, and asks
      // for nothing.
      test('Weather: a new session keeps the day’s weather', async ({ page }) => {
        await openScene(page, '&sky=session');
        await expect(tile(page, 'Weather: Drizzle')).toBeVisible();
        await expect(page.locator('.raised-tile--glowing')).toHaveCount(0);
        await expect(tile(page, 'Roll for weather')).toHaveCount(0);
        await shot(page, 'weather-session');
        await clean(page);
      });

      // Purpose (97-G8, 97-H7): the weather that is in is its rule, how long it lasts and what was rolled; Change weather
      // turns the same sheet to the table, today's row marked.
      test('Weather: its rule and Change weather', async ({ page }) => {
        await openScene(page, '&sky=in');
        await tile(page, 'Weather: Drizzle').click();
        const popUp = sheet(page, 'Weather');
        await noTitle(popUp);
        await expect(popUp.locator('.book-line')).toHaveText(['Missiles −1. A fine rain all day. Bows and slings take −1 to hit beyond short range.', 'Lasts until the next weather roll.']);
        await expect(popUp.getByText('Rolled at the start of the day: 4.')).toBeVisible();
        await shot(page, 'weather-rule');
        await clean(page);
        // The die on the button has the colour of the button's words, so it can be seen on the main colour (#2457).
        const change = popUp.getByRole('button', { name: 'Change weather' });
        const colour = (l: Locator) => l.evaluate((el) => getComputedStyle(el).color);
        expect(await colour(change.locator('.die-glyph'))).toBe(await colour(change));
        await change.click();
        await expect(popUp.getByRole('radio', { checked: true })).toHaveCount(1);
        await noTitle(popUp);
        await clean(page);
      });

      // Purpose (#2432; the approved sheet of 28 Dec 2026): four special seasons, one of 11 letters, stand with Calendar as
      // one row of whole words on a tablet, as the list on a phone, the open book beside it; a pick changes the row and the
      // table under it together, and the pop-up doesn't jump sideways; the book has the pack's words.
      test('Weather: a special season', async ({ page }) => {
        await openScene(page, '&sky=due&special=1');
        await tile(page, 'Roll for weather').click();
        const popUp = sheet(page, 'Weather');
        const row = popUp.getByRole('group', { name: 'Season' });
        await expect(row.getByRole('button')).toHaveText(['Calendar', 'Cindermoult', 'Longdusk', 'Brume', 'Gloam']);
        await expect(row.getByRole('button', { pressed: true })).toHaveText('Calendar');
        const whole = async () => {
          await expect(row).toHaveAttribute('data-shape', width === 375 ? 'list' : /^(row|tight|words)$/);
          expect(await row.getByRole('button').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
        };
        await whole();
        await noTitle(popUp);
        await shot(page, 'weather-season-calendar');
        const before = await box(row);
        await row.getByRole('button', { name: 'Cindermoult' }).click();
        await expect(popUp.getByRole('radio').first()).toContainText('Red haze');
        await expect(row.getByRole('button', { pressed: true })).toHaveText('Cindermoult');
        await whole();
        const [after, book, table] = [await box(row), await box(popUp.getByRole('button', { name: 'Special seasons' })), await box(popUp.locator('.book-tap-table'))];
        // Under a pixel: the picked name is bold, and the pop-up is as wide as the row asks.
        for (const side of ['x', 'width'] as const) expect(Math.abs(after[side] - before[side])).toBeLessThan(1);
        expect(book.x).toBeGreaterThanOrEqual(after.x + after.width);
        expect(after.y + after.height).toBeLessThanOrEqual(table.y);
        await shot(page, 'weather-season');
        await clean(page);
        await popUp.getByRole('button', { name: 'Special seasons' }).click();
        const rule = sheet(page, 'Special seasons');
        // Gloam's pack says nothing of it, so the book leaves it out.
        await expect(rule.getByRole('heading', { level: 3 })).toHaveText(['Cindermoult', 'Longdusk', 'Brume']);
        await expect(rule.getByText('Lasts. 1d6 days.')).toBeVisible();
        // Each season's name is red, as the book's labels and the pop-up's title are.
        const colour = (l: Locator) => l.first().evaluate((el) => getComputedStyle(el).color);
        expect(await colour(rule.getByRole('heading', { level: 3 }))).toBe(await colour(rule.locator('.book-label')));
        await shot(page, 'weather-season-book');
        await clean(page);
      });

      // Purpose (#2432): Change weather stands at the pop-up's foot, the whole width of its words.
      test('Weather: Change weather fills the foot', async ({ page }) => {
        await openScene(page, '&sky=in');
        await tile(page, 'Weather: Drizzle').click();
        const popUp = sheet(page, 'Weather');
        const [button, words] = [await box(popUp.getByRole('button', { name: 'Change weather' })), await box(popUp.locator('.weather-sheet__now'))];
        expect(Math.abs(button.x - words.x)).toBeLessThan(1);
        expect(Math.abs(button.width - words.width)).toBeLessThan(1);
        expect(button.y).toBeGreaterThanOrEqual(words.y + words.height);
      });

      // Purpose (#2357): by day outside, in a setting with no weather rules, Caller and Encounter alone fill the row, though
      // a torch is lit: the marching order shows the light.
      test('no weather rules: two tiles fill the row', async ({ page }) => {
        await openScene(page, '');
        const row = page.locator('.scene-page__tiles').getByRole('group', { name: 'The party now' });
        await expect(row.getByRole('button')).toHaveCount(2);
        await expect(tile(page, /^(Light|Weather)/)).toHaveCount(0);
        await expect(page.locator('section.marching .party-circle--lit').first()).toBeVisible();
        const [all, caller, encounter] = [await box(row), await box(tile(page, /^Caller/)), await box(tile(page, /^Encounter/))];
        expect(Math.abs(caller.x - all.x)).toBeLessThan(1);
        expect(Math.abs(encounter.x + encounter.width - all.x - all.width)).toBeLessThan(1);
        expect(Math.abs(caller.width - encounter.width)).toBeLessThan(1);
        await shot(page, 'no-weather-rules');
        await clean(page);
      });

      // Purpose (#2357, F14): by day outside, in a setting whose weather is for boats alone, Weather stands,
      // and its tap says there is none to roll.
      test('Weather: none to roll', async ({ page }) => {
        await openScene(page, '&sky=none&lights=out');
        await expect(tile(page, /^Weather$/)).toBeVisible();
        await shot(page, 'weather-none');
        await tile(page, 'Weather').click();
        const line = sheet(page, 'Weather').getByText('No weather to roll now.');
        await expect(line).toBeVisible();
        // The empty line's size (docs/06, The standard look).
        await expect(line).toHaveCSS('font-size', '16px');
        await clean(page);
      });

      // Purpose (#2357; Francis, 29 Dec 2026): outside with a torch lit there is no Light tile: Caller, Weather and Encounter
      // are three tiles of one width in one row, and "Encounter" does not break inside, with the weather's roll due too.
      for (const [name, sky] of [['none to roll', 'none'], ['a roll due', 'due'], ['a long weather', 'messy']] as const)
        test(`a torch lit, ${name}: three tiles, no word broken`, async ({ page }) => {
          await openScene(page, `&sky=${sky}`);
          const tiles = page.locator('.scene-page__tiles').getByRole('group', { name: 'The party now' }).getByRole('button');
          await expect(tiles).toHaveCount(3);
          await expect(tile(page, /^Light/)).toHaveCount(0);
          await expect(page.locator('section.marching .party-circle--lit').first()).toBeVisible();
          const boxes = await Promise.all([0, 1, 2].map((n) => box(tiles.nth(n))));
          for (const b of boxes) {
            expect(Math.abs(b.y - boxes[0]!.y)).toBeLessThan(1);
            expect(Math.abs(b.width - boxes[0]!.width)).toBeLessThan(1);
          }
          // One word is one line of text: its text node has one rectangle.
          const lines = await tile(page, /^Encounter/).locator('.raised-tile__word').evaluate((el) => {
            const range = document.createRange();
            range.selectNodeContents(el.firstChild!);
            return range.getClientRects().length;
          });
          expect(lines).toBe(1);
          await shot(page, `weather-torch-lit-${sky}`);
          await clean(page);
        });

      // Purpose (messy data): a long weather on its tile stands whole; in the table a long name and a row with every effect
      // wrap in their own columns, still in line with the heads.
      test('Weather: long names', async ({ page }) => {
        await openScene(page, '&sky=messy');
        await tile(page, /^Weather: Freezing fog/).click();
        const popUp = sheet(page, 'Weather');
        await popUp.getByRole('button', { name: 'Change weather' }).click();
        const long = popUp.getByRole('radio', { checked: true });
        await long.scrollIntoViewIfNeeded();
        const [name, effect] = [await box(long.locator('.option-row__name')), await box(long.locator('.option-row__summary'))];
        expect(name.x + name.width).toBeLessThanOrEqual(effect.x);
        await shot(page, 'weather-messy');
        await clean(page);
      });

      // Purpose (SB6, the app menu's GM notes; no frame): the places with notes, the newest first, each a row; a row opens
      // the place's box, with a way back.
      test('GM notes', async ({ page }) => {
        await openScene(page, '&gmNotes=1');
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await page.getByRole('button', { name: 'GM notes' }).click();
        const popUp = sheet(page, 'GM notes');
        await expect(popUp.getByRole('group', { name: 'Places with notes' }).getByRole('button', { name: /^The drowned stair: / })).toBeVisible();
        await noTitle(popUp);
        await shot(page, 'menu-notes');
        await clean(page);
        await popUp.getByRole('button', { name: /^The chapel of the Lantern Wardens/ }).click();
        await expect(sheet(page, 'Notes').getByRole('textbox')).toHaveValue(/^Rang nine times\./);
        await shot(page, 'menu-notes-open');
        await clean(page);
        await sheet(page, 'Notes').getByRole('button', { name: 'Back' }).click();
        await expect(popUp).toBeVisible();
      });
    });
  }
}

/** Each word of a list's texts that stands on more than one line, so it breaks inside the word. */
const brokenWords = (texts: Locator) =>
  texts.evaluateAll((all) =>
    all.flatMap((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const broken: string[] = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const word of (node.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange();
          range.setStart(node, word.index);
          range.setEnd(node, word.index + word[0].length);
          if (new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size > 1) broken.push(word[0]);
        }
      }
      return broken;
    }),
  );

for (const width of [375, 360] as const) {
  test.describe(`the GM's weather table on a phone (${width} px)`, () => {
    test.use({ viewport: { width, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });

    // Purpose (#2108): on a phone a long weather name of one word stands on one line, as a plain row and as the picked,
    // bold one; no word of an effect or a head breaks either, and each head stands over its column, clear of the next. The
    // same where a d100's wide ranges take room, and at the app's Large text size.
    for (const { sky, size, words } of [
      { sky: 'messy', size: 'standard', words: '' },
      { sky: 'hundred', size: 'standard', words: '-d100' },
      { sky: 'messy', size: 'large', words: '-large' },
    ]) test(`Weather: no word breaks inside (${sky}, ${size} text)`, async ({ page }) => {
      await page.addInitScript((chosen) => localStorage.setItem('grimoire.textSize', chosen), size);
      await openScene(page, `&sky=${sky}`);
      const popUp = sheet(page, 'Weather');
      const storm = popUp.getByRole('radio', { name: /Thunderstorm/ });
      const table = popUp.locator('.book-tap-table');
      const [name, effect] = [table.locator('.option-row__name'), table.locator('.option-row__summary')];
      const heads = table.locator('.book-tap-head__die ~ span');
      const whole = async () => {
        await expect(name).toHaveCount(5);
        await expect(effect).toHaveCount(5);
        await expect(heads).toHaveText(['Weather', 'Effect']);
        for (const texts of [name, effect, heads]) expect(await brokenWords(texts)).toEqual([]);
        const [first, second] = [await box(heads.nth(0)), await box(heads.nth(1))];
        expect(first.x + first.width).toBeLessThan(second.x);
        expect(await heads.nth(0).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        for (let row = 0; row < 5; row += 1) {
          expect(Math.abs(first.x - (await box(name.nth(row))).x)).toBeLessThanOrEqual(2);
          expect(Math.abs(second.x - (await box(effect.nth(row))).x)).toBeLessThanOrEqual(2);
        }
        await clean(page);
      };

      await tile(page, /^Weather: Freezing fog/).click();
      await popUp.getByRole('button', { name: 'Change weather' }).click();
      await expect(storm).not.toBeChecked();
      await page.screenshot({ path: `test-results/layout-screens/gm-top-weather-long-word${words}-${width}-light.png` });
      await whole();

      await storm.click();
      await expect(popUp).toHaveCount(0);
      await tile(page, 'Weather: Thunderstorm').click();
      await popUp.getByRole('button', { name: 'Change weather' }).click();
      await expect(storm).toBeChecked();
      await page.screenshot({ path: `test-results/layout-screens/gm-top-weather-long-word-picked${words}-${width}-light.png` });
      await whole();
    });
  });
}
