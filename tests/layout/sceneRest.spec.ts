// One rest in the Scene (scene-build SB11, #1684; page 97, 97-P19, 97-P20 and 97-G39, approved 2026-12-21; the phone's and
// the GM's answer sheet by Claude), in a real browser on the layout page's invented causeway (`&restDue=1|elect`), at
// 1180, 1024, 820, 1440 and 375 px, light and dark. What it checks, in plain words:
//   * the caller's tile: Push on at the left and Rest at the right, one size, on one line, inside the tile; the rule and
//     the book's page under them; no ✕; wide, over the place's card, on a phone first on the page;
//   * with no caller the tile says to elect one, with no button;
//   * the GM: ⋯ Rest opens a rest with a toast, the "!" opens the answer, and the notice "Party rests." follows it;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture, to stand beside its frame.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';
import { expectTab, openTab } from './playerTabs.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;

async function openPlayers(page: Page, rest: '1' | 'elect') {
  await page.goto(`/layout.html?as=player&restDue=${rest}`);
  await page.getByRole('button', { name: /The Weary Causeway/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

async function checked(page: Page, name: string, within?: string) {
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the rest');
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, within)).toEqual([]);
}

/** Push on at the left and Rest at the right, as wide and as high as each other, whole and inside what holds them. */
async function answersFit(holder: Locator) {
  const edge = await box(holder);
  const [push, rest] = [holder.getByRole('button', { name: 'Push on', exact: true }), holder.getByRole('button', { name: 'Rest', exact: true })];
  const [left, right] = [await box(push), await box(rest)];
  expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(left.height - right.height)).toBeLessThanOrEqual(1);
  expect(left.height).toBeGreaterThanOrEqual(44);
  expect(left.x + left.width).toBeLessThan(right.x);
  expect(left.x).toBeGreaterThanOrEqual(edge.x);
  expect(right.x + right.width).toBeLessThanOrEqual(edge.x + edge.width);
  for (const button of [push, rest]) expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${width}-${scheme}`;
    test.describe(`a rest in the Scene (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-P19): the caller's player answers for the party on one tile, which cannot be put away; the setting's
      // rule and its page stand under the answers. One tap, and the tile is gone.
      test('the caller’s tile, and its answer', async ({ page }) => {
        await openPlayers(page, '1');
        const tile = page.getByRole('region', { name: 'Rest due' });
        await expect(tile.getByText('Sit a turn in every three, or grow weary and slow on the long causeway.')).toBeVisible();
        await expect(tile.getByText('Causeway Rules, page 14')).toBeVisible();
        await expect(tile.getByRole('button')).toHaveCount(2);
        await answersFit(tile);
        // The frame's own look: the raised tiles' fill, not the notices' shade, and the larger title.
        const tileFill = await page.locator('.players-page__area[data-area="top"] .raised-tile').first().evaluate((el) => getComputedStyle(el).backgroundColor);
        await expect(tile).toHaveCSS('background-color', tileFill);
        await expect(tile.getByRole('heading', { name: 'Rest due' })).toHaveCSS('font-size', width === 375 ? '20px' : '30px');
        const [mine, card, top] = await Promise.all([box(tile), box(page.locator('.players-page__area[data-area="card"]')), box(page.locator('.players-page__area[data-area="top"]'))]);
        if (width === 375) expect(mine.y + mine.height).toBeLessThanOrEqual(top.y);
        else expect(Math.abs(mine.width - card.width)).toBeLessThanOrEqual(1);
        await checked(page, `97-P19-rest-due-${at}`);
        await tile.getByRole('button', { name: 'Rest', exact: true }).click();
        await expect(tile).toHaveCount(0);
        await expect(page.getByText('The party rests')).toBeVisible();
        await checked(page, `1684-players-answered-${at}`);
      });

      // Purpose (97-P20): with no caller every player is told to elect one; there is nothing to tap on the tile.
      test('no caller: elect one', async ({ page }) => {
        await openPlayers(page, 'elect');
        const tile = page.getByRole('region', { name: 'Elect a caller' });
        await expect(tile.getByText('Select a player to provide final answers for the party. Tell the GM your decision.')).toBeVisible();
        await expect(tile.getByRole('button')).toHaveCount(0);
        await checked(page, `97-P20-elect-a-caller-${at}`);
        // The same waits behind the "!".
        await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
        await expect(page.getByRole('dialog', { name: 'Urgent' }).getByText('Elect a caller')).toBeVisible();
        await checked(page, `1684-urgent-elect-${at}`, '[role="dialog"]');
      });

      // Purpose (#1684): in the GM's view of the caller's player the tile shows, and a tap answers nothing: a pop-up says
      // who can, and where the GM answers.
      test('the GM’s view of the caller’s player', async ({ page }) => {
        await page.goto('/layout.html?as=gm&restDue=1');
        await page.getByRole('button', { name: /The Weary Causeway/ }).click();
        await openTab(page, 'Players');
        await page.getByRole('button', { name: /^Open Bram .* scene$/ }).click();
        const tile = page.getByRole('region', { name: 'Rest due' });
        await tile.getByRole('button', { name: 'Rest', exact: true }).click();
        await expect(page.getByRole('dialog', { name: /^Only .* can answer here$/ })).toBeVisible();
        await checked(page, `1684-gm-view-${at}`, '[role="dialog"]');
        await expect(tile).toHaveCount(1);
      });

      // Purpose (SB11, 97-G39): the GM opens a rest from ⋯ before it is due, answers it from the "!", and the notice of the
      // answer stands on the page.
      test('the GM opens a rest, answers it, and reads the notice', async ({ page }) => {
        await page.goto('/layout.html?as=gm');
        await page.getByRole('button', { name: /The Weary Causeway/ }).click();
        await expectTab(page, 'Scene');
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: 'Rest', exact: true }).click();
        // The Rest sheet first, on the shorter rest (SB26; its look is sceneNight.spec.ts's).
        await page.getByRole('dialog', { name: 'Rest', exact: true }).getByRole('button', { name: 'Rest', exact: true }).click();
        await expect(page.getByText('You called a rest')).toBeVisible();
        await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
        await page.getByRole('dialog', { name: 'Urgent' }).getByRole('button', { name: 'Answer, Rest is due' }).click();
        const sheet = page.getByRole('dialog', { name: 'Rest is due' });
        await answersFit(sheet);
        await checked(page, `1684-gm-answer-${at}`, '[role="dialog"]');
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        await expect(sheet.getByRole('button', { name: 'Rest', exact: true, pressed: true })).toBeVisible();
        await checked(page, `1684-gm-answered-${at}`, '[role="dialog"]');
        await sheet.getByRole('button', { name: /^Close/ }).click();
        await expect(sheet).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Party rests.' })).toBeVisible();
        await checked(page, `97-G39-party-rests-${at}`);
      });
    });
  }
}
