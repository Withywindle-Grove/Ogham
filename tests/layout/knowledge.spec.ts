// The Knowledge tab of the GM's Region sheet (page 97, 97-G68, approved 2026-12-22; #1742), in a real browser on the
// layout page's invented harbour (`?knowledge=1`; `one` a lone section, `empty` nothing written). It took the place of
// the old Knowledge sheet, which folded its sections and said how far each was shared (#1693). What it checks, in plain
// words:
//   * the sheet opens with the facts showing and every section whole, each heading with its eye, a 44 px target;
//   * on a phone the sheet is the whole screen's width; nothing scrolls sideways and axe finds no serious problem, in
//     light and dark, with several sections, a lone one and nothing written;
//   * `area`, `alone`, `neither`, `long`: a Location's own knowledge under its name, then its Area's under the Area's; a
//     place with nothing of its own is left out; the eye is level with its heading and beside it, and a tap shows that
//     section to the players; with long names nothing scrolls sideways;
//   * `room` (fxl-3): a room on a floor of an Area shows the Area's part, at 1180, 1440 and 375 px, light and dark; a
//     picture of each under test-results/layout-screens/fx4-*.png.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Region sheet's Knowledge (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: the sheet opens with the facts showing and each section's heading with its eye, a 44 px target, and
      // passes the checks.
      test('opens with the facts, each section with its eye', async ({ page }) => {
        await page.goto('/layout.html?knowledge=1');
        const sheet = page.getByRole('dialog', { name: 'Region' });
        await sheet.waitFor();
        await expect(sheet.getByRole('group', { name: 'Facts' })).toBeVisible();
        await expect(sheet.locator('.headed-piece .section-heading')).toHaveText(['What everyone knows', 'The wreck’s cargo', 'What the Tidewife wants']);
        const eyes = sheet.getByRole('switch');
        await expect(eyes).toHaveCount(3);
        for (const box of await Promise.all((await eyes.all()).map((e) => e.boundingBox()))) expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        if (size.name === 'phone') expect(Math.round((await sheet.boundingBox())!.width)).toBe(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: every section stands whole from the start, its list as a list, with no tap.
      test('shows every section whole at once', async ({ page }) => {
        await page.goto('/layout.html?knowledge=1');
        const sheet = page.getByRole('dialog', { name: 'Region' });
        await expect(sheet.getByText('Nobody crosses at slack water.')).toBeVisible();
        await expect(sheet.getByText('It is the reason she sailed at night.')).toBeVisible();
        await expect(sheet.getByText('She is seen on the bar at slack water and nowhere else.')).toBeVisible();
        await expect(sheet.getByRole('listitem')).toHaveCount(4);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a lone section stands whole too, and a place with nothing written says so; both pass the checks.
      test('a lone section, and nothing written', async ({ page }) => {
        await page.goto('/layout.html?knowledge=one');
        const sheet = page.getByRole('dialog', { name: 'Region' });
        await expect(sheet.locator('.headed-piece .section-heading')).toHaveText(['The wreck’s cargo']);
        await expect(sheet.getByText('It is the reason she sailed at night.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?knowledge=empty');
        await expect(page.getByText('The book has no knowledge for this region.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (97-G68): a Location's own knowledge stands under its name, then the Area's under the Area's name; each
      // section has its eye, and only the shared one's is on.
      test("a Location's own, then its Area's", async ({ page }) => {
        await page.goto('/layout.html?knowledge=area');
        const sheet = page.getByRole('dialog', { name: 'Region' });
        await expect(sheet.getByRole('heading', { level: 3 })).toHaveText(['2. The Wreck', 'The Drowned Harbour']);
        await expect(sheet.locator('.headed-piece .section-heading')).toHaveText(['Who strips her', 'How the harbour silted', 'The wreck’s cargo', 'What the Tidewife wants']);
        await expect(sheet.getByRole('switch')).toHaveCount(4);
        await expect(sheet.getByRole('switch', { checked: true })).toHaveCount(1);
        await expect(sheet.getByRole('switch', { name: 'Shown to the players: How the harbour silted' })).toHaveAttribute('aria-checked', 'true');
        if (size.name === 'phone') expect(Math.round((await sheet.boundingBox())!.width)).toBe(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (rgs-2): the heading's row holds the heading, then its eye, a 44 px target level with the heading; a tap
      // on the eye shows that section to the players and leaves the others as they were.
      test("a section's eye on its heading", async ({ page }) => {
        await page.goto('/layout.html?knowledge=area');
        const sheet = page.getByRole('dialog', { name: 'Region' });
        const eye = sheet.getByRole('switch', { name: 'Shown to the players: The wreck’s cargo' });
        const heading = sheet.locator('.headed-piece .section-heading').filter({ hasText: 'The wreck’s cargo' });
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        const [e, h] = await Promise.all([eye.boundingBox(), heading.boundingBox()]);
        expect(Math.min(e!.width, e!.height)).toBeGreaterThanOrEqual(44);
        expect(Math.abs(e!.y + e!.height / 2 - (h!.y + h!.height / 2))).toBeLessThanOrEqual(4);
        expect(h!.x + h!.width).toBeLessThanOrEqual(e!.x);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByRole('switch', { checked: true })).toHaveCount(2);
        await expect(sheet.getByRole('switch', { name: 'Shown to the players: How the harbour silted' })).toHaveAttribute('aria-checked', 'true');
      });

      // Purpose: a place with nothing of its own is left out and the Area's stands, with no name over it (#2452); neither
      // says so in one line; long names wrap and nothing scrolls sideways.
      test('nothing of its own, neither, and long names', async ({ page }) => {
        await page.goto('/layout.html?knowledge=alone');
        const alone = page.getByRole('dialog', { name: 'Region' });
        await expect(alone.getByRole('switch').first()).toBeVisible();
        await expect(alone.getByRole('heading', { name: 'The Drowned Harbour' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?knowledge=neither');
        await expect(page.getByText('The book has no knowledge for this region.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?knowledge=long');
        const long = page.getByRole('dialog', { name: 'Region' });
        await expect(long.getByRole('switch')).toHaveCount(5);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// fxl-3 (spec fixes-loop, FX4): the sheet at a room on a floor of an Area (`room`), at the tablet held sideways, the PC
// and the phone.
for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Region sheet's Knowledge at a room in an Area (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: a room two levels inside its Area, with nothing of its own, shows the Area's knowledge alone, with no name
      // over it (#2452), both sections with their eyes, the shared one's on; nothing overflows, before a tap on an eye and
      // after.
      test("shows the Area's knowledge where the room has none", async ({ page }) => {
        await page.goto('/layout.html?knowledge=room');
        const sheet = page.getByRole('dialog', { name: 'Region' });
        await sheet.waitFor();
        await expect(sheet.getByRole('heading', { name: 'The Sunken Mill' })).toHaveCount(0);
        await expect(sheet.getByRole('switch')).toHaveCount(2);
        await expect(sheet.getByRole('switch', { name: 'Shown to the players: Who drowned the mill' })).toHaveAttribute('aria-checked', 'true');
        if (size.name === 'phone') expect(Math.round((await sheet.boundingBox())!.width)).toBe(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await sheet.screenshot({ path: `test-results/layout-screens/fx4-knowledge-room-${size.width}-${scheme}.png` });
        const eye = sheet.getByRole('switch', { name: 'Shown to the players: What walks the wheel room' });
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        const box = await eye.boundingBox();
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
