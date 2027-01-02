// Who a spell's effect goes on (specs/magic-tab.md, MGT7, #1005; page 104, frames 104-H1 to H3, approved 2026-12-24;
// the phone's Q22 and Q23 by Claude, 2026-12-24), in the app: layout.html's
// ?as=player&magic=1&embers=divine&magicTab=1&magicPage=one&who=…. At 1440, 1180, 1024, 820 and 375 px, light and dark. Purposes,
// each a plain sentence:
//   1. A Cast on the Magic tab asks who: the people stand in two columns at every width, a marked one keeps its ground
//      and takes the accent's edge, "Warded, 2 turns left" stands under its name, and Cast fills the foot.
//   2. A hireling and the animals come after the characters, their circles dashed.
//   3. Names of 80 letters, a word that cannot break and a time of 999 turns stand whole inside their tiles.
//   4. The spell's own pop-up asks above itself, and with nobody else there the pop-up says so over its Cast.
//   5. The pinned spell on the Player tab opens the same pop-up.
//   6. With larger text at 375 px everything stays inside the pop-up.
//   7. A party that can't be read: the pop-up says so, with Try again and no Cast.
//   8. While the patron's standing can't be read, the pinned Cast says so and asks nobody.
//   9. So does the light ring's Cast of a spell that makes light, in a toast, for its pop-up closes on the tap.
//   Each: 44 px targets, nothing past the screen, and the layout and accessibility checks find nothing.
// Named pictures go to test-results/layout-screens (1005-*), beside the approved frames.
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

const LONG_SPELL = 'The long lantern that shows the drowned road to whoever carries it after dark';

async function open(page: Page, scheme: Scheme, who: string, { tab = 'Magic', larger = false }: { tab?: 'Magic' | 'Player'; larger?: boolean } = {}) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=player&magic=1&embers=divine&magicTab=1&magicPage=one&who=${who}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, tab);
  await page.evaluate(() => document.fonts.ready);
}

/** The pop-up that asks who for this spell, its people read. */
async function asked(page: Page, spell: string): Promise<Locator> {
  const sheet = page.getByRole('dialog', { name: spell, exact: true });
  await expect(sheet.getByRole('button', { name: `Cast ${spell}` })).toBeVisible();
  await waitForSettled(page, 'who it goes on');
  return sheet;
}

const boxOf = async (part: Locator) => (await part.boundingBox())!;
const tilesOf = (sheet: Locator) => sheet.locator('.picked-people__person');
const tileOf = (sheet: Locator, name: string) => tilesOf(sheet).filter({ hasText: name });

