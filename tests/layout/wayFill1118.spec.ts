// Move on's ways take the button fill (#1118; la-1, la-2; page 79, 79-1 B and D, approved 2026-12-09), and the GM's
// Waiting for you puts a made-up item's Approve, Edit first and Decline in one group (#1121; la-4; 79-4 G2), read in a
// real browser at 375 and 1180 px, light and dark. Purposes, in plain words:
//   1. Every way button in the GM's Move on is filled with the button fill (Linen in light, Vellum in dark), as every
//      other ordinary button is.
//   2. The made-up item's Approve, Edit first and Decline are one group: one height, one width, side by side, 44 px
//      targets, the group as wide as its row (or the group's list, one under another, where the words don't fit).
//   3. Neither screen scrolls sideways, and axe finds no serious problem.
// Named pictures go to test-results/layout-screens for sitting C. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: '375', width: 375, height: 812 },
  { name: '1180', width: 1180, height: 820 },
] as const;

/** The button fill as the browser writes it, and the fill of each element the locator finds. */
async function fillsOf(page: Page, where: Locator) {
  const buttonFill = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--button-fill)';
    document.body.appendChild(probe);
    const fill = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return fill;
  });
  const found = await where.evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor));
  return { buttonFill, found };
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} px, ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose 1 and 3: every way button carries the button fill; the page passes the checks.
      test('Move on: every way button has the button fill', async ({ page }) => {
        await page.goto('/layout.html?moveOn=gm');
        const dialog = page.getByRole('dialog', { name: 'Move on: From the jetty, where to?' });
        await dialog.waitFor();
        await page.evaluate(() => document.fonts.ready);
        const { buttonFill, found } = await fillsOf(page, dialog.locator('.way-button'));
        expect(buttonFill).not.toBe('rgba(0, 0, 0, 0)');
        expect(found.length).toBeGreaterThan(1);
        for (const fill of found) expect(fill).toBe(buttonFill);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1118-way-fill-${size.name}-${scheme}.png` });
      });

      // Purpose 2 and 3: the made-up item's three buttons are one group in the GM's Waiting for you.
      test("Waiting for you: a made-up item's Approve, Edit first and Decline are one group", async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&madeUp=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        const actions = page.getByRole('group', { name: 'Lantern of the drowned ferryman for Wren of the Lantern Wardens' });
        await expect(actions).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const m = await actions.locator('.button-group').evaluate((g) => {
          const box = (el: Element) => {
            const r = el.getBoundingClientRect();
            return { left: r.left, right: r.right, top: r.top, width: r.width, height: r.height };
          };
          return { row: box(g.parentElement!), group: box(g), list: g.classList.contains('button-group--list'), buttons: [...g.children].map((b) => ({ words: (b.textContent ?? '').trim(), ...box(b) })) };
        });
        expect(m.buttons.map((b) => b.words)).toEqual(['Approve', 'Edit first', 'Decline']);
        const [first] = m.buttons;
        for (const b of m.buttons) {
          expect(Math.abs(b.width - first!.width), `one width: ${b.words}`).toBeLessThanOrEqual(1);
          expect(Math.abs(b.height - first!.height), `one height: ${b.words}`).toBeLessThanOrEqual(1);
          expect(b.height, `44 px target: ${b.words}`).toBeGreaterThanOrEqual(44);
          if (!m.list) expect(b.top, `side by side: ${b.words}`).toBe(first!.top);
        }
        expect(Math.abs(m.group.width - m.row.width), 'the group fills its row').toBeLessThanOrEqual(1);
        // The edit mark stands beside "Edit first", never over it.
        const edit = actions.getByRole('button', { name: 'Edit first' });
        const [icon, button] = await Promise.all([edit.locator('svg').boundingBox(), edit.boundingBox()]);
        expect(icon!.y + icon!.height).toBeGreaterThan(button!.y + button!.height / 2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await actions.evaluate((a) => a.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/1121-made-up-group-${size.name}-${scheme}.png` });
      });
    });
  }
}
