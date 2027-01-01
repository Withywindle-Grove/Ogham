// LU9 (#831; the level-up loop, Seam 4; frames 75-C1, 75-C2, 75-C3, 75-G3 and 75-G4 of
// docs/design/mockups/december/75-level-up-loop-sitting-a.html, approved 2026-12-08): the level notice in the new Player
// tab's Notices and its book pop-up (`layout.html?as=player&new=player&p1=1&levelUp=…`; the level tile's own way to them
// is playerLevelTile.spec.ts's), and the A level side of Give XP or a level (`layout.html?as=gm&givexp=1`),
// src/testing/layoutHarness.tsx. Tablet 1180 × 820, the PC 1440 × 900 and a phone 375 × 812, light and dark;
// `levelUp=messy`: 999,999 XP and long words.
// It saves pictures in test-results/layout-screens for sitting C to set beside the frames; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { timeOption } from './depart.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (width: number) => (width === 375 ? '375' : String(width));

/** Opens the Player tab with the level notice, then its pop-up from the notice's row in the top row's Notices. */
async function openNotice(page: Page, width: number, height: number, scheme: Scheme, flag: string, notice: string, popTitle: string | RegExp = notice) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&new=player&p1=1&levelUp=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page__level .level-tile')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The notice comes once its facts are read: Notices then counts it.
  await page.getByRole('button', { name: /^Notices, \d+ new$/ }).click();
  await page.getByRole('dialog', { name: 'Notifications' }).getByRole('button', { name: notice, exact: true }).click();
  const pop = page.getByRole('dialog', { name: popTitle });
  await expect(pop).toBeVisible();
  return pop;
}

async function checked(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.name} ${size.width}, ${scheme}`;

    // Purpose (75-C1, lu-15): "Level 4 waits" opens the gate's book pop-up: a row a need, ticked or empty (the
    // experience, done, is a way to Experience: ptb-26), an open book (44 px) on downtime and training, the rule's words and
    // page, no Got it and no accent.
    test(`the gate pop-up in an adventure (${at})`, async ({ page }) => {
      const pop = await openNotice(page, size.width, size.height, scheme, 'gated', 'Level 4 waits');
      await expect(pop.getByRole('listitem')).toHaveCount(3);
      await expect(pop.getByRole('listitem').nth(0).getByRole('button', { name: /^6,000 XP, done, .*: open Experience$/ })).toBeVisible();
      await expect(pop.getByRole('listitem').nth(1).getByRole('img', { name: 'Still needed' })).toBeVisible();
      // The gate pop-up's own Rules buttons, not a tab: the open-tab rule's name match is a false positive here.
      // eslint-disable-next-line tome/layout-open-tab
      for (const rules of await allOf(pop.getByRole('button', { name: /^Rules for/ }), { atLeast: 1 })) expect((await rules.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      await expect(pop.getByRole('button', { name: 'Got it' })).toHaveCount(0);
      expect(await pop.locator('.button-primary').count()).toBe(0);
      await checked(page, `75-C1-gate-${shot(size.width)}-${scheme}`);
      // The open book opens the rule over the pop-up, in its own form.
      // eslint-disable-next-line tome/layout-open-tab
      await pop.getByRole('button', { name: 'Rules for training' }).click();
      await expect(page.getByRole('dialog', { name: 'Training' })).toBeVisible();
      await checked(page, `75-C1-gate-rule-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-C3): in downtime, downtime is ticked and the one accent is Plan training.
    test(`the gate pop-up in downtime (${at})`, async ({ page }) => {
      const pop = await openNotice(page, size.width, size.height, scheme, 'downtime', 'Level 4 waits');
      await expect(pop.getByRole('listitem').nth(1).getByRole('img', { name: 'Done' })).toBeVisible();
      const plan = pop.getByRole('button', { name: 'Plan training' });
      expect((await plan.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(await page.locator('.dialog .button-primary').count()).toBe(1);
      await checked(page, `75-C3-gate-downtime-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-C2; ptb-26): with no gate, the notice opens the level-up preview (LU11, #833) at once, as the gold
    // tile does, with nothing between; the tile behind it has the experience.
    test(`ready with no gate (${at})`, async ({ page }) => {
      await openNotice(page, size.width, size.height, scheme, 'ready', 'Level 4 is ready', /reaches level 4$/);
      await expect(page.locator('.level-tile--ready')).toContainText('6,457 of 6,000 experience');
      await checked(page, `75-C2-ready-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-G4): a level the GM gave: the reason in italics, the line, Level up.
    test(`a level from the GM (${at})`, async ({ page }) => {
      const pop = await openNotice(page, size.width, size.height, scheme, 'given', 'Level 4, from the GM');
      await expect(pop.getByRole('button', { name: 'Level up' })).toBeVisible();
      await expect(pop.getByText('At the keep’s door.')).toBeVisible();
      await expect(pop.getByText('Your XP rises to 6,000, the start of level 4. No training needed for this one.')).toBeVisible();
      await checked(page, `75-G4-given-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-G3, as redrawn 17 Dec, #1330): Give XP or a level's A level side (no "…" on the menu item): no
    // amount, its line behind ⓘ as its name, one accent "Give a level to 3".
    test(`Give a level (${at})`, async ({ page }) => {
      if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=gm&givexp=1');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
      await timeOption(page, 'Grant XP');
      const pop = page.getByRole('dialog', { name: 'Give XP or a level' });
      await expect(pop.getByText(/^Wren.*, Odo, Sister Hale/)).toBeVisible();
      await pop.getByRole('button', { name: 'A level' }).click();
      await expect(pop.getByLabel('How much each')).toHaveCount(0);
      await pop.getByLabel('Why', { exact: true }).fill('At the keep’s door');
      await expect(pop.getByRole('button', { name: 'Each can level up at once, with no gate. XP below the level’s start rises to it.' })).toBeVisible();
      const give = pop.getByRole('button', { name: 'Give a level to 3' });
      expect((await give.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(await page.locator('.dialog .button-primary').count()).toBe(1);
      await page.evaluate(() => document.fonts.ready);
      await checked(page, `75-G3-give-level-${shot(size.width)}-${scheme}`);
    });
  }

  // Purpose (messy data): 999,999 XP, a long training name and long words still fit at each width.
  test(`the gate pop-up with messy words (${size.name} ${size.width})`, async ({ page }) => {
    const pop = await openNotice(page, size.width, size.height, 'light', 'messy', 'Level 4 waits');
    await expect(pop.getByText(/has 999,999/)).toBeVisible();
    await checked(page, `75-C1-gate-messy-${shot(size.width)}`);
  });
}
