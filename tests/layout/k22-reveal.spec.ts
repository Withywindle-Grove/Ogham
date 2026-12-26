// K22's screens (batch K2: K22c, K22e; page 33, approved 2026-11-21) and the GM's eye rows that replaced the Reveal
// pop-up (MG-5, #1035; frame 85-F2 of page 85, approved 2026-12-10), in a real browser on a phone (375 px) and a tablet
// held sideways (1180 px), in light and dark, on layout.html?k22=1 (Wren's Bronze ring, unidentified, and the Hooded
// lantern with nine hidden facts, a 51-letter true name and 999 charges). Purposes, in plain words:
//   1. The GM's sheet in the view shows one eye row a hidden fact, each Eye toggle at least 44 px, with at least 8 px
//      between two eyes, and "Edit what players see" at least 44 px high; the form opens in its own form, the Sheet:
//      from the foot on a phone, centred on a tablet; "Save" at least 44 px high; long words grow the fields with
//      nothing cut. No sideways scrolling, no text under 14 px, no small targets, no serious accessibility problem.
//   2. 85-F2: a tap on an eye opens it in place with no toast (92-6, 92-7; Undo is in the log), the spark's eye opens
//      too (pick 6), and the sheet stays; a second tap shuts it again (B3).
//   3. Nine facts, a 51-letter true name and 999 charges: every row lays out with nothing cut or overlapping, the eyes
//      in one column at the right.
//   4. Sam's sheet of the ring: its face, its look and "What you notice", laid out as cleanly.
//   5. "Its charges / Not set yet" (Home Two's audit of #50, findings 4 and 5; hard rule 10): its eye is a tap that
//      says why in the pop-up from the eye (92-8), whole on screen, and tells nothing.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

async function openInView(page: Page, width: number, height: number, scheme: 'light' | 'dark', extra = '') {
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=gm&new=pack&k22=1${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches/ }).click();
  await openTab(page, 'Players');
  await page.getByRole('button', { name: "Open Wren of the Lantern Wardens’ pack" }).click();
  await expect(page.getByRole('note')).toBeVisible();
}

/** The pop-up's form as K22b and K22i draw it: from the foot on a phone, centred on a tablet; whole on screen. */
async function expectSheetForm(dialog: Locator, width: number, height: number) {
  const box = (await dialog.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 0.5);
  if (width < 700) {
    await expect(dialog).toHaveClass(/dialog--sheet/);
    expect(Math.abs(box.y + box.height - height)).toBeLessThanOrEqual(1);
  } else {
    expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThanOrEqual(2);
  }
}

