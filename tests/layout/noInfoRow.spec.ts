// cef-9 (creation-entry-format, CEF2a, #705; frame 70-F4 of docs/design/mockups/december/70-creation-entry-format-sitting-a.html,
// approved 2026-12-06), in a real browser on the creation world (?as=new&creation=full&bare=1: Deep croak has no words
// of its own), walked to Languages. Deep croak's entry has nothing beyond its row, so its row shows no ⓘ; the other
// tongues keep theirs. What it checks, in plain words:
//   * a row without an ⓘ has its name in line with a row that has one, whose ⓘ stands right after its name (Francis,
//     2026-12-29; #2396);
//   * its name is not a button, and Pick picks; with no line under it, the name is in the middle of Pick's height;
//   * at 1180 × 820 and 375 px, light and dark: the layout and accessibility checks (44 px targets, no sideways
//     scroll, axe) find nothing.
// It saves pictures in test-results/layout-screens for sitting C to set beside 70-F4; not compared pixel by pixel.
// Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Scheme = 'light' | 'dark';

/** Creation in the creation world, walked to Languages (the steps before it decided later). */
async function languagesStep(page: Page, width: number, height: number, scheme: Scheme) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=new&creation=full&bare=1');
  const h1 = page.getByRole('heading', { level: 1 }).first();
  const next = () => page.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
  await next();
  await page.getByLabel('Wit', { exact: true }).fill('10');
  await page.getByLabel('Lore', { exact: true }).fill('13');
  await next();
  await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
  await expect(h1).toHaveText('Class');
  await page.getByRole('checkbox', { name: 'Pick Reed Witch' }).click();
  await expect(h1).toHaveText('Patron');
  await page.getByRole('button', { name: 'Decide later', exact: true }).click();
  await expect(h1).toHaveText('Adjust scores');
  await next();
  await expect(h1).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Wren');
  await page.getByRole('checkbox').first().click();
  await next();
  await expect(h1).toHaveText('First spells');
  await page.getByRole('button', { name: 'Decide later', exact: true }).click();
  await expect(h1).toHaveText('Gear');
  await page.getByRole('button', { name: 'Decide later', exact: true }).click();
  await expect(h1).toHaveText('Languages');
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose: a row whose entry says nothing more has no ⓘ, keeps its name in line with its neighbours, picks with
    // Pick, and the screen passes the layout and accessibility checks (frame 70-F4).
    test(`a row with no ⓘ (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
      await languagesStep(page, size.width, size.height, scheme);
      const pick = page.getByRole('checkbox', { name: 'Pick Deep croak' });
      await expect(pick).toBeVisible();
      const bare = page.locator('.pick-row').filter({ has: pick });
      await expect(bare.locator('button.pick-row__body')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Deep croak/ })).toHaveCount(0);
      await expect(bare.locator('.pick-row__name .icon')).toHaveCount(0);
      // A tongue with words keeps its ⓘ; the two names start at the same place, and the ⓘ is 8 px after its name's words.
      const withInfo = page.locator('.pick-row').filter({ has: page.locator('button.pick-row__body .icon') }).last();
      await withInfo.scrollIntoViewIfNeeded();
      // Measured from each row's own edge: on a tablet the two stand side by side (#2396).
      const words = (el: Element) => {
        const range = document.createRange();
        range.selectNode(el.firstChild!);
        const lines = [...range.getClientRects()];
        const info = el.querySelector('.icon')?.getBoundingClientRect();
        return { left: lines[0]!.left - el.closest('.pick-row')!.getBoundingClientRect().left, gap: info ? info.left - lines.at(-1)!.right : null };
      };
      const plain = await bare.locator('.pick-row__name').evaluate(words);
      const marked = await withInfo.locator('.pick-row__name').evaluate(words);
      expect(Math.abs(plain.left - marked.left)).toBeLessThanOrEqual(1);
      expect(Math.round(marked.gap!)).toBe(8);
      // With no line under it, the name stands in the middle of Pick's height (#2396).
      const middle = async (part: string) => bare.locator(part).evaluate((el) => (el.getBoundingClientRect().top + el.getBoundingClientRect().bottom) / 2);
      await expect(bare.locator('.pick-row__lines')).toHaveCount(0);
      expect(Math.abs((await middle('.pick-row__name')) - (await middle('.pick-row__pick')))).toBeLessThanOrEqual(1);
      await bare.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `test-results/layout-screens/70-F4-no-info-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await pick.click();
      await expect(pick).toHaveAttribute('aria-checked', 'true');
    });
  }
}
