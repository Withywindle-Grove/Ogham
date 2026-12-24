// The players' place card (scene-build SB14, #1688; page 97, frames 97-P2 and 97-P22, approved 2026-12-21 and 22, and the
// phone's 97-Q10), in a real browser: alone on the layout page (`?placeCard=1`; `bare` nothing shown, `nameless` a section
// of a place not known, `messy` long names and 999; `gm` the GM's Knowledge with its eyes), and on the players' Scene at the
// invented harbour (`?as=player&placePage=spot&ways=1&kinds=p2p`). What it checks, in plain words:
//   * alone, in each state: nothing to tap but the trail's places, no eye and no shaded box, and with nothing shown no
//     empty box; nothing scrolls sideways and axe finds no serious problem, at five widths, light, and two of them dark;
//   * the GM's eye on an unfolded section is a 44 px switch, and a tap shares it (its line and the count change);
//   * on the Scene: the trail, the name with no map number (#2045), the shown picture a small square button at the head's right that opens it
//     whole, the rows shown, then the shared sections and the open rules, in that order, each in the card's width;
//   * a section of a place the group doesn't know stands last with no place's name (rgs-2, #1924);
//   * a place in the trail opens the places visited; a row reads one again under "Back to the Scene", the row's width, and
//     Back brings the party's own place back (97-P22).
// Each test on the Scene saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

