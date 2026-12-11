// FX2-11b (#758): the spread in creation's side panel, and the size change, as page 72 draws them
// (docs/design/mockups/december/72-fixes-loop-2-sitting-a.html, frame 72-B7, approved 2026-12-07: the tablet by Francis,
// the phone by Claude; the PC does not differ). Creation runs on the invented Fen Muster (?as=new&gear=1) with the
// Lantern Warden's and the Bog folk's spreads (&spread=1; &spread=messy: the class named at 45 letters, its table to
// level 999; src/testing/layoutP1Spread.ts), at 1180 × 820, the PC and 375, light and dark, and the tablet turned.
// Purposes, each a plain sentence:
//   1. The size change: when a tablet is turned the pages break again, and the page shown holds the line that was at
//      the top of the page shown before (on the Player tab, built by #752, and in creation's side panel).
//   2. 72-B7: the kindred's entry with a spread opens in creation's side panel (a sheet on a phone) on page 1, with the
//      chevrons and the page count, and Pick at its foot; every page turns; a tap on Pick picks the kindred.
//   3. In creation no row of a level table is bold: there is no character's level yet.
//   4. An entry with no spread (Stone kin) keeps today's panel: no pages, no count.
//   5. The messy data: the class named at 45 letters, its table running to level 999; nothing runs past the screen.
//   6. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const LONG = 'Lantern Warden of the Seven Drowned Causeways';
/** The page shown (not the copy measured out of sight). */
const shown = (frame: Locator) => frame.locator('.spread-pages__column > .spread-pages__stack');

/** The page count in the foot: "Page 2 of 4" (tablet, PC) or "2 of 4" (phone), as numbers; one page has none. */
const pageCount = async (frame: Locator) => {
  if ((await frame.locator('.spread-pages__count').count()) === 0) return { at: 1, of: 1, words: '' };
  const words = (await frame.locator('.spread-pages__count').textContent()) ?? '';
  const m = /(\d+) of (\d+)/.exec(words)!;
  return { at: Number(m[1]), of: Number(m[2]), words };
};

/** The next page's chevron: at the side on a tablet and a PC ("Page 3"), in the foot on a phone ("Next page"). */
const nextButton = (frame: Locator, phone: boolean, at: number) => frame.getByRole('button', { name: phone ? 'Next page' : `Page ${at + 1}` });

/**
 * The first line of the page shown: its first block's first row (a table), item (a list) or its words (any other), as
 * text. A size change must show the page that holds it.
 */
const topLine = (frame: Locator) =>
  shown(frame).evaluate((stack) => {
    const first = stack.firstElementChild as HTMLElement | null;
    if (!first) return '';
    const unit = first.querySelector('tbody tr, li') ?? first.querySelector('.spread-pages__header > span:last-child') ?? first;
    return (unit.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
  });

const box44 = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
  return box;
};

