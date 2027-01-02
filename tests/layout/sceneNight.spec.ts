// A night's rest in the Scene (scene-build SB26, #1805; page 97, 97-P45, 97-P46 and 97-G95 to 97-G99, approved
// 2026-12-22; the phone's 97-Q25 and 97-H45 to 97-H48 by Claude), in a real browser on the layout page's invented
// causeway at nine in the evening (`&night=…`), at 1180, 1024, 820, 1440 and 375 px, light and dark. In plain words:
//   * the Rest sheet: two raised tiles of one size on the ✕'s line, the chosen one with the wash and the thin edge and no
//     glow, the setting's rule and its page under them, and one accent button across the sheet; the asked length has who
//     asks on it;
//   * the GM's own sheet at noon (#2424, approved 2026-12-28): "Rest until", bold, at the left and − and + at the right,
//     over the button; each limit and each tap that a sleeping group holds says why;
//   * the GM's tile: Encounter and Quiet night, one size, on one line; the place's check under them;
//   * who slept well: a circle each, a tap of 44 px or more, and Morning across the tile;
//   * each effect "until rest" of a bad sleeper that the book leaves open (#2425, #2462): the book's words, and Ends and
//     Stays with nothing picked;
//   * who stood watch (#2426): a circle for each caster, off, under who slept well, in one size, and the setting's rule;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its picture, to stand beside its frame.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { expectTab, openTab } from './playerTabs.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;
/** A token's colour in this scheme. */
const colour = (page: Page, token: string) =>
  page.evaluate((name) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${name})`;
    const { color } = getComputedStyle(probe);
    probe.remove();
    return color;
  }, token);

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
async function lengthsFit(page: Page, sheet: Locator, chosen: 'One turn' | 'Sleep', button: string) {
  const [turn, night] = [sheet.locator('.rest-length').filter({ hasText: 'One turn' }), sheet.locator('.rest-length').filter({ hasText: 'Sleep' })];
  await sideBySide(sheet, turn, night);
  // The picked look (std-16): the wash and the thin edge; the other tile is raised, with neither.
  const [picked, other] = chosen === 'One turn' ? [turn, night] : [night, turn];
  await expect(picked).toHaveCSS('background-color', await colour(page, '--selected'));
  await expect(picked).toHaveCSS('border-top-color', await colour(page, '--selected-edge'));
  await expect(picked).toHaveCSS('box-shadow', /^\S.* 0px 0px 0px 1px inset$/);
  await expect(other).toHaveCSS('background-color', await colour(page, '--tile-fill'));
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
        await sheet.getByText('Sleep', { exact: true }).click();
        await expect(sheet.getByText('8 hours')).toBeVisible();
        await expect(sheet.getByText('Rest until')).toHaveCount(0);
        await expect(sheet.getByText(/^A night’s rest\. A night in the reeds is eight hours of sleep/)).toBeVisible();
        await expect(sheet.getByText('Causeway Rules, page 15')).toBeVisible();
        await lengthsFit(page, sheet, 'Sleep', 'Suggest to the GM');
        await checked(page, `97-P45-sleep-${at}`, '[role="dialog"]');
      });

      // Purpose (SB16, SB26; no frame draws it): the caller's sheet opens on the length asked for, with who asks on it, inside the tile.
      test('the caller’s sheet, asked by a player', async ({ page }) => {
        await open(page, 'player', 'asked');
        await page.getByRole('group', { name: 'Tamsin: “Let’s sleep.”' }).getByRole('button').first().click();
        const sheet = page.getByRole('dialog', { name: 'Rest', exact: true });
        await lengthsFit(page, sheet, 'Sleep', 'Suggest to the GM');
        const night = sheet.locator('.rest-length').filter({ hasText: 'Sleep' });
        const [tile, circle] = [await box(night), await box(night.locator('.portrait'))];
        expect(circle.x + circle.width).toBeLessThan(tile.x + tile.width);
        expect(circle.y).toBeGreaterThan(tile.y);
        await checked(page, `1805-asked-${at}`, '[role="dialog"]');
      });

      // Purpose (#2424): at noon, with a caster, the sleep ends at 21:00. The line stands inside the sheet over the
      // button, its words bold, − and + 44 px or more; at an hour of rest − says why; the tile names the hour; and
      // Next turn and Set place, which wait for the night, look inactive, say nothing by themselves, and answer a tap.
      test('the GM sets the hour a sleep ends', async ({ page }) => {
        await open(page, 'gm', 'noon');
        const sheet = await startNight(page);
        await sheet.getByText('Sleep', { exact: true }).click();
        await expect(sheet.getByText('9 hours')).toBeVisible();
        await lengthsFit(page, sheet, 'Sleep', 'Rest');
        const [words, pill, rest] = [sheet.getByText('Rest until'), sheet.getByRole('group', { name: 'hours of rest' }), sheet.getByRole('button', { name: 'Rest', exact: true })];
        await expect(pill.locator('output')).toHaveText('21:00');
        await expect(words).toHaveCSS('font-weight', '700');
        const [left, right, foot] = [await box(words), await box(pill), await box(rest)];
        expect(left.x + left.width).toBeLessThan(right.x);
        expect(Math.abs(left.x - foot.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(right.x + right.width - (foot.x + foot.width))).toBeLessThanOrEqual(1);
        expect(right.y + right.height).toBeLessThan(foot.y);
        await checked(page, `2424-rest-until-${at}`, '[role="dialog"]');
        const less = sheet.getByRole('button', { name: 'Less hours of rest' });
        for (let tap = 0; tap < 9; tap += 1) await less.click();
        await expect(pill.locator('output')).toHaveText('13:00');
        await expect(page.getByText('1 hour at least.')).toBeVisible();
        await checked(page, `2424-an-hour-at-least-${at}`);
        // The first tap closes the reason and adds its hour too (#2755).
        for (let tap = 0; tap < 8; tap += 1) await sheet.getByRole('button', { name: 'More hours of rest' }).click();
        await expect(pill.locator('output')).toHaveText('21:00');
        await rest.click();
        const tile = page.getByRole('group', { name: 'Party rests until 21:00' });
        await expect(tile).toBeVisible();
        await tile.scrollIntoViewIfNeeded();
        await checked(page, `2424-notice-${at}`);
        // The bottom row holds both since #2357: Rules, Next turn and the way on (here Set place).
        const inactive = [page.getByRole('button', { name: 'Next turn' }), page.getByRole('button', { name: 'Set place' })];
        // Its icon loses the amber of time with the rest of its look (#2455).
        await expect(inactive[0]!.locator('svg').first()).toHaveCSS('color', await colour(page, '--muted'));
        for (const one of inactive) {
          await expect(one).toHaveAttribute('aria-disabled', 'true');
          await expect(one).toHaveAccessibleDescription('End the night first.');
          await expect(one).toHaveCSS('box-shadow', 'none');
        }
        await expect(page.locator('.button-tip')).toHaveCount(0);
        await checked(page, `2424-inactive-${at}`);
        // Playwright waits for `aria-disabled` to go before a click; a finger does not.
        await inactive[0]!.click({ force: true });
        await expect(page.getByText('End the night first.').filter({ visible: true })).toHaveCount(1);
        await checked(page, `2424-held-${at}`);
      });

      // Purpose (#2424): the sleeping group can't be changed before its hour; on the awake group's page the two
      // pop-ups that name the sleepers say when their night ends.
      test('the sleepers are named with their hour', async ({ page }) => {
        await open(page, 'gm', 'split');
        const groups = page.getByRole('group', { name: 'Group in focus' });
        await groups.getByRole('button', { name: /Group 2/ }).click();
        const sheet = await startNight(page);
        await sheet.getByText('Sleep', { exact: true }).click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        await expect(page.getByRole('group', { name: 'Group 2 rests until 05:00' })).toBeVisible();
        // Playwright waits for `aria-disabled` to go before a click; a finger does not (#2466). A forced click does not
        // look what lies over the place, so the button first comes clear of a phone's tab bar.
        const change = page.getByRole('button', { name: 'Change groups' });
        await change.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await change.click({ force: true });
        await expect(page.getByText('End the night first.').filter({ visible: true })).toHaveCount(1);
        await checked(page, `2424-change-groups-${at}`);
        await page.keyboard.press('Escape');
        await groups.getByRole('button', { name: /Group 1/ }).click();
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: /^End expedition/ }).click({ force: true });
        await expect(page.getByText('Group 2 rests until 05:00. End the night there first, or put it away.')).toBeVisible();
        await checked(page, `2424-others-${at}`);
        // Escape closes the words.
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: /^Camp/ }).click();
        await expect(page.getByText('Group 2 rests until 05:00, so it makes no camp.')).toBeVisible();
        await checked(page, `2424-no-camp-${at}`);
      });

      // Purpose (#2466; drawing approved 2026-12-29): in the ⋯ menu of a sleeping group the four held rows have muted
      // words and a grey icon at 45 %, with no fill and no edge; every row keeps its height and the others their colours;
      // a tap says why.
      test('the menu’s rows that the night holds look inactive', async ({ page }) => {
        await open(page, 'gm', '1');
        const sheet = await startNight(page);
        await sheet.getByText('Sleep', { exact: true }).click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        await expect(page.getByRole('group', { name: 'Party rests until 05:00' })).toBeVisible();
        await page.getByRole('button', { name: 'Time options' }).click();
        const panel = page.locator('.more-menu__panel');
        const rows = await allOf(panel.getByRole('button'), { atLeast: 8 });
        const [muted, ink] = [await colour(page, '--muted'), await colour(page, '--ink')];
        // The colours of meaning (std-37, #2455): people plum, time amber, the land coral, End session muted.
        const [people, time, land] = [await colour(page, '--sky-plum'), await colour(page, '--sky-amber'), await colour(page, '--sky-coral')];
        const meant: [RegExp, string][] = [
          [/^End session/, muted],
          [/^(Grant XP|Hooks and rumours)/, people],
          [/^(Advance time|Timers)/, time],
          [/^Exploration/, land],
        ];
        const held: string[] = [];
        for (const row of rows) {
          const off = (await row.getAttribute('aria-disabled')) === 'true';
          if (off) {
            held.push((await row.innerText()).trim());
            await expect(row).toHaveAccessibleDescription('End the night first.');
            await expect(row).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
            await expect(row).toHaveCSS('border-top-width', '0px');
          }
          await expect(row).toHaveCSS('color', off ? muted : ink);
          const words = (await row.innerText()).trim();
          await expect(row.locator('.more-menu__symbol'), words).toHaveCSS('color', off ? muted : (meant.find(([row]) => row.test(words))?.[1] ?? `no colour named for ${words}`));
          await expect(row.locator('.more-menu__symbol')).toHaveCSS('opacity', off ? '0.45' : '1');
          expect((await box(row)).height).toBeGreaterThanOrEqual(44);
        }
        expect(held).toEqual(['End expedition', 'Rest', 'Camp', 'Split party']);
        await checked(page, `2466-menu-${at}`);
        await panel.screenshot({ path: `test-results/layout-screens/2466-menu-close-${at}.png` });
        await panel.getByRole('button', { name: 'Rest', exact: true }).click({ force: true });
        await expect(page.getByRole('dialog', { name: 'End the night first.' })).toBeVisible();
        await checked(page, `2466-menu-says-why-${at}`);
      });

      // Purpose (#2466; drawing approved 2026-12-29): the group buttons of a sleeping group, the two side by side and Change
      // groups alone, are flat with a thin edge, light muted words and the icon at 45 %; the two keep one size.
      for (const [flag, names] of [
        ['split', ['Change groups', 'Join up']],
        ['apart', ['Change groups']],
      ] as const) {
        test(`the group buttons look inactive (${flag})`, async ({ page }) => {
          await open(page, 'gm', flag);
          const sheet = await startNight(page);
          await sheet.getByText('Sleep', { exact: true }).click();
          await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
          await expect(page.getByRole('group', { name: 'Group 1 rests until 05:00' })).toBeVisible();
          const row = page.locator('.groups__actions');
          await expect(row.getByRole('button')).toHaveText(names.map((name) => new RegExp(`^${name}`)));
          for (const name of names) {
            const button = row.getByRole('button', { name, exact: true });
            await expect(button).toHaveAttribute('aria-disabled', 'true');
            await expect(button).toHaveAccessibleDescription('End the night first.');
            await expect(button).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
            await expect(button).toHaveCSS('box-shadow', 'none');
            await expect(button).toHaveCSS('border-top-color', await colour(page, '--rule'));
            await expect(button).toHaveCSS('color', await colour(page, '--muted'));
            await expect(button).toHaveCSS('font-weight', '400');
            await expect(button.locator('svg')).toHaveCSS('opacity', '0.45');
            expect((await box(button)).height).toBeGreaterThanOrEqual(44);
          }
          if (names.length === 2) {
            const [change, join] = [row.getByRole('button', { name: 'Change groups' }), row.getByRole('button', { name: 'Join up' })];
            // On a phone the two stand one over the other, as while the group is awake.
            if (width !== 375) await sideBySide(row, change, join);
            else expect([(await box(change)).width, (await box(change)).height]).toEqual([(await box(join)).width, (await box(join)).height]);
          }
          await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await checked(page, `2466-groups-${flag}-${at}`);
          await row.screenshot({ path: `test-results/layout-screens/2466-groups-${flag}-close-${at}.png` });
        });
      }

      // Purpose (97-G98, 97-G95, 97-H45): the GM's own sheet, then the tile of the night: the clock stands still, and Next
      // turn says why it waits.
      test('the GM starts a night', async ({ page }) => {
        await open(page, 'gm', '1');
        const sheet = await startNight(page);
        await lengthsFit(page, sheet, 'One turn', 'Rest');
        await expect(sheet.getByText(/^Next\. In \d+ turns?\.$/)).toBeVisible();
        await checked(page, `97-G98-gm-rest-${at}`, '[role="dialog"]');
        await sheet.getByText('Sleep', { exact: true }).click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        const tile = page.getByRole('group', { name: 'Party rests until 05:00' });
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
        await sheet.getByText('Sleep', { exact: true }).click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        await page.getByRole('group', { name: 'Party rests until 05:00' }).getByRole('button', { name: 'Encounter' }).click();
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

      // Purpose (#2425; drawing approved 2026-12-28): under the two lines stands a row for each open effect of each bad
      // sleeper, with nothing picked: the words at the left and Ends and Stays at the right, on a phone under the
      // words. A picked circle has the wash and the 2 px edge and no glow. Morning with a row unanswered says why.
      test('the effects of those who slept badly', async ({ page }) => {
        await open(page, 'gm', 'effects');
        const sheet = await startNight(page);
        await sheet.getByText('Sleep', { exact: true }).click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        await page.getByRole('group', { name: 'Party rests until 05:00' }).getByRole('button', { name: 'Encounter' }).click();
        await page.getByRole('dialog').last().getByRole('button', { name: /^Close/ }).click();
        const tile = page.getByRole('group', { name: 'The night is broken' });
        await tile.getByRole('button', { name: 'Moss' }).click();
        const picked = tile.getByRole('button', { name: 'Moss', pressed: true });
        await expect(picked).toHaveCSS('background-color', await colour(page, '--selected'));
        await expect(picked).toHaveCSS('border-top-color', await colour(page, '--selected-edge'));
        await expect(picked).toHaveCSS('box-shadow', /^\S.* 0px 0px 0px 1px inset$/);
        await expect(tile.locator('.night__lines p').last()).toHaveText(/Weary, slow and sore, until a good night’s rest\.$/);
        // Purpose (#2462; drawing approved 2026-12-29): the effect the book ends has no row; each other one has the book's
        // words, or the GM's note, small under its name, and the choice stands level with the name. The title is red, 24 px,
        // the moon amber, and under Morning is as much room as at its sides.
        const rows = await allOf(tile.locator('.night__effect'), { atLeast: 2 });
        expect(rows).toHaveLength(2);
        await expect(tile.locator('.night__effect-words')).toHaveText(['The sight stays until the traveler rests.', 'From the shrine keeper.']);
        await expect(tile.getByText('until the traveler rests', { exact: true })).toHaveCSS('font-weight', '700');
        const title = tile.locator('.notice-tile__title');
        await expect(title).toHaveCSS('color', await colour(page, '--book-label'));
        await expect(title).toHaveCSS('font-size', '24px');
        await expect(tile.locator('.notice-mark').first()).toHaveCSS('color', await colour(page, '--sky-amber'));
        const [paper, morning] = [await box(tile), await box(tile.getByRole('button', { name: 'Morning' }))];
        const [under, beside] = [paper.y + paper.height - morning.y - morning.height, paper.x + paper.width - morning.x - morning.width];
        expect(Math.abs(under - beside)).toBeLessThanOrEqual(1);
        expect(Math.round(under)).toBeGreaterThanOrEqual(width === 375 ? 16 : 24);
        const edge = await box(tile.locator('.night'));
        for (const row of rows) {
          const name = await box(row.locator('.night__effect-name'));
          const [words, choice] = [await box(row.locator('.night__effect-words')), await box(row.locator('.button-row'))];
          expect(words.y).toBeGreaterThanOrEqual(name.y + name.height);
          if (width !== 375) expect(Math.abs(choice.y - name.y)).toBeLessThanOrEqual(1);
          if (width === 375) {
            expect(choice.y).toBeGreaterThanOrEqual(words.y + words.height);
            expect(Math.abs(choice.x - words.x)).toBeLessThanOrEqual(1);
          } else {
            expect(words.x + words.width).toBeLessThanOrEqual(choice.x);
            expect(Math.abs(choice.x + choice.width - (edge.x + edge.width))).toBeLessThanOrEqual(1);
          }
          await expect(row.locator('[aria-pressed="true"]')).toHaveCount(0);
        }
        await tile.scrollIntoViewIfNeeded();
        await checked(page, `2425-until-rest-${at}`);
        await tile.screenshot({ path: `test-results/layout-screens/2462-notice-${at}.png` });
        await tile.getByRole('group', { name: 'Tamsin, Heron’s sight' }).getByRole('button', { name: 'Stays' }).click();
        await tile.getByRole('button', { name: 'Morning' }).click();
        await expect(page.getByText('Say for each effect if it ends or stays.')).toBeVisible();
        await checked(page, `2425-unanswered-${at}`);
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
          await sheet.getByText('Sleep', { exact: true }).click();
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

      // Purpose (#2426, approved 2026-12-28): under "Who slept well?" the two casters alone have a circle for the watch, off,
      // with its question at the same left and its circles at the same right edge as the row above; a tap gives the picked
      // look; the setting's rule is the last line, over Morning.
      test('who of the casters stood watch', async ({ page }) => {
        await open(page, 'gm', 'watch');
        const sheet = await startNight(page);
        await sheet.getByText('Sleep', { exact: true }).click();
        await sheet.getByRole('button', { name: 'Rest', exact: true }).click();
        await page.getByRole('button', { name: 'Quiet night' }).click();
        const tile = page.getByRole('group', { name: 'A quiet night' });
        const [slept, watch] = [tile.getByRole('group', { name: 'Who slept well?' }), tile.getByRole('group', { name: 'Who stood watch?' })];
        await expect(slept.getByRole('button')).toHaveCount(4);
        const circles = await allOf(watch.getByRole('button'), { atLeast: 2 });
        expect(await Promise.all(circles.map((c) => c.getAttribute('aria-label')))).toEqual(['Tamsin', 'Briar']);
        await expect(watch.locator('[aria-pressed="true"]')).toHaveCount(0);
        const tamsin = watch.getByRole('button', { name: 'Tamsin' });
        await tamsin.click();
        await expect(tamsin).toHaveAttribute('aria-pressed', 'true');
        await expect(tamsin).toHaveCSS('background-color', await colour(page, '--selected'));
        await expect(tamsin).toHaveCSS('border-top-color', await colour(page, '--selected-edge'));
        const [first, second, circle, above] = [await box(tile.getByText('Who slept well?')), await box(tile.getByText('Who stood watch?')), await box(tamsin), await box(slept.getByRole('button').first())];
        expect(Math.abs(first.x - second.x)).toBeLessThanOrEqual(1);
        expect(second.y).toBeGreaterThan(above.y + above.height);
        expect([Math.round(circle.width), Math.round(circle.height)]).toEqual([Math.round(above.width), Math.round(above.height)]);
        const [upper, lower] = [await box(slept.getByRole('button').last()), await box(watch.getByRole('button').last())];
        if (width !== 375) expect(Math.abs(upper.x + upper.width - (lower.x + lower.width))).toBeLessThanOrEqual(1);
        const rule = tile.locator('.night__lines p').last();
        await expect(rule).toHaveText('Slept badly or stood watch. Roll 1d8 for each spell you cast. On a 1 it fizzles.');
        expect((await box(rule)).y).toBeLessThan((await box(tile.getByRole('button', { name: 'Morning' }))).y);
        await tile.scrollIntoViewIfNeeded();
        await checked(page, `2426-watch-${at}`);
        await tile.screenshot({ path: `test-results/layout-screens/2426-watch-notice-${at}.png` });
      });

      // Purpose (SB16, SB26): with no caller a player's sleep is the GM's line, and its tap starts the night.
      test('the GM’s line starts the night', async ({ page }) => {
        await open(page, 'gm', 'line');
        await expect(page.getByRole('group', { name: 'Party will sleep.' })).toBeVisible();
        await checked(page, `2424-line-${at}`);
        await page.getByRole('button', { name: /Party will sleep\./ }).first().click();
        await expect(page.getByRole('group', { name: 'Party rests until 05:00' })).toBeVisible();
        await expect(page.getByRole('group', { name: 'Party will sleep.' })).toHaveCount(0);
        await checked(page, `1805-from-a-line-${at}`);
      });
    });
  }
}
