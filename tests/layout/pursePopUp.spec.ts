// The Purse (#1880; docs/specs/pack-tab.md, PKT8; page 100, frames 100-P14, P15, Q14, Q15, approved 2026-12-22), opened
// from the app's own Player tab on the layout page (`?new=player&p1=1&purse=…`, layoutPurse.ts), at five widths, in light
// and dark. What it checks, in plain words:
//   1. The tiles stand level, three or four across on a tablet and three across or two by two on a phone; the boxes of a
//      row are level; the three buttons are equal, 56 px, under the tiles; the ✕ is over the tiles, which take the full
//      width (std-2, #2321); the pop-up is 760 px wide, or 900 with four coins, less where the screen is less.
//   2. Each icon has its metal's colour, and a coin with no metal the quiet one.
//   3. A refusal, the Give sheet with the Party Stash first, long names, 0 and 999,999,999, and larger text all stay
//      inside the screen: no figure or word cut, targets of 44 px, no sideways scroll, axe clean.
//   4. After each act the pop-up is shut and the toast has Undo.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPurse(page: Page, purse: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&new=player&p1=1&purse=${purse}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: 'Domain', exact: true }).click();
  await page.getByRole('button', { name: 'Purse', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Purse' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });
const press = (page: Page, name: string) => page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
const boxes = (page: Page, selector: string) => page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map(({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) })));

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** What runs past its tile or its button, or under a coin's icon: by the words' own rects. */
const cut = (page: Page) =>
  page.locator('.coin-box, .coin-form .button-secondary').evaluateAll((all) =>
    all.flatMap((el) => {
      const edge = el.getBoundingClientRect();
      const icon = el.querySelector('.coin-box__icon')?.getBoundingClientRect();
      const words = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const bad: string[] = [];
      for (let node = words.nextNode(); node; node = words.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) {
          if (r.left < edge.left || r.right > edge.right + 0.5 || r.bottom > edge.bottom + 0.5) bad.push(`${node.textContent}: past its edge`);
          if (icon && r.right > icon.left && r.left < icon.right && r.bottom > icon.top + 4 && r.top < icon.bottom - 4) bad.push(`${node.textContent}: under the icon`);
        }
      }
      return bad;
    }),
  );

