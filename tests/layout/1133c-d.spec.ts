// #1133 rules 3 and 4, group d (party, mentors, town; branch la-1133c-d; Francis took the list's advice on 19 Dec 2026,
// built without a drawing under #1133's waiver and approved from these pictures). In a real browser, on the layout
// page's invented campaign (src/testing/layoutHarness.tsx), at the tablet's 1180 × 820 and a phone's 375 × 812, light:
//   * the GM's Parties: Rename and Delete draw their icons left of the words (R3-4);
//   * the player's Party page in a party: Invite (R3-7); in no party (`&partyless=1`): Accept and Decline on an
//     invitation (R3-6), Ask to join and Take back the request (R3-8);
//   * Share party XP, capped: the ⓘ after "Capped, N lost", no line under the split; Keep with its tick (R3-45, R4-43);
//   * XP from the GM: the ⓘ after the form's title, no line (R4-44; std-21);
//   * the GM's Mentors: the ⓘ beside the heading, no line (R4-40);
//   * Share party XP with nothing waiting: "Nothing waiting." and its ⓘ (R4-42); the GM's New party form and an empty
//     party's Rename and Delete (R3-5, R3-4); the player's Invite and Take back the invite (R3-7); the GM's town with
//     no places, its ⓘ (R4-47) (review of #1436, finding 3);
//   * the town's Safety and encounters sheet (R4-48, R4-49), the GM's stay and activity cards (R3-48, R4-51), the
//     player's sale offer (R3-49), and the GM's empty Mentors list (`&mentors=none`, R4-41);
//   * each ⓘ tapped opens its pop-up (the capped one is not under the row's tap: review of #1436, finding 1).
// The scenes this spec adds to the layout page are in src/testing/layoutGroupD.ts.
// It saves pictures in test-results/layout-screens for Francis; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart, openDepart } from './depart.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

const picture = (page: Page, screen: string, width: number) => page.screenshot({ path: `test-results/layout-screens/1133c-d-${screen}-${width}-light.png` });

async function sound(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Every button in the locator draws an svg as its first child: its icon, left of the word. */
async function iconsFirst(buttons: ReturnType<Page['getByRole']>) {
  const n = await buttons.count();
  expect(n).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) expect(await buttons.nth(i).evaluate((b) => b.firstElementChild?.tagName.toLowerCase())).toBe('svg');
}

async function menu(page: Page) {
  const bar = page.locator('.top-row').getByRole('button', { name: 'Menu' });
  const more = page.getByRole('button', { name: 'Character options' });
  await expect(bar.or(more).first()).toBeVisible();
  if (await bar.count()) await bar.click();
  else await more.click();
}