/** The sheet's Eye toggles: each at least 44 px, at least 8 px apart, and all in one column at the sheet's right. */
async function expectEyes(sheet: Locator, atLeast: number) {
  const eyes = await allOf(sheet.getByRole('switch', { name: /^Shown to players: / }), { atLeast });
  const boxes = await Promise.all(eyes.map((e) => e.boundingBox()));
  const sheetBox = (await sheet.boundingBox())!;
  for (const [i, box] of boxes.entries()) {
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width).toBeLessThanOrEqual(sheetBox.x + sheetBox.width + 0.5);
    if (i > 0) {
      expect(box!.y - (boxes[i - 1]!.y + boxes[i - 1]!.height)).toBeGreaterThanOrEqual(8);
      expect(Math.abs(box!.x - boxes[i - 1]!.x)).toBeLessThanOrEqual(1);
    }
  }
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet held sideways', width: 1180, height: 820 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`the GM's eye rows and "What players see" (${size.name}, ${scheme})`, async ({ page }) => {
      await openInView(page, size.width, size.height, scheme);
      await page.getByRole('button', { name: /^Bronze ring/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Bronze ring' });
      await expectEyes(sheet, 4);
      await expect(sheet.getByText('Players see the spark')).toBeVisible();
      expect((await sheet.getByRole('button', { name: 'Edit what players see' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.screenshot({ path: `test-results/layout-screens/mg5-85-F2-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);

      await sheet.getByRole('button', { name: 'Edit what players see' }).click();
      const form = page.getByRole('dialog', { name: 'What players see' });
      await page.screenshot({ path: `test-results/layout-screens/k22-form-open-${size.width}-${scheme}.png` });
      await expectSheetForm(form, size.width, size.height);
      expect((await form.getByRole('button', { name: 'Save' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      // Long words: the fields grow, nothing cut.
      await form.getByLabel('Appears as').fill('A hooded lantern of green glass, with a ring for the hand, and a shutter that sticks');
      await form.getByLabel('What you notice').fill('Cold to the hand, and no smell of oil. The glass is sea-green and thick as a bottle’s foot; held to the ear it hums, low, like a shell. The shutter sticks, and the ring is worn bright on one side only.');
      for (const label of ['Appears as', 'What you notice']) {
        const cut = await form.getByLabel(label).evaluate((el) => el.scrollHeight - el.clientHeight);
        expect(cut).toBeLessThanOrEqual(1);
      }
      await page.screenshot({ path: `test-results/layout-screens/k22-form-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test(`a tap opens an eye in place with no toast, a second shuts it (${size.name}, ${scheme})`, async ({ page }) => {
      await openInView(page, size.width, size.height, scheme);
      await page.getByRole('button', { name: /^Bronze ring/ }).click();
      // The true name's eye: the stand-in database lays a fact the entry's visible part holds back on the copy when it
      // is hidden again, so the curse can't show the round trip here; the name can. Told, the sheet takes the true name.
      const name = page.getByRole('switch', { name: 'Shown to players: Truly: Ring of the Drowned Bell' });
      await name.click();
      // 92-6, 92-7: the eye says it in place; the spark's opens too (pick 6); no toast; the sheet stays.
      await expect(name).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('switch', { name: 'Shown to players: It is magic' })).toHaveAttribute('aria-checked', 'true');
      await expect(page.locator('.toast-host .toast')).toHaveCount(0);
      await expect(page.getByRole('dialog', { name: 'Ring of the Drowned Bell' })).toBeVisible();
      await page.screenshot({ path: `test-results/layout-screens/mg5-85-F2-told-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await name.click();
      await expect(name).toHaveAttribute('aria-checked', 'false');
      await expect(page.getByRole('dialog', { name: 'Bronze ring' })).toBeVisible();
      await expect(page.locator('.toast-host .toast')).toHaveCount(0);
    });

    test(`nine facts, a long true name and 999 charges lay out cleanly (${size.name}, ${scheme})`, async ({ page }) => {
      await openInView(page, size.width, size.height, scheme);
      await page.getByRole('button', { name: /^Hooded lantern/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Hooded lantern' });
      await expectEyes(sheet, 9);
      await expect(sheet.getByText('Truly: The Old Lantern of the Drowned and of the Nine Tides')).toBeVisible();
      await expect(sheet.getByText('999 of 999 left')).toBeAttached();
      await page.screenshot({ path: `test-results/layout-screens/mg5-85-F2-nine-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test(`"Its charges / Not set yet" says why from its eye and tells nothing (${size.name}, ${scheme})`, async ({ page }) => {
      await openInView(page, size.width, size.height, scheme, '&k22charges=unset');
      await page.getByRole('button', { name: /^Hooded lantern/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Hooded lantern' });
      await expect(sheet.getByText('Not set yet')).toBeVisible();
      const eye = sheet.getByRole('switch', { name: 'Shown to players: Its charges' });
      await eye.click();
      const why = page.getByRole('status').filter({ hasText: 'Set its charges first' });
      await expect(why).toContainText('Roll it under Charges on this item, from your own Pack.');
      const box = (await why.boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height + 0.5);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(size.width + 0.5);
      await expect(eye).toHaveAttribute('aria-checked', 'false');
      await page.screenshot({ path: `test-results/layout-screens/k22-charges-unset-${size.width}-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    test(`Sam's sheet of the untold ring (${size.name}, ${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.goto('/layout.html?as=player&new=pack&k22=1');
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await openTab(page, 'Pack');
      await page.getByRole('button', { name: /^Bronze ring/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Bronze ring' });
      await expect(sheet).toContainText('A plain band of old bronze.');
      await expect(sheet).toContainText('What you notice. Cold to the touch, even by the fire.');
      await expect(sheet).not.toContainText('Drowned Bell');
      await expect(sheet.getByRole('switch')).toHaveCount(0);
      await page.screenshot({ path: `test-results/layout-screens/k22-player-${size.width}-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  }
}

// On a phone only: Home Two's audit of #50, finding 3. After a tell, "What players see" opens with no toast over its
// fields (a tell shows no toast: 92-7, #1343).
for (const scheme of ['light', 'dark'] as const) {
  test(`after a tell, "What players see" opens with no toast over its fields (phone, ${scheme})`, async ({ page }) => {
    await openInView(page, 375, 812, scheme);
    await page.getByRole('button', { name: /^Bronze ring/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Bronze ring' });
    const cursed = sheet.getByRole('switch', { name: 'Shown to players: That it’s cursed' });
    await cursed.click();
    await expect(cursed).toHaveAttribute('aria-checked', 'true');
    // From the keyboard, so a toast (were one shown) would still be up: a tap elsewhere closes it (⚑ 9).
    await sheet.getByRole('button', { name: 'Edit what players see' }).focus();
    await page.keyboard.press('Enter');
    const form = page.getByRole('dialog', { name: 'What players see' });
    await expect(form).toBeVisible();
    await expect(page.locator('.toast-host .toast')).toHaveCount(0);
    await page.screenshot({ path: `test-results/layout-screens/k22-form-toast-375-${scheme}.png` });
  });
}
