// ⋯ and Edit on the new Player tab (#1844; docs/specs/player-tab.md, PLT11; page 99, 99-P27, P28, P29, Q16, Q17, approved
// 2026-12-22), on the app's own screen (`?new=player&p1=…&points=…`, src/testing/layoutPlayerPage.ts), light and dark.
// What it checks, in plain words:
//   1. ⋯ is a small card with Edit and Your characters, inside the screen; ≡ holds Messages.
//   2. Edit is the open book: two pages from 700 px, the parts first on a phone; the buttons of a list line up, the
//      figure before is struck through and the new one in the accent, Done stays at the foot in sight.
//   3. A changed score says "Waits for the GM" under its name.
//   4. Long names, no points, scores of 0 and 999, and larger text: nothing cut, no sideways scroll, targets of 44 px,
//      axe clean. Each is saved as a picture.
//   5. The other eight parts (#1845; page 99 draws the rows of Figures in 99-P35 alone) keep today's fields in the same
//      book, with Done in sight; the kindred's names open over it.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;

async function openPage(page: Page, query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=player&new=player&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await expect(page.locator('.player-page .score-row').first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const dots = (page: Page) => page.getByRole('button', { name: 'Character options' });

/** Edit from ⋯, at one part: on a phone the part is opened from the list. */
async function openEdit(page: Page, part: string): Promise<Locator> {
  await dots(page).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const book = page.getByRole('dialog', { name: 'Edit' });
  await expect(book).toBeVisible();
  await book.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  if (!(await book.getByRole('heading', { name: part }).isVisible())) await book.getByRole('button', { name: part, exact: true }).click();
  await expect(book.getByRole('heading', { name: part })).toBeVisible();
  return book;
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/${name}.png` });

async function clean(page: Page) {
  await waitForSettled(page, 'Edit');
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** Another part of the open book: on a phone by way of the list of parts. */
async function turnTo(book: Locator, name: string, phone: boolean) {
  if (phone) await book.getByRole('button', { name: 'Back to Edit' }).click();
  await book.getByRole('button', { name, exact: true }).click();
  await expect(book.getByRole('heading', { name, exact: true })).toBeVisible();
}

/** The part open now: its picture (`player-edit-figures-messy-375-light`), Done in sight and nothing wrong. */
async function part(page: Page, book: Locator, name: string, state: string) {
  const { width } = page.viewportSize()!;
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  await shot(page, `player-edit-${name.toLowerCase().replace(' ', '-')}-${state}-${width}-${scheme}`);
  await expect(book.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
  await clean(page);
}

/** Every − of the list is in one column and every + in another, inside the page, and Done is in sight. */
async function linedUp(book: Locator, atLeast: number) {
  const edge = (await book.boundingBox())!;
  for (const which of ['Less', 'More']) {
    const boxes = await Promise.all((await allOf(book.getByRole('button', { name: new RegExp(`^${which} `) }), { atLeast })).map((b) => b.boundingBox()));
    for (const box of boxes) {
      expect(Math.abs(box!.x - boxes[0]!.x)).toBeLessThanOrEqual(1);
      expect(box!.x).toBeGreaterThanOrEqual(edge.x);
      expect(box!.x + box!.width).toBeLessThanOrEqual(edge.x + edge.width);
    }
  }
  await expect(book.getByRole('button', { name: 'Done' })).toBeInViewport({ ratio: 1 });
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 700;

    test.describe(`⋯ and Edit on the Player tab (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose 1: the frame's two rows, inside the screen; ≡ has Messages, first of This campaign.
      test('99-P27: ⋯ has its two rows, ≡ the rest', async ({ page }) => {
        await openPage(page, 'p1=1&points=1&away=1');
        await dots(page).click();
        const panel = page.locator('.more-menu__panel');
        await expect(panel.getByRole('button')).toHaveText(['Edit', 'Your characters']);
        await shot(page, `player-edit-99-P27-${at}`);
        const box = (await panel.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(size.width);
        await clean(page);
        await page.keyboard.press('Escape');
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await expect(page.getByRole('region', { name: 'This campaign' }).getByRole('button').first()).toHaveText(/^Messages/);
        await shot(page, `player-edit-menu-${at}`);
        await clean(page);
      });

      // Purpose 2: as the frame draws it, one skill down and one up.
      test('99-P28: Skills, two figures changed', async ({ page }) => {
        await openPage(page, 'p1=1&points=1&away=1');
        const book = await openEdit(page, 'Skills');
        await book.getByRole('button', { name: 'Less points on Climb a mast' }).click();
        await book.getByRole('button', { name: 'More points on Move unheard' }).click();
        await expect(book.getByText('0 points left')).toBeVisible();
        await shot(page, `player-edit-99-P28-${at}`);
        await linedUp(book, 6);
        await expect(book.locator('.stepper__was')).toHaveCount(2);
        for (const was of await allOf(book.locator('.stepper__was'), { atLeast: 2 })) await expect(was).toHaveCSS('text-decoration-line', 'line-through');
        const [fold, name] = [await book.locator('.open-book__contents').isVisible(), await book.getByRole('heading', { name: 'Skills' }).boundingBox()];
        expect(fold).toBe(!phone);
        expect(name).not.toBeNull();
        await clean(page);
        // A step that can't be taken says why.
        await book.getByRole('button', { name: 'More points on Hark' }).click();
        await expect(page.getByText('All 6 points spent: take one back first.')).toBeVisible();
        await shot(page, `player-edit-limit-${at}`);
        await clean(page);
      });

      // Purpose 2: Done closes the book and the toast has Undo.
      test('Done saves, with Undo in the toast', async ({ page }) => {
        await openPage(page, 'p1=1&points=1&away=1');
        const book = await openEdit(page, 'Skills');
        await book.getByRole('button', { name: 'Less points on Climb a mast' }).click();
        await book.getByRole('button', { name: 'Done' }).click();
        await expect(book).toBeHidden();
        await expect(page.getByText('Expertise: Climb a mast 3-in-6.')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
        await shot(page, `player-edit-done-${at}`);
        await clean(page);
      });

      // Purpose 3: a changed score.
      test('99-P29: Scores, one waits for the GM', async ({ page }) => {
        await openPage(page, 'p1=1&points=1&away=1');
        const book = await openEdit(page, 'Scores');
        await book.getByRole('button', { name: 'More Muscle' }).click();
        await expect(book.getByText('Waits for the GM')).toBeVisible();
        await shot(page, `player-edit-99-P29-${at}`);
        await linedUp(book, 6);
        await clean(page);
      });

      // Purpose 5: the other eight parts, each in the same open book, with something in each.
      test('the other parts, a figure and the most hit points changed', async ({ page }) => {
        test.setTimeout(90_000); // nine pictures and nine axe runs
        await openPage(page, 'p1=1&points=1&away=1&parts=1');
        const book = await openEdit(page, 'Hit points');
        await book.getByRole('button', { name: 'More Max HP' }).click();
        await expect(book.getByText('Waits for the GM')).toBeVisible();
        await part(page, book, 'Hit points', 'part');
        await turnTo(book, 'Figures', phone);
        await book.getByRole('button', { name: 'Less Save vs mire' }).click();
        await part(page, book, 'Figures', 'part');
        await linedUp(book, 2);
        for (const name of ['Name', 'Looks', 'Outlook', 'Languages', 'Background', 'Backstory'] as const) {
          await turnTo(book, name, phone);
          await part(page, book, name, 'part');
        }
        // The kindred's names open over the book, and the way back is the book.
        await turnTo(book, 'Name', phone);
        await book.getByRole('button', { name: 'Roll for a name' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(2);
        await shot(page, `player-edit-roll-${at}`);
        await clean(page);
      });

      // Purpose 4: the phone's list of parts; on a wider screen it stands beside the page above.
      if (phone)
        test('the parts, first on a phone', async ({ page }) => {
          await openPage(page, 'p1=1&points=1&away=1');
          await dots(page).click();
          await page.getByRole('button', { name: 'Edit', exact: true }).click();
          await expect(page.getByRole('navigation', { name: 'Contents' }).getByRole('button')).toHaveCount(10);
          await shot(page, `player-edit-parts-${at}`);
          await clean(page);
        });

      // Purpose 4: messy data, and the app's larger text.
      for (const larger of [false, true])
        test(`long names, 0 and 999${larger ? ', larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          const name = larger ? 'larger' : 'messy';
          await openPage(page, 'p1=messy&points=messy');
          const book = await openEdit(page, 'Skills');
          await book.getByRole('button', { name: /^Less points on Moving unheard/ }).click();
          await shot(page, `player-edit-skills-${name}-${at}`);
          await linedUp(book, 6);
          await clean(page);
          if (phone) await book.getByRole('button', { name: 'Back to Edit' }).click();
          await book.getByRole('button', { name: 'Scores', exact: true }).click();
          await expect(book.getByRole('group', { name: 'Muscle' })).toContainText('0');
          await book.getByRole('button', { name: 'Less Nimbleness' }).click();
          await expect(book.getByRole('group', { name: 'Nimbleness' })).toContainText('999');
          await shot(page, `player-edit-scores-${name}-${at}`);
          await linedUp(book, 6);
          await clean(page);
        });

      // Purpose 5: a part with nothing in it says so, and Done with no name says why from its button.
      test('a part with nothing in it, and no name', async ({ page }) => {
        await openPage(page, 'p1=1&away=1');
        const book = await openEdit(page, 'Looks');
        await expect(book.getByText('Your sheet has no looks to change.')).toBeVisible();
        await part(page, book, 'Looks', 'empty');
        await turnTo(book, 'Name', phone);
        await book.getByRole('textbox', { name: 'Name' }).fill('');
        await book.getByRole('button', { name: 'Done' }).click();
        await expect(page.getByText('Give your character a name.')).toBeVisible();
        await shot(page, `player-edit-no-name-${at}`);
        await clean(page);
      });

      // Purpose 5, messy: long words in every box, 0 and 999, and larger text.
      for (const larger of [false, true])
        test(`the other parts, long words, 0 and 999${larger ? ', larger text' : ''}`, async ({ page }) => {
          test.setTimeout(90_000); // eight pictures and eight axe runs
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          await openPage(page, 'p1=messy&parts=messy');
          const book = await openEdit(page, 'Hit points');
          await expect(book.getByRole('group', { name: 'Max HP' })).toContainText('999');
          for (const [n, name] of (['Hit points', 'Figures', 'Name', 'Looks', 'Outlook', 'Languages', 'Background', 'Backstory'] as const).entries()) {
            if (n > 0) await turnTo(book, name, phone);
            await part(page, book, name, larger ? 'larger' : 'messy');
          }
          await turnTo(book, 'Figures', phone);
          await expect(book.getByRole('group', { name: 'Save vs mire' })).toContainText('999');
          await expect(book.getByRole('group', { name: 'Attack' })).toContainText('0');
        });
    });
  }
}
