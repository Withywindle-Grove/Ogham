// Row P3 of plan test-feedback-2026-11-19 (page 28, frames M4a to M4i, approved 2026-11-20; pg28-1 to pg28-8): the
// right column's list with pinned abilities and traits, on the shared P1-like character with an ability without uses
// and the trait with uses pinned (`layout.html?as=player&p1=pins`), on a tablet and at 375 px, light and dark.
// Purposes, each a plain sentence:
//   1. The list is headed "Abilities and traits"; the pinned row (Oath of light) comes first, then the block (Steady
//      flame), in the pins' order; the row and the block share one left edge and one width (pg28-6), 8 px apart.
//   2. The row's tap and the block's Use are 44 px targets; the heading's ⓘ is too, and opens "Hold to move".
//   3. The foot's Abilities row no longer names the pinned ability (pg28-3).
//   4. A pinned one's pop-up has Move down (it is first), and a tap moves it at once, the pop-up staying open.
//   5. Nothing spills sideways, and the page's own layout checks find nothing.
//   6. Held, a pinned one lifts and a dashed box shows where it will land (the landing box, frame M4e).
//   7. Row P4: an ability's entry, opened from the foot's Abilities row, carries the Pin star beside ✕, a 44 px target.
//   8. A pinned one moves by keyboard: its hidden slider, focused, takes the arrow keys (the review's finding 2 on #23).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { it } from './expectedFailure.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const list = (page: Page) => page.getByRole('region', { name: 'Abilities and traits' });

