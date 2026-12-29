// The GM's Players page in the standard look (#2461; pictures 1-page and 3-link, approved by Francis 2026-12-29), in a
// real browser. Test pictures: test-results/layout-screens/players-page-<state>-<width>-<scheme>.png. Purposes, in plain
// words:
//   In each state nothing overlaps or scrolls sideways and axe finds no serious problem; every heading is red; the page
//   has at most one main-color button, and it is the thing to do next; the buttons at a foot are equal and fill it.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const LONG = 'The Company of the Drowned Bell Tower beyond the long lantern-lit causeway';

async function players(page: Page, query: string, campaign: RegExp) {
  await page.goto(`/layout.html?as=gm${query}`);
  await page.getByRole('button', { name: campaign }).first().click();
  await openTab(page, 'Players');
  await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
}

/** The foot that holds this button: its buttons' boxes. */
const foot = (button: Locator) =>
  button.evaluate((el) => {
    const row = el.parentElement!;
    const inner = row.getBoundingClientRect();
    const boxes = [...row.children].map((b) => b.getBoundingClientRect());
    return {
      widths: [...new Set(boxes.map((b) => Math.round(b.width)))],
      heights: [...new Set(boxes.map((b) => Math.round(b.height)))],
      list: new Set(boxes.map((b) => Math.round(b.top))).size > 1,
      left: Math.round(boxes[0]!.left - inner.left),
      right: Math.round(inner.right - boxes[boxes.length - 1]!.right),
    };
  });

interface State {
  name: string;
  /** The page's one main-color button, by its words; null with none. */
  main: RegExp | null;
  open: (page: Page) => Promise<void>;
}

const STATES: State[] = [
  { name: 'waiting', main: /^Approve$/, open: (page) => players(page, '', /The Drowned Marches/) },
  { name: 'waiting-class', main: /^Approve$/, open: (page) => players(page, '&gmWaiting=1', /The Fen Reckoning/) },
  { name: 'none', main: /^Invite a player$/, open: (page) => players(page, '&date=1&first=1', /The Reckoning Mere/) },
  {
    name: 'form',
    main: /^Make invite link$/,
    open: async (page) => {
      await players(page, '&date=1&first=1', /The Reckoning Mere/);
      await page.getByRole('button', { name: 'Invite a player' }).click();
    },
  },
  {
    name: 'link',
    main: /^Copy link$/,
    open: async (page) => {
      await players(page, '&date=1&first=1', /The Reckoning Mere/);
      await page.getByRole('button', { name: 'Invite a player' }).click();
      await page.getByRole('button', { name: 'Make invite link' }).click();
      await expect(page.getByRole('button', { name: 'Deactivate link', exact: true })).toBeVisible();
    },
  },
  {
    name: 'send-back',
    main: /^Send back$/,
    open: async (page) => {
      await players(page, '&gmWaiting=1', /The Fen Reckoning/);
      await page.getByRole('button', { name: 'Send back' }).click();
    },
  },
  {
    name: 'delete',
    main: null,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      await page.getByRole('button', { name: 'Delete Hollis' }).click();
      await expect(page.getByText('Delete Hollis?')).toBeVisible();
    },
  },
  { name: 'requests', main: /^Approve$/, open: (page) => players(page, '&viewScene=1', /The Drowned Marches/) },
  { name: 'sheet-change', main: /^Approve$/, open: (page) => players(page, '&g1133c=sheetChange', /The Drowned Marches/) },
  {
    // An archived character's row; its two buttons stay on one line on a phone.
    name: 'archived',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      await page.getByRole('button', { name: /^More for Wren/ }).click();
      await page.getByRole('button', { name: /^Remove/ }).click();
      await page.getByRole('group', { name: /^Remove Wren/ }).getByRole('button', { name: 'Remove' }).click();
      const erase = page.getByRole('button', { name: /^Delete .*permanently|^Delete permanently/ });
      await expect(erase).toBeVisible();
      expect((await erase.boundingBox())!.height).toBeLessThanOrEqual(48);
    },
  },
  {
    // A party with a long name, the form of a new one, and the empty party's Delete.
    name: 'parties',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      await page.getByRole('button', { name: 'Parties options' }).click();
      await page.getByRole('button', { name: 'New party (GM)' }).click();
      await page.getByLabel('Party name').fill(LONG);
      await page.getByRole('button', { name: 'Create party' }).click();
      await expect(page.getByRole('button', { name: `Delete ${LONG}` })).toBeVisible();
      await page.getByRole('button', { name: 'Parties options' }).click();
      await page.getByRole('button', { name: 'New party (GM)' }).click();
      await page.getByLabel('Party name').scrollIntoViewIfNeeded();
    },
  },
];

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's Players page (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      for (const state of STATES) {
        test(state.name, async ({ page }) => {
          await state.open(page);
          await page.evaluate(() => document.fonts.ready);
          const look = await page.locator('.gm-players').evaluate((el) => {
            const label = document.createElement('i');
            label.style.color = 'var(--book-label)';
            el.append(label);
            const red = getComputedStyle(label).color;
            label.remove();
            const shown = (e: Element) => e.getBoundingClientRect().width > 0;
            return {
              notRed: [...el.querySelectorAll('h2, h3')].filter((h) => shown(h) && getComputedStyle(h).color !== red).map((h) => h.textContent),
              main: [...el.querySelectorAll('.button-primary')].filter(shown).map((b) => b.textContent),
            };
          });
          expect(look.notRed).toEqual([]);
          if (state.main) {
            expect(look.main).toHaveLength(1);
            expect(look.main[0]).toMatch(state.main);
          } else expect(look.main).toEqual([]);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.screenshot({ path: `test-results/layout-screens/players-page-${state.name}-${size.width}-${scheme}.png`, fullPage: true });
        });
      }
    });
  }

  // Purpose: the four answers to a character that waits are equal quarters on a tablet, and a list at full width, Approve
  // last, on a phone; the made link's own foot and Deactivate link fill their rows too.
  test(`the feet are equal and fill their rows (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await players(page, '', /The Drowned Marches/);
    await page.evaluate(() => document.fonts.ready);
    const four = await foot(page.getByRole('button', { name: 'Approve', exact: true }));
    expect(four).toEqual({ widths: [expect.any(Number)], heights: [56], list: size.width === 375, left: 0, right: 0 });
    await page.getByRole('button', { name: 'Invite a player' }).click();
    await page.getByRole('button', { name: 'Make invite link' }).click();
    const off = await foot(page.getByRole('button', { name: 'Deactivate link', exact: true }));
    expect([off.left, off.right]).toEqual([0, 0]);
    const copy = await foot(page.getByRole('button', { name: 'Copy link', exact: true }));
    expect([copy.widths.length, copy.left, copy.right]).toEqual([1, 0, 0]);
  });
}
