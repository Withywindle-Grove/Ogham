// Gear, its shop and Details in the standard look (#2400; page 106, frames 106-4a, 106-4b, 106-4c, approved 2026-12-28),
// in a real browser on the creation world (?as=new&creation=full). What it checks, in plain words:
//   * Gear: the load's tile stands right of the starting coin on a tablet and under it on a phone; the pick table, the
//     trinket and the shop stand three in a row, on a phone one under the other; two kits or more in two columns;
//   * the shop: the price is the button, every button in a group as wide as the widest; the groups in two columns; the
//     bar holds Back, the title and the menu, with no link to the campaign and no Log;
//   * Details: age, height and weight three in a row, the ⓘ right after "Body";
//   * the states 106 does not draw keep their words and controls (listed at each test);
//   * long names, Larger text and a price of three coins: no control under 44 px, no word cut, nothing past the side.
// It saves pictures in test-results/layout-screens. Every name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';
import { CLEAR, topIsEmpty } from './emptyTop.ts';
import { wrapProblems } from './wrapChecks.ts';

const VIEWS = [
  { width: 1180, height: 820, scheme: 'light' },
  { width: 1180, height: 820, scheme: 'dark' },
  { width: 820, height: 1180, scheme: 'light' },
  { width: 375, height: 812, scheme: 'light' },
  { width: 375, height: 812, scheme: 'dark' },
] as const;

const tap = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: true }).click();
const pick = (page: Page, name: string) => page.getByRole('checkbox', { name: `Pick ${name}`, exact: true }).click();
const h1 = (page: Page) => page.getByRole('heading', { level: 1 }).first();
const box = async (at: Locator) => (await at.boundingBox())!;
const coinTile = (page: Page) => page.getByRole('group', { name: 'Starting coin', exact: true });
const loadTile = (page: Page) => page.getByRole('group', { name: 'Load', exact: true });

/** Guided creation on Gear: a stone kin Reed Witch, named Tam. */
async function toGear(page: Page, kept: Record<string, string>, states = '') {
  await page.addInitScript((all) => Object.entries(all).forEach(([key, value]) => localStorage.setItem(`grimoire.${key}`, value)), kept);
  await page.goto(`/layout.html?as=new&creation=full${states && `&gear2400=${states}`}`);
  await page.getByRole('button', { name: /The Fen Census/ }).click();
  await tap(page, 'Create your character');
  await page.getByRole('button', { name: /^Guided/ }).click();
  await pick(page, 'Kindred, then calling');
  await tap(page, 'Next');
  for (const [name, value] of [['Lore', '13'], ['Wit', '10'], ['Grit', '13']] as const) await page.getByLabel(name, { exact: true }).fill(value);
  await tap(page, 'Next');
  await pick(page, 'Stone kin');
  await pick(page, 'Reed Witch');
  await expect(h1(page)).toHaveText('Patron');
  if (states === 'gifts') {
    await pick(page, 'The Drowned Lamp');
    await tap(page, 'Next');
  } else await tap(page, 'Decide later');
  await expect(h1(page)).toHaveText('Adjust scores');
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('Who they are');
  await page.getByLabel('Name', { exact: true }).fill('Tam');
  await pick(page, 'Reed');
  await tap(page, 'Next');
  await expect(h1(page)).toHaveText('First spells');
  await tap(page, 'Decide later');
  await expect(h1(page)).toHaveText('Gear');
  await page.evaluate(() => document.fonts.ready);
}

/** From Gear over the languages, the weapon skills and the kindred's background to Details. */
async function toDetails(page: Page) {
  await tap(page, 'Next');
  for (const [step, choice] of [['Languages', 'Reedspeak'], ['Weapon skills', 'Eel knife'], ['Stone kin backgrounds', '1–2: Causeway mason']] as const) {
    await expect(h1(page)).toHaveText(step);
    await pick(page, choice);
    await tap(page, 'Next');
  }
  await expect(h1(page)).toHaveText('Details');
}

async function checked(page: Page, name: string, fullPage = true) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.screenshot({ path: `test-results/layout-screens/${name}.png`, fullPage });
  expect(await wrapProblems(page)).toEqual([]);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await accessibilityProblems(page)).toEqual([]);
}

