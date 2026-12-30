// Advance time (#1682; docs/specs/scene-build.md, SB10; page 97, frames 97-G3 and 97-G4), in a real browser on the layout
// page (`?moveOn=advance`, `advance-back`, `advance-refused`, `advance-messy`; src/gallery/AdvanceTimeSpecimens.tsx) and
// over the GM's Scene (`?as=gm&placePage=spot&ways=1`). What it checks, in plain words:
//   1. No title is drawn: the ✕ stands at the right of the first row and covers none of it. The pop-up is still named
//      "Advance time" for a screen reader.
//   2. The number, the units and the button are 44 px targets; the button is as wide as the sheet's rows; the row does not
//      move when the number goes from 1 to −999.
//   3. A refusal stands between the row and the button, whole.
//   4. On a phone the sheet comes from the foot, the full width, and the units take the line under the number.
//   5. On the Scene: three turns on, then a roll back, whose toast has no Undo.
//   6. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), and no
//      serious accessibility problem; at 1180 × 820, the PC and 375 px, in light and dark.
// Named pictures go to test-results/layout-screens for sitting C (97-G3-…, 97-G4-…).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

const SIZES = [
  { name: '1180', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: '375', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};
const sheetOf = (page: Page) => page.getByRole('dialog', { name: 'Advance time', exact: true });
/** At rest: a sheet slides up on a phone. */
async function atRest(sheet: Locator) {
  await sheet.waitFor();
  await sheet.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
}
async function openAt(page: Page, state: string) {
  await page.goto(`/layout.html?moveOn=${state}`);
  await atRest(sheetOf(page));
  await page.evaluate(() => document.fonts.ready);
  return sheetOf(page);
}
async function shoot(page: Page, name: string) {
  await page.screenshot({ path: `test-results/layout-screens/${name}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of SIZES) {
  for (const scheme of SCHEMES) {
    test.describe(`Advance time (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = size.name === '375';

      // Purposes 1, 2 and 4 (97-G3).
      test('the row, the ✕ beside it and one button', async ({ page }) => {
        const sheet = await openAt(page, 'advance');
        await expect(sheet.getByRole('heading')).toHaveCount(0);
        await expect(sheet.getByText('Advance time', { exact: true })).toHaveCount(0);
        const [row, close, go, card] = await Promise.all([box(sheet.locator('.time-row')), box(sheet.getByRole('button', { name: 'Close' })), box(sheet.getByRole('button', { name: 'Advance 3 turns' })), box(sheet)]);
        expect(close.x).toBeGreaterThanOrEqual(row.x + row.width);
        expect(go.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(go.x - row.x)).toBeLessThanOrEqual(1);
        expect(go.x + go.width).toBeGreaterThanOrEqual(close.x);
        const [number, units] = await Promise.all([box(sheet.locator('.stepper')), box(sheet.locator('.time-row__units'))]);
        if (phone) {
          expect([card.x, card.width, Math.round(card.y + card.height)]).toEqual([0, size.width, size.height]);
          expect(units.y).toBeGreaterThanOrEqual(number.y + number.height);
        } else expect(Math.abs(units.y + units.height / 2 - (number.y + number.height / 2))).toBeLessThanOrEqual(1);
        await shoot(page, `97-G3-advance-time-${size.name}-${scheme}`);
      });

      // Purpose 2 (97-G4): below zero, and the widest number.
      test('below zero: Roll back, a real minus, and the row stays where it was', async ({ page }) => {
        const sheet = await openAt(page, 'advance-back');
        await expect(sheet.locator('.stepper__value')).toHaveText('−2');
        await expect(sheet.getByRole('button', { name: 'Roll back 2 turns' })).toBeVisible();
        await shoot(page, `97-G4-roll-back-${size.name}-${scheme}`);
        const plus = await box(sheet.getByRole('button', { name: 'More turns' }));
        await sheet.getByRole('button', { name: 'More turns' }).click();
        await sheet.getByRole('button', { name: 'More turns' }).click();
        await sheet.getByRole('button', { name: 'More turns' }).click();
        await expect(sheet.locator('.stepper__value')).toHaveText('1');
        expect(await box(sheet.getByRole('button', { name: 'More turns' }))).toEqual(plus);
        const messy = await openAt(page, 'advance-messy');
        await expect(messy.locator('.stepper__value')).toHaveText('−999');
        const [value, less, more] = await Promise.all([box(messy.locator('.stepper__value')), box(messy.getByRole('button', { name: 'Less hours' })), box(messy.getByRole('button', { name: 'More hours' }))]);
        expect(value.x).toBeGreaterThanOrEqual(less.x + less.width - 1);
        expect(value.x + value.width).toBeLessThanOrEqual(more.x + 1);
        await shoot(page, `97-G4-roll-back-messy-${size.name}-${scheme}`);
      });

      // Purpose 3 (97-G4): why it can't, between the row and the button.
      test('a refusal stands over the button, whole', async ({ page }) => {
        const sheet = await openAt(page, 'advance-refused');
        const alert = sheet.getByRole('alert');
        await expect(alert).toHaveText('The last move was 6 turns. Roll back 6 turns or more.');
        const [words, row, go] = await Promise.all([box(alert), box(sheet.locator('.time-row')), box(sheet.getByRole('button', { name: 'Roll back 2 turns' }))]);
        expect(words.y).toBeGreaterThanOrEqual(row.y + row.height);
        expect(go.y).toBeGreaterThanOrEqual(words.y + words.height);
        await shoot(page, `97-G4-roll-back-refused-${size.name}-${scheme}`);
      });

      // Purpose 5.
      test('on the GM’s Scene: three turns on, then back', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&ways=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
        const open = async () => {
          await page.getByRole('button', { name: 'Time options' }).click();
          await page.locator('.more-menu__panel').getByRole('button', { name: 'Advance time' }).click();
          await atRest(sheetOf(page));
          return sheetOf(page);
        };
        const on = await open();
        for (let i = 0; i < 2; i += 1) await on.getByRole('button', { name: 'More turns' }).click();
        await shoot(page, `97-G3-advance-time-scene-${size.name}-${scheme}`);
        await on.getByRole('button', { name: 'Advance 3 turns' }).click();
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toBeVisible();
        const back = await open();
        for (let i = 0; i < 2; i += 1) await back.getByRole('button', { name: 'Less turns' }).click();
        await back.getByRole('button', { name: 'Roll back 1 turn' }).click();
        await expect(back.getByRole('alert')).toHaveText('The last move was 3 turns. Roll back 3 turns or more.');
        for (let i = 0; i < 2; i += 1) await back.getByRole('button', { name: 'Less turns' }).click();
        await back.getByRole('button', { name: 'Roll back 3 turns' }).click();
        await expect(page.locator('.toast')).toHaveText('Rolled back 3 turns');
        await expect(page.locator('.toast').getByRole('button', { name: 'Undo' })).toHaveCount(0);
        await shoot(page, `97-G4-rolled-back-scene-${size.name}-${scheme}`);
      });
    });
  }
}
