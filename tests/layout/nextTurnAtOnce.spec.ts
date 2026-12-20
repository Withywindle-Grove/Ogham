// The GM's main advance shown at once (DC4, ticket #887; dc-3; mockup december/80-device-copy-sitting-a.html, frames
// 80-C1 to C4 and P3, approved 2026-12-09: the tablet by Francis, the phone by Claude), in a real browser on the layout
// page's invented harbour with a session running (`?as=gm&placePage=spots&session=running`). The harness answers the
// advance's write (`advance_clock`) late or never with `window.harnessTaps = 'hold'` (src/testing/layoutHarness.tsx).
// The page's frames draw Next day; this Scene's mode steps by the turn, so its main advance is Next turn (dc-3: "Next
// turn the same"). Purposes, in plain words:
//   1. C1: the tap on Next turn shows the next turn in the heading at once, with the toast and Undo, before the
//      database answers.
//   2. C2, P3: still waiting after a second, the heading keeps the new turn. The GM's band has no facts row during an
//      expedition since #1385 (pp93-1, gpp-5); since gpp-12 (GP5 #1389) the Light fact's dashed "waiting" tag stands
//      on the place page's Light tile, the one tag on the page (the harbour's mode has no rest rule).
//   3. C3: answered, no tag shows, the heading keeps the new turn, and the step's toast keeps its Undo.
//   4. C4: no answer: at 10 s the turn goes back, with the fade on the heading (pst-8), and the error says "Not saved:
//      the server didn't answer." (pst-9) in the pop-up from Next turn, which is still on screen (92-8: an error back while
//      the tapped button stands; #1342 sorted the advance's command errors there).
//   5. Each frame at its size, light and dark: nothing runs past the screen, no target under 44 px, nothing too small
//      (layoutProblems), and no serious accessibility problem.
//   6. The frames' own case, Next day (review S4): on the invented Reed Camp's fen trek (a mode that steps by the day, a
//      camp up, its night check answered Miss first, in Notices, where a reminder waits since #1331), C1: the new day at
//      the tap in the heading and the date (in the Menu bar since #1385, gpp-3), with the toast in the heading's words
//      and Undo (review ⚑ 3); C2, P3: after a second the heading keeps the new day and the camp card has no tag; the
//      Rest fact the tag stood on left the GM's band with #1385, and since gpp-12 (#1416) the tag stands beside the
//      band's ⋯, which holds Rest, and since gpp-12 (GP5 #1389) the Light's on the place page's Light tile (two tags on
//      the page); C4: no answer puts the day back with the fade and the error in the pop-up from Next day. Outdoors on
//      the harbour, after Next day the GM's band has no facts row; the Light's tag stands on the Light tile.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const TABLET = { width: 1180, height: 820 };
const PHONE = { width: 375, height: 812 };
type Size = typeof TABLET;
type Scheme = 'light' | 'dark';

/** The GM's Scene with a session running, on the harbour; the advance's write answers as the database does. */
async function open(page: Page, size: Size, scheme: Scheme) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize(size);
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&taps=live');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('region', { name: 'Locations' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Next turn' })).toBeVisible();
}

/**
 * The GM's Scene on the Reed Camp's fen trek (a mode that steps by the day, its camp up), with the night check that
 * Next day asks first answered Miss, so the next Next day moves the day on. The check is a reminder, so it waits in
 * Notices (#1331), not on the page.
 */
async function openCamp(page: Page, size: Size, scheme: Scheme) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize(size);
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&taps=live');
  await page.getByRole('button', { name: /The Reed Camp/ }).click();
  await page.getByRole('button', { name: 'Next day', exact: true }).click();
  await page.getByRole('button', { name: 'Notices, 1 waiting' }).click();
  const notices = page.getByRole('dialog', { name: 'Notices' });
  await notices.getByRole('button', { name: 'Miss' }).click();
  await expect(page.locator('.toast')).toContainText('Prowlers: a miss');
  await notices.getByRole('button', { name: 'Close' }).click();
  await expect(notices).toHaveCount(0);
  await expect(heading(page)).toHaveText('Fen trek, day 1');
}

/** The pop-up from the button (92-8), standing at the page's foot of the DOM. */
const buttonTip = (page: Page) => page.locator('body > .button-tip');

