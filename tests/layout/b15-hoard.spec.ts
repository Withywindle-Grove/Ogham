// B15's built screens beside page 30 (HM1 to HM5, approved by Francis 2026-11-20), on the layout page's invented wreck
// (`layout.html?as=gm&placePage=wreck`, with `&b15=sent` or `&b15=shown`; src/testing/layoutHarness.tsx), in a real
// browser at 1024 px and 375 px, light and dark. Test pictures only (Francis, 2026-11-21): each test saves its screen
// under test-results/layout-screens/b15-*.png, to be set beside the approved frame. Purposes, in plain words:
//   HM1. The GM's place card at the wreck shows the Strongbox's box in the book's words, one tap that opens it (#1671),
//        its eye shut, and never the lantern's truth: what a magic item is stays off the card.
//   HM2. A tap on the Strongbox opens Treasure here (#1672): a box a thing with its count (coin a box like any other),
//        Send all to party stash. How it looks: giveSheet1672.spec.ts.
//   (Gone: HM3's check, the GM's eye on the lantern's own piece. The card draws the book's words, not the pieces, since
//   #1671, so no screen draws that eye until the item's sheet does.)
//   HM4. Wren's player, once the piece is shown, reads the lantern by its real name on the Pack and in its sheet.
//   HM5. The list after everything is sent (to Wren, Ash and the party stash): a line a send says where it went, and Send
//        all to party stash is gone.
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px (layoutProblems).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const NAME = 'Lantern of the Drowned';
/** The Strongbox's box on the card, whatever is left in it (#1671). */
const BOX = 'Open the treasure: Strongbox';
const SEND_ALL = 'Send all to party stash';

async function open(page: Page, scheme: 'light' | 'dark', who: 'gm' | 'player', b15: '' | 'sent' | 'shown') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=${who}&placePage=wreck&session=running&new=pack${b15 ? `&b15=${b15}` : ''}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
}

