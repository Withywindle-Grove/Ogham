// The Scene on a phone (plan dec-9-the-whole-scene S16; page 97, 97-H1, 97-H2, by Claude), at 375 px in a real browser on
// the layout page's invented harbour (`?placePage=spots|spot`, `&session=running`, `&daylight=1&outdoors=1` for a
// day-by-day mode under the sun, `&waiting=4` for encounters waiting). What it checks:
//   * the header at the Larger text, with the weather due, and with the longest place name: the session and the day stand
//     whole, never the place's name, and the page's first tiles start under them (#1670);
//   * nowhere a line of the sun's light ("N hours of light left"): it went with the band (#1670); underground the players'
//     Light tile names the torch (⚑ 1 on #958);
//   * with encounters waiting the place page draws no "Waiting for you" (#1334; the doors are in the top row, #1336), Move
//     on stands over the place's card (97-H2, #1669), and nothing of the page is left hidden under the tab bar;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem, in light and dark. Each test saves
//     its picture.
// The header's parts, its ⋯ and Resume are sceneHeader.spec.ts's at 375 px too; the players' paused line is
// playersTop.spec.ts's.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Box = { x: number; y: number; width: number; height: number };

async function openScene(page: Page, as: 'gm' | 'player', query: string, larger = false) {
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=${as}&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (as === 'player') await openTab(page, 'Scene');
  await expect(page.locator('.scene-bar__date')).toBeVisible();
  await expect(page.locator(as === 'gm' ? '.scene-page' : '.players-page')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const box = async (locator: Locator): Promise<Box> => (await locator.boundingBox())!;

/** The header's words whole and inside the screen, without the place's name; the page's first tile under them. */
async function headerStands(page: Page, first: RegExp) {
  const header = page.locator('.top-row').first();
  await expect(header.locator('.scene-bar__session')).toHaveText(/^Session \d+/);
  await expect(header.locator('.scene-bar__day')).toHaveText(/^Day \d+$/);
  await expect(header.getByText(/Drowned/)).toHaveCount(0);
  const tile = await box(page.getByRole('button', { name: first }).first());
  for (const part of ['.scene-bar__session', '.scene-bar__date']) {
    const words = await box(header.locator(part));
    expect(words.x).toBeGreaterThanOrEqual(0);
    expect(words.x + words.width).toBeLessThanOrEqual(375);
    expect(words.y + words.height).toBeLessThanOrEqual(tile.y);
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the Scene on a phone (375 px, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

    // Purpose (97-H1; #1670): the GM's and a player's header at the Larger text, outdoors with the weather due: the words
    // whole over the page's first tile, and no line of the sun's light.
    for (const as of ['gm', 'player'] as const) {
      test(`the header at the Larger text, ${as === 'gm' ? 'the GM’s' : 'a player’s'}`, async ({ page }) => {
        await openScene(page, as, 'placePage=spots&session=running&daylight=1&outdoors=1&weather=due', true);
        await headerStands(page, /^Caller/);
        await expect(page.getByText(/of light left/)).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/scene-phone-${as}-larger-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }

    // Purpose (⚑ 1 on #958, "yes, b", 2026-11-18): in a dark mode (a dungeon) there is no line of the sun's light, for the
    // GM and the players, and a player's Light tile names the torch.
    for (const as of ['gm', 'player'] as const) {
      test(`underground, no sun's line for the ${as}`, async ({ page }) => {
        await openScene(page, as, 'placePage=spots&session=running&daylight=1&explored=dungeon');
        await expect(page.getByText(/of light left/)).toHaveCount(0);
        if (as === 'player') await expect(page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Light:.*torch/ })).toBeVisible();
        else await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
      });
    }

    // Purpose (97-H2, #1669; #1334): with encounters waiting the place page draws no "Waiting for you"; Move on, a tile,
    // stands over the place's card, and at the foot of the page its last part ends above the tab bar, never hidden under it.
    test('no Waiting for you, Move on over the card, nothing under the tab bar', async ({ page }) => {
      await openScene(page, 'gm', 'placePage=spot&session=running&daylight=1&waiting=4');
      await expect(page.getByRole('region', { name: 'Where the party is' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
      const [move, card] = await Promise.all([box(page.getByRole('button', { name: 'Move on' })), box(page.getByRole('region', { name: 'Where the party is' }))]);
      expect(move.y + move.height).toBeLessThanOrEqual(card.y);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const tabs = page.getByRole('navigation', { name: 'Campaign sections' });
      // Polled: the page settles once the scroll has.
      await expect
        .poll(async () => {
          const last = await page.locator('.scene-page').evaluate((el) => Math.max(...[...el.children].map((c) => c.getBoundingClientRect().bottom)));
          return last - (await box(tabs)).y;
        })
        .toBeLessThanOrEqual(1);
      await page.screenshot({ path: `test-results/layout-screens/scene-phone-waiting-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (messy data; #1670): at the longest place name the header does not name it, and nothing scrolls sideways.
    test('the longest place name', async ({ page }) => {
      await openScene(page, 'gm', 'placePage=spots&session=running&daylight=1&outdoors=1&name=long');
      await headerStands(page, /^Caller/);
      await page.screenshot({ path: `test-results/layout-screens/scene-phone-long-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  });
}
