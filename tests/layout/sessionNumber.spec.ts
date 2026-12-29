// The session number set by hand (FX2-14, #755; fx2-2, fx2-25; page 72 of december, frames 72-G2 and 72-G3, approved
// 2026-12-07), in a real browser on the layout page's invented quay in downtime (`?town=downtime`), its running session
// numbered by `sessionNo` after sessions 1 to 3. What it checks, in plain words:
//   1. 72-G2: "Session 4" in the GM's header is a button read aloud "Session 4. Change the number", 44 px tall, with no
//      underline (97-G2 draws plain words, #1670); it opens "Session number" with 4 in the field between a − and a + that step it (Francis, 2026-12-28), Set the one accent, and the next session's line; a number
//      used before adds that both stay; the pop-up stays inside the screen.
//   2. A 0 entry: Set stays a button and its tap says why in a pop-up that fits the screen.
//   3. 72-G3: Set changes the header to "Session 2", with no toast (the header shows it, 92-T; #1342).
//   4. Session 999: the header's tap keeps to its line and its 44 px.
//   5. On a phone the session is in the header's second line (97-H1, #1670), 44 px tall, opening the pop-up.
//   Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no serious
//   accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

/**
 * The quay's Scene in downtime, its running session numbered `n`. The header stands while the page's read is still out,
 * then is drawn again once it lands (the marching order's still rows give way), so a box measured before that can be
 * null: wait for the read.
 */
async function openScene(page: Page, n: number) {
  await page.goto(`/layout.html?as=gm&town=downtime&sessionNo=${n}`);
  await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
  await expect(page.locator('.scene-page')).toBeVisible();
  await expect(page.getByRole('status', { name: 'Loading the marching order' })).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

/** The pop-up's box lies inside the screen. */
async function insideScreen(page: Page, name: string) {
  const box = (await page.getByRole('dialog', { name }).boundingBox())!;
  const view = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width + 1);
  expect(box.y + box.height).toBeLessThanOrEqual(view.height + 1);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`the session number (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      if (size.name === 'phone') {
        // Purpose 5 (97-H1; #1670): on a phone the session is in the header's second line, its "Session 4" the tap, 44 px
        // tall, opening the pop-up inside the screen.
        test("the tap in the header's second line on a phone", async ({ page }) => {
          await openScene(page, 4);
          const link = page.locator('.top-row').getByRole('button', { name: 'Session 4. Change the number' });
          await expect(link).toBeVisible();
          expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          await link.click();
          await expect(page.getByRole('dialog', { name: 'Session number' })).toBeVisible();
          await insideScreen(page, 'Session number');
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
        return;
      }

      // Purpose 1 (72-G2; 97-G2, #1670): the tap, plain as the frame's words, its pop-up and its lines.
      test('the tap and its pop-up', async ({ page }) => {
        await openScene(page, 4);
        const link = page.getByRole('button', { name: 'Session 4. Change the number' });
        await expect(link).toHaveText('Session 4');
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await link.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('none');
        await link.click();
        const sheet = page.getByRole('dialog', { name: 'Session number' });
        await expect(sheet.getByRole('textbox', { name: 'Session number' })).toHaveValue('4');
        await expect(sheet.getByText('The next session will be 5.')).toBeVisible();
        await expect(page.locator('.button-primary:visible')).toHaveCount(1);
        await expect(sheet.locator('.button-primary')).toHaveText('Set');
        const field = sheet.getByRole('textbox', { name: 'Session number' });
        await sheet.getByRole('button', { name: 'Raise Session number' }).click();
        await expect(field).toHaveValue('5');
        await sheet.getByRole('button', { name: 'Lower Session number' }).click();
        await expect(field).toHaveValue('4');
        await field.fill('2');
        await expect(sheet.getByText('The next session will be 3. Session 2 is in the log already: both stay, each with its date.')).toBeVisible();
        await insideScreen(page, 'Session number');
        await page.screenshot({ path: `test-results/layout-screens/72-G2-session-number-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 2: a 0 entry; Set says why, and nothing changes.
      test('a 0 entry says why', async ({ page }) => {
        await openScene(page, 4);
        await page.getByRole('button', { name: 'Session 4. Change the number' }).click();
        const sheet = page.getByRole('dialog', { name: 'Session number' });
        await sheet.getByRole('textbox', { name: 'Session number' }).fill('0');
        await sheet.getByRole('button', { name: 'Set' }).click();
        const why = page.getByRole('dialog', { name: 'A whole number first' });
        await expect(why.getByText('A session number is a whole number, 1 or more.')).toBeVisible();
        await insideScreen(page, 'A whole number first');
        await page.screenshot({ path: `test-results/layout-screens/session-number-zero-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await why.getByRole('button', { name: 'Close', exact: true }).click();
        await expect(why).toHaveCount(0);
      });

      // Purpose 3 (72-G3): Set; the head shows it, with no toast (#1342).
      test('set, shown in the head with no toast', async ({ page }) => {
        await openScene(page, 4);
        await page.getByRole('button', { name: 'Session 4. Change the number' }).click();
        const sheet = page.getByRole('dialog', { name: 'Session number' });
        await sheet.getByRole('textbox', { name: 'Session number' }).fill('2');
        await sheet.getByRole('button', { name: 'Set' }).click();
        await expect(page.getByRole('button', { name: 'Session 2. Change the number' })).toBeVisible();
        await expect(page.getByText('Session 4 is now Session 2.')).toHaveCount(0);
        await page.screenshot({ path: `test-results/layout-screens/72-G3-session-number-set-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 4: session 999 keeps to its line.
      test('session 999', async ({ page }) => {
        await openScene(page, 999);
        const link = page.getByRole('button', { name: 'Session 999. Change the number' });
        await expect(link).toHaveText('Session 999');
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await link.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
        await page.screenshot({ path: `test-results/layout-screens/session-number-999-${size.name}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