async function shareSheet(page: Page, flag: 'capped' | '1' = 'capped') {
  await page.goto(`/layout.html?as=gm&share=${flag}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
  await page.getByRole('button', { name: 'Start session' }).click();
  await openDepart(page);
  await departStart(page);
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.getByRole('button', { name: 'End expedition' }).click();
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await expect(card).toBeVisible();
  await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
  await card.getByRole('button', { name: /^Share party XP, / }).click();
  const sheet = page.getByRole('dialog', { name: 'Share party XP' });
  await expect(sheet).toBeVisible();
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  for (const name of ['Odo', 'Bartholomew Reedwater-Finch of the Lower Fens']) {
    const circle = sheet.getByRole('button', { name: `${name}, Full share` });
    if ((await circle.count()) > 0 && (await circle.getAttribute('aria-pressed')) === 'false') await circle.click();
  }
  return sheet;
}

for (const size of SIZES) {
  test.describe(`#1133 group d (${size.width} px, light)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: size.width, height: size.height });
    });

    // Purpose (R3-4): each party row's Rename (and Delete, where a row has one) draws its icon left of the words.
    test('the GM’s Parties', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await openTab(page, 'Players');
      const heading = page.getByRole('heading', { name: 'Parties' });
      await expect(heading).toBeVisible();
      await iconsFirst(page.locator('.companies__row').getByRole('button', { name: /^(Rename|Delete) / }));
      await heading.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-parties', size.width);
      await sound(page);
    });

    // Purpose (R3-7): the player's Party page, Wren in a party, draws each Invite button with its icon.
    test('the player’s Party page', async ({ page }) => {
      await page.goto('/layout.html?as=player');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await menu(page);
      await page.getByRole('button', { name: 'Party', exact: true }).click();
      const party = page.getByRole('region', { name: 'Party' });
      await expect(party).toBeVisible();
      await iconsFirst(party.getByRole('button', { name: /^Invite / }));
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'player-party', size.width);
      await sound(page);
    });

    // Purpose (R3-6, R3-8; delta review of #1436, finding 1): Wren in no party, invited by the Reed Lanterns: Accept and
    // Decline draw their icons; Ask to join draws its icon, and once tapped Take back the request draws its own.
    test('the player’s Party page, in no party', async ({ page }) => {
      await page.goto('/layout.html?as=player&partyless=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await menu(page);
      await page.getByRole('button', { name: 'Party', exact: true }).click();
      const party = page.getByRole('region', { name: 'Party' });
      const invitation = party.getByRole('group', { name: 'Invitation from The Reed Lanterns' });
      await expect(invitation).toBeVisible();
      await iconsFirst(invitation.getByRole('button', { name: /^(Accept|Decline)$/ }));
      const ask = party.getByRole('button', { name: 'Ask to join The Sluice Gate Company' });
      await iconsFirst(ask);
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'player-party-invited-in', size.width);
      await sound(page);
      await ask.click();
      const takeBack = party.getByRole('button', { name: 'Take back the request' }).first();
      await expect(takeBack).toBeVisible();
      await iconsFirst(party.getByRole('button', { name: 'Take back the request' }));
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await takeBack.evaluate((b) => b.scrollIntoView({ block: 'center' }));
      await picture(page, 'player-party-asked', size.width);
      await sound(page);
    });

    // Purpose (R3-45, R4-43; std-21): the capped row's "Capped, N lost" has its ⓘ after it, no capped line stands under the split, Keep has its
    // tick, and a tap on the ⓘ opens "Why it is capped", not the row's where-from (review of #1436, finding 1).
    test('Share party XP, capped', async ({ page }) => {
      const sheet = await shareSheet(page);
      const split = sheet.getByRole('table', { name: 'The split' });
      await expect(sheet.getByText(/^Capped: one level at a time\./)).toHaveCount(0);
      const info = split.getByRole('button', { name: /^Capped: one level at a time\. / });
      await expect(info).toBeVisible();
      await iconsFirst(split.getByRole('button', { name: /^Keep: / }));
      await split.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'share-xp-capped', size.width);
      await sound(page);
      // A real pointer tap at the ⓘ's centre: the row's stretched tap must not take it.
      await info.click();
      const why = page.getByRole('dialog', { name: 'Why it is capped' });
      await expect(why).toBeVisible();
      await expect(why.getByText(/^Capped: one level at a time\./)).toBeVisible();
      // The ⓘ and Keep stand 8 px apart, side by side or one above the other (06: 8 px between targets; delta review of
      // #1436, nit 5).
      await page.keyboard.press('Escape');
      const infoBox = (await info.boundingBox())!;
      const keepBox = (await split.getByRole('button', { name: /^Keep: / }).first().boundingBox())!;
      expect(Math.max(keepBox.x - (infoBox.x + infoBox.width), keepBox.y - (infoBox.y + infoBox.height))).toBeGreaterThanOrEqual(8);
    });

    // Purpose (R4-44): XP from the GM shows no line about where the XP goes; its ⓘ does.
    test('XP from the GM', async ({ page }) => {
      const sheet = await shareSheet(page);
      await sheet.getByRole('button', { name: 'XP from the GM' }).click();
      const form = page.getByRole('dialog', { name: 'XP from the GM' });
      await expect(form).toBeVisible();
      await expect(form.getByText('Joins party XP and is shared out with the rest. The log says why.')).toHaveCount(0);
      await expect(form.getByRole('button', { name: 'Joins party XP and is shared out with the rest. The log says why.' })).toBeVisible();
      await picture(page, 'xp-from-gm', size.width);
      await sound(page);
    });

    // Purpose (R4-42; review of #1436, finding 3): with nothing waiting the sheet says "Nothing waiting." and its ⓘ, no
    // second sentence on the face; the ⓘ opens "Where party XP comes from" with it.
    test('Share party XP, nothing waiting', async ({ page }) => {
      const sheet = await shareSheet(page, '1');
      expect(await page.evaluate(() => (window as unknown as { __partyXpTakenOut: () => Promise<string> }).__partyXpTakenOut())).toBe('ok');
      await expect(sheet.locator('.share-xp__nothing')).toContainText('Nothing waiting.');
      await expect(sheet.getByText(/gathers here/)).toHaveCount(0);
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'share-xp-nothing', size.width);
      await sound(page);
      await sheet.getByRole('button', { name: 'XP from foes, finds and treasure gathers here until the party is back in a safe place.' }).click();
      await expect(page.getByRole('dialog', { name: 'Where party XP comes from' })).toBeVisible();
    });

    // Purpose (R3-5, R3-4; review of #1436, finding 3): the GM's New party form draws Create party and Cancel with their
    // icons; a new party with no one in it draws Rename and Delete with theirs.
    test('the GM’s new party form, and an empty party', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await openTab(page, 'Players');
      await expect(page.getByRole('heading', { name: 'Parties' })).toBeVisible();
      await page.getByRole('button', { name: 'Parties options' }).click();
      await page.getByRole('button', { name: 'New party (GM)' }).click();
      const form = page.getByRole('form', { name: 'New party' });
      await expect(form).toBeVisible();
      await form.getByLabel('Party name').fill('The Reed Lanterns of the Long Causeway and the Drowned Bell');
      await iconsFirst(form.getByRole('button', { name: /^(Create party|Cancel)$/ }));
      await form.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-party-form', size.width);
      await sound(page);
      await form.getByRole('button', { name: 'Create party' }).click();
      // The party's own row (a character's row names its party too, in its picker).
      const row = page.locator('.companies__row').filter({ has: page.locator('.gm__row-name', { hasText: 'The Reed Lanterns of the Long Causeway' }) });
      await expect(row.getByRole('button', { name: /^Delete / })).toBeVisible();
      await iconsFirst(row.getByRole('button', { name: /^(Rename|Delete) / }));
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await row.scrollIntoViewIfNeeded();
      await picture(page, 'gm-parties-empty', size.width);
      await sound(page);
    });

    // Purpose (R3-7; review of #1436, finding 3): on the player's Party page, Invite and, once sent, Take back the invite
    // each draw their icon left of the words.
    test('the player’s Party page, an invite sent', async ({ page }) => {
      await page.goto('/layout.html?as=player');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await menu(page);
      await page.getByRole('button', { name: 'Party', exact: true }).click();
      const invite = page.getByRole('region', { name: 'Party' }).getByRole('group', { name: 'Invite' }).or(page.locator('section[aria-label="Invite"]')).first();
      await expect(invite).toBeVisible();
      await iconsFirst(invite.getByRole('button', { name: /^Invite / }));
      await invite.getByRole('button', { name: /^Invite / }).first().click();
      await expect(invite.getByRole('button', { name: 'Take back the invite' })).toBeVisible();
      await iconsFirst(invite.getByRole('button', { name: 'Take back the invite' }));
      await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
      await invite.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'player-party-invited', size.width);
      await sound(page);
    });

    // Purpose (R4-47; review of #1436, finding 3): a town with no places says "The setting lists no shops or lodgings."
    // and an ⓘ; the ⓘ opens "Shops and lodgings" with the second sentence.
    test('the GM’s town with no places', async ({ page }) => {
      await page.goto('/layout.html?as=gm&gmTown=under&townPlaces=0');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      const places = page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
      await expect(places.getByText('The setting lists no shops or lodgings.')).toBeVisible();
      await expect(places.getByText(/An adventure's town adds its own/)).toHaveCount(0);
      await places.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-town-no-places', size.width);
      await sound(page);
      await places.getByRole('button', { name: "An adventure's town adds its own." }).click();
      await expect(page.getByRole('dialog', { name: 'Shops and lodgings' })).toBeVisible();
    });

    // Purpose (R4-48, R4-49; review of #1436, finding 3): the town's Safety and encounters sheet, between expeditions,
    // lists its check with an ⓘ beside Encounters (not the line "They come due only during an expedition.") and has no
    // "Each change is logged" line; the ⓘ opens "When these checks come due".
    test('the GM’s town Safety and encounters', async ({ page }) => {
      await page.goto('/layout.html?as=gm&gmTown=between&townChecks=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await page.getByRole('button', { name: /^Safety and encounters/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Safety and encounters' });
      await expect(sheet.getByText(/Street trouble/)).toBeVisible();
      await expect(sheet.getByText('They come due only during an expedition.')).toHaveCount(0);
      await expect(sheet.getByText(/Each change is logged/)).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-town-safety', size.width);
      await sound(page);
      await sheet.getByRole('button', { name: 'They come due only during an expedition.' }).click();
      await expect(page.getByRole('dialog', { name: 'When these checks come due' })).toBeVisible();
    });

    // Purpose (R3-48, R4-51; review of #1436, finding 3): the GM's stay and town activity cards draw Yes, Not available
    // and No with their icons left of the words; the activity card's note how-to is an ⓘ under the note field, and
    // "Money is in words until purses." is gone.
    test('the GM’s town request cards', async ({ page }) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&townAsks=gm');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await expect(page.locator('.place-page__name')).toBeVisible();
      await openTab(page, 'Players');
      const waiting = page.getByRole('region', { name: 'Waiting for you' });
      await expect(waiting).toBeVisible();
      for (const [card, buttons, screen] of [
        // The stay card's row reads "asks: A bed at the Eel and Lantern" folded, "asks to stay: The Eel and Lantern" open.
        [/Eel and Lantern/, /^(Yes|Not available)$/, 'gm-town-stay'],
        [/A night of carousing/, /^(Yes|No)$/, 'gm-town-activity'],
      ] as const) {
        await waiting.getByText(card).first().click();
        const open = waiting.locator('.waiting-open');
        await expect(open.getByRole('button', { name: buttons }).first()).toBeVisible();
        await iconsFirst(open.getByRole('button', { name: buttons }));
        await expect(open.getByText(/until purses/)).toHaveCount(0);
        await expect(open.getByText(/Tell them what comes of it/)).toHaveCount(0);
        // The answer buttons at the screen's middle, so a phone's picture shows them clear of the tab bar.
        await open.getByRole('button', { name: /^Yes$/ }).evaluate((b) => b.scrollIntoView({ block: 'center' }));
        await page.evaluate(() => document.fonts.ready);
        await picture(page, screen, size.width);
        await sound(page);
      }
      const open = waiting.locator('.waiting-open');
      await open.getByRole('button', { name: 'Tell them what comes of it: your note goes with the answer.' }).click();
      await expect(page.getByRole('dialog', { name: 'A note for them' })).toBeVisible();
    });

    // Purpose (R3-49; review of #1436, finding 3): the player's sale offer card draws Accept with the two coins and
    // Decline with the cross, left of the words.
    test('the player’s sale offer', async ({ page }) => {
      await page.goto('/layout.html?as=player&placePage=spot&session=running&townAsks=offer');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await openTab(page, 'Scene');
      const yours = page.getByRole('region', { name: 'Your requests' });
      await expect(yours).toBeVisible();
      await iconsFirst(yours.getByRole('button', { name: /^(Accept|Decline)$/ }));
      await yours.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'player-sale-offer', size.width);
      await sound(page);
    });

    // Purpose (R4-40): the Mentors heading has its ⓘ and no line beside it.
    test('the GM’s Mentors', async ({ page }) => {
      await page.goto('/layout.html?as=gm&p1=1&levelUp=downtime&training=gm');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      const mentors = page.getByRole('region', { name: 'Mentors' });
      await expect(mentors).toBeVisible();
      await expect(mentors.getByText('From your packs and people you marked')).toHaveCount(0);
      await expect(mentors.getByRole('button', { name: 'From your packs and people you marked' })).toBeVisible();
      await mentors.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-mentors', size.width);
      await sound(page);
    });

    // Purpose (R4-41; delta review of #1436, finding 1): an empty Mentors list says "No mentors yet." alone; the ⓘ beside
    // Mark a person as a mentor, 8 px from it, opens "Who trains".
    test('the GM’s Mentors, none yet', async ({ page }) => {
      await page.goto('/layout.html?as=gm&p1=1&levelUp=downtime&training=gm&mentors=none');
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      const mentors = page.getByRole('region', { name: 'Mentors' });
      await expect(mentors.getByText('No mentors yet.', { exact: true })).toBeVisible();
      await expect(mentors.getByText(/A pack names them/)).toHaveCount(0);
      const info = mentors.getByRole('button', { name: 'A pack names them where its people train others.' });
      await expect(info).toBeVisible();
      const mark = await mentors.getByRole('button', { name: 'Mark a person as a mentor' }).boundingBox();
      const infoBox = await info.boundingBox();
      // Side by side, at least 8 px apart (06: 8 px between targets); wrapped under it, the row's gap keeps 8 px too.
      if (Math.abs(infoBox!.y - mark!.y) < mark!.height / 2) expect(infoBox!.x - (mark!.x + mark!.width)).toBeGreaterThanOrEqual(8);
      else expect(infoBox!.y - (mark!.y + mark!.height)).toBeGreaterThanOrEqual(8);
      await mentors.scrollIntoViewIfNeeded();
      await page.evaluate(() => document.fonts.ready);
      await picture(page, 'gm-mentors-none', size.width);
      await sound(page);
      await info.click();
      await expect(page.getByRole('dialog', { name: 'Who trains' })).toBeVisible();
    });
  });
}