async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&p1=pins');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(list(page).locator('.pinned-box--block')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test.describe(`${size.name}, ${scheme}`, () => {
      test.use({ colorScheme: scheme });

      test(`1-3. the pinned row and block, in the pins' order, one edge and width (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        await expect(list(page).getByRole('heading', { name: 'Abilities and traits' })).toBeVisible();
        const boxes = list(page).locator('.pinned-box');
        await expect(boxes).toHaveCount(2);
        await expect(boxes.nth(0)).toHaveText(/Oath of light/);
        await expect(boxes.nth(0)).not.toHaveClass(/pinned-box--block/);
        await expect(boxes.nth(1)).toHaveClass(/pinned-box--block/);
        const [row, block] = [await boxes.nth(0).boundingBox(), await boxes.nth(1).boundingBox()];
        expect(Math.abs((row?.x ?? 0) - (block?.x ?? 1))).toBeLessThanOrEqual(1);
        expect(Math.abs((row?.width ?? 0) - (block?.width ?? 1))).toBeLessThanOrEqual(1);
        expect(Math.round((block?.y ?? 0) - ((row?.y ?? 0) + (row?.height ?? 0)))).toBe(8);
        // 44 px targets: the row's tap, the block's Use, the heading's ⓘ.
        for (const target of [boxes.nth(0).getByRole('button').first(), boxes.nth(1).getByRole('button', { name: 'Use Steady flame' }), list(page).getByRole('button', { name: 'About moving pinned ones' })]) {
          const box = await target.boundingBox();
          expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
          expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
        }
        // The foot's Abilities row leaves out the pinned ability (pg28-3).
        const abilities = page.locator('.player .list-row').filter({ has: page.locator('.list-row__title', { hasText: /^Abilities$/ }) });
        await expect(abilities.first()).toBeVisible();
        await expect(abilities.first()).not.toHaveText(/Oath of light/);
        const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(spill).toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`2, 4. hold to move's ⓘ, and Move down in a pinned one's pop-up (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        await list(page).getByRole('button', { name: 'About moving pinned ones' }).click();
        const about = page.getByRole('dialog', { name: 'Hold to move' });
        await expect(about).toBeVisible();
        await about.getByRole('button', { name: 'Close', exact: true }).click();
        await expect(about).toHaveCount(0);
        // The block's own pop-up: it is last, so Move up and no Move down; a tap moves it first, the pop-up still open.
        await list(page).locator('.pinned-box--block').getByRole('button', { name: /^Steady flame/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Steady flame' });
        await expect(sheet.getByRole('button', { name: 'Move Steady flame down in At hand' })).toHaveCount(0);
        const up = sheet.getByRole('button', { name: 'Move Steady flame up in At hand' });
        expect((await up.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
        await up.click();
        await expect(sheet.getByRole('button', { name: 'Move Steady flame down in At hand' })).toBeVisible();
        await expect(list(page).locator('.pinned-box').first()).toHaveClass(/pinned-box--block/);
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`6. a held pinned one shows the dashed landing box (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        const first = list(page).locator('.pinned-box').first();
        await first.scrollIntoViewIfNeeded();
        const box = (await first.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(650);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 30, { steps: 4 });
        // Past the block's middle (the block is the taller one below it).
        await page.mouse.move(box.x + box.width / 2, box.y + box.height * 2 + 60, { steps: 6 });
        const landing = list(page).locator('.sortable__landing');
        await expect(landing).toBeVisible();
        const style = await landing.evaluate((el) => getComputedStyle(el).borderTopStyle);
        expect(style).toBe('dashed');
        await page.mouse.up();
        await expect(landing).toHaveCount(0);
        await expect(list(page).locator('.pinned-box').first()).toHaveClass(/pinned-box--block/);
      });

      // Purpose 9 (Francis, 29 Nov 2026, row fix-player-feedback item 8): a mouse pressed on a pinned one and dragged
      // at once, with no hold, lifts it, shows the landing box and moves it where it is dropped.
      it(`9. a mouse drags a pinned one at once, with no hold (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        const first = list(page).locator('.pinned-box').first();
        await first.scrollIntoViewIfNeeded();
        const box = (await first.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 30, { steps: 4 });
        await page.mouse.move(box.x + box.width / 2, box.y + box.height * 2 + 60, { steps: 6 });
        await expect(list(page).locator('.sortable__landing')).toBeVisible();
        await page.mouse.up();
        await expect(list(page).locator('.sortable__landing')).toHaveCount(0);
        await expect(list(page).locator('.pinned-box').first()).toHaveClass(/pinned-box--block/);
        await expect(list(page).locator('.pinned-box').nth(1)).toHaveText(/Oath of light/);
      });

      test(`7. an ability's entry carries the Pin star beside ✕ (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        // Oath of light's row opens its entry (a pinned one: the star filled, "Unpin").
        await list(page).locator('.pinned-box').first().getByRole('button').first().click();
        const entry = page.getByRole('dialog', { name: 'Oath of light' });
        await expect(entry.locator('.dialog__head').getByRole('button', { name: 'Unpin' })).toBeVisible();
        const close = entry.locator('.dialog__head').getByRole('button', { name: 'Close' });
        await expect(close).toBeVisible();
        // Both measured at once (a sheet slides in on a phone): beside the ✕, centred on one line, the star before it.
        const measure = () =>
          entry.locator('.dialog__head').evaluate((head) => {
            const star = head.querySelector('.pin-star')!.getBoundingClientRect();
            const close = head.querySelector('button[aria-label="Close"]')!.getBoundingClientRect();
            return { offset: Math.abs(star.top + star.height / 2 - (close.top + close.height / 2)), before: star.right <= close.left, height: star.height, width: star.width };
          });
        // Polled until the sheet has settled (it slides and grows in on a phone).
        await expect
          .poll(async () => {
            const m = await measure();
            return m.offset <= 2 && m.before && m.height >= 44 && m.width >= 44;
          })
          .toBe(true);
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`8. a pinned one moves by keyboard (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page);
        const slider = list(page).getByRole('slider', { name: 'Move Steady flame' });
        await expect(slider).toHaveAttribute('aria-valuetext', 'Position 2 of 2');
        await slider.focus();
        await page.keyboard.press('ArrowUp');
        await expect(list(page).locator('.pinned-box').first()).toHaveClass(/pinned-box--block/);
        await expect(list(page).getByRole('slider', { name: 'Move Steady flame' })).toHaveAttribute('aria-valuetext', 'Position 1 of 2');
      });
    });
  }
}
