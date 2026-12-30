// Batch A of plan dec-14-player-audit-fixes (page 38 of december, approved 2026-11-24), on the shared P1-like characters
// (`layout.html?as=player&p1=…`; src/testing/layoutP1Character.ts). Rows 2, 4a and 4b were of the old page's weapon and
// its list "Abilities and traits", gone with #1850. Purposes, each a plain sentence:
//   4c. Scores and Saves keep bare headings: no double rule under them, on a tablet and at 375 px, light and dark.
//       (Movement was a third, on the old page.)
// Row 9 (frame 38-9, replaced on the Player tab by 79-11, la-5: "Hit points" is a tile's label):
//   9a. On the Player tab the hit points box's label has the tiles' label look, as the Armour class tile beside it:
//       face, weight, size, small capitals (none), spacing and case.
//   9b. Nothing in it is under 14 px, at 0 and at 999 hit points too, and the page never scrolls sideways.
//   9c. At Larger text it still matches the tiles' labels.
//   9d. The hit points box elsewhere (the gallery; the full sheet on its own page) keeps its own small, spaced-out label.
// 9a and 9b on a tablet and at 375 px, light and dark.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

/** The type of the Player tab's hit points label and of the tile's beside it. */
async function hpAndHeading(page: Page) {
  const pick = (at: ReturnType<Page['locator']>) =>
    at.first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { family: s.fontFamily, weight: s.fontWeight, size: s.fontSize, variant: s.fontVariantCaps, spacing: s.letterSpacing, transform: s.textTransform };
    });
  return {
    hp: await pick(page.locator('.player-page .hp-box > .stat-tile__label')),
    // The tiles' own label (79-11, la-5): the Armour class tile's, beside it.
    heading: await pick(page.locator('.vitals__tiles .tile:not(.vitals__hp) .stat-tile__label')),
  };
}

async function openPlayerAs(page: Page, p1: string) {
  await page.goto(`/layout.html?as=player&p1=${p1}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .hp-box')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const noSpill = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test.describe(`${size.name}, ${scheme}`, () => {
      test.use({ colorScheme: scheme });

      test(`9a/9b. "Hit points" as the tiles' label, at 11, 0 and 999 (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        for (const p1 of ['1', 'bare', 'packless']) {
          await openPlayerAs(page, p1);
          const { hp, heading } = await hpAndHeading(page);
          expect(hp, p1).toEqual(heading);
          expect(hp.transform, p1).toBe(heading.transform);
          expect(hp.variant).toBe('normal');
          expect(parseFloat(hp.size)).toBeGreaterThanOrEqual(14);
          const sizes = await page.locator('.player-page .hp-box').evaluate((box) =>
            Array.from(box.querySelectorAll<HTMLElement>('*'))
              .filter((n) => n.textContent?.trim())
              .map((n) => parseFloat(getComputedStyle(n).fontSize)),
          );
          expect(Math.min(...sizes), p1).toBeGreaterThanOrEqual(14);
          expect(await noSpill(page)).toBeLessThanOrEqual(0);
        }
      });

      test(`4c. Scores and Saves keep bare headings (${size.name}, ${scheme})`, async ({ page }) => {
        await page.setViewportSize({ width: size.width, height: size.height });
        await openPlayerAs(page, '1');
        for (const name of ['Scores', 'Saves']) {
          const section = page.getByRole('region', { name, exact: true });
          await expect(section).toBeVisible();
          const doubles = await section.evaluate((el) =>
            Array.from(el.querySelectorAll<HTMLElement>(':scope > *')).filter((n) => getComputedStyle(n).borderTopStyle === 'double').length,
          );
          expect(doubles, name).toBe(0);
        }
      });
    });
  }
}

test(`9c. at Larger text "Hit points" still matches the tiles' labels (phone, light)`, async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.setViewportSize({ width: 375, height: 812 });
  await openPlayerAs(page, '1');
  const { hp, heading } = await hpAndHeading(page);
  expect(hp).toEqual(heading);
  expect(await noSpill(page)).toBeLessThanOrEqual(0);
});

test(`9d. the hit points box elsewhere keeps its small, spaced-out label (gallery, full sheet)`, async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const label = (sel: string) =>
    page.locator(sel).first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { size: s.fontSize, spacing: parseFloat(s.letterSpacing), transform: s.textTransform };
    });
  await page.goto('/gallery.html');
  await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
  const gallery = await label('#players-standard .hp-box > .stat-tile__label');
  expect(gallery.size).toBe('14px');
  expect(gallery.spacing).toBeGreaterThan(0);
  expect(gallery.transform).toBe('none');
  // The full sheet on its own page: from a phone's menu.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/layout.html?as=player&full=1');
  await page.getByRole('button', { name: /The Fen Ledger/ }).click();
  await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Full character sheet', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Level' })).toBeVisible();
  const sheet = page.locator('.hp-box > .stat-tile__label').filter({ visible: true });
  await expect(sheet.first()).toBeVisible();
  expect(await sheet.first().evaluate((el) => el.closest('.player') === null)).toBe(true);
  expect(await sheet.first().evaluate((el) => getComputedStyle(el).fontSize)).toBe('14px');
});
