// FX2-11b (#758), #2118: the spread in creation's side panel, on one page that scrolls (Francis, 24 Dec 2026, "One
// page"; the look of page 72's frame 72-B7 without its pages and chevrons). Creation runs on the invented Fen Muster
// (?as=new&gear=1) with the Lantern Warden's and the Bog folk's spreads (&spread=1; &spread=messy: the class named at 45
// letters, its table to level 999; src/testing/layoutP1Spread.ts), at 1180 × 820, the PC and 375, light and dark, and the
// tablet turned. Purposes, each a plain sentence:
//   1. 72-B7: the kindred's and the class's entry opens in creation's side panel (a sheet on a phone) at its top, with no
//      page arrows and no page count; its name, ✕ and Pick stay in sight at the top and at the end of the words; a tap on
//      Pick picks it.
//   2. When a tablet is turned, the panel fits the room it then has: Pick stays in sight.
//      So it does when the entry is opened on a scrolled page and the page is then scrolled back to its top.
//   3. In creation no row of a level table is bold: there is no character's level yet.
//   4. An entry with no spread (Stone kin) keeps today's panel.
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
const words = (frame: Locator) => frame.locator('.spread-reader');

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

/** On to the Class step, the Bog folk picked from their row. */
async function toClass(page: Page) {
  await page.getByRole('checkbox', { name: 'Pick Bog folk' }).first().click();
  await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Class/);
}

/** The open entry: the side panel beside the list from 700 px, the sheet under it. Its root is what scrolls. */
const entryFrame = (page: Page, name: string, phone: boolean) => (phone ? page.getByRole('dialog', { name }) : page.getByRole('complementary', { name }));

async function openEntry(page: Page, name: string, phone: boolean) {
  await page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  const frame = entryFrame(page, name, phone);
  await expect(words(frame)).not.toBeEmpty();
  return frame;
}

const scrollToEnd = (frame: Locator) => frame.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));

/** The ✕ and the entry's button are whole on the screen and inside the frame, 44 px, and nothing lies over them. */
async function endsInSight(frame: Locator, name: string, height: number) {
  const card = (await frame.boundingBox())!;
  for (const button of [frame.getByRole('button', { name: 'Close' }), frame.getByRole('button', { name: `Pick ${name}` })]) {
    const box = (await button.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.y).toBeGreaterThanOrEqual(Math.max(0, card.y));
    expect(box.y + box.height).toBeLessThanOrEqual(Math.min(height, card.y + card.height));
    await button.click({ trial: true });
  }
}

