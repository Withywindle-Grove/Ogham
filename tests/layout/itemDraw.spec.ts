// Draw, on a thing with a table of its own (#1886; docs/specs/pack-tab.md, PKT5; page 100, 100-P30 to P32, Q30 to Q32,
// approved for now), the app's own screen on the layout page (`?new=player&p1=spells&left=draw|drawlong|drawfail`,
// src/testing/layoutPlayerLeft.ts), in light and dark. In plain words:
//   1. The deck's pop-up: "18 cards" at the left and Draw at the right of one line; the two cards in a spell's blue.
//   2. The list: the words on the ✕'s line, then a tile for each card, three across (two on a phone), all one width.
//   3. One card: its name, its small line, its words, its source; Draw another at the right (on a phone the whole width).
//   4. 100 rows with a die, and long names, at the app's normal and larger text: the list scrolls down and never
//      sideways, and the ✕ stays in view.
//   5. A card that can't be read: the error, with Try again beside Draw another.
//   6. The deck's pop-up on the Pack tab: its places and buttons under the words; Draw opens the same list.
//   Each: 44 px targets, no sideways scroll, nothing cut, axe clean. Pictures go to test-results/layout-screens (1886-*).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems, waitForSettled } from './checks.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1440, height: 900 },
  { width: 1180, height: 820 },
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
  { width: 375, height: 812 },
] as const;
const DECK = 'Deck of the drowned court';

const box = async (locator: Locator) => {
  const b = (await locator.boundingBox())!;
  return { ...b, right: b.x + b.width, bottom: b.y + b.height };
};

