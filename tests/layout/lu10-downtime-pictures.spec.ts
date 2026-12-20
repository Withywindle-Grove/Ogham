// Two pictures the level-up loop owed (review of #1049, Important 7): the GM's place page in downtime, the Mentors list
// under the party tile, since Waiting for you left the place page (92-1) (LU10, #832; frame 75-D4 of
// docs/design/mockups/december/75-level-up-loop-sitting-a.html, redrawn for Notices and approved 2026-12-17, draws the
// Mentors card alone, full width, under the Scene band, the request in the Notices pop-up: the placement is Francis's ⚑;
// `layout.html?as=gm&p1=1&levelUp=downtime&training=gm-town`), and the Share party XP sheet with a
// person in training whose share is lost (LU10, lu-18; no frame draws it: LU10's ⚑ 3; `layout.html?as=gm&share=training`);
// src/testing/layoutHarness.tsx. Tablet 1180 × 820, the PC 1440 × 900 and a phone 375 × 812, light and dark.
// It saves pictures in test-results/layout-screens to set beside the frames; they show what is built and approve
// nothing. Not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart } from './depart.ts';
import { endExpeditionAt } from './endExpedition.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (width: number) => (width === 375 ? '375' : String(width));

async function checked(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

async function opened(page: Page, width: number, height: number, scheme: Scheme, query: string) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?${query}`);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`${size.name} ${size.width}, ${scheme}`, () => {
      // Purpose (75-D4): in downtime with the party back at a safe place, the GM's place page shows, and the Mentors
      // list (Dame Orrin among them) stands under the party tile: its top at or below the tile's foot.
      test('the GM’s place page in downtime, with the Mentors list', async ({ page }) => {
        await opened(page, size.width, size.height, scheme, 'as=gm&p1=1&levelUp=downtime&training=gm-town');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('.place-page')).toBeVisible();
        const mentors = page.locator('.place-page').getByRole('region', { name: 'Mentors' });
        await expect(mentors).toBeVisible();
        await expect(mentors).toContainText('Dame Orrin');
        const party = await page.locator('.place-page .place-page__party-tile').boundingBox();
        const list = await mentors.boundingBox();
        expect(party).not.toBeNull();
        expect(list!.y).toBeGreaterThanOrEqual(party!.y + party!.height);
        await mentors.scrollIntoViewIfNeeded();
        await checked(page, `75-D4-gm-place-mentors-${shot(size.width)}-${scheme}`);
      });

      // Purpose (review 5 of the level-up loop, Important 2; review 6, nits 2 and 3; 92-6): Shown and Show players on
      // the place page's Mentors list are an on/off control: a tap either way shows no toast, the button glows and its
      // words change (the layout page shows every mentor, so the tap hides Brother Fenn, then shows him again); the
      // second tap comes after the first glow has gone, so its glow is its own. Pictures of the glow at 1180 and 375,
      // the list's foot in view.
      test('Shown and Show players glow once on the button, with no toast', async ({ page }) => {
        await opened(page, size.width, size.height, scheme, 'as=gm&p1=1&levelUp=downtime&training=gm-town');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await page.evaluate(() => document.fonts.ready);
        const mentors = page.locator('.place-page').getByRole('region', { name: 'Mentors' });
        await mentors.getByRole('button', { name: 'Shown: Brother Fenn. Tap to hide from players' }).click();
        const show = mentors.getByRole('button', { name: 'Show players: Brother Fenn' });
        await expect(show).toHaveClass(/reveal-glow/);
        await expect(page.locator('.toast')).toHaveCount(0);
        await expect(show).not.toHaveClass(/reveal-glow/, { timeout: 3000 });
        await mentors.getByRole('button', { name: 'Mark a person as a mentor' }).scrollIntoViewIfNeeded();
        await show.click();
        const shown = mentors.getByRole('button', { name: 'Shown: Brother Fenn. Tap to hide from players' });
        await expect(shown).toHaveClass(/reveal-glow/);
        // The glow lasts a second: the picture first.
        if (size.width === 1180 || size.width === 375) await page.screenshot({ path: `test-results/layout-screens/75-D4-gm-mentors-glow-${shot(size.width)}-${scheme}.png` });
        await expect(page.locator('.toast')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (review 6 of the level-up loop, Important 1; 92-8): while one mentor's save runs (held by the layout
      // page's `net`), a tap on another mentor's button says "Still saving…" in the pop-up from that button, wholly in
      // view, with no toast. Pictures at 1180 and 375, light.
      test('a tap on another mentor while one saves says Still saving… from its button', async ({ page }) => {
        await opened(page, size.width, size.height, scheme, 'as=gm&p1=1&levelUp=downtime&training=gm-town&net=live');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await page.evaluate(() => document.fonts.ready);
        const mentors = page.locator('.place-page').getByRole('region', { name: 'Mentors' });
        const fenn = mentors.getByRole('button', { name: 'Shown: Brother Fenn. Tap to hide from players' });
        await expect(fenn).toBeVisible();
        await mentors.getByRole('button', { name: 'Mark a person as a mentor' }).scrollIntoViewIfNeeded();
        // From here every database call waits, so Dame Orrin's save is still running when Brother Fenn is tapped.
        await page.evaluate(() => {
          (window as unknown as { harnessNet?: string }).harnessNet = 'hold';
        });
        const orrin = mentors.getByRole('button', { name: 'Shown: Dame Orrin. Tap to hide from players' });
        await orrin.click();
        await expect(orrin).toHaveAttribute('aria-busy', 'true');
        await fenn.click();
        const tip = page.locator('body > .button-tip');
        await expect(tip).toBeVisible();
        await expect(tip).toContainText('Still saving…');
        await expect(tip).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.toast')).toHaveCount(0);
        if ((size.width === 1180 || size.width === 375) && scheme === 'light') await page.screenshot({ path: `test-results/layout-screens/75-D4-gm-mentors-still-saving-${shot(size.width)}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (lu-18, LU10): with the setting's training losing XP, the person in training reads "In training, N
      // lost" on the split's row, in the cap's form (75-M1), and the sheet still fits.
      test('the Share party XP sheet with a person in training', async ({ page }) => {
        await opened(page, size.width, size.height, scheme, 'as=gm&share=training');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();
        await page.getByRole('button', { name: 'Start session' }).click();
        await page.getByRole('button', { name: 'Depart' }).click();
        await departStart(page);
        await page.getByRole('button', { name: 'Time options' }).click();
        await page.getByRole('button', { name: 'End expedition' }).click();
        await endExpeditionAt(page);
        const card = page.getByRole('region', { name: 'Expedition ended' });
        await expect(card).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
        await card.getByRole('button', { name: 'Share party XP, 255' }).click();
        const sheet = page.getByRole('dialog', { name: 'Share party XP' });
        await expect(sheet).toBeVisible();
        const lost = sheet.getByText(/^In training, [\d,]+ lost$/);
        await expect(lost).toBeVisible();
        await lost.scrollIntoViewIfNeeded();
        await checked(page, `LU10-share-training-${shot(size.width)}-${scheme}`);
      });
    });
  }
}