// Purpose 2: opened upright, then turned to landscape (a shorter screen), the panel takes the room it then has.
test('a tablet turned: the panel fits the screen again, Pick in sight', async ({ page }) => {
  await toKindred(page, '1', { width: 820, height: 1180 });
  await toClass(page);
  const panel = await openEntry(page, 'Lantern Warden', false);
  await endsInSight(panel, 'Lantern Warden', 1180);
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect.poll(async () => { const b = (await panel.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(820);
  await endsInSight(panel, 'Lantern Warden', 820);
  expect(await layoutProblems(page)).toEqual([]);
  await page.screenshot({ path: 'test-results/layout-screens/2118-creation-class-turned.png' });
});

// Purpose 2: opened with the page scrolled down, the panel is tall; the page scrolled back up, it shrinks to its room.
test('an entry opened on a scrolled page keeps Pick in sight when the page scrolls back', async ({ page }) => {
  await toKindred(page, '1', { width: 1180, height: 560 });
  await toClass(page);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(100);
  const row = page.getByRole('button', { name: /^Lantern Warden/ }).first();
  await row.evaluate((el) => (el as HTMLElement).click()); // a real tap would first scroll the row into view
  const panel = entryFrame(page, 'Lantern Warden', false);
  await expect(words(panel)).not.toBeEmpty();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect.poll(async () => { const b = (await panel.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(560);
  await endsInSight(panel, 'Lantern Warden', 560);
});

// Purpose (cef-7): on a screen tall enough for the whole kindred, Pick stands alone at the foot's right.
test('cef-7: a kindred that fits, Pick alone at the foot’s right', async ({ page }) => {
  await toKindred(page, '1', { width: 1440, height: 1600 });
  const frame = await openEntry(page, 'Bog folk', false);
  expect(await frame.evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1);
  const foot = (await frame.locator('.spread-reader__foot').boundingBox())!;
  const pick = (await frame.getByRole('button', { name: 'Pick Bog folk' }).boundingBox())!;
  const padEnd = await frame.locator('.spread-reader__foot').evaluate((el) => parseFloat(getComputedStyle(el).paddingRight));
  expect(Math.abs(pick.x + pick.width - (foot.x + foot.width - padEnd))).toBeLessThanOrEqual(1);
  expect(await layoutProblems(page)).toEqual([]);
});

for (const size of SIZES) {
  const phone = size.name === 'phone';
  for (const scheme of SCHEMES) {
    test(`72-B7: the kindred in creation, Pick in sight throughout (${size.name}, ${scheme})`, async ({ page }) => {
      await toKindred(page, '1', size, scheme);
      const frame = await openEntry(page, 'Bog folk', phone);
      // The ✕ and Pick alone: no arrows; and no page count.
      await expect(frame.getByRole('button')).toHaveCount(2);
      await expect(frame.getByText(/\d of \d/)).toHaveCount(0);
      await expect(frame.getByText('Requirements')).toBeInViewport();
      await endsInSight(frame, 'Bog folk', size.height);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, phone ? '[role="dialog"]' : 'main')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-creation-kindred-top-${size.name}-${scheme}.png` });
      await scrollToEnd(frame);
      await endsInSight(frame, 'Bog folk', size.height);
      await expect(frame.getByText('From your setting’s rules: Fen sample, p. 7.')).toBeInViewport({ ratio: 1 });
      expect(await layoutProblems(page)).toEqual([]);
      await frame.getByRole('button', { name: 'Pick Bog folk' }).click();
      await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Class/);
    });

    test(`in creation no level row is bold; no spread keeps today's panel (${size.name}, ${scheme})`, async ({ page }) => {
      await toKindred(page, '1', size, scheme);
      // Stone kin has no spread: today's panel.
      await page.getByRole('button', { name: /^Stone kin/ }).first().click();
      const today = entryFrame(page, 'Stone kin', phone);
      await expect(today).toBeVisible();
      await expect(words(today)).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/72-B7-no-spread-${size.name}-${scheme}.png` });
      await today.getByRole('button', { name: 'Pick Stone kin' }).click();
      await expect(page.getByRole('heading', { level: 1 }).first()).toHaveText(/^Class/);
      const frame = await openEntry(page, 'Lantern Warden', phone);
      await expect(frame.getByRole('table')).toHaveCount(3);
      await expect(frame.locator('tr.book-table__marked')).toHaveCount(0);
      await endsInSight(frame, 'Lantern Warden', size.height);
      expect(await accessibilityProblems(page, phone ? '[role="dialog"]' : 'main')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-creation-class-top-${size.name}-${scheme}.png` });
      await frame.evaluate((el) => el.scrollTo({ top: el.scrollHeight / 3 }));
      await endsInSight(frame, 'Lantern Warden', size.height);
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-creation-class-scrolled-${size.name}-${scheme}.png` });
    });

    test(`the messy data in creation: a 45-letter class, a table to level 999 (${size.name}, ${scheme})`, async ({ page }) => {
      await toKindred(page, 'messy', size, scheme);
      await toClass(page);
      const frame = await openEntry(page, LONG, phone);
      expect(await layoutProblems(page)).toEqual([]);
      const cell = frame.getByRole('cell', { name: '999,999,999' });
      await cell.scrollIntoViewIfNeeded();
      await expect(cell).toBeInViewport();
      await endsInSight(frame, LONG, size.height);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, phone ? '[role="dialog"]' : 'main')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/2118-creation-messy-999-${size.name}-${scheme}.png` });
    });
  }
}