/** Opens the thing's pop-up from its row on the page, and waits for its Draw. */
async function openThing(page: Page, left: 'draw' | 'drawlong' | 'drawfail', name: string): Promise<Locator> {
  await page.goto(`/layout.html?as=player&new=player&p1=spells&left=${left}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.locator('.player-page .hand-row__open').filter({ hasText: name }).first().click();
  const popup = page.getByRole('dialog');
  await expect(popup.getByRole('button', { name: /^Draw from/ })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'the pop-up');
  return popup;
}
async function tapDraw(page: Page, popup: Locator): Promise<Locator> {
  await popup.getByRole('button', { name: /^Draw from/ }).click();
  const list = page.getByRole('dialog', { name: /^Draw from/ });
  await expect(list).toBeVisible();
  await waitForSettled(page, 'the list');
  return list;
}

/** Every button is a 44 px target inside the pop-up, nothing goes sideways, and the page's checks find nothing. */
async function sound(page: Page, popup: Locator) {
  const edge = await box(popup);
  const sizes = await popup.getByRole('button').evaluateAll((all) =>
    all.map((el) => {
      const b = el.getBoundingClientRect();
      return { what: el.getAttribute('aria-label') ?? el.textContent, x: b.x, right: b.right, width: Math.round(b.width), height: Math.round(b.height), cut: el.scrollWidth > el.clientWidth + 1 };
    }),
  );
  expect(sizes.length).toBeGreaterThan(1);
  expect(sizes.filter((s) => s.width < 44 || s.height < 44 || s.cut || s.x < edge.x - 0.5 || s.right > edge.right + 0.5)).toEqual([]);
  expect(await popup.evaluate((el) => el.scrollWidth - el.clientWidth), 'nothing spills in the pop-up').toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 'no sideways scroll').toBeLessThanOrEqual(0);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
}

/** The tiles stand `across` to a row, all one width. */
async function tilesStand(list: Locator, across: number) {
  const tiles = await list.locator('.item-draw__row').evaluateAll((all) => all.slice(0, 6).map((el) => el.getBoundingClientRect()).map((b) => ({ y: Math.round(b.y), width: Math.round(b.width) })));
  expect(tiles.filter((t) => t.y === tiles[0]!.y)).toHaveLength(across);
  expect(Math.max(...tiles.map((t) => t.width)) - Math.min(...tiles.map((t) => t.width))).toBeLessThanOrEqual(1);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    const at = `${size.width}-${scheme}`;
    const phone = size.width < 600;

    test.describe(`Draw (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/1886-${name}-${at}.png` });

      // Purpose 1, 2 and 3: the three steps, as 100-P30 to P32 draw them.
      test('the deck, its list and one card', async ({ page }) => {
        const popup = await openThing(page, 'draw', DECK);
        const [line, left, draw] = [await box(popup.locator('.thing-popup__now')), await box(popup.locator('.thing-popup__left')), await box(popup.getByRole('button', { name: /^Draw from/ }))];
        await expect(popup.locator('.thing-popup__left')).toHaveText('18 cards');
        expect(left.right).toBeLessThanOrEqual(draw.x);
        expect(Math.abs(draw.right - line.right)).toBeLessThanOrEqual(1);
        const blue = await page.evaluate(() => {
          const probe = document.body.appendChild(document.createElement('i'));
          probe.style.color = 'var(--info)';
          const color = getComputedStyle(probe).color;
          probe.remove();
          return color;
        });
        expect(await popup.locator('.thing-popup__icon').evaluate((el) => getComputedStyle(el).color)).toBe(blue);
        await shot(page, 'P30-deck');
        await sound(page, popup);

        const list = await tapDraw(page, popup);
        await shot(page, 'P31-list');
        const [how, close] = [await box(list.locator('.item-draw__how')), await box(list.getByRole('button', { name: 'Close' }))];
        expect(how.right).toBeLessThanOrEqual(close.x);
        expect(how.y).toBeLessThan(close.bottom);
        await tilesStand(list, phone ? 2 : 3);
        await sound(page, list);

        await list.getByRole('button', { name: /The Ferryman/ }).click();
        const card = page.getByRole('dialog', { name: 'The Ferryman' });
        await expect(card.getByText(/A boat waits for you/)).toBeVisible();
        await waitForSettled(page, 'the card');
        await shot(page, 'P32-card');
        const [foot, another] = [await box(card.locator('.thing-popup__foot')), await box(card.getByRole('button', { name: 'Draw another' }))];
        expect(Math.abs(another.right - foot.right)).toBeLessThanOrEqual(1);
        if (phone) expect(Math.abs(another.x - foot.x)).toBeLessThanOrEqual(1);
        else expect(another.x).toBeGreaterThan(foot.x + 1);
        await sound(page, card);
      });

      // Purpose 6: on the Pack tab the places and the buttons stay under the words, and the list takes the pop-up's place.
      test('the deck on the Pack tab', async ({ page }) => {
        await page.goto('/layout.html?as=player&new=pack&p1=spells&left=draw');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await openTab(page, 'Pack');
        await page.locator('.pack-page .thing-row__open').filter({ hasText: DECK }).click();
        const popup = page.getByRole('dialog');
        await expect(popup.locator('.thing-popup__left')).toHaveText(/18 cards$/);
        await expect(popup.getByRole('group', { name: `Move ${DECK} to` })).toBeVisible();
        await waitForSettled(page, 'the pop-up');
        await shot(page, 'pack-deck');
        await sound(page, popup);
        const list = await tapDraw(page, popup);
        await tilesStand(list, phone ? 2 : 3);
        await list.getByRole('button', { name: 'Close' }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
      });

      // Purpose 4: 100 rows and long names.
      for (const larger of [false, true]) {
        test(`100 rows and long names${larger ? ', larger text' : ''}`, async ({ page }) => {
          if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
          const end = larger ? '-larger' : '';
          const deck = await openThing(page, 'drawlong', 'Deck of the drowned court');
          await shot(page, `long-deck${end}`);
          await sound(page, deck);
          const cards = await tapDraw(page, deck);
          await shot(page, `long-list${end}`);
          await sound(page, cards);
          await cards.getByRole('button', { name: /The Lady of the Lanterns/ }).click();
          const card = page.getByRole('dialog', { name: /The Lady of the Lanterns/ });
          await expect(card.getByText(/A boat waits for you/)).toBeVisible();
          await waitForSettled(page, 'the card');
          await shot(page, `long-card${end}`);
          await sound(page, card);

          const rows = await tapDraw(page, await openThing(page, 'drawlong', 'Bog bag'));
          await expect(rows.getByText('Roll d100, then tap the row.')).toBeVisible();
          await shot(page, `rows-100${end}`);
          await sound(page, rows);
          await allOf(rows.locator('.item-draw__row'), { atLeast: 100 });
          await rows.getByRole('button', { name: /Reed knot 100/ }).scrollIntoViewIfNeeded();
          const [close, edge] = [await box(rows.getByRole('button', { name: 'Close' })), await box(rows)];
          expect(close.y).toBeGreaterThanOrEqual(edge.y);
          await shot(page, `rows-100-foot${end}`);
        });
      }

      // Purpose 5: the read that fails.
      test('a card that could not be opened', async ({ page }) => {
        const list = await tapDraw(page, await openThing(page, 'drawfail', DECK));
        await list.getByRole('button', { name: /The Ferryman/ }).click();
        const card = page.getByRole('dialog', { name: 'The Ferryman' });
        await expect(card.getByRole('alert')).toBeVisible();
        await waitForSettled(page, 'the error');
        await shot(page, 'failed');
        await sound(page, card);
      });
    });
  }
}
