// Details as frame P3 draws it (pss-1, pib-3; december/14, "opened" panel, approved 2026-11-27), sitting closer as page
// 72 draws it (fx2-4, item 1; frames 72-A1 and 72-P1, approved 2026-12-07), on the shared P1-like character with long
// words and a Background from the kindred's list (`layout.html?as=player&p1=details`, src/testing/layoutP1Character.ts),
// on a tablet (1180 × 820), the PC and at 375 px, light and dark. Purposes, each a plain sentence:
//   1. Opened, the lines come in P3's order: Motto, Kindred, Class, the alignment (the pack's "Leaning"), Background,
//      then the backstory under its "Backstory" label.
//   2. A line that opens an entry is one button, the whole row, at least 44 px high, named like "Class: Lantern Warden.
//      Open"; its name underlined in the accent; the lines sit 8 px apart (72-A1).
//   3. Long words stay inside the column: nothing spills sideways, and the page's own checks find nothing.
//   4. A tap on an entry's row opens its entry, and Details stays open under it.
//   5. A 64-character kindred's name (`p1=detailslong`) wraps with its line inside the column, the row still one
//      button at least 44 px high, and the line's words follow it.
//   6. Reached with Tab, a row shows the app's own focus ring, and Enter opens its entry.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const details = (page: Page) => page.getByRole('region', { name: 'Details' });

async function openDetails(page: Page, flag = 'details') {
  await page.goto(`/layout.html?as=player&p1=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const fold = details(page).getByRole('button', { name: 'Details' });
  await fold.scrollIntoViewIfNeeded();
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test.describe(`Details as P3 and 72-A1 draw it, ${size.name}, ${scheme}`, () => {
      test.use({ colorScheme: scheme, viewport: { width: size.width, height: size.height } });

      test(`1-3. P3's lines, each entry's row one 44 px button, 8 px apart, long words whole (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page);
        const labels = await details(page).locator('.book-line > .book-label').allTextContents();
        expect(labels).toEqual(['Motto', 'Kindred', 'Class', 'Leaning', 'Background', 'Backstory']);
        const rows = ['Kindred: Bog folk', 'Class: Lantern Warden', 'Leaning: Lantern', 'Background: Eel catcher'];
        for (const name of rows) {
          const tap = details(page).getByRole('button', { name: `${name}. Open` });
          await expect(tap).toBeVisible();
          const look = await tap.evaluate((el) => {
            const holder = el.closest('.player-details')!;
            const column = holder.getBoundingClientRect();
            const pad = getComputedStyle(holder);
            const box = el.getBoundingClientRect();
            const name = el.querySelector('.player-details__name')!;
            const accent = document.createElement('span');
            accent.style.color = 'var(--accent)';
            el.appendChild(accent);
            const want = getComputedStyle(accent).color;
            accent.remove();
            return {
              tag: el.tagName,
              height: box.height,
              // The whole row: from the column's start to its end.
              whole:
                Math.abs(box.left - (column.left + parseFloat(pad.borderLeftWidth) + parseFloat(pad.paddingLeft))) <= 1 &&
                Math.abs(box.right - (column.right - parseFloat(pad.borderRightWidth) - parseFloat(pad.paddingRight))) <= 1,
              underline: getComputedStyle(name).textDecorationLine,
              underlineColour: getComputedStyle(name).textDecorationColor,
              border: getComputedStyle(el).borderTopWidth,
              want,
            };
          });
          expect(look.tag).toBe('BUTTON');
          expect(look.height).toBeGreaterThanOrEqual(43.5);
          expect(look.whole).toBe(true);
          expect(look.underline).toBe('underline');
          expect(look.underlineColour).toBe(look.want);
          expect(look.border).toBe('0px');
        }
        // 8 px between lines (72-A1), each line's box to the next.
        const gaps = await details(page).evaluate((el) => {
          const lines = [...el.querySelectorAll('.player-details > .book-line')].map((l) => l.getBoundingClientRect());
          return lines.slice(1).map((r, i) => r.top - lines[i]!.bottom);
        });
        for (const gap of gaps) expect(Math.abs(gap - 8)).toBeLessThanOrEqual(0.5);
        const kindred = details(page).locator('.book-line').nth(1);
        expect(await kindred.textContent()).toBe('Kindred Bog folk. Short, damp and hard to drown.');
        // Long words stay inside the column.
        const outside = await details(page).evaluate((el) => {
          const edge = el.getBoundingClientRect().right;
          return [...el.querySelectorAll('.book-line')].filter((l) => l.getBoundingClientRect().right > edge + 1).length;
        });
        expect(outside).toBe(0);
        const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(spill).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, 'section[aria-label="Details"]')).toEqual([]);
        await details(page).screenshot({ path: `test-results/layout-screens/72-A1-details-${size.name}-${scheme}.png` });
      });

      test(`4. an entry's row opens its entry; Details stays open (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page);
        await details(page).getByRole('button', { name: 'Background: Eel catcher. Open' }).click();
        const entry = page.getByRole('dialog', { name: 'Eel catcher' });
        await expect(entry).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await entry.getByRole('button', { name: 'Close' }).first().click();
        await expect(details(page).getByRole('button', { name: 'Details' })).toHaveAttribute('aria-expanded', 'true');
      });

      test(`5. a 64-character name wraps inside the column, its row one 44 px button (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page, 'detailslong');
        const name = 'Bog folk of the Seven Drowned Lanterns below the Old Water Gates';
        expect(name).toHaveLength(64);
        const tap = details(page).getByRole('button', { name: `Kindred: ${name}. Open` });
        await expect(tap).toBeVisible();
        const shape = await tap.evaluate((el) => {
          const column = el.closest('.player-details')!.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          const lines = [...el.querySelector('.player-details__name')!.getClientRects()];
          return { height: box.height, lines: lines.length, inside: box.left >= column.left - 1 && box.right <= column.right + 1 };
        });
        if (size.name === 'phone') expect(shape.lines).toBeGreaterThan(1);
        expect(shape.height).toBeGreaterThanOrEqual(43.5);
        expect(shape.inside).toBe(true);
        expect(await tap.textContent()).toBe(`Kindred ${name}. Short, damp and hard to drown.`);
        const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(spill).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, 'section[aria-label="Details"]')).toEqual([]);
        await details(page).screenshot({ path: `test-results/layout-screens/72-A1-details-long-name-${size.name}-${scheme}.png` });
      });

      test(`6. a row reached with Tab shows the focus ring, and Enter opens its entry (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page);
        const fold = details(page).getByRole('button', { name: 'Details' });
        await fold.focus();
        // From the heading, Tab goes to the first row with an entry (the Motto line has none).
        await page.keyboard.press('Tab');
        const tap = details(page).getByRole('button', { name: 'Kindred: Bog folk. Open' });
        await expect(tap).toBeFocused();
        const ring = await tap.evaluate((el) => {
          const style = getComputedStyle(el);
          const probe = document.createElement('span');
          probe.style.color = 'var(--outline)';
          document.body.appendChild(probe);
          const outline = getComputedStyle(probe).color;
          probe.remove();
          return { focusVisible: el.matches(':focus-visible'), style: style.outlineStyle, colour: style.outlineColor, outline };
        });
        expect(ring.focusVisible).toBe(true);
        expect(ring.style).toBe('solid');
        expect(ring.colour).toBe(ring.outline);
        await page.keyboard.press('Enter');
        await expect(page.getByRole('dialog', { name: 'Bog folk' })).toBeVisible();
      });
    });
  }
}