/** `b` stands 12 px right of `a` at the same height and width (a tablet), or 12 px under it (a phone). */
async function nextTo(a: Locator, b: Locator, wide: boolean) {
  const [one, two] = [await box(a), await box(b)];
  if (wide) {
    expect(two.x - (one.x + one.width)).toBeCloseTo(12, 0);
    expect([two.y, Math.round(two.height), Math.round(two.width)]).toEqual([one.y, Math.round(one.height), Math.round(one.width)]);
  } else {
    expect(two.x).toBe(one.x);
    expect(two.y - (one.y + one.height)).toBeCloseTo(12, 0);
  }
}

/** How many of these stand in the first row. */
const inFirstRow = (tiles: Locator) =>
  tiles.evaluateAll((els) => {
    const tops = els.map((el) => Math.round(el.getBoundingClientRect().top));
    return tops.filter((top) => top === tops[0]).length;
  });

/** Every price button of the one open group: one width, 44 px high at least, its words on one line. */
async function evenButtons(page: Page) {
  const buttons = await allOf(page.locator('.stock-row__buy'), { atLeast: 2 });
  const sizes = await Promise.all(buttons.map(box));
  expect(new Set(sizes.map((size) => Math.round(size.width))).size).toBe(1);
  for (const size of sizes) expect(Math.round(size.height)).toBe(44);
}

async function openShop(page: Page, group: RegExp) {
  await tap(page, 'Open The shop');
  await expect(h1(page)).toHaveText('Shop');
  await page.getByRole('button', { name: group }).click();
}

