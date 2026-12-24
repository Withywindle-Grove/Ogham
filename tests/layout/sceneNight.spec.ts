// A night's rest in the Scene (scene-build SB26, #1805; page 97, 97-P45, 97-P46 and 97-G95 to 97-G99, approved
// 2026-12-22; the phone's 97-Q25 and 97-H45 to 97-H48 by Claude), in a real browser on the layout page's invented
// causeway at nine in the evening (`&night=…`), at 1180, 1024, 820, 1440 and 375 px, light and dark. In plain words:
//   * the Rest sheet: two choices of one size on the ✕'s line, the chosen one with the accent's edge, the setting's rule
//     and its page under them, and one accent button across the sheet; the asked length has who asks on it;
//   * the GM's tile: Encounter and Quiet night, one size, on one line; the place's check under them;
//   * who slept well: a circle each, a tap of 44 px or more, and Morning across the tile;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture, to stand beside its frame.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { expectTab, openTab } from './playerTabs.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;
const accent = (page: Page) =>
  page.evaluate(() => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = 'var(--accent)';
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  });

async function open(page: Page, as: 'gm' | 'player', night: string) {
  await page.goto(`/layout.html?as=${as}&night=${night}`);
  await page.getByRole('button', { name: /The Weary Causeway/ }).click();
  if (as === 'gm') await expectTab(page, 'Scene');
  else await openTab(page, 'Scene');
}

/** The phone's own frames: a picture there has its frame's name. */
const ON_A_PHONE: Record<string, string> = { '97-P45': '97-Q25', '97-G95': '97-H45', '97-G96': '97-H46', '97-G97': '97-H47', '97-G99': '97-H48' };

async function checked(page: Page, picture: string, within?: string) {
  const name = picture.includes('-375-') ? picture.replace(/^97-[A-Z]\d+/, (frame) => ON_A_PHONE[frame] ?? frame) : picture;
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the night');
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, within)).toEqual([]);
}

/** Side by side on one line, one size, whole, and inside what holds them. */
async function sideBySide(holder: Locator, one: Locator, other: Locator) {
  const [edge, left, right] = await Promise.all([box(holder), box(one), box(other)]);
  expect(Math.abs(left.y - right.y)).toBeLessThanOrEqual(1);
  expect(Math.abs(left.width - right.width)).toBeLessThanOrEqual(1);
  expect(Math.abs(left.height - right.height)).toBeLessThanOrEqual(1);
  expect(left.x + left.width).toBeLessThan(right.x);
  expect(left.x).toBeGreaterThanOrEqual(edge.x);
  expect(right.x + right.width).toBeLessThanOrEqual(edge.x + edge.width);
  for (const part of [one, other]) expect(await part.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)).toBe(true);
}

/** A button's words on one line. */
const oneLine = async (button: Locator) => expect(await button.evaluate((el) => {
  const range = document.createRange();
  const words = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!;
  range.selectNode(words);
  return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
})).toBe(1);

