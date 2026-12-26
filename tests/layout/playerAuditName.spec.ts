// Batch D of plan dec-14-player-audit-fixes, row 3 (page 38 of december, frame 38-3, approved 2026-11-24): a long name
// no longer squeezes the way back. Ruled 2026-11-24 (2 and 8): the 176 px floor holds on every screen with the standard
// top row, and the cut name leaves the bar, so the name shows once.
// From mpa2 (#1168; ruling mpd-1, frames 89-D1 and 89-D3, approved 2026-12-11) a tablet, upright or sideways, has the
// Menu bar instead: no way back in the bar (the drawer holds it), and the title "name, the kindred, title" is the
// bar's at every width, cut with "…" first. 3a to 3e and 3g now check that bar; the phone's 3f and 3h are unchanged.
// Purposes, each a plain sentence:
//   3a. On a tablet (upright, 600 px, sideways) with the long name, the bar's left group (≡ and Notices) keeps its
//       44 px targets, and Messages stays on the right.
//   3b. With the long name, the bar's title holds the whole words, cut with "…" where they do not fit; the head draws
//       no name, and one heading carries the name for screen readers.
//   3c. With a short name the bar reads "Brannoch Fenward, the <kindred>, <title>" in full, uncut.
//   3e. The Pack tab keeps the same bar; the Scene's holds the time and no name (#1670); neither has a layout problem.
//   3f. A phone at 375 px with the long name (#169, frame 47-1, approved 2026-11-28, A1: p47-1): the name leaves the
//       bar and leads the head's line, whole and wrapping, before "the" kindred and the title, so it shows once; the
//       bar keeps ≡ at the left and its middle stays empty (the title's box kept, unseen, so the bar does not move);
//       at standard text and at Larger text.
//   3h. A phone with a short name: as built, the bar keeps the name and the head's line gives the rest.
//   3g. While the screen opens (the head not shown yet), the bar's title shows the name, so it always shows somewhere
//       (the review on #154, finding 1).
//   3i. From the new Player page (`new=player`; page 99, approved 2026-12-22), whose bar has no name (ptb-27: it is on
//       the level's tile): the new Pack page's bar (page 100, `new=pack`) holds no name either, and keeps its 44 px
//       targets; the heading and the portrait's label say the whole name; the Scene's bar holds no name. 3a to 3h are of today's Player tab, which goes with #1850.
//   Each in light and dark, with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';
import { P1_LONG_NAME } from '../../src/testing/layoutP1Character.ts';

const UPRIGHT = { width: 820, height: 1180 };
const NARROW_TABLET = { width: 600, height: 960 };
const SIDEWAYS = { width: 1180, height: 820 };
const PHONE = { width: 375, height: 812 };
const TABLETS = [UPRIGHT, NARROW_TABLET, SIDEWAYS] as const;

async function openPlayer(page: Page, p1: '1' | 'messy', size: { width: number; height: number }) {
  await page.setViewportSize(size);
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const bar = (page: Page) => page.locator('.top-row--menu-bar');
const barTitle = (page: Page) => page.locator('.top-row__title').first();
const headName = (page: Page) => page.locator('.player-head h1');

/** Whether an element is drawn for the eye: visible, and more than the 1 px a screen readers' copy keeps. */
const drawn = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return getComputedStyle(el).visibility === 'visible' && r.width > 1 && r.height > 1;
  });

