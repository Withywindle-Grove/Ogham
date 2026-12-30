// The GM's view as the player: a player-only button's pop-up, and the view's bar on a phone (page 32, M3f, M3f2, M3j,
// approved 2026-11-21; rows C15d and pg32-match of plans/test-feedback-2026-11-19.md), on P1's Brannoch (Sam's) with a
// change waiting, on the new Player tab (page 99, 99-G1 and H3; layout.html?as=gm&new=player&p1=finish), in a real
// browser on a phone (375 px) and a tablet held sideways (1180 px), in light and dark. Purposes, in plain words:
//   1. On a tablet, "Take back" in the notices opens "Only Sam can take back this change", centred; its foot is "Go to
//      Waiting for approval" alone (the place its words name, audit fix 1; no "Got it", onp-5), plain, 44 px high, at the
//      right. Its title is the one title of every pop-up (std-5, #2321): red, sentence case, 24 px. No
//      sideways scrolling, no text under 14 px, no serious accessibility problem.
//   2. The view's top row carries ⋯ alone at the right, at both sizes (M3j; 99-G1). On a phone the row has no Notices
//      (99-H3), so the pop-up of purpose 1 cannot be opened there.
// Its foot no longer stacks (one button since onp-5); a stacked foot is checked in sheetFoot.spec.ts and
// stackedWidth.spec.ts.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function openView(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=gm&new=player&p1=finish');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "View Brannoch Fenward’s sheet" }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByRole('note')).toHaveAttribute('aria-label', /^Sam’s view of /);
  await page.evaluate(() => document.fonts.ready);
}

const PHONE = { name: 'phone', width: 375, height: 812 } as const;
const TABLET = { name: 'tablet held sideways', width: 1180, height: 820 } as const;

for (const size of [PHONE, TABLET]) {
  for (const scheme of ['light', 'dark'] as const) {
    if (size === TABLET) test(`Take back's pop-up in the view (${size.name}, ${scheme})`, async ({ page }) => {
      await openView(page, size.width, size.height, scheme);
      // The Menu bar's Notices opens the sheet (mpd-3, #1168).
      await page.getByRole('button', { name: 'Notices, 2 new' }).click();
      await page.getByRole('button', { name: /^Take back / }).click();
      const pop = page.getByRole('dialog', { name: 'Only Sam can take back this change' });
      await expect(pop).toBeVisible();
      await pop.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const box = await pop.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: window.innerWidth, h: window.innerHeight };
      });
      // Centred, across and down.
      expect(Math.abs((box.left + box.right) / 2 - box.w / 2)).toBeLessThanOrEqual(1);
      expect(Math.abs((box.top + box.bottom) / 2 - box.h / 2)).toBeLessThanOrEqual(1);
      const foot = pop.locator('.dialog__reading-foot button');
      await expect(foot).toHaveText(['Go to Waiting for approval']);
      const title = pop.getByRole('heading', { name: 'Only Sam can take back this change' });
      const look = await title.evaluate((el) => {
        const css = getComputedStyle(el);
        const probe = document.createElement('span');
        probe.style.color = 'var(--book-label)';
        el.parentElement!.append(probe);
        const red = getComputedStyle(probe).color;
        probe.remove();
        return { transform: css.textTransform, size: css.fontSize, color: css.color, red };
      });
      expect(look.transform).toBe('none');
      expect(look.size).toBe('24px');
      expect(look.color).toBe(look.red);
      await expect(foot).toHaveClass(/button-secondary/);
      const go = await foot.evaluate((el) => {
        const own = el.getBoundingClientRect();
        const row = el.closest('.dialog__reading-foot')!;
        return { height: own.height, fromRight: row.getBoundingClientRect().right - own.right, rule: getComputedStyle(row).borderTopStyle };
      });
      expect(go.height).toBeGreaterThanOrEqual(44);
      // At the right (ft-1), with no rule over a short pop-up's foot (cef-7).
      expect(Math.abs(go.fromRight)).toBeLessThanOrEqual(1);
      expect(go.rule).toBe('none');
      await page.screenshot({ path: `test-results/layout-screens/gm-view-popup-${size.width}-${scheme}.png`, fullPage: false });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test(`the view's top row: ⋯ alone at the right, and no Notices on a phone (${size.name}, ${scheme})`, async ({ page }) => {
      await openView(page, size.width, size.height, scheme);
      const row = page.locator('.top-row').first();
      const clock = (await row.getByRole('img', { name: 'Night, 00:20' }).boundingBox())!;
      const buttons = await row.getByRole('button').evaluateAll((els) => els.map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent, x: el.getBoundingClientRect().x })));
      expect(buttons.filter((b) => b.x > clock.x + clock.width / 2).map((b) => b.name)).toEqual(['Character options']);
      await expect(page.getByRole('button', { name: /^Notices/ })).toHaveCount(size === PHONE ? 0 : 1);
      await page.screenshot({ path: `test-results/layout-screens/gm-view-bar-${size.width}-${scheme}.png`, fullPage: false });
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
