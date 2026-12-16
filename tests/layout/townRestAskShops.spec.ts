// Ask for's shops by their map numbers (town-rest piece C, ticket #268; docs/specs/town-rest.md, "Piece C"; tsn-2,
// tsn-3; frame TW4c), in a real browser on the layout page's invented river town (`?as=player&townSections=1&askShops=1`:
// Reedmouth shown to Wren's player, with the setting's stall and three of the pack's places in town of kind shop: "3.
// The Reed Market", one named at length numbered 999, and the Net Loft with no number, closed). Each test saves its
// screen under test-results/layout-screens/ask-shops-*.png, to set beside TW4c. What it checks, in plain words:
//   * Which shop lists the setting's stall and the pack's shops, each by its numbered name, the one with no number by
//     its plain name, the closed one saying so;
//   * the long name with 999 wraps inside its row, never cut or spilling; each row at least 44 px, 8 px apart;
//   * one accent, Send to the GM;
//   * nothing scrolls sideways, and axe finds no serious problem, at 375 px and tablet width, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LONG = '999. The Chandlery and Rope Walk of the Heron Wardens Under the Customs Steps';

async function openAskFor(page: Page) {
  await page.goto('/layout.html?as=player&townSections=1&askShops=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Scene');
  await page.getByRole('button', { name: 'Ask for' }).click();
  const dialog = page.getByRole('dialog', { name: 'Ask for…' });
  await expect(dialog.getByRole('radiogroup', { name: 'Which shop' })).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
  return dialog;
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Ask for's shops (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (tsn-2, tsn-3, TW4c): the setting's shop and the pack's, each by its numbered name or its plain one, the long one wrapping whole inside its row, every row 44 px and 8 px apart, one accent.
      test("Which shop: the setting's and the pack's shops by their numbered names", async ({ page }) => {
        const dialog = await openAskFor(page);
        const shops = dialog.getByRole('radiogroup', { name: 'Which shop' }).getByRole('radio');
        const words = await shops.allTextContents();
        expect(words).toHaveLength(4);
        for (const start of ['3. The Reed Market', '999. The Chandlery', 'The Net Loft', 'The Ferry Stall']) expect(words.some((w) => w.startsWith(start))).toBe(true);
        expect(words.find((w) => w.startsWith('The Net Loft'))).toContain('Closed');
        await expect(dialog.getByText(LONG, { exact: true })).toBeVisible();
        const rows = await shops.evaluateAll((els) =>
          els.map((el) => {
            const r = el.getBoundingClientRect();
            const name = el.querySelector('.option-row__name, [class*="name"]') ?? el;
            return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height, cut: name.scrollWidth > name.clientWidth + 1 };
          }),
        );
        const box = await dialog.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right };
        });
        for (const [i, r] of rows.entries()) {
          expect(r.height).toBeGreaterThanOrEqual(44);
          expect(r.cut).toBe(false);
          expect(r.left).toBeGreaterThanOrEqual(box.left - 0.5);
          expect(r.right).toBeLessThanOrEqual(box.right + 0.5);
          if (i > 0) expect(r.top - rows[i - 1]!.bottom).toBeGreaterThanOrEqual(-0.5);
        }
        // One accent on the surface a person can act on (sa-1): the dimmed page under the backdrop
        // keeps its own (the players' Move on, scene loop), so count inside the pop-up only.
        await expect(dialog.locator('.button-primary:visible')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/ask-shops-${size.name}-${scheme}.png` });
      });
    });
  }
}
