// The Scene's ⋯ menu in its other states (scene-build SB2; #1670; page 97: 97-G2, 97-G40, approved 2026-12-21), in a real
// browser on the layout page's invented campaigns, for the GM. The menu on an expedition with a camp, at every width, is
// sceneHeader.spec.ts's. (This was the exploration method's file, EB7, #804: "Exploration method" left the ⋯ with #1670,
// and Exploration, the way of exploring, came with #1680.) What it checks, in plain words:
//   * each state has only the rows that work in it, in the spec's order: before the first session, paused on an
//     expedition, a split party, in a settlement, in downtime; Exploration has the way as it is beside it, on an expedition;
//     Rest stands on every expedition, with or without a rest rule (SB26, #1805);
//   * each row is one line, an icon at the left of its words and a 44 px target, the card 300 px wide in every state
//     (97-G2, 97-H9) and whole inside the window;
//   * Rest says "waiting" at its row while the move's read is still out, and nothing beside ⋯ does (gpp-12, DC4);
//   * nothing scrolls sideways, no text is too small, and axe finds no serious problem, at 1180 and 375 px, light and dark.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTimeOptions } from './depart.ts';
import { stepTile } from './gmTiles.ts';

const HARBOUR = /The Drowned Marches of the Lantern Coast/;
const QUAY = /The Reedmouth Quay/;

const STATES: { name: string; query: string; campaign: RegExp; rows: string[] }[] = [
  { name: 'before the first session', query: 'placePage=spots', campaign: HARBOUR, rows: ['End expedition', 'Start session', 'Rest', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration Wilderness'] },
  { name: 'paused on an expedition', query: 'placePage=spot&session=paused', campaign: HARBOUR, rows: ['End expedition', 'Resume session', 'Rest', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration Wilderness'] },
  // Split already: no Split party, as the groups' own cards put them together again.
  { name: 'a split party', query: 'placePage=spot&session=running&split=1', campaign: HARBOUR, rows: ['End expedition', 'End session', 'Rest', 'Grant XP', 'Advance time', 'Timers', 'Hooks and rumours', 'Exploration Wilderness'] },
  { name: 'in a settlement', query: 'town=town', campaign: QUAY, rows: ['Start expedition', 'End session', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration', 'Start downtime'] },
  { name: 'in downtime', query: 'town=downtime', campaign: QUAY, rows: ['Start expedition', 'End session', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration', 'End downtime', '+1 week', 'To day'] },
];

const panel = (page: Page) => page.locator('.top-row .more-menu__panel');
const rows = (page: Page) => page.locator('.top-row .more-menu__section--items').first().getByRole('button');
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/scene-menu-${name}.png` });

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's ⋯ menu (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 375 ? 812 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      for (const state of STATES) {
        // Purpose (SB2): this state's rows, in order, none that would do nothing; each one line with its icon at the left.
        test(state.name, async ({ page }) => {
          await page.goto(`/layout.html?as=gm&${state.query}`);
          await page.getByRole('button', { name: state.campaign }).click();
          await expect(page.locator('.scene-page')).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          await openTimeOptions(page);
          await expect(rows(page)).toHaveText(state.rows);
          const shapes = await rows(page).evaluateAll((all) =>
            all.map((row) => {
              const [box, icon] = [row.getBoundingClientRect(), row.querySelector('svg')!.getBoundingClientRect()];
              return { tall: box.height >= 43.5, left: icon.right <= box.left + box.width / 2, one: box.height < 60, cut: row.scrollWidth > row.clientWidth + 1 };
            }),
          );
          for (const shape of shapes) expect(shape).toEqual({ tall: true, left: true, one: true, cut: false });
          const box = (await panel(page).boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width);
          expect(Math.round(box.width)).toBe(300);
          await shot(page, `${state.name.replaceAll(' ', '-')}-${width}-${scheme}`);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purpose (gpp-12, DC4): on the Reed Camp's fen trek, which has a rest rule, the day moved on and its read held back:
      // after a second the open ⋯ says "waiting" at Rest, the only such words on the page.
      test('Rest waits for the move’s read, at its row', async ({ page }) => {
        await page.goto('/layout.html?as=gm&placePage=spots&session=running&taps=live');
        await page.getByRole('button', { name: /The Reed Camp/ }).click();
        await (await stepTile(page, 'Next day')).click();
        await page.getByRole('button', { name: 'Notices, 1 waiting' }).click();
        const notices = page.getByRole('dialog', { name: 'Notices' });
        await notices.getByRole('button', { name: 'Miss' }).click();
        await notices.getByRole('button', { name: 'Close' }).click();
        await expect(notices).toHaveCount(0);
        await page.evaluate(() => ((window as unknown as { harnessTaps?: string }).harnessTaps = 'hold'));
        await (await stepTile(page, 'Next day')).click();
        await expect(page.locator('.scene-bar__day')).toHaveText('Day 2');
        await openTimeOptions(page);
        const rest = rows(page).filter({ hasText: 'Rest' });
        await expect(rest.locator('.sync-tag--waiting')).toBeVisible();
        await expect(page.locator('.sync-tag--waiting')).toHaveCount(1);
        await shot(page, `rest-waiting-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
      });
    });
  }
}
