// The encounter panel over the place's card on the GM's place page (scene-build SB7, "The panel"; #1679; page 97, frames
// 97-G13, 97-G81 and 97-G82, 97-H3, 97-H36 and 97-H37, approved 2026-12-21), in a real browser on the layout page's
// invented harbour (`&encounter=`, `&give=1`, `&dungeon=`, `&waiting=`; src/testing/layoutHarness.tsx). It takes the place
// of the encounter tile (F-059). What it checks, in plain words:
//   1. Before a run (97-G13, 97-H3): the panel over the place's card, its full width, the name with the closed eye and the
//      open book on its line; the creature's box, a row for each treasure; the table line and "Change ›" over Start
//      encounter (the accent) and Done (plain), side by side on a tablet, one under the other on a phone. The place's card is
//      shrunk under it. The panel is as tall as its words, at every width (#2358). Move on is quiet
//      while the panel has the main button (std-26, #2457).
//   2. After a run (97-G81, 97-H36): the results in their box, then Reroll (plain) and Resolve encounter (the accent), of one
//      width; on a phone Reroll over Resolve. A long name and a long reaction wrap inside the panel. In a numbered room too.
//   3. The head stays in view, under the top row, while the page scrolls the panel's words (97-G82, 97-H36); at 1024 and
//      820 px too.
//   4. A tap on the shrunk card brings the place back whole, with the encounter as a bar; a tap on the bar swaps them back.
//   5. With four waiting, one is the panel and three are bars, and no bar covers the shrunk card.
//   6. The open book opens the setting's encounter rules.
//   7. Nothing waiting: no panel and no bar (92-14).
//   8. Everywhere: nothing runs past the screen, no target under 44 px, nothing too small (layoutProblems), no serious
//      accessibility problem; at 1180 × 820 and 1440 × 900 and 375 px, light and dark.
// Named pictures go to test-results/layout-screens for sitting C.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, allOf, layoutProblems } from './checks.ts';

const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'PC', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;
const SCHEMES = ['light', 'dark'] as const;

const box = async (l: Locator) => {
  const b = await l.boundingBox();
  if (!b) throw new Error('not drawn');
  return b;
};

async function openPage(page: Page, query: string) {
  await page.addInitScript(() => localStorage.setItem('grimoire.navCollapsed', 'yes'));
  await page.goto(`/layout.html?as=gm&placePage=spot&session=running${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.place-page__name')).toBeVisible();
  await expect(page.getByText('Opening…')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
}

const stage = (page: Page) => page.locator('.encounter-stage__panel');
const bars = (page: Page) => page.locator('.encounter-stage__bar');
const place = (page: Page) => page.locator('.encounter-stage__place');
const openPlace = (page: Page) => page.getByRole('button', { name: 'Open 1. The jetty' });

/** The panel is as tall as its words: nothing of it is cut or scrolls inside it (#2358). */
async function noScrollOfItsOwn(page: Page) {
  const [inside, seen, overflow] = await stage(page).evaluate((el) => [el.scrollHeight, el.clientHeight, getComputedStyle(el).overflowY] as const);
  expect(inside, 'the panel holds all its words').toBeLessThanOrEqual(seen + 1);
  expect(overflow).toBe('visible');
}

/** At the panel's end the name is still on the screen with nothing drawn over it, and the first words are scrolled away. */
async function headStays(page: Page) {
  const panel = stage(page);
  // The treasure is read after the panel is drawn. Until it stands the panel ends on a PC's screen, and as the page
  // scrolls the panel since #2358, nothing would scroll.
  await expect(panel.getByRole('list', { name: 'Treasure' }).getByRole('listitem')).toHaveCount(4);
  // To the middle of the screen, not scrollIntoViewIfNeeded: at 1440 × 900 the button starts within a pixel or two of the
  // screen's foot, and one that shows by a pixel is moved by its own height only, which leaves the first words in view.
  const resolve = panel.getByRole('button', { name: 'Resolve encounter' });
  await resolve.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await expect(resolve).toBeInViewport({ ratio: 1 });
  const name = panel.getByRole('heading', { name: 'Two tide crabs' });
  await expect(name).toBeInViewport({ ratio: 1 });
  await expect(panel.getByText('Two tide crabs, hungry.')).not.toBeInViewport();
  // What is at the name's top and at its foot is the name.
  for (const at of ['top', 'bottom'] as const) {
    expect(await name.evaluate((el, end) => {
      const r = el.getBoundingClientRect();
      return document.elementFromPoint(r.left + 20, end === 'top' ? r.top + 3 : r.bottom - 3) === el;
    }, at), `the name's ${at} is not covered`).toBe(true);
  }
}

