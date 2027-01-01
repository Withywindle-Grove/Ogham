// The standard look on its pages, read from what the browser draws, not from class names (#2455; docs/design/look.md):
// the GM's Scene, a player's Scene, and the Player, Pack and Magic tabs, each with its menus, pop-ups and toasts. What it
// checks, in plain words:
//   * no word that can be seen has one of the app's older typefaces (EB Garamond, Atkinson);
//   * a section heading and a notice's title are red, and a heading's words reach 4.5 to 1 on their own ground;
//   * an icon has the colour of what it is about, the Purse's that of its coin's metal, and a coin of no metal is muted.
// Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { endButton, typeEndPlace } from './endExpedition.ts';
import { openTab } from './playerTabs.ts';

type Step = (page: Page) => Promise<unknown>;
interface View {
  name: string;
  at: string;
  campaign: RegExp;
  steps: Step[];
}

const tap = (name: string | RegExp): Step => (page) => page.getByRole('button', { name, exact: typeof name === 'string' }).first().click();
const row = (name: string): Step => (page) => page.locator('.more-menu__panel').getByRole('button', { name: new RegExp(`^${name}`) }).click();
const drawer: Step = (page) => page.locator('.top-row').getByRole('button', { name: 'Menu' }).first().click();
const tab = (name: string): Step => (page) => openTab(page, name);
const MENU = tap('Time options');
/** The GM's night, begun: the menu's Rest, a night's sleep. */
const night: Step = async (page) => {
  await MENU(page);
  await row('Rest')(page);
  await page.locator('.rest-length').filter({ hasText: 'Sleep' }).click();
  await page.locator('.dialog .button-primary').click();
  await expect(page.locator('.notice-tile__title')).toBeVisible();
};

const MARCHES = /The Drowned Marches/;
const CAUSEWAY = /The Weary Causeway/;
const ROAD = /The Storm Lantern Road/;
const GM = 'as=gm&placePage=spot&session=running&party=five';
const PLAYER = 'as=player&placePage=spot&session=running&caller=other&ways=1&daylight=1';
const TABS = 'as=player&new=player&p1=spells&reference=1&purse=1';
const gm = (name: string, ...steps: Step[]): View => ({ name: `the GM's Scene, ${name}`, at: GM, campaign: MARCHES, steps });
const player = (name: string, more: string, ...steps: Step[]): View => ({ name: `a player's Scene, ${name}`, at: `${PLAYER}${more}`, campaign: MARCHES, steps: [tab('Scene'), ...steps] });
const tabs = (name: string, ...steps: Step[]): View => ({ name, at: TABS, campaign: ROAD, steps });
const NIGHT: View = { name: "the GM's Scene, at night", at: 'as=gm&night=1', campaign: CAUSEWAY, steps: [night] };

const VIEWS: View[] = [
  gm('as it opens'),
  gm('its menu', MENU),
  gm('Advance time', MENU, row('Advance time')),
  gm('Timers', MENU, row('Timers')),
  gm('Split party', MENU, row('Split party')),
  gm('Hooks and rumours', MENU, row('Hooks and rumours')),
  gm('Exploration', MENU, row('Exploration')),
  gm('Grant XP', MENU, row('Grant XP')),
  gm('the toast of End expedition', MENU, row('End expedition'), (page) => typeEndPlace(page), (page) => endButton(page).click(), (page) => page.locator('.toast').waitFor()),
  gm('the drawer', drawer),
  { ...gm('a split party'), at: `${GM}&split=1` },
  { ...gm('Move on', tap('Move on')), at: `${GM}&ways=1` },
  NIGHT,
  player('as it opens', ''),
  player('Move on', '', tap('Move on')),
  player('a vote', '&vote=open'),
  player('a timer', '&timer=running'),
  { name: "a player's Scene, its notices", at: 'as=player&p1=1&levelUp=ready&notices=many', campaign: ROAD, steps: [tab('Scene'), (page) => page.locator('.notice-tile').first().waitFor()] },
  { name: "a player's Scene, a trap", at: 'as=player&p1=1&trapped=1', campaign: ROAD, steps: [tab('Scene'), (page) => page.locator('.notice-tile').first().waitFor()] },
  tabs('the Player tab'),
  tabs('the Player tab, Domain', tap('Domain')),
  tabs('the Player tab, the drawer', drawer),
  tabs('the Pack tab', tab('Pack')),
  tabs('the Pack tab, the Purse', tab('Pack'), tap(/^Purse/)),
  tabs('the Magic tab', tab('Magic')),
];

