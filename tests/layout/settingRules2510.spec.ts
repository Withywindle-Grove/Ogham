// Setting rules in the standard look (#2510; the drawing's sheets settings, optional and supplement, approved by Francis
// 2026-12-29), in a real browser on the layout page. Invented names only. Purposes, in plain words:
//   1. The page: both headings are the shared 20 px one with their ⓘ directly after the words; the rows stand in one
//      raised tile with a thin line between them and none under the last; the buttons under it fill the row, 56 px high,
//      equal widths, one under another on a phone; nothing old is left (typeface, dotted line, square button).
//   2. The three dots stand at the top right of their row, level with the name, and open the same menu.
//   3. A number stays on one line with its word, 1 and 999 alike.
//   4. A row moves by a drag and by the keyboard, inside the tile.
//   5. Every state that was not drawn has the same look: one pack, an adventure, the homebrew opened, each question, the
//      library's list, no packs left to add, the step that asks for optional rules, a failed read, a retired campaign.
//   Each at 1180 and 375 px, light and dark; the page and its fullest state in Larger text too. Saves
//   `test-results/layout-screens/2510-<state>-<width>-<scheme>.png`.
import { expect, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

async function openRules(page: Page, query = '', campaign = /The Drowned Marches/) {
  await page.goto(`/layout.html?as=gm${query}`);
  if (campaign.source.includes('Old Fen')) await page.getByText(/^Retired/).first().click();
  await page.getByRole('button', { name: campaign }).click();
  await openTab(page, 'Rules');
  await expect(page.locator('.setting-rules').getByRole('heading', { name: 'Setting rules', exact: true })).toBeVisible();
  await expect(page.locator('.setting-rules').getByText('Opening…')).toHaveCount(0);
}

/** Every check of a drawn state, then its picture: the whole of Setting rules, with no bar over it. */
async function check(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  // The shared heading is ink until #2455 makes it red, so its colour is that ticket's; what is only a guess is left out.
  const faults = (await lookFaults(page, '.setting-rules')) ?? [];
  expect(faults.filter((fault) => fault.sure && fault.rule !== 'heading not red')).toEqual([]);
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  await picture(page, `2510-${state}-${page.viewportSize()!.width}-${scheme}`);
}

async function picture(page: Page, name: string) {
  const size = page.viewportSize()!;
  const height = await page.evaluate(() => Math.ceil(document.querySelector('.setting-rules')!.getBoundingClientRect().bottom + scrollY) + 96);
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, height) });
  await page.evaluate(() => scrollTo(0, 0));
  const top = await page.locator('.setting-rules').evaluate((el) => el.getBoundingClientRect().top + scrollY - 24);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, clip: { x: 0, y: Math.max(0, top), width: size.width, height: Math.max(size.height, height) - Math.max(0, top) } });
  await page.setViewportSize(size);
}

/** The buttons (and the file's label) of a group: their boxes. */
const boxesOf = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((group) =>
    [...group.children].filter((el) => el.getClientRects().length > 0).map((el) => {
      const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    }),
  );

