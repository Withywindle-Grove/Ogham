// The Scene's header, the ⋯ menu and Resume (scene-build SB2; #1670; page 97: 97-G1, 97-G2, 97-G40, 97-P3, 97-U1, approved
// 2026-12-21; the phone's 97-H1, 97-H9 by Claude), in a real browser on the layout page's invented harbour, for the GM
// and a player, at 1180, 1024, 820, 1440 and 375 px, light and dark. (It was the Scene band's file; the band went with
// #1670.) What it checks, in plain words:
//   * the header holds, left to right, ≡ and Notices, the session and its turn, the time diagram, the day, ⋯ and "!"; on a
//     phone the session and the day stand on a line of their own under them; no place, campaign or Messages button in it;
//   * "Session 12, turn 148" and "Day 999" with a long date keep every word whole at 375 px, and cover nothing;
//   * "Catching up…" stands in the time diagram's place and hides no word;
//   * the GM's ⋯ menu has the spec's rows in order, each with an icon; the row that opened a gone screen is gone;
//   * paused, the Move on tile is Resume, the page's one accent; one tap and the session runs;
//   * nothing stands between the header and the page, also after a turn that brought nothing (pts-14, #1681);
//   * a fact's value in a narrow tile keeps one line (mc-39b), in town, where the page keeps its facts;
//   * nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTimeOptions } from './depart.ts';
import { stepTile } from './gmTiles.ts';
import { openTab } from './playerTabs.ts';

const DUNGEON = 'placePage=spot&map=added&party=six&caller=1&check=none&dungeon=1&scene=messy';

