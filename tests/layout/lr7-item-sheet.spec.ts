// LR-7 (#1028): the item's sheet and the container's sheet (page 85, frames 85-B1 and 85-B2, approved 2026-12-10), on
// Wren's Pack with `lr7=1` (src/testing/layoutHarness.tsx), at 1180 × 820 and 375, light and dark. Purposes, in plain
// words:
//   1. 85-B1: the rope's sheet leads with its facts in the body face at 16 px, Type the pack's name for its category
//      ("Adventuring gear"); Move to is radio rows (ff-7; frames 94-7C, 94-P3), one row a place across the sheet, the
//      backpack first and chosen in the Selected wash with its mark filled, what each place holds at the right, every
//      row a 44 px tap, no Party Stash (F-070), then Give to and Drop in the leaving fill, half the row each (F-070),
//      whose colour is not the plain button's (ruling 7b and 8 of sitting C on PR 1053).
//   2. 85-B2: the backpack's sheet shows its bag before its name (ruling 14), says what it holds and weighs empty, draws
//      the fill bar, lists its three things, moves only to Worn (F-070), and has Empty beside Give to and Drop.
//   3. A tap on a container that cannot take the thing opens a pop-up saying why.
//   4. The messy case: a 45-letter thing and 999 rations in the backpack (past its most) keep the sheet inside a 375 px
//      phone; an empty belt pouch's sheet has no Empty and no "In it".
//   6. LR-7b (#1263): the backpack's things are the tab's rows (pin star, ›); a tap on one opens its own sheet over the
//      backpack's, and closing it comes back to the backpack's sheet.
//   5. Everywhere: nothing runs past the screen, no target under 44 px, no serious accessibility problem.
// Each run saves a picture of the frame it builds into layout-screens, for the side-by-side.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;
const NET = 'Long weighted eel net of the drowned ferrymen';

