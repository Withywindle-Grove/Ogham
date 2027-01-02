// The stack of toasts (std-49, page 125, frame 125-8; docs/specs/motion.md, MOT10; #2830), on the layout page's invented
// harbour, in a real browser. What it checks, in plain words:
//   1. Folded, the front toast is whole, 8 px of each one behind shows over it, and at a page's end the whole stack
//      covers no button.
//   2. Spread, every toast is whole and apart, inside the window, and the older drop's Undo is in reach.
//   3. Over a sheet on a phone, the folded stack keeps clear of the sheet, and the spread one stays in the window.
//   4. With movement on, the toasts end where the still ones stand, and a tap on the way acts; with Reduce Motion, none moves.
// Named pictures go to test-results/layout-screens (toast-stack-…). Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '375', width: 375, height: 667 },
];
const PEEK = 8;

interface Box {
  words: string;
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const boxes = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.toast')].map((t): Box => {
      const { top, bottom, left, right } = t.getBoundingClientRect();
      return { words: t.querySelector('.toast__text')!.textContent ?? '', top, bottom, left, right };
    }),
  );

/** Gifts to the stash, each told by a toast, from behind the screen: nobody taps. */
async function gifts(page: Page, names: string[]) {
  for (const name of names) {
    await page.evaluate((n) => (window as unknown as { __stashArrives: (n: string, q: number) => Promise<void> }).__stashArrives(n, 2), name);
    await expect(page.locator('.toast').first()).toContainText(name);
    // Held, so the first is still there when the last has come (tr-15).
    await page.locator('.toast').first().hover();
  }
}

/** Load, open, and one of each of these dropped there. */
async function drops(page: Page, things: string[]) {
  for (const thing of things) {
    await page.getByRole('dialog').getByRole('button', { name: `Drop 1 ${thing}` }).click();
    await expect(page.locator('.toast').first()).toContainText('Dropped');
    await page.locator('.toast').first().hover();
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the stack of toasts (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (std-49; #539): three toasts at a page's end; the folded stack shows an edge of each and covers no target.
      test('folded at a page’s end, it covers no button', async ({ page }) => {
        await page.goto('/layout.html?as=player&finds=none');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Pack');
        await gifts(page, ['Lamp oil', 'Eel knife', 'Reed rope']);
        await page.evaluate(async () => {
          window.scrollTo(0, 1e6);
          for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(() => r(null)));
        });
        const [front, second, third] = await boxes(page);
        expect(front!.words).toContain('Reed rope');
        expect(front!.top - second!.top).toBeCloseTo(PEEK, 0);
        expect(second!.top - third!.top).toBeCloseTo(PEEK, 0);
        expect(Math.max(second!.bottom, third!.bottom)).toBeLessThanOrEqual(front!.bottom);
        const covered = await page.evaluate((stack) => {
          const targets = [...document.querySelectorAll('main :is(button, a[href], input, select, textarea, label, [role=button])')]
            .filter((el) => !el.closest('.section-nav, .top-row, .toast-host'))
            .map((el) => ({ said: el.textContent, box: el.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 2 && box.height > 2);
          return { of: targets.length, over: targets.filter(({ box: b }) => b.top < stack.bottom && b.bottom > stack.top && b.left < stack.right && b.right > stack.left).map((t) => t.said) };
        }, { top: third!.top, bottom: front!.bottom, left: front!.left, right: front!.right });
        expect(covered.of).toBeGreaterThan(3);
        expect(covered.over).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/toast-stack-folded-${size.name}-${scheme}.png` });
      });

      // Purpose (std-49): a tap spreads the stack; each toast is whole and apart, in the window, and the older drop's Undo
      // takes back that drop alone. A tap elsewhere folds it and closes none.
      test('spread, each Undo is in reach', async ({ page }) => {
        await openLoad(page);
        await drops(page, ['Moss draught', 'Dry rations', 'Dry rations']);
        await page.screenshot({ path: `test-results/layout-screens/toast-stack-drops-${size.name}-${scheme}.png` });
        await page.locator('.toast__text').first().click();
        const spread = await boxes(page);
        expect(spread).toHaveLength(3);
        for (const [i, box] of spread.entries()) {
          expect(box.top).toBeGreaterThanOrEqual(0);
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(size.width);
          if (i > 0) expect(spread[i - 1]!.top - box.bottom).toBeCloseTo(8, 0);
        }
        expect(await accessibilityProblems(page, '.toast-host')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/toast-stack-spread-${size.name}-${scheme}.png` });
        await page.locator('.toast').last().getByRole('button', { name: 'Undo' }).click();
        await expect(page.locator('.toast')).toHaveCount(2);
        await expect(page.locator('.toast')).not.toContainText([spread[2]!.words]);
        await page.locator('.load-head__figure').click();
        await expect(page.locator('.toast-host--spread')).toHaveCount(0);
        await expect(page.locator('.toast')).toHaveCount(2);
      });
    });
  }
}

