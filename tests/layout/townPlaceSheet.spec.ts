// A place in town opened in its sheet (loop 5b piece G, TC3; spec docs/specs/town-rest.md "Piece G"; page 19 TW2,
// TW2 at 375, TW3, approved ap-8), in a real browser on the layout page's invented river town
// (`?gmTown=under&townPlaces=8`, `&placePicture=1|fail`). What it checks, in plain words:
//   * the heading drawn once, the town's name over it; the description and the parts; Open today; Inside;
//   * two columns from 960 px only with a picture at the left; one column on an upright tablet and a phone;
//   * from 700 px the sheet is the centred card, at most 720 px wide (FX3-3, #813; fx3-7, 77-E1); on a phone it rises
//     from the foot, the screen's width;
//   * open, Escape, open another, Escape, open a third: each opens, and focus goes back to its row;
//   * no description, twenty parts and a long title; a place inside a place, with the way back;
//   * the picture opened from the sheet keeps its own form (a centred card, not placed beside its button);
//   * a picture that fails says so in the sheet; Larger text at 375 px;
//   * at each width, light and dark: nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens (CI keeps them as the layout-screens artifact) for a person to set
// against TW2, TW2 at 375 and TW3; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra = '') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&gmTown=under&townPlaces=8${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

const places = (page: Page) => page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
const sheet = (page: Page) => page.getByRole('dialog');
// The screen as it is, not the full page: the sheet scrolls in itself. (A full-page
// picture, which stretches the page for a moment, now and then left the sheet closed in a parallel run; not explained.)
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/town-place-sheet-${name}.png` });

/** Opens a row's place; on a phone the list shows three rows until "Show all 8". */
async function openRow(page: Page, name: string) {
  // The list is read first (skeleton rows): wait for its first row, or isVisible() below, which doesn't wait, skips Show all.
  await expect(places(page).getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
  const all = places(page).getByRole('button', { name: 'Show all 8' });
  if (await all.isVisible()) await all.click();
  const row = places(page).getByRole('button', { name: `Open ${name}` });
  await row.click();
  return row;
}

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'upright', width: 820, height: 1180 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a place in town opened (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (TW2): the heading once with the town over it, the picture then the words (beside each other from
      // 960 px), Open today and Inside; from 700 px the sheet is the centred card, at most 720 px wide, never the Side
      // panel at the right (FX3-3, #813); on a phone it rises from the foot; the page passes the checks.
      test('the chapel with its picture, its parts and what is inside', async ({ page }) => {
        await openTown(page, '&placePicture=1');
        await openRow(page, '1. The Lantern Chapel');
        await expect(sheet(page).getByRole('heading', { name: '1. The Lantern Chapel' })).toHaveCount(1);
        await expect(sheet(page).getByText('Reedmouth', { exact: true })).toBeVisible();
        await expect(sheet(page).getByText('The lantern.')).toBeVisible();
        await expect(sheet(page).getByRole('switch', { name: 'Open today' })).toHaveAttribute('aria-checked', 'true');
        await expect(sheet(page).getByRole('group', { name: 'Inside' }).getByText('1a. The crypt')).toBeVisible();
        const picture = await sheet(page).locator('.town-sheet__left').boundingBox();
        const words = await sheet(page).locator('.town-sheet__part').first().boundingBox();
        if (size.width >= 960) expect(picture!.x + picture!.width).toBeLessThanOrEqual(words!.x);
        else expect(picture!.y + picture!.height).toBeLessThanOrEqual(words!.y);
        const box = (await sheet(page).boundingBox())!;
        if (size.width >= 700) {
          expect(Math.abs(box.x + box.width / 2 - size.width / 2), 'centred').toBeLessThanOrEqual(1);
          expect(box.width).toBeLessThanOrEqual(720);
        } else {
          expect(box.width).toBe(size.width);
          expect(Math.abs(box.y + box.height - size.height), 'from the foot').toBeLessThanOrEqual(1);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await shot(page, `chapel-${size.name}-${scheme}`);
      });

      // Purpose (the audit's finding 4): open a place, Escape, open another, Escape, open a third; each opens, and
      // focus goes back to the row that opened it.
      test('open, Escape, open another, Escape, open a third', async ({ page }) => {
        await openTown(page);
        for (const name of ['1. The Lantern Chapel', '2. Wardens’ Hall', '3. The Reed Market']) {
          const row = await openRow(page, name);
          await expect(sheet(page).getByRole('heading', { name: new RegExp(`^${name.replace('.', '\\.')}`) })).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(sheet(page)).toHaveCount(0);
          await expect(row).toBeFocused();
        }
      });

      // Purpose: one column with nothing at the left; a place with no words shows the pack's one line for it, the GM's
      // (piece I, tri-3; the hint stays for a place with no line either: townPlaceSheet.test.tsx); twenty parts and a
      // long title wrap inside the sheet; a place inside a place opens with the way back.
      test('no words, twenty parts, a long title, and a place inside', async ({ page }) => {
        await openTown(page);
        await openRow(page, '2. Wardens’ Hall');
        await expect(sheet(page).getByText('On stilts above the flood line.')).toBeVisible();
        await expect(sheet(page).locator('.town-sheet--two')).toHaveCount(0);
        await sheet(page).getByRole('button', { name: 'Close' }).click();
        await openRow(page, '6. The House of the Drowned Bell and the Seven Lanterns of the Old Causeway, with its yard (almshouse)');
        await expect(sheet(page).locator('.town-sheet__part')).toHaveCount(21);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `twenty-${size.name}-${scheme}`);
        await sheet(page).getByRole('button', { name: 'Close' }).click();
        await openRow(page, '1. The Lantern Chapel');
        await sheet(page).getByRole('button', { name: 'Open 1a. The crypt' }).click();
        await expect(sheet(page).getByRole('heading', { name: '1a. The crypt' })).toBeVisible();
        await expect(sheet(page).getByText('Low, damp, and lined with the town’s old reeves.')).toBeVisible();
        await expect(sheet(page).getByRole('switch', { name: 'Open today' })).toHaveCount(0);
        await sheet(page).getByRole('button', { name: 'Back' }).click();
        await expect(sheet(page).getByRole('heading', { name: '1. The Lantern Chapel' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (CLAUDE.md, a pop-up opened from inside a sheet): the picture opened from the sheet is its own centred
      // card, never placed beside its button; Escape closes it alone.
      test('the picture opened from the sheet keeps its own form', async ({ page }) => {
        await openTown(page, '&placePicture=1');
        await openRow(page, '1. The Lantern Chapel');
        await sheet(page).getByRole('button', { name: /Open the picture of/ }).click();
        const big = page.getByRole('dialog', { name: /The picture of/ });
        await expect(big).toBeVisible();
        await expect(big).not.toHaveClass(/dialog--anchored|dialog--sheet/);
        expect(await layoutProblems(page)).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(big).toHaveCount(0);
        await expect(sheet(page).getByRole('heading', { name: '1. The Lantern Chapel' })).toBeVisible();
      });
    });
  }
}

// Purpose (page 52, kept in the sheet): a picture whose file never comes says so in the sheet, with Try again.
test.describe('a place in town whose picture fails (375 px)', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('the failed line in the sheet', async ({ page }) => {
    await openTown(page, '&placePicture=fail');
    await openRow(page, '1. The Lantern Chapel');
    await expect(sheet(page).getByText('The picture couldn’t load.')).toBeVisible();
    await expect(sheet(page).getByRole('button', { name: 'Try again' })).toBeVisible();
    expect(await layoutProblems(page)).toEqual([]);
  });
});

// Purpose: at 375 px with Larger text the long title and the parts wrap inside the sheet; nothing spills.
test.describe('a place in town opened (375 px, Larger text)', () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('Larger text', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    await openTown(page, '&placePicture=1');
    await openRow(page, '6. The House of the Drowned Bell and the Seven Lanterns of the Old Causeway, with its yard (almshouse)');
    await expect(sheet(page).locator('.town-sheet__part')).toHaveCount(21);
    expect(await layoutProblems(page)).toEqual([]);
    await shot(page, 'larger-375');
  });
});
