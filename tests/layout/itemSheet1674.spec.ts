// The item sheet and the magic item's rows (#1674; page 97, frames 97-G30 and 97-G31, approved 2026-12-21 and 22), on the
// layout page's wreck (`magicItem=1|messy`; src/testing/layoutHarness.tsx), in a real browser at 1180 × 820, 1440 × 900
// and 375 × 812, light and dark. Purposes, in plain words:
//   97-G30. A tap on the lantern's box in the book's words opens its sheet: its name as the title beside the ✕ (#2384), its
//        words, then Destroy, plain, and Give, the one accent, side by side (one above the other on a phone).
//   97-G31. The dagger's sheet: four rows, each with an eye of 44 px or more at the right, in one column; once a row is
//        shown the spark stands before the title.
//   Messy: a long name and twelve properties: the ✕ and the foot stay in view, the last row's eye can be reached.
//   Carried (`magicShown=1`): the player who has it reads the shown rows with no eye; the GM's sheet of it has the eyes.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
// Pictures: test-results/layout-screens/item1674-<frame>-<width>-<scheme>.png, to be set beside the frames.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet held sideways', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const LONG = 'Tideglass of the Nine Drowned Wardens and the Long Sedge Bell';

/** A sheet rising from the foot on a phone, and an eye's glow: wait until they have ended, never more than a second. */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

/** The wreck, then the sheet of the item whose box says `box`. */
async function openItem(page: Page, scheme: 'light' | 'dark', flag: '1' | 'messy', box: string, name: string) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&magicItem=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('button', { name: `Open ${box}` }).click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await settled(page);
  return sheet;
}

