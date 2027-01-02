// The GM's main advance shown at once (DC4, ticket #887; dc-3; mockup december/80-device-copy-sitting-a.html, frames
// 80-C1 to C4 and P3, approved 2026-12-09: the tablet by Francis, the phone by Claude), in a real browser on the layout
// page's invented harbour with a session running (`?as=gm&placePage=spots&session=running`). The harness answers the
// advance's write (`advance_clock`) late or never with `window.harnessTaps = 'hold'` (src/testing/layoutHarness.tsx).
// The page's frames draw Next day; this Scene's mode steps by the turn, so its main advance is Next turn (dc-3: "Next
// turn the same"). Purposes, in plain words:
//   1. C1: the tap on Next turn shows the next turn in the header at once (#1670: "Session 1, turn 3"), before the
//      database answers, with no toast (pts-14, #1681: the Log holds its Undo).
//   2. C2, P3: still waiting after a second, the header keeps the new turn. The GM's Scene has no facts row during an
//      expedition since #1385 (pp93-1, gpp-5); since #2357 (no Light tile) the lights' dashed "waiting" tag stands
//      on the marching order, the one tag on the page (the harbour's mode has no rest rule).
//   3. C3: answered, no tag shows, the header keeps the new turn, and no toast comes.
//   4. C4: no answer: at 10 s the turn goes back, with the fade on the turn (pst-8), and the error says "Not saved:
//      the server didn't answer." (pst-9) in the pop-up from Next turn, which is still on screen (92-8: an error back while
//      the tapped button stands; #1342 sorted the advance's command errors there).
//   5. Each frame at its size, light and dark: nothing runs past the screen, no target under 44 px, nothing too small
//      (layoutProblems), and no serious accessibility problem.
//   6. The frames' own case, Next day (review S4): on the invented Reed Camp's fen trek (a mode that steps by the day, a
//      camp up, its night check answered Miss first, in Notices, where a reminder waits since #1331), C1: the new day at
//      the tap in the header, with no toast (#1681); C2, P3: after a second the header keeps the new day and neither the
//      camp card nor the page has a tag: Rest is a row of ⋯, which carries its own (#1670; sceneMenu.spec.ts), and with
//      nothing lit no light waits (#2357); C4: no answer puts the day back with the fade and the error in the pop-up from
//      Next day. Outdoors on the harbour, after Next day there is no facts row; the lights' tag stands on the marching order.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { stepTile } from './gmTiles.ts';

const TABLET = { width: 1180, height: 820 };
const PHONE = { width: 375, height: 812 };
type Size = typeof TABLET;
type Scheme = 'light' | 'dark';

/** The GM's Scene with a session running, on the harbour, Wren's rushlight lit; the advance's write answers as the database does. */
async function open(page: Page, size: Size, scheme: Scheme) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize(size);
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&party=six&taps=live');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.getByRole('region', { name: 'Locations' })).toBeVisible();
  await expect(await stepTile(page)).toBeVisible();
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
  await (await stepTile(page, 'Next day')).click();
  await page.getByRole('button', { name: 'Notices, 1 waiting' }).click();
  const notices = page.getByRole('dialog', { name: 'Notices' });
  await notices.getByRole('button', { name: 'Miss' }).click();
  // The newest toast; the stop's "The night check first" may stand behind it (std-49).
  await expect(page.locator('.toast').first()).toContainText('Prowlers: a miss');
  await notices.getByRole('button', { name: 'Close' }).click();
  await expect(notices).toHaveCount(0);
  await expect(day(page)).toHaveText('Day 1');
}

/** The pop-up from the button (92-8), standing at the page's foot of the DOM. */
const buttonTip = (page: Page) => page.locator('body > .button-tip');

/** From now on the advance's write answers as `mode` says (`hold`: never). */
async function advanceFromNow(page: Page, mode: 'hold') {
  await page.evaluate((m) => ((window as unknown as { harnessTaps?: string }).harnessTaps = m), mode);
}

