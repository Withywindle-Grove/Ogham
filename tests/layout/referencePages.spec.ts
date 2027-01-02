// The GM's Reference and a player's Setting rules in the standard look (#2516; pictures reference-…, reference-page-…,
// setting-rules-… and setting-rules-entry-…, approved by Francis 2026-12-29), in a real browser.
// Test pictures: test-results/layout-screens/2516-<state>-<width>-<scheme>.png. Purposes, in plain words:
//   1. In each state nothing overlaps or scrolls sideways, axe finds no serious problem, and no older typeface is left;
//      so too in Larger text.
//   2. The page's title is red, 24 px; a heading is 20 px; the picked row has the wash and no frame.
//   3. A list is one raised tile with thin solid lines, none under its last row; so are an entry's lines.
//   4. The packs are one row of joined pills while their names fit one row; five, with long names, are one tile with the
//      open pack, which opens the list: a tap or a key picks a pack and closes it, Tab goes round the list and stays in it
//      (#2566), Escape closes the list alone and the focus goes back to the tile; on a wider page the row comes back. One pack has neither (2516-pack-list, 2026-12-29).
//   5. An entry's lines in Reference are as wide as the tile's own words.
//   6. By keyboard: a row opens with Enter, on a phone the focus goes to the entry's name, and Back returns to the list.
//   7. On a phone "Back to the list" stands above the tile, not in it.
//   8. A group's arrow stands at the left of its name, and turns as the group opens.
//   9. "Abilities" over a class's abilities is a red heading, 18 px, in both pages, not a line with nothing in it.
//  10. On a phone the first row, on one line with the ✕, holds the title "Reference" over the list, and Back in its place
//      over an open panel or table, whose own name is then the only heading over it; each Back goes one step. A wide
//      page keeps its title and has no Back over a panel.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openBarItem } from './playerTabs.ts';