/** The players' Scene at the jetty; `extra` adds the layout page's flags. */
async function openPlayersScene(page: Page, extra: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&placePage=spot&session=running&kinds=p2p&map=shown${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
  const card = page.locator('.players-page__area[data-area="card"]').getByRole('region', { name: 'Where you are: The jetty' });
  await expect(card).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return card;
}

async function checked(page: Page, name: string, fullPage = true) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const [width, height, scheme] of [
  [375, 812, 'light'],
  [375, 812, 'dark'],
  [820, 1180, 'light'],
  [1024, 768, 'light'],
  [1180, 820, 'light'],
  [1180, 820, 'dark'],
  [1440, 900, 'light'],
] as const) {
  test.describe(`the players' place card alone (${width} px, ${scheme})`, () => {
    test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

    // Purpose (97-P2; hard rule 5): in each state the card has no eye, no shaded box and nothing to tap but the trail's
    // places, each a 44 px target; with nothing shown it is the trail and the name, with no empty box. An item's, a person's
    // and a creature's name stand in the label face, its words after it in italics, a creature's name alone without any.
    test('each state', async ({ page }) => {
      for (const state of ['1', 'bare', 'nameless', 'messy']) {
        await page.goto(`/layout.html?placeCard=${state}`);
        const card = page.getByRole('region', { name: /^Where you are: / });
        await card.waitFor();
        await expect(card.locator('.book-rows__box, .book-rows__eye, [role="switch"]')).toHaveCount(0);
        const taps = card.getByRole('button');
        await expect(taps).toHaveCount(2);
        for (const tap of await allOf(taps, { atLeast: 2 })) expect((await tap.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await expect(card.locator('.book-rows, .headed-piece')).toHaveCount(state === 'bare' ? 0 : state === '1' ? 5 : 3);
        if (state === '1') {
          const names = card.locator('.book-rows__entry');
          await expect(names).toHaveText(['Eel-silver boathook', 'Odo Marsh', 'Tide crab']);
          for (const name of await allOf(names, { atLeast: 3 })) expect(await name.evaluate((el) => getComputedStyle(el).textTransform)).toBe('uppercase');
          await expect(card.locator('.book-rows__descriptor').first()).toHaveCSS('font-style', 'italic');
        }
        expect(await layoutProblems(page), state).toEqual([]);
        expect(await accessibilityProblems(page), state).toEqual([]);
      }
    });
  });
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' place card (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const picture = (what: string) => `players-place-card-${what}-${size.width}-${scheme}`;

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

      // Purpose (97-P2, 97-Q10; rgs-2; ppf-6 c): on the players' Scene the card reads from top to bottom: the trail, the
      // name with the shown picture's square button at the card's right padding, the rows shown, the two shared sections,
      // the open rule; a hidden box is nowhere, and the picture opens whole. With long names and numbers too.
      for (const [words, extra] of [
        ['the jetty', '&ways=1&bookRows=1&picture=1&shared=2'],
        ['long names', '&ways=messy&bookRows=long&picture=1&shared=2'],
      ] as const) {
        test(`on the players' Scene (${words})`, async ({ page }) => {
          const card = await openPlayersScene(page, extra);
          await expect(card.getByRole('navigation', { name: 'Where it sits' })).toContainText('The Drowned Harbour');
          const small = card.getByRole('button', { name: 'Open the picture of The jetty' });
          await expect(small.locator('img')).toBeVisible();
          await expect(card.locator('.headed-piece__heading')).toHaveText(['What everyone knows', 'The ferry guild', /^Slick planks$|^Falling into the harbour$/, ...(words === 'the jetty' ? [/^Falling into the harbour$/] : [])]);
          await expect(card).not.toContainText(/Danger|armour|10 XP/);
          const parts = card.locator('.place-trail, .players-place__name, .book-rows, .headed-piece');
          const [cardBox, pictureBox, nameBox] = await Promise.all([card.boundingBox(), small.boundingBox(), card.locator('.players-place__name').boundingBox()]);
          let under = cardBox!.y;
          for (const part of await allOf(parts, { atLeast: 5 })) {
            const box = (await part.boundingBox())!;
            expect(box.y).toBeGreaterThanOrEqual(under - 1);
            expect(box.x + box.width).toBeLessThanOrEqual(cardBox!.x + cardBox!.width);
            under = box.y + box.height;
          }
          // Square, a tap's size, the head's last button, at the card's right padding, no higher than the name (ap-16).
          expect(Math.abs(pictureBox!.width - pictureBox!.height)).toBeLessThanOrEqual(1);
          expect(pictureBox!.height).toBeGreaterThanOrEqual(44);
          const inset = await card.evaluate((el) => parseFloat(getComputedStyle(el).paddingRight) + parseFloat(getComputedStyle(el).borderRightWidth));
          expect(Math.abs(cardBox!.x + cardBox!.width - inset - (pictureBox!.x + pictureBox!.width))).toBeLessThanOrEqual(1);
          expect(pictureBox!.y).toBeGreaterThanOrEqual(nameBox!.y - 1);
          await checked(page, picture(words === 'the jetty' ? '97-P2' : 'long'));
          await small.click();
          await expect(page.getByRole('dialog', { name: 'The picture of The jetty' }).locator('img')).toBeVisible();
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purpose (rgs-2): a section shared of a place the group has left stands after the place's own, under a hair rule and
      // that place's name.
      test('a section of a place the group has left stands under its name', async ({ page }) => {
        const card = await openPlayersScene(page, '&ways=1&shared=1&elsewhere=1');
        const wreck = card.getByRole('region', { name: 'The wreck' });
        await expect(wreck.getByRole('heading')).toHaveText(['The wreck', 'The cog’s last cargo']);
        const [last, own] = await Promise.all([wreck.boundingBox(), card.locator('.headed-piece').first().boundingBox()]);
        expect(last!.y).toBeGreaterThan(own!.y);
        await checked(page, picture('elsewhere'));
      });

      // Purpose (rgs-2): at no place the reads name, what is shared stands under "Somewhere new", each place's under its name.
      test('at no place, with sections shared', async ({ page }) => {
        await page.goto('/layout.html?placeCard=new');
        await expect(page.getByRole('heading', { name: 'Somewhere new' })).toBeVisible();
        await expect(page.locator('.players-place__elsewhere')).toHaveCount(2);
        await checked(page, picture('new'));
      });

      // Purpose (rgs-2; #1924; hard rule 5): a section shared of a place the group has never been told of stands last in the
      // card, under a hair rule, its heading and its words, with no place's name and no word that one is missing.
      test('a section of a place not known names no place', async ({ page }) => {
        const card = await openPlayersScene(page, '&ways=1&shared=1&nameless=1');
        const last = card.locator('.players-place__elsewhere');
        await expect(last).toHaveCount(1);
        expect(await last.innerText()).toMatch(/^The drowned bell\s+It rings on the ebb, for those the sea has kept\.$/);
        await expect(page.locator('.players-page')).not.toContainText(/bell house|Ebb Moor/i);
        const [rule, own] = await Promise.all([last.boundingBox(), card.locator('.headed-piece').first().boundingBox()]);
        expect(rule!.y).toBeGreaterThan(own!.y);
        await checked(page, picture('nameless'));
      });

      // Purpose (97-P22): the Areas and the Locations hold the places visited alone; a row reads that place again, its own
      // shown words under "Back to the Scene", as wide as the card's words; Back brings the party's own place back.
      test('reading a place visited again', async ({ page }) => {
        const card = await openPlayersScene(page, '&ways=1&bookRows=1&areas=1&shared=1');
        await card.getByRole('button', { name: 'Saltwick Island' }).click();
        const areas = page.getByRole('dialog', { name: /Areas/ });
        await expect(areas.locator('.place-row__name')).toHaveText(['Gull Cliffs', 'The Drowned Harbour']);
        await checked(page, picture('areas'), false);
        await areas.getByRole('button', { name: 'Close' }).click();
        await card.getByRole('button', { name: 'The Drowned Harbour' }).click();
        const places = page.getByRole('dialog', { name: /Locations/ });
        await expect(places.locator('.place-row__name')).toHaveText(['The breakwater', 'The jetty', 'The wreck']);
        await checked(page, picture('locations'), false);
        await places.getByRole('button', { name: /The wreck/ }).click();
        const again = page.getByRole('region', { name: 'Reading again: The wreck' });
        await expect(again.locator('.book-rows')).toHaveText('A cog on her side on the bar, decks awash.');
        await expect(again.locator('.headed-piece')).toHaveCount(0);
        const back = again.getByRole('button', { name: 'Back to the Scene' });
        const [backBox, rows] = await Promise.all([back.boundingBox(), again.locator('.book-rows').boundingBox()]);
        expect(Math.abs(backBox!.width - rows!.width)).toBeLessThanOrEqual(1);
        expect(backBox!.height).toBeGreaterThanOrEqual(44);
        await checked(page, picture('97-P22'));
        await back.click();
        await expect(card).toBeVisible();
      });
    });
  }
}