for (const size of SIZES) {
  const phone = size.width < 700;
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`Setting rules (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme });

      // Purpose 1, 2 and 3, on the fullest page: a long name, 999 entries, a pack with a menu.
      test('many packs: one tile, thin lines, the dots at the top right, buttons that fill the row', async ({ page }) => {
        await openRules(page, '&supplement=1');
        const measured = await page.locator('.setting-rules').evaluate((root) => {
          const box = (el: Element) => el.getBoundingClientRect();
          /** The right end of the last word drawn in the element. */
          const wordsEnd = (el: Element) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            return Math.max(...[...range.getClientRects()].map((r) => r.right));
          };
          const headings = [...root.querySelectorAll('.section-heading')].map((h) => {
            const info = h.parentElement!.querySelector('.info-button > span')!;
            const under = h.parentElement!.parentElement === root ? h.parentElement!.nextElementSibling! : h.closest('.setting-rules__add')!.querySelector('.button-group')!;
            return { size: getComputedStyle(h).fontSize, gap: box(info).left - wordsEnd(h), level: box(info).top + box(info).height / 2 - (box(h).top + box(h).height / 2), under: box(under).top - box(h).bottom };
          });
          const rows = [...root.querySelectorAll('.sortable__row')];
          const lines = rows.map((row) => {
            const style = getComputedStyle(row);
            return [style.borderTopStyle, parseFloat(style.borderTopWidth) > 0, parseFloat(style.borderBottomWidth) > 0];
          });
          const packs = [...root.querySelectorAll('.setting-rules__pack')].map((pack) => {
            const name = box(pack.querySelector('.setting-rules__name')!);
            const buttons = box(pack.querySelector('.button-group')!);
            const row = box(pack);
            return { above: name.top - row.top, below: row.bottom - buttons.bottom };
          });
          const dots = root.querySelector('.more-menu__button')!;
          const name = dots.closest('.setting-rules__head')!.querySelector('.setting-rules__name')!;
          const list = root.querySelector('.setting-rules__list')!;
          const listStyle = getComputedStyle(list);
          return {
            headings,
            lines,
            packs,
            tiles: root.querySelectorAll('.tile-surface').length,
            // The dots are 24 px wide or so in a 44 px reach: 12 px of it stand past the row's edge.
            dotsPastEdge: box(dots).right - (box(list).right - parseFloat(listStyle.paddingRight)),
            dotsLevel: box(dots).top + box(dots).height / 2 - (box(name).top + parseFloat(getComputedStyle(name).lineHeight) / 2),
            tileToButtons: box(root.querySelector('.setting-rules > .setting-rules__actions')!).top - box(list).bottom,
          };
        });
        expect(measured.headings).toHaveLength(2);
        for (const heading of measured.headings) {
          expect(heading.size).toBe('20px');
          expect(heading.gap, 'the ⓘ after the words').toBeGreaterThanOrEqual(4);
          expect(heading.gap, 'the ⓘ after the words').toBeLessThanOrEqual(12);
          expect(Math.abs(heading.level), 'the ⓘ level with the words').toBeLessThanOrEqual(3);
          expect(heading.under, 'from a heading to what it heads').toBeGreaterThanOrEqual(7);
          expect(heading.under, 'from a heading to what it heads').toBeLessThanOrEqual(14);
        }
        expect(measured.tiles).toBe(1);
        expect(measured.lines).toEqual([
          ['none', false, false],
          ['solid', true, false],
          ['solid', true, false],
        ]);
        for (const pack of measured.packs) expect(Math.abs(pack.above - pack.below), 'even space in a row').toBeLessThanOrEqual(2);
        expect(measured.dotsPastEdge).toBeCloseTo(12, 0);
        expect(Math.abs(measured.dotsLevel), 'the dots level with the first line').toBeLessThanOrEqual(3);
        expect(measured.tileToButtons).toBeCloseTo(16, 0);

        // The feet: the row filled, 56 px, equal widths; on a phone one under another.
        const full = await page.locator('.setting-rules__list').evaluate((el) => el.getBoundingClientRect().width);
        for (const foot of ['.setting-rules > .setting-rules__actions .button-group', '.setting-rules__add .button-group']) {
          const boxes = await boxesOf(page, foot);
          expect(boxes).toHaveLength(2);
          for (const box of boxes) expect(box.height).toBeCloseTo(56, 0);
          expect(boxes[0]!.width).toBeCloseTo(boxes[1]!.width, 0);
          if (phone) {
            expect(boxes[0]!.width).toBeCloseTo(full, 0);
            expect(boxes[1]!.top - boxes[0]!.bottom).toBeCloseTo(8, 0);
          } else {
            expect(boxes[1]!.right - boxes[0]!.left).toBeCloseTo(full, 0);
            expect(boxes[1]!.left - boxes[0]!.right).toBeCloseTo(8, 0);
          }
        }
        // A row's own buttons share one width too.
        const own = await boxesOf(page, '.setting-rules__pack .button-group');
        expect(own.length).toBeGreaterThan(1);
        for (const box of own) expect(box.width).toBeCloseTo(own[0]!.width, 0);

        // Purpose 3: each number stands on one line with its word.
        const broken = await page.locator('.setting-rules__pack .gm__meta').evaluateAll((lines) =>
          lines.flatMap((line) => {
            const node = line.firstChild!;
            const text = node.textContent!;
            expect_(text);
            return [...text.matchAll(/\d+\u00a0[^,]+/g)].flatMap((part) => {
              const range = document.createRange();
              range.setStart(node, part.index);
              range.setEnd(node, part.index + part[0].length);
              return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1 ? [part[0]] : [];
            });
            function expect_(words: string) {
              if (!/\d+\u00a0/.test(words)) throw new Error(`no number is held to its word in "${words}"`);
            }
          }),
        );
        expect(broken).toEqual([]);
        await expect(page.locator('.setting-rules__pack').first()).toContainText('999 races');
        await check(page, 'many');

        // Purpose 2: the same menu.
        await page.locator('.more-menu__button').last().click();
        await expect(page.getByRole('button', { name: 'Export as pack file' })).toBeVisible();
        await check(page, 'menu');
      });

      test('two packs, then one: no order to explain, the row alone in its tile', async ({ page }) => {
        await openRules(page);
        await check(page, 'two');
        await page.getByRole('button', { name: 'Remove Fen Rules from this campaign' }).click();
        await check(page, 'remove');
        await page.getByRole('group', { name: 'Remove Fen Rules' }).getByRole('button', { name: 'Remove' }).click();
        await expect(page.locator('.setting-rules__pack')).toHaveCount(1);
        await expect(page.locator('.setting-rules .sortable')).toHaveCount(0);
        await expect(page.locator('.setting-rules__list')).toBeVisible();
        await page.getByRole('button', { name: /^Optional rules, 1 changed/ }).click();
        // The ✕ is level with the first rule's words.
        const middle = (selector: string) => page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2);
        expect(Math.abs((await middle('.setting-rules__options-close')) - (await middle('.setting-rules__option-list > li')))).toBeLessThanOrEqual(2);
        await check(page, 'one-optional-open');
        await page.getByRole('button', { name: 'Close' }).click();
        await page.getByRole('button', { name: 'From your library', exact: true }).click();
        await expect(page.locator('.setting-rules__library-row').first()).toBeVisible();
        await check(page, 'library');
      });

      test('the homebrew opened, its sheet layout, and what to make', async ({ page }) => {
        await openRules(page, '&la1133cA=homebrew');
        await page.getByRole('button', { name: "What's in it" }).click();
        await expect(page.getByRole('list', { name: 'Character fields' })).toBeVisible();
        await check(page, 'homebrew');
        await page.getByRole('button', { name: 'Use this sheet layout' }).click();
        await expect(page.getByRole('group', { name: 'Sheet layout of River Rules' })).toBeVisible();
        // The question's buttons and the contents' own under them: 8 px apart.
        const groups = page.locator('.setting-rules__homebrew .button-group');
        await expect(groups).toHaveCount(2);
        const [asked, own] = [await groups.nth(0).boundingBox(), await groups.nth(1).boundingBox()];
        expect(own!.y - (asked!.y + asked!.height)).toBeCloseTo(8, 0);
        await page.getByRole('button', { name: '+ New homebrew entry' }).click();
        await check(page, 'homebrew-layout-picker');
      });

      test('an adventure’s row, and the step that asks for optional rules', async ({ page }) => {
        await openRules(page, '&la1133cA=adventure');
        await expect(page.locator('.setting-rules__pack').first()).toContainText('The Gull Stair');
        await check(page, 'adventure');
        await openRules(page, '&la1133cA=load');
        await page.getByRole('button', { name: 'From your library', exact: true }).click();
        await page.getByRole('button', { name: 'Add The Reed Almanac to this campaign' }).click();
        await expect(page.getByRole('group', { name: 'Choose Carrying' }).getByRole('button')).toHaveCount(2);
        await check(page, 'choose-two-ways');
        // What the rule does waits behind its ⓘ, as in Rules for this campaign (#444).
        await page.getByRole('button', { name: 'About Carrying' }).click();
        await expect(page.getByRole('dialog', { name: 'Carrying' }).getByText('How the reed folk reckon a burden.')).toBeVisible();
        await openRules(page, '&la1133cA=options');
        await page.getByRole('button', { name: 'From your library', exact: true }).click();
        await page.getByRole('button', { name: 'Add The Reed Almanac to this campaign' }).click();
        await expect(page.getByRole('switch', { name: 'Ferries run at night' })).toHaveAttribute('aria-checked', 'false');
        await page.getByRole('switch', { name: 'Ferries run at night' }).click();
        await expect(page.getByText('1 choice changed from the defaults')).toBeVisible();
        await check(page, 'choose-yes-no');
      });

      test('a failed read, and a retired campaign', async ({ page }) => {
        await openRules(page, '&la1133cA=unread');
        await expect(page.locator('.setting-rules').getByRole('alert')).toHaveText("Couldn't load this campaign's setting rules. Check your connection and try again.");
        await expect(page.locator('.setting-rules__list')).toHaveCount(0);
        await check(page, 'unread');
        await openRules(page, '', /The Old Fen Road/);
        await expect(page.getByRole('button', { name: 'New homebrew entry' })).toHaveCount(0);
        await check(page, 'retired');
      });
    });
  }
}

test.describe('Setting rules, moved', () => {
  test.use({ viewport: SIZES[0]!, colorScheme: 'light' });

  // Purpose 4: by a drag, and by the arrow keys on the row's own control.
  test('a row moves by a drag and by the keyboard', async ({ page }) => {
    await openRules(page);
    const names = () => page.locator('.setting-rules__name').allTextContents();
    expect(await names()).toEqual(['Fen Rules', 'River Rules']);
    const rows = await allOf(page.locator('.setting-rules .sortable__row'), { atLeast: 2 });
    await rows[1]!.scrollIntoViewIfNeeded();
    const [first, second] = [await rows[0]!.boundingBox(), await rows[1]!.boundingBox()];
    await page.mouse.move(second!.x + 300, second!.y + 24);
    await page.mouse.down();
    await page.mouse.move(second!.x + 300, second!.y - 20, { steps: 4 });
    // The row in the hand is opaque: the one under it does not show through.
    await expect(page.locator('.sortable__row--lifted')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await page.screenshot({ path: 'test-results/layout-screens/2510-lifted-1180-light.png' });
    await page.mouse.move(second!.x + 300, first!.y + 6, { steps: 4 });
    await page.mouse.up();
    await expect.poll(names).toEqual(['River Rules', 'Fen Rules']);
    await expect(page.locator('.setting-rules [aria-busy="true"]')).toHaveCount(0);
    await page.getByRole('slider', { name: 'Move River Rules' }).focus();
    await page.keyboard.press('ArrowDown');
    await expect.poll(names).toEqual(['Fen Rules', 'River Rules']);
  });
});

for (const size of SIZES) {
  test.describe(`Setting rules in Larger text (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light' });

    test('nothing is cut and nothing scrolls sideways', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await openRules(page, '&supplement=1');
      const cut = await page.locator('.setting-rules .button-group > *').evaluateAll((buttons) => buttons.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
      expect(cut).toEqual([]);
      await check(page, 'many-larger');
    });
  });
}
