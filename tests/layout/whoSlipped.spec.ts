// "Who slipped?" at the GM's place (#1912; scene-build SB4; page 97, 97-G33, approved 2026-12-21; the phone by Claude), in
// a real browser on the layout page's invented jetty (`&bookRows=1&caught=1`, the party of six with a hireling and an
// animal; `ten`, ten with long names and a rule that takes hit points). In plain words:
//   * a card in the middle, two columns of people; on a phone a sheet from the foot, one column;
//   * each tile is a tap of 44 px or more over its whole face, and its − and + stand beside the tap, never in it;
//   * with ten people only the people scroll: the title and the button stay in view; no name is cut;
//   * the open book stands beside the ✕, and the rule's words open over the sheet;
//   * a failed read of the party says so, with Try again;
//   * the toast names an animal that a rest won't help (`rest`, a condition that lasts until a rest), whole on a phone.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openSheet(page: Page, caught: '1' | 'ten' | 'rest') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=1&caught=${caught}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.getByRole('button', { name: 'Open the rule: Slick planks' }).click();
  const sheet = page.getByRole('dialog', { name: /^Who slipped/ });
  await expect(sheet.locator('.picked-people__pick')).toHaveCount(caught === 'ten' ? 10 : 8);
  return sheet;
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/who-slipped-${name}.png` });

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`who slipped (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-G33): the sheet as the frame draws it, Ash picked, the button filling the foot.
      test('the party of the frame', async ({ page }) => {
        const sheet = await openSheet(page, '1');
        await sheet.getByRole('button', { name: 'Ash', exact: true }).click();
        const button = sheet.getByRole('button', { name: 'Ash is in the water' });
        await shot(page, `frame-${width}-${scheme}`);
        const at = (await sheet.boundingBox())!;
        if (width === 375) expect(Math.abs(at.y + at.height - 820)).toBeLessThanOrEqual(1);
        else expect(Math.abs(at.x + at.width / 2 - width / 2)).toBeLessThanOrEqual(2);
        const list = (await sheet.getByRole('list').boundingBox())!;
        expect(Math.abs((await button.boundingBox())!.width - list.width)).toBeLessThanOrEqual(1);
        const [first, second] = await sheet.locator('.picked-people__person').evaluateAll((els) => els.slice(0, 2).map((e) => e.getBoundingClientRect().top));
        expect(first === second).toBe(width === 1180);
        const book = (await sheet.getByRole('button', { name: 'Slick planks rule' }).boundingBox())!;
        const close = (await sheet.getByRole('button', { name: 'Close' }).boundingBox())!;
        expect(Math.abs(book.y - close.y)).toBeLessThanOrEqual(1);
        expect(book.x + book.width).toBeLessThanOrEqual(close.x);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose: ten people with long names, hit points on three: nothing cut, no − or + inside a tap, and the title and
      // the button in view from the first name to the last.
      test('ten people with long names, and hit points', async ({ page }) => {
        const sheet = await openSheet(page, 'ten');
        const picks = sheet.locator('.picked-people__pick');
        const all = await picks.evaluateAll((els) => els.map((e) => e.querySelector('.picked-people__name')!.textContent!));
        for (const name of [all[0]!, all.find((n) => n.startsWith('Bartholomew'))!, all.find((n) => n.startsWith('Saltmarsh'))!]) await sheet.getByRole('button', { name, exact: true }).click();
        for (let i = 0; i < 12; i += 1) await sheet.getByRole('button', { name: `More hit points ${all[0]!} loses` }).click();
        await shot(page, `ten-${width}-${scheme}`);
        const inView = async () => {
          const card = (await sheet.boundingBox())!;
          const foot = (await sheet.locator('.who-slipped__foot button').boundingBox())!;
          const title = (await sheet.getByRole('heading').first().boundingBox())!;
          expect(foot.y + foot.height).toBeLessThanOrEqual(card.y + card.height);
          expect(title.y).toBeGreaterThanOrEqual(card.y);
        };
        await inView();
        // The sheet itself never slides sideways (the page's own check does not look inside it).
        expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
        expect(await sheet.locator('.who-slipped__foot svg').evaluate((el) => el.getBoundingClientRect().width)).toBeGreaterThanOrEqual(19.5);
        // A word that fits the tile is never broken in two.
        const word = await sheet.locator('.picked-people__name', { hasText: 'Bartholomew' }).evaluate((el) => {
          const range = document.createRange();
          range.setStart(el.firstChild!, 0);
          range.setEnd(el.firstChild!, 'Bartholomew'.length);
          return range.getClientRects().length;
        });
        expect(word).toBe(1);
        expect(await sheet.locator('.picked-people__pick .stepper').count()).toBe(0);
        const cut = await sheet.locator('.picked-people__name').evaluateAll((els) =>
          els
            .filter((el) => {
              const range = document.createRange();
              range.selectNodeContents(el.firstChild!);
              const tile = el.closest('li')!.getBoundingClientRect();
              return [...range.getClientRects()].some((r) => r.right > tile.right || r.left < tile.left);
            })
            .map((el) => el.textContent),
        );
        expect(cut).toEqual([]);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await picks.last().scrollIntoViewIfNeeded();
        await sheet.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
        await shot(page, `ten-end-${width}-${scheme}`);
        await inView();
        // The condition's length needs a roll: the sheet asks for it, headed by the condition and the people.
        await sheet.locator('.who-slipped__foot button').click();
        const ask = page.getByRole('dialog', { name: /^Numbed on Ash/ });
        await expect(ask.getByRole('button', { name: 'Add Numbed' })).toBeVisible();
        await shot(page, `length-${width}-${scheme}`);
        expect(await ask.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });
    });
  }

  // Purpose: the rule's words open over the sheet as a pop-up of their own, and the sheet stands as it was after.
  test(`the rule's own words (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    const sheet = await openSheet(page, '1');
    await sheet.getByRole('button', { name: 'Mutt' }).click();
    await sheet.getByRole('button', { name: 'Slick planks rule' }).click();
    const rule = page.getByRole('dialog', { name: 'Slick planks' });
    await expect(rule.getByText('Anyone who runs on the jetty saves')).toBeVisible();
    // A card, not a second sheet from the foot.
    const at = (await rule.boundingBox())!;
    expect(at.y + at.height).toBeLessThan(810);
    await shot(page, `rule-${width}-light`);
    expect(await layoutProblems(page)).toEqual([]);
    await rule.getByRole('button', { name: 'Got it' }).click();
    await sheet.getByRole('button', { name: 'Mutt is in the water' }).click();
    await expect(page.locator('.toast', { hasText: 'Mutt is in the water.' }).getByRole('button', { name: 'Undo' })).toBeVisible();
    await expect(sheet).toHaveCount(0);
    await shot(page, `toast-${width}-light`);
  });

  // Purpose (#1954): the toast's longest words, an animal caught beside a character by a condition that lasts until a rest:
  // all of them in view, with Undo.
  test(`the toast names an animal that a rest won't help (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    const sheet = await openSheet(page, 'rest');
    await sheet.getByRole('button', { name: 'Ash', exact: true }).click();
    await sheet.getByRole('button', { name: 'Mutt' }).click();
    await sheet.getByRole('button', { name: 'Ash and Mutt are in the water' }).click();
    const toast = page.locator('.toast', { hasText: 'Drenched won’t end on Mutt at a rest. Take it off then.' });
    await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
    await expect(sheet).toHaveCount(0);
    await shot(page, `rest-${width}-light`);
    expect(await layoutProblems(page)).toEqual([]);
  });

  // Purpose: when who is in the party can't be read, the sheet says so in place of the people, and Try again reads them.
  test(`a failed read, and Try again (${width} px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    const sheet = await openSheet(page, '1');
    await sheet.getByRole('button', { name: 'Close' }).click();
    const unread = (on: boolean) => page.evaluate((fails) => (window as unknown as { __partyUnread: (on: boolean) => void }).__partyUnread(fails), on);
    await unread(true);
    await page.getByRole('button', { name: 'Open the rule: Slick planks' }).click();
    await expect(sheet.getByText('The party couldn’t load.')).toBeVisible();
    await shot(page, `unread-${width}-light`);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    await unread(false);
    await sheet.getByRole('button', { name: 'Try again' }).click();
    await expect(sheet.locator('.picked-people__pick')).toHaveCount(8);
  });
}
