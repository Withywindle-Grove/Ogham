// What the layout checks of Memorise and Pray share (memorise-104.spec.ts, pray-104.spec.ts; #2138; page 104): the
// sizes, the way in, and what holds in every state of the one pop-up (`SpellLevelsSheet`).
import { expect, type Locator, type Page } from '@playwright/test';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

export const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
export type Scheme = 'light' | 'dark';

/** The Magic tab, then its Memorise or Pray tile ("Pray, in disfavour" too). `scene`: the layout world's flags. */
export async function openLevels(page: Page, scheme: Scheme, name: 'Memorise' | 'Pray', scene: string, larger = false): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&embers=${name === 'Pray' ? 'divine' : 'arcane'}&magicTab=1&${scene}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Magic');
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: new RegExp(`^${name}`) }).click();
  const sheet = page.getByRole('dialog', { name, exact: true });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, name);
  return sheet;
}

/** A named picture in test-results/layout-screens, to lay beside the approved frame. */
export const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2138-${name}.png`, animations: 'disabled' });

export const boxOf = async (part: Locator) => (await part.boundingBox())!;
export const tilesOf = (sheet: Locator, atLeast: number) => allOf(sheet.getByRole('group', { name: 'Spell levels' }).getByRole('button'), { atLeast });

/** Every button is a 44 px target inside the pop-up's width, and the page's own checks find nothing. */
export async function sound(page: Page, sheet: Locator) {
  const edge = await boxOf(sheet);
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 2 })) {
    const box = await boxOf(button);
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'the pop-up does not scroll sideways').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** The tiles stand `perRow` in a row, each as wide as the next. */
export async function strip(sheet: Locator, count: number, perRow: number) {
  const boxes = await Promise.all((await tilesOf(sheet, count)).map(boxOf));
  expect(boxes).toHaveLength(count);
  boxes.forEach((box, i) => {
    expect(Math.abs(box.width - boxes[0]!.width), 'the tiles share one width').toBeLessThanOrEqual(1);
    const first = boxes[i - (i % perRow)]!;
    expect(Math.abs(box.y - first.y), `tile ${i + 1} stands in its row`).toBeLessThanOrEqual(0.5);
    if (i % perRow > 0) expect(box.x, `tile ${i + 1} stands beside the one before it`).toBeGreaterThan(boxes[i - 1]!.x);
  });
}
