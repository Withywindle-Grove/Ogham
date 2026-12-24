// The GM's header folds and comes back (FB-6, #1372; ff-4, ff-5; page 94, frames 94-3, 94-4 and 94-6 approved by Francis
// 2026-12-18, 94-P2 by Claude; on the new Scene's header, #1670), on the layout page's invented harbour and causeway,
// the GM signed in. What it checks, in plain words:
//   1. 94-3: at the top of the page the header is whole: no strip.
//   2. 94-4: scrolled down past the page's first tiles, the header is the slim strip: the turn in the diagram's place (the
//      campaign's name in its spoken words), Next turn before the "!", 44 px; the session, the day, the diagram and ⋯ go.
//   3. A scroll up of about 150 px brings the whole header back over the page (94-5's band went with #1670); a shorter one
//      does not; a scroll down folds it again; the page never jumps as it turns.
//   4. 94-6: after the strip's Next turn brings a new urgent item (the rest due), the header is back with the lit "!", and
//      no pop-up opens.
//   5. 94-P2: on a phone the strip is ≡, "Turn …", Next turn and the "!" on one line; a scroll up never brings the header
//      back, and at the top it stands again; the page keeps its place, though the strip is lower.
//   6. An open ⋯ holds the header while the page scrolls; a focus in what folds away goes to the strip's Next turn.
//   7. Nothing scrolls sideways, no target under 44 px, and axe finds no serious problem, light and dark.
// Named pictures go to test-results/layout-screens for sitting C (fb6-94-…). Every name is invented (hard rule 2).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTimeOptions } from './depart.ts';

const HARBOUR = /The Drowned Marches of the Lantern Coast/;