/** From now on the advance's write answers as `mode` says (`hold`: never). */
async function advanceFromNow(page: Page, mode: 'hold') {
  await page.evaluate((m) => ((window as unknown as { harnessTaps?: string }).harnessTaps = m), mode);
}

const heading = (page: Page) => page.locator('.scene-band__heading').first();
/** The turn in the band's heading ("…, turn 3" reads 3). */
async function turnShown(page: Page): Promise<number> {
  const words = (await heading(page).textContent()) ?? '';
  return Number(/turn (\d+)/.exec(words)?.[1] ?? Number.NaN);
}

async function checked(page: Page, shot: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`Next turn at once (${scheme})`, () => {
    // Purposes 1 and 2 (C1, C2; no facts row since #1385; the Light's tag on the Light tile since GP5 #1389).
    test('the new turn at the tap, still shown a second later, the waiting tag on the Light tile', async ({ page }) => {
      await open(page, TABLET, scheme);
      const before = await turnShown(page);
      expect(Number.isFinite(before)).toBe(true);
      await advanceFromNow(page, 'hold');
      await page.getByRole('button', { name: 'Next turn' }).click();
      await expect(heading(page)).toContainText(`turn ${before + 1}`);
      const toast = page.locator('.toast');
      // Review ⚑ 3 (Francis, 9 Dec): the toast at the tap repeats the heading's new time.
      await expect(toast).toContainText(`${(await heading(page).textContent())?.trim()}.`);
      await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
      await expect(page.locator('.scene-facts .sync-tag--waiting')).toHaveCount(0);
      await checked(page, `80-C1-next-turn-at-once-tablet-${scheme}`);
      await page.waitForTimeout(1200);
      await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
      await expect(page.locator('.light-tile .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(1);
      await expect(heading(page)).toContainText(`turn ${before + 1}`);
      await checked(page, `80-C2-next-turn-follows-tablet-${scheme}`);
    });

    // Purpose 3 (C3).
    test('answered: the tags go and the new turn stays', async ({ page }) => {
      await open(page, TABLET, scheme);
      const before = await turnShown(page);
      await page.getByRole('button', { name: 'Next turn' }).click();
      await expect(heading(page)).toContainText(`turn ${before + 1}`);
      await expect(page.locator('.toast')).toContainText(`${(await heading(page).textContent())?.trim()}`);
      await page.waitForTimeout(1200);
      await expect(page.locator('.scene-facts .sync-tag--waiting')).toHaveCount(0);
      await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toBeVisible();
      await checked(page, `80-C3-next-turn-settled-tablet-${scheme}`);
    });

    // Purpose 4 (C4).
    test('no answer: the turn goes back with the fade and the error in the pop-up from Next turn', async ({ page }) => {
      await open(page, TABLET, scheme);
      const before = await turnShown(page);
      await advanceFromNow(page, 'hold');
      await page.getByRole('button', { name: 'Next turn' }).click();
      await expect(heading(page)).toContainText(`turn ${before + 1}`);
      await expect(buttonTip(page).getByRole('status')).toContainText("Not saved: the server didn't answer.", { timeout: 15_000 });
      await expect(heading(page)).toContainText(`turn ${before}`);
      await expect(heading(page).locator('.value-return')).toBeAttached();
      await checked(page, `80-C4-next-turn-no-answer-tablet-${scheme}`);
    });

    // Purpose 2 at 375 px (P3; no facts row since #1385; the Light's tag on the Light tile since GP5 #1389).
    test('on a phone: the new turn, still shown a second later, the waiting tag on the Light tile', async ({ page }) => {
      await open(page, PHONE, scheme);
      const before = await turnShown(page);
      await advanceFromNow(page, 'hold');
      await page.getByRole('button', { name: 'Next turn' }).click();
      await expect(heading(page)).toContainText(`turn ${before + 1}`);
      await page.waitForTimeout(1200);
      await expect(heading(page)).toContainText(`turn ${before + 1}`);
      await expect(page.locator('.light-tile .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(1);
      await checked(page, `80-P3-next-turn-follows-375-${scheme}`);
    });
  });

  test.describe(`Next day at once (${scheme})`, () => {
    // Purpose 6, C1 and C2 (the date in the Menu bar since #1385; the Rest tag beside ⋯ since gpp-12, #1416; the Light
    // tag on the Light tile since GP5 #1389).
    test('the new day at the tap in the heading and the Menu bar, then the Rest tag beside ⋯, the Light tag on its tile and the camp card untagged', async ({ page }) => {
      await openCamp(page, TABLET, scheme);
      await advanceFromNow(page, 'hold');
      await page.getByRole('button', { name: 'Next day', exact: true }).click();
      await expect(heading(page)).toHaveText('Fen trek, day 2');
      await expect(page.locator('.scene-bar__day').first()).toHaveText('Day 2');
      const toast = page.locator('.toast');
      await expect(toast).toContainText('Fen trek, day 2.');
      await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(0);
      await checked(page, `80-C1-next-day-at-once-tablet-${scheme}`);
      await page.waitForTimeout(1200);
      // ⚑ 1 (Francis, 9 Dec): Light and Rest only; the camp card stays up, untagged. gpp-12 (#1416): the fen trek's rest
      // rule puts Rest in the band's ⋯, so its waiting tag stands beside ⋯; the Light's stands on the Light tile (GP5
      // #1389): two tags on the page.
      await expect(page.getByText('Pitch camp')).toBeVisible();
      await expect(page.locator('.scene-band__menu-waiting .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.light-tile .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(2);
      await expect(heading(page)).toHaveText('Fen trek, day 2');
      await checked(page, `80-C2-next-day-follows-tablet-${scheme}`);
    });

    // Purpose 6, C4.
    test('no answer: the day goes back with the fade and the error in the pop-up from Next day', async ({ page }) => {
      await openCamp(page, TABLET, scheme);
      await advanceFromNow(page, 'hold');
      await page.getByRole('button', { name: 'Next day', exact: true }).click();
      await expect(heading(page)).toHaveText('Fen trek, day 2');
      await expect(buttonTip(page).getByRole('status')).toContainText("Not saved: the server didn't answer.", { timeout: 15_000 });
      await expect(heading(page)).toHaveText('Fen trek, day 1');
      await expect(page.locator('.scene-bar__day').first()).toHaveText('Day 1');
      await expect(heading(page).locator('.value-return')).toBeAttached();
      await checked(page, `80-C4-next-day-no-answer-tablet-${scheme}`);
    });

    // Purpose 6 at 375 px (P3; the day in the band's top line since #1385; the Rest tag beside ⋯ since gpp-12, #1416;
    // the Light tag on the Light tile since GP5 #1389).
    test('on a phone: the new day in the heading and the line at the top, the Rest tag beside ⋯, the Light tag on its tile', async ({ page }) => {
      await openCamp(page, PHONE, scheme);
      await advanceFromNow(page, 'hold');
      await page.getByRole('button', { name: 'Next day', exact: true }).click();
      await expect(heading(page)).toHaveText('Fen trek, day 2');
      await expect(page.locator('.scene-bar--band .scene-bar__day')).toHaveText('Day 2');
      await page.waitForTimeout(1200);
      await expect(page.locator('.scene-band__menu-waiting .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.light-tile .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(2);
      await checked(page, `80-P3-next-day-follows-375-${scheme}`);
    });
  });
}

// Purpose 6, outdoors (pp93-1, gpp-5; #1385; gpp-12, GP5 #1389): after Next day on the harbour (a lit torch, a mode
// that steps by the day) the GM's band has no facts row; the Light's waiting tag stands on the Light tile alone.
test('Next day outdoors: no facts row on the GM band, the waiting tag on the Light tile', async ({ page }) => {
  await page.setViewportSize(TABLET);
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&daylight=1&outdoors=1&taps=live');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('button', { name: 'Next day', exact: true })).toBeVisible();
  await advanceFromNow(page, 'hold');
  await page.getByRole('button', { name: 'Next day', exact: true }).click();
  await expect(heading(page)).toContainText('day 2');
  await page.waitForTimeout(1200);
  await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
  await expect(page.locator('.light-tile .sync-tag--waiting')).toHaveCount(1);
  await expect(page.locator('.sync-tag--waiting')).toHaveCount(1);
});
