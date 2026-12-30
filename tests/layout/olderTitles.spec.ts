// Six older pop-ups of the Scene without a title (#1745; Francis, 2026-12-24: "Yes, remove all six"), in a real browser
// on the layout page: Camp, Grant XP, To day, Split party, a place's picture and What we know. What it checks, in plain
// words:
//   1. No title is drawn: the pop-up's spoken name is nowhere to see, and it has no heading but the one it begins with.
//   2. The ✕ is 44 px, at the pop-up's top right, and what the pop-up begins with stands beside it, never under it.
//   3. Nothing runs past the screen, no target is under 44 px (layoutProblems), and axe finds no serious problem; at
//      1180 × 820, the PC and 375 px, light and dark.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { timeOption } from './depart.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

const FEN = /The Drowned Marches of the Lantern Coast/;

/** `begins`: what stands on the ✕'s row (none: a picture, which the ✕ stands over). `words`: the title that went. */
const POPUPS: { shot: string; name: string | RegExp; words: string; begins: ((pop: Locator) => Locator) | null; headings: string[]; open: (page: Page) => Promise<void> }[] = [
  {
    shot: 'camp',
    name: /Make camp$/,
    // "Make camp" is also the first button's word, so the line that went with the title is looked for instead.
    words: 'Encounter check',
    begins: (pop) => pop.getByRole('button', { name: 'Make camp' }),
    headings: [],
    open: async (page) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&daylight=1&marks=all&camp=quick');
      await page.getByRole('button', { name: FEN }).click();
      await timeOption(page, 'Camp');
    },
  },
  {
    shot: 'grant-xp',
    name: 'Give XP or a level',
    words: 'Give XP or a level',
    begins: (pop) => pop.getByRole('button', { name: 'A level', exact: true }),
    headings: [],
    open: async (page) => {
      await page.goto('/layout.html?as=gm&givexp=1');
      await page.getByRole('button', { name: FEN }).first().click();
      await timeOption(page, 'Grant XP');
      await expect(page.getByRole('dialog').getByText(/^Wren.*, Odo, Sister Hale/)).toBeVisible();
    },
  },
  {
    shot: 'to-day',
    name: 'To day…',
    words: 'To day…',
    begins: (pop) => pop.getByLabel('Day', { exact: true }),
    headings: [],
    open: async (page) => {
      await page.goto('/layout.html?as=gm&town=downtime');
      await page.getByRole('button', { name: /Quay/ }).first().click();
      await timeOption(page, 'To day');
    },
  },
  {
    shot: 'split-party',
    name: 'Split the party',
    words: 'Split the party',
    begins: (pop) => pop.getByText(/^Pick a group for anyone/),
    headings: [],
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: FEN }).first().click();
      await timeOption(page, 'Split party');
    },
  },
  {
    shot: 'place-picture',
    name: 'Picture',
    words: 'Picture',
    begins: null,
    headings: [],
    open: async (page) => {
      await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&picture=1');
      await page.getByRole('button', { name: FEN }).click();
      await page.getByRole('button', { name: 'Picture: open it' }).click();
      await expect(page.getByRole('dialog').locator('img.place-picture__full')).toBeVisible();
    },
  },
  {
    shot: 'what-we-know',
    name: 'What we know',
    words: 'What we know',
    begins: (pop) => pop.getByRole('heading', { name: 'Places' }),
    headings: ['Places', 'Heron Rise'],
    open: async (page) => {
      await page.goto('/layout.html?as=player');
      await page.getByRole('button', { name: /The Long Fen Road/ }).click();
      await openTab(page, 'Scene');
      await page.getByRole('button', { name: /^What we know/ }).click();
      await expect(page.getByRole('dialog').getByText('Heron Rise')).toBeVisible();
    },
  },
];

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`older pop-ups without a title (${size.name}, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });

      for (const popUp of POPUPS) {
        // Purpose (#1745): the pop-up draws no title; what it begins with stands beside the ✕.
        test(`${popUp.shot}: no title, the ✕ on the first row`, async ({ page }) => {
          await popUp.open(page);
          const pop = page.getByRole('dialog', { name: popUp.name });
          await expect(pop).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await expect(pop.getByText(popUp.words, { exact: true })).toHaveCount(0);
          await expect(pop.locator('.dialog__title')).toHaveCount(0);
          expect(await pop.getByRole('heading').allTextContents()).toEqual(popUp.headings);

          const [close, whole] = [await box(pop.getByRole('button', { name: 'Close' })), await box(pop)];
          expect(Math.min(close.width, close.height)).toBeGreaterThanOrEqual(44);
          expect(whole.x + whole.width - (close.x + close.width)).toBeLessThan(32);
          if (popUp.begins) {
            const first = await box(popUp.begins(pop));
            expect(first.y, 'it begins beside the ✕').toBeLessThan(close.y + close.height);
            expect(first.x + first.width, 'it ends before the ✕').toBeLessThanOrEqual(close.x + 1);
          }
          await page.screenshot({ path: `test-results/layout-screens/1745-${popUp.shot}-${size.name}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }
    });
  }
}
