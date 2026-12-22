// The Scene on a phone (plan dec-9-the-whole-scene S16; page 16, T8a to T8c, T9d, T9e; st-6), at 375 px in a real
// browser on the layout page's invented harbour (`?placePage=spots|spot`, `&session=running|paused`, `&daylight=1` for
// what is left of the light, `&outdoors=1` for a day-by-day mode, `&waiting=4` for encounters waiting). What it checks:
//   * in a dark mode (the harbour's dungeon) the sun's line is gone and Light is the only light fact (⚑ 1 on #958);
//   * the GM's band (since #1385; gpp-3, 93-P8): the session line, the date and what is left of the light are one small
//     line at the band's top, over the heading, then Next day (T8a) or Resume session (T8c), the icon buttons under it;
//     no fold mark, no facts and no strip during an expedition (gpp-5);
//   * the players' band has no button, so their light stays beside the date (T9d);
//   * with encounters waiting the place page draws no "Waiting for you" (#1334; the doors are in the top row, #1336), and
//     Move on is fixed above the tab bar, there still at the foot of the page, with nothing of the page left hidden
//     under it;
//   * at Larger text and with the longest place name the same holds; nothing scrolls sideways, every tap is 44 px, and
//     axe finds no serious problem, in light and dark. Each test saves its picture.
// The players' paused line under the date (T9e) is checked in playersTop.spec.ts; the facts two by two, the icon
// buttons' row and the band's session states in sceneBand.spec.ts; the strip as icons in sceneStrip.spec.ts.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { openTab } from './playerTabs.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

type Box = { x: number; y: number; width: number; height: number };

