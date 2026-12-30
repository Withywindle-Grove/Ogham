// #2569, part 2: a kindred's growth on the level-up page, and "From earlier levels" in Experience (sheets
// `level-up-choices`, approved 2026-12-30). The app's own page, `layout.html?as=player&new=player&p1=1&rolls=…`
// (src/testing/layoutLevelRolls.ts). Tablet 1180 × 820 and a phone 375 × 812. Invented names.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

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

for (const size of SIZES) {
  for (const look of LOOKS) {
    const end = `${size.width}-${look.end}`;
    const open = async (page: Page, flags: string) => {
      if (look.dark) await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      if (look.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await page.setViewportSize(size);
      await page.goto(`/layout.html?as=player&new=player&p1=1&${flags}`);
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.player-page .level-tile').click();
    };

    // Purpose: the drawn row, last among the choices; its table with "Already yours" under the growth Wren has, every row
    // and Done in reach; and the row as made, with no line under it.
    test(`a growth at a level (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'levelUp=previewsigns&rolls=growth');
      const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
      const row = sheet.getByRole('button', { name: 'Moss growth, roll' });
      await row.scrollIntoViewIfNeeded();
      await picture(page, `growth-row-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await row.click();
      const pop = page.getByRole('dialog', { name: 'Moss growth at level 4' });
      await expect(pop.getByRole('radio')).toHaveCount(8);
      await expect(pop.getByRole('radio', { name: /Duckweed under the nails.*Already yours/ })).toBeVisible();
      const book = (await pop.getByRole('button', { name: 'Your kindred’s rules' }).boundingBox())!;
      const close = (await pop.getByRole('button', { name: /^Close/ }).boundingBox())!;
      expect(Math.abs(book.y - close.y)).toBeLessThanOrEqual(0.5);
      expect(Math.min(book.width, book.height)).toBeGreaterThanOrEqual(44);
      await pop.getByRole('radio', { name: /Reeds behind the ears/ }).click();
      await picture(page, `growth-pop-up-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await pop.getByRole('button', { name: 'Your kindred’s rules' }).click();
      await expect(page.getByRole('dialog', { name: 'Moss kin' })).toBeVisible();
      await picture(page, `growth-kindred-${end}`);
      await page.getByRole('dialog', { name: 'Moss kin' }).getByRole('button', { name: /^Close/ }).click();
      await pop.getByRole('button', { name: 'Done' }).click();
      const made = sheet.getByText('Moss growth: Reeds behind the ears');
      await made.scrollIntoViewIfNeeded();
      await expect(made).toBeVisible();
      await picture(page, `growth-made-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: both kinds on one raised tile under a red heading, each with its levels; the lowest level opens; what came of
    // it takes the level off its row, with Undo in reach over the pop-up.
    test(`the rolls from earlier levels (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'rolls=both&partyXp=1&lastShare=1');
      const xp = page.getByRole('dialog', { name: 'Experience' });
      const part = xp.getByRole('region', { name: 'From earlier levels' });
      await expect(part.getByText('2 rolls, for levels 2 and 3')).toHaveCount(2);
      const [share, own, party] = await Promise.all([xp.getByRole('button', { name: /^Your share/ }).boundingBox(), part.boundingBox(), xp.getByRole('heading', { name: 'The party' }).boundingBox()]);
      expect(share!.y).toBeLessThan(own!.y);
      expect(own!.y + own!.height).toBeLessThanOrEqual(party!.y);
      for (const button of await allOf(part.getByRole('button'), { atLeast: 2 })) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await picture(page, `earlier-both-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);

      await part.getByRole('button', { name: /^Fen signs/ }).click();
      const signs = page.getByRole('dialog', { name: 'Fen signs at level 2' });
      await signs.getByRole('radio', { name: /no sign/ }).click();
      await picture(page, `earlier-roll-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await signs.getByRole('button', { name: 'Done' }).click();
      await expect(part.getByText('1 roll, for level 3')).toBeVisible();
      await expect(page.getByText('Fen signs at level 2: The lamps stay dark: no sign')).toBeVisible();
      await picture(page, `earlier-kept-${end}`);
      await page.getByRole('button', { name: 'Undo' }).click();
      await expect(part.getByText('2 rolls, for levels 2 and 3')).toHaveCount(2);
    });

    // Purpose: one kind alone is one row on its tile.
    test(`one kind (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'rolls=growth&partyXp=1&lastShare=1');
      const part = page.getByRole('dialog', { name: 'Experience' }).getByRole('region', { name: 'From earlier levels' });
      await expect(part.getByRole('button')).toHaveCount(1);
      await picture(page, `earlier-one-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: with none left the pop-up reads as before.
    test(`no roll left (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'rolls=none&partyXp=1&lastShare=1');
      await expect(page.getByRole('heading', { name: 'The party' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'From earlier levels' })).toHaveCount(0);
      await picture(page, `earlier-none-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: a failed read says so and what to do.
    test(`a failed read (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'rolls=unread&partyXp=1&lastShare=1');
      await expect(page.getByRole('dialog', { name: 'Experience' }).getByRole('alert')).toContainText("Couldn't read the rolls from earlier levels.");
      await picture(page, `earlier-unread-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: a table this device lacks sends the player to the GM.
    test(`no table on the device (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'rolls=lacks&partyXp=1&lastShare=1');
      const part = page.getByRole('dialog', { name: 'Experience' }).getByRole('region', { name: 'From earlier levels' });
      await part.getByRole('button').click();
      await expect(page.getByRole('dialog', { name: 'Growth' })).toContainText('Ask your GM.');
      await picture(page, `earlier-lacks-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: a roll another device made first closes the pop-up, says why, and shows what is left.
    test(`made on another device first (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'rolls=late&partyXp=1&lastShare=1');
      const part = page.getByRole('dialog', { name: 'Experience' }).getByRole('region', { name: 'From earlier levels' });
      await part.getByRole('button').click();
      const pop = page.getByRole('dialog', { name: 'Moss growth at level 2' });
      await pop.getByRole('radio', { name: /Reeds/ }).click();
      await pop.getByRole('button', { name: 'Done' }).click();
      await expect(page.getByText('No roll is left for that level.')).toBeVisible();
      await expect(pop).toHaveCount(0);
      await expect(part.getByText('1 roll, for level 3')).toBeVisible();
      await picture(page, `earlier-late-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose: long names and thirteen levels wrap, uncut; so does the long table.
    test(`long names (${size.width}, ${look.end})`, async ({ page }) => {
      await open(page, 'rolls=messy&partyXp=messy&lastShare=messy');
      const part = page.getByRole('dialog', { name: 'Experience' }).getByRole('region', { name: 'From earlier levels' });
      await expect(part.getByText('13 rolls, for each level from 2 to 14')).toHaveCount(2);
      await part.scrollIntoViewIfNeeded();
      await picture(page, `earlier-long-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
      await part.getByRole('button').last().click();
      await expect(page.getByRole('dialog').last().getByRole('radio')).toHaveCount(8);
      await picture(page, `earlier-long-roll-${end}`);
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}
