// Rules for this campaign in the standard look (#2509; the drawing's sheets settings, optional and supplement, approved by
// Francis 2026-12-29), in a real browser on the layout page. Invented names only. Purposes, in plain words:
//   1. The page: the heading is the shared red 20 px one; every group stands in one raised tile with a thin line between
//      groups and none under the last; the names of the folds are ink; the space under the last row of an open group is
//      the space between its rows; the buttons under the tile fill the row, 56 px high, one width, one under another on
//      a phone; no older typeface is left, the campaign's name and the phone's bottom row included.
//   2. Each yes or no is a toggle at the right that a tap and the Space bar change, and it says its state.
//   3. Hour and Minute have − and + in one pill and can be typed; 23 goes on to 0; Set start time stands on their line on
//      a tablet and under them on a phone.
//   4. Each ⓘ stands directly after the words it explains.
//   5. Edit and Hide have one width; the same space stands above and below Add a field.
//   6. A supplement: its name is the red heading, its folds are ink, long names and 999 stay inside the tile.
//   7. The states that were not drawn have the same look: "Saved", a rule's choices, a field's form, hidden fields, the
//      reset question, Retire, the clock that has moved, a retired campaign.
//   8. New campaign's rules step has the same tiles (#2525; its own pictures: newCampaign2525).
//   Each at 1180 and 375 px, light and dark; Larger text too. Saves
//   `test-results/layout-screens/2509-<state>-<width>-<scheme>.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

const screenOf = (page: Page) => page.locator('.campaign-rules__screen');

async function openRules(page: Page, query = '', campaign = /The Drowned Marches/) {
  await page.goto(`/layout.html?as=gm${query}`);
  if (campaign.source.includes('Old Fen')) await page.getByText(/^Retired/).first().click();
  await page.getByRole('button', { name: campaign }).first().click();
  await openTab(page, 'Rules');
  await expect(screenOf(page).getByRole('heading', { name: 'Rules for this campaign', exact: true })).toBeVisible();
  // The group read last; the other campaigns have no fields, so no such group.
  await expect(page.getByRole('button', { name: campaign.source.includes('Drowned') ? /^Character fields/ : /^Table and players/ })).toBeVisible();
}

/** Opens a fold by its name's first words, if it is folded. */
async function open(page: Page, name: RegExp) {
  const fold = screenOf(page).getByRole('button', { name }).first();
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
}

/** Every check of a state, then its picture: the whole of Rules for this campaign, with no bar over it. */
async function check(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  // A fold's name is an h2 in ink by the drawing, and the look check takes any ink heading for a fault: those are measured
  // by their own test below, so that one rule is left out here. What is only a guess is left out too.
  const faults = (await lookFaults(page, '.campaign-rules__screen')) ?? [];
  expect(faults.filter((fault) => fault.sure && fault.rule !== 'heading not red')).toEqual([]);
  await picture(page, state, screenOf(page));
}

async function picture(page: Page, state: string, part: Locator) {
  const size = page.viewportSize()!;
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const height = await part.evaluate((el) => Math.ceil(el.getBoundingClientRect().bottom + scrollY) + 96);
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, height) });
  await page.evaluate(() => scrollTo(0, 0));
  const top = Math.max(0, await part.evaluate((el) => el.getBoundingClientRect().top + scrollY - 24));
  await page.screenshot({ path: `test-results/layout-screens/2509-${state}-${size.width}-${scheme}.png`, clip: { x: 0, y: top, width: size.width, height: height - 80 - top } });
  await page.setViewportSize(size);
}

/** A pop-up's picture: the screen as a person sees it, with its checks. */
async function popup(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.dialog').last()).toBeVisible();
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const old = await page.locator('.dialog').last().evaluate(oldFaces);
  expect(old).toEqual([]);
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  await page.screenshot({ path: `test-results/layout-screens/2509-${state}-${page.viewportSize()!.width}-${scheme}.png` });
}

/** The words under an element that are drawn in a typeface other than the two of the standard look. */
function oldFaces(root: Element): string[] {
  return [root, ...root.querySelectorAll('*')].flatMap((el) => {
    const own = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '');
    if (!own || el.getClientRects().length === 0 || el.closest('.visually-hidden')) return [];
    const face = getComputedStyle(el).fontFamily.split(',')[0]!.replaceAll('"', '');
    return /^(Bitter|Alegreya Sans SC)/.test(face) ? [] : [`${face}: ${el.textContent!.trim().slice(0, 40)}`];
  });
}

