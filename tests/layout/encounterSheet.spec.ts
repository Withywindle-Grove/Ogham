// The Encounter tile's sheet on the GM's Scene (scene-build SB7, #1678; page 97, frames 97-G11, 97-G12 and 97-G45, approved
// by Francis 2026-12-21, 97-H6 for the phone), in a real browser on the layout page's invented wreck and harbour
// (`&check=table`: the harbour's own check, 1 in 6 on every move, on "Harbour encounters"). What it checks, in plain words:
//   1. Table: the switch on the ✕'s line, its three words whole on one line, no title drawn; the chance beside its die over
//      the table; a row that leads on opens its table, with Back.
//   2. Location: a box each for who is here, picked one or more; Start encounter the one accent; it opens the run: its
//      four sheets as drawn (97-G14 to 97-G17), and Reaction modifiers (97-G18) over the last, which closes alone.
//   3. Ad-hoc: under construction.
//   4. The same width whichever tab is open, the wide pop-up's (#2358); off the phone in the middle, on it from the foot and 90 % high at most.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem; at 1180, 1024,
//      820, 1440 and 375 px, light and dark.
//   6. A table of 20 rows (`&check=resolved`, #2368): its title and its own line over the rows, the rows' numbers bold, the
//      creature the book prints in bold in bold; the two resolved rows, and no other, grey, with their words
//      struck through and their numbers not (Francis, 2026-12-29); the same in the pop-up "Change" opens.
//   7. A place in two regions (`&check=regions`, `regions-long`, `regions-lost`; #2434): both tables to pick from, none
//      picked; a second table that no pack has is named.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
] as const;

/** The wide pop-up's width, the app's own (`--popup-width-max`; #2358). */
const WIDE = 720;