for (const { width, height, scheme } of VIEWS) {
  const wide = width > 600;
  // Purpose: the three pages as 106-4a, 106-4b and 106-4c draw them, each part measured.
  test(`Gear, the shop and Details at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme });
    // The price is the kit's button, until it is picked.
    const kit = page.getByRole('checkbox', { name: "Pick Witch's kit, 18 gp", exact: true });
    await expect(kit).toHaveText('18 gp');
    await expect(page.getByText(/Average/)).toHaveCount(0);
    await nextTo(coinTile(page), loadTile(page), wide);
    // The coin's name beside the − and + pill: ink and bold (std-20, #2501), as the number is.
    const word = await page.locator('.gear-coin__unit').evaluate((el) => {
      const css = getComputedStyle(el);
      const ink = getComputedStyle(document.querySelector('.gear-coin input')!).color;
      return { ink: css.color === ink, bold: Number(css.fontWeight) >= 700, size: css.fontSize };
    });
    expect(word).toEqual({ ink: true, bold: true, size: '16px' });
    await checked(page, `106-4a-gear-untouched-${width}-${scheme}`);
    await kit.click();
    await expect(page.locator('.gear-coin .average-stepper__line')).toHaveText('18 gp spent: 82 gp left');
    await expect(page.locator('.gear-tally__last')).toHaveText("Last taken: Witch's kit");
    await nextTo(coinTile(page), loadTile(page), wide);
    const things = page.locator('.detail-tiles > .detail-row');
    await expect(things).toHaveCount(3);
    // Three where each has room for its words beside Open; a tablet held upright has two in a row.
    expect(await inFirstRow(things)).toBe(width === 1180 ? 3 : wide ? 2 : 1);
    if (width === 1180) {
      await nextTo(things.nth(1), things.nth(2), true);
      // Their names start at one height: the shop's has no line under it, and one made long takes two lines (#2402).
      const nameTops = () =>
        things.evaluateAll((els) =>
          els.map((el) => {
            const range = document.createRange();
            range.selectNodeContents(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!);
            return Math.round(range.getClientRects()[0]!.top);
          }),
        );
      expect(new Set(await nameTops()).size).toBe(1);
      const name = things.first().locator('.detail-row__label');
      const was = await name.evaluate((el) => {
        const words = el.firstChild!.textContent;
        el.firstChild!.textContent = 'Odds and ends from the lower causeway stalls: pick up to 2';
        return words;
      });
      expect(new Set(await nameTops()).size).toBe(1);
      await name.evaluate((el, words) => (el.firstChild!.textContent = words), was);
    }
    await checked(page, `106-4a-gear-${width}-${scheme}`);

    await openShop(page, /^Weapons/);
    await evenButtons(page);
    const groups = page.locator('.shop-group');
    const [first, second] = [await box(groups.first()), await box(page.locator('.shop-groups__column').nth(1))];
    if (wide) expect([second.y, Math.round(second.width)]).toEqual([first.y, Math.round(first.width)]);
    else expect(second.y).toBeGreaterThan(first.y + first.height);
    // One bar: the app's own row, with the campaign's link and the Log, is not there.
    await expect(page.locator('header:visible')).toHaveCount(1);
    await expect(page.locator('header:visible').getByRole('button')).toHaveCount(2);
    await checked(page, `106-4b-shop-${width}-${scheme}`);
    await tap(page, 'Back to Gear');

    await toDetails(page);
    const body = page.locator('.physical-row');
    await expect(body).toHaveCount(3);
    expect(await inFirstRow(body)).toBe(width === 1180 ? 3 : wide ? 2 : 1);
    await expect(page.getByText(/Average/)).toHaveCount(0);
    // The ⓘ stands right after the word it explains, 8 px from it.
    const gap = await page.getByRole('heading', { name: /^Body/ }).evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!);
      return el.parentElement!.querySelector('button svg, button .info-glyph, button')!.getBoundingClientRect().left - range.getBoundingClientRect().right;
    });
    expect(gap).toBeLessThanOrEqual(16);
    await checked(page, `106-4c-details-${width}-${scheme}`);
  });
}

for (const { width, height, scheme } of VIEWS.filter((v) => v.width !== 820)) {
  const wide = width > 600;
  // Purpose: things bought keep their list with Put back; the coin over what is spent and one the dice can't make keep
  // their words; the count form shows the price of them all; the pick table's sheet has a tick on Take these.
  test(`things bought, the count, the pick table and a refused coin at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme });
    await pick(page, "Witch's kit, 18 gp");
    await openShop(page, /^Adventuring gear/);
    await tap(page, 'Buy Dry rations, 1 gp');
    await tap(page, 'More how many');
    await expect(page.getByRole('button', { name: 'Buy 2 Dry rations, 2 gp', exact: true })).toHaveText('2 gp');
    await checked(page, `106-nd-count-${width}-${scheme}`);
    await tap(page, 'Buy 2 Dry rations, 2 gp');
    // Two taps close together are one buy (#1986).
    await page.waitForTimeout(450);
    await tap(page, 'Buy Storm lantern, 8 gp');
    await expect(page.locator('.gear-tally__money')).toHaveText('72 gp to spend');
    await tap(page, 'Done shopping');
    await expect(page.locator('.starting-gear__line')).toHaveCount(2);
    await expect(page.getByRole('button', { name: /^Put back/ })).toHaveCount(2);
    await checked(page, `106-nd-bought-${width}-${scheme}`);

    await page.getByRole('button', { name: /^Open Odds and ends/ }).click();
    const sheet = page.getByRole('dialog', { name: /^Odds and ends/ });
    await sheet.getByRole('radio').or(sheet.getByRole('checkbox')).first().click();
    const take = sheet.getByRole('button', { name: 'Take these', exact: true });
    await expect(take.locator('svg')).toHaveCount(1);
    await checked(page, `106-4a-odds-sheet-${width}-${scheme}`);
    await take.click();

    const coin = page.getByRole('textbox', { name: 'Starting coin' });
    await coin.fill('20');
    await expect(coinTile(page)).toContainText('20 rolled, 28 gp spent: 8 gp over.');
    await checked(page, `106-nd-over-${width}-${scheme}`);
    await coin.fill('500');
    await expect(coinTile(page)).toContainText('Roll again, or send it and the GM decides.');
    await checked(page, `106-nd-coin-outside-${width}-${scheme}`);
  });

  // Purpose (std-18, #2401): the pop-up of a kit and of a thing in the shop has the coins and the sum on its button, and
  // the sum nowhere else; a free kit's keeps "Pick" and "Free"; a kit already taken has its cost back in words.
  test(`the price on a pop-up's button at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme }, 'kits');
    const priced = async (name: string, price: string) => {
      const sheet = page.getByRole('dialog', { name, exact: true });
      const button = sheet.getByRole('button', { name: `Pick ${name}, ${price}`, exact: true });
      await expect(button).toHaveText(price);
      await expect(button.locator('svg')).toHaveCount(1);
      // The pop-up's one button fills its row, 56 px high (std-6, #2402).
      const [at, card] = [await box(button), await box(sheet)];
      expect(at.height).toBeCloseTo(56, 0);
      const sides = await sheet.evaluate((el) => [parseFloat(getComputedStyle(el).paddingLeft), parseFloat(getComputedStyle(el).paddingRight)]);
      expect(at.x - card.x).toBeCloseTo(sides[0]!, 0);
      expect(card.x + card.width - at.x - at.width).toBeCloseTo(sides[1]!, 0);
      expect((await sheet.innerText()).split(price)).toHaveLength(2);
      await expect(sheet.getByText('Cost', { exact: true })).toHaveCount(0);
      return { sheet, button };
    };
    await page.getByRole('button', { name: /^Witch's kit/ }).click();
    const kit = await priced("Witch's kit", '18 gp');
    await checked(page, `106-nd-kit-entry-${width}-${scheme}`, false);
    await kit.button.click();
    await expect(page.getByRole('checkbox', { name: /^Pick Witch's kit/ })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: /^Witch's kit/ }).click();
    await expect(kit.sheet).toContainText(/Cost\s*18 gp/);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: /^Gleaner's bundle/ }).click();
    const free = page.getByRole('dialog', { name: "Gleaner's bundle" });
    await expect(free.getByRole('button', { name: "Pick Gleaner's bundle", exact: true })).toHaveText('Pick');
    await expect(free).toContainText(/Cost\s*Free/);
    await page.keyboard.press('Escape');

    await openShop(page, /^Adventuring gear/);
    // While the list scrolls, the search and the coin stay at the top on the page's own ground: the list starts 12 px
    // under the coin's line, and nothing of it is drawn beside them or under them (#2402). They stop under the window's
    // empty top, where nothing shows (#2161).
    await page.evaluate(() => window.scrollTo(0, 260));
    const pinned = page.locator('.add-item__search');
    const [bar, coins] = [await box(pinned), await box(page.locator('.gear-tally__money'))];
    expect(bar.y).toBeCloseTo(CLEAR, 0);
    expect(await topIsEmpty(page)).toBe(true);
    expect(bar.y + bar.height - coins.y - coins.height).toBeGreaterThanOrEqual(11.5);
    const over = await pinned.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const down = Array.from({ length: Math.floor(r.height / 4) }, (_, i) => r.top + 2 + i * 4);
      return {
        ground: getComputedStyle(el).backgroundColor === getComputedStyle(document.body).backgroundColor,
        seen: down.every((y) => [r.left + 1, r.left + r.width / 2, r.right - 1].every((x) => el.contains(document.elementFromPoint(x, y)))),
      };
    });
    expect(over).toEqual({ ground: true, seen: true });
    await checked(page, `2402-shop-scrolled-${width}-${scheme}`, false);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole('button', { name: 'Storm lantern', exact: true }).click();
    const lantern = await priced('Storm lantern', '8 gp');
    await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
    await checked(page, `106-nd-shop-entry-${width}-${scheme}`, false);
    await lantern.button.click();
    await expect(page.locator('.gear-tally__money')).toHaveText('74 gp to spend');
  });

  // Purpose: four kits stand in two columns on a tablet, a free one keeps "Pick", a price of three figures and a long
  // name hold, and the four buttons have one width; what is given is Yours already in its fold, with no shop.
  test(`four kits, and Yours already, at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme }, 'kits,given');
    const kits = page.locator('.gear-kits > .gear-kit');
    // The market's own bundle is the fourth: it is offered while the market is off.
    await expect(kits).toHaveCount(4);
    expect(await inFirstRow(kits)).toBe(wide ? 2 : 1);
    await expect(page.getByRole('checkbox', { name: "Pick Gleaner's bundle", exact: true })).toHaveText('Pick');
    await expect(page.getByRole('checkbox', { name: /^Pick Kit of the Night Ferry.*, 999 gp$/ })).toHaveText('999 gp');
    const buttons = await kits.getByRole('checkbox').evaluateAll((all) => all.map((one) => Math.round(one.getBoundingClientRect().width)));
    expect(buttons).toHaveLength(4);
    expect(new Set(buttons).size).toBe(1);
    await page.getByText('Given to every character').click();
    await expect(page.getByRole('group', { name: 'Yours already' }).locator('.pick-row--given')).toHaveCount(2);
    await expect(page.getByRole('button', { name: 'Open The shop' })).toHaveCount(0);
    await checked(page, `106-nd-kits-given-${width}-${scheme}`);
  });

  // Purpose: a kit that needs the GM's approval stays in its fold with its words.
  test(`a kit for the GM to approve at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme }, 'approval');
    await page.getByText(/needs? the GM's approval/).first().click();
    await expect(page.getByRole('checkbox', { name: "Pick Witch's kit, 18 gp", exact: true })).toBeVisible();
    await checked(page, `106-nd-approval-${width}-${scheme}`);
  });

  // Purpose: with no coin to roll there is no coin tile, and what is spent stands in the load's tile.
  test(`no coin to roll at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme }, 'nocoin');
    await expect(coinTile(page)).toHaveCount(0);
    await expect(loadTile(page)).toContainText('Spent: 0 gp');
    await checked(page, `106-nd-no-coin-${width}-${scheme}`);
  });

  // Purpose: with no load rule the starting coin takes the whole row, until Undo last needs its tile; the coin that a
  // pick brings is said in the coin's tile.
  test(`no load rule, and coin from a pick, at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme }, 'noload,money');
    await expect(loadTile(page)).toHaveCount(0);
    expect(Math.round((await box(coinTile(page))).width)).toBe(Math.round((await box(page.locator('.gear-pair'))).width));
    await checked(page, `106-nd-no-load-${width}-${scheme}`);
    await toDetails(page);
    for (const step of ['Stone kin backgrounds', 'Weapon skills', 'Languages', 'Gear']) {
      await tap(page, 'Back to the step before');
      await expect(h1(page)).toHaveText(step);
    }
    await expect(coinTile(page)).toContainText('Your picks add 15 gp.');
    await checked(page, `106-nd-picks-add-${width}-${scheme}`);
  });
}

for (const { width, height, scheme } of VIEWS.filter((v) => v.width !== 820 && v.scheme === 'light')) {
  // Purpose: what the kindred and the patron give stands in folds of its own, a thing the setting lacks said with the
  // sign; a rolled trinket's tile names it with Change; a thing whose armour is asked asks it in the count form; an age
  // that is dice in words keeps its box to type in, in a tile like the others.
  test(`gifts, a trinket, a base armour and an age in words at ${width} (${scheme})`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme }, 'gifts');
    await page.getByText('From your kindred', { exact: true }).click();
    await page.getByText('From The Drowned Lamp', { exact: true }).click();
    await expect(page.getByRole('group', { name: 'Yours already' }).locator('.warning-line')).toHaveCount(1);
    await tap(page, /^Open Trinket/);
    const sheet = page.getByRole('dialog', { name: 'Trinket' });
    await sheet.getByRole('radio').nth(2).click();
    await tap(page, 'Take it');
    await expect(page.getByRole('button', { name: /^Trinket.*Change$/ })).toBeVisible();
    await checked(page, `106-nd-gifts-${width}-${scheme}`);
    await openShop(page, /^Armour/);
    await tap(page, 'Buy Waxed coat, 10 gp');
    await expect(page.getByText('Which base armour? (or choose later from AC)')).toBeVisible();
    await checked(page, `106-nd-count-armour-${width}-${scheme}`);
    await tap(page, 'Back to the list');
    await tap(page, 'Back to Gear');
    await toDetails(page);
    await expect(page.getByLabel('Age', { exact: true })).toHaveValue('');
    // The typed age's tile has 12 px over its name. Alone in its row (a phone) it has 12 px under its dice line too.
    const typed = page.locator('.physical-row', { has: page.getByLabel('Age', { exact: true }) });
    const [tile, name, dice] = [await box(typed), await box(typed.locator('label')), await box(typed.locator('p'))];
    expect(name.y - tile.y).toBeLessThanOrEqual(14);
    if (width === 375) expect(tile.y + tile.height - (dice.y + dice.height)).toBeLessThanOrEqual(14);
    await checked(page, `106-nd-age-in-words-${width}-${scheme}`);
  });
}

// Purpose (#2674): what the class gives stands under Yours already, and one of several is a tile that opens "Choose one":
// a pick there is what the tile then names; with a long name and Larger text nothing is cut and no control is under 44 px.
for (const { width, height, scheme, states, textSize } of [
  { width: 1180, height: 820, scheme: 'light', states: 'ofclass', textSize: 'standard' },
  { width: 375, height: 812, scheme: 'dark', states: 'ofclasslong', textSize: 'larger' },
] as const) {
  test(`the class's own things at ${width} px, ${scheme}, ${states}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await toGear(page, { theme: scheme, ...(textSize === 'larger' ? { textSize } : {}) }, states);
    await page.getByText('From your class', { exact: true }).click();
    await expect(page.getByRole('group', { name: 'Yours already' }).getByText('Reed whistle', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^Choose one: .*Eel hooks\. Change$/ }).click();
    const sheet = page.getByRole('dialog', { name: 'Reed Witch' });
    await sheet.getByRole('checkbox').last().click();
    await checked(page, `2674-choose-one-${width}-${scheme}`, false);
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(page.getByRole('button', { name: states === 'ofclass' ? /: Bog sling\. Change$/ : /: Coat of the Night Ferry .*\. Change$/ })).toBeVisible();
    await checked(page, `2674-class-gives-${width}-${scheme}`);
  });
}