/** How far a part starts after the last word before it, and how level the two are. */
const afterWords = (info: Locator) =>
  info.evaluate((button) => {
    const line = button.closest('p, h2, h3, .campaign-rules__toggle-line, .start-line__heading') ?? button.parentElement!;
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let words: DOMRect | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (button.contains(node) || node.textContent!.trim() === '') continue;
      if (!(node.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      if (node.parentElement!.closest('.visually-hidden')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      words = [...range.getClientRects()].at(-1) ?? words;
    }
    const sign = (button.firstElementChild ?? button).getBoundingClientRect();
    return { gap: sign.left - words!.right, level: sign.top + sign.height / 2 - (words!.top + words!.height / 2) };
  });

for (const size of SIZES) {
  const phone = size.width < 700;
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`Rules for this campaign (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme });

      // Purpose 1.
      test('one tile, thin lines, a red heading over ink folds, buttons that fill the row', async ({ page }) => {
        await openRules(page);
        await check(page, 'folded');
        const m = await screenOf(page).evaluate((root) => {
          const box = (el: Element) => el.getBoundingClientRect();
          const red = getComputedStyle(document.documentElement).getPropertyValue('--book-label');
          const paint = (value: string) => {
            const probe = document.createElement('i');
            probe.style.color = value;
            root.append(probe);
            const color = getComputedStyle(probe).color;
            probe.remove();
            return color;
          };
          const tile = root.querySelector('.campaign-rules')!;
          const heading = root.querySelector('.section-heading')!;
          const foot = [...root.querySelectorAll('.campaign-rules__foot button')].map((b) => {
            const { left, right, top, bottom, width, height } = box(b);
            return { left, right, top, bottom, width, height };
          });
          return {
            tiles: root.querySelectorAll('.tile-surface').length,
            red: paint(red),
            ink: paint('var(--ink)'),
            heading: { color: getComputedStyle(heading).color, size: getComputedStyle(heading).fontSize, under: getComputedStyle(heading).borderBottomWidth },
            folds: [...root.querySelectorAll('.campaign-rules__name, .rule-group__title')].map((el) => getComputedStyle(el).color),
            lines: [...tile.children].map((el) => `${getComputedStyle(el).borderBottomStyle} ${getComputedStyle(el).borderBottomWidth}`),
            tile: { left: box(tile).left, right: box(tile).right, bottom: box(tile).bottom },
            foot,
          };
        });
        expect(m.tiles).toBe(1);
        expect(m.heading).toEqual({ color: m.red, size: '20px', under: '0px' });
        expect(new Set(m.folds)).toEqual(new Set([m.ink]));
        expect(m.lines.length).toBeGreaterThan(5);
        expect(new Set(m.lines.slice(0, -1))).toEqual(new Set(['solid 1px']));
        expect(m.lines.at(-1)).toMatch(/0px$/);
        expect(m.foot).toHaveLength(3);
        expect(m.foot[0]!.top - m.tile.bottom).toBeCloseTo(16, 0);
        for (const button of m.foot) {
          expect(button.height).toBeCloseTo(56, 0);
          expect(button.width).toBeCloseTo(m.foot[0]!.width, 0);
        }
        expect(m.foot[0]!.left).toBeCloseTo(m.tile.left, 0);
        expect(m.foot[2]!.right).toBeCloseTo(m.tile.right, 0);
        if (phone) expect(m.foot[1]!.top - m.foot[0]!.bottom).toBeCloseTo(8, 0);
        else expect(m.foot[1]!.left - m.foot[0]!.right).toBeCloseTo(8, 0);

        // No older typeface: the page, the top row and, on a phone, the head and the bottom row.
        const parts = ['.campaign-rules__screen', '.top-row', ...(phone ? ['.campaign-heading', '.section-nav'] : [])];
        for (const part of parts) {
          await expect(page.locator(part).first(), part).toBeVisible();
          expect(await page.locator(part).first().evaluate(oldFaces), part).toEqual([]);
        }
      });

      // Purpose 2, and "Saved" from purpose 7.
      test('a yes or no is a toggle at the right, by tap and by keyboard', async ({ page }) => {
        await openRules(page);
        await open(page, /^Characters/);
        await check(page, 'characters');
        await open(page, /^Table and players/);
        const rows = await page.locator('.campaign-rules__rule--toggle').evaluateAll((all) =>
          all.map((row) => ({ right: row.getBoundingClientRect().right - row.querySelector('[role="switch"]')!.getBoundingClientRect().right, height: row.getBoundingClientRect().height })),
        );
        expect(rows.length).toBe(phone ? 3 : 4);
        for (const row of rows) {
          expect(Math.abs(row.right)).toBeLessThanOrEqual(1);
          expect(row.height).toBeGreaterThanOrEqual(56);
        }
        await check(page, 'table');
        for (const name of ['Parties', 'Players can reorder marching order', "Show each other's HP"]) {
          const toggle = screenOf(page).getByRole('switch', { name, exact: true });
          await expect(toggle).toHaveAttribute('aria-checked', 'true');
          await toggle.click();
          await expect(toggle).toHaveAttribute('aria-checked', 'false');
          await expect(screenOf(page).locator('.quiet-saved')).toHaveText('Saved');
          await toggle.focus();
          await page.keyboard.press('Space');
          await expect(toggle).toHaveAttribute('aria-checked', 'true');
        }
        await screenOf(page).getByRole('switch', { name: 'Parties', exact: true }).click();
        await expect(screenOf(page).locator('.quiet-saved')).toHaveText('Saved');
        // The default as the toggle shows it, not "Yes" (#443; mockup december/60, frame 60-1).
        await expect(page.locator('.campaign-rules__rule--toggle').filter({ hasText: 'Parties' })).toContainText('Changed. Default: on');
        await check(page, 'saved');
      });

      // Purpose 3.
      test('the start time: − and + round the clock, typed, and its button', async ({ page }) => {
        await openRules(page);
        await open(page, /^Time and calendar/);
        await check(page, 'time');
        const [hour, minute] = [page.getByLabel('Hour', { exact: true }), page.getByLabel('Minute', { exact: true })];
        await hour.fill('23');
        // The first form: Dawn and dusk below it has hours too (#2271).
        await page.locator('.start-line').first().locator('.start-line__number').filter({ hasText: 'Hour' }).getByRole('button').last().click();
        await expect(hour).toHaveValue(/^0?0$/);
        await minute.fill('55');
        const boxes = await page.locator('.start-line').first().evaluate((line) => {
          const box = (el: Element) => el.getBoundingClientRect();
          return { line: { left: box(line).left, right: box(line).right }, numbers: [...line.querySelectorAll('.start-line__number')].map((el) => box(el).bottom), set: { top: box(line.querySelector('.start-line__set')!).top, left: box(line.querySelector('.start-line__set')!).left, right: box(line.querySelector('.start-line__set')!).right } };
        });
        expect(boxes.set.right).toBeCloseTo(boxes.line.right, 0);
        if (phone) {
          expect(boxes.set.top).toBeGreaterThanOrEqual(Math.max(...boxes.numbers) + 8);
          expect(boxes.set.left).toBeCloseTo(boxes.line.left, 0);
        } else expect(boxes.set.top).toBeLessThan(Math.min(...boxes.numbers));
        await page.getByRole('button', { name: 'Set start time' }).click();
        await expect(page.getByRole('button', { name: /^Time and calendar, Starts at 00:55/ })).toBeVisible();
      });

      // Purposes 4 and 5.
      test('each ⓘ directly after its words; Edit and Hide of one width; even space round Add a field', async ({ page }) => {
        await openRules(page);
        for (const [fold, about] of [[/^Time and calendar/, 'About Start time'], [/^Table and players/, 'About Parties'], [/^Character fields/, 'About character fields']] as const) {
          await open(page, fold);
          const at = await afterWords(screenOf(page).getByRole('button', { name: about }));
          expect(at.gap, about).toBeGreaterThanOrEqual(4);
          expect(at.gap, about).toBeLessThanOrEqual(12);
          expect(Math.abs(at.level), about).toBeLessThanOrEqual(3);
        }
        const m = await screenOf(page).locator('.fields').evaluate((fields) => {
          const box = (el: Element) => el.getBoundingClientRect();
          const rows = [...fields.querySelectorAll('.sortable__row')];
          const add = fields.querySelector('.fields__add-row button')!;
          return {
            widths: [...fields.querySelectorAll('.sortable__row button')].filter((b) => /^(Edit|Hide) /.test(b.getAttribute('aria-label') ?? '')).map((b) => Math.round(box(b).width)),
            above: box(add).top - box(rows.at(-1)!).bottom,
            below: box(fields.closest('.campaign-rules__group')!).bottom - box(add).bottom,
          };
        });
        expect(m.widths.length).toBeGreaterThan(5);
        expect(new Set(m.widths).size, m.widths.join(', ')).toBe(1);
        expect(m.above).toBeCloseTo(16, 0);
        expect(m.below).toBeCloseTo(m.above, 0);
        // Folded, the count follows a comma and no ⓘ stands there.
        await check(page, 'fields');
      });

      // Purposes 1 (even space) and 7 (a rule's choices).
      test('the packs’ optional rules: rows with thin lines and even space', async ({ page }) => {
        await openRules(page);
        await open(page, /^Optional rules: River Rules/);
        await check(page, 'optional');
        const rows = await screenOf(page).locator('.rule-group__rows').first().evaluate((list) => {
          const all = [...list.querySelectorAll('.rule-row')];
          return { lines: all.map((row) => parseFloat(getComputedStyle(row).borderBottomWidth)), pads: all.map((row) => [getComputedStyle(row).paddingTop, getComputedStyle(row).paddingBottom]) };
        });
        expect(rows.lines).toEqual([1, 1, 0]);
        for (const [above, below] of rows.pads) expect(above).toBe(below);
        // On a phone the comma after "Run by hand" goes; its words start a sentence.
        const comma = page.locator('.rule-row__manual-comma');
        if (phone) await expect(comma).toBeHidden();
        else await expect(comma).toBeVisible();
      });

      // Purpose 6.
      test('a supplement with long names and 999', async ({ page }) => {
        await openRules(page, '&supplement=1');
        const group = page.getByRole('region', { name: /^The Reed Zine, issues 1 to 7/ });
        for (const name of [/^Optional rules, 9/, /^Characters, 5/, /^Magic/, /^Fights/]) {
          const fold = group.getByRole('button', { name }).first();
          if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
        }
        const colors = await group.evaluate((root) => {
          const title = root.querySelector('.supplement__head .section-heading')!;
          return { title: getComputedStyle(title).color, size: getComputedStyle(title).fontSize, heading: getComputedStyle(document.querySelector('.campaign-rules__screen .section-heading')!).color };
        });
        expect(colors.title).toBe(colors.heading);
        expect(colors.size).toBe('20px');
        await check(page, 'supplement');
        // A pick-one's pop-up.
        await group.getByRole('button', { name: /0 of 5 allowed/ }).click();
        await popup(page, 'choices');
        // Allow all and Allow none: one width (the look check by a helper found 158 and 168 px).
        const [all, none] = [await page.getByRole('button', { name: /^Allow all/ }).boundingBox(), await page.getByRole('button', { name: 'Allow none' }).boundingBox()];
        expect(Math.abs(all!.width - none!.width)).toBeLessThanOrEqual(1);
      });

      // Purpose: a rule with more choices than a row holds opens them in a pop-up, each a raised tile 56 px or more, the
      // picked one flat on the wash.
      test('a rule’s choices in their pop-up', async ({ page }) => {
        await openRules(page, '&fivechoices=1');
        await open(page, /^Optional rules: River Rules/);
        await screenOf(page).getByRole('button', { name: /How rests are counted/ }).first().click();
        const tiles = page.locator('.dialog .rule-sheet__choice');
        await expect(tiles).toHaveCount(5);
        await popup(page, 'rule-choices');
        const looks = await tiles.evaluateAll((all) => all.map((el) => ({ picked: el.getAttribute('aria-pressed') === 'true', raised: getComputedStyle(el).boxShadow !== 'none', height: el.getBoundingClientRect().height })));
        for (const tile of looks) {
          expect(tile.raised).toBe(!tile.picked);
          expect(tile.height).toBeGreaterThanOrEqual(56);
        }
      });

      // Purpose 7.
      test('a field’s form, the hidden fields, the reset question and Retire', async ({ page }) => {
        await openRules(page);
        await open(page, /^Character fields/);
        await page.getByRole('button', { name: 'Edit Path' }).click();
        await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
        await check(page, 'field-form');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.getByRole('button', { name: 'Hide Oath' }).click();
        await page.getByRole('button', { name: /^Hidden fields/ }).click();
        await expect(page.getByRole('button', { name: 'Show Oath' })).toBeVisible();
        await check(page, 'fields-hidden');
        await page.getByRole('button', { name: 'Retire campaign' }).click();
        const [cancel, retire] = [await page.getByRole('button', { name: 'Cancel' }).boundingBox(), await page.getByRole('button', { name: 'Retire', exact: true }).boundingBox()];
        // The main button on the right, one width.
        expect(retire!.x).toBeGreaterThan(cancel!.x);
        expect(retire!.width).toBeCloseTo(cancel!.width, 0);
        await check(page, 'retire');
        await page.getByRole('button', { name: 'Cancel' }).click();
        await page.getByRole('button', { name: "Reset to the books' defaults" }).click();
        await popup(page, 'reset');
      });

      test('the clock has moved, and a retired campaign', async ({ page }) => {
        await openRules(page, '', /The Weary Causeway/);
        await open(page, /^Time and calendar/);
        await expect(page.getByText(/^The first day started at/)).toBeVisible();
        await check(page, 'time-moved');
        await openRules(page, '', /The Old Fen Road/);
        await open(page, /^Characters/);
        await check(page, 'retired');
      });

      // Purpose: a setting with a calendar has Calendar start under Start time in the same look, and a day past the
      // month's end says why; the space over the line between the two is even; where the clock can't be read, an error band
      // says so.
      test('Calendar start, a clock and fields that can’t be read, and no fields yet', async ({ page }) => {
        // Four openings of the app and five checks: over 30 s on a slow machine of GitHub's.
        test.setTimeout(60_000);
        await openRules(page, '&date=1', /The Reckoning Mere/);
        await open(page, /^Time and calendar/);
        const day = page.getByLabel('Day', { exact: true });
        await expect(day).toBeVisible();
        await check(page, 'calendar');
        const over = await screenOf(page).evaluate((root) => root.querySelector('.start-line__heading--next')!.getBoundingClientRect().top - root.querySelector('.start-line__set')!.getBoundingClientRect().bottom);
        expect(Math.round(over)).toBeGreaterThanOrEqual(15);
        await day.fill('999');
        await page.getByRole('button', { name: 'Set the date' }).click();
        await expect(screenOf(page).getByRole('alert')).toBeVisible();
        await check(page, 'calendar-error');
        await openRules(page, '&unread=clock');
        await open(page, /^Time and calendar/);
        await expect(screenOf(page).getByRole('alert')).toHaveText(/^Couldn't read the clock/);
        await check(page, 'unread');
        // A campaign with no setting rules shows Character fields before it has one: none yet, and a list that can't be read.
        await openRules(page, '', /The Reedmouth Delve/);
        await open(page, /^Character fields/);
        await expect(page.getByText('No fields yet.')).toBeVisible();
        await check(page, 'fields-empty');
        await openRules(page, '&unread=fields', /The Reedmouth Delve/);
        await open(page, /^Character fields/);
        const band = await screenOf(page).getByRole('alert').boundingBox();
        const again = await page.getByRole('button', { name: 'Try again' }).boundingBox();
        expect(again!.y - band!.y - band!.height).toBeGreaterThanOrEqual(8);
        await check(page, 'fields-unread');
      });
    });
  }

  test.describe(`Rules for this campaign in Larger text (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    test('nothing is cut and nothing scrolls sideways', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await openRules(page, '&supplement=1');
      for (const fold of [/^Time and calendar/, /^Optional rules: River Rules/, /^Character fields/]) {
        await open(page, fold);
        const cut = await screenOf(page).locator('button').evaluateAll((buttons) => buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
        expect(cut).toEqual([]);
        await check(page, `larger-${String(fold).replace(/[^A-Za-z]/g, '').toLowerCase()}`);
      }
    });

    // Purpose 8.
    test('New campaign has the same tiles', async ({ page }) => {
      await page.goto('/layout.html?as=gm&supplement=1');
      await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
      await page.getByLabel('Campaign name').fill('The Lantern Road');
      await page.getByRole('button', { name: 'Next: setting rules' }).click();
      await page.getByRole('checkbox', { name: 'Pick River Rules' }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await expect(page.getByRole('switch', { name: 'Lanterns need oil' })).toBeVisible();
      await expect(page.locator('.campaign-rules--tile').filter({ has: page.getByRole('switch', { name: 'Lanterns need oil' }) })).toHaveCount(1);
    });
  });
}
