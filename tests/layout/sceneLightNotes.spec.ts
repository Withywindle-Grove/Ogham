// The players' Light, Notes and another character's summary on the Scene (scene-build SB17 "Light", "Summary", SB14
// "Notes"; #1692; page 97, 97-P9, 97-P18, approved 2026-12-21; the phone's 97-Q9 by Claude), in a real browser on the
// layout page's invented harbour, at 1180 and 375 px, light and dark. What it checks, in plain words:
//   * "Light which?": each source in a box of its own, what it takes under its name, a spell's castings at its row's
//     right; one tap lights it, focus is back on the Light tile, and the next tap puts it out, with Undo (the harbour as
//     a dungeon: with no light lit, the tile shows in a dungeon only, SB1);
//   * the Caller tile opens to Notes; the page is typed on, saved, and there again; the title, its ⓘ and ✕ on one line;
//   * the summary: portrait or letters, name and class on one side, the boxes, each status's ring at the head's size; a
//     status opens its own sheet in its own form;
//   * nothing scrolls sideways, every tap is 44 px, no text is under 14 px, and axe finds no serious problem.
// Each test saves its pictures.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

async function settled(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

async function openScene(page: Page, extra: string, campaign: RegExp = /The Drowned Marches of the Lantern Coast/) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&placePage=spots&session=running${extra}`);
  await page.getByRole('button', { name: campaign }).click();
  await openTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'Marching order' })).toBeVisible();
  await settled(page);
}

const facts = (page: Page) => page.getByRole('group', { name: 'Scene facts' });
const lightTile = (page: Page) => facts(page).getByRole('button', { name: /^Light/ });

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the players' Light, Notes and summary (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = async (page: Page, name: string) => {
        await settled(page);
        await page.screenshot({ path: `test-results/layout-screens/scene-${name}-${size.width}-${scheme}.png` });
      };
      const clean = async (page: Page) => {
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };

      // Purpose (SB17; 97-P9; #1228): the sources with their cost, one tap to light, focus back on the tile both ways,
      // and Undo on both.
      test('Light which?, by keyboard', async ({ page }) => {
        await openScene(page, '&lights=several&explored=dungeon');
        await lightTile(page).focus();
        await page.keyboard.press('Enter');
        const sheet = page.getByRole('dialog', { name: 'Light which?' });
        await expect(sheet.getByRole('heading', { name: 'Light which?' })).toBeVisible();
        const rows = sheet.locator('.list-row');
        await expect(rows).toHaveCount(2);
        await expect(rows.nth(0)).toContainText('4 left');
        await expect(rows.nth(1)).toContainText('2 left');
        // The book's faces, as every pop-up of the Scene.
        expect(await sheet.evaluate((el) => !!el.closest('.book-faces'))).toBe(true);
        await shot(page, 'light-which');
        await clean(page);
        await sheet.getByRole('button', { name: /^Light Rushlight/ }).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.locator('.scene-fact--light')).toBeFocused();
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toBeVisible();
        await shot(page, 'light-lit');
        await clean(page);
        await page.keyboard.press('Enter');
        await expect(page.locator('.toast')).toContainText('Put out your');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.locator('.scene-fact--light')).toBeFocused();
      });

      // Purpose (SB17; 97-P9's last row): a light spell is a row with its castings, beside the lights of the pack.
      test('Light which?, with a spell', async ({ page }) => {
        // The spell's light has ended, so nothing is lit; its name is 44 letters long (messy data).
        await openScene(page, '&magic=1&glimmers=lightlongended&lights=several&explored=dungeon');
        await lightTile(page).click();
        const sheet = page.getByRole('dialog', { name: 'Light which?' });
        await expect(sheet.getByRole('button', { name: /^Cast The small green spark of the Lantern Wardens, At will/ })).toBeVisible();
        await shot(page, 'light-which-spell');
        await clean(page);
      });

      // Purpose (SB14 "Notes"; 97-P1's Caller tile; 97-Q9): the tile opens to Notes; the page is typed on, saved, and
      // there when it opens again; the title Notes, its ⓘ and ✕ share a line (std-21, std-34).
      test('Notes, from the Caller tile', async ({ page }) => {
        await openScene(page, '&party=five');
        const caller = facts(page).getByRole('button', { name: /^Caller/ });
        await caller.click();
        const notes = page.getByRole('button', { name: 'Notes', exact: true });
        await expect(notes).toBeVisible();
        await shot(page, 'caller-open');
        await clean(page);
        await notes.click();
        const sheet = page.getByRole('dialog', { name: 'Notes' });
        const words = sheet.getByRole('textbox', { name: 'Your notes' });
        await words.fill('The ferryman lied about the ledger.\n\nAsk Mother Tallow who paid him.');
        await expect(sheet.getByText('Saved')).toBeVisible();
        // Room to write: eight lines.
        expect((await words.boundingBox())!.height).toBeGreaterThanOrEqual(180);
        const about = (await sheet.getByRole('button', { name: 'About Notes' }).boundingBox())!;
        const close = (await sheet.getByRole('button', { name: 'Close' }).boundingBox())!;
        // The ⓘ is level with the title's letters, the ✕ with its own 44 px: under 2 px apart is one line to the eye.
        expect(Math.abs(about.y + about.height / 2 - (close.y + close.height / 2))).toBeLessThan(2);
        expect(about.x + about.width).toBeLessThanOrEqual(close.x);
        await shot(page, 'notes');
        await clean(page);
        await sheet.getByRole('button', { name: 'About Notes' }).click();
        await expect(page.getByText('Your GM can read this.')).toBeVisible();
        await shot(page, 'notes-about');
        await clean(page);
        await page.keyboard.press('Escape');
        await expect(sheet).toBeVisible();
        await sheet.getByRole('button', { name: 'Close' }).click();
        // The Caller tile stays open under the sheet, with the focus back on Notes.
        await expect(notes).toBeFocused();
        await notes.click();
        await expect(words).toHaveValue(/^The ferryman lied/);
      });

      // Purpose (the error state): a save with no answer says the words are kept, with Try again, and nothing is cut.
      test('Notes, a save with no answer', async ({ page }) => {
        await openScene(page, '&notes=fail');
        await facts(page).getByRole('button', { name: /^Caller/ }).click();
        await page.getByRole('button', { name: 'Notes', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Notes' });
        await sheet.getByRole('textbox').fill('The ferryman lied about the ledger.');
        await expect(sheet.getByRole('alert')).toHaveText("Couldn't save. What you typed is kept here.");
        await expect(sheet.getByRole('button', { name: 'Try again' })).toBeVisible();
        await shot(page, 'notes-failed');
        await clean(page);
      });

      // Purpose (two devices): the question and its two answers stand under the words, and the other page comes on its tap.
      test('Notes, written on another device since', async ({ page }) => {
        await openScene(page, '&notes=elsewhere');
        await facts(page).getByRole('button', { name: /^Caller/ }).click();
        await page.getByRole('button', { name: 'Notes', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Notes' });
        const words = sheet.getByRole('textbox');
        await words.fill('The ferryman lied about the ledger.');
        await expect(sheet.getByRole('alert')).toContainText('Which page stays?');
        await shot(page, 'notes-two-pages');
        await clean(page);
        await sheet.getByRole('button', { name: 'The other one' }).click();
        await expect(words).toHaveValue('The reeve keeps two ledgers.');
      });

      // Purpose (scn-3, the View band): the GM opens the player's Notes from the Caller tile in his view of them, over his
      // circles; there is nothing to write in, and an empty page says so. The summary there is the player's.
      test('the GM in the view of a player, from the Caller tile', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&ways=1&viewScene=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Players');
        await page.getByRole('button', { name: 'Open Wren of the Lantern Wardens’ scene' }).click();
        await expect(page.getByRole('note')).toHaveAttribute('aria-label', /^Sam’s view of /);
        await page.getByRole('button', { name: /^Caller:/ }).click();
        await page.getByRole('button', { name: 'Notes', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Notes' });
        await expect(sheet.getByText('Nothing written yet.')).toBeVisible();
        await expect(sheet.getByRole('textbox')).toHaveCount(0);
        await shot(page, 'notes-gm-view');
        await clean(page);
      });

      // Purpose (messy data): a page longer than the screen scrolls inside its box; the sheet and its ✕ stay in view.
      test('Notes, a very long page', async ({ page }) => {
        await openScene(page, '&party=five');
        await facts(page).getByRole('button', { name: /^Caller/ }).click();
        await page.getByRole('button', { name: 'Notes', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Notes' });
        await sheet.getByRole('textbox').fill(`${'Thelongestwordthereeverwasonapage'.repeat(4)}\n${'The reeve wants the ledger.\n'.repeat(120)}`);
        await expect(sheet.getByText('Saved')).toBeVisible();
        const close = (await sheet.getByRole('button', { name: 'Close' }).boundingBox())!;
        expect(close.y).toBeGreaterThanOrEqual(0);
        await shot(page, 'notes-long');
        await clean(page);
      });

      // Purpose (SB17 "Summary"; 97-P18): the head, the boxes and the rings of another's character, and a status's own
      // sheet from its ring, in its own form.
      test('another character', async ({ page }) => {
        await openScene(page, '&party=five');
        await page.locator('.party-circle').filter({ hasText: /^A/ }).first().click();
        const card = page.getByRole('dialog', { name: /^Ash/ });
        await expect(card).toBeVisible();
        const rings = card.getByRole('group', { name: 'Statuses' }).getByRole('button');
        for (const ring of await allOf(rings, { atLeast: 1 })) expect((await ring.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await shot(page, 'summary');
        await clean(page);
        await rings.first().click();
        const status = page.getByRole('dialog').last();
        await expect(page.getByRole('dialog')).toHaveCount(2);
        await expect(status).not.toHaveClass(/dialog--sheet-page/);
        await shot(page, 'summary-status');
        await clean(page);
      });

      // Purpose (97-P18's two boxes): where the campaign tracks a load, Hit points and Movement stand side by side, and a
      // status with an end shows its time on its ring.
      test('another character, with a load', async ({ page }) => {
        await openScene(page, '&p1=timed&friend=timed', /The Storm Lantern Road/);
        await page.locator('.party-circle').filter({ hasText: /^M/ }).first().click();
        const card = page.getByRole('dialog', { name: 'Moss Underweir' });
        await expect(card.getByText('Movement')).toBeVisible();
        const [hp, movement] = [(await card.locator('.summary__box').nth(0).boundingBox())!, (await card.locator('.summary__box').nth(1).boundingBox())!];
        expect(Math.abs(hp.y - movement.y)).toBeLessThanOrEqual(1);
        expect(Math.abs(hp.width - movement.width)).toBeLessThanOrEqual(1);
        await shot(page, 'summary-load');
        await clean(page);
      });

      // Purpose (97-Q9's banner): the caller's summary has the banner, clear of ✕.
      test('another character, the caller', async ({ page }) => {
        await openScene(page, '&caller=other');
        await page.locator('.party-circle').filter({ hasText: /^A/ }).first().click();
        const card = page.getByRole('dialog', { name: /^Ash/ });
        const banner = (await card.getByRole('img', { name: 'Caller' }).boundingBox())!;
        expect(banner.x + banner.width).toBeLessThanOrEqual((await card.getByRole('button', { name: 'Close' }).boundingBox())!.x + 1);
        await shot(page, 'summary-caller');
        await clean(page);
      });

      // Purpose (messy data): a long name wraps beside its portrait and leaves ✕ alone.
      test('another character, a long name', async ({ page }) => {
        await openScene(page, '&party=five&bonus=1');
        await page.locator('.party-circle').filter({ hasText: /^B/ }).first().click();
        const card = page.getByRole('dialog', { name: /^Bram the Lamplighter/ });
        const name = (await card.getByRole('heading').first().boundingBox())!;
        const close = (await card.getByRole('button', { name: 'Close' }).boundingBox())!;
        expect(name.x + name.width <= close.x + 1 || name.y >= close.y + close.height - 1).toBe(true);
        await expect(card).toContainText('999 temporary');
        await shot(page, 'summary-long');
        await clean(page);
      });
    });
  }
}
