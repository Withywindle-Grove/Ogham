// The find card on the Player tab (K18c of docs/specs/scene-pack.md, piece E; page 51's 51-1 A and 51-2 A, approved
// 2026-11-28, l4-4, l4-5; page 45's FD1b and FD10b, approved 2026-11-26, p45-2, p45-19), in a real browser on the layout
// page (`?finds=1`: the GM has sent Wren a Bronze ring; `none`, nothing yet, with `window.__findArrives` to send one
// while the page is open; `&longName=1`, Wren's name made long). What it checks, in plain words:
// On the new page (`new=player`; page 99, approved 2026-12-22) the card stays above the page at every width
// (docs/specs/player-tab.md, "What moves": "Find card").
//   1. On a phone the card stands above the head, even with a long name, whole on the level's tile; no sideways
//      scrolling, readable text, every target 44 px, no serious accessibility problem, in light and dark (51-1 A).
//   2. On a tablet the card stands above the head and both columns too.
//   3. On a low tablet window, and 4. on a phone, a card that arrives while she has scrolled down keeps the row under
//      her eye where it was (p45-19); at the very top it comes in where she sees it (FD10b).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const PHONE = { width: 375, height: 812 };
const TABLET = { width: 1180, height: 820 };

async function openPlayer(page: Page, finds: string, extra = '', theme: 'light' | 'dark' = 'light') {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(`/layout.html?as=player&new=player&finds=${finds}${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await expect(head(page)).toBeVisible();
  await expect(page.locator('.player-page .load-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The new page's head: the portrait and the rings. */
const head = (page: Page) => page.locator('.player-page__top');

const card = (page: Page) => page.locator('.find-card').first();
const arrives = (page: Page, name: string) => page.evaluate((n) => (window as unknown as { __findArrives: (n: string) => Promise<void> }).__findArrives(n), name);

/**
 * What the page did from now on, for the words of a failed check: each frame in which something moved (the scroll, how
 * far the page can scroll, the tops of the head and the eye's row, the card's height), and each scroll the app made.
 * A browser that only runs on GitHub (WebKit) shows its reason in no other way.
 */
async function scrollStory(page: Page): Promise<() => Promise<string>> {
  await page.evaluate(() => {
    const lines: string[] = [];
    (window as unknown as { __story: string[] }).__story = lines;
    const start = performance.now();
    const topOf = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().top.toFixed(1) ?? 'none';
    const facts = () => {
      const el = document.scrollingElement!;
      return `scroll ${window.scrollY.toFixed(1)} of ${el.scrollHeight - el.clientHeight}, head ${topOf('.player-page__top')}, row ${topOf('[data-eye]')}, card ${document.querySelector('.find-card')?.getBoundingClientRect().height.toFixed(1) ?? 'none'}`;
    };
    const say = (what: string) => lines.push(`${(performance.now() - start).toFixed(0)} ms, ${what}: ${facts()}`);
    const native = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop')!;
    Object.defineProperty(Element.prototype, 'scrollTop', {
      configurable: true,
      get() {
        return native.get!.call(this) as number;
      },
      set(to: number) {
        say(`the app sets ${(this as Element).tagName} to ${to}, before`);
        native.set!.call(this, to);
        say('after');
      },
    });
    let last = '';
    const frame = () => {
      const now = facts();
      if (now !== last) say('a frame');
      last = now;
      requestAnimationFrame(frame);
    };
    frame();
  });
  return async () => {
    // A little longer: a move that comes a moment after the card is told too.
    await page.waitForTimeout(300);
    return (await page.evaluate(() => (window as unknown as { __story: string[] }).__story)).join('\n');
  };
}

test.describe('the find card on the Player tab (K18c)', () => {
  for (const theme of ['light', 'dark'] as const) {
    // Purpose 1.
    test(`on a phone stands above the head, with a long name (${theme})`, async ({ page }) => {
      await page.setViewportSize(PHONE);
      await openPlayer(page, '1', '&longName=1', theme);
      await expect(card(page)).toBeVisible();
      const box = (await card(page).boundingBox())!;
      const top = (await head(page).boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(top.y);
      // The name is on the level's tile now (ptb-27), whole.
      await expect(page.locator('.level-tile__name')).toHaveText('Wren Fenward of the Seven Drowned Cairns, called the Unbowed');
      await page.screenshot({ path: `test-results/layout-screens/k18c-phone-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose 2.
    test(`on a tablet stands above the head and both columns too (${theme})`, async ({ page }) => {
      await page.setViewportSize(TABLET);
      await openPlayer(page, '1', '', theme);
      await expect(card(page)).toBeVisible();
      const box = (await card(page).boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual((await head(page).boundingBox())!.y);
      expect((await page.locator('.player-page__columns').boundingBox())!.y).toBeGreaterThan(box.y + box.height);
      await page.screenshot({ path: `test-results/layout-screens/k18c-tablet-${theme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }

  // Purposes 3 and 4: the card stands above the page at every width, so one check holds for each.
  for (const size of [
    { name: 'a phone', ...PHONE },
    { name: 'a low tablet window', width: 1180, height: 600 },
  ]) {
    test(`on ${size.name} the row under her eye stays put when the card arrives; at the top the card comes in where she sees it`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await openPlayer(page, 'none');
      // At the very top: the card comes in above the head, which moves down for it.
      const top = (await head(page).boundingBox())!;
      await arrives(page, 'Bronze ring');
      await expect(card(page)).toBeVisible();
      expect((await head(page).boundingBox())!.y).toBeGreaterThan(top.y);
      // Scrolled down: the next find grows the card, and the row in the middle of the screen keeps its place.
      await page.evaluate(() => window.scrollTo(0, 400));
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
      // The row her eye is on: the first of the columns' own rows (a box with no box inside it, outside the card) at or
      // below the middle of the screen. Not simply the element at the middle point: where that falls in a gap between
      // rows, it is a part that holds the card too, which moves with the card by design.
      await page.evaluate(() => {
        const mid = window.innerHeight / 2;
        const rows = [...document.querySelectorAll('.player-page__column *')].filter((el) => {
          const box = el.getBoundingClientRect();
          return box.height > 0 && box.bottom > mid && el.children.length === 0 && !el.closest('.find-card-host');
        });
        rows.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
        rows[0]?.setAttribute('data-eye', '');
      });
      const target = page.locator('[data-eye]');
      const story = await scrollStory(page);
      const was = (await target.boundingBox())!;
      await arrives(page, 'Silver key');
      await expect(card(page).getByText('Silver key')).toBeVisible();
      const now = (await target.boundingBox())!;
      expect(Math.abs(now.y - was.y), `the row stood at ${was.y}, now at ${now.y}. ${await story()}`).toBeLessThanOrEqual(1);
    });
  }
});
