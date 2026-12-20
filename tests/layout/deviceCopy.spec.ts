// Page 80's opens from the device copy (DC2, ticket #886; mockup december/80-device-copy-sitting-a.html, approved
// 2026-12-09: the tablet by Francis, the phone by Claude), in a real browser on the stand-in database, with the copy in
// the browser's own IndexedDB. Each check opens Wren's campaign once as Sam with the reads answered, so the copy holds
// what this device saw, then loads the page again (the store in memory is gone) with the store's reads held
// (layout.html?…&reads=hold, src/testing/layoutHarness.tsx). Purposes, in plain words:
//   1. 80-A1: the Player tab shows at once from the copy, with no "Opening…", while the reads are still out.
//   2. 80-A2, A2t, P1, P1t: after a second still reading, "Catching up…" stands in the header; tapped, it says dc-4's
//      words, "Showing what this device saw last time. Fresh values are on the way."
//   3. 80-A3a, A3b, P2: a line taken back since the copy was made (&gone=line-chalk) shows from the copy, then goes,
//      silently (no toast, no word), once the reads answer.
//   4. Each at 1,180 × 820 and 375, light and dark: nothing runs past the screen, no target under 44 px, nothing too
//      small (layoutProblems), and no serious accessibility problem.
//   5. With every database call held (&net=hold), the Player tab and the Pack still show from the copy within 0.3 s
//      (retro of device copy two, finding 1; `.fails` until #1264).
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const SAY = 'Showing what this device saw last time. Fresh values are on the way.';

/** How many slices the device copy holds (0: no copy yet). Never opens a database the app has not made. */
async function copied(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const names = await indexedDB.databases();
    if (!names.some((d) => d.name === 'grimoire-copy')) return 0;
    return new Promise<number>((done) => {
      const open = indexedDB.open('grimoire-copy');
      open.onerror = () => done(0);
      open.onsuccess = () => {
        const db = open.result;
        if (!db.objectStoreNames.contains('slices')) return (db.close(), done(0));
        const count = db.transaction('slices', 'readonly').objectStore('slices').count();
        count.onsuccess = () => (db.close(), done(count.result));
        count.onerror = () => (db.close(), done(0));
      };
    });
  });
}

