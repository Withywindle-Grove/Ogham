// sf-8's built screens beside page 44's TR1 and TR2 (approved by Francis 2026-11-26), on the layout page's invented
// wreck (`layout.html?as=gm&placePage=wreck&sf8=1`, or `&sf8=sent`; src/testing/layoutHarness.tsx), in a real browser at
// 1024 px and 375 px, light and dark. Test pictures only: each test saves its screen under
// test-results/layout-screens/sf8-*.png, to be set beside the approved frame. Purposes, in plain words:
//   A. The Bronze ring's Give (fxl-1; page 67, 67-2 A: where its arrow stood) and eye are each 44 px or more and 8 px
//      apart.
//   B. A tap on the Bronze ring's Give (one thing) opens its sheet: its words, "To a character", "To the party stash", the edit row.
//   C. A tap on the Crate's Give (a count) opens its sheet with "Send all" at the foot's right, under the edit row.
//   D. Once the ring is sent, its arrow is back and its sheet says where it went and in which turn, with "Take it back".
//   E. At 375 px, "Take it back" shows no toast (92-7, #1343), and the sheet offers "To a character" and "To the party
//      stash" again (Home One's audit of #120, finding 1, was a toast over them).
//   F. At 375 px, an empty Save in Edit piece shows no toast: its refusal says why in a pop-up, whole on screen, and the
//      form stays with "Remove this piece" and "Kind" (92-8).
//   G. At 375 px with no sheet open, Remove this piece's toast (92-9, kept with Undo) stands above the tab bar, not over
//      it (the page has no Move on bar since #1669).
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px (layoutProblems).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;

