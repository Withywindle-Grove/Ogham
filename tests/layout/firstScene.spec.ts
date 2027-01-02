// A new campaign's first Scene (#2381; first-scene-standard-look-2.png, approved by Francis 2026-12-28), in a real browser.
// Test pictures: test-results/layout-screens/first-scene-<width>-<scheme>.png. Purposes, in plain words:
//   Until the party has set out once the GM's Scene asks where and when; the old parts are gone; no part overlaps, nothing
//   scrolls sideways, and axe finds no serious problem. On a tablet the questions stand beside Start.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const LONG_PLACE = 'The drowned bell tower beyond the long lantern-lit causeway';

// The states the review of PR 2451 (finding 3) asked for, each on the app's own page. Light only: the dark theme of the
// same parts is checked in the tests under these.
for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }, { width: 320, height: 640 }]) {
  test.describe(`a new campaign's first Scene, its other states (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light', reducedMotion: 'reduce' });
    const shoot = async (page: Page, name: string) => {
      await page.evaluate(() => document.fonts.ready);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/first-scene-${name}-${size.width}.png` });
    };

    // Purpose: a GM alone in the campaign finds the way from Players to the Scene; the picked place, a long one, fits the
    // tile.
    test('Players leads to the Scene; a long place picked', async ({ page }) => {
      await page.goto('/layout.html?as=gm&date=1&first=1');
      await page.getByRole('button', { name: /The Reckoning Mere/ }).first().click();
      await openTab(page, 'Players');
      await expect(page.getByRole('button', { name: 'Go to the Scene ›' })).toBeVisible();
      await shoot(page, 'from-players');
      await page.getByRole('button', { name: 'Go to the Scene ›' }).click();
      const card = page.getByRole('region', { name: 'Start the campaign' });
      await card.getByRole('button', { name: 'Where: Pick a Location' }).click();
      const picker = page.getByRole('dialog', { name: /Where\?$/ });
      await expect(picker.getByRole('button', { name: 'New place' })).toBeVisible();
      await shoot(page, 'where');
      await picker.getByRole('button', { name: 'New place' }).click();
      await picker.getByRole('textbox', { name: "A place that isn't listed" }).fill(LONG_PLACE);
      await picker.getByRole('button', { name: 'Set place' }).click();
      await expect(card.getByRole('button', { name: `Where: ${LONG_PLACE}` })).toBeVisible();
      await shoot(page, 'picked');
    });

    // Purpose: with no place picked the session starts alone, and the two questions stay on the page.
    test('the questions while a session runs', async ({ page }) => {
      await page.goto('/layout.html?as=gm&date=1&first=1');
      await page.getByRole('button', { name: /The Reckoning Mere/ }).first().click();
      await page.getByRole('button', { name: 'Start session' }).click();
      await expect(page.getByRole('button', { name: 'Start session' })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Where: Pick a Location' })).toBeVisible();
      await shoot(page, 'running');
    });

    // Purpose: with no calendar, When? asks the time alone.
    test('the time alone, with no calendar', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await page.getByRole('button', { name: /^When: / }).click();
      const sheet = page.getByRole('dialog').last();
      await expect(sheet.getByLabel('Hour', { exact: true })).toBeVisible();
      await expect(sheet.getByLabel('Day', { exact: true })).toHaveCount(0);
      await shoot(page, 'time');
    });

    // Purpose: + on the month's last day says why it stays, in a note that fits the screen.
    test("the day's limit says why", async ({ page }) => {
      await page.goto('/layout.html?as=gm&date=1&first=1');
      await page.getByRole('button', { name: /The Reckoning Mere/ }).first().click();
      await page.getByRole('button', { name: /^When: / }).click();
      const sheet = page.getByRole('dialog', { name: /Set the date$/ });
      await sheet.getByLabel('Day', { exact: true }).fill('30');
      await sheet.getByRole('button', { name: 'Raise Day' }).click();
      const why = page.getByRole('status').filter({ hasText: 'Frostwane has days 1 to 30' });
      await expect(why).toBeVisible();
      const said = (await why.boundingBox())!;
      expect(said.x).toBeGreaterThanOrEqual(0);
      expect(said.x + said.width).toBeLessThanOrEqual(size.width);
      await shoot(page, 'day-limit');
    });

    // Purpose: a failed read of the places is said on the page, with a way to try again.
    test('the places can’t be read', async ({ page }) => {
      await page.goto('/layout.html?as=gm&date=1&first=1&town=town&startReads=failed');
      await page.getByRole('button', { name: /The Reckoning Mere/ }).first().click();
      const card = page.getByRole('region', { name: 'Start the campaign' });
      await expect(card.getByText(/The places couldn't be read\. Check your connection\./)).toBeVisible();
      await expect(card.getByRole('button', { name: 'Try again' })).toBeVisible();
      await shoot(page, 'unread');
    });
  });
}

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`a new campaign's first card (${size.width} px, ${scheme})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      const card = page.getByRole('region', { name: 'Start the campaign' });
      await expect(card.getByRole('heading', { name: 'Where does the campaign start?' })).toBeVisible();
      await expect(card.getByRole('heading', { name: 'When?' })).toBeVisible();
      // Both headings are in the red of the book's label (Francis, 2026-12-29).
      const colors = await card.evaluate((section) => {
        const label = document.createElement('i');
        label.style.color = 'var(--book-label)';
        section.append(label);
        const red = getComputedStyle(label).color;
        label.remove();
        return { red, headings: [...section.querySelectorAll('h2')].map((h) => getComputedStyle(h).color) };
      });
      expect(colors.headings).toEqual([colors.red, colors.red]);
      await expect(page.getByRole('button', { name: 'Table library ›' })).toHaveCount(0);
      await expect(page.getByRole('region', { name: 'Mentors' })).toHaveCount(0);
      if (size.width === 1180) {
        const [left, start] = await Promise.all([card.boundingBox(), page.getByRole('button', { name: 'Start session' }).boundingBox()]);
        expect(left!.x + left!.width).toBeLessThanOrEqual(start!.x);
      } else {
        // Under the tiles, the first heading has a section heading's 24 px above it (std-13).
        const [heading, order] = await Promise.all([
          card.getByRole('heading', { name: 'Where does the campaign start?' }).boundingBox(),
          page.locator('.scene-page__area[data-area="marching"]').boundingBox(),
        ]);
        expect(Math.round(heading!.y - (order!.y + order!.height))).toBe(24);
      }
      await page.evaluate(() => document.fonts.ready);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/first-scene-${size.width}-${scheme}.png` });
    });

    // Purpose (Francis, 2026-12-28, 22:12 UTC): with a calendar, When? sets the date and the time in one sheet, and the
    // row then says both, a long month's name included; the header's day is words only.
    test(`When? sets the date and the time (${size.width} px, ${scheme})`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto('/layout.html?as=gm&date=1&first=1');
      await page.getByRole('button', { name: /The Reckoning Mere/ }).first().click();
      await page.getByRole('button', { name: 'When: Day 1. Set the date and the time of day' }).click();
      const sheet = page.getByRole('dialog', { name: /Set the date$/ });
      await sheet.getByLabel('Day', { exact: true }).fill('14');
      await sheet.getByRole('button', { name: /^Month: / }).click();
      await page.getByRole('dialog', { name: /Month$/ }).getByText(/^The month of the long/).click();
      // The long month wraps in its tile, and each small name stands as near over its own control as the others do.
      const gaps = await sheet.evaluate((card) => {
        const box = (selector: string) => [...card.querySelectorAll(selector)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0);
        const names = box('.small-name');
        return box('.typed-stepper, .set-date__month').map((control) => {
          const name = names.filter((n) => n.bottom <= control.top && Math.abs(n.left - control.left) <= 1).sort((a, b) => b.bottom - a.bottom)[0];
          return name ? Math.round(control.top - name.bottom) : null;
        });
      });
      expect(gaps).toEqual([8, 8, 8, 8]);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/first-scene-date-${size.width}-${scheme}.png` });
      await sheet.getByRole('button', { name: 'Set the date' }).click();
      await expect(page.getByRole('button', { name: /^When: Day 1, 14 The month of the long .*\. Starts at 06:00$/ })).toBeVisible();
      await expect(page.getByRole('button', { name: /^Day 1/ })).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/first-scene-when-${size.width}-${scheme}.png` });
    });
  }
}
