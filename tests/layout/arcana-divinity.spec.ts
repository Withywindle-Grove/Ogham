// Arcana and Divinity (specs/magic-tab.md, MGT11, #2142; page 104, frames 104-E1 to E8, approved by Francis 2026-12-23
// and 2026-12-24, and the phone's 104-Q12 to Q15, approved by Claude 2026-12-24). The world is layout.html's
// ?magic=1&embers=<kind>&magicTab=1&magicPage=frame&arcana=<list> (layoutArcana.ts), a divine caster's with &turning=1:
// Wren, a level 3 Lantern Warden. At 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes, each a plain sentence:
//   1. A list has a row for each thing: the icon, the name and its line, the turning and the powers with their star at
//      the left. It has no button but the ✕, no embers, and no blank row over it: the ✕ stands level with the first row
//      and over none of its words.
//   2. A row opens its pop-up over the list: an activity's has its one button, in the pack's word, at the right of the
//      foot, and a power's has its embers and Use. No edge of the list shows under it. A special case in its words has
//      the book's red pointer, and a line of a roll's result has none.
//   3. The activity's button says that downtime is not in the app yet, whole on the screen. Use spends the power's use;
//      with none left it says why.
//   4. Long names, a word that cannot break, 0 and 999 fit, with larger text too; 30 rows scroll with the ✕ in reach;
//      an empty list says so in both.
//   Each: 44 px targets, nothing past the screen, no sideways scroll, and the layout and accessibility checks find
//   nothing.
// Each run saves its picture (`layout-screens/2142-<frame>-<width>-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
type Scheme = 'light' | 'dark';
type Kind = 'arcane' | 'divine';

const TURN = 'Send back the restless';
const LISTED = {
  arcane: [
    ['Learn from a mentor', '1 week, a favour'],
    ['Research a spell', '3 weeks, 400 silver a level'],
    ['Make a magic item', 'The GM sets the time and cost'],
    ['Rewrite a lost book', '5 days, 200 silver a level'],
  ],
  divine: [
    [TURN, 'Twice a day'],
    ['Steady flame', 'Once a day, while the lamp burns'],
    ['Research a spell', '3 weeks, 400 silver a level'],
  ],
} as const;
/** What a row opens, on the frame that draws it; the phone's frame where there is one. */
const OPENED = [
  { frame: 'E2-mentor', phone: 'E2-mentor', kind: 'arcane', row: 'Learn from a mentor', button: 'Seek counsel' },
  { frame: 'E3-research', phone: 'Q13-research', kind: 'arcane', row: 'Research a spell', button: 'Research' },
  { frame: 'E4-item', phone: 'E4-item', kind: 'arcane', row: 'Make a magic item', button: 'Craft item' },
  { frame: 'E5-rewrite', phone: 'E5-rewrite', kind: 'arcane', row: 'Rewrite a lost book', button: 'Rewrite' },
  { frame: 'E7-power', phone: 'Q15-power', kind: 'divine', row: 'Steady flame', button: 'Use' },
  { frame: 'E8-divine-research', phone: 'E8-divine-research', kind: 'divine', row: 'Research a spell', button: 'Research' },
] as const;

/** The bold lead-ins of a pop-up's words, and whether each has the red pointer of a special case. */
const ROLLED: [string, boolean][] = [['1-7, It fails.', false], ['8+, A new spell.', false]];
const LEADS: Record<string, [string, boolean][]> = { 'E2-mentor': [['No mentor.', true]], 'E3-research': ROLLED, 'E4-item': [['Parts.', true]], 'E8-divine-research': ROLLED };

const wordOf = (kind: Kind) => (kind === 'arcane' ? 'Arcana' : 'Divinity');
const shot = (page: Page, name: string, scheme: Scheme) => page.screenshot({ path: `test-results/layout-screens/2142-${name}-${page.viewportSize()!.width}-${scheme}.png`, animations: 'disabled' });