/** Opens Wren's campaign as Sam, every read answered, and waits until the copy holds the player's three slices. */
async function seen(page: Page, width: number, height: number, scheme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.setViewportSize({ width, height });
  await page.goto('/layout.html?as=player&reads=live');
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await expect.poll(() => copied(page), { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
}

/** Loads the page again (nothing in memory) with the store's reads held, and opens the campaign: from the copy. */
async function reopen(page: Page, flags = '') {
  await page.goto(`/layout.html?as=player&reads=hold${flags}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
}

/** As `reopen`, with every database call held (`&net=hold`), the setting rules included. */
async function reopenNetHeld(page: Page, flags = '') {
  // The campaign list is itself a database read, so the hold starts once it shows (`&net=live`, then `harnessNet`).
  await page.goto(`/layout.html?as=player&net=live${flags}`);
  const campaign = page.getByRole('button', { name: /The Drowned Marches/ });
  await campaign.waitFor();
  await page.evaluate(() => void ((window as unknown as { harnessNet?: string }).harnessNet = 'hold'));
  await campaign.click();
}

/** Opens the Pack tab the way this width offers it (`openTab`, tests/layout/playerTabs.ts; retro of device copy two, finding 3). */
async function openPack(page: Page) {
  await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
  await openTab(page, 'Pack');
}

/** The reads held so far answer as the database, and so does every read from now on: the first refresh is in. */
async function readsAnswer(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { harnessReads?: string; harnessRelease?: () => void };
    w.harnessReads = undefined;
    w.harnessRelease?.();
  });
}

async function checked(page: Page, shot: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

for (const size of SIZES) {
  const tablet = size.name === 'tablet';
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name}, ${scheme}`, () => {
      // Purpose 5 (retro of device copy two, finding 1). `.fails` until #1264 (DC9): with every database call held
      // (`&net=hold`) the open still waits for the setting rules (`loadCampaignSetting`), so the Player tab does not
      // show from the copy. When #1264 lands this passes, `.fails` reports it, and the fix removes `.fails` alone. The
      // checks below keep `&reads=hold`, so the shipped DC2 behaviour and its pictures stay checked meanwhile (review
      // of PR 1295, finding 4).
      test.fails(`${tablet ? 'A1' : 'P1'}: with every database call held, the Player tab and the Pack at once from the copy`, async ({ page }) => {
        await seen(page, size.width, size.height, scheme);
        await reopenNetHeld(page);
        await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible({ timeout: 300 });
        await openPack(page);
        await expect(page.getByRole('button', { name: /^Chalk/ })).toBeVisible({ timeout: 300 });
      });

      test(`${tablet ? 'A1, A2, A2t' : 'P1, P1t'}: the Player tab at once from the copy, then catching up`, async ({ page }) => {
        await seen(page, size.width, size.height, scheme);
        await reopen(page);
        // Purpose 1: the content at once, from the copy, while the reads are out; no "Opening…", no pill yet.
        const vitals = page.getByRole('region', { name: 'Vitals' });
        await expect(vitals).toBeVisible();
        await expect(page.getByText('Opening…')).toHaveCount(0);
        // The picture first, inside the second before the pill (the checks after it take longer).
        if (tablet) await page.screenshot({ path: `test-results/layout-screens/80-A1-open-from-device-tablet-${scheme}.png` });
        if (tablet) await checked(page, `80-A1-open-from-device-tablet-checked-${scheme}`);
        // Purpose 2: after a second, the pill; tapped, dc-4's words.
        const pill = page.getByRole('button', { name: 'Catching up…' });
        await expect(pill).toBeVisible();
        await expect(page.locator('.top-row').getByRole('button', { name: 'Catching up…' })).toBeVisible();
        await expect(vitals).toBeVisible();
        await checked(page, `80-${tablet ? 'A2-slow-refresh-tablet' : 'P1-slow-refresh-375'}-${scheme}`);
        await pill.click();
        await expect(page.getByText(SAY)).toBeVisible();
        await checked(page, `80-${tablet ? 'A2t-slow-refresh-tapped-tablet' : 'P1t-slow-refresh-tapped-375'}-${scheme}`);
        // The fresh answer ends it.
        await readsAnswer(page);
        await expect(pill).toHaveCount(0);
        await expect(vitals).toBeVisible();
      });

      test(`${tablet ? 'A3a, A3b' : 'P2'}: a line taken back since shows from the copy, then goes silently`, async ({ page }) => {
        await seen(page, size.width, size.height, scheme);
        await reopen(page, '&gone=line-chalk');
        await openPack(page);
        const chalk = page.getByRole('button', { name: /^Chalk/ });
        // Purpose 3: as this device saw it. The Pack's own "Opening…" (a status) is not shown; the Player tab's Notes
        // line, kept drawn and hidden, may still say it (WebKit on Home Two, 13 Dec).
        await expect(chalk).toBeVisible();
        await expect(page.getByRole('status').filter({ hasText: 'Opening…' })).toHaveCount(0);
        // The picture first, inside the second before the pill, as page 80's A3a draws it (review of 12 Dec, finding 4).
        if (tablet) await page.screenshot({ path: `test-results/layout-screens/80-A3a-hidden-since-copy-tablet-${scheme}.png` });
        // Not asserted: a slow run (WebKit) can pass the second before the shot, and the pill is then in it (it
        // failed 1 run in 16 in Chromium).
        if (tablet) await checked(page, `80-A3a-hidden-since-copy-tablet-checked-${scheme}`);
        await readsAnswer(page);
        await expect(chalk).toHaveCount(0);
        // Silently: no toast, no word about it.
        await expect(page.getByRole('status').filter({ hasText: /Chalk/ })).toHaveCount(0);
        await expect(page.getByRole('alert')).toHaveCount(0);
        await expect(page.getByRole('button', { name: /^Reed arrows/ })).toBeVisible();
        await checked(page, `80-${tablet ? 'A3b-hidden-since-refreshed-tablet' : 'P2-hidden-since-refreshed-375'}-${scheme}`);
      });
    });
  }
}
