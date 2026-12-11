// What a person carries (dec5-gaps F, #192; G-228; page 50, approved by Francis 2026-11-28 with findings 1, 5 and 6), on
// the layout page's wreck with Mother Sedge on it (`layout.html?as=gm&placePage=wreck&carries=…`; src/testing/
// layoutHarness.tsx), in a real browser at 1024 px and 375 px, light and dark. Test pictures under
// test-results/layout-screens/carries-*.png, to be set beside page 50's frames. Purposes, in plain words:
//   50-1, 50-2 A. Her piece says "Carries: Warden’s lantern, Iron key.", under no label (fxl-2); after her row on a
//        tablet, in her row under her name on a phone (finding 5; her row is sf-6b's detail row, #205).
//   50-1, 50-2 B. Her words open her sheet: the place over her name, "Carries", a row a thing with its note, the edit
//        row; Send all, its one accent (fx3-12, 77-I2, #869: it replaces page 50's finding 1, "no Send all").
//   50-2 C. A thing's row opens its sheet: To a character, To the party stash, no edit row.
//   50-2 D. After a send to Wren, her row says "Sent to Wren." and her line "Carries: Iron key. Warden’s lantern sent to
//        Wren of the Lantern Wardens.".
//   50-3 A. Sent at another place: her line says so, and her sheet lists it under "Sent before".
//   50-3, 50-1 (piece Q, #228; dgc-5, sb4-12, sb4-13): the "Sent before" line is a row of 44 px or more that opens the
//        thing's sheet, "Sent to Wren at 1. The jetty", with Take it back, whose toast keeps the capitals and has Undo;
//        her line and her sheet follow. A long name and ×999 sent before wrap in their rows (`carries=before-messy`),
//        at both widths, light and dark, and with Larger text at 375 px.
//   50-4 A to D. A long name, ×999 and a thing not in the packs (no id, finding 6; her name in the line, dgc-14);
//        everything sent, "Carries nothing now."
// Each: nothing scrolls sideways, no tap target under 44 px, no text under 14 px, and axe finds no serious problem.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1024, height: 768 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SEDGE = /^A tall woman in a salt-stiff coat/;
const WREN = 'Wren of the Lantern Wardens';
const LONG = 'The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay';

/** Each "Sent before" row on her sheet is a whole target of 44 px or more, and no two overlap (rows of one list, t44-1).
 * Measured on the risen sheet, all rows in one frame: a phone's sheet rises from the foot, and rows read one by one
 * while it moves came out a few pixels apart in WebKit (#219). */
async function beforeRows(page: Page, count: number) {
  const rows = page.getByRole('dialog', { name: /Mother Sedge$/ }).getByRole('button', { name: /^Sent before: / });
  await expect(rows).toHaveCount(count);
  await settled(page);
  const boxes = await rows.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { y: r.y, height: r.height }; }));
  for (const box of boxes) expect(box.height).toBeGreaterThanOrEqual(44);
  for (let i = 1; i < boxes.length; i++) expect(boxes[i]!.y).toBeGreaterThanOrEqual(boxes[i - 1]!.y + boxes[i - 1]!.height - 1);
  return rows;
}

async function open(page: Page, scheme: 'light' | 'dark', carries: string) {
  await page.emulateMedia({ colorScheme: scheme });
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=wreck&session=running&carries=${carries}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.person-carries')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}


/** A phone's sheet rises from the foot: wait until it has. Only animations that end (a looping one never does), and
 * never more than a second. */
async function settled(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))),
      new Promise((done) => setTimeout(done, 1000)),
    ]),
  );
}

async function shot(page: Page, frame: string, width: number, scheme: string) {
  await settled(page);
  await page.screenshot({ path: `test-results/layout-screens/carries-${frame}-${width}-${scheme}.png` });
}

