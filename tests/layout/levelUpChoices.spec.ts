// #2569, part 1: a class's roll at each level and its language on the level-up page (sheets `level-up-choices`, approved
// 2026-12-30). The app's own page, `layout.html?as=player&new=player&p1=1&levelUp=previewsigns`
// (src/testing/layoutHarness.tsx). What the pictures alone do not prove: the second table comes into view, the open book
// stands level with the ✕, ⓘ only reads, and nothing is cut. Tablet 1180 × 820 and a phone 375 × 812. Invented names.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;
const LOOKS = [
  { dark: false, larger: false, end: 'light' },
  { dark: true, larger: false, end: 'dark' },
  { dark: false, larger: true, end: 'larger' },
] as const;

const picture = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2569-${name}.png` });

/** The open book and the ✕ of a pop-up's head stand at one height, both 44 px or more. */
async function headIsLevel(pop: Locator) {
  const book = (await pop.getByRole('button', { name: 'Your class’s level rules' }).boundingBox())!;
  const close = (await pop.getByRole('button', { name: /^Close/ }).boundingBox())!;
  expect(Math.abs(book.y - close.y)).toBeLessThanOrEqual(0.5);
  expect(Math.min(book.width, book.height)).toBeGreaterThanOrEqual(44);
  expect(book.x + book.width).toBeLessThanOrEqual(close.x);
}

for (const size of SIZES) {
  for (const look of LOOKS) {
    const end = `${size.width}-${look.end}`;

    // Purpose (#2569): from the page to the made choices, by tap: the drawn rows, the first table alone, the second one
    // in view under it, ⓘ over a row that picks nothing, a sign Wren has marked and still tappable, the languages, and
    // the rows as made.
    test(`the roll for a new sign and the language (${size.width}, ${look.end})`, async ({ page }) => {
      if (look.dark) await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      if (look.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await page.setViewportSize(size);
      await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=previewsigns');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.player-page .level-tile').click();
      const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
      await sheet.getByRole('button', { name: 'Languages, choose' }).scrollIntoViewIfNeeded();
      await picture(page, `page-${end}`);
      expect(await layoutProblems(page)).toEqual([]);

      await sheet.getByRole('button', { name: 'Fen signs, roll' }).click();
      const roll = page.getByRole('dialog', { name: 'Fen signs at level 4' });
      await expect(roll.getByRole('radio')).toHaveCount(4);
      await headIsLevel(roll);
      await picture(page, `roll-${end}`);
      await roll.getByRole('radio', { name: /One bright sign/ }).click();
      await expect(roll.getByRole('radio')).toHaveCount(8);
      const second = roll.getByRole('group', { name: 'Bright signs' });
      // The second table is in view without a scroll by hand: whole over Done where it fits, else its first row.
      await expect(second.getByRole('radio').first()).toBeInViewport();
      const [first, last, done] = await Promise.all([second.getByRole('radio').first().boundingBox(), second.getByRole('radio').last().boundingBox(), roll.getByRole('button', { name: 'Done' }).boundingBox()]);
      if (!look.larger) expect(last!.y + last!.height).toBeLessThanOrEqual(done!.y);
      expect(first!.y + first!.height).toBeLessThanOrEqual(done!.y);
      await expect(roll.getByText('Already yours')).toBeVisible();
      await second.getByRole('button', { name: 'Marsh Door: read it' }).click();
      await expect(page.getByRole('dialog', { name: 'Marsh Door' })).toBeVisible();
      await page.getByRole('dialog', { name: 'Marsh Door' }).getByRole('button', { name: /^Close/ }).click();
      await expect(second.getByRole('radio', { checked: true })).toHaveCount(0);
      await second.getByRole('radio', { name: /Marsh Door/ }).click({ position: { x: 16, y: 16 } });
      await expect(second.getByRole('radio', { name: /Marsh Door/ })).toBeChecked();
      await picture(page, `roll-second-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await roll.getByRole('button', { name: 'Done' }).click();

      await sheet.getByRole('button', { name: 'Languages, choose' }).click();
      const tongues = page.getByRole('dialog', { name: 'Languages at level 4' });
      await headIsLevel(tongues);
      await picture(page, `language-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await tongues.getByRole('checkbox', { name: /Heronspeech/ }).click();
      await tongues.getByRole('button', { name: 'Done' }).click();
      await expect(sheet.getByText('Fen signs: Marsh Door')).toBeVisible();
      await expect(sheet.getByText('One bright sign')).toBeVisible();
      await sheet.getByText('Languages: Heronspeech').scrollIntoViewIfNeeded();
      await picture(page, `made-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose (#2569, the review): the states no drawing has: Done too early, a row whose second table this device lacks,
    // and the open book from inside the pop-up.
    test(`what the setting lacks (${size.width}, ${look.end})`, async ({ page }) => {
      if (look.dark) await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      if (look.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await page.setViewportSize(size);
      await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=previewsignslack');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.locator('.player-page .level-tile').click();
      const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
      await sheet.getByRole('button', { name: 'Fen signs, roll' }).click();
      const roll = page.getByRole('dialog', { name: 'Fen signs at level 4' });
      await roll.getByRole('button', { name: 'Done' }).click();
      await expect(page.locator('.button-tip')).toHaveText(/Roll 2d4/);
      await picture(page, `early-done-${end}`);
      await page.keyboard.press('Escape');
      await expect(roll).toBeVisible();
      await expect(roll.getByText("Not among your setting's tables")).toBeVisible();
      await roll.getByRole('radio', { name: /One small sign/ }).click();
      await expect(page.locator('.button-tip')).toHaveText(/isn't among your setting's tables/);
      await picture(page, `lacks-table-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await roll.getByRole('button', { name: 'Your class’s level rules' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(3);
      await picture(page, `rules-over-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose (#2675): a knack Wren has is refused with the reason at the tapped button, from its row and from its open
    // entry, which stays; Bane may be taken again, for another kind of foe.
    test(`a knack taken twice (${size.width}, ${look.end})`, async ({ page }) => {
      if (look.dark) await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      if (look.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await page.setViewportSize(size);
      await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=previewtwice');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.player-page .level-tile').click();
      await page.getByRole('dialog', { name: /reaches level 4/ }).getByRole('button', { name: 'Fen knack, choose' }).click();
      const knacks = page.getByRole('dialog', { name: 'Fen knack' });
      const tip = page.locator('.button-tip');
      const pick = knacks.getByRole('checkbox', { name: /Eel grip/ });
      await pick.click();
      await expect(tip).toHaveText('Already yours: pick another.');
      const [said, button] = [(await tip.boundingBox())!, (await pick.boundingBox())!];
      expect(Math.min(Math.abs(said.y + said.height - button.y), Math.abs(said.y - button.y - button.height))).toBeLessThanOrEqual(24);
      await picture(page, `twice-row-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(tip).toHaveCount(0);
      await knacks.getByText('Eel grip', { exact: true }).click();
      const entry = page.getByRole('dialog', { name: 'Eel grip' });
      await entry.getByRole('button', { name: /^Pick/ }).click();
      await expect(tip).toHaveText('Already yours: pick another.');
      await expect(entry).toBeVisible();
      await picture(page, `twice-entry-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await page.keyboard.press('Escape');
      await entry.getByRole('button', { name: /^Close/ }).click();
      await knacks.getByRole('checkbox', { name: /Bane/ }).click();
      await knacks.getByRole('textbox', { name: /Kind of foe/ }).fill('Herons');
      await picture(page, `twice-again-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (#2569, the review): a first table this device lacks says to ask the GM, and a sheet that holds every
    // language offers none. A page of its own: the browser keeps the packs of the one before.
    test(`no first table, no language left (${size.width}, ${look.end})`, async ({ page }) => {
      if (look.dark) await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      if (look.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await page.setViewportSize(size);
      await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=previewsignsnone');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.locator('.player-page .level-tile').click();
      const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
      await sheet.getByRole('button', { name: /, roll$/ }).click();
      await expect(page.getByRole('dialog').last()).toContainText('Ask your GM.');
      await picture(page, `no-table-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await page.getByRole('dialog').last().getByRole('button', { name: /^Close/ }).click();
      await sheet.getByRole('button', { name: 'Languages, choose' }).click();
      const tongues = page.getByRole('dialog', { name: 'Languages at level 4' });
      await expect(tongues.getByRole('checkbox')).toHaveCount(0);
      await picture(page, `no-language-left-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (#2569): a roll that gives nothing is made too, and says so on its row in the book's words.
    test(`a roll that gives nothing (${size.width}, ${look.end})`, async ({ page }) => {
      if (look.dark) await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      if (look.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await page.setViewportSize(size);
      await page.goto('/layout.html?as=player&new=player&p1=1&levelUp=previewsigns');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.locator('.player-page .level-tile').click();
      const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
      await sheet.getByRole('button', { name: 'Fen signs, roll' }).click();
      const roll = page.getByRole('dialog', { name: 'Fen signs at level 4' });
      await roll.getByRole('radio', { name: /no sign/ }).click();
      await roll.getByRole('button', { name: 'Done' }).click();
      const row = sheet.getByText('Fen signs: The lamps stay dark: no sign');
      await row.scrollIntoViewIfNeeded();
      await expect(sheet.getByText('1 of 3 made')).toBeVisible();
      await picture(page, `miss-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
