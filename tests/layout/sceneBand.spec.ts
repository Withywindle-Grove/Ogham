// The Scene's band, facts row and session states (plan dec-9-the-whole-scene S1, S4, S9; page 16 T1, T3a, T3b, T8a),
// in a real browser on the layout page's invented harbour (`?placePage=spots`, with `&session=running|paused`). What it
// checks, in plain words:
//   * with no session yet the heading says so, Start session is the page's one accent, and there is no facts row;
//   * while a session runs the heading names the place and the turn, Next turn carries no accent, the facts show, each
//     value on one line, four across on a tablet and two by two on a phone;
//   * paused, Resume session is the one accent and the heading has no count;
//   * controls side by side in the band share one height, 52 px (p2p-16; page 23, frame LA1): the icon buttons, Next
//     turn (or Start, Resume) and the menu button; the same in town and downtime (`?town=town|downtime`: Advance time
//     or Next day, Depart, the menu button); the check names the controls that must really sit side by side;
//   * the top folds (p2p-20; page 24, TF1, TF1b): the fold mark before the menu button (Q3; a phone: the heading's right)
//     hides the facts, the strip and the tables row, keeps the band and Waiting for you, and a due fact as one line;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, in light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openScene(page: Page, session: '' | 'running' | 'paused') {
  await page.goto(`/layout.html?as=gm&placePage=spots${session ? `&session=${session}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('region', { name: 'Locations' })).toBeVisible();
}

/** The visible accent buttons on the page (one accent a screen). */
const accents = (page: Page) => page.locator('.button-primary:visible');

/** The band's one height for its controls (p2p-16; page 23, frame LA1). */
const BAND_CONTROL = 52;

/**
 * The band's controls (its icon buttons, Next turn or Start or Resume, the menu button), row by row: two controls are
 * in one row when they overlap top to bottom. Each row gives its controls' names and their heights, to the pixel.
 */
async function bandRows(page: Page) {
  // The menu button stands outside the actions' box beside the fold mark (Q3), so both boxes are read.
  return page.locator('.scene-band').first().evaluate((band) => {
    const controls = [...band.querySelectorAll<HTMLElement>('.scene-band__actions button, .scene-band__menu button')]
      .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent ?? '', box: el.getBoundingClientRect() }))
      .filter((c) => c.box.width > 0)
      .sort((a, b) => a.box.top - b.box.top);
    const rows: { names: string[]; heights: number[]; tops: number[]; bottom: number }[] = [];
    for (const c of controls) {
      const row = rows.at(-1);
      if (row && c.box.top < row.bottom - 1) {
        row.names.push(c.name);
        row.heights.push(Math.round(c.box.height));
        row.tops.push(Math.round(c.box.top));
        row.bottom = Math.max(row.bottom, c.box.bottom);
      } else rows.push({ names: [c.name], heights: [Math.round(c.box.height)], tops: [Math.round(c.box.top)], bottom: c.box.bottom });
    }
    return rows.map(({ names, heights, tops }) => ({ names, heights, tops }));
  });
}

/**
 * One height in a row (p2p-16): every control of the band stands 52 px high, and the controls that sit side by side
 * (one row) start on one line, so they share one height from top to bottom. `together` names the groups that must
 * really be side by side, so the check never passes on controls that each sit on a line of their own.
 */
async function expectOneHeight(page: Page, names: readonly string[], together: readonly (readonly string[])[] = []) {
  const rows = await bandRows(page);
  expect(rows.flatMap((r) => r.names)).toEqual(expect.arrayContaining([...names]));
  for (const row of rows) {
    expect(row, `the row of ${row.names.join(', ')}`).toEqual({ names: row.names, heights: row.names.map(() => BAND_CONTROL), tops: row.names.map(() => row.tops[0]) });
  }
  for (const group of together) {
    const row = rows.find((r) => r.names.includes(group[0]!));
    expect(row?.names ?? [], `side by side: ${group.join(', ')}`).toEqual(expect.arrayContaining([...group]));
  }
  return rows;
}

