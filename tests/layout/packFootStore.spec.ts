// Add item on the phone's Pack, read from the campaign store (perf P5, #729; pst-14 of
// docs/design/rulings/perf-states-a-2026-12-06.md, sitting B ⚑ 13: frames 71-P2, P3, P3t of
// docs/design/mockups/december/71-perf-states-sitting-a.html, approved 2026-12-06), in a real browser on the layout page
// (`?finds=1`: the GM has sent Wren a Bronze ring; `window.__findArrives` sends another while the page is open, which
// ticks the campaign so the store reads again). What it checks, in plain words:
//   1. On a phone at 375 px, Add item stays where `PackFoot` puts it, before and after the store's next answer: at the
//      list's end, at the foot's right with no count beside it (#1133 B, K5), its own width, in the page's flow (never fixed or floating); the
//      list growing by the new row moves the foot down with it, and Add item keeps its place in the foot and its size;
//      no sideways scrolling, readable text and no serious accessibility problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openPack(page: Page) {
  await page.goto('/layout.html?as=player&coin=1&finds=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  await page.evaluate(() => document.fonts.ready);
}

type Box = { x: number; y: number; width: number; height: number };

/** Add item, Make an item (where offered) and the foot, in the page's own frame (scroll added), and where the foot sits in the list. */
async function footOf(page: Page) {
  const foot = page.locator('.pack__foot');
  await expect(foot.getByRole('button', { name: 'Add item' })).toBeVisible();
  return foot.evaluate((el) => {
    const box = (e: Element): Box => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y + window.scrollY, width: r.width, height: r.height };
    };
    const add = el.querySelector('.pack__add')!;
    const make = el.querySelector('.pack__make');
    const list = el.closest('.pack__list')!;
    // Nothing drawn in the list after the foot (a pop-up's portal or a hidden part takes no room).
    const after = [...list.children].slice([...list.children].indexOf(el) + 1).filter((c) => (c as HTMLElement).offsetHeight > 0);
    return {
      foot: box(el),
      add: box(add),
      make: make ? box(make) : null,
      list: box(list),
      positions: [getComputedStyle(el).position, getComputedStyle(add).position],
      last: after.length === 0,
    };
  });
}

/**
 * Add item where PackFoot puts it: in the foot, at its right, its own width, in the flow; no count (#1133 B, K5), so
 * Make an item, where offered, stands just before it on the same line (8 px), not in the middle of the foot.
 */
function inPlace(f: Awaited<ReturnType<typeof footOf>>) {
  expect(f.positions).toEqual(['static', 'static']);
  expect(f.last).toBe(true);
  if (f.make) {
    // On one line: their boxes overlap top to bottom (the stacked button keeps its own top, buttons.css).
    expect(f.make.y < f.add.y + f.add.height && f.add.y < f.make.y + f.make.height, 'Make on Add item’s line').toBe(true);
    expect(Math.round(f.add.x - (f.make.x + f.make.width))).toBe(8);
  }
  // At the list's end.
  expect(Math.abs(f.foot.y + f.foot.height - (f.list.y + f.list.height))).toBeLessThanOrEqual(1);
  // Inside the foot, at its right edge.
  expect(f.add.y).toBeGreaterThanOrEqual(f.foot.y);
  expect(f.add.y + f.add.height).toBeLessThanOrEqual(f.foot.y + f.foot.height + 0.5);
  expect(Math.abs(f.add.x + f.add.width - (f.foot.x + f.foot.width))).toBeLessThanOrEqual(1);
  // Its own width, never the foot's.
  expect(f.add.width).toBeLessThan(f.foot.width / 2);
  expect(f.add.height).toBeGreaterThanOrEqual(44);
}

test.describe('phone', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  // Purpose 1.
  test('Add item stays where the foot puts it, before and after the store’s next answer', async ({ page }) => {
    await openPack(page);
    await expect(page.locator('.pack__name', { hasText: 'Bronze ring' }).first()).toBeVisible();
    const before = await footOf(page);
    // The player can make an item here, so Make stands in the foot and inPlace checks it beside Add item.
    expect(before.make).not.toBeNull();
    inPlace(before);
    await page.evaluate(() => (window as unknown as { __findArrives: (n: string) => Promise<void> }).__findArrives('Moon opals'));
    await expect(page.locator('.pack__name', { hasText: 'Moon opals' }).first()).toBeVisible();
    const after = await footOf(page);
    inPlace(after);
    // The new row moves the foot down with the list; Add item keeps its place in the foot, and its size.
    expect(after.foot.y).toBeGreaterThan(before.foot.y);
    expect(after.add.x).toBeCloseTo(before.add.x, 0);
    expect(after.add.width).toBeCloseTo(before.add.width, 0);
    expect(after.add.height).toBeCloseTo(before.add.height, 0);
    expect(after.add.y - after.foot.y).toBeCloseTo(before.add.y - before.foot.y, 0);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
  });
});
