// The Magic tab's bento after Francis's notes of 17 Dec (loop 9b, `magic-bento-18-dec`; spec
// magic-tab-memorise-and-pray, "The bento after Francis's notes"; page 84, frames 84-R1, 84-R1d, 84-R2, 84-R2d, 84-RP1
// and 84-RP2, approved 2026-12-18). The world is layout.html's ?magic=1&embers=<kind>&magicTab=1&turning=1&spellSave=1:
// Wren, a level 3 Lantern Warden, arcane (a spell book) or divine (serving the Lantern Saint), with a save against spells
// of 13 on a d20, the long lantern's 78-letter name ready twice, and Turn the undead. At 1180, 1440 and 375 px, light and
// dark. Purposes, each a plain sentence:
//   1. Spell save is at the top right, beside In memory today, reading "Roll d20: 13+ saves.", and Next rest is under it;
//      on a phone they stand side by side under In memory today, in reading order.
//   2. Memorise (or Pray) and Spellbook fill their tile's row: 56 px high, as wide as the tile's inside, never wider
//      than 320 px (the cap holds at 1440 px).
//   3. Cast and Turn are 56 px high and 128 px wide; on a phone at least 96 px wide, and Cast stays whole beside the
//      long name.
//   4. Nothing spills sideways, and the page's layout and accessibility checks find nothing.
//   5. Spell save's ⓘ opens only the save's sheet (84-R3).
//   6. Spell lists shows the own lists and More lists, then every list and Fewer lists (84-R4, 84-R4b).
//   7. On a phone Serves runs across, and Pray's spell names are bold, a spell not chosen too (84-RP2, 84-D1).
// Each run saves the frame's picture (`layout-screens/84-<frame>-magic-bento-<size>-<kind>-<scheme>.png`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: '1440', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;

async function openMagic(page: Page, kind: 'arcane' | 'divine', scheme: 'light' | 'dark') {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.goto(`/layout.html?as=player&magic=1&embers=${kind}&magicTab=1&turning=1&spellSave=1`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.evaluate(() => document.fonts.ready);
  await openTab(page, 'Magic');
  await expect(page.getByRole('group', { name: 'Magic today' })).toBeVisible();
}

/** The frame a run draws: 84-R1 (arcane light), 84-R1d (arcane dark), 84-R2 (divine light), 84-R2d (divine dark); the phone's 84-RP1, 84-RP2. */
const frameOf = (size: string, kind: string, scheme: string) => (size === '375' ? (kind === 'arcane' ? '84-RP1' : '84-RP2') : `84-R${kind === 'arcane' ? 1 : 2}${scheme === 'dark' ? 'd' : ''}`);

const box = async (locator: Locator) => (await locator.boundingBox())!;

/** A tile's inside: its box less its own padding. */
async function inside(tile: Locator) {
  const b = await box(tile);
  const pad = await tile.evaluate((el) => {
    const s = getComputedStyle(el);
    return parseFloat(s.paddingLeft) + parseFloat(s.paddingRight);
  });
  return b.width - pad;
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${scheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      for (const kind of ['arcane', 'divine'] as const) {
        test(`1-4. the ${kind} bento of 84-R: Spell save top right, buttons across their tiles, Cast and Turn (${size.name}, ${scheme})`, async ({ page }) => {
          await openMagic(page, kind, scheme);
          const bento = page.getByRole('group', { name: 'Magic today' });
          const memory = bento.locator('.magic-memory');
          const save = bento.locator('.magic-save');
          const rest = bento.locator('.magic-rest');

          // 1. Spell save beside In memory today, Next rest under it (side by side on a phone, under In memory today).
          await expect(save).toHaveText('Spell saveⓘRoll d20: 13+ saves.');
          const m = await box(memory);
          const s = await box(save);
          const r = await box(rest);
          if (size.width >= 600) {
            expect(s.x, 'Spell save is right of In memory today').toBeGreaterThanOrEqual(m.x + m.width - 0.5);
            expect(Math.abs(s.y - m.y), 'Spell save is level with In memory today').toBeLessThanOrEqual(1);
            expect(Math.abs(r.x - s.x), 'Next rest is in Spell save’s column').toBeLessThanOrEqual(1);
          } else {
            expect(s.y, 'Spell save is under In memory today').toBeGreaterThanOrEqual(m.y + m.height - 0.5);
            expect(Math.abs(r.y - s.y), 'Next rest stands beside Spell save').toBeLessThanOrEqual(1);
          }
          expect(r.y, 'Next rest is not above Spell save').toBeGreaterThanOrEqual(s.y - 0.5);

          // 2. The tile buttons fill their row, 56 px high, up to 320 px.
          const tileButtons = [rest.getByRole('button', { name: kind === 'arcane' ? 'Memorise' : 'Pray' })];
          if (kind === 'arcane') tileButtons.push(bento.getByRole('button', { name: 'Spellbook' }));
          for (const button of tileButtons) {
            const b = await box(button);
            const tile = button.locator('xpath=ancestor::div[contains(@class, "tile")][1]');
            const room = await inside(tile);
            expect(Math.round(b.height), `${await button.textContent()} is 56 px high`).toBe(56);
            expect(Math.round(b.width), `${await button.textContent()} fills its tile up to 320 px`).toBe(Math.round(Math.min(room, 320)));
          }

          // 3. Cast and Turn: 56 high, 128 wide (at least 96 on a phone), each whole inside its row.
          const casts = await allOf(page.locator('.magic-tab__spells').getByRole('button', { name: /^Cast / }), { atLeast: 1 });
          for (const button of [...casts, bento.getByRole('button', { name: 'Turn', exact: true })]) {
            const b = await box(button);
            expect(Math.round(b.height), `${await button.textContent()} is 56 px high`).toBe(56);
            if (size.width >= 600) expect(Math.round(b.width), `${await button.textContent()} is 128 px wide`).toBe(128);
            else expect(Math.round(b.width), `${await button.textContent()} is at least 96 px wide`).toBeGreaterThanOrEqual(96);
            expect(b.x + b.width, 'the button stays on the screen').toBeLessThanOrEqual(size.width);
          }

          // 4. No spill; the checks.
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          if (size.name !== '1440') await page.screenshot({ path: `test-results/layout-screens/${frameOf(size.name, kind, scheme)}-magic-bento-${size.name}-${kind}-${scheme}.png`, fullPage: true });
        });
      }
    });
  }
}

