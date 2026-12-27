// dec-13 C2 (docs/plans/dec-13-the-player-screen.md; ps-3, ps-5; frames P1 and P2 of december/14, approved ps-9
// 2026-11-14): the Player screen's head, on the shared P1-like character (`layout.html?as=player&p1=…`,
// src/testing/layoutP1Character.ts) in its messy form (`p1=messy`: a long name, no portrait, nine statuses)
// and with two statuses (`p1=two`). The head is the 84 px portrait and rings (page 99, 99-P1 and P3, approved
// 2026-12-22). Purposes, each a test below (1 and 2 were of the old 96 px head, gone with #1850):
//   3. Nine statuses: four in view, on a tablet and on a phone, then "+5", which opens every status;
//      a long name never pushes the page sideways; no portrait shows the initial.
//   4. One or two statuses: the rings alone too; the name and the time are each ring's spoken name (gms-1).
//   5. A tap on a ring opens that status's sheet.
//   6. In a setting with no roll for scores (`p1=noline`) the Scores heading stands alone, with no line beside it, and
//      the two columns start level under the head.
//   7. A character with no class (`p1=classless`) on a tablet: the head holds no card line (mpd-4), only the portrait
//      and the rings, 84 px tall; the level stays on the screen; nothing spills out of the head.
//   Each in light and dark, with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openPlayer(page: Page, p1: 'messy' | 'two' | 'noline' | 'classless') {
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator(`${HEAD} .status-ring`).first()).toBeVisible();
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const HEAD = '.player-page__top';

const boxOf = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;

for (const scheme of SCHEMES) {
  test.describe(`the head (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    test(`no roll for scores: the bare Scores heading stands alone and the columns start level under the head (${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
      await openPlayer(page, 'noline');
      const section = page.locator(".page-figures[aria-label='Scores']");
      await expect(section.locator('.page-figures__title')).toHaveText('Scores');
      await expect(section.locator('.page-figures__line')).toHaveCount(0);
      // Under the head the two columns start level (99-P1): the hit points and the light's tile.
      const head = await boxOf(page, HEAD);
      const hp = await boxOf(page, '.vitals__hp');
      expect(hp.y).toBeGreaterThanOrEqual(head.y + head.height - 0.5);
      await expect(page.locator('.player-tiles__light')).toBeVisible();
      expect(Math.abs((await boxOf(page, '.player-tiles__light')).y - hp.y)).toBeLessThanOrEqual(1);
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`no class on a tablet: the head holds no card line, only the portrait and the rings; the level stays on the screen (${scheme})`, async ({ page }) => {
      // mpd-4 (review of PR 1182 round 3, Important 1): under the header the head holds the portrait and the statuses
      // only, a character with no class too; the level stays in its own tile.
      await page.setViewportSize({ width: SIZES[0].width, height: SIZES[0].height });
      await openPlayer(page, 'classless');
      await expect(page.locator(HEAD)).not.toContainText(/Level/);
      await expect(page.locator('.player-page__level')).toContainText(/Level 3/);
      const head = await boxOf(page, HEAD);
      expect(Math.round(head.height)).toBe(84);
      // Every drawn part (the screen readers' copy of the name is not drawn).
      // (A part with no box, such as the empty strip, mpd-8, is not drawn either.)
      const drawn = await page.locator(`${HEAD} *:not(.visually-hidden)`).evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect).filter((r) => r.width > 0 || r.height > 0),
      );
      for (const r of drawn) {
        expect(r.bottom).toBeLessThanOrEqual(head.y + head.height + 0.5);
        expect(r.top).toBeGreaterThanOrEqual(head.y - 0.5);
      }
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, HEAD)).toEqual([]);
    });

    for (const size of SIZES) {
      test(`nine statuses, a long name, no portrait: four in view and "+N" opens every status (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page, 'messy');
        await expect(page.locator(`${HEAD} .status-ring`)).toHaveCount(4);
        const more = page.getByRole('button', { name: '5 more: see every status' });
        await expect(more).toHaveText('+5');
        // The initial stands in for the portrait.
        await expect(page.locator(`${HEAD} .portrait`)).toHaveText('B');
        if (size.name === 'tablet') expect(Math.round((await boxOf(page, HEAD)).height)).toBe(84);
        // Everything in the head stays inside the screen.
        for (const r of await page.locator(`${HEAD} *`).evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right))) expect(r).toBeLessThanOrEqual(size.width);
        expect(await layoutProblems(page)).toEqual([]);

        await more.click();
        const sheet = page.getByRole('dialog', { name: 'Statuses' });
        await expect(sheet.locator('.status-ring')).toHaveCount(9);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        // A tile there opens its own status.
        await sheet.getByRole('button', { name: /^Watchful/ }).click();
        await expect(page.getByRole('dialog', { name: 'Watchful' })).toBeVisible();
        await expect(page.getByRole('dialog', { name: 'Statuses' })).toHaveCount(0);
      });

      test(`two statuses: the rings alone, each name and time spoken (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayer(page, 'two');
        const rings = page.locator(`${HEAD} .status-ring`);
        await expect(rings).toHaveCount(2);
        await expect(page.locator(HEAD).locator('.status-ring__name, .status-ring__words')).toHaveCount(0);
        await expect(rings.first()).toHaveAttribute('aria-label', /^Lantern-blessed/);
        await expect(rings.nth(1)).toHaveAttribute('aria-label', /^Chilled, \d+ turns? left/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, HEAD)).toEqual([]);

        // A tap on a ring opens that status.
        await rings.nth(1).click();
        await expect(page.getByRole('dialog', { name: 'Chilled' })).toBeVisible();
      });
    }
  });
}
