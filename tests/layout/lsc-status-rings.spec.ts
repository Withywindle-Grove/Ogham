// LSC-1 (#1321; spec docs/specs/light-speed-charge.md, "The status rings (lsc-7)", seam 3): the status row's rings line
// up at the top, against page 91's frames 91-P, 91-Pd, 91-P1024, 91-P1024d, 91-PP, 91-PPd
// (docs/design/mockups/december/91-light-speed-charge-sitting-a.html, approved 2026-12-17), on the P1 test character's
// head on the new Player tab (page 99; `layout.html?as=player&new=player&p1=1`). Since SB25 (gms-1; #1797; page 97, frame 97-G76) the rings are 84 px with no
// names, and the GM's + ends the row. Purposes, each a test below, at 1180 × 820, 1024 × 768 and 375 × 812, light and
// dark:
//   1. 97-G76 (97-Q40 on a phone), for a player: the rings alone, 84 px, every top on one line (within 1 px), no +; on a
//      phone three to a line.
//   2. 97-G76 (97-H60), for the GM: the same rings and the + at the row's end, on the last ring's line: 78 px and all 12 px
//      apart (99-P1, 99-G1; 16 px on the page before), on a phone 52 px and 8 px apart (#1952).
//   3. The crowded head (`p1=messy`, nine statuses; 97-H61): four rings and "+5", on a phone on two lines; "+N" and the +
//      stand on the middle of the last line.
//   4. A caster whose coat stops the casting (`p1=spells&nocast=1`): the casting ring leads, 84 px, its words spoken only.
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'tablet-1024', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

async function openHead(page: Page, head: string) {
  await page.goto(`/layout.html?as=player&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The GM's view of the same head: the character's circle on the Scene opens it (gms-2). */
async function openGmHead(page: Page, head: string) {
  await page.goto(`/layout.html?as=gm&new=player&p1=${head}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: /^Brannoch Fenward.*Open their character$/ }).first().click();
  await expect(page.locator('.player-head .status-ring-add')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The box of each part of the head's status row that `parts` names, in page order. */
async function boxesOf(page: Page, parts: string) {
  return page
    .locator('.player-head .status-ring-row')
    .first()
    .locator(parts)
    .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect));
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the status rings line up, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`97-G76, a player's: the rings alone, 84 px, on one line, no + (${size.width}, ${scheme})`, async ({ page }) => {
        await openHead(page, '1');
        const line = size.name === 'phone' ? 3 : 4;
        const marks = await boxesOf(page, '.status-ring__mark');
        expect(marks).toHaveLength(4);
        for (const [i, m] of marks.entries()) {
          expect(Math.abs(m.top - marks[i - (i % line)]!.top)).toBeLessThanOrEqual(1);
          expect(Math.round(m.width)).toBe(84);
        }
        await expect(page.locator('.player-head').locator('.status-ring__name, .status-ring__words')).toHaveCount(0);
        await expect(page.locator('.player-head .status-ring-more')).toHaveCount(0);
        await expect(page.locator('.status-ring-add')).toHaveCount(0);
        await page.locator('.player-head').screenshot({ path: shot(`97-G76-rings-player-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.player-head')).toEqual([]);
      });

      test(`97-G76, the GM's: the + ends the row, on the last ring's line (${size.width}, ${scheme})`, async ({ page }) => {
        await openGmHead(page, 'timed');
        const marks = await boxesOf(page, '.status-ring__mark');
        expect(marks).toHaveLength(3);
        const add = (await boxesOf(page, '.status-ring-add'))[0]!;
        // 97-G76's sizes, 12 px apart as page 99 draws them; a phone's smaller + and closer rings keep the four on its one
        // line (97-H60).
        const [across, apart] = size.name === 'phone' ? [52, 8] : [78, 12];
        expect([Math.round(add.width), Math.round(add.height)]).toEqual([across, across]);
        expect(add.right).toBeLessThanOrEqual(size.width);
        const last = marks[marks.length - 1]!;
        expect(marks.slice(1).map((m, i) => Math.round(m.left - marks[i]!.right))).toEqual([apart, apart]);
        expect(Math.round(add.left - last.right)).toBe(apart);
        expect(Math.abs(add.top + add.height / 2 - (last.top + last.height / 2))).toBeLessThanOrEqual(1);
        await page.screenshot({ path: shot(`97-G76-rings-gm-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.player-head')).toEqual([]);
      });

      test(`the crowded head: the rings in view, "+N" on the last line's middle, then the GM's + (${size.width}, ${scheme})`, async ({ page }) => {
        await openGmHead(page, 'messy');
        const marks = await boxesOf(page, '.status-ring__mark');
        expect(marks).toHaveLength(4);
        await expect(page.locator('.player-head .status-ring-more')).toHaveText('+5');
        expect(new Set(marks.map((m) => Math.round(m.top))).size).toBe(size.name === 'phone' ? 2 : 1);
        const last = marks[marks.length - 1]!;
        for (const part of ['.status-ring-more', '.status-ring-add']) {
          const box = (await boxesOf(page, part))[0]!;
          expect(Math.abs(box.top + box.height / 2 - (last.top + last.height / 2))).toBeLessThanOrEqual(1);
          expect(box.right).toBeLessThanOrEqual(size.width);
        }
        await page.locator('.player-head').screenshot({ path: shot(`97-G76-rings-crowded-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`the casting ring: 84 px, first, its words spoken and not drawn (${size.width}, ${scheme})`, async ({ page }) => {
        await openHead(page, 'spells&nocast=1');
        const casting = page.locator('.player-head .status-ring').first();
        await expect(casting).toHaveAccessibleName("Can't kindle, while worn. Details");
        expect(Math.round((await boxesOf(page, '.status-ring__mark'))[0]!.width)).toBe(84);
        await expect(page.locator('.player-head').locator('.status-ring__name, .status-ring__words')).toHaveCount(0);
        await page.locator('.player-head').screenshot({ path: shot(`97-G76-rings-casting-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