const colourOf = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${name})`;
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, token);

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 700;

    test.describe(`the Purse (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1, 2: 100-P14, P15, Q14 and Q15, 5 herons typed as they draw it.
      for (const [flag, frame, metals] of [['1', 'three', ['gold', 'silver', 'copper']], ['four', 'four', ['pale', 'gold', 'silver', 'copper']]] as const) {
        test(`${frame} coins`, async ({ page }) => {
          await openPurse(page, flag);
          await page.getByRole('textbox', { name: 'How many herons' }).fill('5');
          const tiles = await boxes(page, '.coin-box');
          const inputs = await boxes(page, '.coin-box__input');
          const across = phone && flag === 'four' ? 2 : metals.length;
          expect(tiles.map((t) => t.y)).toEqual(tiles.map((_, i) => tiles[i - (i % across)]!.y));
          expect(new Set(tiles.map((t) => t.y)).size).toBe(metals.length / across);
          expect(inputs.map((b) => b.y)).toEqual(inputs.map((_, i) => inputs[i - (i % across)]!.y));
          for (const b of inputs) expect(b.height).toBeGreaterThanOrEqual(48);
          const buttons = await boxes(page, '.coin-form .button-secondary');
          expect(buttons).toHaveLength(3);
          expect(new Set(buttons.map((b) => b.y)).size).toBe(1);
          for (const b of buttons) expect([Math.abs(b.width - buttons[0]!.width) <= 1, b.height]).toEqual([true, 56]);
          const last = tiles[tiles.length - 1]!;
          expect(buttons[0]!.y).toBeGreaterThanOrEqual(last.y + last.height);
          // The buttons start and end where the tiles do. With three coins each stands under its coin; the shared foot's
          // gap is 8 px and the tiles' 12 px, so the widths differ by up to 3 px (#2321).
          expect(Math.abs(buttons[0]!.x - tiles[0]!.x)).toBeLessThanOrEqual(1);
          expect(Math.abs(buttons[2]!.x + buttons[2]!.width - (last.x + last.width))).toBeLessThanOrEqual(1);
          if (across === 3) expect(Math.abs(buttons[0]!.width - tiles[0]!.width)).toBeLessThanOrEqual(3);
          const close = (await page.getByRole('dialog').getByRole('button', { name: 'Close' }).boundingBox())!;
          expect(close.y + close.height).toBeLessThanOrEqual(tiles[0]!.y);
          // No strip kept beside the tiles for the ✕ (std-2): they end where its 44 px box does, less the 8 px it reaches out.
          expect(Math.abs(last.x + last.width - (close.x + close.width - 8))).toBeLessThanOrEqual(1);
          const card = (await page.getByRole('dialog').boundingBox())!;
          if (!phone) expect(Math.round(card.width)).toBe(Math.min(flag === 'four' ? 900 : 760, size.width - 32));
          const tints = await page.locator('.coin-box__icon').evaluateAll((all) => all.map((el) => getComputedStyle(el).color));
          expect(tints).toEqual(await Promise.all(metals.map((m) => colourOf(page, `--coin-${m}`))));
          expect(await cut(page)).toEqual([]);
          await save(page, `purse-${frame}-${at}`);
          await clean(page);
        });
      }

      // Purpose 2, 3: no metal and no coin; then nothing typed: the words under the boxes.
      test('coins with no metal, and nothing typed', async ({ page }) => {
        await openPurse(page, 'plain');
        const quiet = await colourOf(page, '--muted');
        expect(await page.locator('.coin-box__icon').evaluateAll((all) => all.map((el) => getComputedStyle(el).color))).toEqual([quiet, quiet, quiet]);
        await press(page, 'Spend');
        await expect(page.getByRole('alert')).toHaveText('Say how many: a whole number, 1 or more.');
        await save(page, `purse-refused-${at}`);
        await clean(page);
      });

      // Purpose 3: Give in the purse's place, the amount its title, the Party Stash first.
      test('Give, the Party Stash first', async ({ page }) => {
        await openPurse(page, '1');
        await page.getByRole('textbox', { name: 'How many crowns' }).fill('2');
        await page.getByRole('textbox', { name: 'How many herons' }).fill('5');
        await press(page, 'Give');
        const sheet = page.getByRole('dialog', { name: 'Give 2 crowns, 5 herons' });
        await expect(sheet).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('dialog')).toHaveCount(1);
        await expect(sheet.getByRole('radio').first()).toHaveAccessibleName('Party Stash');
        await sheet.getByRole('radio').first().click();
        await save(page, `purse-give-${at}`);
        await clean(page);
      });

      // Purpose 4: after Spend, Gain and Give the pop-up is shut, and the toast says what moved, with Undo.
      test('the toast after each act', async ({ page }) => {
        await openPurse(page, '1');
        for (const [act, words] of [['Spend', 'Brannoch Fenward spent 1 crown'], ['Gain', 'Brannoch Fenward gained 1 crown'], ['Give', 'Brannoch Fenward put 1 crown in the stash']] as const) {
          if (act !== 'Spend') await page.getByRole('button', { name: 'Purse', exact: true }).click();
          await page.getByRole('textbox', { name: 'How many crowns' }).fill('1');
          await press(page, act);
          if (act === 'Give') {
            await page.getByRole('dialog').getByRole('radio').first().click();
            await press(page, 'Give');
          }
          await expect(page.getByRole('dialog')).toHaveCount(0);
          const toast = page.getByRole('status').filter({ hasText: words });
          await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
          await save(page, `purse-toast-${act.toLowerCase()}-${at}`);
          await clean(page);
        }
      });

      // Purpose 3: long names, 0, 999 and the most a purse holds, five coins; the same in the app's larger text, and there
      // three coins and one. Each in a page of its own: the device keeps the setting's coins from one page to the next.
      for (const [name, flag, text] of [['messy', 'messy', 'normal'], ['larger-messy', 'messy', 'larger'], ['larger-three', '1', 'larger'], ['larger-one', 'one', 'larger']] as const) {
        test(`${name}: no word or figure is cut`, async ({ page }) => {
          if (text === 'larger') await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          await openPurse(page, flag);
          await expect(page.locator('.coin-box')).toHaveCount({ messy: 5, '1': 3, one: 1 }[flag]);
          expect(await cut(page)).toEqual([]);
          await save(page, `purse-${name}-${at}`);
          await clean(page);
        });
      }
    });
  }
}