async function openScene(page: Page, as: 'gm' | 'player', query: string, larger = false) {
  if (larger) await page.addInitScript(() => localStorage.setItem('grimoire.textSize', 'larger'));
  await page.goto(`/layout.html?as=${as}&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (as === 'player') await openTab(page, 'Scene');
  // The players' band keeps its facts; the GM's has none during an expedition since #1385 (gpp-5): its date is then
  // the sign that the band is drawn.
  if (as === 'player') await expect(page.getByRole('group', { name: 'Scene facts' })).toBeVisible();
  else await expect(page.locator('.scene-bar--band .scene-bar__date')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/**
 * The GM's band on a phone since #1385 (gpp-3; 93-P8): the session line and the date, the light with them, are one
 * small line at the band's top, over its heading; checks that line and its light, and returns them.
 */
async function gmTopLine(page: Page) {
  const band = page.locator('.scene-band');
  const line = page.locator('.scene-bar--band');
  const [top, heading] = await Promise.all([box(line), box(band.getByRole('heading'))]);
  expect(top.y + top.height).toBeLessThanOrEqual(heading.y + 1);
  return { line, light: line.locator('.scene-bar__light') };
}

const box = async (locator: Locator): Promise<Box> => (await locator.boundingBox())!;

/**
 * The date line's `<p>` is `display: contents` on a phone (SceneBand.css, S16) so its parts join the band's grid; in
 * some engines that drops an element from the accessibility tree. Purpose: the date and what is left of the light are
 * both still in the band's accessibility tree, with their words.
 */
async function dateAndLightInTree(page: Page) {
  const band = page.locator('.scene-band');
  const [date, light] = await Promise.all([band.locator('.scene-band__date').innerText(), band.locator('.scene-band__light').innerText()]);
  expect(date.trim().length).toBeGreaterThan(0);
  expect(light.trim().length).toBeGreaterThan(0);
  const tree = await band.ariaSnapshot();
  expect(tree).toContain(date.trim());
  expect(tree).toContain(light.trim());
}

/** The visible accent buttons on the page (one accent a screen). */
const accents = (page: Page) => page.locator('.button-primary:visible');

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`the Scene on a phone (375 px, ${scheme})`, () => {
    test.use({ viewport: { width: 375, height: 812 }, colorScheme: scheme });

    for (const larger of [false, true]) {
      const text = larger ? ', Larger text' : '';

      // Purpose (T8a, outdoors: the sun's line shows only outside a dark mode; gpp-3, 93-P8, #1385): what is left of the
      // light stands with the session line and the date in the small line at the band's top, over the heading, inside
      // the band; Next day and the icon buttons come under the heading, the icon buttons under Next day.
      test(`the GM's band: the light in the line at its top${text}`, async ({ page }) => {
        await openScene(page, 'gm', 'placePage=spots&session=running&daylight=1&outdoors=1', larger);
        const band = page.locator('.scene-band');
        const { line, light } = await gmTopLine(page);
        await expect(light).toHaveText(/, 2 hours of light left\.$/);
        const [top, next, tool, whole] = await Promise.all([box(line), box(page.getByRole('button', { name: 'Next day' })), box(page.getByRole('group', { name: 'Quick actions' })), box(band)]);
        expect(top.x).toBeGreaterThanOrEqual(whole.x - 1);
        expect(top.x + top.width).toBeLessThanOrEqual(whole.x + whole.width + 1);
        expect(next.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
        expect(tool.y).toBeGreaterThanOrEqual(next.y + next.height - 1);
        await page.screenshot({ path: `test-results/layout-screens/scene-phone-gm-light-${larger ? 'larger-' : ''}${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }

    // Purpose (⚑ 1 on #958, "yes, b", 2026-11-18; page 16's T2 overtaken): in a dark mode (a dungeon) the sun's line
    // ("N hours of light left") is gone from the band, for the GM and the players, and Light is the only light fact.
    // The GM's band has no facts during an expedition since #1385 (gpp-5): the players' Light fact names the torch.
    for (const as of ['gm', 'player'] as const) {
      test(`underground, no sun's line in the ${as}'s band`, async ({ page }) => {
        await openScene(page, as, 'placePage=spots&session=running&daylight=1');
        await expect(page.locator('.scene-band__light, .scene-bar__light')).toHaveCount(0);
        await expect(page.locator('.time-strip').first()).not.toContainText('of light left');
        if (as === 'player') await expect(page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Light:.*torch/ })).toBeVisible();
        else await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
      });
    }

    // Purpose (T8c; gpp-3, #1385): paused, Resume session is the one accent, and the light stays in the small line at
    // the band's top, over the heading and Resume session.
    test("the GM's band paused: the light in the line over Resume session", async ({ page }) => {
      await openScene(page, 'gm', 'placePage=spots&session=paused&daylight=1&outdoors=1');
      const resume = page.getByRole('button', { name: 'Resume session' });
      await expect(resume).toHaveClass(/button-primary/);
      await expect(accents(page)).toHaveCount(1);
      const { line, light } = await gmTopLine(page);
      await expect(light).toHaveCount(1);
      const [top, button] = await Promise.all([box(line), box(resume)]);
      expect(button.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
      await page.screenshot({ path: `test-results/layout-screens/scene-phone-gm-paused-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (T9d): the players' band has no button, so the light stays on the date's line, beside it.
    test("the players' band: the light beside the date", async ({ page }) => {
      await openScene(page, 'player', 'placePage=spots&session=running&daylight=1&outdoors=1');
      const band = page.locator('.scene-band');
      await expect(band.getByRole('button', { name: 'Next day' })).toHaveCount(0);
      const [date, lit] = await Promise.all([box(band.locator('.scene-band__date')), box(band.locator('.scene-band__light'))]);
      expect(lit.x).toBeGreaterThan(date.x + date.width - 1);
      expect(Math.abs(lit.y + lit.height / 2 - (date.y + date.height / 2))).toBeLessThan(6);
      await dateAndLightInTree(page);
      await page.screenshot({ path: `test-results/layout-screens/scene-phone-player-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (79-10 P-place, LA7 #903; #1334): with encounters waiting the place page draws no "Waiting for you";
    // Move on is fixed just above the tab bar, still there at the foot of the page, and the page's last part ends above
    // it, never hidden under it.
    test('no Waiting for you, Move on above the tab bar', async ({ page }) => {
      await openScene(page, 'gm', 'placePage=spot&session=running&daylight=1&waiting=4');
      await expect(page.getByRole('region', { name: 'Where the party is' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Waiting for you' })).toHaveCount(0);
      const bar = page.locator('.place-page__bar');
      const move = bar.getByRole('button', { name: 'Move on' });
      await expect(move).toBeVisible();
      const tabs = page.getByRole('navigation', { name: 'Campaign sections' });
      // Move on itself stands wholly above the tab bar and close over it (within its bar's padding and a little more:
      // the bar is placed by the --tab-bar token, the tab bar is as tall as its contents).
      const overTabs = async () => {
        const [m, t] = await Promise.all([box(move), box(tabs)]);
        return t.y - (m.y + m.height);
      };
      for (const at of ['top', 'foot'] as const) {
        if (at === 'foot') {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          // The bar settles once the scroll has: poll the gap instead of waiting a fixed time.
          await expect.poll(overTabs, { message: 'Move on settles above the tab bar after the scroll' }).toBeLessThanOrEqual(16);
        }
        const gap = await overTabs();
        expect(gap, `Move on above the tab bar, at the page's ${at}`).toBeGreaterThanOrEqual(0);
        expect(gap).toBeLessThanOrEqual(16);
      }
      // The page's last part ends above the bar at the foot of the page.
      const lastBottom = await page.locator('.place-page').evaluate((el) => {
        const parts = [...el.children].filter((c) => !c.classList.contains('place-page__bar'));
        return Math.max(...parts.map((c) => c.getBoundingClientRect().bottom));
      });
      expect(lastBottom).toBeLessThanOrEqual((await box(bar)).y + 1);
      await page.screenshot({ path: `test-results/layout-screens/scene-phone-waiting-${scheme}.png` });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (pp93-1, gpp-5; 93-P8; #1385, which retired the fold's test here): outdoors, with the weather due
    // (`&weather=due`), the GM's band has no fold mark, no facts, no strip and no due lines: the small line at its top,
    // the heading, Next day, then the icon buttons; nothing scrolls sideways, with the longest place name too.
    for (const name of ['', '&name=long']) {
      test(`the GM's band in one row, outdoors${name ? ', the longest place name' : ''}`, async ({ page }) => {
        await openScene(page, 'gm', `placePage=spots&session=running&daylight=1&outdoors=1&weather=due${name}`);
        await expect(page.getByRole('button', { name: /^(Fold the top away|Show the top)$/ })).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Scene facts' })).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Sequence of play' })).toHaveCount(0);
        const band = page.locator('.scene-band');
        await expect(band.locator('.scene-band__due-line')).toHaveCount(0);
        await gmTopLine(page);
        await expect(band.getByRole('button', { name: 'Next day' })).toBeVisible();
        // The four read in one go, polled until the band settles: read one after the other, the page moved 21 px
        // between Next day and the icon buttons (Windows WebKit, Home One's run on e3202b5c: the buttons at 368, Next
        // day's foot at 381), where settled they stand 8 px under it (Chromium: 389 and 381).
        const inOrder = () =>
          band.evaluate((el) => {
            const at = (part: Element | null | undefined) => part?.getBoundingClientRect();
            const top = at(document.querySelector('.scene-bar--band'));
            const heading = at(el.querySelector('.scene-band__heading'));
            const next = at(el.querySelector('.scene-band__next'));
            const tool = at(el.querySelector('[role="group"][aria-label="Quick actions"]'));
            if (!top || !heading || !next || !tool) return 'not drawn';
            const out: string[] = [];
            if (heading.y < top.bottom - 1) out.push(`the heading (${heading.y}) under the line (${top.bottom})`);
            if (next.y < heading.bottom - 1) out.push(`Next day (${next.y}) under the heading (${heading.bottom})`);
            if (tool.y < next.bottom - 1) out.push(`the icon buttons (${tool.y}) under Next day (${next.bottom})`);
            return out;
          });
        await expect.poll(inOrder).toEqual([]);
        await page.screenshot({ path: `test-results/layout-screens/scene-phone-folded${name ? '-long' : ''}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }

    // Purpose (messy data; gpp-3, #1385): with the longest place name the band keeps the light in the small line at its
    // top, over Next day, and nothing scrolls sideways.
    test('the longest place name', async ({ page }) => {
      await openScene(page, 'gm', 'placePage=spots&session=running&daylight=1&outdoors=1&name=long');
      const { line, light } = await gmTopLine(page);
      await expect(light).toHaveCount(1);
      const [top, next] = await Promise.all([box(line), box(page.getByRole('button', { name: 'Next day' }))]);
      expect(next.y).toBeGreaterThanOrEqual(top.y + top.height - 1);
      await page.screenshot({ path: `test-results/layout-screens/scene-phone-long-${scheme}.png`, fullPage: true });
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });
  });
}