async function openGm(page: Page, flags: string, campaign: RegExp) {
  await page.goto(`/layout.html?as=gm&${flags}`);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await expect(whole(page)).toBeVisible();
  await expect(page.locator('.scene-page')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const row = (page: Page) => page.locator('.top-row').first();
const strip = (page: Page) => row(page).locator('.top-row__fold-turn');
/** The whole header: its day stands in the row. */
const whole = (page: Page) => row(page).locator('.scene-bar__date');

/** Scrolls the window to `y`, in steps, as a finger or a wheel does, and lets a frame pass. */
async function scrollTo(page: Page, y: number) {
  await page.evaluate(async (to) => {
    const from = window.scrollY;
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      window.scrollTo(0, from + ((to - from) * i) / steps);
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
  }, y);
}

/** Room under the page, so there is a way to scroll past its tiles and back. */
const room = (page: Page) => page.addStyleTag({ content: '.gm__main { padding-bottom: 1200px !important; }' });

/** Scrolls well past the page's first tiles, until the strip shows; gives where the window stands. */
async function scrollDown(page: Page) {
  await room(page);
  const y = 800;
  await expect
    .poll(async () => {
      await scrollTo(page, y);
      return strip(page).count();
    })
    .toBe(1);
  await expect(strip(page)).toBeVisible();
  return page.evaluate(() => window.scrollY);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the GM's header folds (1180 px, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme });

    // Purpose (94-3): at the top of the page nothing has folded.
    test('at the top: whole', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      await expect(strip(page)).toHaveCount(0);
      await expect(row(page).locator('.time-diagram')).toBeVisible();
      if (scheme === 'light') await page.screenshot({ path: 'test-results/layout-screens/fb6-94-3-top-1180-light.png' });
    });

    // Purpose (94-4, ff-5; #1670): scrolled past the first tiles, the strip holds the turn and Next turn before the "!", and
    // the header's own parts leave it; the campaign's name is still in the title's spoken words.
    test('scrolling down: the slim strip', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      await scrollDown(page);
      await expect(whole(page)).toHaveCount(0);
      await expect(row(page).locator('.scene-bar__session, .time-diagram')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Time options' })).toHaveCount(0);
      await expect(strip(page)).toHaveText(/, turn 1$/);
      await expect(row(page).locator('.top-row__title')).toContainText('The Drowned Marches of the Lantern Coast');
      const next = row(page).getByRole('button', { name: 'Next turn' });
      await expect(next).toBeVisible();
      const urgent = row(page).getByRole('button', { name: /^Urgent/ });
      expect((await next.boundingBox())!.x).toBeLessThan((await urgent.boundingBox())!.x);
      expect((await next.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/fb6-94-4-strip-1180-${scheme}.png` });
      // A tap on the strip's Next turn moves the turn on and leaves the page where it was (the page's scroll padding once
      // scrolled it up about 260 px as the button took the focus).
      const y = await page.evaluate(() => window.scrollY);
      await next.click();
      await expect(strip(page)).toHaveText(/, turn 2$/);
      expect(await page.evaluate(() => window.scrollY)).toBe(y);
    });

    // Purpose (ff-4; #1670): a scroll up of about 150 px brings the whole header back, with Next turn still before the "!"; a
    // shorter one does not; scrolling down folds it again; the page under it does not move as it turns.
    test('scrolling up: the header comes back', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      const y = await scrollDown(page);
      await scrollTo(page, y - 60);
      await expect(whole(page)).toHaveCount(0);
      const card = () => page.locator('.scene-page').evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      const before = await card();
      await scrollTo(page, y - 200);
      await expect(whole(page)).toBeVisible();
      await expect(strip(page)).toHaveCount(0);
      expect(Math.abs((await card()) - before)).toBeLessThanOrEqual(1);
      // Next turn stays in reach (ff-4), where the strip had it: after ⋯, before the "!".
      const [menu, next, urgent] = await Promise.all(
        [page.getByRole('button', { name: 'Time options' }), row(page).getByRole('button', { name: 'Next turn' }), row(page).getByRole('button', { name: /^Urgent/ })].map(async (l) => (await l.boundingBox())!),
      );
      expect(menu!.x + menu!.width).toBeLessThanOrEqual(next!.x + 1);
      expect(next!.x + next!.width).toBeLessThanOrEqual(urgent!.x + 1);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row')).toEqual([]);
      if (scheme === 'light') await page.screenshot({ path: 'test-results/layout-screens/fb6-scroll-up-1180-light.png' });
      await scrollTo(page, y - 150);
      await expect(strip(page)).toBeVisible();
      await scrollTo(page, 0);
      await expect(whole(page)).toBeVisible();
      await expect(strip(page)).toHaveCount(0);
    });

    // Purpose (94-6; F-082 ruled 17 Dec; page 92 ⚑5): a new urgent item (the rest due, after the strip's Next turn) brings
    // the header back with the lit "!", and no pop-up opens by itself. The window never moves up, so only the alert can
    // bring it. 520 px tall.
    test('a new urgent item: the header comes back, the "!" lit', async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 520 });
      await openGm(page, '', /The Weary Causeway/);
      await page.addStyleTag({ content: 'html { overflow-anchor: none; }' });
      await expect(row(page).getByRole('button', { name: /^Urgent, [1-9]/ })).toHaveCount(0);
      const y = await scrollDown(page);
      await row(page).getByRole('button', { name: 'Next turn' }).click();
      await expect(row(page).getByRole('button', { name: /^Urgent, [1-9]\d* waiting$/ })).toBeVisible();
      await expect(whole(page)).toBeVisible();
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(y);
      await expect(page.getByRole('dialog')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/fb6-94-6-alert-1180-${scheme}.png` });
    });
  });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the GM's strip on a phone (375 px, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

    // Purpose (94-P2, ff-5; #1670): on a phone the strip is ≡, "Turn …", Next turn and the "!" on one line, nothing
    // sideways; a scroll up keeps the strip; at the top the two lines stand again, and the header never flickers between.
    test('the strip, and no header on a scroll up', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      const y = await scrollDown(page);
      await expect(strip(page)).toHaveText(/^Turn \d+$/);
      const parts = [row(page).getByRole('button', { name: 'Menu' }), strip(page), row(page).getByRole('button', { name: 'Next turn' }), row(page).getByRole('button', { name: /^Urgent/ })];
      const boxes: { x: number; y: number; width: number; height: number }[] = [];
      for (const part of parts) boxes.push((await part.boundingBox())!);
      boxes.slice(1).forEach((b, i) => expect(b.x).toBeGreaterThanOrEqual(boxes[i]!.x + boxes[i]!.width - 1));
      const middles = boxes.map((b) => b.y + b.height / 2);
      expect(Math.max(...middles) - Math.min(...middles)).toBeLessThanOrEqual(12);
      await expect(row(page).getByRole('button', { name: /^(Notices|Messages)/ })).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/fb6-94-P2-strip-375-${scheme}.png` });
      await scrollTo(page, y - 200);
      await expect(strip(page)).toBeVisible();
      await expect(whole(page)).toHaveCount(0);
      await scrollTo(page, 0);
      await expect(whole(page)).toBeVisible();
      await expect(strip(page)).toHaveCount(0);
    });

    // Purpose (#1670): the strip is a line lower than the phone's whole header, and the page under it keeps its place as
    // the header folds and as it stands again. Scroll anchoring is off: Chromium hides a jump with it, WebKit has none.
    test('the page does not jump as the header folds', async ({ page }) => {
      await openGm(page, 'placePage=spot&session=running', HARBOUR);
      await page.addStyleTag({ content: 'html { overflow-anchor: none; }' });
      const card = () => page.locator('.scene-page').evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
      const [before, high] = [await card(), (await row(page).boundingBox())!.height];
      await scrollDown(page);
      expect((await row(page).boundingBox())!.height).toBeLessThan(high - 8);
      expect(Math.abs((await card()) - before)).toBeLessThanOrEqual(1);
      await scrollTo(page, 0);
      await expect(whole(page)).toBeVisible();
      expect(Math.abs((await card()) - before)).toBeLessThanOrEqual(1);
    });
  });
}

for (const width of [820, 768, 620] as const) {
  // Purpose (ff-4; #1670; messy data): on a narrower window the header that comes back, with ⋯, Next turn and the "!" beside
  // session 12, turn 148, keeps every part inside the window and none over another.
  test(`the header that comes back holds its parts (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    await openGm(page, 'placePage=spot&session=running&daylight=1&scene=messy', HARBOUR);
    const y = await scrollDown(page);
    await scrollTo(page, y - 200);
    await expect(whole(page)).toBeVisible();
    await expect(row(page).getByRole('button', { name: 'Next turn' })).toBeVisible();
    const boxes = await row(page).evaluate((el) =>
      ['.top-row__group:not(.top-row__group--end)', '.scene-bar__session', '.time-diagram', '.scene-bar__date', '.top-row__group--end'].map((part) => {
        const box = el.querySelector(part)!.getBoundingClientRect();
        return { part, left: box.left, right: box.right, top: box.top, bottom: box.bottom };
      }),
    );
    for (const [i, a] of boxes.entries()) {
      expect(a.left, a.part).toBeGreaterThanOrEqual(0);
      expect(a.right, a.part).toBeLessThanOrEqual(width);
      for (const b of boxes.slice(i + 1)) expect(a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5, `${a.part} over ${b.part}`).toBe(false);
    }
    expect(await layoutProblems(page)).toEqual([]);
  });
}

test.describe('the fold and what is in the hand (1180 px)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light', reducedMotion: 'reduce' });

  // Purpose (#1670): ⋯ stands in the header now, so while its menu is open a scroll leaves the header, and the menu, in place;
  // closed, the next scroll folds it.
  test('an open ⋯ holds the header', async ({ page }) => {
    await openGm(page, 'placePage=spot&session=running', HARBOUR);
    await room(page);
    await openTimeOptions(page);
    await scrollTo(page, 800);
    await expect(whole(page)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Advance time', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await scrollTo(page, 820);
    await expect(strip(page)).toBeVisible();
  });

  // Purpose (06, focus; #1670): a keyboard on the header's own parts as they fold goes to the strip's Next turn, not to the page.
  test('a focus in the header goes to the strip', async ({ page }) => {
    await openGm(page, 'placePage=spot&session=running', HARBOUR);
    await room(page);
    await page.getByRole('button', { name: 'Time options' }).focus();
    await scrollTo(page, 800);
    await expect(strip(page)).toBeVisible();
    await expect(row(page).getByRole('button', { name: 'Next turn' })).toBeFocused();
  });
});
