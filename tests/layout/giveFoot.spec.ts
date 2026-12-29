// The Drop sheet's foot (Give has page 97's sheet since #1672, giveSheet1672.spec.ts) (#1535; page 96, frames 96-1B and
// 96-P1, whose list of two became a row of halves with std-6; page 105, frame 105-2; #2321; docs/06, Components, Detail
// sheet), on the layout page's player with `give=crowd` (src/testing/layoutHarness.tsx). In a
// real browser on a tablet held sideways (1180 × 820), a smaller tablet (1024 × 768) and a phone (375 × 812), light
// and dark. Test pictures under test-results/layout-screens/give-foot-*.png, to be set beside the frames. Purposes, in
// plain words:
//   One foot at the sheet's end: Not now, then the main button at the right, equal halves of the foot and one height
//        (56 px or more), 8 px apart; no button at the top; in view, inside the sheet and the screen (the fault of game
//        feedback 5 and 14: the main button scrolled away).
//   Drop on a stack (Pack tab): the main button "Drop 18".
// Each: nothing scrolls sideways, no tap target under 44 px and no text under 14 px; axe finds no serious problem in
// each sheet as it opens.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet held sideways', frame: '96-1B', width: 1180, height: 820 },
  { name: 'smaller tablet', frame: '96-1B', width: 1024, height: 768 },
  { name: 'phone', frame: '96-P1', width: 375, height: 812 },
] as const;

/** A sheet rising from the foot on a phone: wait until it has (only animations that end; never more than a second). */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

const shot = async (page: Page, frame: string, width: number, scheme: string) => {
  await settled(page);
  await page.screenshot({ path: `test-results/layout-screens/give-foot-${frame}-${width}-${scheme}.png` });
};

/** The foot and its buttons, where they stand against the sheet and the screen. */
async function footOf(sheet: Locator) {
  return sheet.evaluate((card) => {
    const foot = card.lastElementChild as HTMLElement;
    const r = (el: Element) => {
      const b = el.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height };
    };
    const style = getComputedStyle(foot);
    const inner = r(foot);
    inner.left += parseFloat(style.paddingLeft);
    inner.right -= parseFloat(style.paddingRight);
    return {
      className: foot.className,
      words: [...foot.children].map((b) => b.textContent ?? ''),
      buttons: [...foot.children].map(r),
      foot: inner,
      footTop: foot.getBoundingClientRect().top,
      card: r(card),
      screen: window.visualViewport?.height ?? window.innerHeight,
      scrolls: card.scrollHeight > card.clientHeight + 1,
      tops: card.querySelectorAll('.top-action, .bottom-action, .action-bar').length,
    };
  });
}

/** The foot's rules (std-6, prt-6): Not now left of the accent, equal halves at one height, 8 px apart, all in view. */
function expectHalves(m: Awaited<ReturnType<typeof footOf>>, accent: string) {
  expect(m.className).toContain('dialog__actions');
  expect(m.words).toEqual(['Not now', accent]);
  expect(m.tops).toBe(0);
  const [notNow, main] = m.buttons;
  expect(Math.abs(notNow!.top - main!.top)).toBeLessThan(0.5);
  expect(Math.round(main!.left - notNow!.right)).toBe(8);
  expect(Math.abs(notNow!.left - m.foot.left)).toBeLessThan(1);
  expect(Math.abs(main!.right - m.foot.right)).toBeLessThan(1);
  expect(Math.abs(notNow!.width - main!.width)).toBeLessThan(1);
  for (const b of [notNow!, main!]) {
    expect(b.height).toBeGreaterThanOrEqual(56);
    // In view: inside the sheet and inside the screen.
    expect(b.top).toBeGreaterThanOrEqual(m.card.top);
    expect(b.bottom).toBeLessThanOrEqual(m.card.bottom + 0.5);
    expect(b.bottom).toBeLessThanOrEqual(m.screen + 0.5);
  }
  expect(Math.abs(notNow!.height - main!.height)).toBeLessThan(0.5);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    // Purpose: Drop on a stack (asking how many, from the Pack tab) takes the shared foot, its main button "Drop 18" at
    // the right.
    test(`Drop: Not now, then Drop 18 at the right (${size.name}, ${size.width} px, ${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/layout.html?as=player&give=crowd');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Pack');
      await page.getByRole('button', { name: /^Reed arrows/ }).click();
      await page.getByRole('button', { name: 'Drop' }).click();
      const sheet = page.getByRole('dialog', { name: 'Drop Reed arrows' });
      await expect(sheet).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      await settled(page);
      expectHalves(await footOf(sheet), 'Drop 18');
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await shot(page, `drop-${size.frame}`, size.width, scheme);
    });
  }
}
