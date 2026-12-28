// The list "Players still see" (#2083; the drawing 2083-sheet-light.png, "The list", ruled by Francis on 23 Dec 2026), in a
// real browser on the layout page's invented jetty (`&stillShown=1`, the drawing's three; `many`, the messy one), at 1180,
// 1024, 820, 1440 and 375 px, light and dark. In plain words:
//   * its line stands last in the Scene's ⋯, whole, at least 44 px high;
//   * the list reads as the drawing: the title and its ✕, then each thing's words, the quiet line under them, and its open
//     eye at the right, 44 px, over no words; one column of eyes;
//   * the messy one: a long text is cut after three lines, a long word breaks, the list scrolls inside the pop-up with
//     its title still there, and nothing runs out at the side;
//   * after an Update, the import's card has the line for its own pack, above "Browse it", as a row that opens;
//   * a town's row, open to everyone (#2244), says "All players", and its eye's toast "Hidden from players" (1180 and 375);
//   * axe finds no serious problem in any of them.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(bytes: string): never };

async function openScene(page: Page, words: '1' | 'many' | 'town') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=1&stillShown=${words}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
}
const settled = (page: Page) =>
  page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/still-shown-${name}.png` });
const LINE = /^Players still see /;

async function openList(page: Page) {
  await page.getByRole('button', { name: 'Time options' }).click();
  await page.getByRole('button', { name: LINE }).click();
  await expect(page.getByRole('dialog', { name: 'Players still see' })).toBeVisible();
  await settled(page);
}

/** Each row of the list, as drawn. */
const drawnRows = (page: Page) =>
  page.locator('.still-shown .list-row').evaluateAll((rows) =>
    rows.map((row) => {
      const words = row.querySelector<HTMLElement>('.still-shown__words')!;
      const sub = row.querySelector<HTMLElement>('.list-row__sub')!.getBoundingClientRect();
      const eye = row.querySelector<HTMLElement>('.eye-toggle')!.getBoundingClientRect();
      const at = words.getBoundingClientRect();
      return {
        lines: Math.round(at.height / parseFloat(getComputedStyle(words).lineHeight)),
        inOrder: at.bottom <= sub.top + 1,
        clear: Math.max(at.right, sub.right) <= eye.left + 1,
        inside: words.scrollWidth <= words.clientWidth + 1,
        eye: eye.width >= 44 && eye.height >= 44,
        eyeRight: Math.round(eye.right),
      };
    }),
  );

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`a town's rows on the list (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: a row open to everyone names all the players, beside one that a single group was shown, in the same
      // drawing; its eye takes it off the list and the toast says from whom, whole on a phone too.
      test('says "All players", and its eye hides it from players', async ({ page }) => {
        await openScene(page, 'town');
        await openList(page);
        await expect(page.locator('.still-shown .list-row__sub')).toHaveText([/^Words of the .+\. All players$/, /^Words of the .+\. All players$/, /^Words of the .+\. Group 2$/]);
        for (const row of await drawnRows(page)) expect(row).toMatchObject({ inOrder: true, clear: true, inside: true, eye: true });
        await shot(page, `town-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.getByRole('switch', { name: 'Players see: Lamps hang from every stilt.' }).click();
        await expect(page.getByText('Hidden from players', { exact: true })).toBeInViewport({ ratio: 1 });
        await expect(page.locator('.still-shown .list-row')).toHaveCount(2);
        // At once, not through settled(): that waits for the toast's draining bar, and the toast goes with it.
        await shot(page, `town-hidden-${width}-${scheme}`);
        await expect(page.locator('.toast')).toHaveCount(1);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`what players still see (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose: the menu's last line tells how many, whole and tall enough to tap, and opens the drawing's list: words,
      // quiet line, open eye, three times.
      test('the line in the menu, and the drawing’s list', async ({ page }) => {
        await openScene(page, '1');
        await page.getByRole('button', { name: 'Time options' }).click();
        // The line in the ⋯, not the Players tab.
        // eslint-disable-next-line tome/layout-open-tab
        const line = page.getByRole('button', { name: 'Players still see 3 things that the pack no longer has' });
        await line.scrollIntoViewIfNeeded();
        await settled(page);
        const drawn = await line.evaluate((el) => {
          const own = [...el.closest('.more-menu__panel')!.querySelectorAll('button')];
          return { last: own.at(-1) === el, high: el.getBoundingClientRect().height >= 44, whole: el.scrollWidth <= el.clientWidth + 1 };
        });
        expect(drawn).toEqual({ last: true, high: true, whole: true });
        await shot(page, `menu-${width}-${scheme}`);
        expect(await accessibilityProblems(page)).toEqual([]);
        await line.click();
        await expect(page.getByRole('dialog', { name: 'Players still see' })).toBeVisible();
        await settled(page);
        await expect(page.locator('.still-shown .still-shown__words')).toHaveText(['Four bins of black oak, lids nailed down.', 'Two lit lamps under low beams.', 'Bog lurker']);
        await expect(page.locator('.still-shown .list-row__sub')).toHaveText([/^Words of the .+\. The party$/, 'A picture of the Long store. The party', 'A picture. Group 2']);
        await expect(page.locator('.still-shown [role="switch"][aria-checked="true"]')).toHaveCount(3);
        const rows = await drawnRows(page);
        for (const row of rows) expect(row).toMatchObject({ inOrder: true, clear: true, inside: true, eye: true });
        expect(new Set(rows.map((row) => row.eyeRight)).size).toBe(1);
        await shot(page, `list-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose: 24 things, among them a text of many lines, a word of 69 letters, long names, 0 and 999: each row holds
      // its words in three lines at most, clear of its eye, and the last one can be reached with the title still in sight.
      test('the messy list', async ({ page }) => {
        await openScene(page, 'many');
        await openList(page);
        const rows = await drawnRows(page);
        expect(rows).toHaveLength(24);
        for (const row of rows) expect(row).toMatchObject({ inOrder: true, clear: true, inside: true, eye: true });
        expect(Math.max(...rows.map((row) => row.lines))).toBeLessThanOrEqual(3);
        await shot(page, `many-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await page.locator('.still-shown [role="switch"]').last().scrollIntoViewIfNeeded();
        await expect(page.locator('.still-shown [role="switch"]').last()).toBeInViewport({ ratio: 1 });
        await expect(page.getByRole('heading', { name: 'Players still see' })).toBeInViewport({ ratio: 1 });
      });

      // Purpose: the card of an Update has the line for its own pack above its buttons, a whole row of 44 px or more that
      // opens the list; "Browse it" stays the one accent.
      test('the line on the import’s card', async ({ page }) => {
        await page.goto('/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=1&stillShown=1');
        await page.getByRole('button', { name: 'Account and device options' }).click();
        // The account menu's row, not the Rules tab.
        // eslint-disable-next-line tome/layout-open-tab
        await page.getByRole('button', { name: 'Rules library' }).click();
        const file = { format: 'tabletop-pack', formatVersion: 4, meta: { id: 'reed-marches', name: 'The Reed Marches', kind: 'adventure', version: '0.2' }, locations: [{ id: 'fen-edge', name: 'The fen’s edge', type: 'location' }] };
        await page.getByLabel('Update The Reed Marches from a file').setInputFiles({ name: 'reed-marches.pack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
        await page.getByRole('button', { name: /^Update( in \d+ campaigns?)?$/ }).last().click();
        const card = page.locator('.import-card');
        await expect(card.getByRole('heading', { name: 'The Reed Marches was updated.' })).toBeVisible();
        // The card's line, not the Players tab.
        // eslint-disable-next-line tome/layout-open-tab
        const line = card.getByRole('button', { name: /^Players still see 3 things that this pack no longer has$/ });
        await expect(line).toBeVisible();
        await settled(page);
        const [at, browse] = [(await line.boundingBox())!, (await card.getByRole('button', { name: 'Browse it' }).boundingBox())!];
        expect(at.height).toBeGreaterThanOrEqual(44);
        expect(at.y + at.height).toBeLessThanOrEqual(browse.y + 1);
        await expect(page.locator('.button-primary')).toHaveCount(1);
        await shot(page, `card-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '.library')).toEqual([]);
        await line.click();
        await expect(page.getByRole('dialog', { name: 'Players still see' })).toBeVisible();
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
