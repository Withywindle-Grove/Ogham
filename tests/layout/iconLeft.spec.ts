// A button's icon stands left of its word, everywhere the stacked button is used (#1130; Francis, sitting C of the look
// of the app, 11 Dec 2026: "general rule, move button icons to the left of the text"; the button group's shape, frame
// 79-4 G2, approved 2026-12-09). In a real browser, at 1180 and 375 px, in light and dark. Purposes, in plain words:
//   * every stacked button on these screens draws its icon at the left of its word, the icon level with the word, the
//     word on one line (unless its row's own rule lets it wrap, as Campaign Rules on its tile), the button still a
//     44 px tap and 88 px wide at least, nothing cut, nothing scrolling sideways: the gallery's stacked buttons, a
//     sheet's foot and the At hand rows' actions; the shop's Buy on creation's Gear step; the players' place card
//     (Knowledge, Area Rules, Campaign Rules) and Split party on their Scene; the Player tab's At hand (Attack, Refill,
//     Wield, Quiver, Grip, Use) and a burnt-out light's Light another;
//   * each screen saves its picture as test-results/layout-screens/icon-left-<screen>-<width>-<scheme>.png, to set
//     beside the same picture drawn before the change.
// The review of #1130 (fix round 1) adds, in plain words:
//   * a burnt-out light's Refill and Light another each lie wholly inside the light's tile, never cut by it (I1);
//   * the lit light's Use, on the light's own tile, keeps the part's 88 px, while At hand's own rows take 110 px (I2);
//   * the screens with stacked buttons in a fixed-width place carry the icon left, nothing cut, nothing sideways: the
//     GM's encounter card (Reveal, Again, Done; and Revealed), Make camp's sheet, the picture pop-up's foot, the
//     reminder card's answers, the purse's accent that wraps, Move on's Cancel and the hoard's sheet (I3);
//   * Start downtime · Not yet, as the list, are each the row's width (nit 1).
// The second review of #1130 (fix round 2) adds, in plain words:
//   * widened from a phone to a tablet, Start downtime · Not yet stand side by side again (nit 4);
//   * at the Larger text, at 1180 and 1024 px, the GM's encounter card's answers (Reveal or Revealed, Again, Done)
//     keep each word and icon whole, on one row where they fit, else as the button group's list (nit 1).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { departStart } from './depart.ts';
import { expectTab, openTab } from './playerTabs.ts';
import { allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

type Fact = { words: string; iconRight: number; iconWidth: number; wordLeft: number; iconMid: number; wordTop: number; wordBottom: number; lines: number; width: number; height: number; cut: boolean; mayWrap: boolean };

/** Every visible stacked button inside `scope`, measured: where its icon and word stand, its lines and its size. */
async function measure(scope: Locator): Promise<Fact[]> {
  return scope.evaluateAll((roots) =>
    roots.flatMap((root) =>
      [...root.querySelectorAll<HTMLElement>('.stacked-button')]
        .filter((b) => b.getClientRects().length > 0 && getComputedStyle(b).visibility !== 'hidden')
        .map((b) => {
          const icon = b.querySelector('svg')!.getBoundingClientRect();
          const span = b.querySelector('span')!;
          const word = span.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(span);
          const box = b.getBoundingClientRect();
          return {
            words: span.textContent ?? '',
            iconRight: icon.right,
            iconWidth: icon.width,
            wordLeft: word.left,
            iconMid: (icon.top + icon.bottom) / 2,
            wordTop: word.top,
            wordBottom: word.bottom,
            lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size,
            width: box.width,
            height: box.height,
            cut: span.scrollWidth > span.clientWidth + 0.5 || word.right > box.right + 0.5,
            // A row's own exception lets its words wrap (stk-2; Campaign Rules on its tile, the purse's accent).
            mayWrap: getComputedStyle(b).whiteSpace !== 'nowrap',
          };
        }),
    ),
  );
}

/** Each stacked button in `scope`: icon left of its word, level with it, one line, 44 by 88 px at least, never cut. */
async function expectIconLeft(scope: Locator, atLeast: number) {
  const facts = await measure(scope);
  expect(facts.length, 'stacked buttons found').toBeGreaterThanOrEqual(atLeast);
  for (const f of facts) {
    expect(f.iconRight, `"${f.words}": the icon at the left of the word`).toBeLessThanOrEqual(f.wordLeft + 0.5);
    // A squeezed row shrinks the icon before it cuts the word (the review of #1130, nit 5: Revealed's eye a dot).
    expect(f.iconWidth, `"${f.words}": the icon at its own size, not squeezed`).toBeGreaterThanOrEqual(16);
    expect(f.iconMid, `"${f.words}": the icon level with the word`).toBeGreaterThanOrEqual(f.wordTop - 0.5);
    expect(f.iconMid, `"${f.words}": the icon level with the word`).toBeLessThanOrEqual(f.wordBottom + 0.5);
    if (!f.mayWrap) expect(f.lines, `"${f.words}" on one line`).toBe(1);
    expect(f.cut, `"${f.words}" not cut`).toBe(false);
    expect(f.height, `"${f.words}" a 44 px tap`).toBeGreaterThanOrEqual(44 - 0.5);
    expect(f.width, `"${f.words}" 88 px wide at least`).toBeGreaterThanOrEqual(88 - 0.5);
  }
}

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const ending = document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity);
    await Promise.all(ending.map((a) => a.finished.catch(() => undefined)));
  });
}

