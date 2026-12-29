// The GM's Reference and a player's Setting rules in the standard look (#2516; pictures reference-…, reference-page-…,
// setting-rules-… and setting-rules-entry-…, approved by Francis 2026-12-29), in a real browser.
// Test pictures: test-results/layout-screens/2516-<state>-<width>-<scheme>.png. Purposes, in plain words:
//   1. In each state nothing overlaps or scrolls sideways, axe finds no serious problem, and no older typeface is left;
//      so too in Larger text.
//   2. The page's title is red, 24 px; a heading is 20 px; the picked row has the wash and no frame.
//   3. A list is one raised tile with thin solid lines, none under its last row; so are an entry's lines.
//   4. The packs are one row of joined pills; five, with long names, stand whole as a list; one pack has no row.
//   5. An entry's lines in Reference are as wide as the tile's own words.
//   6. By keyboard: a row opens with Enter, on a phone the focus goes to the entry's name, and Back returns to the list.
//   7. On a phone "Back to the list" stands above the tile, not in it.
//   8. A group's arrow stands at the left of its name, and turns as the group opens.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openBarItem } from './playerTabs.ts';

const campaignRow = (page: Page) => page.getByRole('button', { name: /^The Drowned Marches/ }).first();
const book = (page: Page) => page.locator('.gm-reference');
const rules = (page: Page) => page.locator('.rules-screen');
const panels = (page: Page) => page.getByRole('navigation', { name: 'Panels' });

async function reference(page: Page, query = '') {
  await page.goto(`/layout.html?as=gm${query}`);
  await campaignRow(page).click();
  await openBarItem(page, 'Reference');
  await expect(panels(page)).toBeVisible();
}

async function settingRules(page: Page, query = '') {
  await page.goto(`/layout.html?as=player${query}`);
  await campaignRow(page).click();
  await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Setting rules' }).click();
  await expect(rules(page).getByLabel('Search these rules')).toBeVisible();
}

interface State {
  name: string;
  part: (page: Page) => Locator;
  open: (page: Page) => Promise<void>;
}

const STATES: State[] = [
  { name: 'reference', part: book, open: (page) => reference(page) },
  {
    name: 'reference-page',
    part: book,
    open: async (page) => {
      await reference(page);
      await page.getByRole('button', { name: 'River Rules' }).click();
      await panels(page).getByRole('button', { name: 'Equipment' }).click();
      await expect(book(page).getByRole('heading', { name: 'Equipment' })).toBeVisible();
    },
  },
  { name: 'reference-one', part: book, open: (page) => reference(page, '&reference=one') },
  { name: 'reference-five', part: book, open: (page) => reference(page, '&reference=five') },
  {
    name: 'reference-long-list',
    part: book,
    open: async (page) => {
      await reference(page, '&reference=five');
      await page.getByRole('button', { name: 'River Rules' }).click();
      await panels(page).getByRole('button', { name: 'Equipment' }).click();
      await expect(book(page).getByRole('article', { name: /^Lantern pole/ })).toBeAttached();
    },
  },
  {
    name: 'reference-tables',
    part: book,
    open: async (page) => {
      await reference(page, '&reference=five');
      await page.getByRole('button', { name: 'River Rules' }).click();
      await panels(page).getByRole('button', { name: /^Tables/ }).click();
      await expect(book(page).getByRole('button', { name: /^What the river gives back/ })).toBeVisible();
    },
  },
  {
    name: 'reference-table',
    part: book,
    open: async (page) => {
      await reference(page, '&reference=five');
      await page.getByRole('button', { name: 'River Rules' }).click();
      await panels(page).getByRole('button', { name: /^Wading/ }).click();
      await page.getByRole('button', { name: 'Open the table ›' }).click();
      await expect(book(page).getByText('Nothing but mud')).toBeVisible();
    },
  },
  {
    name: 'reference-search',
    part: book,
    open: async (page) => {
      await reference(page);
      await page.getByLabel('Search the rules').fill('lantern');
      await expect(book(page).getByRole('article').first()).toBeVisible();
    },
  },
  {
    name: 'reference-no-result',
    part: book,
    open: async (page) => {
      await reference(page);
      await page.getByLabel('Search the rules').fill('zeppelin');
      await expect(book(page).getByText('Nothing in the reference says “zeppelin”.')).toBeVisible();
    },
  },
  { name: 'setting-rules', part: rules, open: (page) => settingRules(page) },
  {
    name: 'setting-rules-entry',
    part: rules,
    open: async (page) => {
      await settingRules(page);
      await page.getByText(/^Classes: /).click();
      await page.getByRole('button', { name: /^Lantern Warden/ }).click();
      await expect(page.getByRole('article', { name: 'Lantern Warden' })).toBeVisible();
    },
  },
  {
    name: 'setting-rules-long',
    part: rules,
    open: async (page) => {
      await settingRules(page, '&reference=five');
      await page.getByText(/^Items: /).click();
      await expect(page.getByRole('button', { name: /^Lantern pole/ })).toBeVisible();
    },
  },
  {
    name: 'setting-rules-no-result',
    part: rules,
    open: async (page) => {
      await settingRules(page);
      await page.getByLabel('Search these rules').fill('zeppelin');
      await expect(page.getByText('Nothing called “zeppelin”.')).toBeVisible();
    },
  },
];