// The sheets the bento opens (review of PR 1320, finding 3): 84-R3, Spell save's ⓘ, only this save's sheet; 84-R4,
// Spell lists with the character's own lists first and "More lists ▾"; 84-R4b, after More, every list and "Fewer lists
// ▴". At 1180 px, light and dark; each saves its picture (`84-R3-…`, `84-R4-…`, `84-R4b-…`).
for (const scheme of ['light', 'dark'] as const) {
  test.describe(`84-R3, 84-R4, 84-R4b (1180, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 } });

    test(`5. Spell save's ⓘ opens only the save's sheet (84-R3, ${scheme})`, async ({ page }) => {
      await openMagic(page, 'arcane', scheme);
      await page.getByRole('group', { name: 'Magic today' }).locator('.magic-save').getByRole('button').first().click();
      const sheet = page.getByRole('dialog', { name: /Save vs spells/ });
      await expect(sheet).toBeVisible();
      await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/84-R3-spell-save-sheet-1180-${scheme}.png` });
    });

    test(`6. Spell lists: own lists first, More lists, then every list and Fewer lists (84-R4, 84-R4b, ${scheme})`, async ({ page }) => {
      await openMagic(page, 'arcane', scheme);
      await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: 'Spell lists' }).click();
      const sheet = page.getByRole('dialog', { name: 'Spell lists' });
      await expect(sheet).toBeVisible();
      await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
      const more = sheet.getByRole('button', { name: 'More lists ▾' });
      await expect(more).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/84-R4-spell-lists-own-1180-${scheme}.png` });
      await more.click();
      await expect(sheet.getByRole('button', { name: 'Fewer lists ▴' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/84-R4b-spell-lists-more-1180-${scheme}.png` });
    });
  });
}

// The frames' type and the phone's Serves (review of PR 1320, finding 6): on 84-RP2 Serves runs across the phone, above
// Running now; on the rest sheets every spell's name is bold, chosen or not (84-C1, 84-D1, 84-P2).
test.describe('84-RP2 Serves, and the rest sheet names (375)', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('7. Serves runs across the phone; Pray’s names are bold, a spell not chosen too', async ({ page }) => {
    await openMagic(page, 'divine', 'light');
    const bento = page.getByRole('group', { name: 'Magic today' });
    const serves = await box(bento.getByRole('button', { name: /^Serves/ }).locator('xpath=ancestor-or-self::*[contains(@class, "tile")][1]'));
    const grid = await box(bento);
    expect(serves.width, 'Serves takes the phone’s two columns').toBeGreaterThan(grid.width * 0.9);
    await bento.locator('.magic-rest').getByRole('button', { name: 'Pray' }).click();
    const sheet = page.getByRole('dialog', { name: 'Pray' });
    await expect(sheet).toBeVisible();
    const weights = await sheet.locator('.list-row__title').evaluateAll((titles) => titles.map((t) => getComputedStyle(t.querySelector('b') ?? t).fontWeight));
    expect(weights.length, 'the sheet lists spells').toBeGreaterThan(0);
    for (const w of weights) expect(Number(w), 'every name is bold').toBeGreaterThanOrEqual(600);
  });
});
