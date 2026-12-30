// The phone's top rows with Notices and the "!" (notices-for-the-gm, ticket #1336, nfg-b3; page 92, frames 92-P5,
// 92-P5s and 92-P5r, approved by Claude 2026-12-17 17:20 UTC), on the layout page's invented harbour, the GM signed in
// with two encounters waiting (urgent) and a caller's ask (slow). What it checks, in plain words:
//   1. 92-P5 and 92-P5s: the GM's row on a phone (375 × 812) and a phone on its side (667 × 375) is ≡, Notices, the
//      campaign's name, the "!" and ✉, left to right on one line, on the Players tab (the Scene has the time in its
//      header, #1670: scenePhone.spec.ts); no Reference and no back link in it; every button at least 44 px; the long
//      name ends in "…" and keeps room (at least 90 px at 375). On the Scene, a tap on Notices or the "!" opens its
//      pop-up, the whole screen on a phone, inside the window on its side (the Wide pop-up as built).
//   2. 92-P5r: ≡ opens the drawer, and Reference is the first row of As the GM; it opens the reference.
//   3. The player's row on a phone, on the new Player tab (page 99, 99-Q2; `?new=player`), is ≡, Notices, the clock, ⋯
//      then the "!"; it has no ✉: Messages is a row of ≡'s drawer.
//   4. Nothing scrolls sideways, no target under 44 px, nothing too small, and axe finds no serious problem, light and
//      dark.
// Named pictures go to test-results/layout-screens for sitting C (1336-92-P5…). Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const FLAGS = 'placePage=spot&session=running&waiting=2&callerAsk=1';

const SIZES = [
  { name: '375', frame: '92-P5', width: 375, height: 812 },
  { name: '667', frame: '92-P5s', width: 667, height: 375 },
] as const;

async function openGm(page: Page) {
  await page.goto(`/layout.html?as=gm&${FLAGS}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const row = (page: Page) => page.locator('.top-row').first();

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`The GM's phone row (${size.frame}, ${size.width} × ${size.height}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 and 4: ≡, Notices, the name, the "!" and ✉ in that order on one line, each 44 px; no Reference and no
      // back link; the long name cut with "…" and keeping room. On Players: the Scene's header has no name.
      test('Players: ≡, Notices, the name, the "!", ✉, in the Menu bar\'s order', async ({ page }) => {
        await openGm(page);
        await openTab(page, 'Players');
        await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
        const top = row(page);
        const parts = [
          top.getByRole('button', { name: 'Menu' }),
          top.getByRole('button', { name: /^Notices, [1-9]\d* waiting$/ }),
          top.locator('.top-row__title'),
          top.getByRole('button', { name: 'Urgent, 2 waiting' }),
          top.getByRole('button', { name: /^Messages/ }),
        ];
        const boxes = [];
        for (const part of parts) boxes.push(await box(part));
        for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.x, `part ${i} right of part ${i - 1}`).toBeGreaterThanOrEqual(boxes[i - 1]!.x + boxes[i - 1]!.width);
        const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
        for (const b of boxes) expect(Math.abs(middle(b) - middle(boxes[0]!))).toBeLessThanOrEqual(2);
        for (const i of [0, 1, 3, 4]) {
          expect(boxes[i]!.width).toBeGreaterThanOrEqual(43.5);
          expect(boxes[i]!.height).toBeGreaterThanOrEqual(43.5);
        }
        await expect(top.getByRole('button', { name: 'Reference' })).toHaveCount(0);
        await expect(top.locator('.top-row__back')).toHaveCount(0);
        const title = parts[2]!;
        await expect(title).toHaveCSS('text-overflow', 'ellipsis');
        if (size.width === 375) {
          expect(await title.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
          expect(boxes[2]!.width).toBeGreaterThanOrEqual(90);
        }
        await page.screenshot({ path: `test-results/layout-screens/1336-${size.frame}-gm-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 1: Notices and the "!" from the row each open their pop-up: the whole screen on a phone, inside the
      // window on its side.
      test('Notices and the "!" open their pop-ups, the whole screen on a phone', async ({ page }) => {
        await openGm(page);
        for (const [door, name] of [
          [/^Notices, [1-9]\d* waiting$/, 'Notices'],
          ['Urgent, 2 waiting', 'Urgent'],
        ] as const) {
          await row(page).getByRole('button', { name: door }).click();
          const pop = page.getByRole('dialog', { name });
          await expect(pop).toBeVisible();
          const b = await box(pop);
          if (size.width < 600) {
            expect(b.x).toBeLessThanOrEqual(1);
            expect(b.width).toBeGreaterThanOrEqual(size.width - 1);
          } else {
            // On its side the pop-up is the app's Wide pop-up as built, centred inside the window (a departure).
            expect(b.x).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width).toBeLessThanOrEqual(size.width);
          }
          expect(await layoutProblems(page)).toEqual([]);
          await pop.getByRole('button', { name: /^Close/ }).click();
          await expect(pop).toHaveCount(0);
        }
      });
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`The phone's drawer and the player's row (92-P5r, 92-P5, 375, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme, reducedMotion: 'reduce' });

    // Purpose 2 and 4: Reference is the first row of the drawer's As the GM, and opens the reference.
    test('Reference is the first row of As the GM', async ({ page }) => {
      await openGm(page);
      await row(page).getByRole('button', { name: 'Menu' }).click();
      const asGm = page.getByRole('region', { name: 'As the GM' });
      await expect(asGm).toBeVisible();
      await expect(asGm.getByRole('button').first()).toHaveText('Reference');
      await page.screenshot({ path: `test-results/layout-screens/1336-92-P5r-drawer-375-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      await asGm.getByRole('button', { name: 'Reference' }).click();
      await expect(page.getByRole('dialog', { name: 'Reference' })).toBeVisible();
    });

    // Purpose 3 and 4: the player's phone row is ≡, Notices, the clock, ⋯ then the "!" (99-Q2), each button 44 px;
    // Messages is in the drawer.
    test("the player's row: ≡, Notices, the clock, ⋯, the \"!\"; Messages in the drawer", async ({ page }) => {
      await page.goto('/layout.html?as=player&new=player');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      const top = row(page);
      const menu = await box(top.getByRole('button', { name: 'Menu' }));
      const notices = await box(top.getByRole('button', { name: /^Notices/ }));
      const clock = await box(top.getByRole('img', { name: 'Night, 00:00' }));
      const options = await box(top.getByRole('button', { name: 'Character options' }));
      const urgent = await box(top.getByRole('button', { name: /^Urgent, / }));
      const parts = [menu, notices, clock, options, urgent];
      for (let i = 1; i < parts.length; i++) expect(parts[i]!.x, `part ${i} right of part ${i - 1}`).toBeGreaterThanOrEqual(parts[i - 1]!.x + parts[i - 1]!.width - 0.5);
      for (const b of [menu, notices, options, urgent]) expect(b.height).toBeGreaterThanOrEqual(43.5);
      await expect(top.getByRole('button', { name: /^Messages/ })).toHaveCount(0);
      await page.screenshot({ path: `test-results/layout-screens/1336-92-P5-player-375-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      await top.getByRole('button', { name: 'Menu' }).click();
      const messages = await box(page.getByRole('dialog').getByRole('button', { name: /^Messages/ }));
      expect(messages.height).toBeGreaterThanOrEqual(43.5);
    });
  });
}