/** Every other family that a shown word of the page is set in. */
const olderFaces = (part: Locator) =>
  part.evaluate((el) => {
    const first = (node: Element) => getComputedStyle(node).fontFamily.split(',')[0]!.replace(/["']/g, '');
    const found = new Set<string>([...el.querySelectorAll('input')].map(first));
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) if (walk.currentNode.textContent?.trim()) found.add(first(walk.currentNode.parentElement!));
    return [...found].filter((face) => face !== 'Bitter' && face !== 'Alegreya Sans SC');
  });

async function clean(page: Page, part: Locator) {
  await page.evaluate(() => document.fonts.ready);
  expect(await olderFaces(part)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** The computed style of an element, and a token's own colour as the browser writes it. */
const style = (part: Locator, name: string) => part.evaluate((el, property) => getComputedStyle(el).getPropertyValue(property), name);
const token = (page: Page, name: string) =>
  page.evaluate((variable) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${variable})`;
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  const wide = size.width > 1000;
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`Reference and Setting rules (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      for (const state of STATES) {
        // Purpose 1.
        test(state.name, async ({ page }) => {
          await state.open(page);
          await clean(page, state.part(page));
          await page.mouse.move(0, 0);
          await page.screenshot({ path: `test-results/layout-screens/2516-${state.name}-${size.width}-${scheme}.png` });
        });
      }
    });
  }

  test.describe(`Reference and Setting rules (${size.width} px)`, () => {
    test.use({ viewport: size, colorScheme: 'light', reducedMotion: 'reduce' });
    const state = (name: string) => STATES.find((s) => s.name === name)!;

    // Purpose 1, in Larger text.
    for (const name of ['reference-five', 'reference-page', 'setting-rules-entry', 'setting-rules-long']) {
      test(`${name}, Larger text`, async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
        await state(name).open(page);
        expect(await page.evaluate(() => document.documentElement.dataset.textSize)).toBe('larger');
        await clean(page, state(name).part(page));
        await page.screenshot({ path: `test-results/layout-screens/2516-${name}-larger-${size.width}.png` });
      });
    }

    // Purposes 2, 3 and 5.
    test('the titles, the picked row, the tiles and the lines', async ({ page }) => {
      await state('reference-page').open(page);
      const red = await token(page, '--book-label');
      const title = page.getByRole('heading', { name: 'Reference', exact: true });
      expect([await style(title, 'color'), await style(title, 'font-size')]).toEqual([red, '24px']);
      expect(await style(book(page).getByRole('heading', { name: 'Equipment' }), 'font-size')).toBe('20px');
      const group = book(page).locator('.gm-reference__group-name').first();
      expect([await style(group, 'color'), await style(group, 'font-size'), await style(group, 'border-bottom-width')]).toEqual([red, '18px', '0px']);
      if (wide) {
        const picked = panels(page).locator('[aria-current="true"]');
        expect([await style(picked, 'background-color'), await style(picked, 'box-shadow')]).toEqual([await token(page, '--selected'), 'none']);
      }
      const lines = book(page).locator('.rules-browser__lines').first();
      const rows = lines.locator(':scope > .rules-browser__line');
      expect(await rows.count()).toBeGreaterThan(1);
      expect([await style(rows.first(), 'border-bottom-width'), await style(rows.first(), 'border-bottom-style')]).toEqual(['1px', 'solid']);
      expect(await style(rows.last(), 'border-bottom-width')).toBe('0px');
      const tile = book(page).locator('.gm-reference__tile');
      expect(await style(tile, 'box-shadow')).not.toBe('none');
      const room = await tile.evaluate((el) => el.clientWidth - parseFloat(getComputedStyle(el).paddingInlineStart) * 2);
      expect(Math.abs((await lines.boundingBox())!.width - room)).toBeLessThanOrEqual(1);
    });

    // Purpose 4.
    test('the row of packs: one, two and five', async ({ page }) => {
      const row = page.getByRole('group', { name: 'Packs' });
      await reference(page, '&reference=one');
      await expect(row).toHaveCount(0);
      await reference(page);
      await expect(row).toHaveAttribute('data-shape', 'row');
      const other = row.locator('[aria-pressed="false"]');
      const name = await other.innerText();
      await other.click();
      await expect(row.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
      await reference(page, '&reference=five');
      await expect(row.getByRole('button')).toHaveCount(5);
      expect(await row.evaluate((el) => [...el.children].filter((part) => part.scrollWidth > part.clientWidth + 1).length)).toBe(0);
    });

    // Purpose 6, and Back by tap.
    test('a row by keyboard, the focus and Back', async ({ page }) => {
      await settingRules(page);
      await page.getByText(/^Classes: /).click();
      const row = page.getByRole('button', { name: /^Lantern Warden/ });
      await row.focus();
      await page.keyboard.press('Enter');
      const name = page.getByRole('article', { name: 'Lantern Warden' }).getByRole('heading', { name: 'Lantern Warden' });
      await expect(name).toBeVisible();
      if (wide) {
        await expect(row).toHaveAttribute('aria-current', 'true');
        return;
      }
      await expect(name).toBeFocused();
      const back = page.getByRole('button', { name: '‹ Back to the list' });
      // Purpose 7.
      const tile = (await page.getByRole('article', { name: 'Lantern Warden' }).boundingBox())!;
      const above = (await back.boundingBox())!;
      expect(above.y + above.height).toBeLessThanOrEqual(tile.y);
      await back.click();
      await expect(page.getByLabel('Search these rules')).toBeVisible();
    });

    // Purpose 8.
    test("a group's arrow", async ({ page }) => {
      await settingRules(page);
      const summary = page.locator('.rules-browser__summary').first();
      const arrow = summary.locator('.rules-browser__chevron');
      const box = (await arrow.boundingBox())!;
      expect(box.x - (await summary.boundingBox())!.x).toBeLessThanOrEqual(1);
      expect(await style(arrow, 'transform')).toBe('none');
      await summary.click();
      expect(await style(arrow, 'transform')).not.toBe('none');
    });
  });
}