/** 3a: the bar's left group keeps its 44 px targets and Messages its place on the right. */
async function barHolds(page: Page) {
  for (const name of ['Menu', /^Notices/]) {
    const box = (await bar(page).getByRole('button', { name }).first().boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
  }
  const title = (await barTitle(page).boundingBox())!;
  const messages = (await bar(page).getByRole('button', { name: /^Messages/ }).boundingBox())!;
  expect(messages.x).toBeGreaterThanOrEqual(title.x + title.width - 0.5);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`a long name and the bar (${scheme})`, () => {
    test.use({ colorScheme: scheme });

    for (const size of TABLETS) {
      test(`tablet ${size.width}×${size.height}, long name: the bar keeps ≡, Notices and Messages; its title holds the whole words, cut with "…" (${scheme})`, async ({ page }) => {
        await openPlayer(page, 'messy', size);
        await expect(bar(page)).toBeVisible();
        await barHolds(page);
        // 3b.
        await expect(barTitle(page)).toHaveText(new RegExp(`^${P1_LONG_NAME}, the [^,]+(, .+)?$`));
        expect(await drawn(page, '.top-row__title')).toBe(true);
        const title = await barTitle(page).evaluate((el) => ({ over: el.scrollWidth > el.clientWidth + 1, cut: getComputedStyle(el).textOverflow }));
        if (title.over) expect(title.cut).toBe('ellipsis');
        await expect(page.locator('.player-head__words')).toHaveCount(0);
        expect(await drawn(page, '.player-head h1')).toBe(false);
        await expect(page.getByRole('heading', { level: 1, name: P1_LONG_NAME })).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        // 3e. The Pack tab keeps the same bar; the Scene's holds the time, and no name (#1670).
        await openTab(page, 'Pack');
        await expect(bar(page)).toBeVisible();
        await barHolds(page);
        expect(await layoutProblems(page)).toEqual([]);
        await openTab(page, 'Scene');
        await expect(bar(page).locator('.scene-bar__date')).toBeVisible();
        await expect(barTitle(page)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
      });
    }

    for (const size of TABLETS) {
      test(`tablet ${size.width}×${size.height}, long name, from the new Player page: the Pack tab's bar and the Scene's hold no name, and the Pack's portrait says it whole (${scheme})`, async ({ page }) => {
        // 3i.
        await page.setViewportSize(size);
        await page.goto('/layout.html?as=player&new=player&new=pack&p1=messy');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.locator('.player-page .score-row').first()).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await expect(barTitle(page)).toHaveCount(0);
        await openTab(page, 'Pack');
        await expect(page.getByRole('heading', { level: 1, name: `${P1_LONG_NAME}’s pack` })).toHaveCount(1);
        await expect(barTitle(page)).toHaveCount(0);
        for (const name of ['Menu', /^Notices/, 'Character options']) {
          const box = (await bar(page).getByRole('button', { name }).first().boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        }
        // Who the pack is of: the portrait's label has the whole name.
        await expect(page.getByRole('button', { name: `${P1_LONG_NAME}, open the Player tab` })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await openTab(page, 'Scene');
        await expect(bar(page).locator('.scene-bar__date')).toBeVisible();
        await expect(barTitle(page)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
      });
    }

    test(`upright, short name: the bar reads the name, the kindred and the title, uncut (${scheme})`, async ({ page }) => {
      await openPlayer(page, '1', UPRIGHT);
      // 3c.
      await expect(barTitle(page)).toHaveText(/^Brannoch Fenward, the [^,]+(, .+)?$/);
      expect(await barTitle(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await expect(page.locator('.player-head__line')).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
    });

    test(`upright, long name, while the screen opens: the bar's title shows the name (${scheme})`, async ({ page }) => {
      // 3g. `slow=1` holds every answer 600 ms, so the opening state can be read.
      await page.setViewportSize(UPRIGHT);
      await page.goto('/layout.html?as=player&p1=messy&slow=1');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await expect(page.locator('.player__opened[hidden] .player-head')).toHaveCount(1);
      await expect(barTitle(page)).toContainText(P1_LONG_NAME);
      expect(await drawn(page, '.top-row__title')).toBe(true);
      await expect(page.locator('.player__opened')).not.toHaveAttribute('hidden');
      expect(await drawn(page, '.top-row__title')).toBe(true);
    });

    for (const text of ['standard', 'larger'] as const) {
      test(`phone, long name, ${text} text: the name leaves the bar and leads the head's line, once (${scheme})`, async ({ page }) => {
        if (text === 'larger') await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPlayer(page, 'messy', PHONE);
        // 3f. The bar: ≡ at the left, its title cut and unseen, its box kept (so the bar does not jump).
        await expect(page.locator('.top-row--standard .top-row__menu[aria-label="Menu"]')).toBeVisible();
        await expect(page.locator('.top-row--standard .top-row__lead--worded')).toHaveCount(0);
        await expect(page.locator('.top-row__title--cut')).toHaveCount(1);
        expect(await drawn(page, '.top-row__title')).toBe(false);
        expect((await barTitle(page).boundingBox())!.width).toBeGreaterThan(1);
        // The head: the whole name, drawn, wrapping, every line inside the head's words, then "the" kindred and the
        // title with no comma after the name (pss-13).
        await expect(headName(page)).toHaveText(P1_LONG_NAME);
        expect(await drawn(page, '.player-head h1')).toBe(true);
        const name = headName(page);
        const words = (await page.locator('.player-head__words').boundingBox())!;
        expect(await name.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('normal');
        const nameRight = await name.evaluate((el) => Math.max(...[...el.getClientRects()].map((r) => r.right)));
        expect(nameRight).toBeLessThanOrEqual(words.x + words.width + 0.5);
        await expect(page.locator('.player-head__words')).toHaveText(/^Brannoch Fenward of the Seven Drowned Cairns, called the Unbowed the [^,]+(, .+)?$/);
        // "No notices" stands on its own row under the head on a phone (79-11, la-5), not in it; one heading carries the name.
        await expect(page.locator('.player-head .notices-box')).toHaveCount(0);
        await expect(page.locator('.player__notices--phone .notices-box')).toBeVisible();
        await expect(page.getByRole('heading', { level: 1, name: P1_LONG_NAME })).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
      });
    }

    test(`phone, short name: the bar keeps the name and the head's line gives the rest, as built (${scheme})`, async ({ page }) => {
      await openPlayer(page, '1', PHONE);
      // 3h.
      await expect(barTitle(page)).toHaveText('Brannoch Fenward');
      expect(await drawn(page, '.top-row__title')).toBe(true);
      await expect(page.locator('.top-row__title--cut')).toHaveCount(0);
      expect(await drawn(page, '.player-head h1')).toBe(false);
      await expect(page.locator('.player-head__line')).toHaveText(/^the [^,]+(, .+)?$/);
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}