/** The list that the tile opens: `arcana` the world's list, '' for none; `turning` for a divine caster. */
async function openList(page: Page, scheme: Scheme, kind: Kind, { arcana = 'frame', turning = '1', larger = false } = {}): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&embers=${kind}&magicTab=1&magicPage=frame${kind === 'divine' && turning ? `&turning=${turning}` : ''}${arcana ? `&arcana=${arcana}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: wordOf(kind) }).click();
  const list = page.getByRole('dialog', { name: wordOf(kind) });
  await settled(page, list);
  return list;
}

async function settled(page: Page, sheet: Locator) {
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the pop-up');
}

/** Every button is a 44 px target inside the pop-up, nothing scrolls sideways, and the page's checks find nothing. */
async function sound(page: Page, sheet: Locator) {
  const edge = (await sheet.boundingBox())!;
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 1 })) {
    const box = (await button.boundingBox())!;
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** Purpose 1: every row's parts in order, and the ✕ level with the first row and over none of its words. */
async function rowsStand(list: Locator, stars: number) {
  await expect(list.locator('.embers')).toHaveCount(0);
  await expect(list.locator('.pin-star')).toHaveCount(stars);
  const { top, close, rows } = await list.evaluate((el) => {
    const box = (part: Element) => {
      const r = part.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom };
    };
    return {
      top: el.getBoundingClientRect().top,
      close: box(el.querySelector('.dialog__head > .close-button')!),
      rows: [...el.querySelectorAll('.magic-list__row')].map((row) => {
        // The words as drawn, not their box (CLAUDE.md, Things Claude gets wrong: #1435).
        const words = [...row.querySelectorAll('.magic-list__name, .magic-list__line')].flatMap((part) => {
          const range = document.createRange();
          range.selectNodeContents(part.firstChild!);
          return [...range.getClientRects()].map((r) => ({ left: r.left, right: r.right }));
        });
        const star = row.querySelector('.pin-star');
        return { ...box(row), star: star && box(star).right, icon: box(row.querySelector('.magic-list__open > .icon')!), from: Math.min(...words.map((w) => w.left)), to: Math.max(...words.map((w) => w.right)) };
      }),
    };
  });
  expect(rows[0]!.top - top, 'no blank row over the list').toBeLessThanOrEqual(24);
  expect(close.top, 'the ✕ is level with the first row').toBeLessThan(rows[0]!.bottom);
  expect(rows[0]!.to, 'the first row’s words end before the ✕').toBeLessThanOrEqual(close.left + 0.5);
  for (const row of rows) {
    if (row.star !== null) expect(row.star, 'the star is left of the icon').toBeLessThanOrEqual(row.icon.left + 0.5);
    expect(row.icon.right, 'the icon is left of the words').toBeLessThanOrEqual(row.from);
    expect(Math.abs(row.from - rows[0]!.from), 'every row’s words start at one edge').toBeLessThanOrEqual(1);
    expect(row.to, 'the words end inside the row').toBeLessThanOrEqual(row.right + 0.5);
  }
}

const rowIn = (list: Locator, name: string) => list.locator('.magic-list__open').filter({ hasText: name });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}, ${scheme}`;
    const phone = size.width < 600;
    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      for (const kind of ['arcane', 'divine'] as const) {
        test(`1. ${wordOf(kind)}: a row for each thing, no button, no embers, no blank row (${at})`, async ({ page }) => {
          const list = await openList(page, scheme, kind);
          await expect(list.locator('.magic-list__name')).toHaveText(LISTED[kind].map(([name]) => name));
          await expect(list.locator('.magic-list__line')).toHaveText(LISTED[kind].map(([, line]) => line));
          // The rows, their stars and the ✕: nothing else to tap.
          await expect(list.getByRole('button')).toHaveCount(LISTED[kind].length + (kind === 'divine' ? 2 : 0) + 1);
          await rowsStand(list, kind === 'divine' ? 2 : 0);
          await sound(page, list);
          await shot(page, kind === 'arcane' ? (phone ? 'Q12-arcana' : 'E1-arcana') : phone ? 'Q14-divinity' : 'E6-divinity', scheme);
        });
      }

      for (const { frame, phone: onPhone, kind, row, button } of OPENED) {
        test(`2-3. ${frame}: a row’s pop-up and its one button (${at})`, async ({ page }) => {
          const list = await openList(page, scheme, kind);
          await rowIn(list, row).click();
          const sheet = page.getByRole('dialog', { name: new RegExp(`^${row}`) });
          await settled(page, sheet);
          const act = sheet.locator('.thing-popup__foot button');
          await expect(act).toHaveText([button]);
          await expect(sheet.locator('.dialog__title .embers')).toHaveCount(button === 'Use' ? 1 : 0);
          const [edge, foot] = [(await sheet.boundingBox())!, (await act.boundingBox())!];
          expect(edge.x + edge.width - (foot.x + foot.width), 'the button is at the right of the foot').toBeLessThanOrEqual(33);
          expect(await list.evaluate((el) => getComputedStyle(el).opacity), 'no edge of the list shows under the pop-up').toBe('0');
          const pointers = await sheet.locator('.rule-text__p--lead').evaluateAll((all) => all.map((el) => [el.querySelector('strong')!.textContent!.trim(), getComputedStyle(el, '::before').content !== 'none']));
          expect(pointers, 'a special case has the pointer, a roll’s result has none').toEqual(LEADS[frame] ?? []);
          await sound(page, sheet);
          await shot(page, phone ? onPhone : frame, scheme);
          await act.click();
          if (button === 'Use') {
            // The use is spent and the list is back; opened again, the ember is cold and Use says why it does nothing.
            await expect(sheet).toHaveCount(0);
            await rowIn(list, row).click();
            await expect(sheet.locator('.dialog__title .embers__spent')).toHaveCount(1);
            await act.click();
            await expect(page.getByRole('status').filter({ hasText: 'No uses of Steady flame left.' })).toBeInViewport({ ratio: 1 });
            await waitForSettled(page, 'what Use says');
            expect(await layoutProblems(page)).toEqual([]);
            expect(await accessibilityProblems(page)).toEqual([]);
            await shot(page, 'none-left', scheme);
            return;
          }
          const said = page.getByRole('status').filter({ hasText: 'Downtime is not in the app yet.' });
          await expect(said).toContainText('Tell your GM what you want to do.');
          await expect(said).toBeInViewport({ ratio: 1 });
          await waitForSettled(page, 'what the button says');
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          if (frame === 'E2-mentor') await shot(page, 'downtime-not-yet', scheme);
        });
      }

      test(`4. long names, a word that cannot break, 0 and 999 (${at})`, async ({ page }) => {
        const list = await openList(page, scheme, 'divine', { arcana: 'messy', turning: 'long' });
        await rowsStand(list, 2);
        await sound(page, list);
        await shot(page, 'messy-list', scheme);
        await rowIn(list, 'Copy the drowned abbot').click();
        const sheet = page.getByRole('dialog', { name: /^Copy the drowned abbot/ });
        await settled(page, sheet);
        await sound(page, sheet);
        await shot(page, 'messy-activity', scheme);
      });
    });
  }
}

