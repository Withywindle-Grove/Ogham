// The eyes on a place's sheet (loop 5b piece I, TC5; spec docs/specs/town-rest.md "Piece I"; page 19 TW2, TW2 at 375,
// approved ap-8; tri-2 to tri-4), in a real browser on the layout page's invented river town
// (`?gmTown=under&townPlaces=8`). What it checks, in plain words:
//   * an eye at the end of the description and of each part, and at the picture's right: 44 px, 8 px apart at least,
//     in one column at the line's end; all hidden on a place not entered, some shown with `&eyes=some`;
//   * a tap shows the part with a toast, and the eye opens;
//   * between expeditions an eye opens "Not shown yet" over the sheet, in its own form, and writes nothing;
//   * a place with no description shows the pack's one line with the crossed eye, "Only you see this.";
//   * at 375 px and a tablet's width, light and dark, and with Larger text at 375 px: nothing scrolls sideways, every
//     tap is 44 px, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens (CI keeps them as the layout-screens artifact) for a person to set
// against TW2 and TW2 at 375; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra = '', when: 'under' | 'between' = 'under') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&gmTown=${when}&townPlaces=8${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

const places = (page: Page) => page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
const sheet = (page: Page) => page.getByRole('dialog', { name: /^Reedmouth: / });
const eyes = (page: Page) => sheet(page).getByRole('switch', { name: /^Shown to players: / });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/sheet-eyes-${name}.png` });

/** Opens a row's place; on a phone the list shows three rows until "Show all 8". */
async function openRow(page: Page, name: string) {
  // The list is read first (skeleton rows): wait for its first row, or isVisible() below, which doesn't wait, skips Show all.
  await expect(places(page).getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
  const all = places(page).getByRole('button', { name: 'Show all 8' });
  if (await all.isVisible()) await all.click();
  await places(page).getByRole('button', { name: `Open ${name}` }).click();
  await expect(sheet(page)).toBeVisible();
}

/** The eyes' boxes, top to bottom. */
const eyeBoxes = (page: Page) => eyes(page).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the sheet's eyes (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (TW2): a place not entered has an eye on its description and each part, all hidden, each 44 px, 8 px
      // apart at least, at the line's end in one column; each line's thin solid rule (std-10) runs straight at the
      // column's width (TW2; review 5 of PR 1450, finding 1); a tap shows the part with its toast and the eye opens.
      test('a place not entered: all hidden; a tap shows one', async ({ page }) => {
        await openTown(page);
        await openRow(page, '1. The Lantern Chapel');
        await expect(eyes(page)).toHaveCount(4);
        for (const state of await eyes(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-checked')))) expect(state).toBe('false');
        const boxes = await eyeBoxes(page);
        const words = (await sheet(page).locator('.town-sheet__parts').boundingBox())!;
        const rules = await sheet(page)
          .locator('.town-sheet__part--eye')
          .evaluateAll((els) =>
            els.map((li) => {
              const box = li.getBoundingClientRect();
              const after = getComputedStyle(li, '::after');
              return { own: getComputedStyle(li).borderBottomStyle, style: after.borderBottomStyle, left: box.left + parseFloat(after.left), right: box.right - parseFloat(after.right), radius: after.borderRadius };
            }),
          );
        expect(rules).toHaveLength(4);
        for (const rule of rules) {
          expect(rule.own).toBe('none');
          expect(rule.style).toBe('solid');
          expect(rule.radius).toBe('0px');
          expect(Math.abs(rule.left - words.x)).toBeLessThan(1);
          expect(Math.abs(rule.right - words.x - words.width)).toBeLessThan(1);
        }
        for (const [i, box] of boxes.entries()) {
          expect(box.width).toBeGreaterThanOrEqual(43.5);
          expect(box.height).toBeGreaterThanOrEqual(43.5);
          expect(Math.abs(box.right - words.x - words.width)).toBeLessThan(2);
          if (i > 0) expect(box.top - boxes[i - 1]!.bottom).toBeGreaterThanOrEqual(8);
        }
        await shot(page, `not-entered-${size.name}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await eyes(page).nth(1).click();
        await expect(page.getByText('Shown: Reedmouth, 1. The Lantern Chapel and “The lantern”')).toBeVisible();
        await expect(eyes(page).nth(1)).toHaveAttribute('aria-checked', 'true');
      });

      // Purpose (#1393; page 92 part 2, 92-6): on a place already shown, an eye's tap gives no toast; the part's row
      // glows once, the eye opens, and the glow goes. The picture is the row as it glows, beside 92-6.
      test('92-6: an eye tapped, its row glows once', async ({ page }) => {
        await openTown(page, '&eyes=some');
        await openRow(page, '1. The Lantern Chapel');
        const tally = sheet(page).getByRole('switch', { name: 'Shown to players: The tally' });
        await tally.click();
        await expect(tally).toHaveAttribute('aria-checked', 'true');
        const row = sheet(page).locator('li', { has: page.getByRole('switch', { name: 'Shown to players: The tally' }) });
        await expect(row).toHaveClass(/reveal-glow/, { timeout: 500 });
        await expect(page.locator('.toast')).toHaveCount(0);
        await shot(page, `92-6-glow-${size.name}-${scheme}`);
        await expect(row).not.toHaveClass(/reveal-glow/, { timeout: 3000 });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (#1393; the driver's ruling on PR 1450's ⚑1; review of PR 1450, finding 3): the picture's eye tapped
      // glows the picture's box once, with no toast, and the glow goes. The picture is the box as it glows, for Francis.
      test("92-6: the picture's eye tapped, its box glows once", async ({ page }) => {
        await openTown(page, '&eyes=some&placePicture=1');
        await openRow(page, '1. The Lantern Chapel');
        const pictureEye = sheet(page).getByRole('switch', { name: 'Shown to players: the picture' });
        await pictureEye.click();
        await expect(pictureEye).toHaveAttribute('aria-checked', 'true');
        const box = sheet(page).locator('.town-sheet__picture');
        await expect(box).toHaveClass(/reveal-glow/, { timeout: 500 });
        await expect(page.locator('.toast')).toHaveCount(0);
        await shot(page, `92-6-picture-glow-${size.name}-${scheme}`);
        await expect(box).not.toHaveClass(/reveal-glow/, { timeout: 3000 });
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (TW2): some shown, with the picture's eye at its right; the shown eyes read open, the rest closed.
      test('some shown, with the picture', async ({ page }) => {
        await openTown(page, '&eyes=some&placePicture=1');
        await openRow(page, '1. The Lantern Chapel');
        await expect(eyes(page)).toHaveCount(5);
        await expect(sheet(page).getByRole('switch', { name: 'Shown to players: the description' })).toHaveAttribute('aria-checked', 'true');
        await expect(sheet(page).getByRole('switch', { name: 'Shown to players: The lantern' })).toHaveAttribute('aria-checked', 'true');
        await expect(sheet(page).getByRole('switch', { name: 'Shown to players: The tally' })).toHaveAttribute('aria-checked', 'false');
        const picture = (await sheet(page).locator('.town-sheet__picture .place-picture, .town-sheet__picture > :first-child').first().boundingBox())!;
        const pictureEye = (await sheet(page).getByRole('switch', { name: 'Shown to players: the picture' }).boundingBox())!;
        expect(pictureEye.x).toBeGreaterThanOrEqual(picture.x + picture.width + 7.5);
        await shot(page, `some-shown-${size.name}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose (tri-3): a place with no description: the pack's one line, first, with the crossed eye and no eye to tap.
      test('the GM line on a place with no description', async ({ page }) => {
        await openTown(page);
        await openRow(page, '2. Wardens’ Hall');
        await expect(sheet(page).getByText('On stilts above the flood line.')).toBeVisible();
        const mark = sheet(page).getByRole('img', { name: 'Only you see this.' });
        await expect(mark).toBeVisible();
        expect((await mark.boundingBox())!.width).toBeGreaterThanOrEqual(43.5);
        await expect(eyes(page)).toHaveCount(0);
        await shot(page, `gm-line-${size.name}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
      });

      // Purpose (User Story 50; CLAUDE.md, a pop-up from a sheet keeps its own form): between expeditions an eye opens
      // "Not shown yet" over the sheet, as the blocked action's sheet, and the eye stays closed.
      test('between expeditions: "Not shown yet"', async ({ page }) => {
        await openTown(page, '', 'between');
        await openRow(page, '1. The Lantern Chapel');
        await eyes(page).first().click();
        const notYet = page.getByRole('dialog', { name: 'Not shown yet' });
        await expect(notYet).toBeVisible();
        await expect(notYet.getByText('Players are shown things during an expedition: open ⋯ and tap Start expedition.', { exact: true })).toBeVisible();
        // Its own form, the blocked action's sheet, and on top of it: its middle is its own.
        await expect(notYet).toHaveClass(/dialog--sheet/);
        // (Polled: on a phone it slides up from the foot.)
        await expect
          .poll(() =>
            notYet.evaluate((el) => {
              const r = el.getBoundingClientRect();
              return r.bottom <= window.innerHeight + 1 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            }),
          )
          .toBe(true);
        await shot(page, `not-shown-yet-${size.name}-${scheme}`);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await page.keyboard.press('Escape');
        await expect(notYet).toBeHidden();
        await expect(eyes(page).first()).toHaveAttribute('aria-checked', 'false');
      });
    });
  }
}

// Purpose: at 375 px with Larger text the words wrap beside their eyes, nothing spills, every tap is 44 px.
test.describe("the sheet's eyes (375 px, Larger text)", () => {
  test.use({ viewport: { width: 375, height: 812 } });
  test('Larger text', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    await openTown(page, '&eyes=some&placePicture=1');
    await openRow(page, '6. The House of the Drowned Bell and the Seven Lanterns of the Old Causeway, with its yard (almshouse)');
    await expect(eyes(page)).toHaveCount(21);
    expect(await layoutProblems(page)).toEqual([]);
    await shot(page, 'long-larger-375');
  });
});
