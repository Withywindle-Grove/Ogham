// Page 71's taps shown at once (perf P7b, ticket #730; mockup december/71-perf-states-sitting-a.html, approved
// 2026-12-06: the tablet by Francis, the phone by Claude), in a real browser on the stand-in database, whose three taps'
// writes the harness answers late, never, or refused (layout.html?…&taps=…, src/testing/layoutHarness.tsx). Purposes,
// in plain words:
//   1. A1: a tap on − shows the hit points at once, in the figure with no toast, before the database answers.
//   2. A2, P1: hit points refused: the figure goes back, with the fade (pst-8), and the error toast says "You can't
//      change this now.", no Undo, no Try again (pst-1; P7b ⚑ 1, C; a late error, 92-10).
//   3. A3: a Take refused because someone changed it first: the thing back in the stash, "Someone changed this first."
//   4. A4: a spend refused because the purse holds less by then: the coin back with the fade, "Someone changed this
//      first. It's 8 herons now." The error toast stands at the foot, never over Add item (#807).
//   5. B1, P2: a give to the stash and a spend both waiting: after a second the dashed "waiting" tag after the coin
//      (pst-2; none beside hit points, P7b ⚑ 2, and none on the Stash tile, which has no count: 100-P1); the spend has
//      its toast with Undo (docs/specs/pack-tab.md, PKT8; it replaces 92-7 for the Purse).
//   6. D4: no answer: at 10 s the hit points go back, with the fade, and "Not saved: the server didn't answer." (pst-9).
//   7. The fade is drawn with motion on (its first moment held for the picture) and not at all with reduced motion.
//   8. Each frame at its size, light and dark: nothing runs past the screen, no target under 44 px, nothing too small
//      (layoutProblems), and no serious accessibility problem.
//   9. DC7 (#892; review S5), page 71's states on new values: a give shows at once as the sheet shuts, with the toast
//      and Undo, and the coin's waiting tag after a second (as B1); refused, the coin comes back with the fade and the
//      error toast (as A4); Put out, one tap on the ring on the new Player tab (page 99; SB17), shows the light out at
//      once, and before the database answers there is no toast and no tag (as A1; review ⚑ 4).
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const TABLET = { width: 1180, height: 820 };
const PHONE = { width: 375, height: 812 };
type Size = typeof TABLET;
type Scheme = 'light' | 'dark';

