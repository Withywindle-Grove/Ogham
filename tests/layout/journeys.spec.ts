// The key journeys (docs/06 "Key journeys", ruled 2026-10-25): each one clicked through in a real browser, counting
// taps and screen changes against its budget. A change that goes over budget fails the build. Journeys whose screens
// aren't built yet are written as pending (test.fixme) with their budgets, and switch on when those screens land:
// remove the fixme and fill in the steps.
//   A tap is any click or selection the person makes; typing isn't counted.
//   A screen change is the page's main heading (h1) changing; a sheet or dialog over the page isn't one.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { expectTab, openTab } from './playerTabs.ts';
import { departStart, openDepart } from './depart.ts';
import { ANY_SETTLEMENT, endSheet } from './endExpedition.ts';
import { stepTile } from './gmTiles.ts';

interface Budget {
  taps: number;
  screens: number;
}

/** Counts a journey's taps and screen changes. */
class Journey {
  taps = 0;
  screens = 0;
  private screen = '';
  constructor(private readonly page: Page) {}

  private async heading(): Promise<string> {
    return this.page.evaluate(() => document.querySelector('h1')?.textContent?.trim() ?? '');
  }

  /** Where the journey starts: taps to get here aren't counted. */
  async start() {
    this.screen = await this.heading();
  }

  private async after() {
    this.taps += 1;
    await this.page.waitForTimeout(50);
    const now = await this.heading();
    if (now !== this.screen) {
      this.screens += 1;
      this.screen = now;
    }
  }

  async tap(target: Locator) {
    await target.click();
    await this.after();
  }

  async pick(select: Locator, label: string) {
    await select.selectOption({ label });
    await this.after();
  }

  expectWithin(budget: Budget) {
    expect.soft(this.taps, `taps (budget ${budget.taps})`).toBeLessThanOrEqual(budget.taps);
    expect(this.screens, `screen changes (budget ${budget.screens})`).toBeLessThanOrEqual(budget.screens);
  }
}

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches/ });

/**
 * The tap that opens Notices from the Menu bar, where a due check waits since the place page lost "Waiting for you"
 * (notices-for-the-gm, #1334; neither pop-up opens by itself). It adds one tap to journey 3 (4) and the Combined GM
 * turn (3 on a miss, 5 on a hit), as Francis ruled (nfg-1334-1; docs/06, Key journeys). On a phone Notices stands in
 * the top row (#1336, frame 92-P5), so both journeys run at both sizes.
 */
const NOTICES_TAP = 1;
const notices = (page: Page) => page.getByRole('button', { name: /^Notices, \d+ waiting$/ });

async function playerScreen(page: Page, flags = '') {
  await page.goto(`/layout.html?as=player${flags}`);
  await campaignRow(page).click();
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens' }).first()).toBeVisible();
}

/**
 * The GM's Scene tab (the console's Explore): the GM's campaign opens on it (ruled 2026-10-29), no tap needed. A new
 * campaign's band reads "No session yet" (st-2); `session` starts one first (S9: Next turn needs a session running).
 */
async function gmScene(page: Page, session = false) {
  await page.goto('/layout.html?as=gm');
  await campaignRow(page).click();
  await expectTab(page, 'Scene');
  await expect(page.getByRole('heading', { name: 'No session yet' })).toBeVisible();
  if (session) {
    await page.getByRole('button', { name: 'Start session' }).click();
    await expect(page.getByRole('button', { name: 'Start session' })).toHaveCount(0);
  }
}

