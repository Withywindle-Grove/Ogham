// Spec player-sitting, piece 8 (#170; p47-2, frame 47-2 of december/47, approved by Francis 2026-11-28): the Player
// tab's Fire, Drink and Eat buttons in a real browser, as page 99 draws them (99-P1, approved 2026-12-22), on the shared
// P1-like character with arrows, bread and a draught pinned (layout.html ?as=player&new=player&p1=icons;
// src/testing/layoutP1Character.ts). Stance has no button on the row now: it is in the weapon's pop-up (ptb-27).
// Purposes:
//   Each of the three draws the icon Francis picked (Fire the striking arrows, Drink the round flask, Eat the bread), at
//   the left of its word (#1130), in the button's own text colour, so it reads in dark mode as the word does.
//   At the normal and the Larger text size, at 1180 and 375 px, in light and dark: each is a 44 px target at least,
//   88 px wide at least, its word on one line, inside its row; the page never scrolls sideways, and the layout and
//   accessibility checks find nothing.
//   Edit, with the quill, is on the cards of Your characters, not on the Player tab (tfr-4; page M1's second frame,
//   approved 2026-11-19): the stacked button, 44 by 88 px at least, at the card's right, inside the card, at 1180 and
//   375 px, reached from the new page. (From player-c6.spec.ts, whose own copy goes with today's page, #1850.)
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { ICON_SET, type SetIconName } from '../../src/ui/iconSet.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const PICKED: [RegExp, string, SetIconName][] = [
  [/^Fire /, 'Fire', 'striking-arrows'],
  [/^Drink /, 'Drink', 'round-bottom-flask'],
  [/^Eat /, 'Eat', 'bread'],
];

for (const size of SIZES) {
  test(`on Your characters, Edit is the stacked button with the quill, at the card's right (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.goto('/layout.html?as=player&new=player&p1=modes');
    await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
    await expect(page.locator('.player-page .hand-row').first()).toBeVisible();
    await expect(page.locator('.player-page').getByRole('button', { name: /^Edit/ })).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Your characters', exact: true }).click();
    const edit = page.getByRole('button', { name: /^Edit / }).first();
    await expect(edit).toBeVisible();
    await expect(edit).toHaveClass(/stacked-button/);
    await expect(edit).toHaveText('Edit');
    await expect(edit.locator('svg path').first()).toHaveAttribute('d', ICON_SET['quill-ink'].d);
    const box = (await edit.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(88);
    const card = (await edit.locator('xpath=ancestor::div[contains(concat(" ", @class, " "), " character-card ")][1]').boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
    expect(box.x).toBeGreaterThan(card.x + card.width / 2);
    expect(await layoutProblems(page)).toEqual([]);
  });
}

for (const scheme of ['light', 'dark'] as const) {
  for (const larger of [false, true]) {
    for (const size of SIZES) {
      test.describe(`${size.name}, ${scheme}${larger ? ', Larger text' : ''}`, () => {
        test.use({ colorScheme: scheme });

        test(`Fire, Drink and Eat carry their picked icons (${size.width} px)`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          await page.setViewportSize({ width: size.width, height: size.height });
          await page.goto('/layout.html?as=player&new=player&p1=icons');
          await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
          const rows = page.locator('.player-page .hand-row');
          await expect(rows.first()).toBeVisible();
          await page.evaluate(() => document.fonts.ready);

          for (const [name, word, icon] of PICKED) {
            const button = rows.getByRole('button', { name });
            await expect(button).toBeVisible();
            await expect(button).toHaveClass(/stacked-button/);
            await expect(button).toHaveText(word);
            const facts = await button.evaluate((b) => {
              const box = b.getBoundingClientRect();
              const svg = b.querySelector('svg')!;
              const words = b.querySelector('span')!;
              const lineHeight = parseFloat(getComputedStyle(words).lineHeight) || 20;
              const outer = b.closest('.hand-row')!.getBoundingClientRect();
              return {
                d: svg.querySelector('path')?.getAttribute('d') ?? null,
                width: box.width,
                height: box.height,
                inside: box.left >= outer.left - 0.5 && box.right <= outer.right + 0.5,
                oneLine: words.getBoundingClientRect().height <= lineHeight * 1.5,
                iconLeft: svg.getBoundingClientRect().right <= words.getBoundingClientRect().left + 0.5,
                iconColour: getComputedStyle(svg).fill === 'currentcolor' || getComputedStyle(svg).color === getComputedStyle(b).color,
              };
            });
            expect(facts.d, word).toBe(ICON_SET[icon].d);
            expect(facts.height, word).toBeGreaterThanOrEqual(44);
            expect(facts.width, word).toBeGreaterThanOrEqual(88);
            expect(facts.inside, word).toBe(true);
            expect(facts.oneLine, word).toBe(true);
            expect(facts.iconLeft, word).toBe(true);
            expect(facts.iconColour, word).toBe(true);
          }

          expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page, '.player-page')).toEqual([]);
        });
      });
    }
  }
}