/** The sheet's two lengths, the chosen one, and its button across the sheet. */
async function lengthsFit(page: Page, sheet: Locator, chosen: 'One turn' | 'Until morning', button: string) {
  const [turn, night] = [sheet.locator('.rest-length').filter({ hasText: 'One turn' }), sheet.locator('.rest-length').filter({ hasText: 'Until morning' })];
  await sideBySide(sheet, turn, night);
  await expect(chosen === 'One turn' ? turn : night).toHaveCSS('border-top-color', await accent(page));
  await expect(chosen === 'One turn' ? night : turn).not.toHaveCSS('border-top-color', await accent(page));
  const [first, last] = [await box(turn), await box(sheet.getByRole('button', { name: button, exact: true }))];
  expect(Math.abs(first.x - last.x)).toBeLessThanOrEqual(1);
  expect(last.height).toBeGreaterThanOrEqual(56);
  await expect(sheet.locator('.button-primary')).toHaveCount(1);
  // The ✕ is on the choices' line.
  const close = await box(sheet.getByRole('button', { name: 'Close' }));
  expect(close.y).toBeLessThan(first.y + first.height);
  expect(close.y + close.height).toBeGreaterThan(first.y);
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${width}-${scheme}`;
    test.describe(`a night in the Scene (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      const startNight = async (page: Page) => {
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: 'Rest', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Rest', exact: true });
        await expect(sheet).toBeVisible();
        return sheet;
      };

      // Purpose (97-P46, 97-P45, 97-Q25): the player's sheet opens on the shorter rest, with its rule and page; the other length shows its
      // own rule and hours; nothing is sent before the button.
      test('a player’s Rest sheet', async ({ page }) => {
        await open(page, 'player', '1');
        await page.getByRole('button', { name: 'Move on' }).click();
        await page.getByRole('group', { name: 'Move on' }).getByRole('button', { name: 'Rest' }).click();
        const sheet = page.getByRole('dialog', { name: 'Rest', exact: true });
        await expect(sheet.getByText('Sit a turn in every three, or grow weary and slow on the long causeway.')).toBeVisible();
        await expect(sheet.getByText('10 minutes')).toBeVisible();
        await lengthsFit(page, sheet, 'One turn', 'Suggest to the GM');
        await checked(page, `97-P46-one-turn-${at}`, '[role="dialog"]');
        await sheet.getByText('Until morning').click();
        await expect(sheet.getByText('9 hours')).toBeVisible();
        await expect(sheet.getByText(/^A night’s rest\. A night in the reeds is eight hours of sleep/)).toBeVisible();
        await expect(sheet.getByText('Causeway Rules, page 15')).toBeVisible();
        await lengthsFit(page, sheet, 'Until morning', 'Suggest to the GM');
        await checked(page, `97-P45-until-morning-${at}`, '[role="dialog"]');
      });

      // Purpose (SB16, SB26; no frame draws it): the caller's sheet opens on the length asked for, with who asks on it, inside the tile.
      test('the caller’s sheet, asked by a player', async ({ page }) => {
        await open(page, 'player', 'asked');
        await page.getByRole('group', { name: 'Tamsin: “Let’s rest until morning.”' }).getByRole('button').first().click();
        const sheet = page.getByRole('dialog', { name: 'Rest', exact: true });
        await lengthsFit(page, sheet, 'Until morning', 'Suggest to the GM');
        const night = sheet.locator('.rest-length').filter({ hasText: 'Until morning' });
        const [tile, circle] = [await box(night), await box(night.locator('.portrait'))];
        expect(circle.x + circle.width).toBeLessThan(tile.x + tile.width);
        expect(circle.y).toBeGreaterThan(tile.y);
        await checked(page, `1805-asked-${at}`, '[role="dialog"]');
      });

      // Purpose (97-G98, 97-G95, 97-H45): the GM's own sheet, then the tile of the night: the clock stands still, and Next
      // turn says why it waits.
      test('the GM starts a night', async ({ page }) => {
        await open(page, 'gm', '1');
        const sheet = await startNight(page);
        await lengthsFit(page, sheet, 'One turn', 'Rest');
        await expect(sheet.getByText(/^Next\. In \d+ turns?\.$/)).toBeVisible();
        await checked(page, `97-G98-gm-rest-${at}`, '[role="dialog"]');
        await sheet.getByText('Until morning').click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        const tile = page.getByRole('group', { name: 'Party rests until morning' });
        await expect(tile.getByText('Roll 1d6 once for the night. On a 1, something comes.')).toBeVisible();
        await tile.scrollIntoViewIfNeeded();
        await sideBySide(tile, tile.getByRole('button', { name: 'Encounter' }), tile.getByRole('button', { name: 'Quiet night' }));
        await oneLine(tile.getByRole('button', { name: 'Quiet night' }));
        await expect(tile.locator('.button-primary')).toHaveCount(1);
        await expect(page.locator('.toast')).toHaveCount(0);
        await checked(page, `97-G95-night-${at}`);
        await tile.getByRole('button', { name: /rule$/ }).click();
        await expect(page.getByRole('dialog').getByText(/^A night in the reeds/)).toBeVisible();
        await checked(page, `1805-night-rule-${at}`, '[role="dialog"]');
      });

      // Purpose (97-G96, 97-G97, 97-H46, 97-H47): an encounter breaks the night and opens the Encounter sheet; under it the
      // tile asks who slept well, nobody yet; a tap turns a circle on; Morning ends the night.
      test('the night is broken', async ({ page }) => {
        await open(page, 'gm', '1');
        const sheet = await startNight(page);
        await sheet.getByText('Until morning').click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        await page.getByRole('group', { name: 'Party rests until morning' }).getByRole('button', { name: 'Encounter' }).click();
        await page.getByRole('dialog').last().getByRole('button', { name: /^Close/ }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        const tile = page.getByRole('group', { name: 'The night is broken' });
        await expect(tile.locator('.night__circle[aria-pressed="false"]')).toHaveCount(4);
        await tile.scrollIntoViewIfNeeded();
        await checked(page, `97-G96-broken-${at}`);
        await tile.getByRole('button', { name: 'Moss' }).click();
        await expect(tile.getByRole('button', { name: 'Moss', pressed: true })).toBeVisible();
        for (const circle of await allOf(tile.locator('.night__circle'), { atLeast: 4 })) {
          const { width: w, height: h } = await box(circle);
          expect(Math.min(w, h)).toBeGreaterThanOrEqual(44);
        }
        await checked(page, `97-G97-one-slept-${at}`);
        await tile.getByRole('button', { name: 'Morning' }).click();
        await expect(tile).toHaveCount(0);
        await checked(page, `1805-morning-${at}`);
      });

      // Purpose (97-G99, 97-H48; nrs-12): where the setting's sleepers roll, a quiet night asks who failed, with every
      // circle on; ten sleepers, one of a very long name, and long results stay inside the tile.
      for (const { flag, count, badly, picture } of [
        { flag: 'rolls', count: 4, badly: /Weary, slow and sore\.$/, picture: '97-G99-quiet' },
        { flag: 'long', count: 10, badly: /Soaked, cold hands at every lock\.$/, picture: '1805-many-sleepers' },
      ]) {
        test(`a quiet night where ${count} sleepers roll`, async ({ page }) => {
          await open(page, 'gm', flag);
          const sheet = await startNight(page);
          await sheet.getByText('Until morning').click();
          await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
          await page.getByRole('button', { name: 'Quiet night' }).click();
          const tile = page.getByRole('group', { name: 'A quiet night' });
          await expect(tile.locator('.night__circle[aria-pressed="true"]')).toHaveCount(count);
          await expect(tile.locator('.night__lines p').last()).toHaveText(badly);
          await tile.scrollIntoViewIfNeeded();
          const edge = await box(tile);
          for (const circle of await allOf(tile.locator('.night__circle'), { atLeast: count })) {
            const own = await box(circle);
            expect(own.x).toBeGreaterThanOrEqual(edge.x);
            expect(own.x + own.width).toBeLessThanOrEqual(edge.x + edge.width);
          }
          await checked(page, `${picture}-${at}`);
        });
      }

      // Purpose (SB16, SB26): with no caller a player's rest until morning is the GM's line, and its tap starts the night.
      test('the GM’s line starts the night', async ({ page }) => {
        await open(page, 'gm', 'line');
        await page.getByRole('button', { name: /Party will rest until morning\./ }).first().click();
        await expect(page.getByRole('group', { name: 'Party rests until morning' })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Party will rest until morning.' })).toHaveCount(0);
        await checked(page, `1805-from-a-line-${at}`);
      });
    });
  }
}
