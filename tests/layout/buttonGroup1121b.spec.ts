// #1121 part B (la-4; page 79, 79-4 G2, approved 2026-12-09): the rows keep pack gaps held, moved to the button group,
// measured in a real browser on a phone (375 px) and a landscape tablet (1180 px). Purposes, in plain words:
//   1. The place page's picture pop-up: Change and Take it off are the shared foot's two parts (#2321), one height, one
//      width, the icon beside the word, the foot filling the card.
//   2. (Gone: the place page's + Piece form left with its "+ Piece", gpp-1; gm-place-page GP3, #1387.)
//   3. The GM's wilderness day while the party is lost: Move, Spend the day looking and Set by hand are one group (side
//      by side, or the list where the words don't fit), one height, one width, filling the card's row; the Lost card's
//      Found the way and Still lost are one group, one height, one width.
//   4. The day's usual state, the party not lost (after Found the way): Mark lost joins the group, four buttons, one
//      height, one width, filling the card's row.
// Named pictures go to test-results/layout-screens for sitting C. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const;

type Box = { left: number; right: number; top: number; width: number; height: number };

/** Each button of a group: its words, whether its icon stands before its words, and its box; the box of its row. */
async function group(where: Locator) {
  return where.evaluate((g) => {
    const box = (el: Element): Box => {
      const r = el.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height };
    };
    // The room the group has: its parent less the padding (a pop-up's foot stands inside the card's).
    const row = box(g.parentElement!);
    const pad = getComputedStyle(g.parentElement!);
    return {
      row: { ...row, width: row.width - parseFloat(pad.paddingLeft) - parseFloat(pad.paddingRight) },
      group: box(g),
      list: g.matches('.button-group--list, .dialog__actions--stacked'),
      buttons: [...g.children].map((b) => {
        const icon = b.querySelector('svg');
        const words = [...b.childNodes].find((n) => n.nodeName !== 'svg' && (n.textContent ?? '').trim() !== '');
        const range = document.createRange();
        if (words) range.selectNodeContents(words);
        const beside = !icon || !words ? null : icon.getBoundingClientRect().right <= range.getBoundingClientRect().left + 0.5;
        return { words: (b.textContent ?? '').trim(), beside, ...box(b) };
      }),
    };
  });
}

/** One group: in order, one height, one width, 44 px, 8 px apart (side by side, or one under another as the list),
 * the icon at the left of its words, the group filling its row (unless `fills` is false: the caller measures it). */
function oneShape(m: Awaited<ReturnType<typeof group>>, words: string[], at: string, fills = true) {
  expect(m.buttons.map((b) => b.words), `in order (${at})`).toEqual(words);
  const first = m.buttons[0]!;
  for (const b of m.buttons) {
    expect(Math.abs(b.width - first.width), `one width: ${b.words} (${at})`).toBeLessThanOrEqual(1);
    expect(b.height, `44 px targets: ${b.words} (${at})`).toBeGreaterThanOrEqual(44);
    if (b.beside !== null) expect(b.beside, `the icon beside the words: ${b.words} (${at})`).toBe(true);
  }
  for (let i = 1; i < m.buttons.length; i++) {
    const [a, b] = [m.buttons[i - 1]!, m.buttons[i]!];
    if (m.list) expect(b.top - (a.top + a.height), `8 px apart, one under another (${at})`).toBeCloseTo(8, 0);
    else {
      expect(Math.abs(a.height - b.height), `one height (${at})`).toBeLessThanOrEqual(1);
      expect(b.top, `side by side (${at})`).toBe(a.top);
      expect(b.left - a.right, `8 px apart (${at})`).toBeCloseTo(8, 0);
    }
  }
  if (fills) expect(Math.abs(m.group.width - m.row.width), `the group fills its row (${at})`).toBeLessThanOrEqual(1);
}

async function openPlacePage(page: Page, query: string) {
  // The picture's file: a stand-in drawing (as pictureRow.spec.ts).
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

for (const size of SIZES) {
  test.describe(`${size.name} px`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
    });

    test("the picture pop-up's Change and Take it off: equal parts of the foot", async ({ page }) => {
      await openPlacePage(page, '&picture=1');
      await page.locator('.place-page__piece--picture').getByRole('button', { name: 'Picture: open it' }).click();
      const pop = page.getByRole('dialog', { name: 'Picture' });
      await expect(pop.locator('img.place-picture__full')).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      oneShape(await group(pop.locator('.dialog__actions')), ['Change', 'Take it off'], size.name);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1121b-picture-pop-${size.name}-light.png` });
    });

    test("the GM's wilderness day and the Lost card: one group each, lost and not lost", async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Long Fen Road/ }).click();
      const travel = page.getByRole('region', { name: "The party's travel" });
      await expect(travel.getByRole('button', { name: 'Move', exact: true })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // The party is lost on this page, so Mark lost is not offered: three stay in the day's group.
      const day = travel.locator('.travel__actions > .button-group').first();
      oneShape(await group(day), ['Move', 'Spend the day looking', 'Set by hand'], `${size.name}, the day`);
      const lost = page.getByRole('group', { name: 'Lost' });
      oneShape(await group(lost.locator('.travel__actions > .button-group')), ['Found the way', 'Still lost'], `${size.name}, Lost`);
      expect(await layoutProblems(page)).toEqual([]);
      // The Lost card in the middle of the screen, so the fixed Move on bar does not cover it; the day's group above it.
      await lost.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/1121b-wilderness-day-${size.name}-light.png` });

      // The day's usual state: Found the way ends it, the Lost card goes and Mark lost joins the group, four buttons.
      await lost.getByRole('button', { name: 'Found the way' }).click();
      await expect(travel.getByRole('button', { name: 'Mark lost' })).toBeVisible();
      await expect(page.getByRole('group', { name: 'Lost' })).toHaveCount(0);
      oneShape(await group(day), ['Move', 'Spend the day looking', 'Set by hand', 'Mark lost'], `${size.name}, the day, not lost`);
      expect(await layoutProblems(page)).toEqual([]);
      // The picture without the Undo toast over the group: wait for it to go (3 s, the pointer moved off it first).
      await page.mouse.move(0, 0);
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await travel.scrollIntoViewIfNeeded();
      await travel.screenshot({ path: `test-results/layout-screens/1121b-wilderness-day-not-lost-${size.name}-light.png` });
    });
  });
}