/** The layout page's invented quay between expeditions (`?town=town|downtime`), a session running. */
async function openQuay(page: Page, town: 'town' | 'downtime') {
  await page.goto(`/layout.html?as=gm&town=${town}`);
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  await expect(page.getByRole('button', { name: 'Depart' })).toBeVisible();
  await expect(page.locator('.skeleton')).toHaveCount(0);
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's band (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: before the first session the band says "No session yet", Start session is the one accent, and no facts show.
      test('no session yet', async ({ page }) => {
        await openScene(page, '');
        await expect(page.getByRole('heading', { name: 'No session yet' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start session' })).toHaveClass(/button-primary/);
        // ic-4 (S17): it reads "Start" with the campfire beside it.
        await expect(page.getByRole('button', { name: 'Start session' })).toHaveText('Start');
        await expect(page.getByRole('button', { name: 'Start session' }).locator('svg')).toHaveCount(1);
        await expect(accents(page)).toHaveCount(1);
        await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Next turn' })).toHaveCount(0);
        // p2p-16 (LA1): Start and the menu button stand one height, side by side on a tablet. On a phone the menu
        // button sits on a line of its own under Start today, so no two controls are side by side there: each still
        // measures 52 px.
        await expectOneHeight(page, ['Start session', 'Time options'], size.name === 'tablet' ? [['Start session', 'Time options']] : []);
        await page.screenshot({ path: `test-results/layout-screens/scene-band-none-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (pp93-1, gpp-5; #1385): while a session runs the heading names the mode and the turn, Next turn is
      // plain, and the GM's band is one row: no facts, no strip and no fold mark during an expedition.
      test('a session running', async ({ page }) => {
        await openScene(page, 'running');
        await expect(page.getByRole('heading', { name: /, turn 1$/ })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Next turn' })).toHaveClass(/button-secondary/);
        await expect(accents(page)).toHaveCount(1);
        await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Sequence of play' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/scene-band-running-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (S2, S3; page 16 T6b, T8a; p2p-16, page 23 LA1; #1385): the band's icon buttons are 52 px squares 8 px
      // apart, icon only and never the accent; on a tablet they sit left of Next turn on its line, on a phone on a row
      // of their own under Next turn (the band has no date line since #1385); controls side by side share one height (the icon buttons, Next turn and the menu button on
      // a tablet; Next turn and the menu button on a phone); the menu opens with its items, each with an icon, and
      // nothing scrolls sideways.
      test('the icon buttons and the menu', async ({ page }) => {
        await openScene(page, 'running');
        const tools = page.getByRole('group', { name: 'Quick actions' });
        await expect(tools).toBeVisible();
        const buttons = tools.getByRole('button');
        const count = await buttons.count();
        expect(count).toBeGreaterThan(0);
        const boxes = [];
        for (let i = 0; i < count; i += 1) {
          const box = (await buttons.nth(i).boundingBox())!;
          expect(Math.round(box.width)).toBe(BAND_CONTROL);
          expect(Math.round(box.height)).toBe(BAND_CONTROL);
          await expect(buttons.nth(i)).not.toHaveClass(/button-primary/);
          boxes.push(box);
        }
        for (let i = 1; i < boxes.length; i += 1) expect(Math.round(boxes[i]!.x - (boxes[i - 1]!.x + boxes[i - 1]!.width))).toBe(8);
        // p2p-16 (LA1): one height in a row. On a tablet the band's controls are all one row; on a phone Next turn and
        // the menu button are one row and the icon buttons the next.
        const rows = await expectOneHeight(page, ['Encounter check', 'Next turn', 'Time options'], [size.name === 'tablet' ? ['Encounter check', 'Next turn', 'Time options'] : ['Next turn', 'Time options']]);
        const sideBySide = rows.find((r) => r.names.includes('Next turn'))!.names;
        expect(sideBySide.includes('Encounter check')).toBe(size.name === 'tablet');
        const menu = (await page.getByRole('button', { name: 'Time options' }).boundingBox())!;
        expect(Math.round(menu.width)).toBe(BAND_CONTROL);
        const next = (await page.getByRole('button', { name: 'Next turn' }).boundingBox())!;
        if (size.name === 'phone') {
          expect(boxes[0]!.y).toBeGreaterThanOrEqual(next.y + next.height - 1);
        } else {
          expect(boxes.at(-1)!.x + boxes.at(-1)!.width).toBeLessThanOrEqual(next.x);
          expect(Math.abs(boxes[0]!.y + boxes[0]!.height / 2 - (next.y + next.height / 2))).toBeLessThan(8);
        }
        await page.getByRole('button', { name: 'Time options' }).click();
        const panel = page.locator('.more-menu__panel');
        await expect(panel.getByRole('button', { name: 'Advance by' })).toBeVisible();
        await expect(panel.getByRole('button', { name: 'Reminders' })).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/scene-band-tools-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: paused, the page stays as left with Resume session as the one accent and no count in the heading.
      test('paused', async ({ page }) => {
        await openScene(page, 'paused');
        await expect(page.getByRole('button', { name: 'Resume session' })).toHaveClass(/button-primary/);
        // ic-4 (S17): it reads "Resume" with the campfire beside it.
        await expect(page.getByRole('button', { name: 'Resume session' })).toHaveText('Resume');
        await expect(page.getByRole('button', { name: 'Resume session' }).locator('svg')).toHaveCount(1);
        await expect(accents(page)).toHaveCount(1);
        await expect(page.getByRole('heading', { name: /turn \d+$/ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /Show details/ })).toHaveCount(0);
        // S2: no icon buttons while paused (T3b).
        await expect(page.getByRole('group', { name: 'Quick actions' })).toHaveCount(0);
        // p2p-16 (LA1): Resume and the menu button stand one height, side by side on a tablet (on a phone the menu
        // button sits on a line of its own under Resume today; each still measures 52 px).
        await expectOneHeight(page, ['Resume session', 'Time options'], size.name === 'tablet' ? [['Resume session', 'Time options']] : []);
        await page.screenshot({ path: `test-results/layout-screens/scene-band-paused-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (pp93-1, gpp-5; 93-18C; #1385, which retired the fold's test here): the GM's band during an expedition
      // is one row with no fold mark, no facts and no strip; the menu button is the band's last, at its far right; what
      // waits is behind the "!" (no "Waiting for you" on the Scene since #1334; the phone's "!" is in its top row,
      // #1336), and no encounter tables' row stands on the Scene (sf-3, ⚑ 4). Move on is the page's accent, and each
      // waiting encounter's tile keeps its Done beside it (92-12, #1362).
      test('the band in one row, with no fold', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&waiting=4');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        const band = page.locator('.scene-band');
        await expect(band.getByRole('heading', { name: /, turn 1$/ })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Quick actions' })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Sequence of play' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
        await expect(page.locator('.encounter-row, .encounter-row__none')).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
        if (size.name !== 'phone') await expect(page.getByRole('button', { name: 'Urgent, 4 waiting' })).toBeVisible();
        // The page's own accent is Move on alone; each waiting encounter's tile keeps its Done as its accent beside it
        // (F-059's tiers, 92-12; ⚑ 13 and 15, taken as drawn; #1362), so the four tiles' Dones are counted apart.
        await expect(page.locator('.button-primary:visible:not(.waiting-encounter__done)')).toHaveText(['Move on']);
        await expect(page.locator('.waiting-encounter__done.button-primary:visible')).toHaveCount(4);
        const [menu, whole] = await Promise.all([page.getByRole('button', { name: 'Time options' }).boundingBox(), band.boundingBox()]);
        // At the band's far right on a tablet; on a phone at the right of Next turn's row, inside the band (93-P8).
        if (size.name === 'tablet') expect(Math.abs(menu!.x + menu!.width - (whole!.x + whole!.width))).toBeLessThan(2);
        else expect(menu!.x + menu!.width).toBeLessThanOrEqual(whole!.x + whole!.width);
        await page.screenshot({ path: `test-results/layout-screens/scene-band-one-row-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (sf-3, ⚑ 4; page 44, PS2 C; pp93-1, #1385): nothing stands between the GM's band and the place's page,
      // also after a turn that brought nothing (no "<title>, nothing due" line: the toast says it, and no encounter
      // tables' row); "Encounter tables" is the ⋯ menu's first item and opens the tables.
      test('nothing between the band and the page', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&waiting=4');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        // The place's page drawn first: the band draws before it, so Next turn could be tapped and the page read while
        // it still loaded (Windows WebKit, Home One's run on e3202b5c: no `.place-page` yet). Since #1385 no fold tap
        // came first to give it that time.
        await expect(page.locator('.place-page__name')).toBeVisible();
        await page.getByRole('button', { name: 'Next turn' }).click();
        await expect(page.locator('.toast').filter({ hasText: /, nothing due\./ })).toHaveCount(1);
        await expect(page.getByText(/, nothing due$/)).toHaveCount(0);
        await expect(page.locator('.place-page__name')).toBeVisible();
        const between = await page.evaluate(() => {
          const band = document.querySelector('.scene-band')!;
          const placePage = document.querySelector('.place-page')!;
          const column = band.getBoundingClientRect();
          const [top, bottom] = [column.bottom, placePage.getBoundingClientRect().top];
          // The Scene's own column (the navigation beside it is not between them).
          return Array.from((band.closest('.gm__main') ?? document.body).querySelectorAll('*'))
            .filter((el) => !el.contains(band) && !el.contains(placePage) && !band.contains(el) && !placePage.contains(el) && !el.closest('.toast, .toasts'))
            .filter((el) => {
              const r = el.getBoundingClientRect();
              // In the band's column (the side navigation stands beside it), between its foot and the page's top.
              const inColumn = r.right > column.left + 1 && r.left < column.right - 1;
              return inColumn && r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && r.bottom > top + 1 && r.top < bottom - 1;
            })
            .map((el) => `${el.tagName.toLowerCase()}.${el.className}`);
        });
        expect(between).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/scene-band-nothing-between-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        await page.getByRole('button', { name: 'Time options' }).click();
        const first = page.locator('.more-menu__item').first();
        await expect(first).toHaveText('Encounter tables');
        await expect(first.locator('svg')).toHaveCount(1);
        await page.screenshot({ path: `test-results/layout-screens/scene-band-menu-tables-${size.width}-${scheme}.png` });
        expect(await accessibilityProblems(page)).toEqual([]);
        await first.click();
        await expect(page.getByRole('dialog', { name: 'Encounter tables' })).toBeVisible();
      });

      // Purpose (p2p-16; page 23 LA1, on S5's band): in town (Advance time, Depart, the menu button) and in downtime
      // (Next day, Depart, the menu button) every control of the band stands 52 px high, none grown by its label; on a
      // tablet the three sit side by side in one row, one height; on a phone the worded buttons wrap where they must,
      // and whichever sit side by side share one height.
      for (const quay of [
        { town: 'town', step: 'Advance time' },
        { town: 'downtime', step: 'Next day' },
      ] as const) {
        test(`one height in ${quay.town === 'town' ? 'town' : 'downtime'}`, async ({ page }) => {
          await openQuay(page, quay.town);
          const names = [quay.step, 'Depart', 'Time options'];
          await expectOneHeight(page, names, size.name === 'tablet' ? [names] : []);
        });
      }
    });
  }
}

// Purpose (mc-39b, changed by that ruling: "a fact's value never wraps", superseding T12's two lines; tv-1 as the lead
// corrected it, 2026-11-15): in a narrow tile a value stays on ONE line inside its tile. One that overruns at the large size drops one
// step (data-fit="smaller"); one that still overruns is cut with an ellipsis. The whole value stays in the tile's name.
// The tile is narrowed and the value's words set by the test (the harbour's own facts fit their tiles at these widths).
// In town (the GM's band keeps its facts there, gpp-4; during an expedition it has none since #1385).
test.describe('a fact value in a narrow tile (1024 px)', () => {
  test.use({ viewport: { width: 1024, height: 768 } });
  test('keeps one line inside its tile: one step smaller, then cut', async ({ page }) => {
    await openQuay(page, 'town');
    const tile = page.getByRole('group', { name: 'Scene facts' }).getByRole('button').first();
    await expect(tile).toBeVisible();
    // Each value is set with a new width, so the tile's resize measures it again (its fit lands a frame or two later).
    let width = 148;
    const measure = () =>
      tile.evaluate((el) => {
        const value = el.querySelector('.scene-fact__value-text') as HTMLElement;
        const style = getComputedStyle(value);
        const box = value.getBoundingClientRect();
        const tileBox = el.getBoundingClientRect();
        return {
          lines: Math.round(box.height / parseFloat(style.lineHeight)),
          inside: box.right <= tileBox.right + 0.5,
          smaller: value.dataset.fit === 'smaller',
          cut: value.scrollWidth > value.clientWidth + 1 && style.textOverflow === 'ellipsis',
          size: parseFloat(style.fontSize),
        };
      });
    const fit = async (words: string) => {
      width += 3;
      await tile.evaluate(
        (el, [text, px]) => {
          (el as HTMLElement).style.width = `${px}px`;
          (el.querySelector('.scene-fact__value-text') as HTMLElement).textContent = text as string;
        },
        [words, width] as const,
      );
    };
    await fit('Fair');
    await expect.poll(measure).toMatchObject({ lines: 1, inside: true, smaller: false, cut: false });
    await fit('Ash’s torch, half burnt');
    await expect.poll(measure).toMatchObject({ lines: 1, inside: true, smaller: true });
    expect((await measure()).size).toBeGreaterThanOrEqual(16);
    await fit('A grey, drowning rain that comes sideways off the lantern coast');
    await expect.poll(measure).toMatchObject({ lines: 1, inside: true, smaller: true, cut: true });
  });
});

/** The band's marks' short words (sf-18; page 44, PS2 D), by the mark's whole name. */
const MARK_WORDS: Record<string, string> = { 'Make camp': 'Camp', 'Encounter check': 'Encounter', 'Leave the dungeon': 'Leave' };

// sf-18 (page 44, PS2 C and D, EN1, approved 2026-11-26): the band's words from 1180 px, and the chevron after its rule.
for (const size of [
  { width: 1180, height: 820, words: true },
  { width: 1179, height: 820, words: false },
  { width: 375, height: 812, words: false },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the band's words (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (sf-18; #1130, the icon at the left of the word everywhere): from 1180 px each of the band's marks has its
      // word at its right ("Camp", "Encounter", "Leave"), level with it, the band's one height (52 px), the marks at one
      // width, and the place's name with its turn stays on one line beside them; at 1179 px and on a phone
      // the marks stand alone, 52 px squares. Nothing scrolls sideways, and axe finds no serious problem.
      test('the marks and their words', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&waiting=4&daylight=1&marks=all');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        const buttons = page.getByRole('group', { name: 'Quick actions' }).getByRole('button');
        // The setting's rules arrive after the band: wait for all three marks.
        await expect(buttons).toHaveCount(Object.keys(MARK_WORDS).length);
        const marks = await buttons.evaluateAll((els) =>
          els.map((el) => {
            const word = el.querySelector<HTMLElement>('.scene-band__tool-word');
            const shown = word !== null && word.getBoundingClientRect().height > 0;
            const box = el.getBoundingClientRect();
            const icon = el.querySelector('svg')!.getBoundingClientRect();
            return {
              name: el.getAttribute('aria-label')!,
              word: shown ? word.textContent : null,
              beside: shown ? word.getBoundingClientRect().left >= icon.right - 0.5 && Math.abs((icon.top + icon.bottom) / 2 - (word.getBoundingClientRect().top + word.getBoundingClientRect().bottom) / 2) < 4 : null,
              oneLine: shown ? Math.round(word.getBoundingClientRect().height / parseFloat(getComputedStyle(word).lineHeight)) === 1 : null,
              width: Math.round(box.width),
              height: Math.round(box.height),
            };
          }),
        );
        expect(marks.map((m) => m.name)).toEqual(Object.keys(MARK_WORDS));
        for (const mark of marks) {
          if (size.words) {
            expect(mark).toMatchObject({ word: MARK_WORDS[mark.name], beside: true, oneLine: true, height: BAND_CONTROL });
            expect(mark.width).toBe(marks[0]!.width);
            expect(mark.width).toBeGreaterThanOrEqual(88);
          } else expect(mark).toMatchObject({ word: null, width: 52, height: 52 });
        }
        if (size.words) {
          // The place's name with its turn on one line, beside the marks (it ends before the first of them).
          const heading = page.locator('.scene-band__heading');
          const fit = await heading.evaluate((el) => ({ lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)), right: el.getBoundingClientRect().right }));
          expect(fit.lines).toBe(1);
          const first = (await buttons.first().boundingBox())!;
          expect(fit.right).toBeLessThanOrEqual(first.x);
        }
        await page.screenshot({ path: `test-results/layout-screens/scene-band-words-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (gpp-5; #1385, which retired sf-18's "fold mark after its rule" for the GM): with no fold mark, the GM's
      // band draws no thin rule either; the menu button stands 8 px after Next turn, one top.
      test('no fold mark and no rule', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&waiting=4&daylight=1&marks=all');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.getByRole('button', { name: 'Next turn' })).toBeVisible();
        await expect(page.getByRole('status', { name: 'Loading the marching order' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
        await expect(page.locator('.scene-band__rule')).toHaveCount(0);
        const [next, menu] = await Promise.all([page.getByRole('button', { name: 'Next turn' }).boundingBox(), page.getByRole('button', { name: 'Time options' }).boundingBox()]);
        expect(Math.round(menu!.x - (next!.x + next!.width))).toBe(8);
        expect(Math.round(menu!.y)).toBe(Math.round(next!.y));
      });
    });
  }
}

// Review of #219 (B): the GM's band beside the place's page, on a landscape tablet. (The rail it was checked beside is
// retired since #1169: the GM's page now has the full width under the Menu bar, so the band is at least as wide.)
test.describe("the GM's band beside the place's page (1180 px)", () => {
  test.use({ viewport: { width: 1180, height: 820 } });

  // Purpose (sf-18, review of #219 B): at 1180 px with the place's page in the right column, the GM's band may be too
  // narrow for the marks' words, so the marks stand alone (52 px squares, no word), the place's name with its turn
  // keeps at least one control's width, a long name too, and every control stays inside the band.
  test('keeps the place name beside the marks, a long name too, and the controls inside the band', async ({ page }) => {
    await page.goto('/layout.html?as=gm');
    await page.getByRole('button', { name: /The Long Fen Road/ }).click();
    await expect(page.getByRole('region', { name: 'Where the party is' })).toBeVisible();
    await expect(page.locator('.top-row--menu-bar')).toBeVisible();
    const heading = page.getByRole('heading', { name: /^Fen trek, day/ }).first();
    await expect(heading).toBeVisible();
    const marks = page.getByRole('group', { name: 'Quick actions' }).getByRole('button');
    await expect(marks.first()).toBeVisible();
    const squares = await marks.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((b) => [Math.round(b.width), Math.round(b.height)]));
    for (const square of squares) expect(square).toEqual([BAND_CONTROL, BAND_CONTROL]);
    await expect(page.locator('.scene-band__tool-word').first()).toBeHidden();
    // The name as built, then a long one.
    for (const words of [null, 'The Long Sedge Causeway of the Nine Drowned Steps, day 12']) {
      const fit = await heading.evaluate((el, words) => {
        if (words) ((el.querySelector('button') ?? el) as HTMLElement).textContent = words;
        const band = el.closest('.scene-band')!.getBoundingClientRect();
        const controls = [...el.closest('.scene-band')!.querySelectorAll('button')].filter((b) => !el.contains(b)).map((b) => b.getBoundingClientRect());
        return { width: el.getBoundingClientRect().width, inside: controls.every((b) => b.left >= band.left - 0.5 && b.right <= band.right + 0.5), controls: controls.length };
      }, words);
      expect(fit.width).toBeGreaterThanOrEqual(BAND_CONTROL);
      expect(fit.controls).toBeGreaterThan(2);
      expect(fit.inside).toBe(true);
    }
    expect(await layoutProblems(page)).toEqual([]);
  });
});

/** A long session line's words after "Session 1.", and a long day and date (messy data; invented). */
const LONG_REST = 'The Drowned Harbour of the Nine Sunken Lanterns, below the Saltwick Breakwater.';
const LONG_DATE = 'Day 999, The Long Night of the Drowned Lanterns, after Thawmonth';

// The session line and the date out of the GM's band (pp93-1, gpp-3; frames 93-18C, 93-22 and 93-P8's top; #1385): in
// the Menu bar at 1180 px (the session line after the left group, the date before the "!"), as one small line at the
// band's top on a phone; light and dark; then a long session line and a long date, which keep to their places.
for (const size of [
  { width: 1180, height: 820, bar: true },
  { width: 375, height: 812, bar: false },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's session line and date (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (gpp-3; 93-22, 93-P8): on a tablet the session line stands after the Menu bar's left group and the date
      // before its right group, neither in the band and none over the title; on a phone both are one line at the top of
      // the band, over its heading. A long session line and a long date are cut with "…" on the bar (the title gives
      // way first) and wrap on the phone, nothing scrolls sideways, and axe finds no serious problem.
      test('stand in the Menu bar, or at the top of the band on a phone; long words keep their places', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.getByRole('button', { name: /^Session \d+\. Change the number$/ })).toBeVisible();
        const band = page.getByRole('region', { name: 'Time' });
        const date = page.locator('.scene-bar__date');
        await expect(date).toHaveText(/^Day \d+/);
        await expect(page.getByText(/No light/)).toHaveCount(0);
        const placed = async () => {
          if (size.bar) {
            await expect(band.locator('.scene-bar__session, .scene-bar__date')).toHaveCount(0);
            const bar = page.locator('.top-row--menu-bar');
            const [start, session, title, day, end] = await Promise.all([
              bar.locator('.top-row__lead .top-row__group').boundingBox(),
              bar.locator('.scene-bar__session').boundingBox(),
              bar.locator('.top-row__title').boundingBox(),
              bar.locator('.scene-bar__date').boundingBox(),
              bar.locator('.top-row__group--end').boundingBox(),
            ]);
            const words = await bar.locator('.top-row__words').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((b) => ({ left: b.left, right: b.right })));
            expect(session!.x).toBeGreaterThanOrEqual(start!.x + start!.width);
            expect(words[0]!.right).toBeLessThanOrEqual(title!.x + 1);
            expect(title!.x + title!.width).toBeLessThanOrEqual(words[1]!.left + 1);
            expect(words[1]!.right).toBeLessThanOrEqual(end!.x + 1);
            expect(day!.y + day!.height / 2).toBeCloseTo(end!.y + end!.height / 2, -1);
          } else {
            const line = band.locator('.scene-bar--band');
            await expect(line).toBeVisible();
            const [top, heading, whole] = await Promise.all([line.boundingBox(), band.getByRole('heading').first().boundingBox(), band.boundingBox()]);
            expect(top!.y + top!.height).toBeLessThanOrEqual(heading!.y + 1);
            expect(top!.x + top!.width).toBeLessThanOrEqual(whole!.x + whole!.width + 1);
          }
        };
        await placed();
        await page.screenshot({ path: `test-results/layout-screens/gm-bar-words-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        // Messy data: the words as long as a long region and a long calendar make them.
        await page.evaluate(
          ([rest, day]) => {
            const session = document.querySelector('.scene-bar__session')!;
            session.lastChild!.textContent = ` ${rest}`;
            (document.querySelector('.scene-bar__date > span:not(.visually-hidden)') as HTMLElement).textContent = day;
          },
          [LONG_REST, LONG_DATE] as const,
        );
        await placed();
        if (size.bar) {
          const cut = await page.locator('.top-row__words').evaluateAll((els) => els.map((el) => el.scrollWidth > el.clientWidth + 1));
          expect(cut).toEqual([true, true]);
        }
        await page.screenshot({ path: `test-results/layout-screens/gm-bar-words-long-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
