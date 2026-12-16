// The players' place card (plan dec-9-the-players-scene, P4; page 24 PL1b to PL1d, set 9's PR1 to PR7c, page 01 frame
// 7b), in a real browser on the layout page's invented harbour (`?placeCard=1`; `bare` the Area never shown, `messy`
// long names and 999; `gm` the GM's Knowledge with its eyes). What it checks, in plain words:
//   * the two cards stand in the page's columns (one column on a phone, the Location first), the Area's rows each a
//     44 px target; nothing scrolls sideways and axe finds no serious problem, in light and dark;
//   * Knowledge and Area Rules under the place's words (sf-10, sb4-5, sl-10, sl-11, sc-2; page 44, PS1, PS3 A; page 81): one
//     button group (la-4, #897 part B), side by side at one width or, where they don't fit, the group's list; each word
//     on one line, a 44 px target; Knowledge with nothing shared too; on the players' Scene too, at 375 px;
//   * a known Location opens its shown pieces in the standard sheet, Area Rules its list, Knowledge its list;
//   * the GM's eye on an unfolded section is a 44 px switch, and a tap shares it (its line and the count change);
//   * on the players' Scene itself (ppf-6; `?as=player&placePage=spot&ways=1&picture=1`): the Location's card at the
//     left, "1. The jetty" under the trail, the shown picture a small square button at the head's right, level with the
//     name, that opens it whole; the Area's card at the right, "Shared, turn N." where a step is known (ppf-6 a), each
//     known Location's first shown piece on one line under its name (ppf-4), however long; at 375 px and on a tablet,
//     light and dark, with long names (`ways=messy`). Each saves its picture.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

/**
 * The pair under the place's words (sf-10; sc-2, 81-1 and 81-P1): its buttons' words in order; each a 44 px target with its
 * word on one line inside it; the card's words under the name, and the row under them; the row's box.
 */
async function expectPair(location: Locator, words: string[]) {
  const pair = location.locator('.players-place__pair');
  await expect(pair.getByRole('button')).toHaveText(words);
  const buttons = await pair.getByRole('button').evaluateAll((all) =>
    all.map((b) => {
      const box = b.getBoundingClientRect();
      const word = b.querySelector('span')!;
      return { x: box.x, y: box.y, width: box.width, height: box.height, fits: b.scrollWidth <= b.clientWidth + 1, lines: Math.round(word.getBoundingClientRect().height / parseFloat(getComputedStyle(word).lineHeight)) };
    }),
  );
  // Both standing, the pair is a button group (la-4; page 79, 79-4 G2; #897 part B): side by side at one width where
  // both words fit their halves, else the group's list, one under the other the row's width, in reading order.
  const listed = await pair.locator('.button-group--list').count();
  for (const [i, b] of buttons.entries()) {
    expect(b.height).toBeGreaterThanOrEqual(44);
    expect(b.fits).toBe(true);
    expect(b.lines).toBe(1);
    if (listed) {
      expect(Math.abs(b.x - buttons[0]!.x)).toBeLessThan(1);
      if (i > 0) expect(b.y).toBeGreaterThanOrEqual(buttons[i - 1]!.y + buttons[i - 1]!.height);
    } else {
      expect(Math.abs(b.y - buttons[0]!.y)).toBeLessThan(1);
      expect(Math.abs(b.width - buttons[0]!.width)).toBeLessThan(1);
    }
  }
  const [row, name, text] = await Promise.all([pair.boundingBox(), location.locator('.players-place__name').boundingBox(), location.locator('.players-place__pieces').boundingBox()]);
  expect(text!.y).toBeGreaterThanOrEqual(name!.y + name!.height - 1);
  expect(row!.y).toBeGreaterThanOrEqual(text!.y + text!.height - 1);
  return { row: row!, buttons };
}

/** The players' Scene at the jetty, its picture shown, with the ways of `ways` (`1`, or `messy` for long names), and two
 * sections of its knowledge shared. */