async function openItem(page: Page, name: string, size: (typeof SIZES)[number], scheme: 'light' | 'dark', world = '1'): Promise<Locator> {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(`/layout.html?as=player&lr7=${world}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
  // A container's box on the Pack tab (LR-6) has its name as the fold and a › that opens its sheet: tap the ›.
  const opener = page.getByRole('button', { name: `Open ${name}`, exact: true });
  await (await opener.count() ? opener.first() : page.getByRole('button', { name: new RegExp(`^${name}`) }).first()).click();
  // The sheet, not the box (a section of the same name on the tab).
  const sheet = page.getByRole('dialog').getByRole('region', { name, exact: true });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

/** Every button inside `scope` (a radio row too) is at least 44 px tall and wide. */
async function targetsOk(scope: Locator) {
  const small = await scope.locator('button').evaluateAll((bs) =>
    bs.flatMap((b) => {
      const r = b.getBoundingClientRect();
      return r.height < 44 || r.width < 44 ? [`${b.textContent?.trim()}: ${Math.round(r.width)}×${Math.round(r.height)}`] : [];
    }),
  );
  expect(small).toEqual([]);
}

const words = (group: Locator) => group.getByRole('button').evaluateAll((bs) => bs.map((b) => (b.textContent ?? '').trim()));
/** Move to's places by name, and what each holds (its row's muted word at the right). */
const places = (group: Locator) => group.getByRole('radio').evaluateAll((rs) => rs.map((r) => r.getAttribute('aria-label')));
const holdings = (group: Locator) => group.locator('.radio-row__aside').evaluateAll((as) => as.map((a) => (a.textContent ?? '').trim()));

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test(`85-B1: the rope's sheet, Move to and the leaving fill (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, 'Coil of rope', size, scheme);
      const move = sheet.getByRole('radiogroup', { name: 'Move to' });
      // No Party Stash in Move to (F-070): Give to lists it.
      expect(await places(move)).toEqual(['Backpack', 'Carried loose', 'Sack', 'Belt pouch', 'Quiver']);
      // What each place holds, at the right (ff-7, 94-7C).
      // Carried loose reads as the list's own "Carried loose 4 items": the loose Sack, pouch and quiver are their own boxes.
      expect(await holdings(move)).toEqual(['3 things', '4 things', '1 thing', 'empty', 'empty']);
      const here = move.getByRole('radio', { name: 'Backpack' });
      await expect(here).toHaveAttribute('aria-checked', 'true');
      // Radio rows (ff-7): one row a place, each across the whole group, one under another.
      const rows = await move.getByRole('radio').evaluateAll((rs) => rs.map((r) => r.getBoundingClientRect()).map((b) => [Math.round(b.top), Math.round(b.width)]));
      const across = Math.round((await move.boundingBox())!.width);
      expect(new Set(rows.map(([top]) => top)).size).toBe(rows.length);
      expect(rows.every(([, width]) => Math.abs(width! - across) <= 1)).toBe(true);
      // The chosen row (94-7C): the Selected wash, ink words, the accent edge at its start; its mark's ring in the accent.
      const look = await here.evaluate((el) => {
        const probe = el.appendChild(Object.assign(document.createElement('span'), { style: 'color: var(--ink); background: var(--selected); border-color: var(--selected-edge)' }));
        const mark = el.querySelector('.radio-row__mark')!;
        const [b, p, m] = [getComputedStyle(el), getComputedStyle(probe), getComputedStyle(mark)];
        const out = { mine: [b.color, b.backgroundColor, m.borderTopColor, b.boxShadow.includes(p.borderTopColor)], drawn: [p.color, p.backgroundColor, p.borderTopColor, true] };
        probe.remove();
        return out;
      });
      expect(look.mine).toEqual(look.drawn);
      // Another row has no wash.
      const other = await move.getByRole('radio', { name: 'Sack' }).evaluate((el) => getComputedStyle(el).backgroundColor);
      expect(other).toBe('rgba(0, 0, 0, 0)');
      // The facts line (85-B1's `.bline`): the body face at 16 px, and Type the category's name (ruling 8).
      const facts = sheet.locator('.pack__facts');
      await expect(facts).toContainText('Type Adventuring gear');
      const face = await facts.evaluate((el) => {
        const probe = document.body.appendChild(Object.assign(document.createElement('span'), { style: 'font-family: var(--font-folio-body)' }));
        const out = [getComputedStyle(el).fontFamily, getComputedStyle(probe).fontFamily, getComputedStyle(el).fontSize];
        probe.remove();
        return out;
      });
      expect(face[0]).toBe(face[1]);
      expect(face[2]).toBe('16px');
      // The "Move to" label (85-B1's `.lab2`): the folio's body face at 14 px (final review of PR 1053, Important 1).
      const moveLabel = await sheet.locator('.pack__move-to > .label').evaluate((el) => {
        const probe = document.body.appendChild(Object.assign(document.createElement('span'), { style: 'font-family: var(--font-folio-body)' }));
        const out = [getComputedStyle(el).fontFamily, getComputedStyle(probe).fontFamily, getComputedStyle(el).fontSize];
        probe.remove();
        return out;
      });
      expect(moveLabel[0]).toBe(moveLabel[1]);
      expect(moveLabel[2]).toBe('14px');
      const leaving = sheet.getByRole('group', { name: 'Out of the pack' });
      expect(await words(leaving)).toEqual(['Give to', 'Drop']);
      // Give to and Drop share the row's whole width, half each (F-070).
      const halves = await leaving.getByRole('button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().width));
      const row = await leaving.locator('.button-group').evaluate((el) => el.getBoundingClientRect().width);
      expect(Math.abs(halves[0]! - halves[1]!)).toBeLessThanOrEqual(1);
      expect(halves[0]! + halves[1]!).toBeGreaterThan(row * 0.9);
      // The leaving row's icons are 24 px too, and the thing's own words are in the facts line's face (85-B1's `.bline`).
      const leavingIcons = await leaving.locator('svg').evaluateAll((ss) => ss.map((s) => Math.round(s.getBoundingClientRect().width)));
      expect(leavingIcons).toEqual([24, 24]);
      const desc = sheet.locator('.item-fields__desc');
      await expect(desc).toContainText('Fifty feet of hemp rope');
      expect(await desc.evaluate((el) => getComputedStyle(el).fontFamily)).toBe(face[1]);
      // The leaving fill is its own colour, not the plain button's (pt-39), in both modes.
      const fills = await page.evaluate(() => {
        const drop = [...document.querySelectorAll('.button-secondary--leaving')].at(-1)!;
        const plain = document.body.appendChild(Object.assign(document.createElement('span'), { style: 'background: var(--button-fill)' }));
        const out = [getComputedStyle(drop).backgroundColor, getComputedStyle(plain).backgroundColor];
        plain.remove();
        return out;
      });
      expect(fills[0]).not.toEqual(fills[1]);
      // The facts' labels ("Weight") are in the accent (85-B1), in both modes.
      const label = await sheet.locator('.book-label').first().evaluate((el) => {
        const probe = el.appendChild(Object.assign(document.createElement('span'), { style: 'color: var(--accent)' }));
        const colours = [getComputedStyle(el).color, getComputedStyle(probe).color];
        probe.remove();
        return colours;
      });
      expect(label[0]).toBe(label[1]);
      await targetsOk(move);
      await targetsOk(leaving);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/85-B1-item-sheet-${size.name}-${scheme}.png` });
      // The same sheet under the radio rows' own frame names (ff-7), for sitting C's side-by-side.
      await page.screenshot({ path: `test-results/layout-screens/${size.name === 'tablet' ? '94-7C' : '94-P3'}-radio-rows-${size.name}-${scheme}.png` });
    });

    test(`85-B2: the backpack's sheet, its fill, its things, Empty (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, 'Backpack', size, scheme);
      // Its bag before its name in the title (85-B2; ruling 14 of sitting C on PR 1053), hidden from a screen reader.
      const title = page.getByRole('dialog', { name: 'Backpack', exact: true }).getByRole('heading', { name: 'Backpack', exact: true });
      await expect(title.locator('svg[aria-hidden="true"]')).toHaveCount(1);
      await expect(sheet).toContainText('Holds 50 of 400 coins’ weight, weighs 20 empty');
      await expect(sheet.locator('.load-bar')).toBeVisible();
      // Its things are the tab's own rows (LR-7b, #1263): each with its pin star and its ›.
      const inIt = sheet.getByRole('group', { name: 'In it, 3 things' });
      await expect(inIt.locator('.pack__item')).toHaveCount(3);
      await expect(inIt.locator('.pack__pin')).toHaveCount(3);
      await expect(inIt.locator('.pack__chevron')).toHaveCount(3);
      await targetsOk(inIt);
      const move = sheet.getByRole('radiogroup', { name: 'Move the Backpack and all in it to' });
      expect(await places(move)).toEqual(['Worn']);
      const leaving = sheet.getByRole('group', { name: 'Out of the pack' });
      expect(await words(leaving)).toEqual(['Empty', 'Give to', 'Drop']);
      await targetsOk(move);
      await targetsOk(leaving);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/85-B2-container-sheet-${size.name}-${scheme}.png` });
    });
  }

  for (const scheme of SCHEMES) {
    test(`85-B2: a thing in the backpack opens its own sheet, and closing it comes back (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, 'Backpack', size, scheme);
      await sheet.getByRole('group', { name: 'In it, 3 things' }).getByRole('button', { name: /^Waterskin/ }).click();
      const skin = page.getByRole('dialog', { name: 'Waterskin', exact: true });
      await expect(skin).toBeVisible();
      // The backpack's sheet stays open under it.
      await expect(page.getByRole('dialog', { name: 'Backpack', exact: true })).toBeAttached();
      await page.evaluate(() => document.fonts.ready);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/85-B2-thing-from-container-${size.name}-${scheme}.png` });
      await skin.getByRole('button', { name: 'Close' }).click();
      await expect(skin).toHaveCount(0);
      await expect(page.getByRole('dialog').getByRole('region', { name: 'Backpack', exact: true })).toBeVisible();
    });
  }

  // Purpose (page 92 part 2, 92-8 and 92-P3; #1338): a container that cannot take the rope says why in the pop-up from
  // the tapped row, inside the screen's width, at least 44 px tall, with no layout problem.
  test(`a container that cannot take the rope says why in the pop-up from its row (${size.name})`, async ({ page }) => {
    const sheet = await openItem(page, 'Coil of rope', size, 'light');
    const quiver = sheet.getByRole('radiogroup', { name: 'Move to' }).getByRole('radio', { name: 'Quiver' });
    await quiver.click();
    const why = page.getByRole('status').filter({ hasText: 'The Quiver can’t take Coil of rope' });
    await expect(why).toBeVisible();
    const box = (await page.locator('.button-tip').first().boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(size.width);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(await layoutProblems(page)).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/85-B1-cannot-take-${size.name}-light.png` });
  });

  // Purpose (page 92 part 2, 92-9 and 92-P3; #1338): Drop is a change that leaves the view, so its toast with Undo stays,
  // in both themes, with no layout problem and no sideways scroll.
  for (const scheme of SCHEMES) {
    test(`Drop keeps its toast with Undo (${size.name}, ${scheme})`, async ({ page }) => {
      const sheet = await openItem(page, 'Coil of rope', size, scheme);
      await sheet.getByRole('button', { name: 'Drop' }).click();
      const toast = page.locator('.toast').filter({ hasText: 'Dropped Coil of rope' });
      await expect(toast).toBeVisible();
      await expect(toast.getByRole('button', { name: /Undo/ })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      await page.screenshot({ path: `test-results/layout-screens/92-9-pack-drop-${size.name}-${scheme}.png` });
    });
  }

  test(`the messy backpack and the empty pouch fit (${size.name})`, async ({ page }) => {
    const sheet = await openItem(page, 'Backpack', size, 'light', 'messy');
    await expect(sheet.getByRole('group', { name: 'In it, 4 things' })).toContainText(NET);
    await expect(sheet).toContainText('Dry rations ×999');
    // Past its most: the true figure, and the fill bar in the warning colour.
    await expect(sheet).toContainText('Holds 5,090 of 400 coins’ weight');
    await expect(sheet.locator('.load-bar--over')).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await page.screenshot({ path: `test-results/layout-screens/85-B2-container-sheet-messy-${size.name}-light.png` });
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Open Belt pouch', exact: true }).click();
    const pouch = page.getByRole('dialog').getByRole('region', { name: 'Belt pouch', exact: true });
    await expect(pouch).toContainText('Holds 0 of 50 coins’ weight, weighs 1 empty');
    await expect(pouch.getByRole('button', { name: 'Empty' })).toHaveCount(0);
    await expect(pouch.getByRole('group', { name: /^In it/ })).toHaveCount(0);
    expect(await layoutProblems(page)).toEqual([]);
  });
}