async function openView(page: Page, { at, campaign, steps }: View) {
  await page.goto(`/layout.html?${at}`);
  await page.getByRole('button', { name: campaign }).first().click();
  await expect(page.locator('.raised-tile').first()).toBeVisible();
  for (const step of steps) await step(page);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

/** The space from a box's top edge to its title's words, and from the words to its bottom edge. */
const spaces = (box: Locator, title: string) =>
  box.evaluate((el, of) => {
    const range = document.createRange();
    range.selectNodeContents(el.querySelector(of)!);
    const [edge, words] = [el.getBoundingClientRect(), range.getBoundingClientRect()];
    return [words.top - edge.top, edge.bottom - words.bottom];
  }, title);

/** Each word that can be seen and whose first typeface is one of the older pair, with the classes over it. */
const olderWords = (page: Page) =>
  page.evaluate(() => {
    const OLDER = /^"?(EB Garamond|Atkinson)/;
    const said: string[] = [];
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = words.nextNode(); node; node = words.nextNode()) {
      const over = node.parentElement!;
      if (!node.textContent!.trim() || !OLDER.test(getComputedStyle(over).fontFamily)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      // Words for a screen reader alone are cut to one pixel.
      if (box.width < 2 || box.height < 2 || over.closest('.visually-hidden') || !over.checkVisibility({ visibilityProperty: true })) continue;
      said.push(`${over.className}: ${node.textContent!.trim().slice(0, 40)}`);
    }
    for (const field of document.querySelectorAll('input, textarea, select')) {
      if (OLDER.test(getComputedStyle(field).fontFamily) && field.checkVisibility()) said.push(`${field.className} (a field)`);
    }
    return said;
  });

for (const width of [1180, 375]) {
  for (const view of VIEWS) {
    // Purpose: on a page in the standard look no word that can be seen is left in EB Garamond or Atkinson; on a phone
    // the tabs at the foot too.
    test(`${view.name}: no word in an older typeface at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await openView(page, view);
      expect(await olderWords(page)).toEqual([]);
    });
  }

  // Purpose: a pop-up that holds a title alone has the same space over it and under it; a phone's sheet keeps its 28 px at
  // the foot. A notice's title that wraps on a phone has 16 px over it, not 4 and not 28.
  test(`the space round a title, in a pop-up and in a notice, at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await openView(page, NIGHT);
    const [notice] = await spaces(page.locator('.notice-tile'), '.notice-tile__title');
    if (width === 375) expect(Math.abs(notice! - 16)).toBeLessThanOrEqual(2);
    else expect(notice).toBeGreaterThanOrEqual(16);
    await MENU(page);
    // A night holds the menu's Rest (#2466): the row is inactive, and its tap says why.
    await page.locator('.more-menu__panel').getByRole('button', { name: 'Rest', exact: true }).click({ force: true });
    const popUp = page.locator('.dialog');
    await expect(popUp.locator('.dialog__title')).toHaveText('End the night first.');
    const [over, under] = await spaces(popUp, '.dialog__title');
    expect(Math.abs(under! - (width === 375 ? 28 : over!))).toBeLessThanOrEqual(2);
  });
}

/** What a token's colour is on this page now, as the browser writes a computed colour. */
const token = (page: Page, name: string) =>
  page.evaluate((of) => {
    const probe = document.body.appendChild(document.createElement('i'));
    probe.style.color = `var(${of})`;
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, name);

const icon = (page: Page, word: string) => page.locator('.raised-tile', { has: page.getByText(word, { exact: true }) }).locator('.raised-tile__icon');

/** The contrast of an element's words on the nearest filled ground under them. */
const contrast = (at: Locator) =>
  at.evaluate((el) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const light = (colour: string) => {
      canvas.fillStyle = colour;
      canvas.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    let under: Element | null = el;
    while (under && /^(rgba\(0, 0, 0, 0\)|transparent)$/.test(getComputedStyle(under).backgroundColor)) under = under.parentElement;
    const [a, b] = [light(getComputedStyle(el).color), light(getComputedStyle(under ?? document.body).backgroundColor)].sort((x, y) => y - x);
    return (a! + 0.05) / (b! + 0.05);
  });

for (const scheme of ['light', 'dark'] as const) {
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });

    // Purpose: on the GM's Scene each tile's icon has the colour of what the tile is about, and a heading is red and
    // can be read on its card.
    test("the GM's tiles and headings have their colours", async ({ page }) => {
      await page.setViewportSize({ width: 1180, height: 820 });
      await openView(page, gm('', tap('Rules')));
      for (const [word, name] of [
        ['Encounter', '--sky-rose'],
        ['Region', '--sky-coral'],
        ['Adventure', '--info'],
        ['Next turn', '--sky-amber'],
      ] as const) {
        await expect(icon(page, word), word).toHaveCSS('color', await token(page, name));
      }
      const heading = page.locator('.section-heading, .place-page__heading, .headed-piece__heading').first();
      await expect(heading).toHaveCSS('color', await token(page, '--book-label'));
      expect(await contrast(heading)).toBeGreaterThanOrEqual(4.5);
    });

    // Purpose: a night's notice has a red title of 24 px and an amber moon, on a phone as on a tablet.
    for (const width of [1180, 375]) {
      test(`the night's notice has a red title and an amber moon at ${width} px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 820 });
        await openView(page, NIGHT);
        const title = page.locator('.notice-tile__title').first();
        await expect(title).toHaveCSS('color', await token(page, '--book-label'));
        await expect(title).toHaveCSS('font-size', '24px');
        expect(await contrast(title)).toBeGreaterThanOrEqual(4.5);
        await expect(page.locator('.notice-mark').first()).toHaveCSS('color', await token(page, '--sky-amber'));
      });
    }

    // Purpose: the Purse has the colour of the metal of the largest coin held, and is muted when that coin has none, on
    // the Pack tab and among the Player tab's small tiles alike.
    for (const [flag, name] of [
      ['1', '--coin-gold'],
      ['one', '--coin-silver'],
      ['copper', '--coin-copper'],
      ['four', '--coin-pale'],
      ['dull', '--muted'],
    ] as const) {
      test(`the Purse tile, ${name}`, async ({ page }) => {
        await page.setViewportSize({ width: 1180, height: 820 });
        await openView(page, { ...tabs('', tap('Domain')), at: TABS.replace('purse=1', `purse=${flag}`) });
        await expect(icon(page, 'Purse')).toHaveCSS('color', await token(page, name));
        await tab('Pack')(page);
        await expect(page.getByRole('button', { name: /^Purse:/ }).locator('.raised-tile__icon')).toHaveCSS('color', await token(page, name));
      });
    }
  });
}
