// The GM place page's sitting C answers that change the screen (gpp-7, gpp-12's ⋯ half, gpp-13; Francis, 19 Dec 2026,
// 14:48 UTC; #1416; no mockup: approved from these pictures), in a real browser on the layout page's invented harbour
// (`?as=gm&placePage=spot|spots`, `&session=running` or none yet; src/testing/layoutHarness.tsx). gpp-9's turn tile
// across the card is checked in dungeonPlacePage.spec.ts. What it checks, in plain words:
//   1. gpp-7: on the GM's Rules sheet the place's check sentence stands behind an ⓘ under the check's switch, inside
//      its card; the ⓘ opens the pack's sentence word for word in a pop-up.
//   2. gpp-12: during an expedition the band's ⋯ holds Procedure (and Weather or Rest where the setting has them), each
//      a 44 px row with its icon at the left of its words; Procedure opens the place's strip in a pop-up, a step with
//      words opening them over it.
//   3. gpp-13: before the first session the Menu bar (on a phone, the band's top line) has no session line, not the
//      campaign's name again; once a session starts, "Session 1." is back.
//   4. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

async function open(page: Page, url: string) {
  await page.goto(url);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
}

async function checked(page: Page, shot: string) {
  await page.evaluate(() => document.fonts.ready);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  await page.screenshot({ path: `test-results/layout-screens/${shot}.png` });
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the GM place page's sitting C answers (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1 (gpp-7).
      test("gpp-7: the check's sentence behind an ⓘ under its switch on the Rules sheet", async ({ page }) => {
        await open(page, '/layout.html?as=gm&placePage=spot&session=running');
        await expect(page.locator('.place-page__name')).toBeVisible();
        // The place card's own Rules button, not a tab: the open-tab rule's name match is a false positive here.
        // eslint-disable-next-line tome/layout-open-tab
        await page.locator('.place-page__card').getByRole('button', { name: 'Rules', exact: true }).click();
        const sheet = page.getByRole('dialog', { name: 'Rules' });
        const toggle = sheet.getByRole('switch', { name: 'Encounter check' });
        await expect(toggle).toBeVisible();
        const about = sheet.getByRole('button', { name: 'About Encounter check' });
        await expect(about).toBeVisible();
        // Under the switch, inside the check's card.
        expect((await box(about)).y).toBeGreaterThanOrEqual((await box(toggle)).y + (await box(toggle)).height - 1);
        await expect(sheet.locator('.place-rules__stand-in').getByRole('button', { name: 'About Encounter check' })).toHaveCount(1);
        await expect(sheet.getByText('Roll d6 for an encounter each time the party rows to a new Location.')).toHaveCount(0);
        await checked(page, `gpp-7-rules-sheet-${size.name}-${scheme}`);
        await about.click();
        const popUp = page.getByRole('dialog', { name: 'Encounter check' });
        await expect(popUp).toContainText('Roll d6 for an encounter each time the party rows to a new Location.');
        await checked(page, `gpp-7-check-sentence-${size.name}-${scheme}`);
      });

      // Purpose 2 (gpp-12).
      test("gpp-12: the band's ⋯ holds Procedure, which opens the place's strip in a pop-up", async ({ page }) => {
        await open(page, '/layout.html?as=gm&placePage=spots&session=running&strip=long');
        await expect(page.getByRole('button', { name: 'Next turn' })).toBeVisible();
        // The band keeps no strip during an expedition (gpp-5).
        await expect(page.locator('.scene-band').first().getByRole('group', { name: 'Sequence of play' })).toHaveCount(0);
        await page.getByRole('button', { name: 'Time options' }).click();
        const procedure = page.getByRole('button', { name: 'Procedure' });
        await expect(procedure).toBeVisible();
        // Icon at the left of the words (the app-wide rule), a 44 px row.
        // (The words are the button's own text node, so the icon is measured against the button: it ends in its left half.)
        const icon = await box(procedure.locator('.more-menu__symbol'));
        const row = await box(procedure);
        expect(icon.x + icon.width).toBeLessThan(row.x + row.width / 2);
        expect(row.height).toBeGreaterThanOrEqual(44);
        await checked(page, `gpp-12-band-menu-${size.name}-${scheme}`);
        await procedure.click();
        const popUp = page.getByRole('dialog', { name: 'Procedure' });
        await expect(popUp.getByRole('group', { name: 'Sequence of play' })).toBeVisible();
        await expect(popUp.getByRole('img', { name: 'Look across the water' })).toBeVisible();
        await checked(page, `gpp-12-procedure-${size.name}-${scheme}`);
        await popUp.getByRole('button', { name: 'Moor or cast off: read it' }).click();
        await expect(page.getByRole('dialog', { name: 'Moor or cast off' })).toContainText('Tie off at the posts');
      });

      // Purpose 3 (gpp-13).
      test('gpp-13: no session line before the first session; it returns once one starts', async ({ page }) => {
        await open(page, '/layout.html?as=gm&placePage=spots');
        await expect(page.getByRole('heading', { name: 'No session yet' })).toBeVisible();
        // The date stands (the Menu bar, or the band's top line on a phone); the session line does not.
        await expect(page.locator('.scene-bar__date').first()).toBeVisible();
        await expect(page.locator('.scene-bar__session')).toHaveCount(0);
        await checked(page, `gpp-13-no-session-line-${size.name}-${scheme}`);
        await page.getByRole('button', { name: 'Start session' }).click();
        await expect(page.locator('.scene-bar__session').first()).toContainText('Session 1.');
      });
    });
  }
}
