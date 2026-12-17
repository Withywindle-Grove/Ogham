// The embers as the uses mark (LSC-6 #1324; spec light-speed-charge, seam 3; lsc-6, lsc-b3; frames 91-E1 and 91-E2,
// colour A, approved 2026-12-17). Two worlds of layout.html: the P1 character (?p1=1, Brannoch, whose Steady flame has
// one use a day) and Wren with the Thornhilt blade's power pinned At hand (?itemPower=1). At 1180 and 375 px, light and
// dark. Purposes, each a plain sentence:
//   1. A trait with uses shows its use left as one verdigris ember beside its name, on the name's line, with no "1 of 1
//      left" words on the row; its name for a screen reader keeps them; nothing spills sideways, and the layout and
//      accessibility checks find nothing (91-E1).
//   2. The trait's sheet keeps its use dots, each a 44 px tap holding an ember; a tap spends the use and the ember goes
//      cold (lsc-b3).
//   3. A pinned item power's line shows its note and a verdigris ember, its count heard, not shown (91-E2: every item
//      is plain).
// Each run saves its picture (`layout-screens/91-E1-uses-embers-<size>-<scheme>.png`,
// `layout-screens/91-E2-item-power-embers-<size>-<scheme>.png`), for sitting C beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 812 },
] as const;

/** The plain ember's core, as `--ember-plain` sets it (lsc-6): light #2f7a5a, dark #62c296. */
const PLAIN_CORE = { light: 'rgb(47, 122, 90)', dark: 'rgb(98, 194, 150)' } as const;

async function openWorld(page: Page, query: string, campaign: RegExp) {
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Player');
}

const coreOf = (ember: Locator) => ember.evaluate((el) => getComputedStyle(el, '::after').backgroundColor);

/** The words drawn on screen: the element's text without its words for a screen reader alone (`.visually-hidden`). */
const shownText = (el: Locator) =>
  el.evaluate((node) => {
    const copy = node.cloneNode(true) as Element;
    copy.querySelectorAll('.visually-hidden').forEach((h) => h.remove());
    return (copy.textContent ?? '').trim();
  });

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`1-2. a trait's use as a verdigris ember beside its name; the sheet's dots keep their taps (${size.name}, ${scheme})`, async ({ page }) => {
        await openWorld(page, 'as=player&p1=1', /The Storm Lantern Road/);
        const traits = page.getByRole('region', { name: 'Abilities and traits' });
        const row = traits.getByRole('button', { name: 'Steady flame, 1 of 1 left, back each day' });
        await row.scrollIntoViewIfNeeded();
        const embers = row.locator('.list-row__title .embers--plain');
        await expect(embers.locator('.embers__ember')).toHaveCount(1);
        expect(await coreOf(embers.locator('.embers__ember'))).toBe(PLAIN_CORE[scheme]);
        expect(await shownText(row)).not.toContain('left');
        // On the name's line: the ember's middle within the name's line box.
        const [title, mark] = [await row.locator('.list-row__title').boundingBox(), await embers.boundingBox()];
        expect(mark!.y + mark!.height / 2).toBeGreaterThan(title!.y);
        expect(mark!.y + mark!.height / 2).toBeLessThan(title!.y + title!.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await traits.screenshot({ path: `test-results/layout-screens/91-E1-uses-embers-${size.name}-${scheme}.png` });

        await row.click();
        const sheet = page.getByRole('dialog', { name: 'Steady flame' });
        const dots = sheet.getByRole('group', { name: 'Steady flame: 1 of 1 left' });
        const dot = dots.getByRole('button', { name: 'Use Steady flame' });
        const box = (await dot.boundingBox())!;
        expect(Math.round(box.width)).toBeGreaterThanOrEqual(44);
        expect(Math.round(box.height)).toBeGreaterThanOrEqual(44);
        await expect(dot.locator('.embers--plain .embers__ember')).toBeVisible();
        await dot.click();
        const back = sheet.getByRole('button', { name: 'Give back a use of Steady flame' });
        await expect(back.locator('.embers__spent')).toBeVisible();
      });

      test(`3. a pinned item power's line: its note and a verdigris ember (${size.name}, ${scheme})`, async ({ page }) => {
        await openWorld(page, 'as=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=1', /The Drowned Marches/);
        const block = page.getByRole('list', { name: 'Pinned item powers' });
        const line = block.locator('.pack__sub');
        expect(await shownText(line)).toBe('Casts Unmake fear');
        const ember = line.locator('.embers--plain .embers__ember');
        await expect(ember).toHaveCount(1);
        expect(await coreOf(ember)).toBe(PLAIN_CORE[scheme]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        await block.scrollIntoViewIfNeeded();
        await block.screenshot({ path: `test-results/layout-screens/91-E2-item-power-embers-${size.name}-${scheme}.png` });
      });
    });
  }
}
