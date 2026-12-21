// The Magic rules sheet (loop 9a, RC-3 #981; page 84, frame 84-G1, approved 2026-12-10; mt-9, mt-35, mt-37), in a
// real browser, opened from the component gallery's "Open Magic rules" at its turning section (an invented chapter with
// a 47-character heading and a pack named at length, issue 999). Purposes, each a plain sentence:
//   1. On a tablet held sideways (1180 px), light and dark, the contents sit at the left and the chosen section at the
//      right, beside them, never under; the section named is the one open; every contents entry and ✕ is a 44 px target;
//      the long heading and the long pack name wrap inside the card; nothing spills sideways and the layout and
//      accessibility checks find nothing.
//   2. On a phone (375 px), light and dark, the sheet opens on the section named, with Back (44 px; the back icon left
//      of the word since #1133 R3-52, Francis 2026-12-19, in place of "‹") to the contents;
//      the contents are 44 px entries; nothing spills sideways, and the checks find nothing on either screen.
// The pictures go to test-results/layout-screens/magic-rules-* for sitting C, beside 84-G1.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const LONG = 'Lanterns, wards and the turning of the restless';

async function openSheet(page: Page, scheme: 'light' | 'dark') {
  await page.goto(`/gallery.html?theme=${scheme}`);
  await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
  await page.getByRole('button', { name: 'Open Magic rules' }).click();
  const sheet = page.getByRole('dialog', { name: 'Magic rules' });
  await expect(sheet).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  // The sheet's own animations only: the gallery also draws the Menu bar's drawer, whose Sections row breathes forever.
  await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return sheet;
}

/** Every one at least 44 px tall and wide enough to tap. */
async function expectTargets(buttons: Locator, what: string) {
  for (const button of await allOf(buttons, { atLeast: 1 })) {
    const box = (await button.boundingBox())!;
    expect(Math.round(box.height), `${what} "${await button.textContent()}" is 44 px tall`).toBeGreaterThanOrEqual(44);
    expect(Math.round(box.width), `${what} "${await button.textContent()}" is 44 px wide`).toBeGreaterThanOrEqual(44);
  }
}

/** Nothing inside the card reaches past its right edge, nor the page past the screen. */
async function expectFits(page: Page, sheet: Locator, width: number) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  const spill = await sheet.evaluate((card) => {
    const edge = card.getBoundingClientRect().right + 1;
    return [...card.querySelectorAll('*')].filter((el) => el.getBoundingClientRect().right > edge).map((el) => el.className || el.tagName);
  });
  expect(spill, 'nothing spills past the card').toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.describe('tablet', () => {
      test.use({ viewport: { width: 1180, height: 820 } });

      test(`1. contents at the left, the section named at the right (1180 px, ${scheme})`, async ({ page }) => {
        const sheet = await openSheet(page, scheme);
        const contents = sheet.getByRole('navigation', { name: 'Contents' });
        const section = sheet.getByRole('article', { name: LONG });
        await expect(section).toBeVisible();
        await expect(contents.getByRole('button', { name: LONG })).toHaveAttribute('aria-current', 'true');
        const [c, s] = [(await contents.boundingBox())!, (await section.boundingBox())!];
        expect(c.x + c.width, 'the contents end before the section starts').toBeLessThanOrEqual(s.x);
        expect(Math.abs(c.y - s.y), 'the two columns start on one line').toBeLessThanOrEqual(2);
        await expectTargets(contents.getByRole('button'), 'the contents entry');
        await expectTargets(sheet.getByRole('button', { name: 'Close' }), '✕');
        await expectFits(page, sheet, 1180);
        await page.screenshot({ path: `test-results/layout-screens/magic-rules-1180-${scheme}.png` });
      });
    });

    test.describe('phone', () => {
      test.use({ viewport: { width: 375, height: 812 } });

      test(`2. the section named, then the contents (375 px, ${scheme})`, async ({ page }) => {
        const sheet = await openSheet(page, scheme);
        await expect(sheet.getByRole('article', { name: LONG })).toBeVisible();
        await expectTargets(sheet.getByRole('button', { name: 'Back to Contents' }), 'Back');
        await expect(sheet.getByRole('button', { name: 'Back to Contents' }).locator('svg.icon:first-child')).toHaveCount(1);
        await expect(sheet.getByRole('button', { name: 'Back to Contents' })).not.toContainText('‹');
        await expectTargets(sheet.getByRole('button', { name: 'Close' }), '✕');
        await expectFits(page, sheet, 375);
        await page.screenshot({ path: `test-results/layout-screens/magic-rules-375-${scheme}-section.png` });

        await sheet.getByRole('button', { name: 'Back to Contents' }).click();
        const contents = sheet.getByRole('navigation', { name: 'Contents' });
        await expect(contents).toBeVisible();
        await expectTargets(contents.getByRole('button'), 'the contents entry');
        await expectFits(page, sheet, 375);
        await page.screenshot({ path: `test-results/layout-screens/magic-rules-375-${scheme}-contents.png` });
      });
    });
  });
}

// Delta review 1 of PR 1009 (Important 2). Purpose, as a plain sentence:
//   The Magic rules title is 24 px in ink, as 84-G1 draws it (`.ptitle`, `--text-24`), the same title as Spell lists.
test('the Magic rules title is 24 px in ink (tablet 1180 px, light)', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const sheet = await openSheet(page, 'light');
  const title = sheet.locator('.dialog__title');
  const want = await page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.fontSize = 'var(--text-24)';
    probe.style.color = 'var(--ink)';
    document.body.append(probe);
    const look = { size: getComputedStyle(probe).fontSize, colour: getComputedStyle(probe).color };
    probe.remove();
    return look;
  });
  expect(await title.evaluate((el) => ({ size: getComputedStyle(el).fontSize, colour: getComputedStyle(el).color })), 'the title is 24 px in ink').toEqual(want);
});