async function openScene(page: Page, as: 'gm' | 'player', query: string) {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=${as}&${query}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  if (as === 'player') await openTab(page, 'Scene');
  await expect(page.locator('.scene-bar__date')).toBeVisible();
  await expect(page.locator(as === 'gm' ? '.scene-page' : '.players-page')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const row = (page: Page) => page.locator('.top-row').first();
/** The visible accents on the page (one accent a screen). */
const accents = (page: Page) => page.locator('.button-primary:visible, .raised-tile--accent:visible');
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/scene-header-${name}.png` });

interface Placed {
  name: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The header's parts as they stand: the words by their own text's box, so a stretched element measures nothing extra. */
const parts = (page: Page) =>
  row(page).evaluate((el): Placed[] => {
    const read = (name: string, target: Element | null, words: boolean): Placed[] => {
      if (!target) return [];
      let box = target.getBoundingClientRect();
      if (words) {
        const texts = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
        const rects: DOMRect[] = [];
        for (let node = texts.nextNode(); node; node = texts.nextNode()) {
          if (node.parentElement?.closest('.visually-hidden')) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          rects.push(...range.getClientRects());
        }
        const [left, top] = [Math.min(...rects.map((r) => r.left)), Math.min(...rects.map((r) => r.top))];
        box = new DOMRect(left, top, Math.max(...rects.map((r) => r.right)) - left, Math.max(...rects.map((r) => r.bottom)) - top);
      }
      return [{ name, left: box.left, right: box.right, top: box.top, bottom: box.bottom }];
    };
    return [
      ...read('start', el.querySelector('.top-row__group:not(.top-row__group--end)'), false),
      ...read('session', el.querySelector('.scene-bar__session'), true),
      ...read('diagram', el.querySelector('.top-row__diagram > *'), false),
      ...read('date', el.querySelector('.scene-bar__date'), true),
      ...read('end', el.querySelector('.top-row__group--end'), false),
    ];
  });

/** No two parts touch, and each stands inside the window. */
async function apart(page: Page) {
  const all = await parts(page);
  expect(all.map((p) => p.name)).toEqual(['start', 'session', 'diagram', 'date', 'end']);
  const width = page.viewportSize()!.width;
  for (const [i, a] of all.entries()) {
    expect(a.left, a.name).toBeGreaterThanOrEqual(0);
    expect(a.right, a.name).toBeLessThanOrEqual(width);
    for (const b of all.slice(i + 1)) {
      const covers = a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
      expect(covers, `${a.name} over ${b.name}`).toBe(false);
    }
  }
  // No word is cut: each place shows the whole of its words.
  expect(await row(page).locator('.top-row__words, .scene-bar__session, .scene-bar__date').evaluateAll((els) => els.filter((el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent))).toEqual([]);
  return Object.fromEntries(all.map((p) => [p.name, p])) as Record<string, Placed>;
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the Scene's header (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });
      const phone = width === 375;

      for (const as of ['gm', 'player'] as const) {
        // Purpose (SB2, SB14; 97-G2, 97-P3, 97-H1): the parts stand in the frame's order on one line, on a phone the words
        // under it; every word is whole, with a long date too; no campaign's or place's name and no Messages in the row.
        test(`its parts and their words, ${as === 'gm' ? 'the GM’s' : 'a player’s'}`, async ({ page }) => {
          await openScene(page, as, `session=running&${DUNGEON}`);
          await expect(row(page).locator('.scene-bar__session')).toHaveText('Session 12, turn 148');
          await expect(row(page).locator('.scene-bar__date')).toHaveText('Day 2');
          await expect(row(page).locator('.time-diagram')).toBeVisible();
          await expect(row(page).getByRole('button', { name: /^Messages/ })).toHaveCount(0);
          await expect(row(page).getByText('The Drowned Marches', { exact: false })).toHaveCount(0);
          const placed = async () => {
            const at = await apart(page);
            expect(at.start!.right).toBeLessThanOrEqual(at.diagram!.left + 0.5);
            expect(at.diagram!.right).toBeLessThanOrEqual(at.end!.left + 0.5);
            if (phone) {
              for (const words of [at.session!, at.date!]) expect(words.top).toBeGreaterThanOrEqual(Math.max(at.start!.bottom, at.end!.bottom) - 1);
              expect(at.session!.left).toBeLessThan(at.date!.left);
            } else {
              expect(at.session!.right).toBeLessThanOrEqual(at.diagram!.left + 0.5);
              expect(at.date!.left).toBeGreaterThanOrEqual(at.diagram!.right - 0.5);
              // The diagram is the row's middle (97-G2).
              if (width >= 1180) expect(Math.abs((at.diagram!.left + at.diagram!.right) / 2 - width / 2)).toBeLessThanOrEqual(2);
            }
          };
          await placed();
          await shot(page, `${as}-${width}-${scheme}`);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);

          // Messy data: day 999 with its date beside "Session 12, turn 148".
          await row(page).locator('.scene-bar__date').evaluate((el) => {
            const day = el.querySelector('.scene-bar__day')!;
            day.textContent = 'Day 999';
            day.after(', 28 Thawmonth');
          });
          await expect(row(page).locator('.scene-bar__date')).toHaveText('Day 999, 28 Thawmonth');
          await placed();
          await shot(page, `${as}-long-${width}-${scheme}`);
          expect(await layoutProblems(page)).toEqual([]);
        });
      }

      // Purpose (SB2, the ⋯ menu; 97-G2): the rows in the spec's order, each with its icon and no second line, whole in the
      // window; the rows of the old menu that lead nowhere now are gone.
      test('the GM’s ⋯ menu', async ({ page }) => {
        await openScene(page, 'gm', 'placePage=spot&session=running&daylight=1&marks=all');
        await openTimeOptions(page);
        const items = page.locator('.top-row .more-menu__section--items').first().getByRole('button');
        await expect(items).toHaveText(['End expedition', 'End session', 'Rest', 'Camp', 'Grant XP', 'Advance time', 'Timers', 'Split party', 'Hooks and rumours', 'Exploration Wilderness']);
        await expect(items.locator('svg')).toHaveCount(10);
        await expect(items.locator('.more-menu__sub')).toHaveCount(0);
        const panel = (await page.locator('.top-row .more-menu__panel').boundingBox())!;
        expect(panel.x).toBeGreaterThanOrEqual(0);
        expect(panel.x + panel.width).toBeLessThanOrEqual(width);
        await shot(page, `menu-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (SB2, "Between sessions"; 97-G40): paused, the page stays as it was left and the Move on tile is Resume, the
      // one accent; one tap, and the turn stands in the header again and Move on is back.
      test('Resume starts the next session with one tap', async ({ page }) => {
        await openScene(page, 'gm', `session=paused&${DUNGEON}`);
        const resume = page.locator('.scene-page').getByRole('button', { name: 'Resume session' });
        await expect(resume).toHaveText('Resume');
        await expect(accents(page)).toHaveText(['Resume']);
        await expect(row(page).locator('.scene-bar__session')).toHaveText('Session 12');
        await expect(page.locator('.scene-page').getByRole('button', { name: 'Move on' })).toHaveCount(0);
        await shot(page, `resume-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
        await resume.click();
        await expect(accents(page)).toHaveText(['Move on']);
        await expect(row(page).locator('.scene-bar__session')).toHaveText('Session 13, turn 148');
      });
    });
  }
}

for (const width of [1180, 375] as const) {
  test.describe(`the Scene's header while it catches up, and what stands under it (${width} px)`, () => {
    test.use({ viewport: { width, height: 820 }, reducedMotion: 'reduce' });

    // Purpose (#1281; page 71, P3): the same on the GM's Scene, where the pill once cut the title beside it to "Th…" at
    // 375 px: no title stands there, the pill's own words are whole, and every other word stays whole and in its place.
    test('the GM’s “Catching up…” hides no word', async ({ page }) => {
      await openScene(page, 'gm', `session=running&${DUNGEON}&net=live`);
      const before = await apart(page);
      await page.evaluate(() => {
        (window as unknown as { harnessNet?: string }).harnessNet = 'scene_for_gm';
        window.dispatchEvent(new Event('focus'));
      });
      const pill = row(page).getByRole('button', { name: 'Catching up…' });
      await expect(pill).toBeVisible();
      await expect(row(page).locator('.time-diagram')).toHaveCount(0);
      await expect(row(page).locator('.top-row__title')).toHaveCount(0);
      expect(await pill.evaluate((el) => [el, ...el.querySelectorAll<HTMLElement>('*')].filter((part) => part.clientWidth > 1 && part.scrollWidth > part.clientWidth + 1).length)).toBe(0);
      const during = await apart(page);
      for (const name of ['start', 'session', 'date', 'end']) expect(Math.abs(during[name]!.left - before[name]!.left), name).toBeLessThanOrEqual(1);
      await shot(page, `gm-catching-up-${width}`);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (#1670's fourth "done when"): "Catching up…" takes the time diagram's place, so the session, the day and the
    // buttons stay whole; tapped, its sentence shows.
    test('“Catching up…” hides no word', async ({ page }) => {
      await openScene(page, 'player', `session=running&${DUNGEON}&reads=live`);
      const before = await apart(page);
      await page.evaluate(() => {
        (window as unknown as { harnessReads?: string }).harnessReads = 'hold';
        window.dispatchEvent(new Event('focus'));
      });
      const pill = row(page).getByRole('button', { name: 'Catching up…' });
      await expect(pill).toBeVisible();
      await expect(row(page).locator('.time-diagram')).toHaveCount(0);
      const during = await apart(page);
      for (const name of ['start', 'session', 'date', 'end']) expect(Math.abs(during[name]!.left - before[name]!.left), name).toBeLessThanOrEqual(1);
      expect((await pill.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
      await shot(page, `catching-up-${width}`);
      await pill.click();
      await expect(page.getByText('Showing what this device saw last time. Fresh values are on the way.')).toBeVisible();
      await shot(page, `catching-up-open-${width}`);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
    });

    // Purpose (SB2; pts-14, #1681): the page starts right under the header: no band, no empty card, no "nothing due" line,
    // also after a turn that brought nothing.
    test('nothing between the header and the page', async ({ page }) => {
      await openScene(page, 'gm', 'placePage=spot&session=running&waiting=4');
      await expect(page.locator('.place-page__name')).toBeVisible();
      await (await stepTile(page)).click();
      await expect(row(page).locator('.scene-bar__session')).toHaveText(/, turn 2$/);
      await expect(page.getByText(/nothing due/)).toHaveCount(0);
      const between = await page.evaluate(() => {
        const [foot, head] = [document.querySelector('.top-row')!.getBoundingClientRect().bottom, document.querySelector('.scene-page')!.getBoundingClientRect().top];
        const drawn = [...document.querySelectorAll('.gm__main *, .time-strip')].filter((el) => {
          const box = el.getBoundingClientRect();
          return !el.closest('.scene-page, .toasts, .visually-hidden') && !el.querySelector('.scene-page') && box.width > 0 && box.height > 0 && box.bottom > foot && box.top < head;
        });
        return { drawn: drawn.map((el) => el.className), gap: head - foot };
      });
      expect(between.drawn).toEqual([]);
      expect(between.gap).toBeLessThanOrEqual(48);
      // The one main color is the Done of the encounter panel over the place's card; Move on is quiet (std-26, #2457).
      await expect(accents(page)).toHaveText(['Done']);
      expect(await layoutProblems(page)).toEqual([]);
    });
  });
}

// Purpose (mc-39b, "a fact's value never wraps"; tv-1): in a narrow tile a value stays on ONE line inside its tile. One that overruns
// at the large size drops one step (data-fit="smaller"); one that still overruns is cut with an ellipsis. The whole value
// stays in the tile's name. The tile is narrowed and the value's words set by the test (the quay's own facts fit their
// tiles at these widths). In town: the GM's page keeps its facts there (gpp-4).
test.describe('a fact value in a narrow tile (1024 px)', () => {
  test.use({ viewport: { width: 1024, height: 768 } });
  test('keeps one line inside its tile: one step smaller, then cut', async ({ page }) => {
    await page.goto('/layout.html?as=gm&town=town');
    await page.getByRole('button', { name: /The Reedmouth Quay/ }).click();
    const tile = page.getByRole('group', { name: 'Scene facts' }).getByRole('button').first();
    await expect(tile).toBeVisible();
    await expect(page.locator('.skeleton')).toHaveCount(0);
    // Each value is set with a new width, so the tile's resize measures it again (its fit lands a frame or two later).
    let width = 148;
    const measure = () =>
      tile.evaluate((el) => {
        const value = el.querySelector('.scene-fact__value-text') as HTMLElement;
        const style = getComputedStyle(value);
        const box = value.getBoundingClientRect();
        const tileBox = el.getBoundingClientRect();
        return {
          lines: Math.round(box.height / parseFloat(style.lineHeight)),
          inside: box.right <= tileBox.right + 0.5,
          smaller: value.dataset.fit === 'smaller',
          cut: value.scrollWidth > value.clientWidth + 1 && style.textOverflow === 'ellipsis',
          size: parseFloat(style.fontSize),
        };
      });
    const fit = async (words: string) => {
      width += 3;
      await tile.evaluate(
        (el, [text, px]) => {
          (el as HTMLElement).style.width = `${px}px`;
          (el.querySelector('.scene-fact__value-text') as HTMLElement).textContent = text as string;
        },
        [words, width] as const,
      );
    };
    await fit('Fair');
    await expect.poll(measure).toMatchObject({ lines: 1, inside: true, smaller: false, cut: false });
    await fit('Ash’s torch, half burnt');
    await expect.poll(measure).toMatchObject({ lines: 1, inside: true, smaller: true });
    expect((await measure()).size).toBeGreaterThanOrEqual(16);
    await fit('A grey, drowning rain that comes sideways off the lantern coast');
    await expect.poll(measure).toMatchObject({ lines: 1, inside: true, smaller: true, cut: true });
  });
});
