// The book's one look on every gallery section (retro of the creation entry format loop, finding 1). The screens a
// spec lists were checked from a list made by hand (cef10Screens.spec.ts), and two readers the spec named (At hand's
// sheets, the status pop-up) kept their lines 12 px apart. This walks the whole gallery instead, so a reader added
// later is measured the day its specimen lands. Purposes, in plain words:
//   1. On every gallery section, at the phone and tablet widths, light and dark: every book sub-heading (and each
//      screen heading that reads its tokens) is 700, in ink in light and muted in dark; every book label is in the book
//      label's colour; labelled lines one under the other sit 8 px apart.
//   2. The walk measures something: a gallery with no book look at all would pass by measuring nothing.
// Every name the gallery draws is invented (hard rule 2).
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { lookProblems, SUBHEADS } from './bookLookChecks.ts';
import { allOf } from './checks.ts';

const WIDTHS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const;
const THEMES = ['light', 'dark'] as const;

/**
 * Faults found when the walk was built, each with its open ticket. Any other fault fails the test. A listed fault that
 * goes away prints a note (the entry is then stale: remove it on a branch that is not a fix branch).
 */
const KNOWN: Record<string, string> = {
  // #870: the burden pop-up's labelled lines touch (`.breakdown-sheet p { margin: 0 }`).
  'pack-load: "Treasure Not carrying treasure" (book-line) then "Limit 900 coins’ weight of tre" (book-line): 0.0 px apart': '#870',
};

for (const size of WIDTHS) {
  for (const theme of THEMES) {
    test(`the book look holds on every gallery section (${size.name}, ${theme})`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto(`/gallery.html?theme=${theme}`);
      await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const faults: string[] = [];
      let measured = 0;
      for (const section of await allOf(page.locator('.gallery__section'), { atLeast: 1 })) {
        const id = await section.getAttribute('id');
        const found = await lookProblems(section, theme, SUBHEADS);
        measured += found.heads + found.labels + found.pairs;
        faults.push(...found.faults.map((fault) => `${id}: ${fault}`));
      }
      expect(faults.filter((fault) => !(fault in KNOWN))).toEqual([]);
      // A known fault that went away is a note, not a failure: its fix- branch may only add or remove `.fails` tests
      // (bq-6, scripts/guard-tests.mjs), so the entry comes out on the next branch that is not a fix branch.
      for (const gone of Object.keys(KNOWN).filter((fault) => !faults.includes(fault))) {
        test.info().annotations.push({ type: 'stale known fault', description: `${KNOWN[gone]}: remove "${gone}"` });
        console.log(`Stale known fault (${KNOWN[gone]}): remove its entry from bookLookEverywhere.spec.ts`);
      }
      expect(measured).toBeGreaterThan(0);
    });
  }
}
