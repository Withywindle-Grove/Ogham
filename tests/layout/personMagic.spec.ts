// A magic item that a person at a place carries (page 97, 97-G29 and 97-G31), on the layout page's invented jetty
// (`&bookRows=1|long&heldMagic=1|messy`; src/testing/bookPlaces.ts), in a real browser at 1180 × 820, 1440 × 900 and
// 375 × 812, light and dark. In plain words:
//   * its words on the person's sheet open its own sheet: its real name and three properties, each with an eye of 44 px or
//     more in one column, then Give, the one accent, and no Destroy;
//   * with two properties shown, the spark stands before its name;
//   * a long name and twelve properties: the ✕ and Give stay in view, and the last eye is reached by scrolling;
//   * at a place read ahead the same rows with no eyes, and eyes that can't be read say so with Try again (#2191);
//   * nothing scrolls sideways, no tap target is under 44 px, no text under 14 px, and axe finds no serious problem.
// Pictures: test-results/layout-screens/97-G29-person-carries-… and 97-G31-person-magic-…, to stand beside the frames.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const LONG_NAME = 'Bartholomew Underhill of the Nine Drowned Tides and the Long Sedge Causeway';

async function openPerson(page: Page, words: '1' | 'long', magic: '1' | 'messy', name: string, more = '') {
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&coin=1&bookRows=${words}&heldMagic=${magic}${more}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (words === 'long') await page.getByRole('button', { name: /^Under the seaward half/ }).click();
  await page.getByRole('button', { name: `Open ${name}`, exact: true }).click();
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet.getByRole('button', { name: /^Give Green glass dagger/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return sheet;
}

async function drawn(page: Page, name: string) {
  await waitForSettled(page, name);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const [width, height] of [[1180, 820], [1440, 900], [375, 812]] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a person's magic item (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: from the person's sheet to the item's, as 97-G31 draws it, with Give alone at its foot.
      test('its rows, each with its eye, and Give', async ({ page }) => {
        const person = await openPerson(page, '1', '1', 'Odo Marsh');
        await drawn(page, `97-G29-person-carries-${width}-${scheme}`);
        await person.getByRole('button', { name: /^Green glass dagger/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Tideglass dagger' });
        await expect(sheet.getByRole('switch')).toHaveCount(4);
        await expect(sheet.locator('.spark')).toHaveCount(0);
        for (const lead of ['Keen', 'Gill-breath']) {
          await sheet.getByRole('switch', { name: `Show players: ${lead}` }).click();
          await expect(sheet.getByRole('switch', { name: `Show players: ${lead}` })).toHaveAttribute('aria-checked', 'true');
        }
        await expect(sheet.locator('.spark')).toHaveCount(1);
        await expect(sheet.locator('.dialog__actions button')).toHaveText(['Give']);
        await expect(sheet.locator('.button-primary')).toHaveText('Give');
        const eyes = await sheet.getByRole('switch').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((b) => ({ x: Math.round(b.x), least: Math.min(b.width, b.height) })));
        expect(new Set(eyes.map((e) => e.x)).size).toBe(1);
        expect(Math.min(...eyes.map((e) => e.least))).toBeGreaterThanOrEqual(43.5);
        await drawn(page, `97-G31-person-magic-${width}-${scheme}`);
      });

      // Purpose (#2191): with the party at the breakwater, the jetty is read ahead: the same sheet, its rows with no eyes.
      test('at a place read ahead, its rows with no eyes', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&kinds=p2p&areas=1&map=added&party=six&caller=1&check=none&bookRows=1&heldMagic=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        const readAhead = async (name: string) => {
          await page.getByRole('navigation', { name: 'Where it sits' }).getByRole('button', { name: 'The Drowned Harbour' }).click();
          await page.getByRole('dialog', { name: 'The Drowned Harbour: Locations' }).getByRole('button', { name }).click();
        };
        await readAhead('3 The breakwater');
        await page.getByRole('button', { name: 'Relocate party' }).click();
        await page.getByRole('dialog', { name: 'Turns of travel' }).getByRole('button', { name: 'Relocate party' }).click();
        await expect(page.getByRole('button', { name: 'Relocate party' })).toHaveCount(0);
        await readAhead('1 The jetty');
        await expect(page.getByRole('button', { name: 'Back to the Scene' })).toBeVisible();
        await page.getByRole('button', { name: 'Open Odo Marsh', exact: true }).click();
        await page.getByRole('dialog', { name: 'Odo Marsh' }).getByRole('button', { name: /^Green glass dagger/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Tideglass dagger' });
        await expect(sheet.getByText('Until shown, players see')).toBeVisible();
        await expect(sheet.getByRole('switch')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        await drawn(page, `2191-person-magic-read-ahead-${width}-${scheme}`);
        await sheet.getByRole('button', { name: 'Give', exact: true }).click();
        await expect(page.getByText("The party isn't here", { exact: false }).first()).toBeVisible();
        // The words of every refusal while reading ahead (#2388).
        await expect(page.getByText('Do this once the party arrives.')).toBeVisible();
        await drawn(page, `2388-refused-read-ahead-${width}-${scheme}`);
      });

      // Purpose (#2191): eyes that can't be told say so in one row with Try again, and the item's own rows stay.
      test('its eyes unread, a row says so with Try again', async ({ page }) => {
        const person = await openPerson(page, '1', '1', 'Odo Marsh', '&eyes=unread');
        await person.getByRole('button', { name: /^Green glass dagger/ }).click();
        const sheet = page.getByRole('dialog', { name: 'Tideglass dagger' });
        await expect(sheet.getByText('Couldn’t read what the players were shown.')).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Try again' })).toBeVisible();
        await expect(sheet.getByRole('switch')).toHaveCount(0);
        await drawn(page, `2191-person-magic-unread-${width}-${scheme}`);
      });

      // Purpose: a long name and twelve properties push neither the ✕ nor Give off the screen.
      test('a long name and many rows', async ({ page }) => {
        const person = await openPerson(page, 'long', 'messy', LONG_NAME);
        await person.getByRole('button', { name: /^Green glass dagger/ }).click();
        const sheet = page.getByRole('dialog', { name: /^Tideglass of the Nine/ });
        await expect(sheet.getByRole('switch')).toHaveCount(13);
        await drawn(page, `person-magic-messy-${width}-${scheme}`);
        const last = sheet.getByRole('switch', { name: 'Show players: Rune 9' });
        await last.scrollIntoViewIfNeeded();
        await expect(last).toBeInViewport({ ratio: 1 });
        await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport({ ratio: 1 });
        await expect(sheet.getByRole('button', { name: 'Give', exact: true })).toBeInViewport({ ratio: 1 });
      });
    });
  }
}
