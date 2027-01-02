// The conditions of a thing on the new Pack tab (#1877; docs/specs/pack-tab.md, PKT6; page 100, frames 100-P9 to P11 and
// Q9 to Q11, approved 2026-12-22), the app's own screen on the layout page
// (`?new=pack&p1=four&packPage=conditions|conditionslong`, src/testing/layoutPackPage.ts), in light and dark. In plain words:
//   1. The rows stand over the places in one panel; the way back is at the row's end, and under the words on a phone.
//   2. Alter condition, Give and Drop are thirds of one row; on a phone, where the words don't fit, a list (prt-6, #2321).
//   3. The list has the ✕ over it and takes the full width (std-2). A long one scrolls by itself: the ✕ and Custom
//      condition stay. Custom condition is as wide as the rows and 56 px high (std-6; #2511, approved 2026-12-29).
//   4. The custom form's first box ends before the ✕, its second takes the full width (std-2), and Add is under them.
//   5. A toast on a phone leaves the foot free. Long names, 999 and larger text keep inside the screen.
//   Each: 44 px targets, no sideways scroll, nothing cut, no old typeface (#2511), axe clean. Pictures go to test-results/layout-screens (1877-*).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, oldTypefaces, waitForSettled } from './checks.ts';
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
async function shown(page: Page, name: string | RegExp): Promise<Locator> {
  const popup = page.getByRole('dialog', { name });
  await expect(popup).toBeVisible();
  await waitForSettled(page, 'the pop-up');
  return popup;
}
async function openThing(page: Page, name: string) {
  await page.locator('.pack-page .thing-row__open').filter({ hasText: name }).first().click();
  return shown(page, name);
}
async function openList(page: Page, thing: string) {
  await (await openThing(page, thing)).getByRole('button', { name: /^Alter condition/ }).click();
  return shown(page, 'Alter condition');
}

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};