/** Opens Wren's Player screen as Sam; the taps' writes answer as the database does until `tapsFromNow`. */
async function open(page: Page, size: Size, scheme: Scheme, flags = '') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize(size);
  await page.goto(`/layout.html?as=player&taps=live${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
}

/** From now on the taps' writes answer as `mode` says. */
async function tapsFromNow(page: Page, mode: 'hold' | 'refuse' | 'stale' | 'short') {
  await page.evaluate((m) => ((window as unknown as { harnessTaps?: string }).harnessTaps = m), mode);
}

/** The Purse tile on the Pack tab's top row, which holds the coin's tag and its fade. */
const purse = (page: Page) => page.locator('.pack-top').getByRole('button', { name: /^Purse: / });

async function toPack(page: Page) {
  await openTab(page, 'Pack');
  await expect(page.getByRole('heading', { name: 'Wren of the Lantern Wardens’ pack' })).toBeAttached();
}

async function checked(page: Page, shot: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

/**
 * The fade's pictures (purpose 7): with reduced motion (the config's) it has no animation; with motion on it plays
 * `value-return`, its first moment held for the picture (a still, as the frames draw it).
 */
async function fadeShots(page: Page, shot: string) {
  const fade = page.locator('.value-return').first();
  await expect(fade).toBeAttached();
  expect(await fade.evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
  await checked(page, `${shot}-reduced-motion`);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const name = await fade.evaluate((el) => {
    el.classList.remove('value-return');
    void (el as HTMLElement).offsetWidth;
    el.classList.add('value-return');
    for (const animation of el.getAnimations()) {
      animation.pause();
      animation.currentTime = 0;
    }
    return getComputedStyle(el).animationName;
  });
  expect(name).toBe('value-return');
  await checked(page, shot);
  await page.emulateMedia({ reducedMotion: 'reduce' });
}

const minus = (page: Page) => page.getByRole('button', { name: 'Take 1 damage' }).click();

/** Spends `amount` of the coin named `coin` in the Purse, from its tile (#1880, 100-P14). */
async function spend(page: Page, coin: string, amount: number) {
  await purse(page).click();
  const sheet = page.getByRole('dialog', { name: 'Purse' });
  await sheet.getByRole('textbox', { name: `How many ${coin}` }).fill(String(amount));
  await sheet.getByRole('button', { name: 'Spend' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Gives Ash 5 herons from the Purse, the give's write answering as `mode` says. */
async function giveAsh(page: Page, mode: 'hold' | 'refuse') {
  await purse(page).click();
  const sheet = page.getByRole('dialog', { name: 'Purse' });
  await sheet.getByRole('textbox', { name: 'How many herons' }).fill('5');
  await sheet.getByRole('button', { name: 'Give' }).click();
  const give = page.getByRole('dialog', { name: 'Give 5 herons' });
  await give.getByRole('radio', { name: 'Ash', exact: true }).click();
  await tapsFromNow(page, mode);
  await give.getByRole('button', { name: 'Give', exact: true }).click();
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    // Purpose: a tap on − shows the new hit points in the figure at once, before the database answers, with no
    // toast (Undo is the log's now, so the toast's Undo part is dropped) and no waiting tag.
    test('A1: hit points shown at the tap, in the figure, with no toast', async ({ page }) => {
      await open(page, TABLET, scheme);
      await tapsFromNow(page, 'hold');
      await minus(page);
      await expect(page.locator('.hp-box__figure')).toHaveAttribute('aria-label', /^Hit points 10 of 14/);
      await expect(page.getByText(/^Took 1 damage/)).toHaveCount(0);
      await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
      await expect(page.locator('.sync-tag')).toHaveCount(0);
      await checked(page, `71-A1-hp-at-the-tap-tablet-${scheme}`);
    });

    for (const [frame, size] of [
      ['A2-hp-refused-tablet', TABLET],
      ['P1-hp-refused-375', PHONE],
    ] as const) {
      test(`${frame.slice(0, 2)}: hit points refused, the figure back with the fade, the toast turned`, async ({ page }) => {
        await open(page, size, scheme);
        await tapsFromNow(page, 'refuse');
        await minus(page);
        await expect(page.getByRole('alert')).toHaveText("Problem: You can't change this now.", { timeout: 6000 });
        await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
        await expect(page.locator('.hp-box .value-return')).toBeAttached();
        await fadeShots(page, `71-${frame}-${scheme}`);
      });
    }

    test('A3: a Take refused, the thing back in the stash, the toast turned', async ({ page }) => {
      await open(page, TABLET, scheme, '&new=pack&coin=1&stash=1');
      await toPack(page);
      await page.getByRole('button', { name: /^Party Stash/ }).click();
      const stash = page.getByRole('dialog', { name: 'Party Stash' });
      await tapsFromNow(page, 'stale');
      await stash.getByRole('button', { name: 'Take Silver ewer' }).click();
      await expect(page.getByRole('alert')).toHaveText('Problem: Someone changed this first.');
      await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
      await expect(stash.getByRole('button', { name: 'Take Silver ewer' })).toBeVisible();
      await checked(page, `71-A3-take-refused-tablet-${scheme}`);
    });

    test('A4: a spend refused, the coin back with the fade, what it holds now said', async ({ page }) => {
      await open(page, TABLET, scheme, '&new=pack&coin=1');
      await toPack(page);
      await tapsFromNow(page, 'short');
      await spend(page, 'herons', 12);
      await expect(page.getByRole('alert')).toHaveText("Problem: Someone changed this first. It's 8 herons now.");
      await expect(page.getByRole('button', { name: /^Purse: 12 crowns, 30 herons/ })).toBeVisible();
      await expect(purse(page).locator('.value-return')).toBeAttached();
      // Add item stands in the top row (100-P1), and the toast at the foot: the toast never covers it.
      const add = (await page.getByRole('button', { name: 'Add item' }).boundingBox())!;
      const toast = (await page.locator('.toast-host > .toast').boundingBox())!;
      expect(toast.y).toBeGreaterThanOrEqual(add.y + add.height);
      await fadeShots(page, `71-A4-spend-refused-tablet-${scheme}`);
    });

    for (const [frame, size, flags, coin] of [
      ['B1-two-taps-waiting-tablet', TABLET, '&new=pack&coin=1&stash=1', 'herons'],
      ['P2-two-taps-waiting-375', PHONE, '&new=pack&coin=messy&stash=1', 'heron marks'],
    ] as const) {
      test(`${frame.slice(0, 2)}: a give to the stash and a spend waiting, the coin's tag after a second, and the spend's toast with Undo`, async ({ page }) => {
        await open(page, size, scheme, flags);
        await toPack(page);
        await tapsFromNow(page, 'hold');
        await page.getByRole('button', { name: /^Chalk/ }).click();
        await page.getByRole('dialog', { name: 'Chalk' }).getByRole('button', { name: 'Give Chalk' }).click();
        await page.getByRole('dialog', { name: 'Give the Chalk' }).getByRole('button', { name: 'Send to party stash' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await spend(page, coin, 4);
        // Under a second nothing shows; then the dashed tag after the coin. The Stash tile has no count, so no tag.
        await expect(page.locator('.sync-tag--waiting')).toHaveCount(1, { timeout: 3000 });
        await expect(purse(page).locator('.sync-tag--waiting')).toBeVisible();
        await expect(page.getByRole('status').filter({ hasText: /spent 4/ })).toBeVisible();
        await checked(page, `71-${frame}-${scheme}`);
      });
    }

    // Purpose 9 (DC7, #892; review S5): a give, its refusal and a Put out, each shown at once, at both sizes.
    for (const [size, at] of [
      [TABLET, 'tablet'],
      [PHONE, '375'],
    ] as const) {
      test(`DC7 ${at}: a give shown at once, then its waiting tag after a second`, async ({ page }) => {
        await open(page, size, scheme, '&new=pack&coin=1');
        await toPack(page);
        await giveAsh(page, 'hold');
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^Purse: 12 crowns, 25 herons/ })).toBeVisible();
        await expect(page.getByRole('status').filter({ hasText: 'gave Ash 5 herons' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await expect(purse(page).locator('.sync-tag--waiting')).toBeVisible({ timeout: 3000 });
        await checked(page, `71-B1-give-waiting-${at}-${scheme}`);
      });

      test(`DC7 ${at}: a give refused, the coin back with the fade and the error toast`, async ({ page }) => {
        await open(page, size, scheme, '&new=pack&coin=1');
        await toPack(page);
        await giveAsh(page, 'refuse');
        await expect(page.getByRole('alert')).toHaveText("Problem: You can't change this now.");
        await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^Purse: 12 crowns, 30 herons/ })).toBeVisible();
        await expect(purse(page).locator('.value-return')).toBeAttached();
        await checked(page, `71-A4-give-refused-${at}-${scheme}`);
      });

      // ⚑ 4 (Francis, 9 Dec): the light's ring gets no waiting tag or fade, as hit points. On the new Player tab
      // (`&new=player`) one tap on the ring puts the light out, with no pop-up (SB17, 97-P9); the toast with its Undo comes
      // once the database has answered (lsc-light-tile.spec.ts, "a tap on the ring puts the light out at once").
      // Purpose: Put out from the ring shows the light out at once; while the database holds its answer there is no toast
      // and no waiting tag.
      test(`DC7 ${at}: Put out (a tap on the ring) shown at once, with no toast and no tag before the answer`, async ({ page }) => {
        await open(page, size, scheme, '&new=player');
        await page.getByRole('button', { name: 'Light Rushlight' }).click();
        await page.getByRole('dialog', { name: 'Light which?' }).getByRole('button', { name: /^Light Rushlight/ }).click();
        await expect(page.getByRole('button', { name: /^Put out Rushlight/ })).toBeVisible();
        await tapsFromNow(page, 'hold');
        await page.getByRole('button', { name: /^Put out Rushlight/ }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'Light Rushlight' })).toBeVisible();
        await expect(page.locator('.toast').filter({ hasText: 'Put out' })).toHaveCount(0);
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
        await page.waitForTimeout(1200);
        await expect(page.locator('.sync-tag--waiting')).toHaveCount(0);
        await checked(page, `71-A1-put-out-at-once-${at}-${scheme}`);
      });
    }

    test('D4: no answer at ten seconds, the hit points back with the fade', async ({ page }) => {
      test.setTimeout(60_000);
      await open(page, TABLET, scheme);
      await tapsFromNow(page, 'hold');
      await minus(page);
      // The burst goes after two seconds; ten seconds later the tap is given up.
      await expect(page.getByRole('alert')).toHaveText("Problem: Not saved: the server didn't answer.", { timeout: 16_000 });
      await expect(page.locator('.hp-box .value-return')).toBeAttached();
      await fadeShots(page, `71-D4-tap-no-answer-tablet-${scheme}`);
    });
  });
}
