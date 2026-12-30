// In hand with both hands full (#1876; docs/specs/pack-tab.md, PKT5; page 100, frames 100-P7, Q7), the app's own screen on
// the layout page (`?p1=four&packPage=1|held`, src/testing/layoutPackPage.ts), in light and dark. In plain words:
//   1. The question stands at the tapped In hand tile, over the pop-up, whole on the screen: its words, a ✕, and one
//      button for each thing in hand, two to a line and equal in size. A tap on one puts it away and closes both.
//   2. With three long names in hand, at the app's normal and larger text, each name is whole and nothing spills.
//   3. The Player tab's Wield asks the same question at its own button.
//   Each: 44 px targets, no sideways scroll, nothing cut, axe clean. Pictures go to test-results/layout-screens (1876-*).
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

async function open(page: Page, look: 'pack' | 'player', flag: string) {
  await page.goto(`/layout.html?as=player&new=${look}&p1=four&packPage=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await openTab(page, look === 'pack' ? 'Pack' : 'Player');
  await page.evaluate(() => document.fonts.ready);
}

/** The Eel knife's pop-up on the Pack tab, and its In hand tile tapped. */
async function tapInHand(page: Page): Promise<Locator> {
  await page.locator('.pack-page .thing-row__open').filter({ hasText: 'Eel knife' }).first().click();
  await waitForSettled(page, 'the pop-up');
  const tile = page.locator('.place-tile').filter({ hasText: 'In hand' });
  await tile.click();
  return tile;
}

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};

/** The question stands whole at `button`, and its buttons and words are sound. */
async function stands(page: Page, button: Locator, answers: number): Promise<Locator> {
  const question = page.getByRole('dialog', { name: 'Both hands full. Which do you replace?' });
  await expect(question).toBeInViewport({ ratio: 1 });
  const [card, from] = [await box(question), await box(button)];
  const gap = card.y < from.y ? from.y - card.bottom : card.y - from.bottom;
  expect(gap, 'it stands just off its button').toBeGreaterThan(0);
  expect(gap, 'it stands just off its button').toBeLessThanOrEqual(16);
  const buttons = await Promise.all((await allOf(question.locator('.button-ask__answer'), { atLeast: answers })).map(box));
  expect(buttons).toHaveLength(answers);
  expect(new Set(buttons.map((b) => Math.round(b.width))).size, 'the answers are equally wide').toBe(1);
  expect(Math.round(buttons[0]!.y), 'two to a line').toBe(Math.round(buttons[1]!.y));
  for (const b of [...buttons, await box(question.getByRole('button', { name: 'Close' }))]) {
    expect(Math.round(b.height)).toBeGreaterThanOrEqual(44);
    expect(Math.round(b.width)).toBeGreaterThanOrEqual(44);
    expect(b.x).toBeGreaterThanOrEqual(card.x - 0.5);
    expect(b.right).toBeLessThanOrEqual(card.right + 0.5);
  }
  expect(await question.locator('.button-ask__answers').evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight]), 'no answer is cut').toEqual([0, 0]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '.button-ask')).toEqual([]);
  return question;
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    test.describe(`In hand with both hands full (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1876-${name}-${at}.png` });

      // Purpose 1 (100-P7, Q7).
      test('the question at the tile, and its answer', async ({ page }) => {
        await open(page, 'pack', '1');
        const tile = await tapInHand(page);
        await shot(page, 'P7-question');
        const question = await stands(page, tile, 2);
        await question.getByRole('button', { name: 'Reed spear' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.locator('.toast__text')).toHaveText('Eel knife in hand; Reed spear put away');
      });

      // Purpose 2.
      for (const larger of [false, true]) {
        test(`three long names${larger ? ', larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          await open(page, 'pack', 'held');
          const tile = await tapInHand(page);
          await shot(page, `long${larger ? '-larger' : ''}`);
          await stands(page, tile, 3);
        });
      }

      // Purpose 3.
      test('the Player tab’s Wield', async ({ page }) => {
        await open(page, 'player', '1');
        const wield = page.getByRole('button', { name: 'Wield Eel knife' });
        await wield.click();
        await shot(page, 'player-wield');
        await stands(page, wield, 2);
      });
    });
  }
}
