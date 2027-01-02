// A campaign or the app that can't open, in a real browser (#2696; page 143, frames 143-1 to 143-3, approved 2027-01-02:
// the tablet by Francis, the phone by Claude). The page's own code for a part is served broken, as a fault in it would
// be. Purposes, in plain words:
//   1. A fault in the GM's or the player's campaign, or in making a character, shows "This campaign couldn't open." with
//      Reload, under a plain top row with the way back (143-1).
//   2. Reload opens the same campaign; the same fault again says it still can't, and that the others work (143-2).
//   3. The way back shows Your campaigns, another campaign opens, and a later start stays on Your campaigns.
//   4. Once the fault is gone, Reload opens the campaign.
//   5. A fault in Your campaigns shows "The app couldn't open." under the app's name (143-3); one in the shell, the band
//      alone. Reload opens the app once the fault is gone.
//   6. Offline the band, the way back and another campaign work, and the copy the device keeps is all still there.
//   7. At 1,180 and 375, light and dark: nothing runs past the screen, no target is under 44 px, no text is too small,
//      no serious accessibility problem; the button stands beside the words on a tablet and under them on a phone.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { breakPart } from './breakPart.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const LOOKS = [
  { size: 'tablet', width: 1180, height: 820, scheme: 'light' },
  { size: 'tablet', width: 1180, height: 820, scheme: 'dark' },
  { size: 'phone', width: 375, height: 812, scheme: 'light' },
  { size: 'phone', width: 375, height: 812, scheme: 'dark' },
] as const;

const FIRST = 'This campaign couldn’t open.';
const AGAIN = 'This campaign still can’t open. Your other campaigns work.';
const APP = 'The app couldn’t open.';
const MARCHES = /The Drowned Marches/;

/** The dev server hands out every piece of the app again after a reload, which can take longer than a screen's own wait. */
const AFTER_RELOAD = { timeout: 20_000 };

const line = (page: Page) => page.getByRole('alert');
const reload = (page: Page) => page.getByRole('button', { name: 'Reload', exact: true });
const wayBack = (page: Page) => page.getByRole('button', { name: /^‹ (Your campaigns|Campaigns)$/ });
const picker = (page: Page) => page.getByRole('heading', { name: 'Your campaigns' });