/** Two columns of one width; every target 44 px and inside the pop-up; every word whole in its tile; the page's own checks find nothing. */
async function sound(page: Page, sheet: Locator, people: number) {
  await expect(tilesOf(sheet)).toHaveCount(people);
  const edge = await boxOf(sheet);
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 2 })) {
    const box = await boxOf(button);
    const what = await button.evaluate((el) => el.getAttribute('aria-label') ?? el.textContent);
    expect(Math.round(box.width), `${what} is 44 px wide`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.height), `${what} is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(box.x, `${what} starts inside the pop-up`).toBeGreaterThanOrEqual(edge.x - 0.5);
    expect(box.x + box.width, `${what} ends inside the pop-up`).toBeLessThanOrEqual(edge.x + edge.width + 0.5);
  }
  if (people > 1) {
    const [one, two] = [await boxOf(tilesOf(sheet).nth(0)), await boxOf(tilesOf(sheet).nth(1))];
    expect(two.y, 'the first two stand side by side').toBeCloseTo(one.y, 0);
    expect(two.width, 'at one width').toBeCloseTo(one.width, 0);
    expect(two.x - one.x - one.width, '8 px apart').toBeGreaterThanOrEqual(8);
  }
  // Where the words end, by their text's own rects.
  const past = await tilesOf(sheet).evaluateAll((tiles) =>
    tiles.flatMap((tile) => {
      const own = tile.getBoundingClientRect();
      const texts = document.createTreeWalker(tile.querySelector('.picked-people__name')!, NodeFilter.SHOW_TEXT);
      const out: string[] = [];
      for (let node = texts.nextNode(); node; node = texts.nextNode()) {
        if (node.parentElement!.closest('.visually-hidden')) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) if (r.right > own.right + 0.5 || r.bottom > own.bottom + 0.5 || r.left < own.left - 0.5) out.push(node.textContent ?? '');
      }
      return out;
    }),
  );
  expect(past, 'every word ends inside its tile').toEqual([]);
  const [cast, foot] = [await boxOf(sheet.locator('.dialog__actions button')), await boxOf(sheet.locator('.who-goes-on'))];
  expect(cast.width, 'Cast fills the foot').toBeCloseTo(foot.width, 0);
  expect(edge.x + edge.width - cast.x - cast.width, 'as far from the right edge as from the left, under a long name too').toBeCloseTo(cast.x - edge.x, 0);
  expect(cast.height, 'Cast is at least 56 px tall').toBeGreaterThanOrEqual(56);
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'the pop-up does not scroll sideways').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

const look = (tile: Locator) => tile.evaluate((el) => ({ ground: getComputedStyle(el).backgroundColor, edge: getComputedStyle(el).borderTopColor, glow: getComputedStyle(el).boxShadow }));

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.width}-${scheme}`;
    const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1005-${name}-${at}.png`, animations: 'disabled' });

    test.describe(`${size.width} px, ${scheme}`, () => {
      test.use({ viewport: size });

      test(`1. nobody marked, then two (${at})`, async ({ page }) => {
        await open(page, scheme, 'frame');
        await page.getByRole('button', { name: 'Cast Ward of the fen' }).click();
        const sheet = await asked(page, 'Ward of the fen');
        await expect(sheet.locator('.who-goes-on__line')).toHaveText('Warded, 6 turns');
        await expect(sheet.locator('[aria-pressed="true"]')).toHaveCount(0);
        await sound(page, sheet, 6);
        await shot(page, 'H2-nobody');
        const plain = await look(tileOf(sheet, 'Ash'));
        for (const name of ['Ash', 'Fen']) await tileOf(sheet, name).getByRole('button').click();
        await expect(tileOf(sheet, 'Fen').locator('.picked-people__line')).toHaveText('Warded, 2 turns left');
        // The mark's edge eases in: the look is read once it is still.
        await expect.poll(async () => (await look(tileOf(sheet, 'Ash'))).edge).toBe(await sheet.locator('.dialog__actions button').evaluate((el) => getComputedStyle(el).backgroundColor));
        const marked = await look(tileOf(sheet, 'Ash'));
        expect(marked.ground, 'a marked tile keeps its ground').toBe(plain.ground);
        expect(marked.glow, 'a marked tile glows').not.toBe(plain.glow);
        await page.mouse.move(0, 0);
        await sound(page, sheet, 6);
        await shot(page, 'H1-two-marked');
      });

      test(`2. a hireling and the animals (${at})`, async ({ page }) => {
        await open(page, scheme, 'all');
        await page.getByRole('button', { name: 'Cast Ward of the fen' }).click();
        const sheet = await asked(page, 'Ward of the fen');
        await expect(tilesOf(sheet).locator('.picked-people__name')).toHaveText(['Ash', 'Corwin', 'Dell', /^Fen/, 'Tam', 'Wren of the Lantern Wardens', 'Old Hob', 'Bess', 'Mutt']);
        await expect(sheet.locator('.picked-people__person--with')).toHaveCount(3);
        for (const name of ['Wren', 'Mutt']) await tileOf(sheet, name).getByRole('button').click();
        await page.mouse.move(0, 0);
        await sound(page, sheet, 9);
        await shot(page, 'H3-everyone');
      });

      test(`3. long names and 999 (${at})`, async ({ page }) => {
        await open(page, scheme, 'messy');
        await page.getByRole('button', { name: `Cast ${LONG_SPELL}` }).click();
        const sheet = await asked(page, LONG_SPELL);
        await expect(tileOf(sheet, 'Bartholomew').locator('.picked-people__line')).toHaveText(/, 999 turns left$/);
        for (const tile of await allOf(tilesOf(sheet), { atLeast: 6 })) await tile.getByRole('button').click();
        await sound(page, sheet, 6);
        await shot(page, 'messy');
      });

      test(`4. above the spell's own pop-up, nobody else there (${at})`, async ({ page }) => {
        await open(page, scheme, 'alone');
        await page.getByRole('button', { name: /^Ward of the fen, / }).click();
        await page.getByRole('dialog', { name: /^Ward of the fen, / }).getByRole('button', { name: 'Cast Ward of the fen' }).click();
        const sheet = await asked(page, 'Ward of the fen');
        await expect(sheet.getByText('Nobody else is with you.')).toBeVisible();
        await sound(page, sheet, 0);
        const own = await page.evaluate(() => document.elementFromPoint(window.innerWidth / 2, document.querySelector('.dialog__actions button')!.getBoundingClientRect().y + 20)?.closest('[role="dialog"]')?.getAttribute('aria-label') ?? '');
        expect(own.includes('left'), 'the question stands above the spell').toBe(false);
        await shot(page, 'alone-over-spell');
      });

      test(`5. from the pinned spell (${at})`, async ({ page }) => {
        await open(page, scheme, 'frame', { tab: 'Player' });
        await page.getByRole('list', { name: 'Pinned spells' }).getByRole('button', { name: 'Cast Ward of the fen' }).click();
        const sheet = await asked(page, 'Ward of the fen');
        await sound(page, sheet, 6);
        await shot(page, 'pinned');
      });
    });
  }
}

