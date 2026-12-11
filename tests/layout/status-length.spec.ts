// pp-16 (#629; spec docs/specs/player-pack-loop.md, seam 3): a condition's length on the Player screen, against page
// 64's frames (docs/design/mockups/december/64-player-pack-loop-sitting-a.html, approved 2026-12-05), on the P1 test
// character's `timed` head (`layout.html?as=player&p1=timed`, src/testing/layoutTimedStatuses.ts). Purposes, each a
// test below, at 1180 × 820 and 375, light and dark:
//   1. 64-C1: three timed statuses in the head; at 375 (the rings on their own row) each its ring with its name and
//      the time left under it ("1 turn left", "2 days left", "until you rest"), the three fitting and each tile above
//      the hit points box; a tablet held sideways keeps the 96 px head's bare rings (Francis, 6 Dec, "C");
//      the until-rest ring is full, not the dashed track.
//   2. 64-C2, 64-C5: a tap on Mire-sleep opens its sheet: "2 of 4 days left" and "Ends after 4 days: the caster's
//      level (4).".
//   3. 64-C4: the GM's + Status for Mire-sleep asks the caster's level with the figure stepper; its targets are 44 px
//      or more and 8 px apart; one accent button, Add Mire-sleep.
//   4. 64-C7: in grey, each ring still carries its symbol and its words (nothing rests on colour alone).
//   The roll's ask (no frame; pp-27) is pictured for sitting C: Reed-pollen sneeze's "Roll 1d6".
//   5. A tablet held upright (820 × 1180), one column: the three rings bare in the head's row, at the right of the
//      notices box (Francis, 11 Dec 2026, "Status circles here"; was their own row as tiles until round 4).
// Each with the shared checks (no sideways scroll, 44 px targets, nothing under 14 px, axe). Named pictures go to
// test-results/layout-screens/ for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

async function openTimed(page: Page) {
  await page.goto('/layout.html?as=player&p1=timed');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-head .status-ring').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The GM's + Status, from Brannoch's card in the marching order (Scene), where the GM puts a status on. */
async function openGmAdd(page: Page) {
  await page.goto('/layout.html?as=gm&p1=timed');
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.getByRole('button', { name: /^Brannoch Fenward, .*Details$/ }).first().click();
  const card = page.getByRole('dialog', { name: 'Brannoch Fenward' });
  await card.getByRole('button', { name: 'Add a status to Brannoch Fenward' }).click();
  await page.evaluate(() => document.fonts.ready);
  return page.getByRole('dialog', { name: 'Add a status to Brannoch Fenward' });
}

const shot = (name: string) => `test-results/layout-screens/${name}.png`;

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`a condition's length, ${size.name} (${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      test(`64-C1: three rings; on their own row each with its name and time left under it; until rest is a full ring (${size.name}, ${scheme})`, async ({ page }) => {
        await openTimed(page);
        const rings = page.locator('.player-head .status-ring');
        await expect(rings).toHaveCount(3);
        if (size.name === 'phone') {
          // One column: the rings on their own row, as tiles (64-C1, C5).
          await expect(page.locator('.player-head .status-ring__words')).toHaveText(['1 turn left', '2 days left', 'until you rest']);
          await expect(page.locator('.player-head .status-ring__name')).toHaveCount(3);
          // The rings level at the top, whatever the words under them.
          const tops = await page.locator('.player-head .status-ring__mark').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().top));
          for (const top of tops) expect(Math.abs(top - tops[0]!)).toBeLessThanOrEqual(0.5);
        } else {
          // A tablet held sideways: the 96 px head keeps its bare rings (Francis, 6 Dec, "C"; the aligned top, ls-1).
          await expect(page.locator('.player-head .status-ring__name')).toHaveCount(0);
          await expect(rings.nth(2)).toHaveAccessibleName(/Lamp-dazzle/);
        }
        // Until rest has an end: no dashed track.
        await expect(rings.nth(2).locator('.status-ring__track--endless')).toHaveCount(0);
        const head = (await page.locator('.player-head').boundingBox())!;
        const hpBox = (await page.locator('.hp-box').first().boundingBox())!;
        for (const b of await rings.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))) {
          expect(b.right).toBeLessThanOrEqual(size.width);
          expect(b.width).toBeGreaterThanOrEqual(44);
          expect(b.height).toBeGreaterThanOrEqual(44);
          // Each tile stays inside the head, above the hit points box.
          expect(b.bottom).toBeLessThanOrEqual(head.y + head.height + 0.5);
          expect(b.bottom).toBeLessThanOrEqual(hpBox.y + 0.5);
        }
        await page.screenshot({ path: shot(`64-C1-timed-rings-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.player-head')).toEqual([]);
      });

      test(`64-C2 / C5: the sheet says the time left and how the length was worked out (${size.name}, ${scheme})`, async ({ page }) => {
        await openTimed(page);
        await page.locator('.player-head .status-ring').nth(1).click();
        const sheet = page.getByRole('dialog', { name: 'Mire-sleep' });
        await expect(sheet.getByText('2 of 4 days left')).toBeVisible();
        await expect(sheet.getByText("Ends after 4 days: the caster's level (4).")).toBeInViewport();
        await waitForSettled(page, '64-C2 picture');
        await page.screenshot({ path: shot(`64-C${size.name === 'phone' ? '5' : '2'}-timed-sheet-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      test(`64-C4: the GM's + Status asks the caster's level with the figure stepper (${size.name}, ${scheme})`, async ({ page }) => {
        const add = await openGmAdd(page);
        await add.getByRole('button', { name: 'Add Mire-sleep' }).click();
        await expect(add.getByRole('heading', { name: 'Mire-sleep on Brannoch Fenward' })).toBeVisible();
        await expect(add.getByText("Lasts as many days as the caster's level.")).toBeVisible();
        // Filled from the last answer for Mire-sleep in the campaign (the status already on: level 4).
        await expect(add.getByText('4 days. Last time: 4.')).toBeVisible();
        const steps = add.getByRole('group', { name: "Caster's level" }).getByRole('button');
        const [less, more] = [(await steps.nth(0).boundingBox())!, (await steps.nth(1).boundingBox())!];
        for (const b of [less, more]) expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(44);
        expect(more.x - (less.x + less.width)).toBeGreaterThanOrEqual(8);
        await expect(add.locator('.button-primary')).toHaveCount(1);
        await page.screenshot({ path: shot(`64-C4-gm-asks-level-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);

        // The roll's ask (no frame; approved from this picture at sitting C, pp-27).
        await add.getByRole('button', { name: 'Back' }).click();
        await add.getByRole('button', { name: 'Add Reed-pollen sneeze' }).click();
        await expect(add.getByRole('group', { name: 'Roll 1d6' })).toBeVisible();
        await page.screenshot({ path: shot(`pp16-roll-ask-${size.width}-${scheme}`) });
        expect(await layoutProblems(page)).toEqual([]);
      });

      test(`64-C7: in grey, each ring keeps its symbol and its words (${size.name}, ${scheme})`, async ({ page }) => {
        await openTimed(page);
        await page.addStyleTag({ content: 'html { filter: grayscale(1); }' });
        const rings = page.locator('.player-head .status-ring');
        const words = ['1 turn left', '2 days left', 'until you rest'];
        for (let i = 0; i < 3; i++) {
          await expect(rings.nth(i).locator('svg').first()).toBeVisible();
          // On their own row the words show under the ring; bare (the sideways tablet's head) they are its name aloud.
          if (size.name === 'phone') await expect(rings.nth(i).locator('.status-ring__words')).toHaveText(words[i]!);
          else await expect(rings.nth(i)).toHaveAccessibleName(new RegExp(i === 2 ? 'Lamp-dazzle' : words[i]!));
        }
        await page.locator('.player-head').screenshot({ path: shot(`64-C7-rings-grey-${size.width}-${scheme}`) });
      });
    });
  }
}

