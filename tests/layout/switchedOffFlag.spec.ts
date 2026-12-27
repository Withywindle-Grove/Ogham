// The GM's flag on a character using a switched-off piece (spec C, "The GM's flag", ticket #329; mockup december/56,
// frame 56-4, approved 2026-11-30), in a real browser on the GM's Players page and in his view of a sheet, with messy
// data (`?supplement=1&flag=1`): a kin-class with a long name, switched off on 2 December, taken by Wren of the Lantern
// Wardens and by Moss of the Reed Ferry (sent back).
// Purposes:
//   On the Players page, Wren's row carries "Uses <kin-class>, off in this campaign" as a row of its own under the
//   character's, 44 px high at least, its words wrapping inside the row; every target in the row is 44 px and 8 px from
//   the others. The line opens the pop-up: centred and fitted on a tablet (440 to 720 px, pw-1), the sheet from the foot
//   on a phone; its button 44 px. The same line tops the GM's view of Wren's sheet, above the character's name. Nothing
//   scrolls sideways and axe finds no serious problem, in light and dark at 1180 × 820 and 375 px. Each run saves named
//   pictures into layout-screens, for the built screen beside the approved one (56-4): switched-off-flag-<width>-
//   <scheme>.png (the list), -pop- (the pop-up open over it) and -sheet- (the top of the GM's view of the sheet).
//   With no piece switched off, the GM's view of the sheet on a landscape tablet keeps no empty flag row: the page starts
//   where the flag's line does when there is one (review of the look of the app, A1).
//   The GM's view is the new Player tab (page 99, 99-G1; `new=player`).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const KIN = 'Ash-born warden of the burnt marches and the cinder roads beyond them';
const LINE = `Uses ${KIN}, off in this campaign`;
const WREN = 'Wren of the Lantern Wardens';

async function openPlayers(page: Page, flag = true) {
  await page.goto(`/layout.html?as=gm&new=player&supplement=1${flag ? '&flag=1' : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.evaluate(() => document.fonts.ready);
}

const rowOf = (page: Page, name: string) => page.locator('li.gm__character-row').filter({ has: page.getByRole('button', { name: `View ${name}’ sheet` }) });

/** Every target under `root`: 44 px, 8 px from every other. */
async function targets(root: Locator) {
  return root.evaluate((el) => {
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    const boxes = [...el.querySelectorAll('button')]
      .filter((t) => !t.parentElement?.closest('button'))
      .map((t) => ({ name: (t.getAttribute('aria-label') ?? t.textContent ?? '').slice(0, 40), box: t.getBoundingClientRect() }))
      .filter((t) => t.box.width > 0);
    const small = boxes.filter((t) => t.box.height < 43.5 || t.box.width < 43.5).map((t) => `${t.name} ${Math.round(t.box.width)}×${Math.round(t.box.height)}`);
    const close = boxes.flatMap((t, i) => boxes.slice(i + 1).filter((o) => gap(t.box, o.box) < 7.5).map((o) => `${t.name} / ${o.name}`));
    return { small, close };
  });
}

/** The line's words inside its row: they wrap rather than running past the row's right edge. */
async function fitsIn(inner: Locator, outer: Locator) {
  const [i, o] = [await inner.boundingBox(), await outer.boundingBox()];
  return !!i && !!o && i.x >= o.x - 1 && i.x + i.width <= o.x + o.width + 1;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820, form: /dialog--centred/ },
  { name: 'phone', width: 375, height: 812, form: /dialog--sheet/ },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's flag (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('the Players row, its pop-up, and the top of the sheet', async ({ page }) => {
        await openPlayers(page);
        const row = rowOf(page, WREN);
        const flag = row.getByRole('button', { name: LINE });
        await expect(flag).toBeVisible();
        expect((await flag.boundingBox())!.height, 'the flag’s row 44 px').toBeGreaterThanOrEqual(43.5);
        expect(await fitsIn(flag.locator('.warning-line'), flag), 'the line wraps inside its row').toBe(true);
        const m = await targets(row);
        expect(m.small, 'every target 44 px').toEqual([]);
        expect(m.close, 'every target 8 px from the others').toEqual([]);
        await row.evaluate((r) => r.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: `test-results/layout-screens/switched-off-flag-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);

        await flag.click();
        const dialog = page.getByRole('dialog', { name: `${KIN} is off in this campaign` });
        await expect(dialog).toHaveClass(size.form);
        await expect(dialog.getByText(`Switched off on 2 December, in Kin-classes. ${WREN} keeps it on their sheet.`)).toBeVisible();
        if (size.name === 'tablet') {
          const width = (await dialog.boundingBox())!.width;
          expect(width, 'centred and fitted, 440 to 720 px (pw-1)').toBeGreaterThanOrEqual(439.5);
          expect(width).toBeLessThanOrEqual(720.5);
        }
        const d = await targets(dialog);
        expect(d.small, 'every target 44 px').toEqual([]);
        expect(d.close, 'every target 8 px from the others').toEqual([]);
        await page.waitForTimeout(250);
        await page.screenshot({ path: `test-results/layout-screens/switched-off-flag-pop-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await dialog.getByRole('button', { name: 'Close' }).click();

        await row.getByRole('button', { name: `View ${WREN}’ sheet` }).click();
        const top = page.getByRole('button', { name: LINE });
        await expect(top).toBeVisible();
        const heading = page.getByRole('heading', { name: WREN }).first();
        await expect(heading).toBeVisible();
        expect((await top.boundingBox())!.y, 'above the character’s name').toBeLessThan((await heading.boundingBox())!.y);
        expect((await top.boundingBox())!.height, 'the flag’s row 44 px').toBeGreaterThanOrEqual(43.5);
        expect(await fitsIn(top.locator('.warning-line'), top), 'the line wraps inside its row').toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/switched-off-flag-sheet-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

test.describe('the GM’s view with no piece switched off (1180 px, light)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light' });

  test('the page keeps no empty flag row', async ({ page }) => {
    const top = async (part: Locator) => (await part.boundingBox())!.y;
    const portrait = page.locator('.player-page .portrait--head');
    await openPlayers(page);
    await rowOf(page, WREN).getByRole('button', { name: `View ${WREN}’ sheet` }).click();
    await expect(portrait).toBeVisible();
    const flagged = await top(page.getByRole('button', { name: LINE }));
    expect(flagged).toBeLessThan(await top(portrait));
    await openPlayers(page, false);
    await rowOf(page, WREN).getByRole('button', { name: `View ${WREN}’ sheet` }).click();
    await expect(portrait).toBeVisible();
    await expect(page.getByRole('button', { name: LINE })).toHaveCount(0);
    // The page itself now stands where the line stood.
    await expect.poll(async () => Math.abs((await top(portrait)) - flagged)).toBeLessThanOrEqual(1);
  });
});
