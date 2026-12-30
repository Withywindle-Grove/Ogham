// Places in town and Things to do on the GM's Scene page, under the place's card since #1669 (loop 5b piece F, TC2; spec docs/specs/town-rest.md "Piece
// F"; page 19 TW1b approved ap-8, TW12 ap-12, TW1d ap-21), in a real browser on the layout page's invented river town
// (`?gmTown=under&townPlaces=N`, `&leftovers=1`). What it checks, in plain words:
//   * eight places: the rows in the map key's order, each with its line and its eye; "Closed today." on the fifth; no
//     "N of M shown" count (#1133 B, G3); Things to do under them, a note folding open under its row; one accent;
//   * leftovers: "Still shown from before" under the town's own rows, their eyes open, Hide all in the heading;
//   * none, one, eight, nine and forty places: eight rows then "Show all N", three on a phone, a find field at forty;
//   * at 375 px and 1024 px, light and dark: nothing scrolls sideways, every tap is 44 px, a long name wraps on its row
//     with its eye in place, the place's pop-up keeps its own form, and axe finds no serious problem.
// It saves pictures in test-results/layout-screens (CI keeps them as the layout-screens artifact) for a person to set
// against TW1b, TW12 and TW1d; not compared pixel by pixel.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

async function openTown(page: Page, extra: string) {
  await page.goto(`/layout.html?as=gm&gmTown=under${extra}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
}

const places = (page: Page) => page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Places in town' });
const rows = (page: Page) => places(page).locator('.list-row');
/** The eyes that are open: what the players see (the heading's count went in #1133 B, G3). */
const openEyes = (page: Page) => places(page).getByRole('switch', { name: /^Shown to players:/, checked: true });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-town-places-${name}.png`, fullPage: true });

