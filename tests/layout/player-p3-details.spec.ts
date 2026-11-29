// Details as frame P3 draws it (pss-1, pib-3; december/14, "opened" panel, approved 2026-11-27), on the shared P1-like
// character with long words and a Background from the kindred's list (`layout.html?as=player&p1=details`,
// src/testing/layoutP1Character.ts), on a tablet and at 375 px, light and dark. Purposes, each a plain sentence:
//   1. Opened, the lines come in P3's order: Motto, Kindred, Class, the alignment (the pack's "Leaning"), Background,
//      then the backstory under its "Backstory" label.
//   2. Each entry name is a tap named "<name>: open its entry", at least 44 px tall and 8 px clear of the next name's
//      tap, in the quiet link's look (plf-10; page 53, frame 53-3 B, approved 2026-11-29): a solid underline in the
//      accent, the words in the accent, no box; and the line's words follow it on the same line.
//   3. Long words stay inside the column: nothing spills sideways, and the page's own checks find nothing.
//   4. A tap on an entry name opens its entry, and Details stays open under it.
//   5. A 64-character kindred's name (`p1=detailslong`) wraps with its sentence, underlined on each of its lines, inside
//      the column, its tap still 44 px on each line, and the line's words follow it (53-3 B at 375 px).
//   6. Reached with Tab, a name shows the app's own focus ring (finding 6), and Enter opens its entry.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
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
    test.describe(`Details as P3 draws it, ${size.name}, ${scheme}`, () => {
      test.use({ colorScheme: scheme, viewport: { width: size.width, height: size.height } });

      test(`1-3. P3's lines, their entry taps and long words, whole (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page);
        const labels = await details(page).locator('.book-line > .book-label').allTextContents();
        expect(labels).toEqual(['Motto', 'Kindred', 'Class', 'Leaning', 'Background', 'Backstory']);
        const names = ['Bog folk', 'Lantern Warden', 'Lantern', 'Eel catcher'];
        for (const name of names) {
          const tap = details(page).getByRole('button', { name: `${name}: open its entry` });
          await expect(tap).toBeVisible();
          const box = (await tap.boundingBox())!;
          expect(box.height).toBeGreaterThanOrEqual(43.5);
          const look = await tap.evaluate((el) => {
            const style = getComputedStyle(el);
            const accent = document.createElement('span');
            accent.style.color = 'var(--accent)';
            el.closest('.book-line')!.appendChild(accent);
            const want = getComputedStyle(accent).color;
            accent.remove();
            return {
              underline: style.textDecorationLine,
              underlineStyle: style.textDecorationStyle,
              underlineColour: style.textDecorationColor,
              colour: style.color,
              border: style.borderTopWidth,
              boxed: el.classList.contains('tap-value'),
              want,
            };
          });
          expect(look.boxed).toBe(false);
          expect(look.underline).toBe('underline');
          expect(look.underlineStyle).toBe('solid');
          expect(look.colour).toBe(look.want);
          expect(['currentcolor', look.want]).toContain(look.underlineColour);
          expect(look.border).toBe('0px');
        }
        // Each name's tap 8 px clear of the next (P3's names sit on lines of their own).
        const taps = await Promise.all(names.map(async (name) => (await details(page).getByRole('button', { name: `${name}: open its entry` }).boundingBox())!));
        for (let i = 1; i < taps.length; i++) expect(taps[i]!.y - (taps[i - 1]!.y + taps[i - 1]!.height)).toBeGreaterThanOrEqual(7.5);
        // The Kindred line holds its label, the name's tap and the entry's own short line, in that order.
        const kindred = details(page).locator('.book-line').nth(1);
        const words = (await kindred.textContent()) ?? '';
        expect(words).toBe('Kindred Bog folk. Short, damp and hard to drown.');
        // Long words stay inside the column.
        const outside = await details(page).evaluate((el) => {
          const edge = el.getBoundingClientRect().right;
          return [...el.querySelectorAll('.book-line, [role="button"]')].filter((l) => l.getBoundingClientRect().right > edge + 1).length;
        });
        expect(outside).toBe(0);
        const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(spill).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, 'section[aria-label="Details"]')).toEqual([]);
        await details(page).screenshot({ path: `test-results/p3-details-${size.name}-${scheme}.png` });
        await details(page).screenshot({ path: `test-results/layout-screens/53-3-details-names-${size.name}-${scheme}.png` });
        // With no Motto the Kindred's name is the first line: its tap stays 8 px clear of the heading row's. (The Motto
        // line is taken out of the page for this one measure, last, after the pictures.)
        const underHeading = await details(page).evaluate((el) => {
          const fold = el.querySelector('.player-details__fold')!.getBoundingClientRect();
          const motto = el.querySelector('.player-details > .book-line')!;
          const kept = motto.cloneNode(true);
          const parent = motto.parentElement!;
          const next = motto.nextSibling;
          motto.remove();
          const tap = el.querySelector('[role="button"]')!.getBoundingClientRect();
          parent.insertBefore(kept, next);
          return tap.top - fold.bottom;
        });
        expect(underHeading).toBeGreaterThanOrEqual(7.5);
      });

      test(`4. an entry name opens its entry; Details stays open (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page);
        await details(page).getByRole('button', { name: 'Eel catcher: open its entry' }).click();
        const entry = page.getByRole('dialog', { name: 'Eel catcher' });
        await expect(entry).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await entry.getByRole('button', { name: 'Close' }).first().click();
        await expect(details(page).getByRole('button', { name: 'Details' })).toHaveAttribute('aria-expanded', 'true');
      });

      test(`5. a 64-character name wraps, underlined on each line, inside the column (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page, 'detailslong');
        const name = 'Bog folk of the Seven Drowned Lanterns below the Old Water Gates';
        expect(name).toHaveLength(64);
        const tap = details(page).getByRole('button', { name: `${name}: open its entry` });
        await expect(tap).toBeVisible();
        const shape = await tap.evaluate((el) => {
          const column = el.closest('.player-details')!.getBoundingClientRect();
          const lines = [...el.getClientRects()];
          const label = el.closest('.book-line')!.querySelector('.book-label')!.getBoundingClientRect();
          return {
            display: getComputedStyle(el).display,
            underline: getComputedStyle(el).textDecorationLine,
            lines: lines.map((r) => ({ top: r.top, height: r.height, left: r.left, right: r.right })),
            inside: lines.every((r) => r.left >= column.left - 1 && r.right <= column.right + 1),
            // The name starts on its label's line, as the frame draws it.
            withLabel: Math.abs(lines[0]!.top + lines[0]!.height / 2 - (label.top + label.height / 2)) <= 2,
          };
        });
        expect(shape.display).toBe('inline');
        expect(shape.underline).toBe('underline');
        if (size.name === 'phone') expect(shape.lines.length).toBeGreaterThan(1);
        for (const line of shape.lines) expect(line.height).toBeGreaterThanOrEqual(43.5);
        expect(shape.inside).toBe(true);
        expect(shape.withLabel).toBe(true);
        const kindred = details(page).locator('.book-line').nth(1);
        expect(await kindred.textContent()).toBe(`Kindred ${name}. Short, damp and hard to drown.`);
        const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(spill).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, 'section[aria-label="Details"]')).toEqual([]);
        await details(page).screenshot({ path: `test-results/layout-screens/53-3-details-long-name-${size.name}-${scheme}.png` });
      });

      test(`6. a name reached with Tab shows the focus ring, and Enter opens its entry (${size.name}, ${scheme})`, async ({ page }) => {
        await openDetails(page);
        const fold = details(page).getByRole('button', { name: 'Details' });
        await fold.focus();
        // From the heading, Tab goes to the first name in the lines (the Motto line has none).
        await page.keyboard.press('Tab');
        const tap = details(page).getByRole('button', { name: 'Bog folk: open its entry' });
        await expect(tap).toBeFocused();
        const ring = await tap.evaluate((el) => {
          const style = getComputedStyle(el);
          const probe = document.createElement('span');
          probe.style.color = 'var(--outline)';
          document.body.appendChild(probe);
          const outline = getComputedStyle(probe).color;
          probe.remove();
          return { focusVisible: el.matches(':focus-visible'), style: style.outlineStyle, width: style.outlineWidth, colour: style.outlineColor, outline };
        });
        expect(ring.focusVisible).toBe(true);
        expect(ring.style).toBe('solid');
        expect(ring.width).toBe('3px');
        expect(ring.colour).toBe(ring.outline);
        await details(page).screenshot({ path: `test-results/layout-screens/53-3-details-focus-${size.name}-${scheme}.png` });
        await page.keyboard.press('Enter');
        await expect(page.getByRole('dialog', { name: 'Bog folk' })).toBeVisible();
      });
    });
  }
}
