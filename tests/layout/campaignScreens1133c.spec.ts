// #1133 group c (Francis, 2026-12-19, "Take your advice" on the rest list; built without a drawing under #1133's waiver,
// approved from these pictures before the merge), in a real browser on the layout page. What it checks, in plain
// words, at the tablet held sideways (1180 × 820) and the phone (375), light:
//   * the sign-in code step: Send a new code and Use a different email each draw an icon left of their words (R3-46);
//   * the name step: "Shown to your GM and fellow players." is gone from under the box; the ⓘ beside "Your name" opens
//     it (R4-59);
//   * Your campaigns, empty: "No campaigns yet." alone; the ⓘ beside the invite code and the ⓘ beside Start a new
//     campaign open the moved words (R4-1, R4-2);
//   * New campaign's first step: no "You'll be its GM" line; Cancel and Next each draw an icon (R4-3, R3-40);
//   * its Setting rules step, empty library: "Nothing in your library yet." alone; the ⓘ beside Import a file and the ⓘ
//     beside Create campaign now (R4-4, R4-5);
//   * a creation step's foot (Jo, joined with no character): Leave and Next each draw an icon (R3-11);
//   * the GM's Rules, Time and calendar: the start time's ⓘ stays on the Hour and Minute row at 375 too, level with
//     the boxes (review of PR 1439, finding 4); once the clock has moved, the start time shows with its ⓘ (R4-7);
//   * an opened ⓘ: the name's pop-up over the name step (R4-59);
//   * an invite code's You're invited to join: Not now and Join each draw an icon (R3-1);
//   * the GM's Remove panel on a character: Download a copy, Remove and Cancel each draw an icon (R3-41).
// Every ⓘ is a 44 px target; nothing scrolls sideways; axe finds no serious problem. Saves
// `test-results/layout-screens/1133c-c-<screen>-<width>-light.png`.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

// The stand-in's accepted code (FAKE_EMAIL_CODE in src/testing/fakeDb.ts), copied: the spec stays clear of app modules.
const FAKE_EMAIL_CODE = '246810';
const EMAIL = 'heron@lantern.example';