async function openPlayersScene(page: Page, ways: '1' | 'messy') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&ways=${ways}&picture=1&shared=2`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' place card (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: the Location's card and the Area's stand in their columns, every row a 44 px target, and pass the checks,
      // with the Area shown, never shown, and with long names and 999.
      test('both cards, in each state', async ({ page }) => {
        for (const state of ['1', 'bare', 'messy']) {
          await page.goto(`/layout.html?placeCard=${state}`);
          const location = page.getByRole('region', { name: /^Where you are: / });
          await location.waitFor();
          const left = await location.boundingBox();
          const area = page.locator('.players-area');
          await expect(area).toBeVisible();
          const right = await area.boundingBox();
          // One column on a phone, the Location first; two side by side on a tablet.
          if (size.name === 'phone') expect(right!.y).toBeGreaterThan(left!.y);
          else expect(right!.x).toBeGreaterThan(left!.x);
          // sf-10, sc-2: the pair under the place's words, not in the Area's card; Knowledge stands with nothing shared
          // too (sl-11: the bare card), beside Area Rules (sl-10).
          await expect(area.getByRole('button', { name: /Knowledge|Rules/ })).toHaveCount(0);
          await expectPair(location, ['Knowledge', 'Area Rules']);
          for (const box of await Promise.all((await allOf(area.getByRole('button'), { atLeast: 1 })).map((b) => b.boundingBox()))) expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(await layoutProblems(page), state).toEqual([]);
          expect(await accessibilityProblems(page), state).toEqual([]);
        }
      });

      // Purpose: a known Location opens the standard sheet with its shown pieces; the Rules row opens its list, headed by
      // place when two places have rules.
      test('opens a known Location and the Rules list', async ({ page }) => {
        await page.goto('/layout.html?placeCard=1');
        await page.getByRole('button', { name: /2\. The Wreck/ }).click();
        const sheet = page.getByRole('dialog', { name: '2. The Wreck' });
        await expect(sheet.getByText(/A cog on her side/)).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await sheet.getByRole('button', { name: 'Close' }).click();
        await page.getByRole('button', { name: 'Area Rules', exact: true }).click();
        const list = page.getByRole('dialog', { name: /Rules/ });
        await expect(list.locator('.players-rules__heading')).toHaveCount(2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await list.getByRole('button', { name: 'Close' }).click();
        // sf-10: two sections shared open their list, each row naming its turn (ppf-6 a), then a section's words.
        await page.getByRole('button', { name: 'Knowledge', exact: true }).click();
        const known = page.getByRole('dialog', { name: /Knowledge/ });
        await expect(known.getByText('Shared, turn 9.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await known.getByRole('button', { name: /^The jetty: / }).click();
        await expect(page.getByRole('dialog', { name: /The jetty/ }).getByText(/old ferry guild/)).toBeVisible();
      });

      // Purpose: the GM's eye is a 44 px switch on each unfolded section's heading, none while folded (sf-13, KN1); a tap
      // shares the section and the count follows.
      test("the GM's eyes on Knowledge", async ({ page }) => {
        await page.goto('/layout.html?placeCard=gm');
        const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: Knowledge' });
        await sheet.waitFor();
        const eyes = sheet.getByRole('switch');
        await expect(eyes).toHaveCount(0);
        const folded = sheet.getByRole('button', { expanded: false });
        for (let n = await folded.count(); n > 0; n--) await folded.first().click();
        await expect(eyes).toHaveCount(3);
        for (const box of await Promise.all((await eyes.all()).map((e) => e.boundingBox()))) expect(box!.height).toBeGreaterThanOrEqual(44);
        await expect(sheet.getByText('1 of 3 sections shared.')).toBeVisible();
        await eyes.nth(1).click();
        await expect(sheet.getByText('2 of 3 sections shared.')).toBeVisible();
        await expect(sheet.getByText('Shared with the party: all of The Drowned Harbour, turn 9.')).toHaveCount(2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (ppf-6, ppf-4, ppf-1): on the players' Scene the Location's card stands at the left with the trail, its
      // numbered name and the picture as a small square button level with the name at the head's right, a tap opening
      // it whole; the Area's card at the right, headed by the Area's name, each known Location's first shown piece on
      // one line under it; with long names too. Nothing scrolls sideways, every tap is 44 px, axe finds nothing.
      for (const ways of ['1', 'messy'] as const) {
        test(`on the players' Scene (${ways === '1' ? 'the jetty' : 'long names'})`, async ({ page }) => {
          await openPlayersScene(page, ways);
          const left = page.locator('.players-page__column[data-column="left"]');
          const right = page.locator('.players-page__column[data-column="right"]');
          const location = left.getByRole('region', { name: 'Where you are: 1. The jetty' });
          await expect(location).toBeVisible();
          await expect(location.getByRole('navigation', { name: 'Where this is' })).toContainText('The Drowned Harbour');
          const picture = location.getByRole('button', { name: 'Open the picture of 1. The jetty' });
          await expect(picture.locator('img')).toBeVisible();
          // sf-10 (PS1, PS3 A; sl-10, sl-11, sc-2): Knowledge and Area Rules side by side under the place's words, each
          // word on one line.
          await expectPair(location, ['Knowledge', 'Area Rules']);
          await page.screenshot({ path: `test-results/layout-screens/players-place-card-page-${ways}-${size.width}-${scheme}.png`, fullPage: true });
          const moveOn = location.getByRole('button', { name: 'Move on' });
          const [nameBox, pictureBox, cardBox, moveBox] = await Promise.all([location.locator('.players-place__name').boundingBox(), picture.boundingBox(), location.boundingBox(), moveOn.boundingBox()]);
          // Square, a tap's size, then Move on (SC2; 81-1 head: the rule's icons, then Move on, as the GM's head) at the
          // card's right padding: level with the name beside it where the head has room (a tablet), else on the line
          // under the name, still at the right (the head's rule for its buttons, ap-16); on a phone Move on takes the
          // whole width on its own line (81-P1 head).
          expect(Math.abs(pictureBox!.width - pictureBox!.height)).toBeLessThanOrEqual(1);
          expect(pictureBox!.height).toBeGreaterThanOrEqual(44);
          expect(moveBox!.height).toBeGreaterThanOrEqual(44);
          const inset = await location.evaluate((el) => parseFloat(getComputedStyle(el).paddingRight) + parseFloat(getComputedStyle(el).borderRightWidth));
          expect(Math.abs(cardBox!.x + cardBox!.width - inset - (moveBox!.x + moveBox!.width))).toBeLessThanOrEqual(1);
          if (size.name === 'tablet') {
            // At 1024 the left column is too narrow for the name's floor and three buttons: they go under the name,
            // on one line, Move on last (ap-16).
            expect(pictureBox!.y).toBeGreaterThanOrEqual(nameBox!.y - 1);
            expect(Math.abs(pictureBox!.y - moveBox!.y)).toBeLessThanOrEqual(1);
            expect(moveBox!.x).toBeGreaterThan(pictureBox!.x + pictureBox!.width - 1);
          } else {
            expect(pictureBox!.y).toBeGreaterThanOrEqual(nameBox!.y);
            if (size.name === 'phone') expect(moveBox!.y).toBeGreaterThanOrEqual(pictureBox!.y + pictureBox!.height - 1);
          }
          // The Area's card: the Area's name, and each known Location's line on one line, cut with an ellipsis.
          const area = right.locator('.players-area');
          await expect(area.getByRole('heading', { name: 'The Drowned Harbour' })).toBeVisible();
          const subs = area.locator('.list-row__sub');
          await expect(subs.first()).toBeVisible();
          for (const sub of await allOf(subs, { atLeast: 1 })) {
            const one = await sub.evaluate((el) => ({ height: el.getBoundingClientRect().height, line: parseFloat(getComputedStyle(el).lineHeight) || 0, wraps: getComputedStyle(el).whiteSpace }));
            expect(one.wraps).toBe('nowrap');
            if (one.line) expect(one.height).toBeLessThanOrEqual(one.line + 1);
          }
          for (const box of await Promise.all((await allOf(area.getByRole('button'), { atLeast: 1 })).map((b) => b.boundingBox()))) expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await picture.click();
          const whole = page.getByRole('dialog', { name: 'The picture of 1. The jetty' });
          await expect(whole.locator('img')).toBeVisible();
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }
    });
  }
}