/** The session and its turn in the header, "Session 1, turn 3" (#1670). */
const session = (page: Page) => page.locator('.scene-bar__session');
/** The day in the header, "Day 2". */
const day = (page: Page) => page.locator('.scene-bar__day');
/** The turn in the header ("…, turn 3" reads 3). */
async function turnShown(page: Page): Promise<number> {
  const words = (await session(page).textContent()) ?? '';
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
    // Purposes 1 and 2 (C1, C2; no facts row since #1385; the lights' tag on the marching order since #2357).
    test('the new turn at the tap, still shown a second later, the waiting tag on the marching order', async ({ page }) => {
      await open(page, TABLET, scheme);
      const before = await turnShown(page);
      expect(Number.isFinite(before)).toBe(true);
      await advanceFromNow(page, 'hold');
      await (await stepTile(page)).click();
      await expect(session(page)).toContainText(`turn ${before + 1}`);
      // No toast after the main advance (pts-14, #1681; it takes the place of review ⚑ 3, 9 Dec).
      await expect(page.locator('.toast')).toHaveCount(0);
      await expect(page.locator('.scene-facts .sync-tag--waiting')).toHaveCount(0);
      await checked(page, `80-C1-next-turn-at-once-tablet-${scheme}`);
      await page.waitForTimeout(1200);
      await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
      await expect(page.locator('section.marching .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(1);
      await expect(session(page)).toContainText(`turn ${before + 1}`);
      await checked(page, `80-C2-next-turn-follows-tablet-${scheme}`);
    });

    // Purpose 3 (C3).
    test('answered: the tags go and the new turn stays', async ({ page }) => {
      await open(page, TABLET, scheme);
      const before = await turnShown(page);
      await (await stepTile(page)).click();
      await expect(session(page)).toContainText(`turn ${before + 1}`);
      await page.waitForTimeout(1200);
      await expect(page.locator('.scene-facts .sync-tag--waiting')).toHaveCount(0);
      await expect(page.locator('.toast')).toHaveCount(0);
      await checked(page, `80-C3-next-turn-settled-tablet-${scheme}`);
    });

    // Purpose 4 (C4).
    test('no answer: the turn goes back with the fade and the error in the pop-up from Next turn', async ({ page }) => {
      await open(page, TABLET, scheme);
      const before = await turnShown(page);
      await advanceFromNow(page, 'hold');
      await (await stepTile(page)).click();
      await expect(session(page)).toContainText(`turn ${before + 1}`);
      await expect(buttonTip(page).getByRole('status')).toContainText("Not saved: the server didn't answer.", { timeout: 15_000 });
      await expect(session(page)).toContainText(`turn ${before}`);
      await expect(session(page).locator('.value-return')).toHaveText(`, turn ${before}`);
      await checked(page, `80-C4-next-turn-no-answer-tablet-${scheme}`);
    });

    // Purpose 2 at 375 px (P3; no facts row since #1385; the lights' tag on the marching order since #2357).
    test('on a phone: the new turn, still shown a second later, the waiting tag on the marching order', async ({ page }) => {
      await open(page, PHONE, scheme);
      const before = await turnShown(page);
      await advanceFromNow(page, 'hold');
      await (await stepTile(page)).click();
      await expect(session(page)).toContainText(`turn ${before + 1}`);
      await page.waitForTimeout(1200);
      await expect(session(page)).toContainText(`turn ${before + 1}`);
      await expect(page.locator('section.marching .sync-tag--waiting')).toHaveCount(1);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(1);
      await checked(page, `80-P3-next-turn-follows-375-${scheme}`);
    });
  });

  test.describe(`Next day at once (${scheme})`, () => {
    // Purpose 6, C1 and C2 (the day in the header and the Rest tag at its row of ⋯, #1670; nothing lit, so no light
    // waits, #2357).
    test('the new day at the tap in the header, and a second later no waiting tag on the page, the camp card untagged', async ({ page }) => {
      await openCamp(page, TABLET, scheme);
      await advanceFromNow(page, 'hold');
      await (await stepTile(page, 'Next day')).click();
      await expect(day(page)).toHaveText('Day 2');
      await expect(page.locator('.toast').filter({ hasText: 'Fen trek, day 2' })).toHaveCount(0);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(0);
      await checked(page, `80-C1-next-day-at-once-tablet-${scheme}`);
      await page.waitForTimeout(1200);
      // ⚑ 1 (Francis, 9 Dec): Light and Rest only; the camp card stays up, untagged. The fen trek's rest rule puts Rest in
      // the ⋯, whose row carries its waiting tag (#1670; sceneMenu.spec.ts). With nothing lit
      // there no light waits (#2357): no tag on the page.
      await expect(page.getByText('Pitch camp')).toBeVisible();
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(0);
      await expect(day(page)).toHaveText('Day 2');
      await checked(page, `80-C2-next-day-follows-tablet-${scheme}`);
    });

    // Purpose 6, C4.
    test('no answer: the day goes back with the fade and the error in the pop-up from Next day', async ({ page }) => {
      await openCamp(page, TABLET, scheme);
      await advanceFromNow(page, 'hold');
      await (await stepTile(page, 'Next day')).click();
      await expect(day(page)).toHaveText('Day 2');
      await expect(buttonTip(page).getByRole('status')).toContainText("Not saved: the server didn't answer.", { timeout: 15_000 });
      await expect(day(page)).toHaveText('Day 1');
      await expect(page.locator('.scene-bar__date .value-return')).toBeAttached();
      await checked(page, `80-C4-next-day-no-answer-tablet-${scheme}`);
    });

    // Purpose 6 at 375 px (P3; the day in the header's second line, 97-H1, #1670; nothing lit, so no light waits, #2357).
    test('on a phone: the new day in the header, and a second later no waiting tag on the page', async ({ page }) => {
      await openCamp(page, PHONE, scheme);
      await advanceFromNow(page, 'hold');
      await (await stepTile(page, 'Next day')).click();
      await expect(day(page)).toHaveText('Day 2');
      await page.waitForTimeout(1200);
      await expect(page.locator('.sync-tag--waiting')).toHaveCount(0);
      await checked(page, `80-P3-next-day-follows-375-${scheme}`);
    });
  });
}

// Purpose 6, outdoors (pp93-1, gpp-5; #1385; #2357): after Next day on the harbour (a lit torch, a mode that steps by
// the day) the GM's Scene has no facts row; the lights' waiting tag stands on the marching order alone.
test('Next day outdoors: no facts row on the GM’s Scene, the waiting tag on the marching order', async ({ page }) => {
  await page.setViewportSize(TABLET);
  await page.goto('/layout.html?as=gm&placePage=spots&session=running&daylight=1&outdoors=1&taps=live');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await advanceFromNow(page, 'hold');
  await (await stepTile(page, 'Next day')).click();
  await expect(day(page)).toHaveText('Day 2');
  await page.waitForTimeout(1200);
  await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
  await expect(page.locator('section.marching .sync-tag--waiting')).toHaveCount(1);
  await expect(page.locator('.sync-tag--waiting')).toHaveCount(1);
});
