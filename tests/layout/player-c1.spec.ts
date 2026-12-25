// Row C1 of plans/test-feedback-2026-11-19.md (tfn-1, tfn-2; mockup page M1, frames M1a to M1f, approved 2026-11-19
// with fixes): the Player tab's notices box and its sheet, in a real browser. On a tablet and a PC the box is gone since
// the Menu bar (mpd-3, #1168): the bar's Notices counts the notices and opens the same sheet. On the new page
// (`new=player`; page 99, 99-Q2, approved 2026-12-22) the box is gone on a phone too: every test but 3 and 6 opens the
// new page. 3 and 6 are of today's box on a phone, which goes with #1850. Purposes, each a test below:
//   1. Tablet: with "No light" standing (The Weary Causeway, nothing to light), the bar's Notices does not count it
//      (it moved to the player's "!", notices-for-the-gm, 92-11), the "!" holds it, the head has no box and no strip.
//   2. Tablet: with nothing, Notices has no badge and is named "Notices"; a tap opens "Nothing new." (never a dead
//      button); under the head the two columns start level (99-P1).
//   3. Phone: the box with nothing is quiet and with something lit, and the two stay apart with the hue taken away: the
//      lit box's edge is heavier and its words bold (never the glow alone).
//   4. "No light" is in the Urgent pop-up behind the "!" (92-11, 92-P4), the pop-up on screen, inside 375 px.
//   5. The weather roll can be entered from the Urgent pop-up (a roll the GM asks for now, 92-11): the box for the dice
//      and Enter roll, the item then gone.
//   6. "Opening…" and the offline line are not in the box (the screen's own lines stay where they are).
//   7. A change waiting for the GM and a long level title (p1=bare): the header and the head stay inside the screen;
//      Notices counts the change; the change is in the sheet. (A long name and nine statuses: player-c2.spec.ts's messy test.)
//   8. Two notices (p1=finish): "1 of 2", Next and Back; "To finish"'s step opens as a Sheet, its own form on the
//      Player tab before C1, over the Notices sheet, on screen and inside 375 px.
//   9. Turning a tablet (1180 to 820 and back): an open Urgent pop-up stays open and a half-typed weather roll stays
//      typed.
//   Each at a 375 px phone and a 1180 px tablet where it says so, in light and dark, with the shared checks (no
//   sideways scroll, 44 px targets, nothing under 14 px, axe).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

/** Where the notices open: the header's Notices, at every width (99-Q2; mpd-3). */
const opener = (page: Page) => page.locator('.top-row .notices-button').first();

