// One broken tab, in a real browser (#2694; the pictures error-page-*.png, approved 2026-12-30: the tablet by Francis,
// the phone by Claude). The page's own code for a tab is served broken, as a fault in it would be, on the layout page's
// shared character (layout.html?p1=1; the Magic tab on its own caster). Purposes, in plain words:
//   1. The tab shows "This page couldn't open." with Try again; tapped, the line says it still can't and offers Reload.
//   2. On a tablet the button stands beside the words, at the band's right; on a phone under them.
//   3. The band stands at one height on every tab (on a phone, on every tab whose top row holds the date), and its
//      button wears the book's face in bold on each, as drawn.
//   4. The top row stays, and another tab opens and works; the Log closes.
//   5. At 1,180 and 375, light and dark: nothing runs past the screen, no target is under 44 px, no text is too small,
//      and no serious accessibility problem. The tabs that were not drawn have one tablet and one phone picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';
import { SOURCE_PAGES } from './sourcePages.ts';

test.use({ baseURL: SOURCE_PAGES });

const SIZES = {
  tablet: { width: 1180, height: 820, top: 98 },
  phone: { width: 375, height: 812, top: 114 },
} as const;
type Size = keyof typeof SIZES;
type Scheme = 'light' | 'dark';

const P1 = { url: 'p1=1', campaign: /The Storm Lantern Road/ };
const CASTER = { url: 'magic=1&embers=arcane&magicTab=1', campaign: /The Drowned Marches/ };

/** The tab whose code is broken: its file, the function in it, who opens it, and the tab that must still work. */
const TABS = [
  { id: 'player-tab', as: 'player', tab: 'Player', file: 'playerPage/PlayerPage.tsx', part: 'PlayerPage', other: 'Pack', drawn: true, world: P1 },
  { id: 'gm-scene', as: 'gm', tab: 'Scene', file: 'SceneTime.tsx', part: 'SceneTime', other: 'Players', drawn: true, world: P1 },
  { id: 'player-scene', as: 'player', tab: 'Scene', file: 'SceneTime.tsx', part: 'SceneTime', other: 'Pack', drawn: false, world: P1 },
  { id: 'player-pack', as: 'player', tab: 'Pack', file: 'packPage/PackPage.tsx', part: 'PackPage', other: 'Player', drawn: false, world: P1 },
  { id: 'player-magic', as: 'player', tab: 'Magic', file: 'MagicTab.tsx', part: 'MagicTab', other: 'Pack', drawn: false, world: CASTER },
  { id: 'gm-rules', as: 'gm', tab: 'Rules', file: 'RulesForCampaign.tsx', part: 'RulesForCampaign', other: 'Players', drawn: false, world: P1 },
  { id: 'log', as: 'player', tab: 'Log', file: 'LogView.tsx', part: 'LogView', other: 'Player', drawn: false, world: P1 },
] as const;

const LOOKS: { size: Size; scheme: Scheme; undrawn: boolean }[] = [
  { size: 'tablet', scheme: 'light', undrawn: true },
  { size: 'tablet', scheme: 'dark', undrawn: false },
  { size: 'phone', scheme: 'light', undrawn: false },
  { size: 'phone', scheme: 'dark', undrawn: true },
];

/** Serves the file with the part's first line a fault. */
async function breakPart(page: Page, file: string, part: string) {
  await page.route(`**/src/app/${file}*`, async (route) => {
    const answer = await route.fetch();
    const code = await answer.text();
    const start = code.indexOf(`export function ${part}(`);
    expect(start).toBeGreaterThan(-1);
    const body = `export function ${part}() { throw new Error('${part} is broken'); }\nfunction ${part}Unbroken(`;
    await route.fulfill({ response: answer, body: code.slice(0, start) + body + code.slice(start + `export function ${part}(`.length) });
  });
}

for (const { size, scheme, undrawn } of LOOKS)
  for (const { id, as, tab, file, part, other, drawn, world } of TABS) {
    if (!drawn && !undrawn) continue;
    test(`tab-guard-${id}-${size}-${scheme}`, async ({ page }) => {
      const { width, height, top } = SIZES[size];
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.setViewportSize({ width, height });
      await breakPart(page, file, part);
      await page.goto(`/layout.html?as=${as}&${world.url}`);
      await page.getByRole('button', { name: world.campaign }).click();
      await openTab(page, tab);

      // The tabs whose top row holds the session, the time and the date.
      const dated = id !== 'log' && id !== 'player-magic' && id !== 'gm-rules';
      const line = page.getByRole('alert');
      const check = async (words: string, button: string) => {
        await expect(line).toHaveText(words);
        const action = page.getByRole('button', { name: button });
        const [wordsBox, actionBox] = [await line.boundingBox(), await action.boundingBox()];
        expect(wordsBox && actionBox).toBeTruthy();
        if (size === 'tablet') expect(actionBox!.x).toBeGreaterThanOrEqual(wordsBox!.x + wordsBox!.width);
        else expect(actionBox!.y).toBeGreaterThanOrEqual(wordsBox!.y + wordsBox!.height);
        const face = await action.evaluate((el) => ({ family: getComputedStyle(el).fontFamily, weight: Number(getComputedStyle(el).fontWeight) }));
        expect(face.family).toMatch(/^"?Bitter/);
        expect(face.weight).toBeGreaterThanOrEqual(600);
        // On a phone Magic and Rules have a top row of their own height.
        if (id !== 'log' && (size === 'tablet' || dated)) {
          const band = await page.locator('.error-line--action:visible').boundingBox();
          expect(Math.round(band!.y), 'the band stands where the drawing has it').toBe(top);
        }
        if (dated) await expect(page.locator('.top-row__words--date')).toHaveText(/^Day \d/);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      };
      await check('This page couldn’t open.', 'Try again');
      await page.screenshot({ path: `test-results/layout-screens/tab-guard-${id}-${size}-${scheme}.png` });
      await page.getByRole('button', { name: 'Try again' }).click();
      await check('This page still can’t open. The other pages work.', 'Reload');
      await page.screenshot({ path: `test-results/layout-screens/tab-guard-${id}-again-${size}-${scheme}.png` });

      if (id === 'log') await page.getByRole('button', { name: 'Close' }).click();
      else await openTab(page, other);
      if (other === 'Pack') await expect(page.locator('.player__tab:not([hidden]) .pack-page')).toBeVisible();
      else if (other === 'Player') await expect(page.getByRole('region', { name: 'Vitals' })).toBeVisible();
      else await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
      await expect(line).toHaveCount(0);
    });
  }