async function openCard(page: Page, scheme: 'light' | 'dark', sf8: '1' | 'sent') {
  await page.emulateMedia({ colorScheme: scheme });
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&sf8=${sf8}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(ring(page).getByRole('button', { name: sf8 === 'sent' ? SENT : GIVE })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const ring = (page: Page) => page.locator('.place-page__piece').filter({ hasText: 'Bronze ring.' });
const crate = (page: Page) => page.locator('.place-page__piece').filter({ hasText: 'Crate.' });
/** The ring's Give while it is unsent, and its arrow once sent (fxl-1). */
const GIVE = 'Bronze ring: give its things';
const SENT = 'Bronze ring: sent. Open it';

async function shot(page: Page, frame: string, width: number, scheme: string) {
  // A sheet from the foot rises into place: the picture waits until it stands.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  await page.screenshot({ path: `test-results/layout-screens/sf8-${frame}-${width}-${scheme}.png` });
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`sf-8 (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      // Purpose: A, Give and the eye are two targets of 44 px or more, 8 px apart (fxl-1, Give in the arrow's place).
      test('A: Give and the eye are 44 px and 8 px apart', async ({ page }) => {
        await openCard(page, scheme, '1');
        const arrow = (await ring(page).getByRole('button', { name: GIVE }).boundingBox())!;
        const eye = (await ring(page).getByRole('button', { name: 'Show players' }).boundingBox())!;
        expect([arrow.width, arrow.height, eye.width, eye.height].every((n) => n >= 44)).toBe(true);
        expect(Math.round(eye.x - (arrow.x + arrow.width))).toBe(8);
        await ring(page).scrollIntoViewIfNeeded();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'pieces', size.width, scheme);
      });

      // Purpose: B, one thing's sheet, where it goes at once.
      test('B: a tap on the Bronze ring opens its sheet with where it goes', async ({ page }) => {
        await openCard(page, scheme, '1');
        await ring(page).getByRole('button', { name: GIVE }).click();
        const sheet = page.getByRole('dialog');
        await expect(sheet.getByText('A plain band of old bronze, on a hook by the cabin door.')).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'To a character' })).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'To the party stash' })).toBeVisible();
        await expect(sheet.getByRole('button', { name: "Edit the piece's words" })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'one-thing', size.width, scheme);
      });

      // Purpose: C, a count's sheet: "Send all" at the foot's right, under the edit row.
      test('C: the Crate opens its sheet with Send all at the foot’s right', async ({ page }) => {
        await openCard(page, scheme, '1');
        await crate(page).getByRole('button', { name: 'Crate: give its things' }).click();
        const sheet = page.getByRole('dialog');
        const all = (await sheet.getByRole('button', { name: 'Send all' }).boundingBox())!;
        const edit = (await sheet.getByRole('button', { name: "Edit the piece's words" }).boundingBox())!;
        const body = (await sheet.locator('.hoard-sheet').boundingBox())!;
        expect(all.y).toBeGreaterThanOrEqual(edit.y + edit.height);
        expect(Math.abs(all.x + all.width - (body.x + body.width))).toBeLessThanOrEqual(1);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'count', size.width, scheme);
      });

      // Purpose: D, a sent piece's sheet: where it went, "Take it back", the edit row.
      test('D: once sent, the ring’s sheet says where it went, with Take it back', async ({ page }) => {
        await openCard(page, scheme, 'sent');
        await expect(ring(page).getByText(/Sent to Wren/)).toBeVisible();
        await ring(page).getByRole('button', { name: SENT }).click();
        const sheet = page.getByRole('dialog');
        await expect(sheet.getByText('Sent to Wren of the Lantern Wardens, turn 1.')).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Take it back' })).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'To a character' })).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'sent', size.width, scheme);
      });
    });
  }
}

/**
 * Waits for a rising sheet to stand still (not the toast's own animations: its countdown ends it), then says which of
 * the targets the toast's box overlaps.
 */
async function covered(page: Page, targets: Record<string, Locator>) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => {
          const on = (a.effect as KeyframeEffect | null)?.target;
          return a.effect?.getTiming().iterations !== Infinity && !(on instanceof Element && on.closest('.toast-host'));
        })
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
  const t = (await page.locator('.toast-host > .toast').boundingBox())!;
  const hit: string[] = [];
  for (const [name, target] of Object.entries(targets)) {
    const b = (await target.boundingBox())!;
    if (t.x < b.x + b.width && b.x < t.x + t.width && t.y < b.y + b.height && b.y < t.y + t.height) hit.push(name);
  }
  return { hit, toast: t };
}

test.describe('sf-8 (phone, 375 px, light): the toast over a sheet', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  // Purpose: E, "Take it back" shows no toast (92-7, #1343: the sheet shows the result); the find sheet offers its next
  // two rows again, To a character and To the party stash, with nothing over them.
  test('E: after Take it back, no toast, and the sheet offers To a character and To the party stash', async ({ page }) => {
    await openCard(page, 'light', 'sent');
    await ring(page).getByRole('button', { name: SENT }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Take it back' }).click();
    await expect(sheet.getByRole('button', { name: 'To a character' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'To the party stash' })).toBeVisible();
    await expect(page.locator('.toast-host > .toast')).toHaveCount(0);
  });

  // Purpose: F, an empty Save in Edit piece is a refusal the app knows at once: no toast; it says why in the pop-up from
  // the Save button over the form, inside the screen, and the form stays open with "Remove this piece" and "Kind" (92-8;
  // the button is taken at the tap, #1357).
  test('F: after an empty Save, no toast; the pop-up from Save says why and the form stays', async ({ page }) => {
    await openCard(page, 'light', '1');
    await ring(page).getByRole('button', { name: GIVE }).click();
    await page.getByRole('dialog').getByRole('button', { name: "Edit the piece's words" }).click();
    const form = page.getByRole('dialog', { name: 'Edit piece' });
    await form.getByLabel('What players will see').fill('');
    await form.getByRole('button', { name: 'Save' }).click();
    const why = page.locator('body > .button-tip');
    await expect(why).toBeVisible();
    await expect(why).toContainText('Write what players will see.');
    const box = (await why.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(812 + 0.5);
    await expect(page.locator('.toast-host > .toast')).toHaveCount(0);
    await page.mouse.click(5, 5);
    await expect(why).toHaveCount(0);
    await expect(form.getByRole('button', { name: 'Remove this piece' })).toBeVisible();
    await expect(form.getByRole('button', { name: /^Kind/ })).toBeVisible();
  });

  // Purpose: G, with no sheet open the toast rises above the tab bar, not over it. An eye shows no toast now (92-6), so
  // the toast is Remove this piece's (92-9: it leaves the view, its toast keeps Undo).
  test('G: with no sheet open, the toast after Remove this piece stands above the tab bar', async ({ page }) => {
    await openCard(page, 'light', '1');
    await ring(page).getByRole('button', { name: GIVE }).click();
    await page.getByRole('dialog').getByRole('button', { name: "Edit the piece's words" }).click();
    await page.getByRole('dialog', { name: 'Edit piece' }).getByRole('button', { name: 'Remove this piece' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const bar = page.getByRole('navigation', { name: 'Campaign sections' });
    await expect(page.locator('.toast-host > .toast')).toContainText('Piece removed:');
    const { hit, toast } = await covered(page, { 'the tab bar': bar });
    expect(hit).toEqual([]);
    expect(toast.y + toast.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
  });
});
