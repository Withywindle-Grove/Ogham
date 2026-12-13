// Switching off a piece characters use (spec C, "The GM's flag", ticket #328; mockup december/56, frame 56-3, approved
// 2026-11-30), in a real browser on the GM's Rules tab, with messy data (`?supplement=1&inuse=1`): a kin-class with a
// long name taken by four characters (three the GM can see: a player's draft is not shown to the GM), one with a long
// name, and a toolkit article one of them holds a herb from.
// Purposes:
//   Switching the kin-class off in its pick list: its own row says "Used by 3 characters" at once, the line wrapping
//   inside the pop-up (Wide on a tablet, the sheet on a phone), every target 44 px and 8 px from the others. Closing
//   gives the toast naming who, "Wren of the Lantern Wardens, Hollis and 1 more use it.", with Undo; the list's row
//   says "<kin-class> is off and used by 3 characters", wrapping under its name, its button still 44 px. Switching the
//   article off says "Used by 1 character" in its row. Nothing scrolls sideways and axe finds no serious problem, in
//   light and dark at 1180 × 820 and 375 px. Each run saves named pictures into layout-screens, for the built screen
//   beside the approved one (56-3):
//   switched-off-in-use-<width>-<scheme>.png (the toast over the list), -list- (the pick list after), -row- (the list's
//   row once the toast has gone) and -article- (the toolkit row).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const ZINE = /^The Reed Zine, issues 1 to 7/;
const KIN = 'Ash-born warden of the burnt marches and the cinder roads beyond them';

/** The Rules tab, the zine's kinds opened as named (they start folded there). */
async function openRulesTab(page: Page, kinds: readonly RegExp[]) {
  await page.goto('/layout.html?as=gm&supplement=1&inuse=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Rules');
  const group = page.getByRole('region', { name: ZINE });
  for (const kind of kinds) {
    const fold = group.getByRole('button', { name: kind });
    await fold.scrollIntoViewIfNeeded();
    if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click();
  }
  await page.evaluate(() => document.fonts.ready);
  return group;
}

/** Every target under `root`: 44 px, 8 px from every other (fold lines stacked on each other excepted, as #325's). */
async function targets(root: Locator) {
  return root.evaluate((el) => {
    const gap = (a: DOMRect, b: DOMRect) => Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom, 0);
    const boxes = [...el.querySelectorAll('button, [role="switch"]')]
      .filter((t) => !t.parentElement?.closest('button, [role="switch"]'))
      .map((t) => ({ name: (t.getAttribute('aria-label') ?? t.textContent ?? '').slice(0, 40), box: t.getBoundingClientRect(), fold: t.classList.contains('campaign-rules__toggle') }))
      .filter((t) => t.box.width > 0);
    const small = boxes.filter((t) => t.box.height < 44 || t.box.width < 44).map((t) => `${t.name} ${Math.round(t.box.width)}×${Math.round(t.box.height)}`);
    const close = boxes.flatMap((t, i) => boxes.slice(i + 1).filter((o) => !(t.fold && o.fold) && gap(t.box, o.box) < 8).map((o) => `${t.name} / ${o.name}`));
    return { small, close };
  });
}

/** A Warning line inside its row: it wraps rather than running past the row's right edge. */
async function lineFits(line: Locator, row: Locator) {
  const [l, r] = [await line.boundingBox(), await row.boundingBox()];
  return !!l && !!r && l.x >= r.x - 1 && l.x + l.width <= r.x + r.width + 1;
}

for (const size of [
  { name: 'tablet', width: 1180, height: 820, form: /dialog--wide/ },
  { name: 'phone', width: 375, height: 812, form: /dialog--sheet/ },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`switching off a piece in use (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test('a kin-class: its own row, the toast naming who, the list row after', async ({ page }) => {
        const group = await openRulesTab(page, [/^Optional rules, 9/]);
        const pick = group.getByRole('group', { name: 'Kin-classes' });
        await expect(pick.getByText(/is off and used by/)).toHaveCount(0);
        await pick.getByRole('button', { name: 'Kin-classes: 1 of 16 allowed. Change' }).click();
        const dialog = page.getByRole('dialog', { name: 'Kin-classes' });
        await expect(dialog).toHaveClass(size.form);
        await dialog.getByRole('switch', { name: KIN }).click();
        const member = dialog.getByRole('group', { name: KIN });
        const used = member.getByText('Used by 3 characters');
        await expect(used).toBeVisible();
        expect(await lineFits(used, member), 'the line wraps inside its row').toBe(true);
        const m = await targets(dialog);
        expect(m.small, 'every target 44 px').toEqual([]);
        expect(m.close, 'every target 8 px from the others').toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        // The member is the list's first: back to the pop-up's top, so the picture keeps its head (56-3's third pair).
        await dialog.evaluate((d) => [d, ...d.querySelectorAll('*')].forEach((el) => (el.scrollTop = 0)));
        await page.waitForTimeout(250);
        await page.screenshot({ path: `test-results/layout-screens/switched-off-in-use-list-${size.width}-${scheme}.png` });

        await dialog.getByRole('button', { name: 'Close' }).click();
        await expect(page.getByText(`Switched off ${KIN}. Wren of the Lantern Wardens, Hollis and 1 more use it.`)).toBeVisible();
        const line = pick.getByText(`${KIN} is off and used by 3 characters`);
        await expect(line).toBeVisible();
        // The picture while the toast shows (56-3's first pair), the row mid-screen, clear of the toast at the foot;
        // Undo itself is the unit tests'.
        await pick.evaluate((row) => row.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/switched-off-in-use-${size.width}-${scheme}.png` });
        expect(await lineFits(line, pick), 'the list row’s line wraps inside it').toBe(true);
        const button = await pick.getByRole('button', { name: 'Kin-classes: 0 of 16 allowed. Change' }).boundingBox();
        expect(button!.height, 'the list’s button 44 px').toBeGreaterThanOrEqual(44);
        expect((await targets(group)).close, 'every target 8 px from the others').toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        // The list's row alone once the toast has gone, its line in full.
        await expect(page.getByText(/^Switched off /)).toBeHidden({ timeout: 15000 });
        await pick.screenshot({ path: `test-results/layout-screens/switched-off-in-use-row-${size.width}-${scheme}.png` });
      });

      test('a toolkit article: the toast names who, its row says so', async ({ page }) => {
        const group = await openRulesTab(page, [/^GM toolkit, /]);
        const herbs = group.getByRole('switch', { name: /^Fen herbs and remedies ?\./ });
        await herbs.click();
        await expect(page.getByText('Switched off Fen herbs and remedies. Wren of the Lantern Wardens uses it.')).toBeVisible();
        const used = herbs.getByText('Used by 1 character');
        await expect(used).toBeVisible();
        await herbs.evaluate((row) => row.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/switched-off-in-use-article-${size.width}-${scheme}.png` });
        expect(await lineFits(used, herbs), 'the line wraps inside the row').toBe(true);
        const m = await targets(group.locator('.supplement__kind').filter({ has: page.getByRole('switch', { name: /^Fen herbs and remedies ?\./ }) }));
        expect(m.small, 'every target 44 px').toEqual([]);
        expect(m.close, 'every target 8 px from the others').toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