/** Every button and box is a 44 px target inside the pop-up, nothing goes sideways, and the page's checks find nothing. */
async function sound(page: Page, popup: Locator) {
  const edge = await box(popup);
  for (const target of await allOf(popup.locator('button, input, textarea'), { atLeast: 2 })) {
    const b = await box(target);
    const what = await target.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(b.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(b.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(b.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(b.right, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.right + 0.5);
    expect(await target.evaluate((el) => el.scrollWidth - el.clientWidth), `${what} holds its words`).toBeLessThanOrEqual(1);
  }
  expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await oldTypefaces(popup)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** Purpose 1: each way back is after its words, at the panel's end, or under them on a phone; all are equally wide. */
async function rowsStand(popup: Locator, phone: boolean) {
  const panel = await box(popup.locator('.condition-rows'));
  const ends: number[] = [];
  for (const row of await allOf(popup.locator('.condition-row'), { atLeast: 1 })) {
    const words = await box(row.locator('.condition-row__words'));
    const back = await box(row.locator('.condition-row__end button'));
    if (phone) {
      expect(back.y).toBeGreaterThanOrEqual(words.bottom - 0.5);
      expect(Math.abs(back.x - words.x), 'in line with the words').toBeLessThanOrEqual(1);
    } else {
      expect(back.x).toBeGreaterThanOrEqual(words.right);
      expect(panel.right - back.right).toBeLessThanOrEqual(16);
    }
    ends.push(Math.round(back.width));
  }
  expect(new Set(ends).size).toBe(1);
  expect(panel.bottom).toBeLessThan((await box(popup.locator('.place-tiles'))).y);
}

/** Purpose 2. */
async function footStands(popup: Locator, phone: boolean) {
  const foot = await box(popup.locator('.thing-popup__foot'));
  const [alter, give, drop] = (await Promise.all((await allOf(popup.locator('.thing-popup__foot button'), { atLeast: 3 })).map(box))) as [Box, Box, Box];
  expect(Math.abs(alter.x - foot.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(drop.right - foot.right)).toBeLessThanOrEqual(1);
  expect(Math.abs(give.width - drop.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(alter.width - give.width)).toBeLessThanOrEqual(1);
  if (phone) {
    expect(Math.abs(alter.width - foot.width)).toBeLessThanOrEqual(1);
    expect(give.y).toBeGreaterThanOrEqual(alter.bottom + 7);
    expect(drop.y).toBeGreaterThanOrEqual(give.bottom + 7);
  } else {
    expect(Math.abs(give.y - drop.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(alter.y - give.y)).toBeLessThanOrEqual(1);
  }
}
type Box = Awaited<ReturnType<typeof box>>;

/** Purpose 3: the ✕ and Custom condition are on screen, and the list and the button stand under the ✕, as wide as it reaches. */
async function listStands(popup: Locator, size: { width: number; height: number }) {
  const rows = await box(popup.locator('.condition-list__rows .condition-rows'));
  const close = await box(popup.getByRole('button', { name: 'Close' }));
  const custom = await box(popup.getByRole('button', { name: 'Custom condition' }));
  expect((await box(popup.locator('.condition-list__rows'))).y).toBeGreaterThanOrEqual(close.bottom - 8.5);
  expect(rows.right, 'no free strip under the ✕').toBeGreaterThan(close.x);
  expect(close.y).toBeGreaterThanOrEqual(0);
  expect(custom.bottom).toBeLessThanOrEqual(size.height);
  expect(custom.y, 'under the rows').toBeGreaterThanOrEqual((await box(popup.locator('.condition-list__rows'))).bottom - 8.5);
  expect(Math.abs(custom.x - rows.x), 'Custom condition starts with the rows').toBeLessThanOrEqual(1);
  expect(Math.abs(custom.right - rows.right), 'and ends with them').toBeLessThanOrEqual(1);
  expect(Math.round(custom.height)).toBe(56);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`conditions on the Pack tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1877-${name}-${at}.png` });

      // Purpose 1 and 2: the bent spear (100-P9, Q9), and its rule whole.
      test('a bent spear and its rule', async ({ page }) => {
        await openPage(page, 'conditions');
        const popup = await openThing(page, 'Reed spear');
        await shot(page, 'P9-spear');
        await rowsStand(popup, phone);
        await footStands(popup, phone);
        await sound(page, popup);
        await popup.locator('.thing-popup__foot').scrollIntoViewIfNeeded();
        if (phone) await shot(page, 'P9-spear-foot');
        await popup.getByRole('button', { name: /^Bent/ }).click();
        const rule = await shown(page, 'Bent');
        await shot(page, 'P9-rule');
        await expect(rule.locator('.book-source')).toContainText('p. 45');
        expect(await oldTypefaces(rule)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose 3 and 5: the list (100-P10, Q10), a mark from it, and the toast clear of the foot.
      test('the list', async ({ page }) => {
        await openPage(page, 'conditions');
        const popup = await openList(page, 'Reed spear');
        await shot(page, 'P10-list');
        await listStands(popup, size);
        await sound(page, popup);
        await popup.getByRole('button', { name: 'Add: Broken' }).click();
        await expect(popup.getByRole('button', { name: /^Added: Broken/ })).toBeVisible();
        const undo = page.getByRole('button', { name: 'Undo' });
        await expect(undo).toBeVisible();
        await waitForSettled(page, 'the toast');
        await shot(page, 'P10-marked');
        const toast = await box(undo);
        for (const button of [popup.getByRole('button', { name: 'Custom condition' }), popup.getByRole('button', { name: 'Close' })]) {
          const b = await box(button);
          expect(b.bottom <= toast.y || b.y >= toast.bottom || b.right <= toast.x || b.x >= toast.right, 'the toast covers no button').toBe(true);
        }
      });

      // Purpose 4: the custom form (100-P11, Q11), empty and filled.
      test('the custom form', async ({ page }) => {
        await openPage(page, 'conditions');
        await (await openList(page, 'Reed spear')).getByRole('button', { name: 'Custom condition' }).click();
        const popup = await shown(page, 'Custom condition');
        await shot(page, 'P11-empty');
        await sound(page, popup);
        const name = popup.getByRole('textbox', { name: 'Name' });
        const words = popup.getByRole('textbox', { name: 'What changed' });
        await name.fill('Cracked shaft');
        await words.fill('Split near the head after the fall at the weir.');
        await shot(page, 'P11-filled');
        const [n, w, add] = [await box(name), await box(words), await box(popup.getByRole('button', { name: 'Add' }))];
        expect(Math.abs(n.x - w.x)).toBeLessThanOrEqual(1);
        const close = await box(popup.getByRole('button', { name: 'Close' }));
        expect(n.right, 'the first box ends before the ✕').toBeLessThanOrEqual(close.x);
        expect(w.right, 'no free strip under the ✕').toBeGreaterThan(close.x);
        expect(Math.abs(add.right - w.right)).toBeLessThanOrEqual(1);
        expect(add.y).toBeGreaterThanOrEqual(w.bottom);
        await sound(page, popup);
      });

      // Purpose 5: long names and words, a list of fourteen, and how many of 999.
      test('long names, a long list and 999', async ({ page }) => {
        await openPage(page, 'conditionslong');
        const popup = await openThing(page, 'Reed spear');
        await shot(page, 'long-spear');
        await rowsStand(popup, phone);
        await sound(page, popup);
        await page.keyboard.press('Escape');
        const list = await openList(page, 'Dry rations');
        await shot(page, 'long-list');
        await listStands(list, size);
        await sound(page, list);
        await list.getByRole('button', { name: 'Add: Broken' }).click();
        const ask = await shown(page, 'Broken');
        await ask.getByRole('button', { name: 'All 999' }).click();
        await shot(page, 'how-many');
        await sound(page, ask);
      });

      // Purpose 5: a custom condition with the longest name (60 characters) and long words, on the thing it was added to.
      test('a long custom condition', async ({ page }) => {
        await openPage(page, 'conditions');
        await (await openList(page, 'Reed spear')).getByRole('button', { name: 'Custom condition' }).click();
        const popup = await shown(page, 'Custom condition');
        const long = 'Quenched in the drowned market at the edge of the long fens.';
        await popup.getByRole('textbox', { name: 'Name' }).fill(long);
        await popup.getByRole('textbox', { name: 'What changed' }).fill('Split near the head after the fall at the weir, bound with eel-skin, and sure to go at the next hard blow. '.repeat(3).trim());
        // Not `sound`: on a phone the Name box, one line, scrolls its longest name, as any text box does.
        await shot(page, 'P11-long');
        expect(await layoutProblems(page)).toEqual([]);
        await popup.getByRole('button', { name: 'Add' }).click();
        const thing = await shown(page, 'Reed spear');
        await expect(thing).toContainText(long);
        await shot(page, 'P9-long-custom');
        await rowsStand(thing, phone);
        await sound(page, thing);
      });

      // Purpose 5: the same with the device's larger text.
      test('larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await openPage(page, 'conditions');
        const popup = await openThing(page, 'Reed spear');
        await shot(page, 'larger-spear');
        await footStands(popup, phone);
        await sound(page, popup);
        await popup.getByRole('button', { name: /^Alter condition/ }).click();
        const list = await shown(page, 'Alter condition');
        await shot(page, 'larger-list');
        await listStands(list, size);
        await sound(page, list);
      });
    });
  }
}