/** The page's rules, then its picture. */
async function drawn(page: Page, frame: string, width: number, scheme: string) {
  await settled(page);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/item1674-${frame}-${width}-${scheme}.png` });
}

/** Destroy then Give, whole in the sheet and the screen: side by side and as wide as each other, or stacked on a phone. */
async function expectFoot(page: Page, sheet: Locator, phone: boolean) {
  const buttons = sheet.locator('.dialog__actions button');
  await expect(buttons).toHaveText(['Destroy', 'Give']);
  await expect(sheet.locator('.button-primary')).toHaveText('Give');
  const [destroy, give] = await buttons.evaluateAll((els) => els.map((el) => { const b = el.getBoundingClientRect(); return { x: b.x, y: b.y, right: b.right, bottom: b.bottom, w: b.width, h: b.height }; }));
  for (const b of [destroy!, give!]) {
    expect(b.h).toBeGreaterThanOrEqual(44);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.bottom).toBeLessThanOrEqual(page.viewportSize()!.height + 0.5);
  }
  expect(Math.abs(destroy!.w - give!.w)).toBeLessThan(1);
  if (phone) expect(give!.y - destroy!.bottom).toBeGreaterThanOrEqual(7.5);
  else {
    expect(Math.abs(give!.y - destroy!.y)).toBeLessThan(1);
    expect(give!.x - destroy!.right).toBeGreaterThanOrEqual(7.5);
  }
}

/** The eyes stand in one column at the rows' right, each 44 px or more, level with its row and clear of its words. */
async function expectEyes(sheet: Locator, count: number) {
  await expect(sheet.getByRole('switch')).toHaveCount(count);
  const rows = await sheet.locator('.magic-rows__row').evaluateAll((els) =>
    els.map((el) => {
      const eye = el.querySelector('[role="switch"]')!.getBoundingClientRect();
      const range = document.createRange();
      const words = [...el.querySelector('p')!.querySelectorAll('*'), el.querySelector('p')!].flatMap((n) => [...n.childNodes]).filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => { range.selectNode(n); return range.getBoundingClientRect().right; });
      const row = el.getBoundingClientRect();
      return { x: eye.x, w: eye.width, h: eye.height, words: Math.max(...words), off: Math.abs((eye.top + eye.bottom) / 2 - (row.top + row.bottom) / 2) };
    }),
  );
  expect(rows).toHaveLength(count);
  expect(new Set(rows.map((r) => Math.round(r.x))).size).toBe(1);
  for (const r of rows) {
    expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(43.5);
    expect(r.words).toBeLessThanOrEqual(r.x + 0.5);
    expect(r.off).toBeLessThan(2);
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the item sheet (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, reducedMotion: 'reduce' });
      const phone = size.width < 700;

      // Purpose: 97-G30, an item's words with Destroy and Give; no eye and no spark on a thing that is not magic.
      test('97-G30: an item with Destroy and Give', async ({ page }) => {
        const sheet = await openItem(page, scheme, '1', 'Drowned lantern', 'Drowned lantern');
        await expect(sheet).toContainText('Burns under water for one hour a day.');
        await expect(sheet.locator('.spark')).toHaveCount(0);
        await expect(sheet.getByRole('switch')).toHaveCount(0);
        await expectFoot(page, sheet, phone);
        await drawn(page, '97-G30', size.width, scheme);
      });

      // Purpose: one tap on Destroy closes the sheet with no question, and the toast says what is gone, with Undo.
      test('Destroy: the toast with Undo', async ({ page }) => {
        const sheet = await openItem(page, scheme, '1', 'Drowned lantern', 'Drowned lantern');
        await sheet.getByRole('button', { name: 'Destroy' }).click();
        const toast = page.locator('.toast').filter({ hasText: 'lantern' });
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await settled(page);
        expect(await layoutProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/item1674-destroyed-${size.width}-${scheme}.png` });
      });

      // Purpose: 97-G31, four rows with their eyes; none open and no spark at first; with two shown, as the frame, the
      // spark stands at the head and the rows keep their places.
      test('97-G31: a magic item’s rows, each with its eye', async ({ page }) => {
        const sheet = await openItem(page, scheme, '1', 'Glass dagger', 'Tideglass dagger');
        await expectEyes(sheet, 4);
        await expect(sheet.locator('.spark')).toHaveCount(0);
        const at = await sheet.locator('.magic-rows').boundingBox();
        for (const lead of ['Keen', 'Gill-breath']) {
          await sheet.getByRole('switch', { name: `Show players: ${lead}` }).click();
          await expect(sheet.getByRole('switch', { name: `Show players: ${lead}` })).toHaveAttribute('aria-checked', 'true');
        }
        await expect(sheet.locator('.spark')).toHaveCount(1);
        expect(Math.abs((await sheet.locator('.magic-rows').boundingBox())!.width - at!.width)).toBeLessThan(1);
        await expectEyes(sheet, 4);
        await expectFoot(page, sheet, phone);
        await drawn(page, '97-G31', size.width, scheme);
      });

      // Purpose: a long name and twelve properties do not push the ✕ or the foot off the screen, and the last eye is
      // reached by scrolling the sheet.
      test('97-G31 with long words and many rows', async ({ page }) => {
        const sheet = await openItem(page, scheme, 'messy', 'Glass dagger', LONG);
        await expectEyes(sheet, 13);
        await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        await expectFoot(page, sheet, phone);
        await drawn(page, '97-G31-messy', size.width, scheme);
        await sheet.evaluate((card) => card.scrollTo({ top: card.scrollHeight }));
        const last = sheet.getByRole('switch', { name: 'Show players: Rune 9' });
        const eye = (await last.boundingBox())!;
        const foot = (await sheet.locator('.dialog__actions').boundingBox())!;
        expect(eye.y + eye.height).toBeLessThanOrEqual(foot.y);
        await last.click();
        await expect(last).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        await expectFoot(page, sheet, phone);
        await drawn(page, '97-G31-messy-end', size.width, scheme);
      });

      // Purpose: once shown, Wren's player reads the real name and the shown rows on the Pack's sheet of it, with the
      // spark and no eye; the longest name fits.
      test('a player’s sheet of the item, once shown', async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto('/layout.html?as=player&new=pack&placePage=wreck&session=running&magicItem=messy&magicShown=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Pack');
        await page.locator('.pack-page .thing-row').getByText(LONG).first().click();
        const sheet = page.getByRole('dialog', { name: LONG });
        await expect(sheet.getByText('Once a day, the holder breathes water for one turn.')).toBeVisible();
        await expect(sheet).not.toContainText('The holder can never swim.');
        await expect(sheet.getByRole('switch', { name: /Show players/ })).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await drawn(page, 'player', size.width, scheme);
      });

      // Purpose: the GM's sheet of the item someone carries has the same rows and eyes.
      test('the GM’s sheet of the carried item has the eyes', async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.goto('/layout.html?as=gm&new=pack&placePage=wreck&session=running&magicItem=1&magicShown=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await page.getByRole('button', { name: /^Wren/ }).first().click();
        await openTab(page, 'Pack');
        await page.locator('.pack-page .thing-row').getByText('Tideglass dagger').first().click();
        const sheet = page.getByRole('dialog', { name: 'Tideglass dagger' });
        await expectEyes(sheet, 4);
        // Said once, in the rows with the eyes, which begin at the sheet's own edge.
        await expect(sheet.getByText('+1 to hit and damage.')).toHaveCount(1);
        const edge = (await sheet.getByRole('group', { name: 'Move Tideglass dagger to' }).boundingBox())!;
        expect(Math.abs((await sheet.locator('.magic-rows__row').first().boundingBox())!.x - edge.x)).toBeLessThan(2);
        await page.evaluate(() => document.fonts.ready);
        await drawn(page, 'gm-carried', size.width, scheme);
      });
    });
  }
}
