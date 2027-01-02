// The one pop-up of a thing on the new Pack tab (#1875; docs/specs/pack-tab.md, PKT5; page 100, frames 100-P5, P6, P8, P26,
// P27, Q5, Q6, Q8, Q26, Q27), the app's own screen on the layout page (`?new=pack&p1=four&packPage=1|full|long|marks`,
// src/testing/layoutPackPage.ts), in light and dark. In plain words:
//   1. The places stand between the words and the buttons, equal in size, the whole width; three to a line on a phone. The
//      one the thing is in has a look of its own; a full one is flat, and its tap says why over the pop-up.
//   2. A stack's − and +, what is left and the thing's own act stand on one line; the act or Empty at its right end.
//   3. The foot's buttons share the whole width.
//   4. Long names, 999, a bag past its most, many places and larger text keep inside the screen.
//   5. The GM's rows stand over the places, and the form they open is a card, from a phone's foot.
//   6. A flask of oil stands as gear: its row, and its pop-up with the die before each roll (`&packPage=flask`; #2579).
//   7. A light with a rule has the open book, in the pack and in the Party Stash (`&left=rule`; #2463).
//   Each: 44 px targets, no sideways scroll, nothing cut, axe clean. Pictures go to test-results/layout-screens (1875-*).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, flag: string) {
  await page.goto(`/layout.html?as=player&new=pack&p1=four&packPage=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, 'Pack');
  await expect(page.locator('.pack-page .pack-place').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

async function shown(page: Page): Promise<Locator> {
  const popup = page.getByRole('dialog');
  await expect(popup).toBeVisible();
  await waitForSettled(page, 'the pop-up');
  return popup;
}
async function openThing(page: Page, name: string) {
  await page.locator('.pack-page .thing-row__open').filter({ hasText: name }).first().click();
  return shown(page);
}
async function openBag(page: Page, name: string) {
  await page.getByRole('button', { name: new RegExp(`^${name} holds`) }).click();
  return shown(page);
}
async function close(page: Page) {
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};

/** Every button is a 44 px target inside the pop-up, nothing goes sideways, and the page's checks find nothing. */
async function sound(page: Page, popup: Locator) {
  const edge = await box(popup);
  for (const button of await allOf(popup.getByRole('button'), { atLeast: 3 })) {
    const b = await box(button);
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(b.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(b.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(b.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(b.right, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.right + 0.5);
  }
  expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** Purpose 1 and 3: the tiles are equal and `perLine` to a line, over a foot whose buttons share its width. */
async function placesStand(popup: Locator, perLine: number) {
  const tiles = await Promise.all((await allOf(popup.locator('.place-tile'), { atLeast: 2 })).map(box));
  expect(new Set(tiles.map((t) => Math.round(t.width))).size, 'the tiles are equally wide').toBeLessThanOrEqual(2);
  const line = tiles.filter((t) => Math.round(t.y) === Math.round(tiles[0]!.y));
  expect(line).toHaveLength(Math.min(perLine, tiles.length));
  expect(new Set(line.map((t) => Math.round(t.height))).size).toBe(1);
  const foot = await box(popup.locator('.thing-popup__foot'));
  expect(Math.max(...tiles.map((t) => t.bottom))).toBeLessThan(foot.y);
  const buttons = await Promise.all((await allOf(popup.locator('.thing-popup__foot button'), { atLeast: 2 })).map(box));
  expect(Math.abs(buttons[0]!.x - foot.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(buttons.at(-1)!.right - foot.right)).toBeLessThanOrEqual(1);
  // On a phone Alter condition has a line of its own, the whole width (100-Q5; #1877).
  const shared = perLine === 3 ? buttons.slice(1) : buttons;
  if (perLine === 3) expect(Math.abs(buttons[0]!.width - foot.width)).toBeLessThanOrEqual(1);
  expect(Math.max(...shared.map((b) => b.width)) - Math.min(...shared.map((b) => b.width))).toBeLessThanOrEqual(1);
}

/** Purpose 2: the line under the name ends in its button, and nothing on it overlaps. */
async function lineStands(popup: Locator) {
  const line = await box(popup.locator('.thing-popup__now'));
  const last = await box(popup.locator('.thing-popup__now > button').last());
  const left = await box(popup.locator('.thing-popup__left'));
  expect(Math.abs(last.right - line.right)).toBeLessThanOrEqual(1);
  expect(left.right <= last.x || left.bottom <= last.y).toBe(true);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;
    const perLine = phone ? 3 : 5;

    test.describe(`the pop-up of a thing on the Pack tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1875-${name}-${at}.png` });

      // Purpose 1 and 3: a weapon carried loose (100-P5, Q5).
      test('a weapon and where it can go', async ({ page }) => {
        await openPage(page, '1');
        const popup = await openThing(page, 'Eel knife');
        await shot(page, 'P5-weapon');
        await placesStand(popup, perLine);
        const look = (tile: Locator) => tile.evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(await look(popup.locator('.place-tile--current'))).not.toBe(await look(popup.locator('.place-tile').first()));
        await sound(page, popup);
      });

      // Purpose 6: a flask of oil, in its row and in its pop-up (#2579).
      test('gear that can be thrown stands as gear', async ({ page }) => {
        await openPage(page, 'flask');
        await page.locator('.pack-page .thing-row__open').filter({ hasText: 'Oil flask' }).scrollIntoViewIfNeeded();
        await shot(page, 'flask-row');
        const popup = await openThing(page, 'Oil flask');
        await expect(popup.locator('.item-popup__roll .die-glyph')).toHaveCount(2);
        await expect(popup.locator('.item-popup__figure').last()).toContainText('fire damage, if lit');
        await shot(page, 'flask');
        await sound(page, popup);
      });

      // Purpose 7: a light with a rule (#2463), in the pack and in the Party Stash: the open book at the left of the ✕.
      for (const where of ['pack', 'stash'] as const) {
        test(`the open book on a light (${where})`, async ({ page }) => {
          await openPage(page, where === 'pack' ? '1&left=rule' : '1&packParty=1&packStash=1&left=rule');
          let popup: Locator;
          if (where === 'pack') popup = await openThing(page, 'Storm lantern');
          else {
            await page.locator('.pack-top').getByRole('button', { name: 'Party Stash' }).click();
            await page.getByRole('dialog', { name: 'Party Stash' }).getByRole('button', { name: /^Lamp oil/ }).first().click();
            popup = page.getByRole('dialog', { name: 'Lamp oil' });
            await expect(popup).toBeVisible();
            await waitForSettled(page, 'the pop-up');
          }
          const [book, shut] = [await box(popup.getByRole('button', { name: 'Storm lantern rule' })), await box(popup.getByRole('button', { name: 'Close' }))];
          expect(book.right).toBeLessThanOrEqual(shut.x);
          await page.screenshot({ path: `test-results/layout-screens/2463-${where}-light-${at}.png` });
          await sound(page, popup);
          await popup.getByRole('button', { name: 'Storm lantern rule' }).click();
          await expect(page.getByRole('dialog').last()).toContainText('Lantern road extras, p. 41');
        });
      }

      // Purpose 1: a full bag (100-P6, Q6): flat, and its tap says why from the tile.
      test('a full bag says why', async ({ page }) => {
        await openPage(page, 'full');
        const popup = await openThing(page, 'Dry rations');
        const pouch = popup.getByRole('button', { name: 'Belt pouch' });
        expect(await pouch.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
        await sound(page, popup);
        // Playwright waits for ever on `aria-disabled`; a person's tap does not.
        await pouch.click({ force: true });
        await expect(page.locator('.button-tip')).toContainText('The Belt pouch is full.');
        await shot(page, 'P6-full');
        const tip = await box(page.locator('.button-tip'));
        expect([tip.x >= 0, tip.right <= size.width, tip.y >= 0, tip.bottom <= size.height]).toEqual([true, true, true, true]);
      });

      // Purpose 2: a stack with its − and + (100-P8, Q8), and a wand with its own act (100-P26, Q26).
      test('a stack and a wand: the line under the name', async ({ page }) => {
        await openPage(page, '1');
        const rations = await openThing(page, 'Dry rations');
        await shot(page, 'P8-stack');
        await lineStands(rations);
        await placesStand(rations, perLine);
        await sound(page, rations);
        await close(page);
        const wand = await openThing(page, 'Wand of reeds');
        await shot(page, 'P26-wand');
        await lineStands(wand);
        await sound(page, wand);
      });

      // Purpose 2: a bag (100-P27, Q27): its fill, Empty at the right, and Loose among its places.
      test('a bag', async ({ page }) => {
        await openPage(page, '1');
        const popup = await openBag(page, 'Backpack');
        await shot(page, 'P27-bag');
        await lineStands(popup);
        await placesStand(popup, perLine);
        await sound(page, popup);
      });

      // Purpose 4: long names, ×999, a bag past its most and a quiver, at the app's normal and larger text.
      for (const larger of [false, true]) {
        test(`long names, 999 and a bag past its most${larger ? ', larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          const text = larger ? '-larger' : '';
          await openPage(page, 'long');
          for (const [name, file] of [['Long-hafted reed spear', 'long-weapon'], ['Rushlights', 'long-999'], ['Reed arrows', 'long-arrows']] as const) {
            const popup = await openThing(page, name);
            await shot(page, `${file}${text}`);
            await sound(page, popup);
            await close(page);
          }
          const bag = await openBag(page, 'Backpack');
          await shot(page, `long-bag${text}`);
          await lineStands(bag);
          await sound(page, bag);
        });
      }

      // Purpose 5: the GM's rows between the words and the places, and the form they open.
      test('the GM’s rows, and a form over the pop-up', async ({ page }) => {
        await page.goto('/layout.html?as=gm&new=pack&p1=four&packPage=marks');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await openTab(page, 'Players');
        await page.getByRole('button', { name: 'View Brannoch Fenward’s sheet' }).click();
        await openTab(page, 'Pack');
        const popup = await openThing(page, 'Pale stick');
        await shot(page, 'gm-rows');
        const row = popup.getByRole('button', { name: /^Edit what players see/ });
        expect((await box(row)).bottom).toBeLessThanOrEqual((await box(popup.locator('.place-tiles'))).y);
        await sound(page, popup);
        await row.click();
        await expect(page.getByRole('dialog')).toHaveCount(2);
        await waitForSettled(page, 'the form');
        await shot(page, 'gm-form');
        const form = await box(page.getByRole('dialog').last());
        if (phone) expect([Math.round(form.x), Math.round(form.right), Math.round(form.bottom)]).toEqual([0, size.width, size.height]);
        else {
          expect(form.x).toBeGreaterThan(0);
          expect(form.right).toBeLessThan(size.width);
        }
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