/** A 44 px target at least, both ways. */
async function isTarget(page: Page, name: string) {
  const box = (await page.getByRole('button', { name }).boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
}

/** Opens the ⓘ, finds the words in its pop-up, and closes it. */
async function infoOpens(page: Page, button: string, dialog: string, words: string | RegExp) {
  await page.getByRole('button', { name: button }).click();
  const pop = page.getByRole('dialog', { name: dialog }).last();
  await expect(pop.getByText(words)).toBeVisible();
  await pop.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog', { name: dialog })).toHaveCount(0);
}

const hasIcon = async (page: Page, name: string | RegExp) => expect(page.getByRole('button', { name }).locator('svg.icon')).toHaveCount(1);

async function clean(page: Page) {
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Signs a new person in: the address fills the code in, and the tap on Sign in sends it (#1596). */
async function signInByLink(page: Page, code: string) {
  await page.goto(`/layout.html?code=${code}&email=${encodeURIComponent(EMAIL)}`);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

const shot = (page: Page, screen: string, width: number) => page.screenshot({ path: `test-results/layout-screens/1133c-c-${screen}-${width}-light.png`, fullPage: true });

for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  test.describe(`#1133 group c (${size.name}, light)`, () => {
    test.use({ viewport: { width: size.width, height: size.height }, colorScheme: 'light' });

    // Purpose: a wrong code leaves the code step on screen; its two buttons draw an icon left of their words (R3-46).
    test('the sign-in code step: icons on its two buttons', async ({ page }) => {
      await signInByLink(page, '135790');
      await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
      await expect(page.getByRole('alert')).toBeVisible();
      await hasIcon(page, /^Send a new code/);
      await hasIcon(page, 'Use a different email');
      await clean(page);
      await shot(page, 'sign-in-code', size.width);
    });

    // Purpose: a new person's name step, the empty campaign list, New campaign's first step and its Setting rules step
    // keep the fact on the face and the how-to behind an ⓘ, and their buttons draw icons (R4-59, R4-1 to R4-5, R3-40).
    test('the name step, Your campaigns and New campaign: how-to behind an ⓘ', async ({ page }) => {
      await signInByLink(page, FAKE_EMAIL_CODE);
      await expect(page.getByRole('heading', { name: 'What should we call you?' })).toBeVisible();
      await expect(page.getByText('Shown to your GM and fellow players.')).toHaveCount(0);
      await isTarget(page, 'About Your name');
      await clean(page);
      await shot(page, 'name', size.width);
      await infoOpens(page, 'About Your name', 'Your name', 'Shown to your GM and fellow players.');
      await page.getByRole('button', { name: 'Continue' }).click();

      await expect(page.getByRole('heading', { name: 'Your campaigns' })).toBeVisible();
      await expect(page.getByText('No campaigns yet.', { exact: true })).toBeVisible();
      await expect(page.getByText(/You can be the GM in one campaign/)).toHaveCount(0);
      await isTarget(page, 'About invite codes');
      await isTarget(page, 'About Start a new campaign');
      await clean(page);
      await shot(page, 'campaigns', size.width);
      await infoOpens(page, 'About invite codes', 'Have an invite code?', 'Start one as GM, or enter an invite code from your GM.');
      await infoOpens(page, 'About Start a new campaign', 'Start a new campaign', /You can be the GM in one campaign/);

      await page.getByRole('button', { name: '+ Start a new campaign (as GM)' }).click();
      await expect(page.getByLabel('Campaign name')).toBeVisible();
      await expect(page.getByText(/You'll be its GM/)).toHaveCount(0);
      await hasIcon(page, 'Cancel');
      await hasIcon(page, 'Next: setting rules');
      await clean(page);
      await shot(page, 'new-campaign', size.width);

      await page.getByLabel('Campaign name').fill('The Heron Road');
      await page.getByRole('button', { name: 'Next: setting rules' }).click();
      await expect(page.getByText('Nothing in your library yet.', { exact: true })).toBeVisible();
      await isTarget(page, 'About Import a file');
      await isTarget(page, 'About Create campaign now');
      await clean(page);
      await shot(page, 'setting-rules', size.width);
      await infoOpens(page, 'About Import a file', 'Import a file', /Import a file to add some/);
      await infoOpens(page, 'About Create campaign now', 'Create campaign now', 'Create campaign now keeps the defaults for the steps left.');
    });

    // Purpose: the GM's Rules for this campaign, Time and calendar: the start time's how-to is behind its ⓘ (R4-7 or R4-8),
    // and Retire campaign's pair draws its icons (R3-42).
    test("the GM's Rules: the start time's ⓘ and Retire's icons", async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /^The Drowned Marches/ }).first().click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: /^Time and calendar/ }).click();
      await expect(page.getByText(/The time the adventure's first day starts|To change the time, use Advance by/)).toHaveCount(0);
      await isTarget(page, 'About Start time');
      // Review of PR 1439, finding 4: the ⓘ stays on the Hour and Minute row at every width, level with the boxes.
      const hourBox = (await page.getByLabel('Hour', { exact: true }).boundingBox())!;
      const infoBox = (await page.getByRole('button', { name: 'About Start time' }).boundingBox())!;
      expect(infoBox.y).toBeLessThan(hourBox.y + hourBox.height);
      expect(infoBox.y + infoBox.height).toBeGreaterThan(hourBox.y);
      await clean(page);
      // The screen as seen, the fields in its middle: a full-page picture draws the fixed bars over them.
      await page.getByLabel('Hour', { exact: true }).evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/1133c-c-gm-rules-time-${size.width}-light.png` });
      await infoOpens(page, 'About Start time', 'Start time', /The time the adventure's first day starts|To change the time, use Advance by/);
      await page.getByRole('button', { name: 'Retire campaign' }).click();
      await hasIcon(page, 'Retire');
      await hasIcon(page, 'Cancel');
      await page.getByRole('button', { name: 'Retire', exact: true }).scrollIntoViewIfNeeded();
      await shot(page, 'gm-rules-retire', size.width);
    });

    // Purpose: an opened ⓘ shows its words in a pop-up over the screen (R4-59, the first of the ten).
    test("an opened ⓘ: the name's pop-up", async ({ page }) => {
      await signInByLink(page, FAKE_EMAIL_CODE);
      await page.getByRole('button', { name: 'About Your name' }).click();
      const pop = page.getByRole('dialog', { name: 'Your name' });
      await expect(pop.getByText('Shown to your GM and fellow players.')).toBeVisible();
      await clean(page);
      await shot(page, 'name-info-open', size.width);
    });

    // Purpose: an invite code opens You're invited to join; Not now and Join draw their icons left of the words (R3-1).
    test('the invite: Not now and Join draw their icons', async ({ page }) => {
      await signInByLink(page, FAKE_EMAIL_CODE);
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByLabel('Have an invite code?').fill('RQ7KX2MP');
      await page.getByRole('button', { name: 'Look up' }).click();
      await expect(page.getByText("You're invited to join")).toBeVisible();
      for (const name of ['Not now', 'Join']) await expect(page.getByRole('button', { name, exact: true }).locator('svg.icon:first-child')).toHaveCount(1);
      await clean(page);
      await shot(page, 'join', size.width);
    });

    // Purpose: Remove from a character's ⋯ opens the panel; Download a copy, Remove and Cancel draw their icons (R3-41).
    test("the GM's Remove panel: its three buttons draw their icons", async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
      await openTab(page, 'Players');
      await page.getByRole('button', { name: 'More for Wren of the Lantern Wardens' }).click();
      await page.getByRole('button', { name: 'Remove', exact: true }).click();
      const panel = page.getByRole('group', { name: /^Remove Wren of the Lantern Wardens/ });
      await expect(panel).toBeVisible();
      for (const name of [/^Download a copy/, /^Remove/, /^Cancel$/]) await expect(panel.getByRole('button', { name }).locator('svg.icon:first-child')).toHaveCount(1);
      await clean(page);
      // The screen as seen, the panel in its middle: a full-page picture draws the fixed bars over it.
      await panel.evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/1133c-c-gm-remove-panel-${size.width}-light.png` });
    });

    // Purpose: once the clock has moved, the start time shows only, its ⓘ on the line after it, and the ⓘ opens the
    // words on changing the time from Scene (R4-7).
    test("the GM's Rules, clock moved: the start time shows with its ⓘ", async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /The Weary Causeway/ }).first().click();
      await openTab(page, 'Rules');
      await page.getByRole('button', { name: /^Time and calendar/ }).click();
      await expect(page.getByText(/^The first day started at/)).toBeVisible();
      await expect(page.getByText(/To change the time, use Advance by/)).toHaveCount(0);
      await isTarget(page, 'About Start time');
      await clean(page);
      await page.getByText(/^The first day started at/).evaluate((e) => e.scrollIntoView({ block: 'center' }));
      await page.screenshot({ path: `test-results/layout-screens/1133c-c-gm-rules-time-moved-${size.width}-light.png` });
      await infoOpens(page, 'About Start time', 'Start time', /To change the time, use Advance by/);
    });

    // Purpose: a creation step's foot draws its icons left of the words (R3-11).
    test("a creation step's foot: icons left of the words", async ({ page }) => {
      await page.goto('/layout.html?as=new&creation=full');
      await page.getByRole('button', { name: /The Fen Census/ }).click();
      await page.getByRole('button', { name: 'Create your character' }).click();
      await page.getByRole('button', { name: /^Guided/ }).click();
      const next = page.locator('.creation-step__actions .creation-step__next');
      await expect(next).toBeVisible();
      await expect(next.locator('svg.icon')).toHaveCount(1);
      await expect(page.locator('.creation-step__actions button').first().locator('svg.icon')).toHaveCount(1);
      await clean(page);
      await shot(page, 'creation', size.width);
    });
  });
}
