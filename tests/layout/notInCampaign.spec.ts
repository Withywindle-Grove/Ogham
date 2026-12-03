// "Not in this campaign" in a campaign's Setting rules (ticket #447, sp-12; mockup december/60, frame 60-5, approved
// 2026-12-03), in a real browser on the layout page. The GM imports The Reed Zine, whose article Marsh creatures the
// campaign doesn't allow; a player opens a campaign with a supplement whose twelve herbs aren't allowed. Purposes:
//   The GM's list marks the article's entries after their source, a 90-letter name wrapping with nothing cut; the
//   entry's page says which article it comes with. A player's list has none of them, nor does its count or search.
//   At 375 px and on a tablet, light and dark: rows and buttons are 44 px, nothing scrolls sideways, axe finds no serious
//   problem. Saves `test-results/layout-screens/not-in-campaign-*.png`, beside frame 60-5.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

const LONG = 'Bog lurker of the drowned causeway, the elder one that the ferrymen name only in daylight';
const creature = (id: string, name: string, part: string) => ({ id, name, part, hp: '3d8', hpAverage: 13, fields: { AC: '6', Move: '60 ft', Attacks: '1 bite (1d6)' }, notes: 'Hides under still water.' });
const ZINE = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'The Reed Zine', version: '0.1', kind: 'homebrew' },
  parts: [
    { id: 'reed-1', name: 'Reed Zine 1', kind: 'rules' },
    { id: 'marsh', name: 'Marsh creatures', kind: 'toolkit' },
  ],
  statBlocks: [creature('mire-lurker', 'Bog lurker, young', 'marsh'), creature('elder-lurker', LONG, 'marsh'), creature('carrion-heron', 'Carrion heron', 'reed-1')],
};

/** The GM's Setting rules with The Reed Zine just imported, browsing its stat blocks. */
async function openGm(page: Page) {
  await page.goto('/layout.html?as=gm');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  await page.getByLabel('Import a file').setInputFiles({ name: 'zine.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(ZINE)) });
  await page.getByRole('button', { name: 'Save to your library' }).click();
  await page.getByRole('button', { name: 'Browse these rules' }).click();
  await page.getByText('Stat blocks: 4').click();
}

/** A player's ⋯ → Setting rules, with the items open. */
async function openPlayer(page: Page) {
  await page.goto('/layout.html?as=player&supplement=1');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  if (page.viewportSize()!.width < 600) await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
  else await page.getByRole('button', { name: 'Character options' }).click();
  await page.getByRole('button', { name: 'Setting rules' }).click();
  await page.getByText(/^Items: /).click();
}

/** Every row, fold and button of the browser under 44 px. */
const smallTargets = (page: Page) =>
  page.locator('.rules-browser').evaluate((browser) =>
    [...browser.querySelectorAll('button, summary, input')].filter((el) => el.getClientRects().length > 0 && el.getBoundingClientRect().height < 44).map((el) => el.textContent),
  );

/** The checks, then the picture of the screen's own part: in a tall window, so no toast or bottom bar covers it. */
async function check(page: Page, part: string, picture: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await smallTargets(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: 2000 });
  await page.locator(part).screenshot({ path: `test-results/layout-screens/not-in-campaign-${picture}.png` });
  await page.setViewportSize(size);
}

for (const size of [
  { width: 375, height: 812 },
  { width: 1180, height: 820 },
]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`not in this campaign (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme });

      test("the GM's list and an entry (60-5, first two pairs)", async ({ page }) => {
        await openGm(page);
        const row = (name: string) => page.locator('.rules-browser__entry').filter({ hasText: name });
        await expect(row(LONG)).toContainText('From The Reed Zine. Not in this campaign');
        await expect(row('Carrion heron')).not.toContainText('Not in this campaign');
        await check(page, '.setting-rules', `gm-list-${size.width}-${scheme}`);
        await row(LONG).click();
        await expect(page.getByText('Not in this campaign. It comes with Marsh creatures, which is not allowed.')).toBeVisible();
        await check(page, '.setting-rules', `gm-entry-${size.width}-${scheme}`);
      });

      test("a player's list (60-5, third pair)", async ({ page }) => {
        await openPlayer(page);
        // Its own two items; the GM's list counts the twelve herbs too.
        await expect(page.getByText('Items: 2', { exact: true })).toBeVisible();
        await expect(page.getByText(/Not in this campaign/)).toHaveCount(0);
        await check(page, '.rules-screen', `player-list-${size.width}-${scheme}`);
        await page.getByLabel('Search these rules').fill('fen-herb');
        await expect(page.getByText('Nothing called “fen-herb”.')).toBeVisible();
      });
    });
  }
}
