// The first page of character creation (#2402; page 106, frame 106-6b, approved 2026-12-28), in a real browser on the
// creation world (?as=new&creation=full). What it checks, in plain words:
//   * Guided and Freeform are two raised tiles of one size, side by side on a tablet and one under the other on a phone;
//   * one bar holds Back, the title and the menu: no link to the campaign, no Log, no line that repeats the title;
//   * Back leaves, and "Continue where you left off?" opens over the same page with its words;
//   * with Larger text no control is under 44 px and no word is cut.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light', size: 'standard' },
  { width: 1180, height: 820, scheme: 'dark', size: 'standard' },
  { width: 820, height: 1180, scheme: 'light', size: 'standard' },
  { width: 375, height: 812, scheme: 'light', size: 'standard' },
  { width: 375, height: 812, scheme: 'dark', size: 'standard' },
  { width: 375, height: 812, scheme: 'light', size: 'larger' },
] as const;

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const box = async (at: Locator) => (await at.boundingBox())!;

async function checked(page: Page, name: string) {
  await page.mouse.move(1, 1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const { width, height, scheme, size } of VIEWS) {
  const at = `${size === 'larger' ? 'larger-' : ''}${width}-${scheme}`;
  // Purpose: the page as 106-6b draws it, its way out, and the page of a character left on this device.
  test(`the first page at ${at}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.addInitScript(
      ([theme, text]) => {
        localStorage.setItem('grimoire.theme', theme);
        if (text === 'larger') localStorage.setItem('grimoire.textSize', text);
      },
      [scheme, size] as const,
    );
    await page.goto('/layout.html?as=new&creation=full');
    await page.getByRole('button', { name: /The Fen Census/ }).click();
    await tap(page, 'Create your character');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('New character');
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByText('How do you want to make them?', { exact: true })).toBeVisible();
    await expect(page.getByText(/New character in|Choose how to make/)).toHaveCount(0);
    await expect(page.locator('header:visible')).toHaveCount(1);
    await expect(page.locator('header:visible').getByRole('button')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toHaveCount(1);
    const [guided, freeform] = [await box(page.getByRole('button', { name: /^Guided/ })), await box(page.getByRole('button', { name: /^Freeform/ }))];
    expect(freeform.width).toBeCloseTo(guided.width, 0);
    expect(freeform.height).toBeCloseTo(guided.height, 0);
    if (width > 600) {
      expect(freeform.y).toBe(guided.y);
      expect(freeform.x - guided.x - guided.width).toBeCloseTo(12, 0);
    } else {
      expect(freeform.x).toBe(guided.x);
      expect(freeform.y - guided.y - guided.height).toBeCloseTo(12, 0);
    }
    await checked(page, `106-6b-first-page-${at}`);

    // Back leaves; a character left part-way is offered over the same page the next time.
    await tap(page, 'Back');
    await tap(page, 'Create your character');
    await page.getByRole('button', { name: /^Guided/ }).click();
    await page.getByRole('checkbox', { name: 'Pick Kindred, then calling', exact: true }).click();
    await tap(page, 'More');
    await page.getByRole('dialog', { name: 'More' }).getByRole('button', { name: /^Save and leave/ }).click();
    await tap(page, 'Create your character');
    const kept = page.getByRole('dialog', { name: 'Continue where you left off?' });
    await expect(kept).toContainText('You left a character on this device today:');
    await expect(kept.getByRole('button', { name: 'Start again', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, includeHidden: true })).toHaveText('New character');
    await checked(page, `106-nd-first-page-kept-${at}`);
    // Closed, the picks stay and the page is there to choose from.
    await kept.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: /^Freeform/ }).click();
    await expect(page.getByLabel('Name', { exact: true })).toBeVisible();
  });
}
