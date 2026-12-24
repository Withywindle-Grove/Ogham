// The scene loop's pop-ups that had no built picture (review of PR 1056, finding 4; docs/specs/scene-loop.md SC2,
// SC3; page 81, frames 81-6 A and 81-6 B, approved 2026-12-09), in a real browser on the layout page's invented harbour
// (?placePage=spot&ways=1). Sam plays Wren. 81-3 B went with the players' suggestions (#1690; sceneSuggest.spec.ts).
// What it checks, in plain words:
//   * the GM's view as a player (⚑ 17 of the GM's view): a way's tap sends nothing and opens "Only Sam can suggest this";
//   * 81-6 A: Knowledge with nothing shared opens "Knowledge" over the place's name, and says nothing is shared yet;
//   * 81-6 B: with two sections shared (&shared=2), Knowledge lists them;
//   * the Caller tile in the GM's view as a player opens the circles to choose from;
//   * each pop-up stays whole on the screen; nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and
//     axe finds no serious problem, at 375 and 1180 px, light. Each test saves its picture for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const WREN = 'Wren of the Lantern Wardens';

/** Sam's Scene at the jetty, its first piece shown; `extra` adds the layout page's flags. */
async function playersScene(page: Page, extra: string) {
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&ways=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('button', { name: 'Move on' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The GM's view of Sam's Scene (gm-view-scene.spec.ts's way there). */
async function gmViewScene(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&ways=1&activities=1&viewScene=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: `Open ${WREN}’ scene` }).click();
  await expect(page.getByRole('note')).toHaveAttribute('aria-label', /^Sam’s view of /);
  await page.evaluate(() => document.fonts.ready);
}

/** The pop-up is whole on the screen, the page passes the checks, and its picture is saved. */
async function checked(page: Page, dialog: Locator, name: string) {
  await expect(dialog).toBeVisible();
  const box = await dialog.boundingBox();
  const view = page.viewportSize()!;
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(view.width + 1);
  expect(box!.y + box!.height).toBeLessThanOrEqual(view.height + 1);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const width of [375, 1180] as const) {
  test.describe(`the scene loop's pop-ups (${width} px, light)`, () => {
    test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: 'light', reducedMotion: 'reduce' });
    // Purpose (⚑ 17 of the GM's view; #1690): in the GM's view as a player a way's tap sends nothing and says whose it is.
    test("the GM's view as a player: only the player suggests", async ({ page }) => {
      await gmViewScene(page);
      await page.getByRole('button', { name: 'Move on' }).click();
      await page.getByRole('button', { name: 'Travel' }).click();
      await page.getByRole('dialog', { name: /^Travel/ }).getByRole('button', { name: /^2\. The wreck.*rowing/ }).click();
      const told = page.getByRole('dialog', { name: 'Only Sam can suggest this' });
      await expect(page.getByText(/Sent to/).and(page.locator('.toast'))).toHaveCount(0);
      await checked(page, told, `1690-gm-view-${width}-light`);
    });

    // Purpose (81-6 A; sl-10): Knowledge with nothing shared opens, over the place's name, and says nothing is shared yet.
    test('81-6 A: Knowledge with nothing shared', async ({ page }) => {
      await playersScene(page, '&caller=1');
      await page.getByRole('button', { name: 'Knowledge', exact: true }).click();
      const known = page.getByRole('dialog', { name: /Knowledge/ });
      await expect(known.getByText(/Nothing shared/)).toBeVisible();
      await checked(page, known, `81-6-A-knowledge-none-${width}-light`);
    });

    // Purpose (delta review of PR 1056, finding 1): 81-6 A draws the standard pop-up, its one line body text in ink, not muted.
    test('81-6 A: nothing shared is the standard pop-up with a body line', async ({ page }) => {
      await playersScene(page, '&caller=1');
      await page.getByRole('button', { name: 'Knowledge', exact: true }).click();
      const known = page.getByRole('dialog', { name: /Knowledge/ });
      await expect(known).not.toHaveClass(/dialog--wide/);
      await expect(known.getByText(/Nothing shared/)).not.toHaveClass(/auth__meta/);
    });

    // Purpose (covering review of PR 1056, finding 1): as drawn in 81-6 A, the pop-up ends at its one line, body size in
    // the ink of its title, with no empty list under it.
    test('81-6 A: nothing shared ends at its line, body size in ink', async ({ page }) => {
      await playersScene(page, '&caller=1');
      await page.getByRole('button', { name: 'Knowledge', exact: true }).click();
      const known = page.getByRole('dialog', { name: /Knowledge/ });
      const line = known.getByText(/Nothing shared/);
      await expect(line).toBeVisible();
      await expect(known.locator('.players-area__rows')).toHaveCount(0);
      const drawn = await line.evaluate((el) => {
        const title = el.closest('[role="dialog"]')!.querySelector('h1, h2, h3');
        const style = getComputedStyle(el);
        return { size: parseFloat(style.fontSize), ink: style.color === getComputedStyle(title ?? el).color };
      });
      expect(drawn.size).toBeGreaterThanOrEqual(16);
      expect(drawn.ink).toBe(true);
    });

    // Purpose (81-6 B; sl-11): with two sections shared, Knowledge lists them.
    test('81-6 B: Knowledge with two sections shared', async ({ page }) => {
      await playersScene(page, '&caller=1&shared=2');
      await page.getByRole('button', { name: 'Knowledge', exact: true }).click();
      const known = page.getByRole('dialog', { name: /Knowledge/ });
      await expect(known.getByText(/Nothing shared/)).toHaveCount(0);
      await checked(page, known, `81-6-B-knowledge-two-${width}-light`);
    });

    // Purpose (hard rule 7, one accent a screen; finding 2): while the rest is due the slot's Rest holds the accent, so
    // Move on is plain, and the screen has one accent button.
    test('Move on is plain while the prompt slot holds the accent', async ({ page }) => {
      await page.goto('/layout.html?as=player&restDue=1');
      await page.getByRole('button', { name: /The Weary Causeway/ }).click();
      await openTab(page, 'Scene');
      await expect(page.locator('.players-facts__time')).toContainText('Rest due now');
      const move = page.getByRole('button', { name: 'Move on' });
      await expect(move).not.toHaveClass(/raised-tile--accent/);
      await expect(page.locator('.prompt-slot .button-primary').first()).toBeVisible();
      expect(await page.locator('.button-primary:visible').count()).toBe(1);
      await page.screenshot({ path: `test-results/layout-screens/81-1-R-move-on-plain-${width}-light.png`, fullPage: true });
    });

    // Purpose (97-P1; #1683): in the GM's view as a player the Caller tile chooses, as the GM may: the party's circles show
    // under the tiles, and the page passes the checks.
    test("the Caller tile in the GM's view as a player", async ({ page }) => {
      await gmViewScene(page);
      await page.getByRole('button', { name: /^Caller:|^No caller/ }).click();
      await expect(page.getByRole('group', { name: 'Choose the caller' })).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/1683-caller-gm-view-${width}-light.png`, fullPage: true });
    });
  });
}
