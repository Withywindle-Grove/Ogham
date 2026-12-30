// Notices and the urgent "!" for the GM (spec docs/specs/notices-for-the-gm.md, ticket T2; page 92, frames 92-1, 92-2,
// 92-4, 92-5, 92-5d, 92-P1, 92-P2), on the layout page's invented harbour (`?placePage=spot&session=running`), the GM
// signed in, with two encounters waiting (`waiting=2`, urgent), a caller's ask (`callerAsk=1`, slow, Scene), an item a
// player made up (`madeUp=1`) and Wren's asks with a long name (`asks=long`) (slow, Players). What it checks, in plain
// words:
//   * on Players the Menu bar's right group holds the "!" left of ✉, a 44 px circle; on, it is the danger colour (92-1, 92-5d),
//     quiet a hollow ring; its name says what waits; axe finds no contrast problem in either theme;
//   * Notices opens its pop-up in the middle (92-2): its head, the Scene's group then the Players', each a red
//     heading over one tile, with no source line and no accent inside (#2484, approved 2026-12-29);
//   * the "!" opens the Urgent pop-up in the middle (92-5), its encounter cards whole, no accent inside;
//   * with nothing urgent, the "!" is a hollow ring and says "Nothing urgent." (92-4; the harbour always has a character
//     waiting, so Notices's "Nothing waits for you." is the unit tests', src/app/gmMenuBar.test.tsx case 5);
//   * at 375 px each pop-up is the whole screen (92-P1, 92-P2): a long name wraps, the buttons stay 44 px, nothing scrolls
//     sideways.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const FULL = 'placePage=spot&session=running&waiting=2&callerAsk=1&madeUp=1&asks=long';