// Purpose 3, at the two widths between the phone and the tablet held sideways.
for (const size of [{ width: 1024, height: 768 }, { width: 820, height: 700 }]) {
  test(`the head stays in view while the rest scrolls (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await openPage(page, '&encounter=after&give=1');
    await headStays(page);
    await page.screenshot({ path: `test-results/layout-screens/97-G82-scrolled-${size.width}-light.png` });
    expect(await layoutProblems(page)).toEqual([]);
  });
}

for (const size of SIZES) {
  const phone = size.width === 375;
  for (const scheme of SCHEMES) {
    test.describe(`The encounter panel (${size.name}, ${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce' });
      const shot = async (page: Page, name: string) => {
        if (phone) await page.setViewportSize({ width: size.width, height: 1800 });
        await page.screenshot({ path: `test-results/layout-screens/${name}-${size.width}-${scheme}.png` });
        if (phone) await page.setViewportSize({ width: size.width, height: size.height });
      };

      // Purpose 1 (97-G13, 97-H3).
      test('before a run: the name, the creature, the treasure, then Done and Start encounter, Move on quiet', async ({ page }) => {
        await openPage(page, '&encounter=before&give=1');
        const panel = stage(page);
        await expect(panel).toHaveCount(1);
        // Over the place's card and as wide as it.
        const p = await box(panel);
        const under = await box(place(page));
        expect(under.y).toBeGreaterThanOrEqual(p.y + p.height);
        expect(Math.abs(p.x - under.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(p.width - under.width)).toBeLessThanOrEqual(1);
        await noScrollOfItsOwn(page);
        // The head: the name, then the closed eye, then the open book, on one line.
        const name = await box(panel.getByRole('heading', { name: 'Two tide crabs' }));
        const eye = panel.getByRole('switch', { name: 'An encounter shown to the players' });
        await expect(eye).toHaveAttribute('aria-checked', 'false');
        const e = await box(eye);
        const b = await box(panel.getByRole('button', { name: 'Encounter rules' }));
        expect(e.x).toBeGreaterThanOrEqual(name.x + name.width);
        expect(b.x).toBeGreaterThanOrEqual(e.x + e.width);
        for (const at of [e, b]) expect(Math.abs(at.y + at.height / 2 - (name.y + name.height / 2))).toBeLessThan(8);
        // The creature with its stat line, then the four treasures.
        await expect(panel.locator('.creature-box .stat-line')).toBeVisible();
        await expect(panel.getByRole('list', { name: 'Treasure' }).getByRole('listitem')).toHaveCount(4);
        // The quiet table line, then the two buttons.
        const change = panel.getByRole('button', { name: /^Change, / });
        await expect(change).toHaveClass(/button-quiet/);
        const start = panel.getByRole('button', { name: 'Start encounter' });
        const done = panel.getByRole('button', { name: 'Done' });
        await expect(start).toHaveClass(/button-primary/);
        await expect(done).not.toHaveClass(/button-primary/);
        await start.scrollIntoViewIfNeeded();
        const s = await box(start);
        const d = await box(done);
        const c = await box(change);
        // Start encounter is the last: at the right of Done, or under it on a phone; both 56 px high (#2452).
        expect(d.y).toBeGreaterThanOrEqual(c.y + c.height);
        expect(Math.abs(s.width - d.width)).toBeLessThanOrEqual(1);
        for (const b of [s, d]) expect(b.height).toBeGreaterThanOrEqual(55.5);
        if (phone) expect(s.y).toBeGreaterThanOrEqual(d.y + d.height + 7.5);
        else expect(Math.abs(s.y - d.y)).toBeLessThanOrEqual(1);
        if (!phone) expect(s.x).toBeGreaterThanOrEqual(d.x + d.width);
        await expect(page.getByRole('button', { name: 'Move on' })).toHaveClass(/raised-tile--quiet/);
        await page.evaluate(() => window.scrollTo(0, 0));
        await shot(page, phone ? '97-H3-panel' : '97-G13-panel');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purposes 2 and 8 (97-G81, 97-H36).
      for (const dungeon of [false, true]) {
        test(`after a run, ${dungeon ? 'in a numbered room' : 'at the jetty'}: the results, then Reroll and Resolve encounter`, async ({ page }) => {
          await openPage(page, `&encounter=${phone ? 'long' : 'after'}${dungeon ? '&check=none&dungeon=1' : ''}`);
          const panel = stage(page);
          const results = panel.locator('.encounter-panel__results');
          await expect(results).toBeVisible();
          await expect(panel.getByRole('button', { name: /^(Start encounter|Done)$/ })).toHaveCount(0);
          const reroll = panel.getByRole('button', { name: 'Reroll' });
          const resolve = panel.getByRole('button', { name: 'Resolve encounter' });
          await expect(reroll).not.toHaveClass(/button-primary/);
          await expect(resolve).toHaveClass(/button-primary/);
          await noScrollOfItsOwn(page);
          await resolve.scrollIntoViewIfNeeded();
          const list = await box(results);
          const a = await box(reroll);
          const r = await box(resolve);
          expect(a.y).toBeGreaterThanOrEqual(list.y + list.height);
          expect(Math.abs(a.width - r.width)).toBeLessThanOrEqual(1);
          if (phone) expect(r.y).toBeGreaterThanOrEqual(a.y + a.height + 7.5);
          else expect(Math.abs(a.y - r.y)).toBeLessThanOrEqual(1);
          for (const dd of await allOf(results.locator('dd'), { atLeast: 4 })) {
            const at = await box(dd);
            expect(at.x + at.width).toBeLessThanOrEqual(list.x + list.width + 0.5);
          }
          await shot(page, `${phone ? '97-H36' : '97-G81'}-${dungeon ? 'room' : 'jetty'}`);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
        });
      }

      // Purpose 3 (97-G82, 97-H36): at the panel's end the name and the book are still on the screen, over the words.
      test('the head stays in view while the rest scrolls', async ({ page }) => {
        await openPage(page, '&encounter=after&give=1');
        await headStays(page);
        await page.screenshot({ path: `test-results/layout-screens/${phone ? '97-H37' : '97-G82'}-scrolled-${size.width}-${scheme}.png` });
      });

      // Purpose 4 (SB7, "The panel"): the tap on the shrunk card, and the bar back.
      test('the place comes back whole and the encounter becomes a bar, and back', async ({ page }) => {
        await openPage(page, '&encounter=before&give=1');
        const shrunk = (await box(place(page))).height;
        await openPlace(page).click();
        await expect(stage(page)).toHaveCount(0);
        await expect(openPlace(page)).toHaveCount(0);
        expect((await box(place(page))).height).toBeGreaterThan(shrunk);
        const bar = page.getByRole('button', { name: 'Open the encounter: Two tide crabs' });
        await expect(bar).toBeInViewport({ ratio: 1 });
        // Free to tap: nothing is drawn over it, as the phone's bottom tabs would be.
        for (const end of ['top', 'bottom'] as const) {
          expect(await bar.evaluate((el, at) => {
            const r = el.getBoundingClientRect();
            return el.contains(document.elementFromPoint(r.left + r.width / 2, at === 'top' ? r.top + 4 : r.bottom - 4));
          }, end), `the bar's ${end} is not covered`).toBe(true);
        }
        await page.screenshot({ path: `test-results/layout-screens/97-encounter-bar-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await bar.click();
        await expect(stage(page).getByRole('heading', { name: 'Two tide crabs' })).toBeVisible();
        await expect(bars(page)).toHaveCount(0);
      });

      // Purpose 5: each waits as its own bar, a long name wraps, and the way back to the place is never covered.
      test('four waiting: one panel and three bars, the place’s card still free to tap', async ({ page }) => {
        await openPage(page, '&waiting=4');
        await expect(stage(page)).toHaveCount(1);
        await expect(bars(page)).toHaveCount(3);
        const last = await box(place(page));
        const first = await box(bars(page).first());
        expect(first.y).toBeGreaterThanOrEqual(last.y + last.height);
        await shot(page, '97-four-waiting');
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await openPlace(page).click();
        await expect(bars(page)).toHaveCount(4);
      });

      // Purpose 6 (SB6, SB7): the book opens the rules.
      test('the open book opens the encounter rules', async ({ page }) => {
        await openPage(page, '&encounter=before&give=1');
        await stage(page).getByRole('button', { name: 'Encounter rules' }).click();
        await expect(page.getByRole('group', { name: 'Encounters' }).getByText(/^Roll for surprise first/)).toBeVisible();
        await page.screenshot({ path: `test-results/layout-screens/97-encounter-rules-${size.width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose 7 (92-14).
      for (const dungeon of [false, true]) {
        test(`nothing waiting, ${dungeon ? 'in a numbered room' : 'at the jetty'}: only the place`, async ({ page }) => {
          await openPage(page, dungeon ? '&check=none&dungeon=1' : '');
          await expect(stage(page)).toHaveCount(0);
          await expect(bars(page)).toHaveCount(0);
          await page.screenshot({ path: `test-results/layout-screens/92-14-none-${dungeon ? 'room' : 'jetty'}-${size.width}-${scheme}.png` });
          expect(await layoutProblems(page)).toEqual([]);
        });
      }
    });
  }
}