for (const size of [SIZES[1], SIZES[4]]) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}, ${scheme}`;
    test.describe(`${size.width} px, ${scheme}, the edges`, () => {
      test.use({ viewport: size });

      test(`4. larger text, with long names, 0 and 999 (${at})`, async ({ page }) => {
        const list = await openList(page, scheme, 'divine', { arcana: 'messy', turning: '999', larger: true });
        await expect(list.locator('.magic-list__line').first()).toHaveText('999 times a day');
        await rowsStand(list, 2);
        await sound(page, list);
        await shot(page, 'messy-list-larger', scheme);
        await rowIn(list, 'Hold the steady flame').click();
        const sheet = page.getByRole('dialog', { name: /^Hold the steady flame/ });
        await settled(page, sheet);
        await sound(page, sheet);
        await shot(page, 'messy-power-larger', scheme);
      });

      test(`4. 30 rows scroll, and the ✕ stays in reach (${at})`, async ({ page }) => {
        const list = await openList(page, scheme, 'arcane', { arcana: 'many' });
        await expect(list.locator('.magic-list__row')).toHaveCount(30);
        await rowsStand(list, 0);
        await list.locator('.magic-list__row').last().scrollIntoViewIfNeeded();
        await expect(list.locator('.magic-list__row').last()).toBeInViewport({ ratio: 1 });
        await expect(list.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        await sound(page, list);
        await shot(page, 'many', scheme);
        await list.getByRole('button', { name: 'Close' }).click();
        await expect(list).toHaveCount(0);
      });

      for (const kind of ['arcane', 'divine'] as const) {
        test(`4. ${wordOf(kind)} with nothing in it says so (${at})`, async ({ page }) => {
          const list = await openList(page, scheme, kind, { arcana: '', turning: '' });
          await expect(list).toContainText(`Nothing in ${wordOf(kind)} yet.`);
          await sound(page, list);
          await shot(page, `empty-${kind}`, scheme);
        });
      }
    });
  }
}
