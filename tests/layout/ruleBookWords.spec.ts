// The book's whole words behind an optional rule's ⓘ (#2493; std-39), and an adventure allowed again (#446; mockup
// december/60, frame 60-4, approved 2026-12-03), in a real browser on the layout page. Purposes:
//   1. A rule's pop-up draws each marked entry of the book, with its heading, its list and its page. With a rule of twelve
//      paragraphs and a table, the pop-up itself scrolls and no box inside it does, neither down nor sideways; its ✕ stays
//      in sight at the last line; its words end inside it. The same words while setting rules are added, on
//      Rules for this campaign and on New campaign's step. Axe finds no serious problem. At 1180 and 375 px, light and dark.
//   2. An adventure allowed again shows its rule as the GM left it: off, "changed (the book: On)"; the other one on.
//   Saves `test-results/layout-screens/rule-book-*.png` and `adventure-again-*.png`.
import { expect, type Page } from '@playwright/test';
import { TIDE_OPTIONS, TIDE_PANELS, WATCH_TABLE } from '../../src/testing/ruleWordsPack.ts';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

async function openGmRules(page: Page, query = '') {
  await page.goto(`/layout.html?as=gm${query}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
}

/** The open pop-up of this rule, settled. */
async function about(page: Page, name: string) {
  await page.getByRole('button', { name: `About ${name}` }).click();
  const dialog = page.getByRole('dialog', { name });
  await expect(dialog).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  return dialog;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`an optional rule's book words (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, deviceScaleFactor: 2 });
      const shot = (name: string) => ({ path: `test-results/layout-screens/${name}-${size.width}-${scheme}.png` });

      // Purpose 1.
      test('the whole words, a long rule scrolling in the pop-up alone', async ({ page }) => {
        await openGmRules(page);
        const file = JSON.stringify({ format: 'tabletop-pack', formatVersion: 4, meta: { id: 'fen-tides', name: 'Fen Tides', version: '0.1', kind: 'setting' }, options: TIDE_OPTIONS, gmReference: TIDE_PANELS, tables: [WATCH_TABLE] });
        await page.getByLabel('Import a file').setInputFiles({ name: 'rules.json', mimeType: 'application/json', buffer: Buffer.from(file) });
        await page.getByRole('button', { name: 'Save to your library' }).click();
        await expect(page.getByRole('heading', { name: 'Optional rules for Fen Tides' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'About Tides' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);

        const added = await about(page, 'Tides');
        const words = await added.textContent();
        await page.screenshot(shot('rule-book-added'));
        await added.getByRole('button', { name: 'Close' }).click();
        await page.getByRole('button', { name: 'Add to this campaign' }).click();

        // The same words on the campaign's own list.
        const group = page.getByRole('button', { name: /^Optional rules: Fen Tides/ });
        await group.scrollIntoViewIfNeeded();
        if ((await group.getAttribute('aria-expanded')) !== 'true') await group.click();
        const tides = await about(page, 'Tides');
        expect(await tides.textContent()).toBe(words);
        await expect(tides.getByText('High Water in Fog')).toBeVisible();
        await page.screenshot(shot('rule-book'));
        await tides.getByRole('button', { name: 'Close' }).click();

        const watch = await about(page, 'Night watch');
        await page.screenshot(shot('rule-book-long'));
        const boxes = await watch.evaluate((dialog) => {
          const all = [dialog, ...dialog.querySelectorAll('*')];
          const scrolls = (el: Element) => /auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 1;
          const scrollers = all.filter(scrolls);
          const inner = dialog.querySelector('.step-words')!.parentElement!;
          return {
            scrollers: scrollers.length,
            holdsWords: scrollers[0]?.contains(inner) ?? false,
            sideways: all.filter((el) => el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 1 && getComputedStyle(el).overflowX !== 'visible').length,
          };
        });
        expect(boxes, 'one box scrolls, the one that holds all the words; none sideways').toEqual({ scrollers: 1, holdsWords: true, sideways: 0 });
        // The page is the last line: a ▾ row's choices, with no words of their own, are not listed again.
        await expect(watch.getByText('By lot', { exact: true })).toHaveCount(0);
        await watch.getByText('p. 52', { exact: true }).scrollIntoViewIfNeeded();
        await expect(watch.getByText('p. 52', { exact: true })).toBeInViewport();
        await expect(watch.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        await page.screenshot(shot('rule-book-long-end'));
        await watch.getByRole('button', { name: 'Close' }).click();

        // The same words again on New campaign's step, the pack picked from the library.
        await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
        await page.getByRole('button', { name: 'Your campaigns' }).first().click();
        await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
        await page.getByLabel('Campaign name').fill('The Lantern Road');
        await page.getByRole('button', { name: 'Next: setting rules' }).click();
        await page.getByRole('checkbox', { name: 'Pick Fen Tides' }).click();
        await page.getByRole('button', { name: 'Next', exact: true }).click();
        const first = await about(page, 'Tides');
        expect(await first.textContent()).toBe(words);
        await page.screenshot(shot('rule-book-new-campaign'));
      });

      // Purpose 2.
      test("an adventure allowed again brings back the GM's choices (60-4)", async ({ page }) => {
        await openGmRules(page, '&supplement=1');
        const group = page.getByRole('region', { name: /^The Reed Zine, issues 1 to 7/ });
        const kind = group.getByRole('button', { name: /^Adventures, 1/ });
        await kind.scrollIntoViewIfNeeded();
        if ((await kind.getAttribute('aria-expanded')) !== 'true') await kind.click();
        const abbey = group.getByRole('switch', { name: /^The Drowned Abbey/ });
        const water = group.getByRole('switch', { name: 'Rising water' });
        await abbey.click();
        await expect(water).toBeChecked();
        await water.click();
        await expect(water).not.toBeChecked();
        await abbey.click();
        await expect(water).toHaveCount(0);
        await abbey.click();
        await expect(water).not.toBeChecked();
        await expect(group.getByRole('switch', { name: 'Lamp oil runs short' })).toBeChecked();
        const row = group.getByRole('group', { name: 'Rising water', exact: true });
        await expect(row).toContainText('changed (the book: On)');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The middle of the screen, clear of the app's bars.
        await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.screenshot(shot('adventure-again'));
      });
    });
  }
}