/** The new page (page 99). */
async function open(page: Page, url: string, campaign: RegExp) {
  await page.goto(`${url}&new=player`);
  await page.getByRole('button', { name: campaign }).click();
  await expect(opener(page)).toBeVisible();
  await expect(page.locator('.player-page')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** Today's page on a phone, with its notices box: it goes with #1850. */
async function openToday(page: Page, url: string, campaign: RegExp) {
  await page.goto(url);
  await page.getByRole('button', { name: campaign }).click();
  await expect(page.locator('.notices-box')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

/** Every pop-up has finished coming up (a phone's sheet slides up from the bottom). */
const settled = (page: Page) => page.waitForFunction(() => [...document.querySelectorAll('.dialog__backdrop')].every((b) => b.getAnimations({ subtree: true }).every((a) => a.playState !== 'running')));

/** The sheet sits inside the screen, its every part too. */
async function onScreen(page: Page, width: number, height: number, name = 'Notices') {
  await settled(page);
  const sheet = await boxOf(page, `[role="dialog"][aria-label="${name}"]`);
  expect(sheet.x).toBeGreaterThanOrEqual(-0.5);
  expect(sheet.x + sheet.width).toBeLessThanOrEqual(width + 0.5);
  expect(sheet.y).toBeGreaterThanOrEqual(-0.5);
  expect(sheet.y + sheet.height).toBeLessThanOrEqual(height + 0.5);
}

for (const scheme of SCHEMES) {
  test.describe(`the notices (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    test(`tablet: with "No light" the "!" holds it, Notices does not count it; no box and no strip in the head (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: SIZES[1].width, height: SIZES[1].height });
      await open(page, '/layout.html?as=player', /The Weary Causeway/);
      await expect(page.locator('.top-row--menu-bar').getByRole('button', { name: 'Urgent, 1 waiting' })).toBeVisible();
      const notices = page.locator('.top-row--menu-bar').getByRole('button', { name: 'Notices', exact: true });
      await expect(notices).toBeVisible();
      await expect(notices.locator('.notices-button__badge')).toHaveCount(0);
      await expect(page.locator('.notices-box')).toHaveCount(0);
      await expect(page.locator('.notice-strip')).toHaveCount(0);
      await expect(page.locator('.player-page .no-light')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.player')).toEqual([]);
    });

    test(`tablet: with nothing, Notices has no badge and opens "Nothing new."; the columns start level (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: SIZES[1].width, height: SIZES[1].height });
      await open(page, '/layout.html?as=player&p1=1', /The Storm Lantern Road/);
      const notices = page.locator('.top-row--menu-bar').getByRole('button', { name: 'Notices', exact: true });
      await expect(notices).toBeVisible();
      await expect(notices.locator('.notices-button__badge')).toHaveCount(0);
      // Under the head the columns start level (99-P1): the light's tile tops level with the hit points.
      await expect(page.locator('.player-tiles__light')).toBeVisible();
      const light = await boxOf(page, '.player-tiles__light');
      const hp = await boxOf(page, '.vitals__hp');
      expect(light.x).toBeGreaterThanOrEqual(hp.x + hp.width);
      expect(Math.abs(light.y - hp.y)).toBeLessThanOrEqual(1);
      // A tap with nothing opens "Nothing new." (never a dead button).
      await notices.click();
      await expect(page.getByRole('dialog', { name: 'Notices' }).getByText('Nothing new.')).toBeVisible();
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    test(`phone: lit and quiet stay apart with the hue taken away: a heavier edge and bold words (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
      const look = async () =>
        page.locator('.notices-box').evaluate((el) => {
          const s = getComputedStyle(el);
          const patch = getComputedStyle(el.querySelector('.notices-box__patch')!);
          return { edge: parseFloat(s.borderTopWidth), weight: Number(s.fontWeight), glow: patch.boxShadow !== 'none' };
        });
      await openToday(page, '/layout.html?as=player&p1=1', /The Storm Lantern Road/);
      const quiet = await look();
      await openToday(page, '/layout.html?as=player&p1=bare', /The Storm Lantern Road/);
      const lit = await look();
      expect(quiet.glow).toBe(false);
      expect(lit.glow).toBe(true);
      expect(lit.edge).toBeGreaterThan(quiet.edge);
      expect(lit.weight).toBeGreaterThan(quiet.weight);
    });

    for (const size of SIZES) {
      test(`"No light" in the Urgent pop-up, the pop-up on screen (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await open(page, '/layout.html?as=player', /The Weary Causeway/);
        await page.getByRole('button', { name: 'Urgent, 1 waiting' }).click();
        const sheet = page.getByRole('dialog', { name: 'Urgent' });
        await expect(sheet.getByText('No light', { exact: true })).toBeVisible();
        await onScreen(page, size.width, size.height, 'Urgent');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/c1/no-light-${size.name}-${scheme}.png` });
      });

      test(`the weather roll is entered from the Urgent pop-up, and its item goes (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await open(page, '/layout.html?as=player', /The Wet Road/);
        await page.screenshot({ path: `test-results/c1/tab-${size.name}-${scheme}.png` });
        await page.getByRole('button', { name: /^Urgent, [1-9]\d* waiting$/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Urgent' });
        await expect(sheet.getByRole('region', { name: 'The GM asks' })).toBeVisible();
        const roll = sheet.getByLabel('Weather due: roll d6');
        await expect(roll).toBeVisible();
        await onScreen(page, size.width, size.height, 'Urgent');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/c1/weather-${size.name}-${scheme}.png` });
        await roll.fill('3');
        await sheet.getByRole('button', { name: 'Enter roll' }).click();
        await expect(page.getByLabel('Weather due: roll d6')).toHaveCount(0);
      });

      test(`a waiting change and a long title: the head and the notices inside the screen (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await open(page, '/layout.html?as=player&p1=bare', /The Storm Lantern Road/);
        await expect(opener(page)).toHaveAccessibleName('Notices, 1 new');
        const parts = page.locator('.top-row *, .player-page__top *');
        expect(await parts.count()).toBeGreaterThan(0);
        for (const r of await parts.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right))) expect(r).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/c1/head-${size.name}-${scheme}.png` });
        await opener(page).click();
        await expect(page.getByRole('dialog', { name: 'Notices' }).getByText('Waiting for your GM: Muscle 15 → 16')).toBeVisible();
        await onScreen(page, size.width, size.height);
        await page.screenshot({ path: `test-results/c1/waiting-${size.name}-${scheme}.png` });
      });
    }

    for (const size of SIZES) {
      test(`two notices, Next and Back; "To finish"'s step opens as a Sheet over the Notices sheet, on screen (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await open(page, '/layout.html?as=player&p1=finish', /The Storm Lantern Road/);
        await expect(opener(page)).toHaveAccessibleName('Notices, 2 new');
        await opener(page).click();
        const sheet = page.getByRole('dialog', { name: 'Notices' });
        await expect(sheet.getByText('1 of 2')).toBeVisible();
        await expect(sheet.getByText('Waiting for your GM: Muscle 15 → 16')).toBeVisible();
        await sheet.getByRole('button', { name: 'Next' }).click();
        await expect(sheet.getByText('2 of 2')).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Next' })).toHaveCount(0);
        await expect(sheet.getByRole('button', { name: 'Back' })).toBeVisible();
        await onScreen(page, size.width, size.height);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/c1/finish-${size.name}-${scheme}.png` });
        // The step keeps its own form, a Sheet, as on the Player tab before (no centred card), over the Notices sheet.
        await sheet.getByRole('region', { name: 'To finish' }).getByRole('button', { name: /Languages/ }).click();
        const step = page.getByRole('dialog', { name: 'Languages' });
        await expect(step).toBeVisible();
        await expect(step).toHaveClass(/dialog--sheet/);
        await expect(page.getByRole('dialog', { name: 'Notices' })).toBeVisible();
        await settled(page);
        const box = (await step.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(-0.5);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width + 0.5);
        expect(box.y).toBeGreaterThanOrEqual(-0.5);
        expect(box.y + box.height).toBeLessThanOrEqual(size.height + 0.5);
        await page.screenshot({ path: `test-results/c1/finish-step-${size.name}-${scheme}.png` });
      });
    }

    test(`"Opening…" and the offline line are never in the box (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
      await openToday(page, '/layout.html?as=player&p1=messy', /The Storm Lantern Road/);
      await page.locator('.notices-box').click();
      const sheet = page.getByRole('dialog', { name: 'Notices' });
      await expect(sheet).toBeVisible();
      await expect(sheet.getByText('Opening…')).toHaveCount(0);
      await expect(sheet.getByText(/offline/)).toHaveCount(0);
    });
  });
}

test('turning a tablet keeps the Urgent pop-up open and the typed weather roll', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await open(page, '/layout.html?as=player', /The Wet Road/);
  await page.getByRole('button', { name: /^Urgent, [1-9]\d* waiting$/ }).click();
  await page.getByRole('dialog', { name: 'Urgent' }).getByLabel('Weather due: roll d6').fill('4');
  // Upright: one column, the same bar.
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(page.locator('.top-row--menu-bar .notices-button')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Urgent' }).getByLabel('Weather due: roll d6')).toHaveValue('4');
  // And back again.
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(page.getByRole('dialog', { name: 'Urgent' }).getByLabel('Weather due: roll d6')).toHaveValue('4');
});
