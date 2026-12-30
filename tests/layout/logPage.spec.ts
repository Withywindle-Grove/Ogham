// The Log in the standard look (#2506; pictures log-… and log-note-…, approved by Francis 2026-12-29), in a real browser.
// Test pictures: test-results/layout-screens/log-<state>-<width>-<scheme>.png. Purposes, in plain words:
//   1. In each state nothing overlaps or scrolls sideways, axe finds no serious problem, and no older typeface is left.
//   2. The page is named "Log" for a screen reader, with no title on it; its first row holds Write a note, Verbose and
//      the ✕ (on a phone Verbose stands under Write a note), and stays in view while a long list scrolls.
//   3. The list is one raised tile with thin solid lines, none under the last row.
//   4. The space above a tile's first words is that at its side (24 px, on a phone 16), measured to the tops of the
//      letters; so is the space above the words in the note's field. On a tablet the first row has as much over it as
//      under it.
//   5. A note's Cancel and Save note are equal halves, 56 px high, the main one at the right.
//   6. The GM Reference opens in the same panel: from 700 px with its older row, the handle and the ✕ alone; on a phone
//      with its title in that row (#2516).
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { inkSpace, olderFamilies, rowSpace } from './panelPage.ts';
import { openBarItem, openTab } from './playerTabs.ts';

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Log' });

async function log(page: Page, query = '', as = 'gm') {
  await page.goto(`/layout.html?as=${as}${query}`);
  await page.getByRole('button', { name: /^The Drowned Marches/ }).first().click();
  await openTab(page, 'Log');
  await expect(dialog(page)).toBeVisible();
  await expect(dialog(page).getByText('Opening…')).toHaveCount(0);
}

const lines = (page: Page) => dialog(page).locator('.log__line-button');

interface State {
  name: string;
  open: (page: Page) => Promise<void>;
}

const STATES: State[] = [
  {
    name: 'open-line',
    open: async (page) => {
      await log(page);
      await lines(page).nth(2).click();
      await expect(dialog(page).getByRole('button', { name: /^Edit note: The ferryman/ })).toBeVisible();
    },
  },
  {
    name: 'note',
    open: async (page) => {
      await log(page);
      await dialog(page).getByRole('button', { name: 'Write a note' }).click();
      await dialog(page).getByLabel('Note', { exact: true }).fill('The ferryman turned his ring round when we named the abbey.');
    },
  },
  {
    name: 'note-about',
    open: async (page) => {
      await log(page);
      await dialog(page).getByRole('button', { name: 'Write a note' }).click();
      await dialog(page).getByRole('button', { name: 'What About does' }).click();
      await dialog(page).getByRole('button', { name: 'About', exact: true }).click();
      await dialog(page).getByRole('group', { name: 'About' }).getByRole('button').first().click();
      await expect(dialog(page).getByRole('button', { name: 'Not about anyone' })).toBeVisible();
    },
  },
  {
    name: 'line-note',
    open: async (page) => {
      await log(page);
      await lines(page).nth(1).click();
      await dialog(page).getByRole('button', { name: /^Add a note to/ }).click();
    },
  },
  { name: 'player', open: (page) => log(page, '', 'player') },
  { name: 'one', open: (page) => log(page, '&log=one') },
  {
    name: 'blank',
    open: async (page) => {
      await log(page, '&log=blank');
      await expect(dialog(page).getByText(/^The log is blank\./)).toBeVisible();
    },
  },
  {
    name: 'unread',
    open: async (page) => {
      await log(page, '&log=unread');
      await expect(dialog(page).getByRole('alert')).toHaveText("Couldn't load the log. Check your connection and try again.");
    },
  },
  {
    name: 'pack-update',
    open: async (page) => {
      await log(page, '&log=many');
      await lines(page).first().click();
      await expect(dialog(page).getByText('Old lantern')).toBeVisible();
    },
  },
];