test.describe("a condition's length, a tablet held upright", () => {
  test.use({ viewport: { width: 820, height: 1180 }, colorScheme: 'light' });
  test('one column: the three rings bare in the head\'s row, at the right of the notices box (Francis, 11 Dec 2026)', async ({ page }) => {
    await openTimed(page);
    await expect(page.locator('.player-head .status-ring--bare')).toHaveCount(3);
    await expect(page.locator('.player-head .status-ring__words')).toHaveCount(0);
    const hpBox = (await page.locator('.hp-box').first().boundingBox())!;
    for (const b of await page.locator('.player-head .status-ring').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))) {
      expect(b.bottom).toBeLessThanOrEqual(hpBox.y + 0.5);
    }
    // At the right of the notices box.
    const notices = (await page.locator('.player-head__notices').boundingBox())!;
    const row = (await page.locator('.player-head .status-ring-row').boundingBox())!;
    expect(row.x).toBeGreaterThanOrEqual(notices.x + notices.width - 0.5);
    await page.screenshot({ path: shot('la-r4-timed-rings-820-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });
});

test.describe("a condition's length, the ask's messy data at 375", () => {
  test.use({ viewport: { width: 375, height: 812 }, colorScheme: 'light' });
  test('a 64-letter name, a level and then a roll: everything fits, targets 44 px', async ({ page }) => {
    const add = await openGmAdd(page);
    await add.getByRole('searchbox').fill('Seventh');
    await add.getByRole('button', { name: /^Add The long-drowned/ }).click();
    await expect(add.getByRole('heading', { name: /^The long-drowned .* on Brannoch Fenward$/ })).toBeVisible();
    await expect(add.getByRole('group', { name: "Caster's level" })).toBeVisible();
    await expect(add.getByRole('group', { name: 'Roll 1d4' })).toBeVisible();
    await page.screenshot({ path: shot('pp16-ask-long-name-375-light') });
    expect(await layoutProblems(page)).toEqual([]);
  });
});