const campaignRow = (page: Page) => page.getByRole('button', { name: /^The Drowned Marches/ }).first();
const book = (page: Page) => page.locator('.gm-reference');
const rules = (page: Page) => page.locator('.rules-screen');
const panels = (page: Page) => page.getByRole('navigation', { name: 'Panels' });
const packs = (page: Page) => page.getByRole('dialog', { name: 'Packs' });
const packTile = (page: Page) => page.getByRole('button', { name: /, \d+ packs$/ });
const LONG_PACK = 'The Abbey of the Seventeen Lanterns and its Drowned Undercroft';
/** The label over nested lines, "Abilities" over a class's abilities. */
const nested = (part: Locator) => part.locator('dt', { hasText: /^Abilities$/ });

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
    name: 'reference-packs',
    part: packs,
    open: async (page) => {
      await reference(page, '&reference=five');
      await packTile(page).click();
      await expect(packs(page).getByRole('radio')).toHaveCount(5);
    },
  },
  {
    name: 'reference-long-pack',
    part: book,
    open: async (page) => {
      await reference(page, '&reference=five');
      await packTile(page).click();
      await packs(page).getByRole('radio', { name: LONG_PACK }).click();
      await expect(packTile(page)).toHaveAccessibleName(`Pack: ${LONG_PACK}, 5 packs`);
    },
  },
  {
    name: 'reference-class',
    part: book,
    open: async (page) => {
      await reference(page);
      await panels(page).getByRole('button', { name: 'Class abilities' }).click();
      await expect(nested(book(page)).first()).toBeVisible();
    },
  },
  {
    name: 'reference-long-list',
    part: book,
    open: async (page) => {
      await reference(page, '&reference=five');
      await panels(page).getByRole('button', { name: 'Equipment' }).click();
      await expect(book(page).getByRole('article', { name: /^Lantern pole/ })).toBeAttached();
    },
  },
  {
    name: 'reference-tables',
    part: book,
    open: async (page) => {
      await reference(page, '&reference=five');
      await panels(page).getByRole('button', { name: /^Tables/ }).click();
      await expect(book(page).getByRole('button', { name: /^What the river gives back/ })).toBeVisible();
    },
  },
  {
    name: 'reference-table',
    part: book,
    open: async (page) => {
      await reference(page, '&reference=five');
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
    name: 'setting-rules-levels',
    part: rules,
    open: async (page) => {
      await settingRules(page, '&reference=levels');
      await page.getByText(/^Classes: /).click();
      await page.getByRole('button', { name: /^Lantern Warden/ }).click();
      await expect(rules(page).locator('dt', { hasText: /^Progression$/ })).toBeVisible();
    },
  },
  {
    name: 'setting-rules-class',
    part: rules,
    open: async (page) => {
      await settingRules(page);
      await page.getByText(/^Classes: /).click();
      await page.getByRole('button', { name: /^Lantern Warden/ }).click();
      await page.getByRole('button', { name: 'See the River Rules version' }).click();
      await expect(nested(rules(page)).first()).toBeVisible();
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

// Purpose 4: the row and the tile change places as the page's width does.
test('five packs on a page that grows and shrinks', async ({ page }) => {
  const row = page.getByRole('group', { name: 'Packs' });
  await page.setViewportSize({ width: 1180, height: 820 });
  await reference(page, '&reference=five');
  await expect(packTile(page)).toBeVisible();
  await page.setViewportSize({ width: 2400, height: 820 });
  await expect(row).toBeVisible();
  await expect(packTile(page)).toHaveCount(0);
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(packTile(page)).toBeVisible();
  await expect(row).toHaveCount(0);
});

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
    for (const name of ['reference-five', 'reference-packs', 'reference-long-pack', 'reference-class', 'reference-page', 'setting-rules-entry', 'setting-rules-class', 'setting-rules-long']) {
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
      await reference(page);
      const red = await token(page, '--book-label');
      const title = page.getByRole('heading', { name: 'Reference', exact: true });
      expect([await style(title, 'color'), await style(title, 'font-size')]).toEqual([red, '24px']);
      await state('reference-page').open(page);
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
    test('the packs: none for one, a row for two, a tile and its list for five', async ({ page }) => {
      const row = page.getByRole('group', { name: 'Packs' });
      const tile = packTile(page);
      await reference(page, '&reference=one');
      await expect(row).toHaveCount(0);
      await expect(tile).toHaveCount(0);
      await reference(page);
      await expect(row).toHaveAttribute('data-shape', 'row');
      await expect(tile).toHaveCount(0);
      const other = row.locator('[aria-pressed="false"]');
      const name = await other.innerText();
      await other.click();
      await expect(row.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true');
      await reference(page, '&reference=five');
      await expect(row).toHaveCount(0);
      // The page opens on the pack last read: the one just picked in the row of two.
      await expect(tile).toHaveAccessibleName(`Pack: ${name}, 5 packs`);
      expect((await tile.boundingBox())!.height).toBeLessThanOrEqual(72);
      const parts = packs(page).getByRole('radio');
      await tile.click();
      await expect(parts).toHaveCount(5);
      await expect(parts.filter({ hasText: name })).toHaveAttribute('aria-checked', 'true');
      const left = await parts.evaluateAll((all) => new Set(all.map((el) => el.getBoundingClientRect().left)).size);
      expect(left).toBe(1);
      for (const key of ['Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        await expect(packs(page).locator(':focus')).toHaveCount(1);
      }
      await page.keyboard.press('Escape');
      await expect(packs(page)).toHaveCount(0);
      await expect(tile).toBeFocused();
      await page.keyboard.press('Enter');
      await parts.filter({ hasText: 'Herons' }).focus();
      await page.keyboard.press('Enter');
      await expect(packs(page)).toHaveCount(0);
      await expect(tile).toHaveAccessibleName('Pack: Herons, 5 packs');
      await expect(tile).toBeFocused();
    });

    // Purpose 9.
    test('the heading over a class’s abilities', async ({ page }) => {
      for (const name of ['reference-class', 'setting-rules-class']) {
        await state(name).open(page);
        const label = nested(state(name).part(page)).first();
        expect([await style(label, 'color'), await style(label, 'font-size'), await style(label, 'font-weight')]).toEqual([await token(page, '--book-label'), '18px', '700']);
      }
    });

    // Purpose 9: only "Abilities" is a heading; a progression's labels stay quiet lines, as drawn.
    test('a class’s progression keeps quiet labels', async ({ page }) => {
      await state('setting-rules-levels').open(page);
      const red = await token(page, '--book-label');
      for (const words of [/^Progression$/, /^Level 1$/]) {
        const label = state('setting-rules-levels').part(page).locator('dt', { hasText: words }).first();
        await expect(label).toBeVisible();
        expect(await style(label, 'color')).not.toEqual(red);
      }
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

    // Purpose 10.
    test('one title, and Back in the first row on a phone', async ({ page }) => {
      const sheet = page.getByRole('dialog', { name: 'Reference' });
      const top = sheet.getByTestId('log-sheet-handle');
      const title = sheet.getByRole('heading', { name: 'Reference', exact: true });
      // The middle of the words themselves (a stretched box can hold them at its top), or of the ✕ button.
      const middle = (part: Locator) =>
        part.evaluate((el) => {
          const words = [...el.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
          const range = document.createRange();
          if (words) range.selectNodeContents(words);
          const box = words ? range.getBoundingClientRect() : el.getBoundingClientRect();
          return box.top + box.height / 2;
        });
      await reference(page, '&reference=five');
      await expect(title).toBeVisible();
      const close = await middle(top.getByRole('button', { name: 'Close' }));
      if (!wide) expect(Math.abs((await middle(title)) - close)).toBeLessThanOrEqual(1);
      await expect(top.getByRole('button', { name: /^Back/ })).toHaveCount(0);
      await panels(page).getByRole('button', { name: /^Wading/ }).click();
      const open = sheet.getByRole('button', { name: 'Open the table ›' });
      if (wide) {
        await expect(open).toBeVisible();
        await expect(title).toBeVisible();
        await expect(sheet.getByRole('button', { name: /^Back|^‹/ })).toHaveCount(0);
        await open.click();
        await sheet.getByRole('button', { name: /^‹ Wading/ }).click();
        await expect(open).toBeVisible();
        return;
      }
      const name = sheet.getByRole('heading', { name: /^Wading/ }).first();
      await expect(name).toBeFocused();
      await expect(title).toHaveCount(0);
      const toList = top.getByRole('button', { name: 'Back to Reference' });
      expect(await toList.innerText()).toBe('Back');
      expect(Math.abs((await middle(toList)) - close)).toBeLessThanOrEqual(1);
      expect(await middle(toList)).toBeLessThan(await middle(name));
      await open.click();
      await expect(title).toHaveCount(0);
      await expect(toList).toHaveCount(0);
      await top.getByRole('button', { name: /^Back to Wading/ }).click();
      await expect(name).toBeVisible();
      await toList.click();
      await expect(panels(page)).toBeVisible();
      await expect(title).toBeVisible();
      await expect(top.getByRole('button', { name: /^Back/ })).toHaveCount(0);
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