async function openTile(page: Page, check: string) {
  await page.goto(`/layout.html?as=gm&placePage=wreck&details=1&session=running&check=${check}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.getByRole('button', { name: 'Encounter', exact: true }).click();
  return page.getByRole('dialog', { name: 'Encounter' });
}

async function openSheet(page: Page, check = 'table') {
  const sheet = await openTile(page, check);
  await expect(sheet.getByRole('radio', { name: /Two tide crabs/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** The wreck lies in two regions (#2434); the place's pack is read after the page, so the second table may come late. */
async function openRegions(page: Page, check: 'regions' | 'regions-long' | 'regions-lost' | 'regions-unread') {
  const sheet = await openTile(page, check);
  const line = { 'regions-lost': /Not in your setting rules/, 'regions-unread': UNREAD } as Record<string, RegExp | string>;
  await expect(line[check] ? sheet.getByText(line[check]) : sheet.getByRole('group', { name: 'Which table' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}
const UNREAD = 'Couldn’t read this place in your setting rules. It may have a second table.';

/** Takes a turn, so the wandering check falls due, and taps its Hit in Notices: the full list of tables. */
async function hitList(page: Page) {
  await page.getByRole('button', { name: 'Next turn', exact: true }).click();
  await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
  await page.getByRole('button', { name: /^Hit, Wandering beasts/ }).click();
  return page.getByRole('dialog', { name: 'Wandering beasts, Hit' });
}

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const { width, height } of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The Encounter tile's sheet (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purposes 1, 3, 4 and 5 (97-G11, 97-G45, 97-H6).
      test('Table, a table it leads to, and Ad-hoc', async ({ page }) => {
        const sheet = await openSheet(page);
        const shot = (name: string) => page.screenshot({ path: `test-results/layout-screens/${name}-${width}-${scheme}.png` });
        await expect(sheet.getByText('1 in 6, on every move.')).toBeVisible();
        await expect(sheet.getByRole('heading', { name: 'Encounter', exact: true })).toHaveCount(0);
        const top = await sheet.evaluate((card) => {
          const box = (el: Element) => el.getBoundingClientRect();
          const tabs = [...card.querySelectorAll('.dialog__head .button-row > button')];
          const words = (el: Element) => {
            const range = document.createRange();
            range.selectNodeContents([...el.childNodes].at(-1)!);
            return [...range.getClientRects()];
          };
          const close = box(card.querySelector('.dialog__head [aria-label="Close"]')!);
          const whole = box(card);
          return {
            tabs: tabs.map((t) => ({ top: box(t).top, height: box(t).height, width: box(t).width, lines: words(t).length, inside: words(t).every((r) => r.right <= box(t).right && r.left >= box(t).left) })),
            close: { top: close.top, height: close.height, width: close.width, left: close.left },
            lastRight: box(tabs.at(-1)!).right,
            card: { left: whole.left, right: whole.right, bottom: whole.bottom, width: whole.width, height: whole.height },
          };
        });
        expect(top.tabs).toHaveLength(3);
        for (const t of top.tabs) {
          expect(t.lines).toBe(1);
          expect(t.inside).toBe(true);
          expect(t.height).toBeGreaterThanOrEqual(43.5);
          // One line with the ✕: each tab by the length of its words, since equal thirds cut "Location" (#2322).
          expect(t.width).toBeGreaterThanOrEqual(44);
          expect(Math.abs(t.top + t.height / 2 - (top.close.top + top.close.height / 2))).toBeLessThan(4);
        }
        expect(top.close.width).toBeGreaterThanOrEqual(43.5);
        expect(top.close.left).toBeGreaterThanOrEqual(top.lastRight);
        if (width === 375) {
          expect(Math.round(top.card.width)).toBe(375);
          expect(Math.round(top.card.bottom)).toBe(height);
          expect(top.card.height).toBeLessThanOrEqual(height * 0.9 + 1);
        } else {
          expect(Math.round(top.card.width)).toBe(WIDE);
          expect(Math.abs(top.card.left + top.card.right - width)).toBeLessThan(2);
        }
        await shot(width === 375 ? '97-H6-table' : '97-G11-table');
        await clean(page);
        await sheet.getByRole('radio', { name: /Something on the water/ }).click();
        await expect(sheet.getByRole('radio', { name: /Bog lurkers/ })).toBeVisible();
        await shot('97-G11-leads-to');
        await clean(page);
        await sheet.getByRole('button', { name: 'Back' }).click();
        await expect(sheet.getByRole('radio', { name: /Two tide crabs/ })).toBeVisible();
        await sheet.getByRole('button', { name: 'Ad-hoc' }).click();
        await expect(sheet.getByText('Under construction')).toBeVisible();
        expect(Math.round((await sheet.boundingBox())!.width)).toBe(Math.round(top.card.width));
        await shot('97-G45-ad-hoc');
        await clean(page);
      });

      // Purposes 5 and 6 (#2368).
      test('the book’s marks, and the rows resolved', async ({ page }) => {
        const sheet = await openSheet(page, 'resolved');
        await expect(sheet.getByRole('radio')).toHaveCount(19);
        await expect(sheet.getByRole('radio', { name: /, resolved$/ })).toHaveCount(2);
        const drawn = await sheet.evaluate((card) => {
          const lead = card.querySelector('.table-rows__lead')!.getBoundingClientRect();
          return {
            order: [card.querySelector('.place-table-head')!.getBoundingClientRect().bottom <= lead.top, lead.bottom <= card.querySelector('.table-sheet__rows')!.getBoundingClientRect().top],
            rows: [...card.querySelectorAll('.option-row')].map((row) => {
              const words = row.querySelector('.option-row__name')!;
              const range = row.querySelector('.option-row__range')!;
              return {
                range: range.textContent,
                weight: getComputedStyle(range).fontWeight,
                struck: [range, words].map((el) => getComputedStyle(el).textDecorationLine).join(' '),
                sameGrey: getComputedStyle(words).color === getComputedStyle(range).color && getComputedStyle(words).color !== getComputedStyle(card).color,
                line: getComputedStyle(row).borderBottomStyle,
                bold: [...words.querySelectorAll('b')].map((b) => [b.textContent, Number(getComputedStyle(b).fontWeight) >= 700]),
              };
            }),
          };
        });
        expect(drawn.order).toEqual([true, true]);
        expect(drawn.rows.map((r) => r.weight)).toEqual(drawn.rows.map(() => '700'));
        expect(drawn.rows.filter((r) => r.struck === 'none line-through' && r.sameGrey).map((r) => r.range)).toEqual(['4', '11–12']);
        expect(drawn.rows.filter((r) => r.struck === 'none none' && !r.sameGrey)).toHaveLength(17);
        expect(drawn.rows.flatMap((r) => r.bold)).toEqual([['Two tide crabs', true], ['Bog lurkers', true]]);
        await page.screenshot({ path: `test-results/layout-screens/2368-table-marks-${width}-${scheme}.png` });
        await sheet.getByRole('radio', { name: /Bog lurkers under the jetty/ }).scrollIntoViewIfNeeded();
        await page.screenshot({ path: `test-results/layout-screens/2368-table-marks-down-${width}-${scheme}.png` });
        await clean(page);
      });

      // Purposes 5 and 6 (#2368): the encounter waiting (row 7) opens the same table by "Change", in the book's face.
      test('the rows resolved in the pop-up "Change" opens', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=wreck&details=1&session=running&check=resolved');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.locator('.place-page__name')).toBeVisible();
        await page.getByRole('button', { name: /^Change/ }).first().click();
        const popUp = page.getByRole('dialog', { name: 'Harbour encounters' });
        await expect(popUp.getByRole('radio', { name: /, resolved$/ })).toHaveCount(2);
        await expect(popUp.getByRole('radio', { name: /1d4 smugglers/ })).toHaveAttribute('aria-checked', 'true');
        const struck = await popUp.evaluate((card) =>
          [...card.querySelectorAll('.option-row--resolved')].map((row) => ['.option-row__range', '.option-row__name'].map((part) => getComputedStyle(row.querySelector(part)!).textDecorationLine)),
        );
        expect(struck).toEqual([['none', 'line-through'], ['none', 'line-through']]);
        const faces = await popUp.evaluate((card) => [...card.querySelectorAll('.table-rows__lead, .roll-row, .option-row__name')].map((el) => getComputedStyle(el).fontFamily.split(',')[0]!.replace(/["']/g, '')));
        expect([...new Set(faces)]).toEqual(['Bitter']);
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ path: `test-results/layout-screens/2368-change-${width}-${scheme}.png` });
        await clean(page);
      });

      // Purposes 5 and 7 (#2434): both tables whole in the row of choices, none looking picked, and no row of a table until
      // one is picked; with long names too. A test for each: a device keeps the first pack it read.
      for (const [check, name] of [['regions', 'Hill beasts'], ['regions-long', 'Beasts of the Hill Country above Saltwick Quay']] as const) {
        test(`a place in two regions: ${check}`, async ({ page }) => {
          const sheet = await openRegions(page, check);
          const choices = sheet.getByRole('group', { name: 'Which table' }).getByRole('button');
          await expect(choices).toHaveCount(2);
          await expect(choices.nth(1)).toHaveText(name);
          expect(await choices.evaluateAll((all) => all.map((b) => [b.getAttribute('aria-pressed'), b.scrollWidth <= b.clientWidth + 1]))).toEqual([['false', true], ['false', true]]);
          await expect(sheet.getByRole('radio')).toHaveCount(0);
          await page.screenshot({ path: `test-results/layout-screens/2434-${check}-${width}-${scheme}.png` });
          await clean(page);
          await choices.nth(1).click();
          await expect(sheet.getByRole('radio', { name: /A lean grey dog/ })).toBeVisible();
          await page.screenshot({ path: `test-results/layout-screens/2434-${check}-picked-${width}-${scheme}.png` });
          await clean(page);
        });
      }

      // Purpose 7 (#2434): a second table that no pack has is named, and the first region's table is open under the line.
      test('a place in two regions, the second table in no pack', async ({ page }) => {
        const sheet = await openRegions(page, 'regions-lost');
        await expect(sheet.getByText('Not in your setting rules: hill-beasts. Read it from your book.')).toBeVisible();
        await expect(sheet.getByRole('radio', { name: /Two tide crabs/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/2434-regions-lost-${width}-${scheme}.png` });
        await clean(page);
      });

      // Purpose 7 (#2434): the list that a Hit opens has both regions' tables, each "this region", and neither is likely.
      test('a place in two regions: the list after a Hit', async ({ page }) => {
        await (await openRegions(page, 'regions')).getByRole('button', { name: /^Close/ }).click();
        const list = await hitList(page);
        await expect(list.getByRole('button', { name: /^Marsh beasts, this region/ })).toBeVisible();
        await expect(list.getByRole('button', { name: /^Hill beasts, this region/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/2434-regions-hit-${width}-${scheme}.png` });
        await clean(page);
      });

      // Purpose 7 (#2434): a place that couldn't be read says that a second table may be missing, on the sheet and the list.
      test('a place in two regions that could not be read', async ({ page }) => {
        const sheet = await openRegions(page, 'regions-unread');
        await expect(sheet.getByRole('radio', { name: /Two tide crabs/ })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/2434-regions-unread-${width}-${scheme}.png` });
        await clean(page);
        await sheet.getByRole('button', { name: /^Close/ }).click();
        const list = await hitList(page);
        await expect(list.getByText(UNREAD)).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/2434-regions-unread-hit-${width}-${scheme}.png` });
        await clean(page);
      });

      // Purposes 2, 4 and 5 (97-G12; CLAUDE.md, a pop-up opened from inside a sheet keeps its own form).
      test('Location: pick, Start encounter, then the run', async ({ page }) => {
        const sheet = await openSheet(page);
        await sheet.getByRole('button', { name: 'Location' }).click();
        const boxes = sheet.getByRole('checkbox');
        await expect(boxes).toHaveCount(4);
        await boxes.nth(0).click();
        await boxes.nth(3).click();
        await expect(sheet.getByRole('checkbox', { checked: true })).toHaveCount(2);
        await expect(sheet.locator('.button-primary')).toHaveText(['Start encounter']);
        const card = (await sheet.boundingBox())!;
        expect(Math.round(card.width)).toBe(width === 375 ? 375 : WIDE);
        expect(card.height).toBeLessThanOrEqual(height * 0.9 + 1);
        await page.screenshot({ path: `test-results/layout-screens/97-G12-location-${width}-${scheme}.png` });
        await clean(page);
        await sheet.getByRole('button', { name: 'Start encounter' }).click();
        const run = page.getByRole('dialog', { name: 'Surprise' });
        await expect(run).toBeVisible();
        await expect(sheet).toHaveCount(0);
        await clean(page);
        await run.getByRole('button', { name: 'Close' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });

      // Purpose (108-3, 108-3b; #2693): two groups of one creature have their notes after the name, in the look of "Old Harl
      // – a ferryman"; a long note goes on to a second line on a phone, and no row is cut. A creature with words of its own
      // keeps them, after the note.
      for (const [notes, day, night] of [
        ['1', 'by day', 'at night'],
        ['long', 'by day, under the jetty', 'at night, in the flooded hold when the tide is out'],
        ['said', 'by day – A long grey fish with teeth like needles.', 'at night – A long grey fish with teeth like needles.'],
      ] as const) {
        test(`Location: two groups of one creature, notes ${notes}`, async ({ page }) => {
          await page.goto(`/layout.html?as=gm&placePage=wreck&details=1&session=running&ownHp=1&groupNotes=${notes}`);
          await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
          await expect(page.locator('.place-page__name')).toBeVisible();
          await expect(page.getByText('Opening…')).toHaveCount(0);
          await page.getByRole('button', { name: 'Encounter', exact: true }).click();
          const sheet = page.getByRole('dialog', { name: 'Encounter' });
          await sheet.getByRole('button', { name: 'Location' }).click();
          const eels = sheet.getByRole('checkbox', { name: /^Eel/ });
          await expect(eels).toHaveCount(2);
          await expect(eels.locator('> span:first-child')).toHaveText([`Eel ×2 – ${day}`, `Eel ×2 – ${night}`]);
          const look = (name: RegExp) => sheet.getByRole('checkbox', { name }).last().locator('em').first().evaluate((el) => (({ fontStyle, fontSize, fontFamily, color }) => [fontStyle, fontSize, fontFamily, color])(getComputedStyle(el)));
          expect(await look(/^Eel/)).toEqual(await look(/^Old Harl/));
          await eels.nth(1).click();
          await page.evaluate(() => document.fonts.ready);
          expect(await sheet.getByRole('checkbox').evaluateAll((all) => all.every((el) => el.scrollWidth <= el.clientWidth + 1))).toBe(true);
          if (notes === 'long' && width === 375) {
            const [name, short] = await Promise.all([eels.nth(1), eels.nth(0)].map((row) => row.locator('> span:first-child').evaluate((el) => el.getBoundingClientRect().height)));
            expect(name!).toBeGreaterThan(short! * 1.5);
          }
          await page.screenshot({ path: `test-results/layout-screens/${notes === 'long' ? '108-3b' : '108-3'}-two-groups-${notes}-${width}-${scheme}.png` });
          await clean(page);
        });
      }

      // Purposes 2 and 5 (97-G14 to 97-G18): the run on the app's own screen, each sheet pictured from the pack's words, to
      // the modifiers' pop-up over the last one, which closes alone.
      test('the run, sheet by sheet', async ({ page }) => {
        const shot = (name: string) => page.screenshot({ path: `test-results/layout-screens/${name}-${width}-${scheme}.png` });
        const sheet = await openSheet(page);
        await sheet.getByRole('button', { name: 'Location' }).click();
        await sheet.getByRole('checkbox').first().click();
        await sheet.getByRole('button', { name: 'Start encounter' }).click();
        const at = (name: string) => page.getByRole('dialog', { name, exact: true });
        await expect(at('Surprise').getByText(/1d10/)).toBeVisible();
        await shot('97-G14-surprise');
        await clean(page);
        await at('Surprise').getByRole('button', { name: 'Neither' }).click();
        await expect(at('Encounter distance').getByText('If surprised')).toBeVisible();
        await shot('97-G15-distance');
        await clean(page);
        await at('Encounter distance').getByRole('button', { name: 'Set distance' }).click();
        await expect(at('Initiative').getByText('Both sides act at once.')).toBeVisible();
        await shot('97-G16-initiative');
        await clean(page);
        await at('Initiative').getByRole('button', { name: 'Tie' }).click();
        await expect(at('Reaction').getByText('Modifier (Highest)')).toBeVisible();
        await shot('97-G17-reaction');
        await clean(page);
        await at('Reaction').getByRole('button', { name: /^Modifier \(Caller\)/ }).click();
        await expect(at('Reaction modifiers').getByText(/^A gift offered/)).toBeVisible();
        await shot('97-G18-modifiers');
        await clean(page);
        await page.keyboard.press('Escape');
        await expect(at('Reaction modifiers')).toHaveCount(0);
        await expect(at('Reaction')).toBeVisible();
      });
    });
  }
}