// 77-B1 (fx3-5, F-006; page 77, approved 2026-12-09): on the players' Scene the Area's card under the map is not drawn
// while it has no row; from its first row it shows as today. At 1180 × 820 and 375 px, light and dark; each saves its
// picture.
for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Area card, none while empty (77-B1, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: at the harbour, its Area shown and no other place of it known, no card stands under the map: the
      // Caller's card comes straight after it (77-B1), and the page passes the checks.
      test('no card under the map while it has no row', async ({ page }) => {
        await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
        await page.goto('/layout.html?as=player&placePage=spots&session=running&map=shown');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Scene');
        await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
        const right = page.locator('.players-page__column[data-column="right"]');
        await expect(right.getByRole('region', { name: 'The map' }).locator('img')).toBeVisible();
        await expect(page.locator('.players-area')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/players-area-none-77-B1-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: at the jetty, with another place of the Area known, the card is back as today: the Area's name and
      // its row, a 44 px target.
      test('the card with its first row', async ({ page }) => {
        await openPlayersScene(page, '1');
        const area = page.locator('.players-page__column[data-column="right"] .players-area');
        await expect(area.getByRole('heading', { name: 'The Drowned Harbour' })).toBeVisible();
        const rows = area.getByRole('button');
        expect(await rows.count()).toBeGreaterThan(0);
        for (const box of await Promise.all((await allOf(rows, { atLeast: 1 })).map((b) => b.boundingBox()))) expect(box!.height).toBeGreaterThanOrEqual(44);
        await page.screenshot({ path: `test-results/layout-screens/players-area-row-77-B1-${size.width}-${scheme}.png`, fullPage: true });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