/** A round 44 px chevron (es-5): 44 by 44, its corners the pill's, so it reads as a circle. */
const round44 = async (target: Locator) => {
  const box = (await target.boundingBox())!;
  expect(Math.round(box.width)).toBe(44);
  expect(Math.round(box.height)).toBe(44);
  expect(await target.evaluate((el) => parseFloat(getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThanOrEqual(22);
  return box;
};

/** The Player tab's class entry (#752's spread), at a tablet in landscape. */
async function openPlayerClass(page: Page) {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/layout.html?as=player&p1=spread');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-level')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const details = page.getByRole('region', { name: 'Details' });
  const fold = details.getByRole('button', { name: 'Details' });
  await fold.scrollIntoViewIfNeeded();
  await fold.click();
  await details.getByRole('button', { name: /^Class: Lantern Warden/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Lantern Warden' });
  await expect(shown(dialog)).not.toBeEmpty();
  return dialog;
}

/** Guided creation in The Fen Muster to the Kindred step (Scores, then Next). */
async function toKindred(page: Page, spread: '1' | 'messy', size: { width: number; height: number }, scheme: 'light' | 'dark' = 'light') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=new&gear=1&spread=${spread}`);
  await page.getByRole('button', { name: /The Fen Muster/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Scores/);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Kindred/);
  await page.evaluate(() => document.fonts.ready);
}

/** The open entry: the side panel beside the list from 700 px, the sheet under it. */
const entryFrame = (page: Page, name: string, phone: boolean) => (phone ? page.getByRole('dialog', { name }) : page.getByRole('complementary', { name }));

/** Turns the frame to its page `to`, one chevron at a time from where it is. */
async function turnTo(frame: Locator, phone: boolean, to: number) {
  for (let { at } = await pageCount(frame); at < to; at += 1) await nextButton(frame, phone, at).click();
  expect((await pageCount(frame)).at).toBe(to);
}

test.describe('the size change (a tablet turned)', () => {
  // Purpose 1, on the Player tab: page 2 shown in landscape; turned to portrait the pages break again, and the page shown
  // holds the line that was at the top; turned back, the same.
  test("the Player tab's pages break again and keep the line at the top", async ({ page }) => {
    const dialog = await openPlayerClass(page);
    const wide = await pageCount(dialog);
    expect(wide.of).toBeGreaterThanOrEqual(3);
    await turnTo(dialog, false, 3);
    const line = await topLine(dialog);
    expect(line).not.toBe('');
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect.poll(async () => (await pageCount(dialog)).of).not.toBe(wide.of);
    await expect(shown(dialog)).toContainText(line);
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/72-B6-class-turned-portrait.png' });
    const line2 = await topLine(dialog);
    await page.setViewportSize({ width: 1180, height: 820 });
    await expect.poll(async () => (await pageCount(dialog)).of).toBe(wide.of);
    await expect(shown(dialog)).toContainText(line2);
  });

  // Purpose 1, in creation's side panel: the class's entry beside the list (the Class step), page 2 shown with the
  // tablet upright; turned to landscape (a shorter frame, where pages not broken again would run past it) the pages
  // fit the side column with no scroll, the page shown holds the line that was at the top, and there are as many pages
  // as the entry opened afresh at that size has.
  test("creation's side panel breaks again and keeps the line at the top", async ({ page }) => {
    await toKindred(page, '1', { width: 820, height: 1180 });
    await page.getByRole('checkbox', { name: 'Pick Bog folk' }).first().click();
    await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Class/);
    const openWarden = async () => {
      await page.getByRole('button', { name: /^Lantern Warden/ }).first().click();
      const panel = entryFrame(page, 'Lantern Warden', false);
      await expect(shown(panel)).not.toBeEmpty();
      return panel;
    };
    let panel = await openWarden();
    expect((await pageCount(panel)).of).toBeGreaterThanOrEqual(2);
    await turnTo(panel, false, 2);
    const line = await topLine(panel);
    expect(line).not.toBe('');
    await page.setViewportSize({ width: 1180, height: 820 });
    const side = page.locator('.creation-step__side');
    await expect.poll(() => side.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
    await expect(shown(panel)).toContainText(line);
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: 'test-results/layout-screens/72-B7-class-turned-landscape.png' });
    const turned = (await pageCount(panel)).of;
    await panel.getByRole('button', { name: 'Close' }).click();
    panel = await openWarden();
    expect((await pageCount(panel)).of).toBe(turned);
  });
});

// Purpose (cef-7; 78-3): with one page (a window tall enough for the whole kindred), the foot has no count and no
// chevrons, and Pick stands alone at the foot's right.
test('cef-7: one page in creation, Pick alone at the foot’s right', async ({ page }) => {
  await toKindred(page, '1', { width: 1440, height: 1600 });
  await page.getByRole('button', { name: /^Bog folk/ }).first().click();
  const frame = entryFrame(page, 'Bog folk', false);
  await expect(shown(frame)).not.toBeEmpty();
  expect((await pageCount(frame)).of).toBe(1);
  await expect(frame.locator('.spread-pages__count')).toHaveCount(0);
  const foot = (await frame.locator('.spread-pages__foot').boundingBox())!;
  const pick = (await frame.getByRole('button', { name: 'Pick Bog folk' }).boundingBox())!;
  const padEnd = await frame.locator('.spread-pages__foot').evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
  expect(Math.abs(pick.x + pick.width - (foot.x + foot.width - padEnd))).toBeLessThanOrEqual(1);
  expect(pick.x).toBeGreaterThan(foot.x + foot.width / 2);
  expect(await layoutProblems(page)).toEqual([]);
});

for (const size of SIZES) {
  const phone = size.name === 'phone';
  for (const scheme of SCHEMES) {
    test(`72-B7: the kindred's pages in creation, Pick at the foot (${size.name}, ${scheme})`, async ({ page }) => {
      await toKindred(page, '1', size, scheme);
      await page.getByRole('button', { name: /^Bog folk/ }).first().click();
      const frame = entryFrame(page, 'Bog folk', phone);
      await expect(shown(frame)).not.toBeEmpty();
      const first = await pageCount(frame);
      expect(first.at).toBe(1);
      // A phone holds less: more than one page there. A wider screen may hold the kindred on one: then no count and no
      // chevrons (the class's pages, below, turn at every size).
      if (phone) expect(first.of).toBeGreaterThanOrEqual(2);
      if (first.of > 1) expect(first.words).toBe(phone ? `1 of ${first.of}` : `Page 1 of ${first.of}`);
      else await expect(frame.locator('.spread-pages__side')).toHaveCount(0);
      await expect(shown(frame).getByText('Requirements')).toBeVisible();
      await expect(frame.getByText('From your setting’s rules: Fen sample, p. 7.')).toBeVisible();
      // Pick at the foot, beside the count; none before page 1.
      const pick = frame.getByRole('button', { name: 'Pick Bog folk' });
      const pickBox = await box44(pick);
      // The foot is in sight when the entry opens (72-B7 draws Pick in the frame).
      expect(pickBox.y + pickBox.height).toBeLessThanOrEqual(size.height);
      expect(await pick.evaluate((el) => !!el.closest('.spread-pages__foot'))).toBe(true);
      if (first.of > 1) {
        const countBox = (await frame.locator('.spread-pages__count').boundingBox())!;
        expect(Math.abs(pickBox.y + pickBox.height / 2 - (countBox.y + countBox.height / 2))).toBeLessThanOrEqual(4);
        await expect(frame.getByRole('button', { name: phone ? 'Previous page' : 'Page 0' })).toHaveCount(0);
        await round44(nextButton(frame, phone, 1));
      }
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, phone ? '[role="dialog"]' : 'main')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B7-kindred-creation-page-1-${size.name}-${scheme}.png` });
      for (let n = 1; n < first.of; n += 1) {
        await nextButton(frame, phone, n).click();
        expect((await pageCount(frame)).at).toBe(n + 1);
        expect(await layoutProblems(page)).toEqual([]);
        if (n === 1) await page.screenshot({ path: `test-results/layout-screens/72-B7-kindred-creation-page-2-${size.name}-${scheme}.png` });
      }
      await expect(nextButton(frame, phone, first.of)).toHaveCount(0);
      await expect(shown(frame).getByRole('table', { name: /Bog folk names/ })).toBeVisible();
      // Pick picks the kindred, from any page.
      await pick.click();
      await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Class/);
    });

    test(`in creation no level row is bold; no spread keeps today's panel (${size.name}, ${scheme})`, async ({ page }) => {
      await toKindred(page, '1', size, scheme);
      // Stone kin has no spread: today's panel, no pages.
      await page.getByRole('button', { name: /^Stone kin/ }).first().click();
      const today = entryFrame(page, 'Stone kin', phone);
      await expect(today).toBeVisible();
      await expect(today.locator('.spread-pages')).toHaveCount(0);
      await expect(today.getByRole('button', { name: 'Pick Stone kin' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B7-no-spread-${size.name}-${scheme}.png` });
      await today.getByRole('button', { name: 'Pick Stone kin' }).click();
      await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Class/);
      await page.getByRole('button', { name: /^Lantern Warden/ }).first().click();
      const frame = entryFrame(page, 'Lantern Warden', phone);
      await expect(shown(frame)).not.toBeEmpty();
      const { of } = await pageCount(frame);
      // The class's pages turn at every size, the chevrons round 44 px buttons (es-5).
      expect(of).toBeGreaterThanOrEqual(2);
      await round44(nextButton(frame, phone, 1));
      expect(await accessibilityProblems(page, phone ? '[role="dialog"]' : 'main')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B7-class-creation-page-1-${size.name}-${scheme}.png` });
      // Page 2: the previous chevron round too, where its empty place was on page 1 (es-5, 78-3).
      const empty = (await frame.locator('.spread-pages__side--none').first().boundingBox())!;
      await nextButton(frame, phone, 1).click();
      const prev = await round44(frame.getByRole('button', { name: phone ? 'Previous page' : 'Page 1' }));
      expect(Math.abs(prev.x - empty.x)).toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/layout-screens/78-3-round-chevrons-creation-page-2-${size.name}-${scheme}.png` });
      await frame.getByRole('button', { name: phone ? 'Previous page' : 'Page 1' }).click();
      let tables = 0;
      for (let n = 1; n <= of; n += 1) {
        tables += await shown(frame).locator('table').count();
        await expect(shown(frame).locator('tr.book-table__marked')).toHaveCount(0);
        if (n < of) await nextButton(frame, phone, n).click();
      }
      expect(tables).toBeGreaterThan(0);
    });

    test(`the messy data in creation: a 45-letter class, a table to level 999 (${size.name}, ${scheme})`, async ({ page }) => {
      await toKindred(page, 'messy', size, scheme);
      await page.getByRole('checkbox', { name: 'Pick Bog folk' }).first().click();
      await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Class/);
      await page.getByRole('button', { name: new RegExp(`^${LONG}`) }).first().click();
      const frame = entryFrame(page, LONG, phone);
      await expect(shown(frame)).not.toBeEmpty();
      const { of } = await pageCount(frame);
      let found = false;
      for (let n = 1; n <= of; n += 1) {
        expect(await layoutProblems(page)).toEqual([]);
        if ((await shown(frame).getByRole('cell', { name: '999,999,999' }).count()) > 0) {
          found = true;
          await expect(shown(frame).getByRole('cell', { name: '999,999,999' })).toBeVisible();
          await page.screenshot({ path: `test-results/layout-screens/72-B7-messy-999-${size.name}-${scheme}.png` });
        }
        if (n < of) await nextButton(frame, phone, n).click();
      }
      expect(found).toBe(true);
      await box44(frame.getByRole('button', { name: `Pick ${LONG}` }));
      expect(await accessibilityProblems(page, phone ? '[role="dialog"]' : 'main')).toEqual([]);
    });
  }
}