for (const size of [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 1024, height: 768 },
] as const) {
  const phone = size.width < 600;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`places in town on the GM's card (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose (TW1b): the rows in the key's order with their lines and eyes, "Closed today.", no count, Things to do
      // under them with a note folding open; a long name wraps beside its eye; the page passes the checks.
      test('eight places, Things to do, and a long name', async ({ page }) => {
        await openTown(page, '&townPlaces=8');
        await expect(rows(page).first()).toBeVisible();
        await expect(places(page).getByText(/ of \d+ shown/)).toHaveCount(0);
        await expect(openEyes(page)).toHaveCount(0);
        await expect(places(page).getByRole('button', { name: 'Hide all places in town' })).toHaveCount(0);
        const first = rows(page).first();
        await expect(first).toContainText('1. The Lantern Chapel');
        await expect(first).toContainText('A squat stone chapel with a brass lantern over its door.');
        await expect(places(page).getByText('The crypt')).toHaveCount(0);
        // A phone shows three, then "Show all 8".
        if (phone) await places(page).getByRole('button', { name: 'Show all 8' }).click();
        await expect(rows(page)).toHaveCount(8);
        await expect(rows(page).nth(4)).toContainText('Closed today.');
        // The long name wraps on its row; its eye stays at the row's right, inside the card.
        const long = rows(page).nth(5);
        const [r, eye] = [await long.boundingBox(), await long.getByRole('switch').boundingBox()];
        expect(eye!.x + eye!.width).toBeLessThanOrEqual(r!.x + r!.width + 1);
        expect(eye!.width).toBeGreaterThanOrEqual(44);
        const todo = page.getByRole('region', { name: 'In town' }).getByRole('group', { name: 'Things to do' });
        await expect(todo.getByText('Pay the Wardens’ toll')).toBeVisible();
        await todo.getByText('Hear the criers at the Reed Market').click();
        await expect(todo.getByText('Each noon the criers read the Wardens’ notices.')).toBeVisible();
        await expect(page.locator('.button-primary:visible')).toHaveCount(0);
        await expect(page.locator('.raised-tile--accent')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.scene-page')).toEqual([]);
        await shot(page, `eight-${size.width}-${scheme}`);
      });

      // Purpose (TW1d; page 92 part 2, 92-6 and 92-7; #1343): leftovers stand under their label with their eyes open (no
      // count since #1133 B, G3); Hide all hides them and the label goes, with no toast; the first eye after it shows the
      // town too and keeps its toast with Undo; an eye's tap once the town is shown glows on its row, with no toast.
      test('still shown from before, Hide all with no toast, the town shown too with its toast', async ({ page }) => {
        await openTown(page, '&townPlaces=5&leftovers=1');
        const before = places(page).getByRole('group', { name: 'Still shown from before' });
        await expect(before.getByText('The Tinker’s Stall')).toBeVisible();
        await expect(openEyes(page)).toHaveCount(2);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.scene-page')).toEqual([]);
        await shot(page, `leftovers-${size.width}-${scheme}`);
        await places(page).getByRole('button', { name: 'Hide all places in town' }).click();
        await expect(before).toHaveCount(0);
        await expect(openEyes(page)).toHaveCount(0);
        await expect(places(page).getByRole('button', { name: 'Hide all places in town' })).toHaveCount(0);
        await expect(page.locator('.toast')).toHaveCount(0);
        // The first eye after Hide all shows the town too (it is hidden again): a town part shown with its town keeps its
        // toast, with Undo (#1343, docs/09-new/1343-toasts-place.md). The mouse leaves it so it can go by itself.
        const first = rows(page).first().getByRole('switch');
        await first.click();
        await expect(first).toHaveAttribute('aria-checked', 'true');
        const toast = page.locator('.toast');
        await expect(toast).toHaveCount(1);
        await expect(toast.getByRole('button', { name: 'Undo' })).toBeVisible();
        await page.mouse.move(0, 0);
        await expect(toast).toHaveCount(0, { timeout: 10_000 });
        // An eye opened with the town already shown: it glows on its row (the reveal glow), its words change, and no toast comes.
        const eye = rows(page).nth(1).getByRole('switch');
        await eye.click();
        await expect(eye).toHaveAttribute('aria-checked', 'true');
        await expect(rows(page).nth(1).locator('.gm-town__eye.reveal-glow')).toHaveCount(1);
        await expect(page.locator('.toast')).toHaveCount(0);
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `92-6-town-eye-${size.width}-${scheme}`);
      });

      // Purpose (TW12): nine places show eight (three on a phone) and "Show all 9"; forty bring the find field.
      test('nine and forty places: Show all and the find field', async ({ page }) => {
        await openTown(page, '&townPlaces=9');
        await expect(rows(page)).toHaveCount(phone ? 3 : 8);
        await places(page).getByRole('button', { name: 'Show all 9' }).click();
        await expect(rows(page)).toHaveCount(9);
        expect(await layoutProblems(page)).toEqual([]);
        await openTown(page, '&townPlaces=40');
        const find = places(page).getByRole('searchbox', { name: 'Find a place' });
        await expect(find).toBeVisible();
        await expect(places(page).getByRole('button', { name: 'Show all 40' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await shot(page, `forty-${size.width}-${scheme}`);
        await find.fill('ferry');
        await expect(rows(page)).toHaveCount(1);
        await expect(rows(page).first()).toContainText('7. The ferry stage');
      });

      // Purpose: none (the setting lists none: one quiet line, its second sentence behind an ⓘ since #1133 rule 4, R4-47)
      // and one place; the place's pop-up keeps its own form.
      test('none and one place; a place opened', async ({ page }) => {
        await openTown(page, '&townPlaces=0');
        await expect(places(page).getByText('The setting lists no shops or lodgings.')).toBeVisible();
        await expect(places(page).getByText(/An adventure's town adds its own/)).toHaveCount(0);
        await expect(places(page).getByRole('button', { name: "An adventure's town adds its own." })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        await openTown(page, '&townPlaces=1');
        await expect(rows(page)).toHaveCount(1);
        await expect(openEyes(page)).toHaveCount(0);
        await places(page).getByRole('button', { name: 'Open 1. The Lantern Chapel' }).click();
        // The wide sheet since piece G (TC3): the town over the place; Open today is its switch.
        const sheet = page.getByRole('dialog', { name: 'Reedmouth: 1. The Lantern Chapel' });
        await expect(sheet.getByRole('switch', { name: 'Open today' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}