async function clean(page: Page) {
  expect(await olderFamilies(dialog(page))).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  const phone = size.width < 700;
  const side = phone ? 16 : 24;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Log (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      for (const state of STATES) {
        // Purpose 1.
        test(state.name, async ({ page }) => {
          await state.open(page);
          await clean(page);
          await page.screenshot({ path: `test-results/layout-screens/log-${state.name}-${size.width}-${scheme}.png` });
        });
      }
    });
  }

  test.describe(`the Log's parts (${size.width} px)`, () => {
    test.use({ viewport: size, reducedMotion: 'reduce' });

    for (const state of STATES.filter((s) => ['note', 'line-note', 'pack-update'].includes(s.name))) {
      test(`${state.name} in Larger text`, async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await state.open(page);
        await clean(page);
        await page.screenshot({ path: `test-results/layout-screens/log-${state.name}-${size.width}-larger.png` });
      });
    }

    // Purpose 2.
    test('the first row holds the buttons and the ✕, and stays while the list scrolls', async ({ page }) => {
      await log(page, '&log=many');
      await expect(dialog(page).getByRole('heading', { name: 'Log' })).toHaveCount(0);
      const write = dialog(page).getByRole('button', { name: 'Write a note' });
      const verbose = dialog(page).getByRole('switch', { name: 'Verbose: every change, like each HP tick' });
      const close = dialog(page).getByRole('button', { name: 'Close' });
      const boxes = async () => Promise.all([write, verbose, close].map(async (b) => (await b.boundingBox())!));
      const middle = (b: { y: number; height: number }) => b.y + b.height / 2;
      const before = await boxes();
      const [w, v, c] = before as [(typeof before)[0], (typeof before)[0], (typeof before)[0]];
      expect(Math.abs(middle(w) - middle(c))).toBeLessThanOrEqual(1);
      expect(w.x).toBeCloseTo(16, 0);
      if (phone) {
        expect(v.y).toBeGreaterThanOrEqual(w.y + w.height);
        expect(v.x).toBeCloseTo(w.x, 0);
      } else {
        expect(Math.abs(middle(v) - middle(c))).toBeLessThanOrEqual(1);
        expect(v.x + v.width).toBeLessThan(c.x);
      }
      await dialog(page).getByRole('button', { name: 'Show older' }).scrollIntoViewIfNeeded();
      expect(await dialog(page).locator('.log-panel__body').evaluate((el) => el.scrollTop)).toBeGreaterThan(500);
      expect(await boxes()).toEqual(before);
    });

    // Purpose 3.
    test('the list is one raised tile with thin lines, none under the last row', async ({ page }) => {
      await log(page);
      const list = dialog(page).locator('.log__list');
      expect(await list.evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
      const under = await list.locator(':scope > li').evaluateAll((rows) => rows.map((r) => `${getComputedStyle(r).borderBottomStyle} ${getComputedStyle(r).borderBottomWidth}`));
      expect(under.length).toBeGreaterThan(2);
      expect(under.pop()).toMatch(/ 0px$/);
      expect(new Set(under)).toEqual(new Set(['solid 1px']));
    });

    // Purpose 4.
    test('the space above the first words is the space at their side', async ({ page }) => {
      await log(page);
      const row = await rowSpace(dialog(page));
      if (!phone) expect(Math.abs(row.over - row.under)).toBeLessThanOrEqual(1);
      const list = await inkSpace(dialog(page).locator('.log__list'), '.log__line');
      expect(Math.abs(list.top - side)).toBeLessThanOrEqual(1);
      expect(Math.abs(list.side - side)).toBeLessThanOrEqual(1);
      await dialog(page).getByRole('button', { name: 'Write a note' }).click();
      const form = await inkSpace(dialog(page).locator('.log__form'), '.label');
      expect(Math.abs(form.top - side)).toBeLessThanOrEqual(1);
      expect(Math.abs(form.side - side)).toBeLessThanOrEqual(1);
      const field = await inkSpace(dialog(page).locator('.log__form textarea'), 'textarea');
      expect(Math.abs(field.top - field.side)).toBeLessThanOrEqual(1);
    });

    // Purpose 5.
    test("a note's buttons are equal halves, the main one at the right", async ({ page }) => {
      await log(page);
      await dialog(page).getByRole('button', { name: 'Write a note' }).click();
      const foot = dialog(page).locator('.log__form .dialog__actions');
      await expect(foot.getByRole('button')).toHaveText(['Cancel', 'Save note']);
      const [cancel, save] = await foot.getByRole('button').evaluateAll((bs) => bs.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
      expect(Math.round(cancel!.width)).toBe(Math.round(save!.width));
      expect([Math.round(cancel!.height), Math.round(save!.height)]).toEqual([56, 56]);
      expect(Math.round(save!.left - cancel!.right)).toBe(8);
      await expect(dialog(page).locator('.button-primary')).toHaveText(['Save note']);
    });

    // Purpose 6.
    test('the GM Reference keeps its older row, and on a phone holds its title', async ({ page }) => {
      await page.goto('/layout.html?as=gm');
      await page.getByRole('button', { name: /^The Drowned Marches/ }).first().click();
      await openTab(page, 'Players');
      await openBarItem(page, 'Reference');
      const panel = page.locator('.log-panel');
      await expect(panel).toBeVisible();
      const top = await panel.locator('.log-panel__top').evaluate((el) => ({ height: el.getBoundingClientRect().height, buttons: el.querySelectorAll('button').length }));
      // A phone's row holds the title beside the ✕ (#2516), so it is taller.
      expect(top).toEqual({ height: size.width < 700 ? 80 : 44, buttons: 1 });
      await expect(panel.locator('.log-panel__top').getByRole('heading', { name: 'Reference' })).toHaveCount(size.width < 700 ? 1 : 0);
      await page.screenshot({ path: `test-results/layout-screens/log-reference-${size.width}-light.png` });
    });
  });
}
