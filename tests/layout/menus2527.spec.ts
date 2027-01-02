// The campaign's menu (the drawer) and the menu for account and device in the standard look (#2527; project files
// 2479/8-campaigns-sign-in, sheets menu, menu-player and device-menu, approved by Francis 2026-12-29), in a real
// browser on the layout page. Every name is invented. Purposes, in plain words:
//   1. Each word of a menu is in Bitter (Alegreya Sans SC for a small name); none is left in an older typeface.
//   2. A heading of a group is red, bold and 20 px; the campaign's name over the menu stays in ink; Theme and Text size
//      are bold ink; the version's line stays quiet.
//   3. The picked row keeps its wash, has round corners, bold words and no bar at its left.
//   4. An icon keeps its color: the accent in these menus, and on the Scene's ⋯ the color of what its row is about.
//   Each at 1180 and 375 px, light and dark; the three menus in Larger text too. Saves
//   `test-results/layout-screens/2527-<state>-<width>-<scheme>.png`.
import { expect, type Locator, type Page } from '@playwright/test';
import { lookFaults } from '../../scripts/look-check.mjs';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const GM = '?as=gm&placePage=spot&session=running&party=five';
const MARCHES = /The Drowned Marches/;
const ROAD = /The Storm Lantern Road/;

/** What a token is on this page now, as the browser writes a computed color. */
const token = (page: Page, name: string) =>
  page.evaluate((of) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${of})`;
    const color = getComputedStyle(probe).color;
    probe.remove();
    return color;
  }, name);

async function openCampaign(page: Page, query: string, campaign: RegExp) {
  await page.goto(`/layout.html${query}`);
  await page.getByRole('button', { name: campaign }).first().click();
  await expect(page.locator('.top-row').first()).toBeVisible();
}

async function openDrawer(page: Page) {
  await page.locator('.top-row').getByRole('button', { name: 'Menu' }).first().click();
  const drawer = page.locator('.dialog--drawer');
  await expect(drawer).toBeVisible();
  return drawer;
}

/** An open menu's picture, then every check that holds for any of them. */
async function check(page: Page, menu: string, state: string) {
  const scheme = await page.evaluate(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  await page.screenshot({ path: `test-results/layout-screens/2527-${state}-${page.viewportSize()!.width}-${scheme}.png` });
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
  // The campaign's name over its menu stays in ink, as approved: the one heading there that is not red.
  const faults = ((await lookFaults(page, menu)) ?? []).filter((fault) => fault.sure && !(fault.rule === 'heading not red' && /dialog__title/.test(fault.what)));
  expect(faults).toEqual([]);
}

async function redHeadings(page: Page, headings: Locator, px: number) {
  await expect(headings.first()).toBeVisible();
  const red = await token(page, '--book-label');
  for (const heading of await allOf(headings, { atLeast: 1 })) {
    // No word is cut at the menu's side.
    expect(await heading.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await expect(heading).toHaveCSS('color', red);
    await expect(heading).toHaveCSS('font-weight', '700');
    await expect(heading).toHaveCSS('font-size', `${px}px`);
  }
}

/** This device and its two settings: a red heading, two labels in bold ink. */
async function deviceSection(page: Page, menu: Locator, px: number) {
  const section = menu.locator('.more-menu__section').filter({ has: page.getByRole('group', { name: 'Theme' }) });
  await redHeadings(page, section.getByText('This device', { exact: true }), px);
  for (const words of ['Theme', 'Text size']) {
    const label = section.getByText(words, { exact: true });
    await expect(label).toHaveCSS('color', await token(page, '--ink'));
    await expect(label).toHaveCSS('font-weight', '700');
  }
}

async function pickedRow(page: Page, row: Locator) {
  await expect(row).toHaveCSS('background-color', await token(page, '--selected'));
  await expect(row).toHaveCSS('box-shadow', 'none');
  await expect(row).toHaveCSS('font-weight', '700');
  await expect(row).toHaveCSS('border-top-left-radius', '8px');
}

async function iconsAre(page: Page, menu: Locator, name: string) {
  const color = await token(page, name);
  for (const symbol of await allOf(menu.locator('.more-menu__symbol'), { atLeast: 1 })) await expect(symbol).toHaveCSS('color', color);
}

for (const size of [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
]) {
  const phone = size.width < 700;
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`the menus (${size.width} px, ${colorScheme})`, () => {
      test.use({ viewport: size, colorScheme });

      for (const text of ['standard', 'larger'] as const) {
        const named = text === 'larger' ? '-larger' : '';
        // Larger is 1.25 times the standard size (TEXT_SIZES, src/ui/textSize.ts).
        const px = text === 'larger' ? 25 : 20;
        test.describe(`${text} text`, () => {
          test.beforeEach(({ page }) => page.addInitScript((choice) => localStorage.setItem('grimoire.textSize', choice), text));

          // Purposes 1 to 4: the GM's drawer, its foot folded and open; the campaign's long name stays in ink.
          test("the GM's menu", async ({ page }) => {
            await openCampaign(page, GM, MARCHES);
            const drawer = await openDrawer(page);
            await check(page, '.dialog--drawer', `menu${named}`);
            await expect(drawer.locator('.dialog__title')).toHaveCSS('color', await token(page, '--ink'));
            await redHeadings(page, drawer.locator('.section-heading'), px);
            await iconsAre(page, drawer, '--accent');
            // A phone's sections are the tab bar's, not the drawer's.
            const picked = drawer.locator('[aria-current="page"]');
            await expect(picked).toHaveText(phone ? [] : ['Scene']);
            if (!phone) await pickedRow(page, picked);
            await drawer.locator('.nav-drawer__person').click();
            await drawer.getByText('This device', { exact: true }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
            await check(page, '.dialog--drawer', `menu-foot${named}`);
            await deviceSection(page, drawer, px);
            // The foot's rows start on the same line as the rows above it.
            const lefts = await drawer.locator('.more-menu__symbol').evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
            expect(new Set(lefts).size).toBe(1);
          });

          // Purposes 1 to 4: a player's drawer with many characters, one of them with a very long name.
          test("a player's menu", async ({ page }) => {
            await openCampaign(page, '?as=player&new=player&p1=1&switch=messy', ROAD);
            const drawer = await openDrawer(page);
            await check(page, '.dialog--drawer', `menu-player${named}`);
            await redHeadings(page, drawer.locator('.section-heading'), px);
            await iconsAre(page, drawer, '--accent');
            const picked = drawer.locator('[aria-current="page"]', { has: page.locator('.more-menu__avatar') });
            await pickedRow(page, picked);
            await picked.evaluate((el) => el.scrollIntoView({ block: 'center' }));
            await check(page, '.dialog--drawer', `menu-player-many${named}`);
          });

          // Purposes 1, 2 and 4: the three dots on Your campaigns.
          test('the menu for account and device', async ({ page }) => {
            await page.goto('/layout.html?as=gm');
            await expect(page.getByRole('button', { name: MARCHES }).first()).toBeVisible();
            await page.getByRole('button', { name: 'Account and device options' }).click();
            await check(page, '.more-menu__panel', `device-menu${named}`);
            const panel = page.locator('.more-menu__panel');
            await deviceSection(page, panel, px);
            // The panel stands on a raised tile's ground, in both schemes.
            const ground = await panel.evaluate((el) => {
              const tile = el.parentElement!.appendChild(document.createElement('i'));
              tile.style.background = 'var(--tile-fill)';
              const color = getComputedStyle(tile).backgroundColor;
              tile.remove();
              return color;
            });
            await expect(panel).toHaveCSS('background-color', ground);
            await iconsAre(page, panel, '--accent');
            await expect(panel.getByText(/^Version /)).toHaveCSS('color', await token(page, '--muted'));
          });
        });
      }

      // Purposes 1, 2 and 4: a player who has made no character yet has no drawer: the ⋯ holds the campaign's rows.
      test("a player's menu with no character", async ({ page }) => {
        await openCampaign(page, '?as=new&creation=full', /The Fen Census/);
        await page.getByRole('button', { name: 'Account and device options' }).click();
        const menu = page.locator('.more-menu__panel, .more-sheet');
        await check(page, '.more-menu__panel, .more-sheet', 'menu-no-character');
        await deviceSection(page, menu, 20);
        await iconsAre(page, menu, '--accent');
      });

      // Purposes 1 and 4: the Scene's ⋯ keeps the color of what each row is about.
      test("the Scene's three dots", async ({ page }) => {
        await openCampaign(page, GM, MARCHES);
        await page.getByRole('button', { name: 'Time options' }).click();
        await check(page, '.more-menu__panel', 'scene-dots');
        for (const [row, name] of [
          ['Rest', '--sky-amber'],
          ['Grant XP', '--sky-plum'],
          ['Exploration', '--sky-coral'],
          ['End session', '--muted'],
        ] as const) {
          const symbol = page.locator('.more-menu__panel').getByRole('button', { name: new RegExp(`^${row}`) }).locator('.more-menu__symbol');
          await expect(symbol).toHaveCSS('color', await token(page, name));
        }
      });

      // Purposes 1 and 4: a pack's ⋯ in the library.
      test("the library's three dots", async ({ page }) => {
        await page.goto('/layout.html?as=gm&library=1');
        await page.getByRole('button', { name: 'Account and device options' }).click();
        // A row of the ⋯ menu, not a tab: the open-tab rule's name match is a false positive here.
        // eslint-disable-next-line tome/layout-open-tab
        await page.locator('.more-menu__panel').getByRole('button', { name: 'Rules library' }).click();
        await page.getByRole('button', { name: /^More for / }).first().click();
        await check(page, '.more-menu__panel', 'library-dots');
        await iconsAre(page, page.locator('.more-menu__panel'), '--accent');
      });

      // Purposes 1 and 4: a player's own ⋯, its icons in ink.
      test("a player's three dots", async ({ page }) => {
        await openCampaign(page, '?as=player&new=player&p1=1', ROAD);
        await openTab(page, 'Player');
        await page.getByRole('button', { name: 'Character options' }).click();
        await check(page, '.more-menu__panel', 'player-dots');
        await iconsAre(page, page.locator('.more-menu__panel'), '--ink');
      });
    });
  }
}