async function shoot(page: Page, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** The band's button beside the words on a tablet, under them on a phone. */
async function bandStands(page: Page, size: 'tablet' | 'phone') {
  const words = (await line(page).boundingBox())!;
  const button = (await reload(page).boundingBox())!;
  if (size === 'tablet') expect(button.x).toBeGreaterThanOrEqual(words.x + words.width);
  else expect(button.y).toBeGreaterThanOrEqual(words.y + words.height);
}

for (const { size, width, height, scheme } of LOOKS)
  test.describe(`can’t open (${size}, ${scheme})`, () => {
    test.use({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });

    // Purposes 1, 2 and 3.
    for (const [as, file, part] of [
      ['gm', 'app/GmCampaign.tsx', 'GmCampaign'],
      ['player', 'app/PlayerScreen.tsx', 'PlayerScreen'],
    ] as const)
      test(`a broken campaign, ${as}`, async ({ page }) => {
        await breakPart(page, file, part);
        await page.goto(`/layout.html?as=${as}`);
        await page.getByRole('button', { name: MARCHES }).click();
        await expect(line(page)).toHaveText(FIRST);
        await expect(wayBack(page)).toBeVisible();
        await bandStands(page, size);
        // The drawing's space between the top row and the band.
        const row = (await page.locator('.top-row').boundingBox())!;
        const band = (await page.locator('.error-line--action').boundingBox())!;
        expect(Math.round(band.y - row.y - row.height)).toBe(16);
        await shoot(page, `cant-open-campaign-${as}-${size}-${scheme}`);
        await reload(page).click();
        await expect(line(page)).toHaveText(AGAIN, AFTER_RELOAD);
        await bandStands(page, size);
        await shoot(page, `cant-open-campaign-again-${as}-${size}-${scheme}`);
        await wayBack(page).click();
        await expect(picker(page)).toBeVisible();
        await expect(line(page)).toHaveCount(0);
        await page.reload();
        await expect(picker(page)).toBeVisible(AFTER_RELOAD);
      });

    // Purpose 5.
    test('a broken list of campaigns', async ({ page }) => {
      const mend = await breakPart(page, 'app/Campaigns.tsx', 'CampaignPicker');
      await page.goto('/layout.html?as=gm');
      await expect(line(page)).toHaveText(APP);
      await expect(page.locator('.wordmark--head')).toBeVisible();
      await bandStands(page, size);
      await shoot(page, `cant-open-app-${size}-${scheme}`);
      await mend();
      await reload(page).click();
      await expect(picker(page)).toBeVisible(AFTER_RELOAD);
    });

    test('a broken shell', async ({ page }) => {
      const mend = await breakPart(page, 'ui/ToastHost.tsx', 'ToastHost');
      await page.goto('/layout.html?as=gm');
      await expect(line(page)).toHaveText(APP);
      await expect(page.locator('.wordmark')).toHaveCount(0);
      await bandStands(page, size);
      await shoot(page, `cant-open-shell-${size}-${scheme}`);
      await mend();
      await reload(page).click();
      await expect(picker(page)).toBeVisible(AFTER_RELOAD);
    });
  });

test.describe('can’t open, the ways on', () => {
  test.use({ viewport: { width: 1180, height: 820 }, reducedMotion: 'reduce' });

  // Purpose 4.
  test('Reload opens the campaign once the fault is gone', async ({ page }) => {
    const mend = await breakPart(page, 'app/GmCampaign.tsx', 'GmCampaign');
    await page.goto('/layout.html?as=gm');
    await page.getByRole('button', { name: MARCHES }).click();
    await expect(line(page)).toHaveText(FIRST);
    await mend();
    await reload(page).click();
    await expect(page.locator('.top-row--menu-bar')).toBeVisible(AFTER_RELOAD);
    await expect(line(page)).toHaveCount(0);
  });

  // Purposes 3 and 6: one of the GM's campaigns is broken, the others are not.
  test('offline, another campaign opens and the device keeps its copy', async ({ page, context }) => {
    const kept = () =>
      page.evaluate(async () => {
        const all: Record<string, number> = {};
        for (const { name } of await indexedDB.databases()) {
          const db = await new Promise<IDBDatabase>((done, failed) => {
            const open = indexedDB.open(name!);
            open.onsuccess = () => done(open.result);
            open.onerror = () => failed(open.error);
          });
          for (const store of db.objectStoreNames) {
            all[`${name}/${store}`] = await new Promise<number>((done, failed) => {
              const count = db.transaction(store, 'readonly').objectStore(store).count();
              count.onsuccess = () => done(count.result);
              count.onerror = () => failed(count.error);
            });
          }
          db.close();
        }
        return all;
      });
    // The campaign opens well once, so the device holds a copy of it.
    await page.goto('/layout.html?as=gm&reads=live');
    await page.getByRole('button', { name: MARCHES }).click();
    await expect(page.locator('.top-row--menu-bar')).toBeVisible();
    await expect.poll(async () => (await kept())['grimoire-copy/slices'] ?? 0, { timeout: 10_000 }).toBeGreaterThanOrEqual(1);
    await breakPart(page, 'app/GmCampaign.tsx', 'GmCampaign', 'The Drowned Marches of the Lantern Coast');
    await page.reload();
    await expect(picker(page)).toBeVisible(AFTER_RELOAD);
    const before = await kept();
    await page.waitForLoadState('networkidle');
    await context.setOffline(true);
    await page.getByRole('button', { name: MARCHES }).click();
    await expect(line(page)).toHaveText(FIRST);
    await wayBack(page).click();
    await page.getByRole('button', { name: /The Reedmouth Delve/ }).click();
    await expect(page.locator('.top-row--menu-bar')).toBeVisible();
    await expect(line(page)).toHaveCount(0);
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.getByRole('button', { name: 'Your campaigns' }).click();
    await page.getByRole('button', { name: MARCHES }).click();
    await reload(page).click();
    await expect(line(page)).toHaveText(AGAIN, AFTER_RELOAD);
    for (const [store, count] of Object.entries(before)) expect((await kept())[store], store).toBeGreaterThanOrEqual(count);
  });
});
