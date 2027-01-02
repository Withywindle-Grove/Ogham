// Your characters and the Party page in the standard look (#2518; project files 2479/6-characters-party, approved by
// Francis 2026-12-29), in a real browser on the app's own screens (src/testing/layoutPartyPage.ts). What it checks:
//   1. Your characters: each card a raised tile; Remove and Edit in its foot, of one size, 8 px apart, Edit with its
//      quill at the right; one button alone fills the foot; "+ Make another character" is an ordinary button.
//   2. The Party page: "Party" red and 24 px, a party's own name black; each list on a tile, a thin line between its
//      rows and none under the last; the buttons of a row on one side (a tablet) or under the name (a phone).
//   3. The states that were not drawn: many cards, none, archived ones, Remove's question, asks, invitations, a party of
//      ten, and the reads that fail.
//   4. At 1180 and 375 px, light and dark, and in Larger text: no old typeface, no sideways scroll, no small tap, axe
//      clean. Each test saves its pictures.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';

const box = async (locator: Locator) => (await locator.boundingBox())!;

/** No old typeface in any word that shows, the page's own checks, and the picture, whole. */
async function checked(page: Page, name: string) {
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    return document.fonts.ready;
  });
  await waitForSettled(page, name);
  const old = await page.evaluate(() =>
    // Not the pop-up from a button: a shared part on every page, whose typeface is not this ticket's.
    [...document.querySelectorAll('body *:not(.button-tip *)')]
      .filter((el) => el.getClientRects().length > 0 && [...el.childNodes].some((n) => n.nodeType === 3 && /\p{L}{2}/u.test(n.textContent ?? '')))
      .filter((el) => !/^"?(Bitter|Alegreya Sans SC)/.test(getComputedStyle(el).fontFamily))
      .map((el) => `${getComputedStyle(el).fontFamily.slice(0, 20)}: ${el.textContent!.trim().slice(0, 40)}`),
  );
  expect(old).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  // The window as high as the page, so the top row, which sticks, stands once and at the top.
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.width, height: Math.max(size.height, await page.evaluate(() => document.documentElement.scrollHeight)) });
  await waitForSettled(page, name);
  await page.screenshot({ path: `test-results/layout-screens/2518-${name}.png` });
  await page.setViewportSize(size);
}