async function noSideways(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
}

const shotPath = (screen: string, width: number, scheme: string) => `test-results/layout-screens/icon-left-${screen}-${width}-${scheme}.png`;

/** The harbour with an encounter run waiting; opens the "!" (#1334) and gives the encounter's card in its pop-up. */
async function openEncounterCard(page: Page) {
  await page.goto('/layout.html?as=gm&placePage=spot&session=running&encounter=after');
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await page.getByRole('button', { name: /^Urgent, \d+ waiting$/ }).click();
  return page.getByRole('dialog', { name: 'Urgent' }).locator('.waiting-encounter');
}

/** Guided creation in The Fen Muster to the Gear step (as tests/layout/creationAuditGear.spec.ts does). */
async function toGear(page: Page) {
  await page.getByRole('button', { name: /The Fen Muster/ }).click();
  await page.getByRole('button', { name: 'Create your character' }).click();
  await page.getByRole('button', { name: /^Guided/ }).click();
  const h1 = () => page.getByRole('heading', { level: 1 }).first();
  const pick = async (name: string) => {
    const title = await h1().textContent();
    await page.getByRole('checkbox', { name: `Pick ${name}` }).click();
    await page.waitForTimeout(150);
    if ((await h1().textContent()) === title) await page.getByRole('button', { name: 'Next', exact: true }).click();
  };
  await expect(h1()).toHaveText(/^Scores/);
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await pick('Bog folk');
  await pick('Lantern Warden');
  if ((await h1().textContent()) === 'Adjust scores') await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1()).toHaveText('Who they are');
  await page.getByLabel('Name').first().fill('Tam');
  await page.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(h1()).toHaveText(/^Gear/);
}

