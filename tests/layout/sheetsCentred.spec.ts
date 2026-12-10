// Every sheet opens in the middle (FX3-3, ticket #813; ruling fx3-7; frame 77-E1 of
// docs/design/mockups/december/77-fixes-loop-3-sitting-a.html, approved 2026-12-09), in a real browser on the layout
// page. Each pop-up that opened as the Side panel at the right until this ticket is opened here: Give… and its steps
// (the find, Send, Send to), a person's sheet, Who do they meet?, a place in town on the GM's screen and on the players'.
// What it checks, in plain words:
//   * at 1,180 × 820 and the PC (1,440 × 900) each is the centred card: its middle is the screen's middle, it is
//     440 to 720 px wide (a place in town the Wide card, 720 px, so a shop's stock table keeps TW3's one row), and the
//     dimmed page shows on both sides of it;
//   * at 375 × 812 each rises from the foot: the screen's width, its bottom at the screen's bottom; Who do they meet?
//     keeps the phone's card it had before (it was the Side panel only from 700 px), inside the screen;
//   * in light and dark, nothing runs past the screen and axe finds no serious problem in the pop-up.
// Its pictures go to test-results/layout-screens/fx3-3-<pop-up>-<size>-<scheme>.png for sitting C, beside 77-E1.
// The imported pack's card (IM1b) is checked the same way in packBundle.spec.ts; About this app has no route on the
// layout page (only the gallery's specimen), so its screen tests carry it (aboutCredits.test.tsx).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

type Size = (typeof SIZES)[number];

/** The layout page at a size and scheme, the campaign opened, the menu folded to its rail. */
async function openCampaign(page: Page, size: Size, scheme: 'light' | 'dark', query: string) {
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.evaluate(() => document.fonts.ready);
}

/** Waits until a pop-up has finished rising (only animations that end; never more than a second). */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

/** The pop-up is the centred card from 700 px and the sheet from the foot on a phone; the page passes the checks; its picture is saved. */
async function expectCentred(page: Page, card: Locator, size: Size, scheme: string, name: string, phoneSheet = true) {
  await expect(card).toBeVisible();
  await settled(page);
  const box = (await card.boundingBox())!;
  if (size.width >= 700) {
    // The fitted card (`.dialog--centred`), or Wide for a place in town (720 px, cef-8's cap; a shop's table keeps TW3's row).
    await expect(card).toHaveClass(/dialog--(centred|wide)/);
    expect(Math.abs(box.x + box.width / 2 - size.width / 2), `${name}: its middle is the screen's`).toBeLessThanOrEqual(1);
    expect(box.width, `${name}: at least 440 px`).toBeGreaterThanOrEqual(440);
    expect(box.width, `${name}: at most 720 px`).toBeLessThanOrEqual(720);
    expect(box.x, `${name}: the dimmed page at its left`).toBeGreaterThan(0);
    expect(box.x + box.width, `${name}: the dimmed page at its right`).toBeLessThan(size.width);
  } else if (!phoneSheet) {
    await expect(card).not.toHaveClass(/dialog--sheet/);
    expect(box.x, `${name}: inside the screen`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${name}: inside the screen`).toBeLessThanOrEqual(size.width);
  } else {
    await expect(card).toHaveClass(/dialog--sheet/);
    expect(box.width, `${name}: the screen's width`).toBe(size.width);
    expect(Math.abs(box.y + box.height - size.height), `${name}: from the foot`).toBeLessThanOrEqual(1);
  }
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/fx3-3-${name}-${size.name}-${scheme}.png` });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`every sheet in the middle (${size.name}, ${scheme})`, () => {
      // Purpose (user story 11): Give… on the Strongbox, then Send all, then To a character: each step opens in the
      // middle on a tablet and the PC, and from the foot on a phone.
      test('Give… and its steps', async ({ page }) => {
        await openCampaign(page, size, scheme, 'as=gm&placePage=wreck&session=running&sf8=sent');
        await page.getByRole('button', { name: 'Strongbox: give its things' }).click();
        await expect(page.getByRole('button', { name: 'Send all' })).toBeVisible();
        await expectCentred(page, page.getByRole('dialog').last(), size, scheme, 'give');
        await page.getByRole('button', { name: 'Send all' }).click();
        await expect(page.getByRole('dialog', { name: /Send$/ })).toBeVisible();
        await expectCentred(page, page.getByRole('dialog', { name: /Send$/ }), size, scheme, 'give-send');
        await page.getByRole('dialog', { name: /Send$/ }).getByText('To a character').click();
        await expectCentred(page, page.getByRole('dialog', { name: 'Send to' }), size, scheme, 'give-send-to');
      });

      // Purpose (user story 12): a person's sheet (Mother Sedge at the wreck) opens in the middle.
      test("a person's sheet", async ({ page }) => {
        await openCampaign(page, size, scheme, 'as=gm&placePage=wreck&session=running&carries=1');
        await page.getByRole('button', { name: /^A tall woman in a salt-stiff coat/ }).click();
        await expectCentred(page, page.getByRole('dialog', { name: /Mother Sedge$/ }), size, scheme, 'person');
      });

      // Purpose (user story 12): with four to meet at the wreck, Start encounter's "Who do they meet?" opens in the middle;
      // on a phone it keeps the card it had (user story 15, the phone as today).
      test('Who do they meet?', async ({ page }) => {
        await openCampaign(page, size, scheme, 'as=gm&placePage=wreck&session=running&details=1');
        await expect(page.getByText('Opening…')).toHaveCount(0);
        await page.locator('.place-page__meet').getByRole('button', { name: 'Start encounter' }).click();
        await expectCentred(page, page.getByRole('dialog', { name: /Who do they meet\?$/ }), size, scheme, 'meet', false);
      });

      // Purpose (user stories 13 and 14): a place in town on the GM's screen, with its picture, opens in the middle and
      // keeps the 720 px cap.
      test("a place in town, the GM's", async ({ page }) => {
        await openCampaign(page, size, scheme, 'as=gm&gmTown=under&townPlaces=8&placePicture=1');
        const places = page.locator('.place-page__card').getByRole('group', { name: 'Places in town' });
        await expect(places.getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
        await places.getByRole('button', { name: 'Open 1. The Lantern Chapel' }).click();
        await expectCentred(page, page.getByRole('dialog', { name: /1\. The Lantern Chapel/ }), size, scheme, 'town-gm');
      });

      // Purpose (user story 13): a place the players know opens in the middle on their Scene too.
      test("a place in town, the players'", async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await page.emulateMedia({ colorScheme: scheme });
        await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
        await page.goto('/layout.html?as=player&playersTown=3&placePicture=1');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
        const known = page.getByRole('group', { name: 'Places you know' });
        await known.getByRole('button', { name: 'Open 1. The Lantern Chapel' }).click();
        await expectCentred(page, page.getByRole('dialog', { name: /1\. The Lantern Chapel/ }), size, scheme, 'town-players');
      });
    });
  }
}
