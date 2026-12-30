// LU11 (#833; the level-up loop, Seam 4; frames 75-E1, 75-E2, 75-E3, 75-RA and 75-P2 of
// docs/design/mockups/december/75-level-up-loop-sitting-a.html, approved 2026-12-08): the level-up preview, a whole-screen
// sheet opened from the new Player tab's level tile (page 99, 99-P26;
// `layout.html?as=player&new=player&p1=1&levelUp=preview|previewset|previewmessy`, src/testing/layoutHarness.tsx). Tablet 1180 × 820, the PC 1440 × 900 and a phone 375 × 812, light and dark;
// `previewmessy`: a long-named ability and 12 What changes rows.
// It saves pictures in test-results/layout-screens for sitting C to set beside the frames; not compared pixel by pixel.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

type Scheme = 'light' | 'dark';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const shot = (width: number) => (width === 375 ? '375' : String(width));

/** Opens the new Player tab, then its gold level tile (99-P26; #1842): the preview's sheet. */
async function openPreview(page: Page, width: number, height: number, scheme: Scheme, flag: string): Promise<Locator> {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width, height });
  await page.goto(`/layout.html?as=player&new=player&p1=1&levelUp=${flag}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  const tile = page.locator('.player-page .level-tile');
  await expect(tile).toContainText('Level up');
  await page.evaluate(() => document.fonts.ready);
  await tile.click();
  const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
  await expect(sheet).toBeVisible();
  return sheet;
}

async function checked(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Every button on the sheet is a 44 px target, and Confirm is its one accent. */
async function targetsAndAccent(sheet: Locator) {
  for (const button of await allOf(sheet.getByRole('button'), { atLeast: 1 })) {
    if (!(await button.isVisible())) continue;
    expect((await button.boundingBox())?.height ?? 0, (await button.getAttribute('aria-label')) ?? (await button.textContent()) ?? '').toBeGreaterThanOrEqual(44);
  }
  expect(await sheet.locator('.button-primary').count()).toBe(1);
  await expect(sheet.getByRole('button', { name: 'Confirm level 4' })).toHaveClass(/button-primary/);
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    const at = `${size.name} ${size.width}, ${scheme}`;

    // Purpose (75-E1, RA, P2): the sheet as drawn: the roll on the average, What changes, New and Changed each with
    // Read, one choice, the foot's words and Confirm, the one accent; then Read opens over the sheet in its own form.
    test(`the preview, nothing made yet (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size.width, size.height, scheme, 'preview');
      await expect(sheet.getByRole('textbox', { name: 'Hit points rolled' })).toHaveValue('4');
      await expect(sheet.getByText(/Type what you rolled/)).toHaveCount(0);
      await expect(sheet.getByRole('table', { name: 'What changes at level 4' })).toBeVisible();
      await expect(sheet.getByRole('button', { name: 'Read Beacon call' })).toBeVisible();
      // The change, its rolls each with a die (#2514).
      await expect(sheet.locator('.list-row__value', { hasText: '6+ on d6 → 5+ on d6' })).toBeVisible();
      await expect(sheet.getByText('Still to do: your roll and 1 choice')).toBeVisible();
      await targetsAndAccent(sheet);
      await checked(page, `75-${size.width === 375 ? 'P2' : 'E1'}-preview-${shot(size.width)}-${scheme}`);
      await sheet.locator('.level-up__group').first().screenshot({ path: `test-results/layout-screens/75-RA-dice-stepper-${shot(size.width)}-${scheme}.png` });
      await sheet.getByRole('button', { name: 'Read Beacon call' }).click();
      await expect(page.getByRole('dialog', { name: 'Beacon call' })).toBeVisible();
      await checked(page, `75-E1-ability-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-E2): the roll typed, the knack picked in creation's picker (a pop-up from inside the sheet, in its own
    // form), the row keeping it with Change, the foot Ready; Confirm takes the level and closes the sheet (LU12b, #834;
    // the toast after it is lu12b-confirm-undo.spec.ts's 75-F1).
    test(`the preview, all made (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size.width, size.height, scheme, 'preview');
      await sheet.getByRole('button', { name: 'Lower Hit points rolled' }).click();
      await sheet.getByRole('button', { name: 'Fen knack, choose' }).click();
      const picker = page.getByRole('dialog', { name: 'Fen knack' });
      await expect(picker).toBeVisible();
      expect(await layoutProblems(page)).toEqual([]);
      await page.screenshot({ path: `test-results/layout-screens/75-E2-picker-${shot(size.width)}-${scheme}.png` });
      await picker.getByRole('checkbox', { name: /Reed-step/ }).click();
      await picker.getByRole('button', { name: 'Done' }).click();
      await expect(picker).toHaveCount(0);
      await expect(sheet.getByRole('button', { name: 'Fen knack: Reed-step, change' })).toBeVisible();
      await expect(sheet.getByText('Ready', { exact: true })).toBeVisible();
      await targetsAndAccent(sheet);
      await checked(page, `75-E2-preview-ready-${shot(size.width)}-${scheme}`);
      await sheet.getByRole('button', { name: 'Confirm level 4' }).click();
      await expect(sheet).toHaveCount(0);
      expect(await layoutProblems(page)).toEqual([]);
    });

    // Purpose (#2404): in a choice's pop-up only the foot says that nothing is picked, and Other opened comes into view
    // whole: its Add stands above the foot, with no scroll of the player's own.
    test(`Other opened in a choice's pop-up (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size.width, size.height, scheme, 'preview');
      await sheet.getByRole('button', { name: 'Fen knack, choose' }).click();
      const picker = page.getByRole('dialog', { name: 'Fen knack' });
      await expect(picker.getByText('Pick one', { exact: true })).toBeVisible();
      await expect(picker.getByText('Nothing picked yet')).toHaveCount(0);
      await picker.getByRole('button', { name: /^Other/ }).click();
      const add = picker.getByRole('button', { name: 'Add', exact: true });
      const foot = picker.locator('.dialog__actions').last();
      await expect.poll(async () => (await foot.boundingBox())!.y - ((await add.boundingBox())!.y + (await add.boundingBox())!.height)).toBeGreaterThanOrEqual(8);
      await checked(page, `2404-other-open-${shot(size.width)}-${scheme}`);
    });

    // Purpose (review 5 of the level-up loop, Important 2; 92-8): − past the die's lowest face says the die's range in
    // a pop-up wholly in view, the value stays 1, and no toast shows. Pictures at 1180 and 375.
    test(`the stepper's limit, said from − (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size.width, size.height, scheme, 'preview');
      const field = sheet.getByRole('textbox', { name: 'Hit points rolled' });
      const lower = sheet.getByRole('button', { name: 'Lower Hit points rolled' });
      for (let i = 0; i < 10 && (await field.inputValue()) !== '1'; i++) await lower.click();
      await expect(field).toHaveValue('1');
      await lower.click();
      const tip = page.locator('body > .button-tip');
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(/^d8 gives 1–8\./);
      await expect(tip).toBeInViewport({ ratio: 1 });
      await expect(field).toHaveValue('1');
      await expect(page.locator('.toast')).toHaveCount(0);
      if (size.width === 1180 || size.width === 375) await checked(page, `75-RA-stepper-limit-${shot(size.width)}-${scheme}`);
    });

    // Purpose (#1406; 92-T, 92-8): Confirm with something left says "Not ready yet" in the pop-up from Confirm, wholly
    // in view, with no centred pop-up and no toast. Pictures at 1180 and 375.
    test(`Not ready yet, said from Confirm (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size.width, size.height, scheme, 'preview');
      await sheet.getByRole('button', { name: 'Confirm level 4' }).click();
      const tip = page.locator('body > .button-tip');
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(/^Not ready yet/);
      await expect(tip).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole('dialog', { name: 'Not ready yet' })).toHaveCount(0);
      await expect(page.locator('.toast')).toHaveCount(0);
      await expect(sheet).toBeVisible();
      if (size.width === 1180 || size.width === 375) await checked(page, `1406-not-ready-from-confirm-${shot(size.width)}-${scheme}`);
    });

    // Purpose (75-E3): a set gain: no roll, the reason said, nothing to choose; the foot Ready.
    test(`the preview with a set gain (${at})`, async ({ page }) => {
      const sheet = await openPreview(page, size.width, size.height, scheme, 'previewset');
      await expect(sheet.getByRole('textbox', { name: 'Hit points rolled' })).toHaveCount(0);
      await expect(sheet.getByText(/^\+2 hit points, no roll: from level 4 your class gains a set number\./)).toBeVisible();
      await expect(sheet.getByText('Nothing to choose at level 4.')).toBeVisible();
      await expect(sheet.getByText('Ready', { exact: true })).toBeVisible();
      await targetsAndAccent(sheet);
      await checked(page, `75-E3-preview-set-gain-${shot(size.width)}-${scheme}`);
    });

    // Purpose (#1378; 75-E3; review of PR 1440, Important 1): a garb tier the level reaches reads "The Heron Mother’s
    // tier 2 garb. Given free, into your pack" under its item, and its Read pop-up opens on the same words.
    if (scheme === 'light' && (size.width === 1180 || size.width === 375)) {
      test(`the preview with a garb tier, and its Read (${at})`, async ({ page }) => {
        const sheet = await openPreview(page, size.width, size.height, scheme, 'previewgarb');
        const line = sheet.getByText('The Heron Mother’s tier 2 garb. Given free, into your pack', { exact: true });
        await expect(line).toBeVisible();
        await targetsAndAccent(sheet);
        // At 375 the garb's row is below the fold: bring it into the picture (review 2 of PR 1440, nit 2).
        await line.scrollIntoViewIfNeeded();
        await expect(line).toBeInViewport({ ratio: 1 });
        await checked(page, `1378-preview-garb-${shot(size.width)}-light`);
        await sheet.getByRole('button', { name: 'Read Reed mantle' }).click();
        const read = page.getByRole('dialog', { name: 'Reed mantle' });
        await expect(read.getByText('The Heron Mother’s tier 2 garb. Given free, into your pack.', { exact: true })).toBeVisible();
        await checked(page, `1378-garb-read-${shot(size.width)}-light`);
      });
    }
  }

  // Purpose (messy data): a long-named ability and 12 What changes rows still fit, the foot kept, at each width.
  test(`the preview with messy data (${size.name} ${size.width})`, async ({ page }) => {
    const sheet = await openPreview(page, size.width, size.height, 'light', 'previewmessy');
    await expect(sheet.getByRole('table', { name: 'What changes at level 4' }).getByRole('row')).toHaveCount(13);
    await expect(sheet.getByText(/long-reaching beacon over the drowned stone/)).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Confirm level 4' })).toBeInViewport();
    await checked(page, `75-E1-preview-messy-${shot(size.width)}`);
  });
}