async function openScene(page: Page, flags: string) {
  await page.goto(`/layout.html?as=gm&${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

const bar = (page: Page) => page.locator('.top-row--menu-bar');
const urgent = (page: Page) => bar(page).getByRole('button', { name: /^Urgent, / });

/** The open pop-up is centred in the window (a tablet and a PC). */
async function expectCentred(page: Page, name: string) {
  const box = (await page.getByRole('dialog', { name }).boundingBox())!;
  const view = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - view.width / 2)).toBeLessThanOrEqual(2);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`Notices and the "!" (1180 px, ${scheme})`, () => {
    test.use({ viewport: { width: 1180, height: 820 }, colorScheme: scheme });

    // Purpose (92-1, 92-5d): the "!" sits left of ✉ in the right group, a 44 px circle, on in the danger colour while
    // encounters wait; its contrast passes axe in both themes. On Players: the Scene's bar has ⋯ and no ✉ (#1670).
    test('the Menu bar with the "!" on', async ({ page }) => {
      await openScene(page, FULL);
      await openTab(page, 'Players');
      await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
      const mark = urgent(page);
      await expect(mark).toHaveAccessibleName('Urgent, 2 waiting');
      await expect(bar(page).getByRole('button', { name: /^Notices, \d+ waiting$/ })).toBeVisible();
      const box = (await mark.boundingBox())!;
      expect(box.width).toBeGreaterThanOrEqual(43.5);
      expect(box.height).toBeGreaterThanOrEqual(43.5);
      const messages = (await bar(page).getByRole('button', { name: /^Messages/ }).boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(messages.x);
      const fill = await mark.evaluate((el) => getComputedStyle(el).backgroundColor);
      const danger = await page.evaluate(() => {
        const probe = document.createElement('span');
        probe.style.color = 'var(--danger)';
        document.body.append(probe);
        const colour = getComputedStyle(probe).color;
        probe.remove();
        return colour;
      });
      expect(fill).toBe(danger);
      await bar(page).screenshot({ path: `test-results/layout-screens/1333-92-1-menu-bar-on-1180-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '.top-row--menu-bar')).toEqual([]);
    });

    // Purpose (92-2, #2484): Notices opens in the middle, "Notices", "N waiting" and ✕ in its head, the Scene's group then
    // the Players', each a red heading over one tile with no box in the box, no source line, and no accent inside.
    test('Notices open', async ({ page }) => {
      await openScene(page, FULL);
      await bar(page).getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
      const popUp = page.getByRole('dialog', { name: 'Notices' });
      await expect(popUp).toBeVisible();
      await expect(popUp.locator('.waiting-pop__count')).toHaveText(/^\d+ waiting$/);
      await expect(popUp.locator('.section-heading')).toHaveText(['Scene', 'Players']);
      await expect(popUp.locator('.waiting-pop__source')).toHaveCount(0);
      const look = await popUp.evaluate((el) => {
        const label = document.createElement('i');
        label.style.color = 'var(--book-label)';
        el.append(label);
        const red = getComputedStyle(label).color;
        label.remove();
        const cards = [...el.querySelectorAll('.waiting-pop__item > *')];
        return {
          notRed: [...el.querySelectorAll('.section-heading')].filter((h) => getComputedStyle(h).color !== red).length,
          tiles: [...el.querySelectorAll('.waiting-pop__group')].map((g) => g.querySelectorAll('.waiting-pop__tile').length),
          boxed: cards.filter((c) => getComputedStyle(c).borderLeftStyle !== 'none').length,
        };
      });
      expect(look).toEqual({ notRed: 0, tiles: [1, 1], boxed: 0 });
      await expect(popUp.locator('.button-primary')).toHaveCount(0);
      await expectCentred(page, 'Notices');
      await page.screenshot({ path: `test-results/layout-screens/1333-92-2-notices-1180-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // Purpose (92-5; F-059's tiers; review of c6ad5cef, P3): the "!" opens the Urgent pop-up in the middle, the
    // encounter cards whole, with no accent inside: with no run to start, each card's Done is plain (no hairline above
    // the card either, nit 1).
    test('Urgent open', async ({ page }) => {
      await openScene(page, FULL);
      await urgent(page).click();
      const popUp = page.getByRole('dialog', { name: 'Urgent' });
      await expect(popUp).toBeVisible();
      await expect(popUp.locator('.waiting-pop__count')).toHaveText('2 waiting');
      // Its count keeps the app's letters: Notices' new look does not reach Urgent (#2484).
      expect(await popUp.locator('.waiting-pop__count').evaluate((el) => getComputedStyle(el).fontFamily === getComputedStyle(document.body).fontFamily)).toBe(true);
      await expect(popUp.getByText('Scene, encounter')).toHaveCount(2);
      await expect(popUp.getByRole('region', { name: /^Encounter waiting, / })).toHaveCount(2);
      await expect(popUp.locator('.button-primary')).toHaveCount(0);
      await expect(popUp.getByRole('button', { name: 'Done' })).toHaveCount(2);
      for (const card of await allOf(popUp.locator('.waiting-pop__item .encounter-panel'), { atLeast: 2 })) expect(await card.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('none');
      await expectCentred(page, 'Urgent');
      await page.screenshot({ path: `test-results/layout-screens/1333-92-5-urgent-1180-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    });

    // Purpose (92-4): with nothing urgent, the quiet "!" (a hollow ring) says "Nothing urgent.".
    test('nothing urgent', async ({ page }) => {
      await openScene(page, 'placePage=spot&session=running');
      const mark = urgent(page);
      await expect(mark).toHaveAccessibleName('Urgent, nothing waiting');
      expect(await mark.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
      await bar(page).screenshot({ path: `test-results/layout-screens/1333-92-4-menu-bar-quiet-1180-${scheme}.png` });
      await mark.click();
      await expect(page.getByRole('dialog', { name: 'Nothing urgent.' })).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/1333-92-4-nothing-urgent-1180-${scheme}.png` });
      expect(await accessibilityProblems(page, '.top-row--menu-bar')).toEqual([]);
    });
  });
}

// Purpose (92-P1, 92-P2): at 375 px each pop-up, opened from the phone's top row (#1336, 92-P5), is the whole screen; a
// long name wraps, every button is 44 px, nothing scrolls sideways.
for (const which of ['Notices', 'Urgent'] as const) {
  test(`${which} at 375 px, from the phone's top row, is the whole screen`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openScene(page, FULL);
    const row = page.locator('.top-row');
    await row.getByRole('button', { name: which === 'Notices' ? /^Notices, \d+ waiting$/ : /^Urgent, [1-9]\d* waiting$/ }).click();
    const popUp = page.getByRole('dialog', { name: which });
    await expect(popUp).toBeVisible();
    const box = (await popUp.boundingBox())!;
    expect(box.x).toBeLessThanOrEqual(1);
    expect(box.width).toBeGreaterThanOrEqual(374);
    for (const button of await allOf(popUp.getByRole('button'), { atLeast: 3 })) {
      if (!(await button.isVisible())) continue;
      const b = (await button.boundingBox())!;
      expect(b.height).toBeGreaterThanOrEqual(43.5);
    }
    await page.screenshot({ path: `test-results/layout-screens/1333-92-${which === 'Notices' ? 'P1-notices' : 'P2-urgent'}-375-light.png`, fullPage: false });
    expect(await layoutProblems(page)).toEqual([]);
  });
}