for (const size of SIZES.filter((s) => s.width === 1180 || s.width === 375)) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.width} px, ${scheme}, the party can't be read`, () => {
      test.use({ viewport: size });

      test(`7. it says so, with Try again and no Cast (${size.width}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, 'frame&unread=party');
        await page.getByRole('button', { name: 'Cast Ward of the fen' }).click();
        const sheet = page.getByRole('dialog', { name: 'Ward of the fen', exact: true });
        await expect(sheet.getByRole('alert')).toContainText('The party couldn’t load.');
        await waitForSettled(page, 'who it goes on, not read');
        await expect(sheet.getByRole('button')).toHaveText(['✕', 'Try again']);
        const [edge, again] = [await boxOf(sheet), await boxOf(sheet.getByRole('button', { name: 'Try again' }))];
        expect(Math.round(again.height), 'Try again is 44 px tall').toBeGreaterThanOrEqual(44);
        expect(again.x + again.width, 'and inside the pop-up').toBeLessThanOrEqual(edge.x + edge.width);
        expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'the pop-up does not scroll sideways').toBeLessThanOrEqual(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1005-party-unread-${size.width}-${scheme}.png`, animations: 'disabled' });
      });

      test(`8. the pinned Cast while the patron's standing can't be read (${size.width}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, 'frame&unread=standing', { tab: 'Player' });
        await page.getByRole('list', { name: 'Pinned spells' }).getByRole('button', { name: 'Cast Ward of the fen' }).click();
        await expect(page.getByText('Couldn’t read your patron’s favour. Check your connection and try again.')).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('list', { name: 'Who it goes on' })).toHaveCount(0);
        await waitForSettled(page, 'why it can’t cast');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1005-pinned-unread-${size.width}-${scheme}.png`, animations: 'disabled' });
      });

      test(`9. the light ring's Cast while the patron's standing can't be read (${size.width}, ${scheme})`, async ({ page }) => {
        await open(page, scheme, 'frame&unread=standingLight', { tab: 'Player' });
        const tile = page.locator('.player-tiles__light');
        await tile.getByRole('button', { name: 'Put out Glimmer' }).click();
        await tile.getByRole('button', { name: 'Light Rushlight' }).click();
        await page.getByRole('dialog', { name: 'Light which?' }).getByRole('button', { name: /^Cast Ward of the fen/ }).click();
        // Said from the row, its pop-up still open (#1398).
        const why = page.locator('.button-tip').filter({ hasText: /^Couldn’t read your patron’s favour\.\s*Check your connection and try again\.$/ });
        await expect(why).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.toast')).toHaveCount(0);
        await expect(page.getByRole('dialog', { name: 'Light which?' })).toBeVisible();
        await expect(page.getByRole('list', { name: 'Who it goes on' }), 'nothing is asked').toHaveCount(0);
        await expect(tile.getByRole('button', { name: 'Put out Ward of the fen' }), 'nothing is lit').toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/1005-ring-unread-${size.width}-${scheme}.png`, animations: 'disabled' });
      });
    });
  }
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`375 px, larger text, ${scheme}`, () => {
    test.use({ viewport: { width: 375, height: 812 } });

    test(`6. with larger text (375, ${scheme})`, async ({ page }) => {
      await open(page, scheme, 'messy', { larger: true });
      await page.getByRole('button', { name: `Cast ${LONG_SPELL}` }).click();
      const sheet = await asked(page, LONG_SPELL);
      await sound(page, sheet, 6);
      await page.screenshot({ path: `test-results/layout-screens/1005-larger-375-${scheme}.png`, animations: 'disabled' });
    });
  });
}