/** The movements of the toasts and their row now under way, the bar of a toast's own time left out. */
const moving = (page: Page) =>
  page.evaluate(
    () =>
      document.getAnimations().filter((a) => {
        const on = a.effect instanceof KeyframeEffect ? a.effect.target : null;
        return on instanceof Element && on.matches('.toast, .toast-host');
      }).length,
  );

test.describe('the stack over a phone’s sheet', () => {
  test.use({ viewport: { width: 375, height: 667 }, reducedMotion: 'reduce' });

  // Purpose (std-49, T1): with the Party stash open as a sheet, the folded stack stands clear above it, and the spread one
  // stays in the window, each Undo whole.
  test('folded it keeps clear of the sheet, spread it stays in the window', async ({ page }) => {
    await page.goto('/layout.html?as=player&finds=none');
    await page.getByRole('button', { name: /The Drowned Marches/ }).click();
    await openTab(page, 'Pack');
    await page.getByRole('button', { name: /^Party stash/i }).first().click();
    await expect(page.locator('.party-stash')).toBeVisible();
    await gifts(page, ['Lamp oil', 'Eel knife', 'Reed rope']);
    const sheet = (await page.locator('.dialog--sheet').last().boundingBox())!;
    const folded = await boxes(page);
    expect(folded).toHaveLength(3);
    for (const box of folded) expect(box.bottom).toBeLessThanOrEqual(sheet.y);
    await page.screenshot({ path: 'test-results/layout-screens/toast-stack-sheet-375-light.png' });
    await page.locator('.toast__text').first().click();
    for (const box of await boxes(page)) {
      expect(box.top).toBeGreaterThanOrEqual(0);
      expect(box.bottom).toBeLessThanOrEqual(667);
    }
    await page.screenshot({ path: 'test-results/layout-screens/toast-stack-sheet-spread-375-light.png' });
  });
});

test.describe('the stack in movement', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  // Purpose (MOT10, Reduce Motion): with it on, a toast that comes and a stack that spreads move nothing. With it off
  // they move, end where the still ones stand, and a tap on the way is an Undo at once.
  test('ends where the still one stands, and a tap on the way acts', async ({ page }) => {
    const spread: Box[][] = [];
    for (const reducedMotion of ['reduce', 'no-preference'] as const) {
      await page.emulateMedia({ reducedMotion });
      await openLoad(page);
      await drops(page, ['Moss draught', 'Dry rations']);
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity && !(a.effect as KeyframeEffect).target?.matches('.toast__bar')).map((a) => a.finished.catch(() => undefined))));
      // Slow, so that the tap below falls in the movement however busy the machine is.
      await page.addStyleTag({ content: ':root { --move-glide: 4s !important; }' });
      await page.locator('.toast__text').first().click();
      const under = await moving(page);
      if (reducedMotion === 'reduce') {
        expect(under).toBe(0);
        spread.push(await boxes(page));
        continue;
      }
      expect(under).toBeGreaterThan(0);
      const undo = (await page.locator('.toast').last().getByRole('button', { name: 'Undo' }).boundingBox())!;
      await page.evaluate(() => document.getAnimations().forEach((a) => (a.effect as KeyframeEffect).target?.matches('.toast, .toast-host') && a.finish()));
      spread.push(await boxes(page));
      expect(undo.y).toBeGreaterThan(0);
      await page.mouse.click(5, 300);
      expect(await moving(page)).toBeGreaterThan(0);
      const front = (await page.locator('.toast').first().getByRole('button', { name: 'Undo' }).boundingBox())!;
      await page.mouse.click(front.x + front.width / 2, front.y + front.height / 2);
      await expect(page.locator('.toast')).toHaveCount(1);
      await expect(page.locator('.toast')).toContainText('Moss draught');
    }
    const [still, moved] = spread;
    for (const [i, box] of moved!.entries()) {
      expect(box.top).toBeCloseTo(still![i]!.top, 0);
      expect(box.left).toBeCloseTo(still![i]!.left, 0);
    }
  });
});

/** The Pack's Load pop-up. */
async function openLoad(page: Page) {
  await page.goto('/layout.html?as=player&new=pack&p1=four&packPage=1');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await page.locator('.pack-load').click();
  await expect(page.getByRole('dialog', { name: 'Load', exact: true })).toBeVisible();
}