async function openCard(page: Page, scheme: 'light' | 'dark', b15: '' | 'sent' | 'shown') {
  await open(page, scheme, 'gm', b15);
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByRole('button', { name: BOX })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The screen as a person sees it (the window, not the whole page: the fixed bars stay in place), `focus` in its middle. */
async function shot(page: Page, frame: string, width: number, scheme: string, focus?: Locator) {
  if (focus) await focus.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await page.screenshot({ path: `test-results/layout-screens/b15-${frame}-${width}-${scheme}.png` });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`B15 (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      // Purpose: HM1, the card with the hoard as one box that opens, its eye shut, and no word of the magic item's truth.
      test('HM1: the card shows the Strongbox’s box, its eye shut, and not the lantern’s truth', async ({ page }) => {
        await openCard(page, scheme, '');
        await expect(page.getByRole('switch', { name: 'Show players: Strongbox' })).toHaveAttribute('aria-checked', 'false');
        await expect(page.locator('.place-page__card').getByText(NAME)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'hm1', size.width, scheme, page.getByRole('button', { name: BOX }));
      });

      // Purpose: HM2, the Strongbox's things with their counts, and one Send all.
      test('HM2: a tap on the Strongbox opens its things with counts and Send all', async ({ page }) => {
        await openCard(page, scheme, '');
        await page.getByRole('button', { name: BOX }).click();
        await expect(page.getByRole('button', { name: SEND_ALL })).toBeVisible();
        await expect(page.locator('.treasure-row__name')).toHaveText(['240 herons', '2 moon opals', '4 swords', '5 daggers', 'Hooded lantern']);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: HM4, the player who holds the lantern reads its real name and what it does, once shown.
      test('HM4: Wren’s player reads the lantern by its real name', async ({ page }) => {
        await open(page, scheme, 'player', 'shown');
        await openTab(page, 'Pack');
        await expect(page.getByText(NAME).first()).toBeVisible();
        await expect(page.getByText('Hooded lantern')).toHaveCount(0);
        await page.evaluate(() => document.fonts.ready);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'hm4-pack', size.width, scheme);
        // The row in the list (the find card, first on a phone since K20b, names it too, and its lines are not taps).
        await page.locator('.pack-page .thing-row').getByText(NAME).first().click();
        await expect(page.getByText(/burns no oil/).first()).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'hm4-sheet', size.width, scheme);
      });

      // Purpose: HM5, the list after everything was sent: each send says where it went, and there is no Send all.
      test('HM5: the list once all is sent says where each thing went', async ({ page }) => {
        await openCard(page, scheme, 'sent');
        await page.getByRole('button', { name: BOX }).click();
        const list = page.getByRole('dialog', { name: 'Treasure here' });
        await expect(list.getByText(/Sent to Wren of the Lantern Wardens/).first()).toBeVisible();
        await expect(list.getByText('Sent to Ash').first()).toBeVisible();
        await expect(list.getByText('In the party stash').first()).toBeVisible();
        await expect(list.getByRole('button', { name: SEND_ALL })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'hm5', size.width, scheme);
      });

      // Purpose (impeccable audit 7, Francis picked 2026-11-24): the card and the hoard's sheet name the Location as
      // page 30 draws it, "2. The Wreck", not "2. The wreck".
      test('the Location is named "The Wreck", as page 30 draws it', async ({ page }) => {
        await openCard(page, scheme, '');
        await expect(page.locator('.place-page__name')).toHaveText('2. The Wreck');
      });

      // Purpose (impeccable audit 1, Francis picked 2026-11-24): Escape closes the hoard's sheet and puts focus back on
      // the Strongbox's box that opened it, so a keyboard user carries on where they were.
      test('Escape closes the hoard and puts focus back on the Strongbox', async ({ page }) => {
        await openCard(page, scheme, '');
        const box = page.getByRole('button', { name: BOX });
        await box.focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('button', { name: SEND_ALL })).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.getByRole('button', { name: SEND_ALL })).toHaveCount(0);
        await expect(box).toBeFocused();
      });

      // Purpose (Home Two's re-check, Francis picked A, 24 Nov): once a send leaves nothing in the hoard, its sheet closes
      // and focus goes back to the Strongbox's box that opened it, not to the page.
      test('after Send all, the sheet closes and focus is back on the Strongbox', async ({ page }) => {
        await openCard(page, scheme, '');
        await page.getByRole('button', { name: BOX }).focus();
        await page.keyboard.press('Enter');
        await page.getByRole('button', { name: SEND_ALL }).click();
        await expect(page.getByText(/^Put in the party stash: /)).toBeVisible();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByRole('button', { name: BOX })).toBeFocused();
      });

      // Purpose (the same pick): a send that leaves other things goes back to the list with focus on the hand that took
      // the sent box's place, so the next give is one key away.
      test('a send of one thing goes back to the list with focus on the next hand', async ({ page }) => {
        await openCard(page, scheme, '');
        await page.getByRole('button', { name: BOX }).focus();
        await page.keyboard.press('Enter');
        const list = page.getByRole('dialog', { name: 'Treasure here' });
        await list.getByRole('button', { name: 'Give 240 herons' }).click();
        await page.getByRole('button', { name: 'Send to party stash' }).click();
        await expect(page.getByText(/^Put in the party stash: /)).toBeVisible();
        await expect(list.getByText('In the party stash')).toBeVisible();
        await expect(list.getByRole('button', { name: 'Give 2 moon opals' })).toBeFocused();
      });

      // Purpose (Home Two's re-check, Francis picked 1b, 24 Nov): a mouse click on the dimmed page outside the hoard's
      // sheet closes it and leaves focus on the Strongbox's box; the browser's own press must not move it to the page.
      test('a mouse click outside the hoard closes it and leaves focus on the Strongbox', async ({ page }) => {
        await openCard(page, scheme, '');
        const box = page.getByRole('button', { name: BOX });
        await box.focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('button', { name: SEND_ALL })).toBeVisible();
        await page.mouse.click(8, 40);
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(box).toBeFocused();
      });

      // Purpose (impeccable audit 6, Francis picked 2026-11-24): a focused box of the list wears the whole focus ring, its
      // four sides inside the sheet, not two full-width rules with the sides cut off.
      test('a focused box of the list wears the whole focus ring', async ({ page }) => {
        await openCard(page, scheme, '');
        // By the keyboard, as the ring is for: the sheet opens with focus on its first box.
        await page.getByRole('button', { name: BOX }).focus();
        await page.keyboard.press('Enter');
        const row = page.locator('.treasure-row__body').first();
        await expect(row).toBeFocused();
        const ring = await row.evaluate((el) => {
          const style = getComputedStyle(el);
          const width = parseFloat(style.outlineWidth);
          const out = width + parseFloat(style.outlineOffset);
          const box = el.getBoundingClientRect();
          // The nearest box that clips (the sheet's scrolling body): the ring must fit inside its padding box.
          let clip = el.parentElement;
          while (clip && getComputedStyle(clip).overflowY === 'visible' && getComputedStyle(clip).overflowX === 'visible') clip = clip.parentElement;
          const c = clip!.getBoundingClientRect();
          const inner = { left: c.left + clip!.clientLeft, right: c.left + clip!.clientLeft + clip!.clientWidth };
          return { style: style.outlineStyle, width, left: box.left - out >= inner.left, right: box.right + out <= inner.right };
        });
        expect(ring).toEqual({ style: 'solid', width: expect.any(Number), left: true, right: true });
        expect(ring.width).toBeGreaterThanOrEqual(2);
      });
    });
  }
}
