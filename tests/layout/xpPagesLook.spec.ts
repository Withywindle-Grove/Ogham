// The GM's Grant XP and Share party XP, and a player's Experience, in the standard look (#2515; the drawing approved by
// Francis on 29 Dec 2026), read from what the browser draws, not from class names. Tablet and phone, light and dark, and
// Larger text at 375 px. What it checks, in plain words:
//   * no word or field in one of the app's older typefaces;
//   * a heading is red, 20 px, with no line under it; the page's title has no line under it;
//   * a table stands on a raised tile: no shaded row, no line under the last row, its last column at the right edge;
//   * To is a raised tile with no box; a field's name is 18 px, bold, in ink;
//   * Give out fills the right half of the foot on a tablet and the row on a phone, 56 px high;
//   * nothing is cut or scrolls sideways, with long names and 99,999 XP too.
// It saves pictures in test-results/layout-screens/2515-<state>-<width>-<scheme>.png. Invented names only (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart, openDepart, timeOption } from './depart.ts';

const marches = (page: Page) => page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).first().click();

async function giveXp(page: Page, flag = '1') {
  await page.goto(`/layout.html?as=gm&givexp=${flag}`);
  await marches(page);
  await timeOption(page, 'Grant XP');
  const pop = page.getByRole('dialog', { name: 'Give XP or a level' });
  await expect(pop).toBeVisible();
  if (!flag.includes('unread')) await expect(pop.getByText(/^Wren.*, Odo, Sister Hale/)).toBeVisible();
  return pop;
}

async function openShare(page: Page, flag: string) {
  await page.goto(`/layout.html?as=gm&share=${flag}`);
  await marches(page);
  await page.getByRole('button', { name: 'Start session' }).click();
  await openDepart(page);
  await departStart(page);
  await timeOption(page, 'End expedition');
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
  await card.getByRole('button', { name: /^Share party XP, / }).click();
  const sheet = page.getByRole('dialog', { name: 'Share party XP' });
  await expect(sheet).toBeVisible();
  // The "Expedition ended" toast covers the foot until it goes.
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
  return sheet;
}

async function share(page: Page, flag: string) {
  const sheet = await openShare(page, flag);
  await expect(sheet.getByRole('table', { name: 'The split' })).toBeVisible();
  return sheet;
}