// Purpose: 50-1's toast at 375 px, with Larger text too: a send from her sheet (the long lantern to Wren) shows its toast
// above the sheet without covering the sheet's title or its ✕, and the sheet with its rows stays whole.
for (const scheme of ['light', 'dark'] as const) {
  for (const larger of [false, true]) {
    test(`a send's toast stands clear of her sheet (375 px, ${scheme}${larger ? ', Larger text' : ''})`, async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
      await open(page, scheme, 'messy');
      await page.getByRole('button', { name: SEDGE }).click();
      const lantern = 'The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay';
      await page.getByRole('dialog', { name: /Mother Sedge$/ }).getByText(lantern).click();
      await page.getByRole('dialog', { name: new RegExp(`${lantern}$`) }).getByText('To a character').click();
      await page.getByRole('dialog', { name: 'Send to' }).getByText(WREN).click();
      const toast = page.locator('.toast').filter({ hasText: `${lantern} sent to ${WREN}.` });
      await expect(toast).toBeVisible();
      const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
      await expect(sheet.getByText(`Sent to ${WREN}.`)).toBeVisible();
      // The toast's box ends above the sheet's title and its ✕.
      const toastBox = (await toast.boundingBox())!;
      for (const part of [sheet.getByRole('heading', { name: 'Mother Sedge' }), sheet.getByRole('button', { name: 'Close' })]) {
        const box = (await part.boundingBox())!;
        expect(toastBox.y + toastBox.height <= box.y || box.y + box.height <= toastBox.y).toBe(true);
      }
      expect(await layoutProblems(page)).toEqual([]);
      await shot(page, `toast${larger ? '-larger' : ''}`, 375, scheme);
    });
  }
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`what a person carries (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height } });

      // Purpose: 50-1 and 50-2 A, her piece with the label and the Carries line, placed by the device (finding 5).
      test('her piece says what she carries, placed for the device', async ({ page }) => {
        await open(page, scheme, '1');
        const carries = 'Carries: Warden’s lantern, Iron key.';
        // Since sf-6b (#205) her stat line is her own detail row under her piece, and since fxl-2 (page 67, 67-4) no
        // label stands over it; her Carries line sits in her row under her name on a phone, as its own line after her
        // row on a tablet.
        await expect(page.getByText(/Only you see/)).toHaveCount(0);
        const row = page.getByRole('button', { name: 'Mother Sedge: read it' });
        if (size.name === 'phone') await expect(row).toContainText(carries);
        else {
          await expect(row).not.toContainText('Carries');
          await expect(page.locator('.place-page__detail--line')).toHaveText(carries);
        }
        await page.locator('.person-carries').evaluate((el) => el.scrollIntoView({ block: 'center' }));
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'piece', size.width, scheme);
      });

      // Purpose: 50-1 and 50-2 B and C, her sheet and a thing's sheet; since fx3-12 (77-I2, #869, replacing page 50's
      // finding 1) her sheet has Send all, its one accent.
      test('her sheet lists her things; a thing’s sheet sends it', async ({ page }) => {
        await open(page, scheme, '1');
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(sheet.getByText('Warden’s lantern', { exact: true })).toBeVisible();
        await expect(sheet.getByText('On a cord at her neck')).toBeVisible();
        await expect(sheet.getByRole('button', { name: 'Send all' })).toHaveCount(1);
        await expect(sheet.locator('.button-primary, .stacked-button--primary')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'sheet', size.width, scheme);
        await sheet.getByText('Warden’s lantern', { exact: true }).click();
        const one = page.getByRole('dialog', { name: /Warden’s lantern$/ });
        await expect(one.getByText('To the party stash')).toBeVisible();
        await expect(one.getByText(/Edit the piece/)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'thing', size.width, scheme);
      });

      // Purpose: 50-2 D, after a send to Wren: her row and her line say where it went.
      test('after a send, her row and her line say where it went', async ({ page }) => {
        await open(page, scheme, 'sent');
        await expect(page.locator('.person-carries')).toHaveText(`Carries: Iron key. Warden’s lantern sent to ${WREN}.`);
        await page.getByRole('button', { name: SEDGE }).click();
        const row = page.getByRole('dialog', { name: /Mother Sedge$/ }).getByText(`Sent to ${WREN}.`);
        await expect(row).toBeVisible();
        // Her row keeps its bold line; only the thing's own sheet is plain (C9).
        expect(await row.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('700');
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'sent', size.width, scheme);
      });

      // Purpose: 50-3 A, sent at another place: her line says so and her sheet lists it under "Sent before"; the line is a
      // row of 44 px or more that opens the thing's sheet, which says where it went (sb4-13), with Take it back (dgc-5);
      // Take it back's toast keeps the capitals and has Undo (sb4-12), and her line follows. Sitting C of loop 4, C9 (50-1):
      // on the thing's own sheet "Sent to …" is plain, not bold, while her sheet's rows keep their bold "Sent to …".
      test('a thing sent at another place reads under Sent before, and is taken back from there', async ({ page }) => {
        await open(page, scheme, 'before');
        await expect(page.locator('.person-carries')).toHaveText(`Carries: Iron key. Warden’s lantern sent to ${WREN}.`);
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(sheet.getByText(`Sent before: Warden’s lantern, to ${WREN}, at 1. The jetty.`)).toBeVisible();
        await expect(sheet.getByText('Warden’s lantern', { exact: true })).toHaveCount(0);
        const line = (await beforeRows(page, 1)).first();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'before', size.width, scheme);
        await line.click();
        const one = page.getByRole('dialog', { name: /Warden’s lantern$/ });
        const went = one.getByText(new RegExp(`^Sent to ${WREN} at 1\\. The jetty(, [a-z]+ \\d+)?\\.$`));
        await expect(went).toBeVisible();
        expect(await went.evaluate((el) => getComputedStyle(el).fontWeight)).toBe('400');
        await expect(one.getByRole('button', { name: 'Take it back' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'before-thing', size.width, scheme);
        await one.getByRole('button', { name: 'Take it back' }).click();
        const toast = page.locator('.toast').filter({ hasText: `Taken back from ${WREN}: Warden’s lantern.` });
        await expect(toast).toBeVisible();
        await expect(toast.getByRole('button', { name: /Undo/ })).toBeVisible();
        await expect(page.locator('.person-carries')).toHaveText('Carries: Warden’s lantern, Iron key.');
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'before-taken', size.width, scheme);
      });

      // Purpose (#228): a long name and ×999 sent before wrap in their rows, each 44 px or more, nothing sideways.
      test('a long name and ×999 under Sent before', async ({ page }) => {
        await open(page, scheme, 'before-messy');
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(sheet.getByText(`Sent before: ${LONG}, to ${WREN}, at 1. The jetty.`)).toBeVisible();
        await expect(sheet.getByText(`Sent before: Oil flask ×999, to ${WREN}, at 1. The jetty.`)).toBeVisible();
        await expect(sheet.getByText('One thing Mother Sedge carries isn’t in your packs.')).toBeVisible();
        await beforeRows(page, 2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'before-messy', size.width, scheme);
      });

      // Purpose: 50-4 A and C, a long name, ×999 and a thing not in the packs, with no id on screen (finding 6).
      test('a long name, a count of 999 and a thing not in the packs', async ({ page }) => {
        await open(page, scheme, 'messy');
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(sheet.getByText('The Hooded Lantern of the Nine Drowned Wardens of Saltwick Quay')).toBeVisible();
        await expect(sheet.getByText('Oil flask ×999')).toBeVisible();
        await expect(sheet.getByText('One thing Mother Sedge carries isn’t in your packs.')).toBeVisible();
        await expect(page.getByText(/reed-moon-bell/)).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await shot(page, 'messy', size.width, scheme);
      });

      // Purpose: 50-4 B and D, everything sent: each row says where, and her line "Carries nothing now.".
      test('everything sent: Carries nothing now', async ({ page }) => {
        await open(page, scheme, 'all');
        await expect(page.locator('.person-carries')).toHaveText('Carries nothing now.');
        await page.locator('.person-carries').evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await shot(page, 'all-piece', size.width, scheme);
        await page.getByRole('button', { name: SEDGE }).click();
        const sheet = page.getByRole('dialog', { name: /Mother Sedge$/ });
        await expect(sheet.getByText('Sent to the party stash.')).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, 'all', size.width, scheme);
      });
    });
  }
}

// Purpose (#228): with Larger text at 375 px, the long name and ×999 under "Sent before" still wrap in rows of 44 px or
// more, and the thing's sheet a row opens keeps its line and Take it back whole.
for (const scheme of ['light', 'dark'] as const) {
  test(`Sent before with Larger text (375 px, ${scheme})`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    await open(page, scheme, 'before-messy');
    await page.getByRole('button', { name: SEDGE }).click();
    const rows = await beforeRows(page, 2);
    expect(await layoutProblems(page)).toEqual([]);
    await shot(page, 'before-messy-larger', 375, scheme);
    await rows.first().click();
    const one = page.getByRole('dialog', { name: new RegExp(`${LONG}$`) });
    await expect(one.getByText(new RegExp(`^Sent to ${WREN} at 1\\. The jetty`))).toBeVisible();
    await expect(one.getByRole('button', { name: 'Take it back' })).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
    await shot(page, 'before-thing-larger', 375, scheme);
  });
}
