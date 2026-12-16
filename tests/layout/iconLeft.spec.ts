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
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'phone', width: 375, height: 812 },
] as const;

type Fact = { words: string; iconRight: number; wordLeft: number; iconMid: number; wordTop: number; wordBottom: number; lines: number; width: number; height: number; cut: boolean; mayWrap: boolean };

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
        } else {
          await expect(group).not.toHaveClass(/button-group--list/);
          expect(Math.abs(a.y - b.y)).toBeLessThanOrEqual(0.5);
          expect(b.x).toBeGreaterThan(a.x + a.width);
        }
        await expectIconLeft(group, 2);
        await noSideways(page);
      });
    });
  }
}
