// Turn the undead's pop-up (MGT11, #2133; specs/magic-tab.md; page 104, frames 104-E9 and 104-Q16, approved
// 2026-12-24). The world is layout.html's ?magic=1&embers=divine&magicTab=1&turning=1: Wren, a level 3 Lantern Warden
// who sends back the restless by a d20 table, two uses a day, pinned At hand. At 1440, 1180, 1024, 820 and 375 px, light
// and dark. Purposes, each a plain sentence:
//   1. From Divinity, which opens it at once (#2142: it is all that this Divinity has): the embers after the name, the die with "the number or higher", a line for each kind with its
//      number at the right (one that cannot be turned too), and Turn, the one accent, at the right of the foot.
//   2. Turn closes the pop-up with no toast; with none left, Turn says why.
//   3. From the pinned row on the new Player tab (page 99; `?new=player`) the same pop-up has the embers after the name too (#2689).
//   4. A 70-letter name, a 70-letter kind, 999 uses and larger text at 375 px fit.
//   Each pop-up: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (2133-*), beside the approved frames.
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
type Scheme = 'light' | 'dark';

async function open(page: Page, scheme: Scheme, { turning = '1', tab = 'Magic' as 'Magic' | 'Player', larger = false } = {}) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&new=player&magic=1&embers=divine&magicTab=1&turning=${turning}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, tab);
}

async function openSheet(page: Page) {
  await page.getByRole('group', { name: 'Magic today' }).getByRole('button', { name: 'Divinity' }).click();
  return settled(page);
}

async function settled(page: Page): Promise<Locator> {
  const sheet = page.getByRole('dialog', { name: /^Send back the restless/ });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the pop-up');
  return sheet;
}

/** Every button is a 44 px target inside the pop-up, the numbers end at one right edge, and the page's checks find nothing. */
async function sound(page: Page, sheet: Locator) {
  const edge = (await sheet.boundingBox())!;
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 3 })) {
    const box = (await button.boundingBox())!;
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x + box.width, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  const ends = await sheet.locator('.turn-roll__kinds dd').evaluateAll((all) =>
    all.map((dd) => {
      const range = document.createRange();
      range.selectNodeContents(dd.firstChild!);
      return Math.round(range.getBoundingClientRect().right);
    }),
  );
  const broken = await sheet.locator('.turn-roll__kinds dd').evaluateAll((all) =>
    all.filter((dd) => {
      const range = document.createRange();
      range.selectNodeContents(dd.firstChild!);
      return range.getClientRects().length > 1;
    }).map((dd) => dd.textContent),
  );
  expect(broken, 'no number or "Cannot" breaks in the middle').toEqual([]);
  expect(ends).toHaveLength(5);
  expect(Math.max(...ends) - Math.min(...ends), 'the numbers end at one right edge').toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

const turnIn = (sheet: Locator) => sheet.locator('.thing-popup__foot button');

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}-${scheme}`;
    const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/2133-${name}-${at}.png`, animations: 'disabled' });

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1-2. from Divinity: the die, each kind, Turn; none left says why (${at})`, async ({ page }) => {
        await open(page, scheme);
        const sheet = await openSheet(page);
        await expect(sheet).toHaveAccessibleName('Send back the restless, 2 of 2 left today');
        await expect(sheet.locator('.dialog__title .embers__ember')).toHaveCount(2);
        await expect(sheet.locator('.turn-roll__die')).toHaveText('d20 the number or higher');
        await expect(sheet.locator('.turn-roll__die .die-glyph--d20')).toBeVisible();
        await expect(sheet.locator('.turn-roll__kinds dd')).toHaveText(['S', '5', '9', '13', 'Cannot']);
        await expect(turnIn(sheet)).toHaveText(['Turn']);
        const [edge, turn] = [(await sheet.boundingBox())!, (await turnIn(sheet).boundingBox())!];
        expect(edge.x + edge.width - (turn.x + turn.width), 'Turn is at the right of the foot').toBeLessThanOrEqual(33);
        await sound(page, sheet);
        await shot(page, 'E9-turn');

        // 2. Two turnings, then none left.
        await turnIn(sheet).click();
        await expect(sheet).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
        await openSheet(page);
        await expect(sheet.locator('.dialog__title .embers__spent')).toHaveCount(1);
        await turnIn(sheet).click();
        await openSheet(page);
        await expect(sheet).toHaveAccessibleName('Send back the restless, 0 of 2 left today');
        await turnIn(sheet).click();
        await expect(page.getByRole('status').filter({ hasText: 'They come back each day.' })).toBeInViewport({ ratio: 1 });
        await shot(page, 'none-left');
      });

      test(`3. from the pinned row on the Player tab, the embers after the name (${at})`, async ({ page }) => {
        await open(page, scheme, { tab: 'Player' });
        await page.getByRole('list', { name: 'Pinned abilities' }).getByRole('button', { name: 'Turn Send back the restless' }).click();
        const sheet = await settled(page);
        await expect(sheet).toHaveAccessibleName('Send back the restless, 2 of 2 left today');
        await expect(sheet.locator('.dialog__title .embers')).toHaveCount(1);
        await expect(sheet.locator('.thing-popup__left')).toHaveCount(0);
        await sound(page, sheet);
        await shot(page, 'player-tab');
      });

      test(`4. a 70-letter name and a 70-letter kind (${at})`, async ({ page }) => {
        await open(page, scheme, { turning: 'long' });
        await sound(page, await openSheet(page));
        await shot(page, 'long-names');
      });
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`375 px, larger text, ${scheme}`, () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test(`4. 999 uses, and long names, with larger text (375, ${scheme})`, async ({ page }) => {
      await open(page, scheme, { turning: '999', larger: true });
      const many = await openSheet(page);
      await expect(many).toHaveAccessibleName('Send back the restless, 999 of 999 left today');
      await sound(page, many);
      await page.screenshot({ path: `test-results/layout-screens/2133-999-larger-375-${scheme}.png`, animations: 'disabled' });
      await page.goto('about:blank');
      await open(page, scheme, { turning: 'long', larger: true });
      await sound(page, await openSheet(page));
      await page.screenshot({ path: `test-results/layout-screens/2133-long-names-larger-375-${scheme}.png`, animations: 'disabled' });
    });
  });
}
