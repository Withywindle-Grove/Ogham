// A place's Knowledge sheet (December dec-7 piece 6a; mc-40; mockup december/01 frames 7 and 7b), in a real browser on
// the layout page's invented harbour (`?knowledge=1`; `one` a lone section, `empty` nothing written). What it checks,
// in plain words:
//   * the sheet opens with the facts showing and every section folded, each heading a 44 px target with its first line;
//   * a tap opens a section in place, a second leaves the first open, and the first line goes once it's open;
//   * on a phone the sheet is the whole screen's width; nothing scrolls sideways and axe finds no serious problem, in
//     light and dark, folded, opened, with a lone section and with nothing written;
//   * sf-13 (KN1; `area`, `alone`, `neither`, `long`): a Location's own knowledge under its name, then its Area's; a
//     folded section has no eye; unfolded, its heading's eye and its chevron are each 44 px, 8 px apart, on the
//     heading's row; a tap shares the section and its lines say how far; with long names nothing scrolls sideways;
//   * fxl-3 (`room`; frames 67-5 A, 67-12 A): a room on a floor of an Area shows the Area's part, its lines naming the
//     Area, at 1180, 1440 and 375 px, light and dark; a picture of each under test-results/layout-screens/fx4-*.png.
import { expect } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Knowledge sheet (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: the sheet opens folded, each heading a 44 px target showing the book's first line, and passes the checks.
      test('opens folded, each section with its first line', async ({ page }) => {
        await page.goto('/layout.html?knowledge=1');
        const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: Knowledge' });
        await sheet.waitFor();
        await expect(sheet.getByRole('group', { name: 'Facts' })).toBeVisible();
        const headings = sheet.getByRole('button', { expanded: false });
        await expect(headings).toHaveCount(3);
        for (const box of await Promise.all((await headings.all()).map((h) => h.boundingBox()))) expect(box!.height).toBeGreaterThanOrEqual(44);
        await expect(sheet.locator('.place-facts__first')).toHaveCount(3);
        await expect(sheet.locator('.place-facts__first').first()).toBeVisible();
        if (size.name === 'phone') expect(Math.round((await sheet.boundingBox())!.width)).toBe(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a tap opens a section in place with its list; a second section opens beside it; the first line goes.
      test('opens two sections at once', async ({ page }) => {
        await page.goto('/layout.html?knowledge=1');
        const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: Knowledge' });
        await sheet.getByText('What everyone knows', { exact: true }).click();
        await sheet.getByText('The wreck’s cargo', { exact: true }).click();
        await expect(sheet.getByRole('button', { expanded: true })).toHaveCount(2);
        await expect(sheet.getByRole('button', { name: 'Fold What everyone knows' })).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Fold The wreck’s cargo' })).toBeVisible();
        // Only the folded third keeps its first line.
        await expect(sheet.locator('.place-facts__first')).toHaveCount(1);
        await expect(sheet.getByRole('listitem')).toHaveCount(4);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: a lone section starts open, and a place with nothing written says so; both pass the checks.
      test('a lone section, and nothing written', async ({ page }) => {
        await page.goto('/layout.html?knowledge=one');
        const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: Knowledge' });
        await expect(sheet.getByRole('button', { name: 'Fold The wreck’s cargo', expanded: true })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?knowledge=empty');
        await expect(page.getByText('The pack gives no knowledge for this place.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (sf-13; KN1 B): a Location's own knowledge stands under its name, then the Area's under the Area's name
      // and its quiet line; the place's lone own section starts open with its eye, counted per part (sitting C of loop
      // 4, ⚑ 8); the Area's folded sections carry no eye; the shared one says how far it reached; the foot counts both.
      test("a Location's own, then its Area's", async ({ page }) => {
        await page.goto('/layout.html?knowledge=area');
        const sheet = page.getByRole('dialog', { name: '2. The Wreck: Knowledge' });
        await expect(sheet.getByRole('heading', { level: 3 })).toHaveText(['2. The Wreck', 'The Drowned Harbour']);
        await expect(sheet.getByText('The Area’s knowledge, at each of its places.')).toBeVisible();
        // The place's lone own section starts open, its eye the only one; the Area's three stay folded.
        await expect(sheet.getByRole('switch')).toHaveCount(1);
        await expect(sheet.getByRole('button', { name: 'Fold Who strips her', expanded: true })).toBeVisible();
        await expect(sheet.locator('.place-facts__first')).toHaveCount(3);
        await expect(sheet.getByText('Shared with the party: all of The Drowned Harbour, turn 9.')).toBeVisible();
        await expect(sheet.getByText('1 of 4 sections shared.')).toBeVisible();
        if (size.name === 'phone') expect(Math.round((await sheet.boundingBox())!.width)).toBe(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (KN1, "Yes, per section"): unfolded, the heading's row holds the heading, its eye and its chevron, each
      // tap 44 px and 8 px apart, the eye level with the heading; the line under the words says how far a share
      // reaches; a tap on the eye shares the section and its line says so.
      test("an unfolded section's eye on its heading", async ({ page }) => {
        await page.goto('/layout.html?knowledge=area');
        const sheet = page.getByRole('dialog', { name: '2. The Wreck: Knowledge' });
        await sheet.getByText('The wreck’s cargo', { exact: true }).click();
        const eye = sheet.getByRole('switch', { name: 'Share with the party: The wreck’s cargo' });
        const fold = sheet.getByRole('button', { name: 'Fold The wreck’s cargo' });
        const heading = sheet.locator('.knowledge-fold__head .place-facts__fold-heading').filter({ hasText: 'The wreck’s cargo' });
        const [e, f, h] = await Promise.all([eye.boundingBox(), fold.boundingBox(), heading.boundingBox()]);
        expect(Math.min(e!.width, e!.height, f!.width, f!.height)).toBeGreaterThanOrEqual(44);
        expect(f!.x - (e!.x + e!.width)).toBeGreaterThanOrEqual(8);
        expect(Math.abs(e!.y + e!.height / 2 - (h!.y + h!.height / 2))).toBeLessThanOrEqual(4);
        expect(h!.x + h!.width).toBeLessThanOrEqual(e!.x);
        // Under both open sections, the place's own (open from the start) and this one.
        await expect(sheet.getByText('Not shared. A share reaches the party at every place in The Drowned Harbour.')).toHaveCount(2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await eye.click();
        await expect(sheet.getByRole('switch', { name: 'Shared with the party: The wreck’s cargo' })).toHaveAttribute('aria-checked', 'true');
        await expect(sheet.getByText('2 of 4 sections shared.')).toBeVisible();
        await expect(sheet.getByText('Shared with the party: all of The Drowned Harbour, turn 9.')).toHaveCount(2);
      });

      // Purpose (KN1 A, C): nothing of its own says so, then the Area's; neither says so in one line; long names wrap
      // and nothing scrolls sideways.
      test('nothing of its own, neither, and long names', async ({ page }) => {
        await page.goto('/layout.html?knowledge=alone');
        const alone = page.getByRole('dialog', { name: '0. The Anchorage: Knowledge' });
        await expect(alone.getByText('Nothing written for this place alone.')).toBeVisible();
        await expect(alone.getByRole('heading', { level: 3 })).toHaveText(['The Drowned Harbour']);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?knowledge=neither');
        await expect(page.getByText('The pack gives no knowledge for this place, or for a place it is in.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.goto('/layout.html?knowledge=long');
        const long = page.getByRole('dialog', { name: /Knowledge$/ });
        await long.getByText('How the harbour silted', { exact: true }).click();
        // The place's lone own section open from the start (⚑ 8), and this one.
        await expect(long.getByRole('switch')).toHaveCount(2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// fxl-3 (spec fixes-loop, FX4; page 67, frames 67-5 A and 67-12 A, approved 2026-12-05): the sheet at a room on a floor
// of an Area (`room`), the Area's part found by the app's own rule, at the tablet held sideways, the PC and the phone.
for (const size of [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Knowledge sheet at a room in an Area (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (67-5 A, 67-12 A): a room two levels inside its Area says it has nothing of its own, then shows the
      // Area's knowledge under the Area's name and its quiet line; the shared section names the whole Area; an Area's
      // section opened says a share reaches every place in the Area; the foot counts the Area's two; nothing overflows.
      test("shows the Area's knowledge under the room's nothing", async ({ page }) => {
        await page.goto('/layout.html?knowledge=room');
        const sheet = page.getByRole('dialog', { name: '7. The Grain Loft: Knowledge' });
        await sheet.waitFor();
        await expect(sheet.getByText('Nothing written for this place alone.')).toBeVisible();
        await expect(sheet.getByRole('heading', { level: 3 })).toHaveText(['The Sunken Mill']);
        await expect(sheet.getByText('The Area’s knowledge, at each of its places.')).toBeVisible();
        await expect(sheet.getByText('Shared with the party: all of The Sunken Mill, turn 9.')).toBeVisible();
        await expect(sheet.getByText('1 of 2 sections shared.')).toBeVisible();
        if (size.name === 'phone') expect(Math.round((await sheet.boundingBox())!.width)).toBe(size.width);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await sheet.screenshot({ path: `test-results/layout-screens/fx4-knowledge-room-${size.width}-${scheme}.png` });
        await sheet.getByText('What walks the wheel room', { exact: true }).click();
        await expect(sheet.getByText('Not shared. A share reaches the party at every place in The Sunken Mill.')).toBeVisible();
        const eye = sheet.getByRole('switch', { name: 'Share with the party: What walks the wheel room' });
        const box = await eye.boundingBox();
        expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
