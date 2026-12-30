// A carried item's power in the Abilities book of the new Player tab (#2220; docs/specs/player-tab.md, PLT5), built from
// the approved book (page 99, 99-P10) and its Uses line (99-P36, 99-Q22), on the app's own screen. The world is
// layout.html's ?magic=1&embers=divine&magicTab=1&turning=1&itemPower=1 (item-power-at-hand.spec.ts); with
// itemPower=long the name is 72 letters. At 1180 and 375 px, light and dark. In plain words:
//   1. The power has its star and its name in the list, and its page has its words and its uses; a tap on the mark spends
//      the use, a tap on the ring gives it back, and each target is 44 px.
//   2. A name of 72 letters wraps inside its row and its page; nothing scrolls sideways.
// Each is saved as a picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { waitForSettled } from './checks.ts';
import { SCHEMES, sound } from './openBookScreen.ts';

const POWER = 'Thornhilt blade: Bolster courage';
const LONG = 'Thornhilt blade of the drowned abbey: Bolster the courage of the fearful';
const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
];

async function openBook(page: Page, itemPower: '1' | 'long') {
  await page.goto(`/layout.html?as=player&new=player&magic=1&embers=divine&magicTab=1&turning=1&itemPower=${itemPower}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('button', { name: 'Character', exact: true }).click();
  await page.getByRole('button', { name: 'Abilities', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Abilities', exact: true });
  await expect(book).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the open book');
  return book;
}

for (const scheme of SCHEMES) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    test.describe(`an item's power in the Abilities book (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      for (const [flag, name] of [['1', POWER], ['long', LONG]] as const) {
        test(flag === '1' ? '1. its star, its name, its words and its uses' : '2. a name of 72 letters', async ({ page }) => {
          const book = await openBook(page, flag);
          const row = book.getByRole('button', { name, exact: true });
          await row.scrollIntoViewIfNeeded();
          await expect(book.getByRole('button', { name: `Unpin ${name}`, exact: true })).toBeVisible();
          await sound(page, book);
          await page.screenshot({ path: `test-results/layout-screens/item-power-book-list${flag === 'long' ? '-long' : ''}-${at}.png`, animations: 'disabled' });
          await row.click();
          const read = book.getByRole('article');
          await expect(read.getByRole('heading', { name, exact: true })).toBeVisible();
          await expect(read.getByText('Casts Unmake fear', { exact: true })).toBeVisible();
          await expect(read.getByText('Uses per day', { exact: true })).toBeVisible();
          const use = book.getByRole('button', { name: `Use ${name}`, exact: true });
          const box = (await use.boundingBox())!;
          expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(43.5);
          await sound(page, book);
          await page.screenshot({ path: `test-results/layout-screens/item-power-book-page${flag === 'long' ? '-long' : ''}-${at}.png`, animations: 'disabled' });
          await use.click();
          const back = book.getByRole('button', { name: `Give back a use of ${name}`, exact: true });
          await expect(back).toBeVisible();
          await expect(use).toHaveCount(0);
          await back.click();
          await expect(use).toBeVisible();
        });
      }
    });
  }
}
