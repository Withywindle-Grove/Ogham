// The feet left at the foot of the GM's dungeon map, and Familiar ground beside it (tsr-55, #2454; pictures 17 to 21 of
// 29 December, approved that day), in a real browser on the layout page's invented Gull Tower (`?bigMap=<state>`,
// src/testing/bigMapLayout.tsx). Both came from the GM's turn tile (DT1, #946), and so did these checks. What it checks,
// in plain words:
//   1. The figure is bold, 20 px; what stands beside it is 16 px and lighter, on its line with a gap where the row is wide
//      enough and under it where it is not; nothing covers Clear or Next turn.
//   2. The ⓘ of Familiar ground stands straight after its words and before the switch, 44 px, 8 px clear of the switch,
//      which is as high as Players' view's own and ends where that one ends; the ⓘ opens a pop-up that says what the
//      switch does; the switch gives the feet of the faster pace.
//   3. Nobody has a speed: the foot says what is missing. A rate in the pack's own long words wraps inside the foot. 999 ft
//      show as they are; so does a turn whose feet are all walked.
//   4. The familiar mark can't be read: a line under Familiar ground says so.
//   5. A second tap while the first is still saving says "Still saving…" from the switch (92-8).
//   6. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, light and dark.
// Named pictures go to test-results/layout-screens, to be set beside the approved ones.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { box, dragMarker, openGmMap } from './gmMap.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function pictured(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the feet left on the GM's map (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (name: string) => `2454-${name}-${size.name}-${scheme}`;

      // Purpose 1 (pictures 17 to 20): before a move, during a line, past the turn and at a wall.
      test('the figure in each state, and what stands beside it', async ({ page }) => {
        const sheet = await openGmMap(page, 'wall');
        const feet = sheet.locator('.gm-map__feet');
        const beside = feet.locator('.gm-map__beside');
        await expect(feet).toHaveText('60 of 60 ft left');
        await expect(beside).toHaveCount(0);
        await pictured(page, shot('before-a-move'));
        await dragMarker(page, [[15, 8]]);
        await expect(feet).toHaveText('20 of 60 ft left');
        await pictured(page, shot('during-a-line'));
        await dragMarker(page, [[11, 9], [13, 9], [13, 8], [13, 5]]);
        await expect(feet).toHaveText('20 of 60 ft left Stops at a wall');
        const look = await feet.evaluate((el) => {
          const [figure, small] = [...el.children].map((child) => getComputedStyle(child));
          return [figure!.fontSize, Number(figure!.fontWeight) >= 700, small!.fontSize, Number(small!.fontWeight) < 700];
        });
        expect(look).toEqual(['20px', true, '16px', true]);
        await pictured(page, shot('at-a-wall'));
        await dragMarker(page, [[19, 8]]);
        await expect(feet).toHaveText('0 of 60 ft left 20 ft next turn');
        const [figure, small, all] = [await box(feet.locator('> span').first()), await box(beside), await box(feet)];
        if (small.y < figure.y + figure.height - 4) expect(small.x).toBeGreaterThanOrEqual(figure.x + figure.width + 8);
        else expect(size.name).toBe('phone');
        for (const name of ['Clear', 'Next turn']) {
          const button = await box(sheet.getByRole('button', { name }));
          expect(button.x >= all.x + all.width || button.y >= all.y + all.height - 1 || button.y + button.height <= all.y + 1).toBe(true);
        }
        await pictured(page, shot('past-the-turn'));
      });

      // Purpose 2 (picture 17, 3): the words, their ⓘ, then the switch in line with Players' view's.
      test('Familiar ground: the ⓘ after the words, the switch in line with Players’ view', async ({ page }) => {
        const sheet = await openGmMap(page, 'noplan');
        const row = sheet.locator('.gm-map__familiar');
        const toggle = row.getByRole('switch', { name: 'Familiar ground' });
        const about = row.getByRole('button', { name: 'About Familiar ground' });
        await toggle.scrollIntoViewIfNeeded();
        const [words, info, hit, view] = [await box(row.locator('> span')), await box(about), await box(toggle), await box(sheet.getByRole('switch', { name: 'Players’ view' }))];
        expect(info.x - (words.x + words.width)).toBeGreaterThanOrEqual(-1);
        expect(info.x - (words.x + words.width)).toBeLessThanOrEqual(12);
        expect(hit.x - (info.x + info.width)).toBeGreaterThanOrEqual(8);
        expect(Math.abs(hit.x + hit.width - (view.x + view.width))).toBeLessThanOrEqual(1);
        for (const target of [info, hit]) {
          expect(target.height).toBeGreaterThanOrEqual(44);
          expect(target.width).toBeGreaterThanOrEqual(44);
        }
        await about.click();
        const popUp = page.getByRole('dialog', { name: 'Familiar ground' });
        await expect(popUp).toContainText('it moves at the faster pace this turn: 120 ft a turn. Next turn clears it.');
        // Opened from inside the map's sheet it keeps its own form, a card: on a phone it does not come from the foot.
        const card = await box(popUp);
        expect(card.y + card.height).toBeLessThan(size.height - 8);
        await pictured(page, shot('about-familiar-ground'));
        await popUp.getByRole('button', { name: 'Close' }).click();
        await expect(toggle).toHaveAttribute('aria-checked', 'false');
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.locator('.gm-map__feet')).toHaveText('120 of 120 ft left');
        await pictured(page, shot('familiar-ground-on'));
      });

      // Purpose 3 (picture 21 is the spent turn): no speed, a rate in long words, 999 ft, and a turn whose feet are all walked.
      test('no speed, long words, 999 ft and a spent turn stay inside the foot', async ({ page }) => {
        for (const [state, words] of [
          ['nospeed', 'No speed for anyone in the group. Set a speed on a character.'],
          ['rate', 'as far as the slowest lantern bearer can walk while the others tap each flagstone'],
          ['fast', '999 of 999 ft left'],
          ['spent', '0 of 60 ft left'],
        ] as const) {
          const sheet = await openGmMap(page, state);
          await expect(sheet.locator('.gm-map__feet')).toHaveText(words);
          await expect(sheet.getByRole('button', { name: 'Next turn' })).toBeInViewport({ ratio: 1 });
          const [feet, foot] = [await box(sheet.locator('.gm-map__feet')), await box(sheet.locator('.gm-map__foot'))];
          expect(feet.x + feet.width).toBeLessThanOrEqual(foot.x + foot.width + 1);
          expect(feet.y + feet.height).toBeLessThanOrEqual(foot.y + foot.height + 1);
          await pictured(page, shot(state));
        }
      });

      // Purpose 5 (92-8): a second tap while the first is still saving says so from the switch, not in the middle.
      test('a tap while the mark is still saving says so from the switch', async ({ page }) => {
        const sheet = await openGmMap(page, 'noplan');
        const toggle = sheet.getByRole('switch', { name: 'Familiar ground' });
        await toggle.scrollIntoViewIfNeeded();
        // Two taps with only the page's own redraw between them, so the first is still on its way.
        await toggle.evaluate(async (el: HTMLElement) => {
          el.click();
          await Promise.resolve();
          el.click();
        });
        const tip = page.locator('.button-tip');
        await expect(tip).toHaveText('Still saving…');
        await expect(sheet.locator('.gm-map__feet')).toHaveText('120 of 120 ft left');
        const [card, hit] = [await box(tip), await box(toggle)];
        const gap = Math.max(hit.y - (card.y + card.height), card.y - (hit.y + hit.height));
        expect(gap).toBeGreaterThanOrEqual(-1);
        expect(gap).toBeLessThanOrEqual(24);
        await pictured(page, shot('still-saving'));
      });

      // Purpose 4: the turn's mark can't be read: a line under Familiar ground says so, and the row above keeps its place.
      test('the familiar mark that did not load is told under its row', async ({ page }) => {
        const sheet = await openGmMap(page, 'unread');
        const note = sheet.getByText("The familiar mark didn't load.");
        await note.scrollIntoViewIfNeeded();
        const [row, line] = [await box(sheet.locator('.gm-map__familiar')), await box(note)];
        expect(line.y).toBeGreaterThanOrEqual(row.y + row.height - 1);
        expect(Math.abs(line.x - row.x)).toBeLessThanOrEqual(1);
        await pictured(page, shot('mark-not-read'));
      });
    });
  }
}