async function experience(page: Page, flags: string) {
  await page.goto(`/layout.html?as=player&new=player&p1=1&${flags}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.locator('.player-page .level-tile').click();
  const pop = page.getByRole('dialog', { name: 'Experience' });
  await expect(pop).toBeVisible();
  return pop;
}

/** Each fault of the look in this pop-up, as one sentence. */
const lookFaults = (pop: Locator) =>
  pop.evaluate((root) => {
    const faults: string[] = [];
    const probe = root.appendChild(document.createElement('i'));
    probe.style.cssText = 'color: var(--book-label); font-size: var(--text-20)';
    const { color: red, fontSize: size } = getComputedStyle(probe);
    probe.remove();
    const none = /^rgba\(0, 0, 0, 0\)$/;
    const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = words.nextNode(); node; node = words.nextNode()) {
      if (node.textContent!.trim() && /^"?(EB Garamond|Atkinson)/.test(getComputedStyle(node.parentElement!).fontFamily)) faults.push(`"${node.textContent!.trim()}" has an older typeface`);
    }
    for (const field of root.querySelectorAll('input')) if (!/^"?Bitter/.test(getComputedStyle(field).fontFamily)) faults.push(`the field ${field.id} is not in Bitter`);
    for (const heading of root.querySelectorAll('h3')) {
      const s = getComputedStyle(heading);
      if (s.color !== red || s.fontSize !== size || s.borderBottomWidth !== '0px') faults.push(`the heading "${heading.textContent}" is ${s.color}, ${s.fontSize}, line ${s.borderBottomWidth}`);
    }
    const bar = root.querySelector('.dialog__bar');
    if (bar && getComputedStyle(bar).borderBottomWidth !== '0px') faults.push('a line stands under the title');
    for (const table of root.querySelectorAll('table')) {
      const box = table.parentElement!;
      if (getComputedStyle(box).boxShadow === 'none') faults.push(`the table "${table.caption!.textContent}" stands on no raised tile`);
      const rows = [...table.tBodies[0]!.rows];
      rows.forEach((row, n) => {
        for (const cell of row.cells) {
          const s = getComputedStyle(cell);
          if (!none.test(s.backgroundColor)) faults.push(`row ${n + 1} is shaded`);
          // One line, under the cell; under the whole row where the row takes two lines (The split on a phone).
          const lines = [s.borderBottomWidth, row.matches('.share-xp__split tr') ? getComputedStyle(row).borderBottomWidth : '0px'].filter((w) => w !== '0px');
          if (lines.length !== (n === rows.length - 1 ? 0 : 1)) faults.push(`row ${n + 1} has ${lines.length} lines under it`);
        }
        const last = row.cells[row.cells.length - 1]!;
        if (getComputedStyle(last).textAlign !== 'end' || getComputedStyle(last).paddingRight !== '0px') faults.push(`row ${n + 1} does not end at the right`);
      });
    }
    return faults;
  });

async function clean(page: Page, pop: Locator, name: string) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `test-results/layout-screens/2515-${name}.png` });
  expect(await lookFaults(pop)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

const VIEWS = [
  { name: '1180-light', width: 1180, height: 820, scheme: 'light', larger: false },
  { name: '1180-dark', width: 1180, height: 820, scheme: 'dark', larger: false },
  { name: '375-light', width: 375, height: 812, scheme: 'light', larger: false },
  { name: '375-dark', width: 375, height: 812, scheme: 'dark', larger: false },
  { name: '375-larger', width: 375, height: 812, scheme: 'light', larger: true },
] as const;

for (const view of VIEWS) {
  test.describe(`XP in the standard look (${view.name})`, () => {
    test.use({ viewport: { width: view.width, height: view.height }, colorScheme: view.scheme });
    test.beforeEach(async ({ page }) => {
      if (view.larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    });

    // Purpose: Grant XP: To is a raised tile with no box, the labels bold ink at 18 px, and what is missing is said.
    test('Grant XP', async ({ page }) => {
      const pop = await giveXp(page);
      const to = await pop.getByRole('button', { name: /^To/ }).evaluate((el) => {
        const s = getComputedStyle(el);
        return { box: s.borderTopWidth, raised: s.boxShadow !== 'none' };
      });
      expect(to).toEqual({ box: '0px', raised: true });
      const label = await pop.getByText('Why', { exact: true }).evaluate((el) => {
        const s = getComputedStyle(el);
        return { bold: Number(s.fontWeight) >= 700, caps: s.fontVariantCaps, px: parseFloat(s.fontSize), ink: s.color === getComputedStyle(el.closest('.dialog')!).color };
      });
      expect(label).toMatchObject({ bold: true, caps: 'normal', ink: true });
      if (!view.larger) expect(label.px).toBe(18);
      await clean(page, pop, `give-xp-${view.name}`);
      await pop.getByRole('button', { name: 'Give XP to 3' }).click();
      await expect(pop.getByRole('alert')).toHaveText('Say how much XP each, a whole number above 0.');
      await clean(page, pop, `give-xp-missing-${view.name}`);
    });

    // Purpose: Grant XP with long names and 99,999 XP, a level, and Party XP in To.
    test('Grant XP with long names, A level, and Party XP', async ({ page }) => {
      const pop = await giveXp(page, 'messy');
      await pop.getByLabel('How much each').fill('99999');
      await clean(page, pop, `give-xp-messy-${view.name}`);
      await pop.getByRole('button', { name: 'A level' }).click();
      await clean(page, pop, `a-level-messy-${view.name}`);
      await pop.getByRole('button', { name: /^To/ }).click();
      const to = page.getByRole('dialog', { name: 'Give to' });
      await to.getByRole('button', { name: 'Party XP, waits for safety' }).click();
      await clean(page, to, `give-to-messy-${view.name}`);
      await to.getByRole('button', { name: 'Done' }).click();
      await clean(page, pop, `to-party-xp-${view.name}`);
    });

    // Purpose: Share party XP under the one-level cap, a long name in it: the look, Give out's place, and where-from.
    test('Share party XP, and where a share comes from', async ({ page }) => {
      const sheet = await share(page, 'capped');
      await clean(page, sheet, `share-xp-capped-${view.name}`);
      const give = (await sheet.getByRole('button', { name: /^Give out / }).boundingBox())!;
      expect(give.height).toBeGreaterThanOrEqual(56);
      // The right half less half the 8 px between, or the row: from 16 px to 16 px of the edges.
      expect(Math.abs(give.x + give.width - (view.width - 16))).toBeLessThanOrEqual(1);
      expect(Math.abs(give.x - (view.width === 375 ? 16 : view.width / 2 + 4))).toBeLessThanOrEqual(1);
      // Keep and the longest name in one row: Gets stays on the tile, with no scrolling sideways (a phone cut it off).
      const split = sheet.getByRole('table', { name: 'The split' });
      const room = await split.evaluate((el) => ({ needs: el.parentElement!.scrollWidth, has: el.parentElement!.clientWidth }));
      expect(room.needs).toBeLessThanOrEqual(room.has);
      await split.getByRole('button', { name: /^Keep: / }).scrollIntoViewIfNeeded();
      await clean(page, sheet, `share-xp-split-${view.name}`);
      await sheet.getByRole('button', { name: /^Wren of the Lantern Wardens: where / }).click();
      const from = page.getByRole('dialog', { name: /XP$/ }).last();
      await expect(from.getByRole('table', { name: /share$/ })).toBeVisible();
      await clean(page, from, `where-from-${view.name}`);
    });

    // Purpose: 99,999 XP with a long-named hireling; nobody shares; and XP from the GM with what is missing.
    test('Share party XP with long names, nobody sharing, and XP from the GM', async ({ page }) => {
      const sheet = await share(page, 'messy');
      await clean(page, sheet, `share-xp-messy-${view.name}`);
      const sharing = sheet.locator('.party-circle--toggle[aria-pressed="true"]');
      while ((await sharing.count()) > 0) await sharing.first().click();
      await expect(sheet.getByRole('table', { name: 'The split' })).toHaveCount(0);
      await clean(page, sheet, `share-xp-nobody-${view.name}`);
      await sheet.getByRole('button', { name: 'XP from the GM' }).click();
      const pop = page.getByRole('dialog', { name: 'XP from the GM' });
      await pop.getByRole('button', { name: 'Add XP' }).click();
      await expect(pop.getByRole('alert')).toBeVisible();
      await clean(page, pop, `xp-from-gm-${view.name}`);
    });

    // Purpose: when who takes part can't be read, Give to and Share party XP say so in the grey band, with Try again.
    test('a failed read', async ({ page }) => {
      const pop = await giveXp(page, '1&unread=giveXp');
      await pop.getByRole('button', { name: /^To/ }).click();
      const to = page.getByRole('dialog', { name: 'Give to' });
      await expect(to.getByText(/^Couldn’t read the party/)).toBeVisible();
      await clean(page, to, `give-to-unread-${view.name}`);
      const sheet = await openShare(page, '1&unread=shareXp');
      await expect(sheet.getByText(/^Couldn’t read who shares/)).toBeVisible();
      await expect(sheet.getByText(/^Nobody shares yet/)).toHaveCount(0);
      await clean(page, sheet, `share-xp-unread-${view.name}`);
    });

    // Purpose: Experience: its rows on raised tiles.
    test('Experience', async ({ page }) => {
      const pop = await experience(page, 'partyXp=1&lastShare=1');
      for (const name of [/^Your share/, /^Not shared out yet/]) {
        expect(await pop.getByRole('button', { name }).evaluate((el) => getComputedStyle(el.closest('.tile-surface')!).boxShadow)).not.toBe('none');
      }
      await clean(page, pop, `experience-${view.name}`);
    });

    // Purpose: Experience with a long place name and large numbers, and with no share yet.
    test('Experience with a long place name, and with no share yet', async ({ page }) => {
      await clean(page, await experience(page, 'partyXp=messy&lastShare=messy'), `experience-messy-${view.name}`);
      await clean(page, await experience(page, 'partyXp=1'), `experience-no-share-${view.name}`);
    });
  });
}
