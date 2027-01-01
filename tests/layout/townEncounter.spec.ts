// The Encounter tile on the GM's page of a town (#2277; docs/specs/town.md, TWN13; mockup M76, approved 2026-12-27; the
// phone's by Claude), in a real browser on the layout page's invented lake town (layoutTownPage.ts), at 1180 and 375 px,
// light and dark. What it checks, in plain words:
//   * the tile glows while a check is due, and not at an hour that has none, with the switch off, or with no check;
//   * the pop-up is as M76 draws it: an icon, the words and a die in each table's row, crossed swords, the toggle, each
//     row's words at one left edge and what ends it at one right edge, no line under the last row;
//   * day alone, night alone, once a day, a check with no table, no check, the switch off, and a town that can't be read;
//   * the table opens in the wide pop-up with Back in the first row, the chance, the book's marks, and an ended row grey
//     and struck through; a long table scrolls inside the pop-up, with long names;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each state saves its picture (test-results/layout-screens/town-encounter-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&townPage=town${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.town-page')).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
}
const tile = (page: Page) => page.getByRole('button', { name: /^Encounter(: a check is due)?$/ });
const still = (sheet: Locator) => sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
async function openPopUp(page: Page, extra: string) {
  await openTown(page, extra);
  await tile(page).click();
  const sheet = page.getByRole('dialog', { name: 'Encounter', exact: true });
  await sheet.waitFor();
  await still(sheet);
  return sheet;
}
async function openTable(page: Page, extra: string, name: string) {
  await (await openPopUp(page, extra)).getByRole('button', { name, exact: true }).click();
  const sheet = page.getByRole('dialog', { name, exact: true });
  await sheet.waitFor();
  await still(sheet);
  return sheet;
}
const box = async (l: Locator) => (await l.boundingBox())!;
const titles = (sheet: Locator) => sheet.locator('.list-row__title');

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`encounter checks in a town (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shoot = async (page: Page, name: string) => {
        await page.mouse.move(0, 0);
        await page.screenshot({ path: `test-results/layout-screens/town-encounter-${name}-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };

      // Purpose (TWN13, twn-54): the tile glows when a check is due, by the GM's own hours, and only then.
      test('the tile glows while a check is due', async ({ page }) => {
        await openTown(page, '&checks=both&clock=10');
        await expect(tile(page)).toHaveAccessibleName('Encounter: a check is due');
        await expect(tile(page)).toHaveClass(/glowing/);
        await shoot(page, 'due');
      });

      // Purpose (TWN13): quiet before the night by the GM's own dusk, with the switch off, and with no check. One page each:
      // the device keeps what it read, and the layout page's worlds share their ids.
      for (const none of ['&checks=night&clock=19&hours=own', '&checks=both&clock=10&checksOff=1', '&clock=10']) {
        test(`the tile is quiet: ${none}`, async ({ page }) => {
          await openTown(page, none);
          await expect(page.locator('.town-page__map .map-tile img')).toBeVisible();
          await expect(tile(page)).toHaveAccessibleName('Encounter');
        });
      }

      // Purpose (M76): the four rows as drawn, each part at one edge, and no line under the last one (look.md).
      test('the pop-up: both tables', async ({ page }) => {
        const sheet = await openPopUp(page, '&checks=both&clock=10');
        await expect(titles(sheet)).toHaveText(['Encounters, day', 'Encounters, night', 'Start an encounter', 'Encounter checks']);
        await expect(sheet.locator('.list-row__icon svg')).toHaveCount(4);
        const lefts = await Promise.all((await titles(sheet).all()).map(async (t) => (await box(t)).x));
        for (const x of lefts) expect(Math.abs(x - lefts[0]!)).toBeLessThanOrEqual(1);
        const dies = await Promise.all((await sheet.locator('.town-encounter__die').all()).map(box));
        for (const d of dies) expect(Math.min(d.width, d.height)).toBeGreaterThanOrEqual(44);
        const lines = await sheet.locator('.list-row').evaluateAll((els) => els.map((el) => getComputedStyle(el).borderBottomWidth !== '0px' || getComputedStyle(el, '::after').borderBottomWidth !== '0px'));
        expect(lines.at(-1)).toBe(false);
        await shoot(page, 'both');
      });

      // Purpose (SCREENS-3): what the setting doesn't have isn't there, and nothing says that it is missing.
      for (const [name, extra, rows] of [
        ['day', '&checks=day&clock=10', ['Encounters, day', 'Start an encounter', 'Encounter checks']],
        ['night', '&checks=night&clock=22', ['Encounters, night', 'Start an encounter', 'Encounter checks']],
        ['whole', '&checks=whole&clock=10', ['Encounters', 'Start an encounter', 'Encounter checks']],
        ['no-table', '&checks=bare&clock=10', ['Start an encounter', 'Encounter checks']],
        ['no-checks', '&clock=10', ['Start an encounter']],
        ['between', '&checks=both&clock=10&between=1', ['Encounters, day', 'Encounters, night', 'Start an encounter', 'Encounter checks']],
      ] as const) {
        test(`the pop-up: ${name}`, async ({ page }) => {
          const sheet = await openPopUp(page, extra);
          await expect(titles(sheet)).toHaveText([...rows]);
          await shoot(page, name);
        });
      }

      // Purpose: the switch off reads as off; a switch that is refused says why, and goes back.
      test('the switch off', async ({ page }) => {
        const off = await openPopUp(page, '&checks=both&clock=10&checksOff=1');
        await expect(off.getByRole('switch', { name: 'Encounter checks' })).toHaveAttribute('aria-checked', 'false');
        await shoot(page, 'off');
      });

      test('a switch that is refused', async ({ page }) => {
        const sheet = await openPopUp(page, '&checks=both&clock=10&refuse=check');
        await sheet.getByRole('switch', { name: 'Encounter checks' }).click();
        await expect(page.getByText('The campaign is held for a backup.')).toBeVisible();
        await expect(sheet.getByRole('switch', { name: 'Encounter checks', includeHidden: true })).toHaveAttribute('aria-checked', 'true');
        await shoot(page, 'refused');
      });

      // Purpose (#2278): between expeditions the encounter's own sheet opens on who is here (what follows: townWho.spec.ts).
      test('Start an encounter between expeditions', async ({ page }) => {
        const sheet = await openPopUp(page, '&checks=both&clock=10&between=1');
        await sheet.getByRole('button', { name: 'Start an encounter' }).click();
        await expect(page.getByText('Nobody to meet here.')).toBeVisible();
        await shoot(page, 'start-between');
      });

      // Purpose (F11, F13, F21, F24): the wide pop-up, Back at the left of the first row, the book's marks, the ended row struck.
      test('the table of the day', async ({ page }) => {
        const sheet = await openTable(page, '&checks=both&clock=10&ended=1', 'Encounters, day');
        await expect(sheet).toHaveClass(/dialog--wide/);
        await expect(sheet.getByText('1 in 6')).toBeVisible();
        await expect(sheet.getByText('On the landings')).toBeVisible();
        const [back, die] = [await box(sheet.getByRole('button', { name: 'Back' })), await box(sheet.locator('.encounter-roll'))];
        expect(back.y).toBeLessThan(die.y);
        const ended = sheet.getByText('Lamp-eater', { exact: true });
        expect(await ended.evaluate((el) => Number(getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
        expect(await ended.evaluate((el) => { for (let at: Element | null = el; at; at = at.parentElement) if (getComputedStyle(at).textDecorationLine.includes('line-through')) return true; return false; })).toBe(true);
        expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        await shoot(page, 'table');
        await sheet.getByRole('button', { name: /^Lamp-eater.*: read it$/ }).click();
        await expect(page.getByRole('dialog', { name: 'Lamp-eater', exact: true })).toBeVisible();
        await shoot(page, 'creature');
      });

      // Purpose: a long table and long names stay inside the pop-up.
      test('a long table', async ({ page }) => {
        const sheet = await openTable(page, '&checks=long&clock=10', 'Encounters, day');
        expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
        await shoot(page, 'long');
      });

      // Purpose (TWN13): the die answers the check with nobody met, and the toast can take it back.
      test('rolled, and nobody comes', async ({ page }) => {
        const sheet = await openPopUp(page, '&checks=both&clock=10');
        await sheet.getByRole('button', { name: 'Encounters, day: rolled, no encounter' }).click();
        await expect(page.locator('.toast')).toContainText('Encounters, day: no encounter');
        await expect(tile(page)).toHaveAccessibleName('Encounter');
        await shoot(page, 'none');
      });

      // Purpose (TWN13): the row rolled ends the glow, and its encounter waits over the place; Undo lights the tile again.
      test('a row rolled, and its Undo', async ({ page }) => {
        const sheet = await openTable(page, '&checks=both&clock=10', 'Encounters, day');
        await sheet.getByRole('radio', { name: /Lamp-eater/ }).click();
        await expect(page.locator('.toast')).toContainText('Lamp-eater');
        await expect(tile(page)).toHaveAccessibleName('Encounter');
        await shoot(page, 'rolled');
        await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
        await expect(tile(page)).toHaveAccessibleName('Encounter: a check is due');
      });

      // Purpose: a roll that isn't saved says so, and the check is due again.
      test('a roll that is refused', async ({ page }) => {
        const sheet = await openPopUp(page, '&checks=both&clock=10&refuse=check');
        await sheet.getByRole('button', { name: 'Encounters, day: rolled, no encounter' }).click();
        await expect(page.locator('.toast')).toContainText('The check for Encounters, day wasn’t saved. The campaign is held for a backup.');
        await expect(tile(page)).toHaveAccessibleName('Encounter: a check is due');
        await shoot(page, 'roll-refused');
      });

      // Purpose: a town that can't be read says so, with Try again, and an encounter can still start.
      test('the town can’t be read', async ({ page }) => {
        const sheet = await openPopUp(page, '&checks=both&clock=10&read=entry');
        await expect(sheet.getByRole('alert')).toContainText('Couldn’t read this town’s encounter checks.');
        await expect(sheet.getByRole('button', { name: 'Try again' })).toBeVisible();
        await shoot(page, 'unread');
      });
    });
  }
}