async function openCampaign(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&full=1&${query}`);
  await page.getByRole('button', { name: /The Fen Ledger/ }).click();
}

/** The campaign's menu: `item` opens its page. */
async function open(page: Page, query: string, item: 'Your characters' | 'Party', before?: () => Promise<unknown>) {
  await openCampaign(page, query);
  // The first open on a cold dev server can take more than the usual 5 s.
  await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click({ timeout: 20_000 });
  await before?.();
  await page.locator('.dialog--drawer').getByRole('button', { name: item, exact: true }).click();
  await expect(page.locator(item === 'Party' ? '.player' : '.characters-page')).toBeVisible();
}

/** The pop-up of Found it stands whole on the screen and covers no label and no field of its form (#2544). */
async function clearOfTheName(page: Page) {
  const tip = page.locator('.button-tip');
  await expect(tip).toBeInViewport({ ratio: 1 });
  const at = await box(tip);
  for (const part of await allOf(page.getByRole('form', { name: 'Found a party' }).locator('label, input, [role="switch"]'), { atLeast: 2 })) {
    const b = await box(part);
    expect(b.y + b.height <= at.y || b.y >= at.y + at.height).toBe(true);
  }
}

const cardOf = (page: Page, name: string) => page.locator('.character-card').filter({ hasText: name });

/** A thin, solid line over every row of a tile but the first, and none under the last. */
async function linesBetween(rows: Locator, count: number) {
  await expect(rows).toHaveCount(count);
  for (const [at, row] of (await allOf(rows, { atLeast: count })).entries()) {
    const line = await row.evaluate((el) => {
      const s = getComputedStyle(el);
      return [parseFloat(s.borderTopWidth) > 0 ? s.borderTopStyle : 'none', parseFloat(s.borderBottomWidth)];
    });
    expect(line).toEqual([at === 0 ? 'none' : 'solid', 0]);
  }
}

for (const width of [1180, 375] as const) {
  const phone = width === 375;
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${width}-${scheme}`;
    test.describe(`Your characters and the Party page (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: the approved picture: one card, Remove and Edit in its foot, then the party's list.
      test('Your characters, one card', async ({ page }) => {
        await open(page, '', 'Your characters');
        const card = cardOf(page, 'Playing, level 3');
        await expect(card).toHaveClass(/tile-surface/);
        const remove = card.getByRole('button', { name: 'Remove Tamsin Reedwater' });
        const edit = card.getByRole('button', { name: 'Edit Tamsin Reedwater' });
        await expect(edit.locator('svg')).toBeVisible();
        const [tile, left, right] = await Promise.all([card, remove, edit].map(box));
        for (const b of [left!, right!]) expect(b.height).toBeCloseTo(56, 0);
        expect(left!.width).toBeCloseTo(right!.width, 0);
        expect(right!.x - left!.x - left!.width).toBeCloseTo(8, 0);
        expect(left!.x - tile!.x).toBeCloseTo(16, 0);
        expect(tile!.x + tile!.width - right!.x - right!.width).toBeCloseTo(16, 0);
        for (const name of ['+ Make another character', 'Setting rules']) {
          const button = page.getByRole('button', { name });
          await expect(button).toHaveClass(/button-secondary/);
          expect(await button.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe('solid');
          const b = await box(button);
          expect(b.height).toBeCloseTo(56, 0);
          expect(b.width).toBeCloseTo(tile!.width, 0);
        }
        await linesBetween(page.locator('.party__row'), 1);
        await checked(page, `your-characters-${at}`);
      });

      // Purpose 1, by keyboard: from Remove, Tab goes to Edit; Enter opens the form, and Cancel comes back to the card.
      test('Remove and Edit by keyboard', async ({ page }) => {
        await open(page, '', 'Your characters');
        const remove = page.getByRole('button', { name: 'Remove Tamsin Reedwater' });
        await remove.focus();
        await page.keyboard.press('Enter');
        const asks = page.getByRole('group', { name: 'Remove Tamsin Reedwater' });
        await expect(asks).toContainText('Remove Tamsin Reedwater from The Fen Ledger?');
        // No box in a tile.
        expect(await asks.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth))).toBe(0);
        await checked(page, `remove-asks-${at}`);
        await asks.getByRole('button', { name: 'Cancel' }).press('Enter');
        await remove.focus();
        await page.keyboard.press('Tab');
        await expect(page.getByRole('button', { name: 'Edit Tamsin Reedwater' })).toBeFocused();
        await page.keyboard.press('Enter');
        await page.getByRole('button', { name: 'Cancel' }).first().click();
        await expect(remove).toBeVisible();
      });

      // Purpose 3: every kind of card, a very long name and level 999, and the archived ones open.
      test('Your characters, many cards', async ({ page }) => {
        await open(page, 'cards=many', 'Your characters');
        // Five to play, wait or finish, and the archived one, folded.
        await expect(page.locator('.character-card')).toHaveCount(6);
        for (const [card, words] of [['Odo', ['Delete', 'Edit']], ['Your GM sent them back', ['Delete']], ['Not sent yet', ['Delete']]] as const) await expect(cardOf(page, card).locator('.character-card__actions button')).toHaveText([...words]);
        const alone = cardOf(page, 'Not sent yet');
        expect((await box(alone.getByRole('button', { name: 'Delete Rush' }))).width).toBeCloseTo((await box(alone)).width - 32, 0);
        await page.getByText('Archived characters (1)').click();
        await expect(cardOf(page, 'Old Harrow').locator('.character-card__actions button')).toHaveText(['Download a copy', 'Delete permanently']);
        await linesBetween(page.locator('.party__row'), 2);
        await checked(page, `many-${at}`);
      });

      // Purpose 3: no character in play, the page's one main button, and an empty party.
      test('Your characters, none', async ({ page }) => {
        await openCampaign(page, 'cards=none');
        await expect(page.getByText('No one is in the ledger yet. Make your first character.')).toBeVisible({ timeout: 20_000 });
        await expect(page.getByText('No approved characters yet.')).toBeVisible();
        await checked(page, `none-${at}`);
      });

      // Purpose 3: the party's list can't be read, then the Party page: each says so in the error's band.
      test('the reads that fail', async ({ page }) => {
        const fail = () => page.evaluate(() => (window as unknown as { __partiesUnread: () => void }).__partiesUnread());
        await open(page, 'ownParty=one', 'Your characters', fail);
        await expect(page.getByRole('alert')).toContainText("Couldn't load the party.");
        await checked(page, `list-unread-${at}`);
        await open(page, 'ownParty=one', 'Party', fail);
        await expect(page.getByRole('alert')).toContainText('Couldn’t open the parties.');
        await checked(page, `party-unread-${at}`);
      });

      // Purpose 3: the player's characters can't be read at all: the page says so, with Try again.
      test('the characters that fail to read', async ({ page }) => {
        await page.goto('/layout.html?as=player&full=1&cards=none&unread=scene_for_players');
        // The campaign list reads the characters too: they fail only once it shows.
        const campaign = page.getByRole('button', { name: /The Fen Ledger/ });
        await expect(campaign).toBeVisible({ timeout: 20_000 });
        await page.evaluate(() => (window as unknown as { __charactersUnread: () => void }).__charactersUnread());
        await campaign.click();
        await expect(page.getByText('Couldn\'t load your characters. Check your connection and try again.')).toBeVisible({ timeout: 20_000 });
        await expect(page.getByRole('button', { name: 'Try again' }).first()).toBeVisible();
        await checked(page, `characters-unread-${at}`);
      });

      // Purpose 2: the approved picture: no party yet; Found it with no name says why.
      test('the Party page, no party yet', async ({ page }) => {
        await open(page, '', 'Party');
        const title = page.getByRole('heading', { name: 'Party', exact: true, level: 1 });
        await expect(title).toHaveCSS('font-size', '24px');
        expect(await title.evaluate((el) => {
          const probe = document.createElement('i');
          probe.style.color = 'var(--book-label)';
          document.body.append(probe);
          const red = getComputedStyle(probe).color;
          probe.remove();
          return getComputedStyle(el).color === red;
        })).toBe(true);
        const [tile, found] = await Promise.all([page.locator('.party-page__tile'), page.getByRole('button', { name: 'Found it' })].map(box));
        expect(found!.width).toBeCloseTo(tile!.width, 0);
        expect(found!.height).toBeCloseTo(56, 0);
        await checked(page, `party-found-${at}`);
        await page.getByRole('button', { name: 'Found it' }).click();
        await expect(page.getByText('The party needs a name. Type one above, then found it.')).toBeVisible();
        await clearOfTheName(page);
        await checked(page, `party-needs-name-${at}`);
      });

      // Purpose 2 (#2544): with co-founders to pick too, the pop-up covers neither a label nor a field of the form.
      test('the Party page, no name yet, with co-founders to pick', async ({ page }) => {
        await open(page, 'ownParty=others', 'Party');
        const found = page.getByRole('button', { name: 'Found it' });
        await found.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await found.click();
        await clearOfTheName(page);
        await page.screenshot({ path: `test-results/layout-screens/2544-needs-name-cofounders-${at}.png` });
      });

      // Purpose 2: the approved picture: a party of one, its name black.
      test('the Party page, a party of one', async ({ page }) => {
        await open(page, 'ownParty=one', 'Party');
        const title = page.getByRole('heading', { name: 'The Lantern Wardens' });
        expect(await title.evaluate((el) => getComputedStyle(el).color === getComputedStyle(document.body).color)).toBe(true);
        await linesBetween(page.locator('.party-page__row'), 1);
        await checked(page, `party-${at}`);
      });

      // Purpose 3: a party of ten with a very long name.
      test('the Party page, a party of ten', async ({ page }) => {
        await open(page, 'ownParty=ten', 'Party');
        await linesBetween(page.locator('.party-page__row'), 10);
        await checked(page, `party-ten-${at}`);
      });

      // Purpose 3: who asks to join and whom to invite: answers beside the name, or on a phone under it; each in its tile.
      test('the Party page, asking to join and Invite', async ({ page }) => {
        await open(page, 'ownParty=asks', 'Party');
        const wren = page.getByRole('group', { name: 'Wren asks to join' });
        const [who, yes, no] = await Promise.all([wren.locator('.party-page__who'), wren.getByRole('button', { name: 'Accept' }), wren.getByRole('button', { name: 'Decline' })].map(box));
        expect(yes!.width).toBeCloseTo(no!.width, 0);
        expect(yes!.height).toBeCloseTo(no!.height, 0);
        if (phone) expect(yes!.y).toBeGreaterThanOrEqual(who!.y + who!.height);
        else expect(yes!.x).toBeGreaterThan(who!.x + who!.width);
        for (const button of await allOf(page.locator('.party-page__row button'), { atLeast: 6 })) expect(await button.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        // Each button shows "Invite" alone; its accessible name still says who (Francis, 29 Dec 2026).
        // Who already asks to join has no Invite (Francis, 30 Dec 2026): only the one who has not asked.
        await expect(page.getByRole('button', { name: /^Invite / })).toHaveText(['Invite']);
        await expect(page.getByRole('button', { name: 'Invite Watercraftmanshipreadingwarden', exact: true })).toHaveText('Invite');
        await expect(page.getByRole('region', { name: 'Invite', exact: true }).getByText('Wren', { exact: true })).toHaveCount(0);
        await checked(page, `party-asks-${at}`);
        await wren.getByRole('button', { name: 'Accept' }).click();
        await expect(page.getByRole('region', { name: 'Members' }).getByRole('listitem')).toHaveCount(2);
        await page.getByRole('button', { name: 'Take back the invite' }).click();
        await expect(page.getByRole('button', { name: 'Invite Odo' })).toBeVisible();
      });

      // Purpose 3: with no party: invitations, co-founders to pick, and the parties to join.
      test('the Party page, invitations and Ask to join', async ({ page }) => {
        await open(page, 'ownParty=others', 'Party');
        await page.getByRole('switch', { name: 'Wren' }).click();
        await expect(page.getByRole('switch', { name: 'Wren' })).toBeChecked();
        await expect(page.getByRole('group', { name: /^Invitation from/ })).toHaveCount(2);
        // A party that already invited the player has no Ask to join (Francis, 30 Dec 2026).
        await expect(page.getByRole('button', { name: /^Ask to join / })).toHaveText(['Ask to join']);
        await expect(page.getByRole('button', { name: 'Ask to join The Sluice Keepers', exact: true })).toHaveText('Ask to join');
        await expect(page.getByRole('region', { name: 'Ask to join', exact: true }).getByText('The Lantern Wardens')).toHaveCount(0);
        await checked(page, `party-others-${at}`);
        await page.getByRole('button', { name: 'Take back the request' }).click();
        await expect(page.getByRole('button', { name: 'Ask to join The Reed Lanterns' })).toBeVisible();
      });

      // Purpose 4: Larger text, the fullest state of each page.
      test('Larger text', async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await open(page, 'cards=many', 'Your characters');
        await checked(page, `many-larger-${at}`);
        await open(page, 'ownParty=asks', 'Party');
        await checked(page, `party-asks-larger-${at}`);
        await open(page, 'ownParty=others', 'Party');
        await checked(page, `party-others-larger-${at}`);
      });
    });
  }
}