for (const scheme of ['light', 'dark'] as const) {
  for (const size of SIZES) {
    test.describe(`the icon left of the word (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme });

      // Purpose: the gallery's stacked buttons, a sheet's foot and At hand's actions carry the icon left of the word.
      test('the gallery: the stacked button, a sheet’s foot, At hand’s actions', async ({ page }) => {
        await page.goto(`/gallery.html?theme=${scheme}`);
        await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const sections = { 'gallery-stacked': '#stacked-button', 'gallery-sheet-foot': '#sheet-foot', 'gallery-at-hand': '#at-hand-actions' } as const;
        for (const [screen, id] of Object.entries(sections)) await page.locator(id).screenshot({ path: shotPath(screen, size.width, scheme) });
        await expectIconLeft(page.locator('#stacked-button'), 5);
        await expectIconLeft(page.locator('#sheet-foot'), 6);
        await expectIconLeft(page.locator('#at-hand-actions'), 4);
        await noSideways(page);
      });

      // Purpose: the shop's Buy, on creation's Gear step, carries its coins left of "Buy".
      test('the shop’s Buy', async ({ page }) => {
        await page.goto('/layout.html?as=new&gear=1');
        await toGear(page);
        await page.getByRole('button', { name: 'Open The shop' }).click();
        await page.getByLabel('Search items').fill('Bog');
        await expect(page.getByRole('button', { name: /^Buy / }).first()).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('shop-buy', size.width, scheme) });
        await expectIconLeft(page.locator('.stock-row').first(), 1);
        await expectIconLeft(page.locator('body'), 2);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: on the players' Scene, Knowledge, Area Rules, Campaign Rules and Split party carry the icon left.
      test('the players’ place card and Split party', async ({ page }) => {
        await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
        await page.goto('/layout.html?as=player&placePage=spot&session=running&ways=1&picture=1&shared=2');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await openTab(page, 'Scene');
        for (const name of ['Area Rules', 'Split party']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('players-scene', size.width, scheme), fullPage: true });
        await expectIconLeft(page.locator('body'), 4);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: the Player tab's At hand buttons (Attack, Refill, Wield, Quiver, Grip, Use) carry the icon left.
      test('the Player tab’s At hand', async ({ page }) => {
        await page.goto('/layout.html?as=player&p1=modes');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.getByRole('region', { name: 'At hand' })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Wield Heron bow' })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('player-at-hand', size.width, scheme), fullPage: true });
        await expectIconLeft(page.locator('body'), 6);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose: a burnt-out light's Light another (the light's own tile) carries the icon left, beside Refill.
      test('the Player tab’s burnt-out light', async ({ page }) => {
        await page.goto('/layout.html?as=player&p1=burnt');
        await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
        await expect(page.getByRole('button', { name: /^Light another/ })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('player-burnt-light', size.width, scheme), fullPage: true });
        await page.locator('.light-block').first().screenshot({ path: shotPath('burnt-light-tile', size.width, scheme) });
        // I1: each of the light's buttons lies wholly inside the light's tile (a tile's clip would hide the cut from the
        // word's own check).
        const inTile = await page.locator('.player-tiles__light .light-block .stacked-button').evaluateAll((els) =>
          els.map((el) => {
            const b = el.getBoundingClientRect();
            const t = el.closest('.player-tiles__light')!.getBoundingClientRect();
            return { words: el.textContent, inside: b.left >= t.left - 0.5 && b.right <= t.right + 0.5 && b.top >= t.top - 0.5 && b.bottom <= t.bottom + 0.5 };
          }),
        );
        expect(inTile.map((b) => b.words)).toEqual(['Refill', 'Light another']);
        for (const b of inTile) expect(b.inside, `"${b.words}" inside the light's tile`).toBe(true);
        await expectIconLeft(page.locator('body'), 5);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (la-4's fallback): Start downtime and Not yet stand side by side at their words' width where they fit,
      // and at the Larger text on a phone, where the pair no longer fits beside its icons, the group becomes the list,
      // Start downtime first, each button the row's width, and nothing scrolls sideways.
      test('Start downtime · Not yet: a row where it fits, the list where it doesn’t', async ({ page }) => {
        await page.goto(`/gallery.html?theme=${scheme}&size=larger`);
        await expect(page.getByRole('heading', { name: 'Component gallery' })).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const group = page.locator('.staying-a-while__group');
        await group.scrollIntoViewIfNeeded();
        await group.locator('xpath=..').screenshot({ path: shotPath('staying-a-while-larger', size.width, scheme) });
        const [start, notYet] = [group.getByRole('button', { name: 'Start downtime' }), group.getByRole('button', { name: 'Not yet' })];
        const [a, b] = [(await start.boundingBox())!, (await notYet.boundingBox())!];
        if (size.width < 600) {
          await expect(group).toHaveClass(/button-group--list/);
          expect(b.y).toBeGreaterThanOrEqual(a.y + a.height - 0.5);
          expect(Math.abs(a.width - b.width)).toBeLessThanOrEqual(1);
          // Nit 1 of the review: the list is the row's width, so each button is too.
          const row = await group.evaluate((el) => {
            const host = el.parentElement!;
            const style = getComputedStyle(host);
            return host.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
          });
          expect(Math.abs(a.width - row)).toBeLessThanOrEqual(1);
          // Nit 4 of the second review: the list is not kept once there is room again. Widened to a tablet's width,
          // the same group, at the same Larger text, stands back side by side.
          await page.setViewportSize({ width: 1180, height: 820 });
          await expect(group).not.toHaveClass(/button-group--list/);
          await group.scrollIntoViewIfNeeded();
          const [wa, wb] = [(await start.boundingBox())!, (await notYet.boundingBox())!];
          expect(Math.abs(wa.y - wb.y), 'Start downtime and Not yet on one row once widened').toBeLessThanOrEqual(0.5);
          expect(wb.x).toBeGreaterThan(wa.x + wa.width);
        } else {
          await expect(group).not.toHaveClass(/button-group--list/);
          expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(0.5);
          expect(b.x).toBeGreaterThan(a.x + a.width);
        }
        await expectIconLeft(group, 2);
        await noSideways(page);
      });

      // Purpose (I2): the lit light's Use, beside its ring on the light's own tile, keeps the part's 88 px (two taps),
      // a long name too; the 110 px is At hand's own rows' alone.
      for (const p1 of ['lituse', 'lituselong'] as const) {
        test(`the lit light’s Use keeps 88 px (${p1})`, async ({ page }) => {
          await page.goto(`/layout.html?as=player&p1=${p1}`);
          await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
          const use = page.locator('.light-block .pack__use.stacked-button').first();
          await expect(use).toBeVisible();
          await settle(page);
          await page.screenshot({ path: shotPath(p1, size.width, scheme), fullPage: true });
          expect(await use.evaluate((el) => getComputedStyle(el).minInlineSize)).toBe('88px');
          const rows = page.locator('.pack__item .pack__use.stacked-button');
          // At hand may hold no other row with an action here; any that is there takes the 110 px.
          for (const row of await allOf(rows, { atLeast: 0 })) expect(await row.evaluate((el) => getComputedStyle(el).minInlineSize)).toBe('110px');
          await expectIconLeft(page.locator('.light-block').first(), 1);
          await noSideways(page);
          expect(await layoutProblems(page)).toEqual([]);
        });
      }

      // Purpose (I3, nit 5): the GM's encounter card, Reveal, Again and Done in one row on a tablet (one under another on
      // a phone), then Revealed in Reveal's place, each icon whole and left of its word and nothing cut, at 375 px too.
      test('the GM’s encounter card: Reveal, Again, Done, then Revealed', async ({ page }) => {
        // The card waits behind the "!" (notices-for-the-gm, #1334); the phone's "!" comes with #1336.
        test.skip(size.width < 600, 'the phone\'s "!" comes with #1336');
        const card = await openEncounterCard(page);
        await expect(card.getByRole('button', { name: 'Done' })).toBeVisible();
        await settle(page);
        if (size.width === 375) await page.setViewportSize({ width: size.width, height: 1600 });
        await card.screenshot({ path: shotPath('encounter-reveal', size.width, scheme) });
        await expectIconLeft(card, 1);
        await card.getByRole('button', { name: 'Reveal' }).click();
        await page.getByRole('dialog', { name: /Reveal to players$/ }).getByRole('button', { name: 'Show players' }).click();
        await expect(card.getByRole('button', { name: /^Revealed/ })).toBeVisible();
        await settle(page);
        await card.screenshot({ path: shotPath('encounter-revealed', size.width, scheme) });
        await expectIconLeft(card, 1);
        // The whole row (Again and Done are plain buttons with their icons, not stacked ones): one row, each word whole
        // and at the right of its icon.
        const row = await card.locator('.waiting-encounter__answers > button').evaluateAll((els) =>
          els.map((el) => {
            const icon = el.querySelector('svg')?.getBoundingClientRect();
            // The word's own text, in a span or straight in the button.
            const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
            const text = walker.nextNode();
            const range = document.createRange();
            if (text) range.selectNodeContents(text);
            const word = range.getBoundingClientRect();
            const box = el.getBoundingClientRect();
            return { words: el.textContent, top: Math.round(box.top), whole: el.scrollWidth <= el.clientWidth + 0.5 && word.right <= box.right + 0.5, left: !icon || icon.right <= word.left + 0.5, iconWhole: !icon || icon.width >= 16 };
          }),
        );
        expect(row.map((b) => b.words)).toEqual(['Revealed', 'Again', 'Done']);
        // One row on a tablet; on a phone one under another (a third of the card is too narrow for "Revealed" beside
        // its eye, nit 5).
        if (size.width === 375) expect(new Set(row.map((b) => b.top)).size, 'Revealed, Again and Done one under another').toBe(3);
        else expect(new Set(row.map((b) => b.top)).size, 'Revealed, Again and Done on one row').toBe(1);
        for (const b of row) expect(b, `"${b.words}" whole, its icon whole and at the left`).toMatchObject({ whole: true, left: true, iconWhole: true });
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (I3): Make camp's sheet (where the camp has a quick-camp rule): Make camp and Quick camp, icons left.
      test('Make camp’s sheet', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&daylight=1&marks=all&camp=quick');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await page.getByRole('button', { name: 'Make camp' }).first().click();
        const sheet = page.getByRole('dialog', { name: 'Make camp' });
        await expect(sheet.getByRole('button', { name: 'Quick camp' })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('make-camp', size.width, scheme) });
        await expectIconLeft(sheet, 2);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (I3): the picture pop-up's foot, Change and Take it off, icons left.
      test('the picture pop-up’s foot', async ({ page }) => {
        await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
        await page.goto('/layout.html?as=gm&placePage=spot&session=running&picture=1');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await page.getByRole('button', { name: 'Picture: open it' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('button', { name: 'Take the picture off' })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('picture-foot', size.width, scheme) });
        await expectIconLeft(dialog, 2);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (I3): the reminder card's answers (Hit, Miss) on a check that is due, icons left.
      test('the reminder card’s answers', async ({ page }) => {
        // The check waits in Notices (notices-for-the-gm, #1334); the phone's Notices comes with #1336.
        test.skip(size.width < 600, 'the phone\'s Notices comes with #1336');
        await page.goto('/layout.html?as=gm');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await expectTab(page, 'Scene');
        await page.getByRole('button', { name: 'Start session' }).click();
        await page.getByRole('button', { name: 'Depart' }).click();
        await departStart(page);
        await page.getByRole('button', { name: 'Next turn' }).click();
        await expect(page.getByRole('heading', { name: 'Dungeon, turn 2' })).toBeVisible();
        await page.getByRole('button', { name: 'Next turn' }).click();
        await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
        const due = page.getByRole('dialog', { name: 'Notices' }).getByRole('region', { name: 'Due' });
        await due.getByRole('button', { name: '+1 face, Wandering check' }).click();
        await expect(page.getByText('Roll 1d6, on 1–2')).toBeVisible();
        await settle(page);
        await due.screenshot({ path: shotPath('reminder-answers', size.width, scheme) });
        await expectIconLeft(due, 2);
        await noSideways(page);
      });

      // Purpose (I3): the purse's accent naming two long coins wraps inside its button, its icon still at the left.
      test('the purse’s accent that wraps', async ({ page }) => {
        await page.goto('/layout.html?as=player&stash=1&coin=messy');
        await page.getByRole('button', { name: /The Drowned Marches/ }).click();
        await openTab(page, 'Pack');
        await page.getByRole('button', { name: /^Party stash/ }).click();
        await page.getByRole('region', { name: 'Party stash' }).getByRole('button', { name: /^Coin: / }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Take' }).click();
        const sheet = page.getByRole('dialog');
        await sheet.getByRole('textbox', { name: 'Moon-silver crowns of the Old Causeway' }).fill('1');
        await sheet.getByRole('textbox', { name: 'Heron marks' }).fill('999');
        const go = sheet.locator('.purse-sheet__go');
        await expect(go).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('purse-accent', size.width, scheme) });
        await expectIconLeft(sheet.locator('.purse-sheet__go').locator('xpath=..'), 1);
        const [card, box] = [(await sheet.boundingBox())!, (await go.boundingBox())!];
        expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width + 0.5);
        await noSideways(page);
      });

      // Purpose (I3): Move on, a proposal the players sent: Cancel and Open the way, icons left.
      test('Move on’s Cancel', async ({ page }) => {
        await page.goto('/layout.html?moveOn=players');
        await page.getByRole('region', { name: 'Where to?' }).waitFor();
        const way = page.getByRole('group', { name: '2. The wreck' });
        await expect(way.getByRole('button', { name: 'Cancel' })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('move-on-cancel', size.width, scheme), fullPage: true });
        await expectIconLeft(way, 1);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });

      // Purpose (I3): the hoard's sheet at the wreck (the Strongbox's Give): Send all, icon left.
      test('the hoard’s sheet', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=wreck&session=running');
        await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
        await page.getByRole('button', { name: 'Strongbox: give its things' }).click();
        await expect(page.getByRole('button', { name: 'Send all' })).toBeVisible();
        await settle(page);
        await page.screenshot({ path: shotPath('hoard', size.width, scheme) });
        await expectIconLeft(page.getByRole('dialog'), 1);
        await noSideways(page);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose (I4): the scene band's quick actions (Make camp, Encounter check, Leave the dungeon) carry their mark at the
// left of their word from 1180 px, the band's one height; at 1024 px the marks stand alone, as before. Light and dark.
for (const scheme of ['light', 'dark'] as const) {
  for (const width of [1180, 1024] as const) {
    test(`the scene band’s quick actions (${width} px, ${scheme})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&waiting=4&daylight=1&marks=all');
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      const tools = page.getByRole('group', { name: 'Quick actions' }).getByRole('button');
      await expect(tools).toHaveCount(3);
      await settle(page);
      await page.locator('.scene-band').first().screenshot({ path: shotPath('scene-band', width, scheme) });
      const facts = await tools.evaluateAll((els) =>
        els.map((el) => {
          const icon = el.querySelector('svg')!.getBoundingClientRect();
          const word = el.querySelector<HTMLElement>('.scene-band__tool-word')!.getBoundingClientRect();
          return { shown: word.height > 0, beside: word.left >= icon.right - 0.5, height: Math.round(el.getBoundingClientRect().height) };
        }),
      );
      for (const f of facts) {
        expect(f.shown).toBe(width >= 1180);
        if (f.shown) expect(f.beside).toBe(true);
        expect(f.height).toBe(52);
      }
      await noSideways(page);
      expect(await layoutProblems(page)).toEqual([]);
    });
  }
}

// Purpose (the second review of #1130, nit 1): at the Larger text on a landscape tablet (1180) and a portrait one
// (1024), the GM's encounter card's answers, before and after a reveal (Reveal, then Revealed, with Again and Done),
// each keep their word whole beside a whole icon, nothing squeezed or cut and nothing sideways: on one row where the
// three fit a third of the card each, else as the button group's list, each the group's width. The text size scales
// only the text tokens, never the rem, so the group's own measure, not a width in the stylesheet, makes the list.
for (const width of [1180, 1024] as const) {
  test(`the GM’s encounter card at the Larger text (${width} px)`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
    await page.setViewportSize({ width, height: 820 });
    const card = await openEncounterCard(page);
    const group = card.locator('.waiting-encounter__answers');
    const answers = () =>
      group.locator('> button').evaluateAll((els) =>
        els.map((el) => {
          const icon = el.querySelector('svg')?.getBoundingClientRect();
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent?.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
          const text = walker.nextNode();
          const range = document.createRange();
          if (text) range.selectNodeContents(text);
          const word = range.getBoundingClientRect();
          const box = el.getBoundingClientRect();
          const whole = el.scrollWidth <= el.clientWidth + 0.5 && word.right <= box.right + 0.5;
          return { words: el.textContent, top: Math.round(box.top), width: Math.round(box.width), whole, left: !icon || icon.right <= word.left + 0.5, iconWhole: !icon || icon.width >= 16 };
        }),
      );
    for (const [shown, words] of [['reveal', ['Reveal', 'Again', 'Done']], ['revealed', ['Revealed', 'Again', 'Done']]] as const) {
      if (shown === 'revealed') {
        await card.getByRole('button', { name: 'Reveal' }).click();
        await page.getByRole('dialog', { name: /Reveal to players$/ }).getByRole('button', { name: 'Show players' }).click();
        await expect(card.getByRole('button', { name: /^Revealed/ })).toBeVisible();
      }
      await settle(page);
      await card.screenshot({ path: shotPath(`encounter-${shown}-larger`, width, 'light') });
      const row = await answers();
      expect(row.map((b) => b.words)).toEqual([...words]);
      for (const b of row) expect(b, `"${b.words}" whole, its icon whole and at the left`).toMatchObject({ whole: true, left: true, iconWhole: true });
      if (await group.evaluate((el) => el.classList.contains('button-group--list'))) {
        const full = Math.round((await group.boundingBox())!.width);
        for (const [i, b] of row.entries()) {
          expect(Math.abs(b.width - full), `"${b.words}" the group's width`).toBeLessThanOrEqual(1);
          if (i > 0) expect(b.top).toBeGreaterThan(row[i - 1]!.top);
        }
      } else expect(new Set(row.map((b) => b.top)).size, `${words.join(', ')} on one row`).toBe(1);
      await noSideways(page);
      expect(await layoutProblems(page)).toEqual([]);
    }
  });
}