async function pack(page: Page) {
  await playerScreen(page, '&new=pack');
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeVisible();
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1180, height: 820 },
] as const) {
  test.describe(`key journeys (${size.name})`, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test('1. Start a session (GM): 1 tap, 0 screen changes', async ({ page }) => {
      // Start session on the GM console (ruled 2026-10-29, D20; no "Time since last session?" question).
      await gmScene(page);
      const journey = new Journey(page);
      await journey.start();
      await journey.tap(page.getByRole('button', { name: 'Start session' }));
      // The band's session line names it (S1; on a phone the top bar names the campaign and the line is hidden, T8a).
      await expect(page.getByRole('button', { name: 'Start session' })).toHaveCount(0);
      if (size.name !== 'phone') await expect(page.getByRole('button', { name: /^Session 1\./ })).toBeVisible();
      journey.expectWithin({ taps: 1, screens: 0 });
    });

    test('2. Turn, nothing due (GM): 2 taps the first time, then 1, 0 screen changes', async ({ page }) => {
      // Move on, Next turn (97-G25, #1669); the small tiles stay open, so each turn after it is one tap. (The fallback
      // Dungeon mode has no checks, so nothing falls due.)
      await gmScene(page, true);
      await openDepart(page);
      await departStart(page);
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 1' })).toBeVisible();
      const journey = new Journey(page);
      await journey.start();
      await journey.tap(page.getByRole('button', { name: 'Move on' }));
      await journey.tap(page.getByRole('button', { name: 'Next turn' }));
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeVisible();
      journey.expectWithin({ taps: 2, screens: 0 });
      const next = new Journey(page);
      await next.start();
      await next.tap(page.getByRole('button', { name: 'Next turn' }));
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 3' })).toBeVisible();
      next.expectWithin({ taps: 1, screens: 0 });
    });

    test('3. Turn, a check due (GM): 4 taps with Notices, 0 screen changes', async ({ page }) => {
      // Next turn → Notices → a modifier → outcome on the reminder card (M5 step 6; ruled 2026-10-29: the ±1 chips sit
      // on the check's line, one tap). The harness's GM reminder is a check every 2 turns, so the second turn brings it.
      await gmScene(page, true);
      await openDepart(page);
      await departStart(page);
      await (await stepTile(page)).click();
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeVisible();
      const journey = new Journey(page);
      await journey.start();
      await journey.tap(page.getByRole('button', { name: 'Next turn' }));
      await journey.tap(notices(page));
      const due = page.getByRole('dialog', { name: 'Notices' }).getByRole('region', { name: 'Due' });
      await journey.tap(due.getByRole('button', { name: '+1 face, Wandering check' }));
      await expect(due.getByText('Roll 1d6, on 1–2')).toBeVisible();
      await journey.tap(due.getByRole('button', { name: 'Miss, Wandering check' }));
      await expect(page.getByText('Wandering check: a miss, next at turn 5')).toBeVisible();
      journey.expectWithin({ taps: 3 + NOTICES_TAP, screens: 0 });
    });

    test.fixme('4. Take damage (player): 2 taps, 0 screen changes', async () => {
      // The HP sheet with quick chips (component patterns 1): HP → chip (applies at once, Undo toast);
      // typed: HP → digits → "Take N damage".
    });

    test('5. Light a torch (player): 1–2 taps, 0 screen changes', async ({ page }) => {
      // Light (M5 step 7; lsc-3, page 91, 91-R2), on the new Player tab (page 99): Wren carries one light, rushlights, so
      // it's two taps: the light tile's ring, then the row "Light Rushlight" of "Light which?" (the pop-up is no screen change).
      await playerScreen(page, '&new=player');
      const journey = new Journey(page);
      await journey.start();
      const tile = page.locator('.player-tiles__light');
      await journey.tap(tile.getByRole('button', { name: /^Light / }));
      await journey.tap(page.getByRole('dialog', { name: 'Light which?' }).getByRole('button', { name: /^Light Rushlight/ }));
      // Once lit, the light stays in its tile with no Light heading, its 6 turns inside the ring.
      await expect(tile.locator('.light-ring__figure')).toHaveText('6');
      // No toast any more (#1337): the lit ring is the answer; Undo is the log's.
      await expect(page.getByText('Lit a rushlight.')).toHaveCount(0);
      await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
      journey.expectWithin({ taps: 2, screens: 0 });
    });

    test('6a. Give a single item (player): 4 taps, 1 screen change', async ({ page }) => {
      await pack(page);
      const journey = new Journey(page);
      await journey.start();
      await journey.tap(page.getByRole('button', { name: /^Chalk/ }));
      await journey.tap(page.getByRole('button', { name: 'Give Chalk' }));
      // The Party Stash has its own button (97-G27, #1672), so nobody needs choosing.
      await journey.tap(page.getByRole('dialog', { name: 'Give the Chalk' }).getByRole('button', { name: 'Send to party stash' }));
      // It's left the pack, and it stands in the Party Stash.
      await expect(page.getByRole('button', { name: /^Chalk/ })).toHaveCount(0);
      journey.expectWithin({ taps: 4, screens: 1 });
      await page.getByRole('button', { name: 'Party Stash' }).click();
      await expect(page.getByRole('dialog', { name: 'Party Stash' }).getByRole('button', { name: /^Chalk/ })).toBeVisible();
    });

    test('6b. Give part of a stack to someone (player): 5 taps, 1 screen change', async ({ page }) => {
      await pack(page);
      const journey = new Journey(page);
      await journey.start();
      await journey.tap(page.getByRole('button', { name: /^Reed arrows/ }));
      await journey.tap(page.getByRole('button', { name: 'Give Reed arrows' }));
      const give = page.getByRole('dialog', { name: /^Give Reed arrows/ });
      await journey.tap(give.getByRole('button', { name: 'Lower How many' }));
      await journey.tap(give.getByRole('radio', { name: 'Ash' }));
      await journey.tap(give.getByRole('button', { name: 'Give', exact: true }));
      await expect(page.getByText('Gave Reed arrows ×17 to Ash')).toBeVisible();
      journey.expectWithin({ taps: 5, screens: 1 });
    });

    test.fixme('7. Do an activity (GM): 4 taps, 0 screen changes', async () => {
      // M5b, day modes only (Act… in turn modes is in the parking lot, DG12): activity → who → outcome.
    });

    test('8. Write a log note (anyone): 3 taps plus typing, 0 screen changes', async ({ page }) => {
      await playerScreen(page);
      const journey = new Journey(page);
      await journey.start();
      // On a tablet Log is a row of the drawer's Sections (mpd-2, #1168): ≡ first, so one tap more than a phone's.
      const phone = size.width < 600;
      if (!phone) await journey.tap(page.locator('.top-row--menu-bar').getByRole('button', { name: 'Menu' }));
      const from = phone ? page : page.locator('.dialog--drawer:not(.dialog--preview)');
      await journey.tap(from.getByRole('button', { name: 'Log', exact: true }));
      await journey.tap(page.getByRole('button', { name: 'Write a note' }));
      await page.getByLabel('Note', { exact: true }).fill('The ferryman wanted two rations.');
      await journey.tap(page.getByRole('button', { name: 'Save note' }));
      await expect(page.getByText('The ferryman wanted two rations.').first()).toBeVisible();
      journey.expectWithin({ taps: phone ? 3 : 4, screens: 0 });
    });

    test.fixme('9. Show a picture (GM): 2 taps, 0 screen changes', async () => {
      // M8b, with Handouts (D26): Send → Send.
    });

    test('10. End the expedition with a full rest, away from a town (GM): 8 taps, 0 screen changes', async ({ page }) => {
      // ⋯ → End expedition → its sheet asks where the party is (#2251; 87-D1): Where → Other → (the name typed) Set
      // place → End expedition (summary with Undo, no confirm) → Notices, where the card waits at a place (#1334) →
      // Full rest (ruled 2026-10-29, D22). In a town: ⋯, End expedition, Notices, Full rest. No dungeon-exit rule
      // here, so no escape rolls (they arrive in M5 step 12).
      await gmScene(page, true);
      await openDepart(page);
      await departStart(page);
      await (await stepTile(page)).click();
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeVisible();
      const journey = new Journey(page);
      await journey.start();
      await journey.tap(page.getByRole('button', { name: 'Time options' }));
      await journey.tap(page.getByRole('button', { name: 'End expedition' }));
      const sheet = endSheet(page);
      await journey.tap(sheet.getByRole('button', { name: 'Where: Pick a place' }));
      await journey.tap(page.getByRole('button', { name: /^Other: / }));
      await page.getByRole('textbox', { name: "A place that isn't listed" }).fill(ANY_SETTLEMENT);
      await journey.tap(page.getByRole('button', { name: 'Set place' }));
      await journey.tap(sheet.getByRole('button', { name: 'End expedition' }));
      await journey.tap(page.getByRole('button', { name: /^Notices, \d+ waiting$/ }));
      // The card's line, not the toast's "Expedition ended. Took 10 minutes." (S19).
      await expect(page.getByText('Took 10 minutes.', { exact: true })).toBeVisible();
      await journey.tap(page.getByRole('button', { name: 'Full rest' }));
      await expect(page.getByText('Rest and day abilities are back.')).toBeVisible();
      journey.expectWithin({ taps: 8, screens: 0 });
    });

    // M5 step 11, places per group (plain tests, not numbered journeys). The GM and the player can't share one page's
    // fake world, so the two sides are tested apart: the GM's side clicked through from Start expedition (since gpp-1,
    // with no "+ Piece" to add one), and the player's side on a seeded expedition whose place is already shown.
    test('Places: the GM starts at a typed place, with no + Piece (375 px phone, tablet)', async ({ page }) => {
      await gmScene(page, true);
      // Through the picker (pull request 2): Where opens it; Other… takes a typed name.
      await openDepart(page);
      await page.getByRole('button', { name: /^Where: / }).click();
      await page.getByRole('button', { name: /^Other: / }).click();
      await page.getByRole('textbox', { name: "A place that isn't listed" }).fill('The Moth Gallery');
      await page.getByRole('button', { name: 'Set place' }).click();
      await departStart(page);
      await expect(page.getByRole('heading', { name: 'The Moth Gallery' }).first()).toBeVisible();
      // B16: no "Only you see this" on the GM's card.
      await expect(page.getByText('Only you see this')).toHaveCount(0);
      // A typed place has no pieces, and the GM's place page no "+ Piece", "+ Picture" or "Hide all" since gpp-1
      // (gm-place-page GP3, #1387): nothing to add or show here. Showing a piece is checked on a place from a pack
      // (placeHead.spec.ts).
      for (const name of ['+ Piece', '+ Picture', 'Hide all']) await expect(page.getByRole('button', { name })).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Show players' })).toHaveCount(0);
    });

    test('Places: a player sees where the party is on Scene (375 px phone, tablet)', async ({ page }) => {
      await page.goto('/layout.html?as=player');
      await page.getByRole('button', { name: /The Lantern Hall/ }).click();
      await openTab(page, 'Scene');
      // A place the GM typed has no book text, so its name stands alone; the rows shown of a pack's place are checked by
      // playersPlaceCard.spec.ts (#1688).
      await expect(page.getByRole('region', { name: 'Where you are: The Moth Gallery' })).toHaveText('The Moth Gallery');
      // The GM's notes and a hidden piece never reach the player.
      await expect(page.getByText('A loose flagstone.')).toHaveCount(0);
      await expect(page.getByText('Moth wings swept into one corner')).toHaveCount(0);
    });

    test('Combined GM turn: 3 taps on a miss, 5 on a hit, each with Notices', async ({ page }) => {
      // Re-budgeted 2026-10-30 (06, Key journeys): Next turn (1) + the check's Hit or Miss (1) + on a hit the
      // table pick and row (2), on the Explore screen, never leaving it. No activity: Act… left turn modes (DG12).
      // M5b step 2: the hit queues its Encounter waiting card by itself (no extra tap). With ?tables=1 the harness's
      // wandering check names a table, so it's the likely one at the top of Which table?.
      await page.goto('/layout.html?as=gm&tables=1');
      await campaignRow(page).click();
      await page.getByRole('button', { name: 'Start session' }).click(); // S9: Next turn needs a session running
      await openDepart(page);
      await departStart(page);
      await (await stepTile(page)).click();
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeVisible();
      const miss = new Journey(page);
      await miss.start();
      await miss.tap(page.getByRole('button', { name: 'Next turn' }));
      await miss.tap(notices(page));
      await miss.tap(page.getByRole('dialog', { name: 'Notices' }).getByRole('region', { name: 'Due' }).getByRole('button', { name: 'Miss, Wandering check' }));
      await expect(page.getByText('Wandering check: a miss, next at turn 5')).toBeVisible();
      miss.expectWithin({ taps: 2 + NOTICES_TAP, screens: 0 });
      await page.getByRole('dialog', { name: 'Notices' }).getByRole('button', { name: /^Close/ }).click();

      await (await stepTile(page)).click();
      await expect(page.getByRole('heading', { name: 'Dungeon, turn 4' })).toBeVisible();
      const hit = new Journey(page);
      await hit.start();
      await hit.tap(page.getByRole('button', { name: 'Next turn' }));
      // The check's line is an item of Notices (notices-for-the-gm), its one button Hit.
      await hit.tap(notices(page));
      await hit.tap(page.getByRole('dialog', { name: 'Notices' }).getByRole('region', { name: 'Due' }).getByRole('button', { name: 'Hit, Wandering check' }));
      await hit.tap(page.getByRole('dialog', { name: 'Wandering check, Hit' }).getByRole('button', { name: /^Mortal/ }));
      await hit.tap(page.getByRole('dialog', { name: 'Mortal' }).getByRole('radio', { name: /Pilgrims lost/ }));
      await expect(page.getByText(/^1–4: Pilgrims lost/)).toBeVisible();
      hit.expectWithin({ taps: 4 + NOTICES_TAP, screens: 0 });
      await page.getByRole('dialog', { name: 'Mortal' }).getByRole('button', { name: 'Back' }).click();
      await page.getByRole('dialog', { name: 'Wandering check, Hit' }).getByRole('button', { name: 'Close' }).click();
      // Since sf-4 one encounter is one panel: it waits behind the "!" (notices-for-the-gm), named by the picked row's words.
      const notice = page.getByRole('dialog', { name: 'Notices' });
      if (await notice.count()) await notice.getByRole('button', { name: /^Close/ }).click();
      await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
      const waiting = page.getByRole('dialog', { name: 'Urgent' });
      await expect(waiting.locator('.encounter-panel').getByRole('heading', { name: /^Pilgrims lost/ })).toBeVisible();
    });

    // M7 journeys (ruled 2026-10-29, E47; 06, Key journeys).
    test.fixme('18. Award XP (GM): 3 taps, 0 screen changes', async () => {
      // M7: Award now → (one change: a chip or a line) → Award N XP.
    });

    test.fixme('19. Level up (player): 3 taps, no typing, 0 screen changes', async () => {
      // M7: ▲ Ready to level → HP roll tile → Confirm.
    });

    test.fixme('20. Cast a spell (player): 1 tap instant, 3 with a sheet, 0 screen changes', async () => {
      // M7: Cast; or Cast → the sheet's choice → Cast.
    });

    test.fixme('21. Prepare with Same as yesterday (player): 2 taps, 0 screen changes', async () => {
      // M7: Prepare › → Same as yesterday.
    });
  });
}