// Purpose (#2111): a kit rolled again that the coin no longer covers says so and that it was put back, in one message.
for (const width of [1180, 375]) {
  test(`a kit rolled again that is too dear at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 820 });
    await toGear(page, { theme: 'light' }, 'rolled');
    const coin = page.getByRole('textbox', { name: 'Starting coin' });
    await coin.fill('100');
    await page.getByRole('checkbox', { name: /^Pick Witch's kit/ }).click();
    await page.getByRole('radio', { name: /^1–3/ }).click();
    await tap(page, 'Done');
    await expect(page.getByRole('button', { name: "Change Witch's kit" })).toBeVisible();
    await coin.fill('10');
    await tap(page, "Change Witch's kit");
    await tap(page, 'Change Armour');
    await page.getByRole('radio', { name: /^4–6/ }).click();
    await tap(page, 'Done');
    await expect(page.getByText('10 gp short. The kit was put back. Pick it again.')).toBeVisible();
    await checked(page, `2111-kit-put-back-${width}`, false);
  });
}

// Purpose: long names and Larger text cut no word and take no control under 44 px, on Gear, in the shop with a price of
// three coins, in the count form and on Details.
for (const width of [1180, 820, 375]) {
  test(`long names, Larger text and three coins at ${width}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height: 820 });
    await toGear(page, { textSize: 'larger' }, 'kits,coins');
    await page.getByRole('textbox', { name: 'Starting coin' }).fill('99999');
    await page.getByRole('checkbox', { name: /^Pick Kit of the Night Ferry/ }).click();
    await expect(page.locator('.gear-tally__last')).toContainText('Night Ferry');
    await checked(page, `106-4a-long-${width}`);
    await openShop(page, /^Adventuring gear/);
    const dear = page.getByRole('button', { name: 'Buy Storm lantern, 12 gp 5 sp 3 cp', exact: true });
    await expect(dear).toHaveText('12 gp 5 sp 3 cp');
    expect(await dear.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.locator('.stock-row__name').first().evaluate((el) => (el.textContent = 'Eel knife of the Seventh Sluice-Gate, tarred twice'));
    await checked(page, `106-4b-long-${width}`);
    await tap(page, 'Buy Dry rations, 1 gp');
    await checked(page, `106-nd-count-long-${width}`);
    await tap(page, 'Back to the list');
    await tap(page, 'Back to Gear');
    await toDetails(page);
    await page.locator('.detail-row__label').first().evaluate((el) => (el.textContent = 'Marks of the seven drowned causeways'));
    await checked(page, `106-4c-long-${width}`);
  });
}

// Purpose: at the plain text size on a phone, a price of three coins fits its button on one line.
test('"12 gp 5 sp 3 cp" fits its button at 375', async ({ page }) => {
  test.slow();
  await page.setViewportSize({ width: 375, height: 812 });
  await toGear(page, { theme: 'light' }, 'coins');
  await openShop(page, /^Adventuring gear/);
  const dear = page.getByRole('button', { name: 'Buy Storm lantern, 12 gp 5 sp 3 cp', exact: true });
  expect(await dear.evaluate((el) => [el.scrollWidth <= el.clientWidth, el.getBoundingClientRect().height])).toEqual([true, 44]);
  await evenButtons(page);
  await checked(page, '106-nd-three-coins-375-light');
});
