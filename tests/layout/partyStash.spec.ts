// The Party Stash on the new Pack tab (#1881; docs/specs/pack-tab.md, PKT9; page 100, frames 100-P16 to P19, Q16 to Q19),
// the app's own screen on the layout page (`?new=pack&p1=1&packPage=1&packStash=…`, src/testing/layoutStash.ts), in light
// and dark. In plain words:
//   1. The list stands over the page: every plus in one column under the ✕'s left (on a phone the ✕ on its own line over
//      the tiles), Divide the foot's full width under them. A tap on a plus moves nothing, and the toast covers no row.
//   2. A thing's pop-up has Take and Give of one width across it; the coin's Take is the foot's full width (std-6,
//      #2321). The page behind does not move when they open.
//   3. Long names, 999, coin past ten thousand, a chest past its limit, a dented ewer, an empty stash and larger text keep
//      inside the pop-up: no sideways scroll, targets of 44 px, axe clean. Each is saved as a picture.
//   4. The GM's own stash has no plus, and a thing there has Give alone.
//   5. Offline, "As last seen" stands at the ✕'s left, for the player and the GM (#2687; page 108, 108-2, approved by
//      Francis 2026-12-30). Nothing moves when it comes or goes.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openStash(page: Page, flag: string, as: 'player' | 'gm' = 'player') {
  await page.goto(`/layout.html?as=${as}&new=pack&p1=1&packPage=1&packParty=1&packStash=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  if (as === 'player') await openTab(page, 'Pack');
  else {
    await openTab(page, 'Players');
    await page.getByRole('button', { name: 'Inventory' }).click();
  }
  await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
  await (as === 'player' ? page.locator('.pack-top') : page.getByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Party Stash' }).click();
  const list = page.getByRole('dialog', { name: 'Party Stash' });
  await expect(list.getByRole('button', { name: 'Divide' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return list;
}
type Sheet = Awaited<ReturnType<typeof openStash>>;

const save = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function clean(page: Page, sheet: Sheet) {
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 2 })) {
    const box = (await button.boundingBox())!;
    expect(Math.min(box.width, box.height), (await button.getAttribute('aria-label')) ?? '').toBeGreaterThanOrEqual(43.5);
  }
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const boxOf = async (sheet: Sheet, selector: string) => {
  const box = (await sheet.locator(selector).first().boundingBox())!;
  return { left: box.x, right: box.x + box.width, top: box.y, bottom: box.y + box.height, width: box.width };
};

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;

    test.describe(`the Party Stash (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, deviceScaleFactor: 2, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: 100-P16, Q16.
      test('the list, and a tap on a plus', async ({ page }) => {
        const list = await openStash(page, '1');
        await save(page, `party-stash-${at}`);
        const pluses = () => list.locator('.party-stash__plus').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.x), Math.round(r.y)]));
        const before = await pluses();
        expect(before).toHaveLength(7);
        expect(new Set(before.map(([x]) => x)).size).toBe(1);
        const [tiles, close, divide] = [await boxOf(list, '.party-stash'), await boxOf(list, '.close-button'), await boxOf(list, '.dialog__actions > button')];
        // The ✕ is over the tiles, which keep no strip beside them for it (std-2, #2321).
        expect(close.bottom).toBeLessThanOrEqual(tiles.top);
        expect(Math.abs(tiles.right - (close.right - 8))).toBeLessThanOrEqual(1);
        expect(Math.abs(divide.right - tiles.right)).toBeLessThanOrEqual(1);
        expect(Math.abs(divide.left - tiles.left)).toBeLessThanOrEqual(1);
        expect(divide.top).toBeGreaterThanOrEqual(tiles.bottom + 12);
        await clean(page, list);

        await list.getByRole('button', { name: 'Take one: Storm flasks' }).click();
        await expect(list.getByRole('button', { name: /^Storm flasks ×3/ })).toBeVisible();
        expect(await pluses()).toEqual(before);
        const toast = page.locator('.toast');
        await expect(toast).toContainText('Brannoch Fenward took Storm flasks.');
        const said = (await toast.boundingBox())!;
        const now = await boxOf(list, '.party-stash');
        expect(said.y >= now.bottom || said.y + said.height <= now.top).toBe(true);
        await save(page, `party-stash-took-${at}`);
      });

      // Purpose 2: 100-P18, Q18 and a stack's.
      test('a thing', async ({ page }) => {
        const list = await openStash(page, '1');
        const behind = () => page.locator('.pack-page').boundingBox();
        const before = await behind();
        await list.getByRole('button', { name: /^Silver ewer/ }).click();
        const ewer = page.getByRole('dialog', { name: 'Silver ewer' });
        await expect(ewer).toBeVisible();
        expect(await behind()).toEqual(before);
        await save(page, `party-stash-thing-${at}`);
        const [take, give] = await Promise.all(['Take Silver ewer', 'Give Silver ewer'].map(async (name) => (await ewer.getByRole('button', { name }).boundingBox())!));
        expect(Math.abs(take!.width - give!.width)).toBeLessThanOrEqual(1);
        expect(take!.y).toBe(give!.y);
        await clean(page, ewer);
        await ewer.getByRole('button', { name: 'Close' }).click();
        await list.getByRole('button', { name: /^Marsh-glass beads/ }).click();
        const beads = page.getByRole('dialog', { name: 'Marsh-glass beads' });
        await expect(beads).toContainText('of 12');
        await save(page, `party-stash-stack-${at}`);
        await clean(page, beads);
        await beads.getByRole('button', { name: 'Close' }).click();
        await list.getByRole('button', { name: /^Reed chest/ }).click();
        const chest = page.getByRole('dialog', { name: 'Reed chest' });
        await expect(chest).toContainText('170, 50 empty');
        await save(page, `party-stash-chest-${at}`);
        await clean(page, chest);
      });

      // Purpose 2: 100-P19, Q19.
      test('the coin', async ({ page }) => {
        const list = await openStash(page, '1');
        await list.getByRole('button', { name: 'Take coin' }).click();
        const coin = page.getByRole('dialog', { name: 'Coin in the stash' });
        await coin.getByRole('textbox').first().fill('10');
        await save(page, `party-stash-coin-${at}`);
        const [boxes, take] = [await boxOf(coin, '.coin-boxes'), await boxOf(coin, '.dialog__actions > button')];
        // Take fills the foot at every width (std-6, #2321).
        expect(Math.abs(take.right - boxes.right)).toBeLessThanOrEqual(1);
        expect(Math.abs(take.width - boxes.width)).toBeLessThanOrEqual(1);
        await clean(page, coin);
      });

      // Purpose 3: 100-P17, Q17, and messy data.
      for (const flag of ['empty', 'long', 'larger']) {
        test(`${flag}`, async ({ page }) => {
          if (flag === 'larger') await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          const list = await openStash(page, flag === 'larger' ? 'long' : flag);
          await save(page, `party-stash-${flag}-${at}`);
          await clean(page, list);
          if (flag === 'empty') return;
          await list.getByRole('button', { name: /^Glass trade beads/ }).click();
          const beads = page.getByRole('dialog', { name: /^Glass trade beads/ });
          await expect(beads).toBeVisible();
          await save(page, `party-stash-${flag}-thing-${at}`);
          await clean(page, beads);
          await beads.getByRole('button', { name: 'Close' }).click();
          await list.getByRole('button', { name: /^Silver ewer/ }).click();
          const ewer = page.getByRole('dialog', { name: 'Silver ewer' });
          await expect(ewer.getByRole('list', { name: 'Conditions' })).toBeVisible();
          await save(page, `party-stash-${flag}-dented-${at}`);
          await clean(page, ewer);
          await ewer.getByRole('button', { name: 'Close' }).click();
          await list.getByRole('button', { name: 'Take coin' }).click();
          const coin = page.getByRole('dialog', { name: 'Coin in the stash' });
          await expect(coin).toBeVisible();
          await save(page, `party-stash-${flag}-coin-${at}`);
          await clean(page, coin);
        });
      }

      // Purpose 4.
      test('the GM’s own stash', async ({ page }) => {
        const list = await openStash(page, '1', 'gm');
        await expect(list.locator('.party-stash__plus')).toHaveCount(0);
        await save(page, `party-stash-gm-${at}`);
        await clean(page, list);
        await list.getByRole('button', { name: /^Storm flasks/ }).click();
        const flasks = page.getByRole('dialog', { name: 'Storm flasks' });
        await expect(flasks.getByRole('button', { name: 'Give Storm flasks' })).toBeVisible();
        await expect(flasks.getByRole('button', { name: /^Take/ })).toHaveCount(0);
        await save(page, `party-stash-gm-thing-${at}`);
        await clean(page, flasks);
      });

      // Purpose 5: 108-2 (#2687).
      for (const as of ['player', 'gm'] as const) {
        test(`offline, as the ${as}`, async ({ page, context }) => {
          const list = await openStash(page, '1', as);
          const before = await boxOf(list, '.party-stash');
          await context.setOffline(true);
          const words = list.getByText('As last seen');
          await expect(words).toBeVisible();
          expect(await boxOf(list, '.party-stash')).toEqual(before);
          const [said, close] = [await boxOf(list, '.party-stash__last-seen'), await boxOf(list, '.close-button')];
          expect(Math.abs(said.left - before.left)).toBeLessThanOrEqual(1);
          expect(said.right).toBeLessThanOrEqual(close.left);
          expect(said.bottom).toBeLessThanOrEqual(before.top);
          await save(page, `108-2-party-stash-offline-${as}-${at}`);
          await clean(page, list);
          await context.setOffline(false);
          await expect(words).toHaveCount(0);
          expect(await boxOf(list, '.party-stash')).toEqual(before);
        });
      }
    });
  }
}
