// The GM's place card in the book's own words (#1671; scene-build SB3; page 97, 97-G1 and 97-H2, approved 2026-12-21),
// in a real browser on the layout page's invented jetty (`&bookRows=1`, the frame's words; `long`, the messy one: the
// longest text, a name of 73 letters, 0 and 999), at 1180, 1024, 820, 1440 and 375 px, light and dark. In plain words:
//   * the words stand in the frame's order: read aloud, the rows and their list, the danger, the place's rule, the
//     person, the thing, the table;
//   * the danger's box has the accent at its left edge;
//   * every eye stands in one column at the right, 44 px, and covers no words;
//   * each heading folds its section (sfm-1, #2038; page 102, 102-G1, 102-G2 and 102-H1; `folds`, the long store): shut at
//     first, at least 56 px high, a hair rule between two, its words in the frame's colour, "1 shown" at its right;
//   * a box's tap covers the box, and the stat line in it is a button of its own that lies over it and takes its own tap;
//   * a name the pack links is the Link in text, over the box's tap, and opens what it names (#2355);
//   * a thing that a person here holds opens its details with Give at the foot (#2356);
//   * nothing is cut or runs out of the card, nothing scrolls sideways, and axe finds no serious problem.
// Each test saves its picture.
import { expect, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

async function openCard(page: Page, words: '1' | 'folds' | 'long') {
  await page.route('https://files.example/**', (route) => route.fulfill({ path: 'src/gallery/invented-harbour-map.svg', contentType: 'image/svg+xml' }));
  await page.goto(`/layout.html?as=gm&session=running&placePage=spot&map=added&party=six&caller=1&check=none&bookRows=${words}`);
  await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
  await expect(page.locator('.book-rows .eye-toggle').first()).toBeVisible();
  await expect(page.locator('section.marching .party-circle').first()).toBeVisible();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
  });
}

const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/layout-screens/gm-place-book-${name}.png`, fullPage: true });
const box = (page: Page, words: string) => page.locator('.book-rows__box').filter({ hasText: words });

/** Words that run out of the card's own words, or are cut there. */
const cut = (page: Page) =>
  page.locator('.book-rows').evaluate((rows) => {
    const { left, right } = rows.getBoundingClientRect();
    return [...rows.querySelectorAll<HTMLElement>('p, li, td, th, caption, h3, .book-rows__stat')]
      .filter((el) => {
        if (el.querySelector('.visually-hidden')) return false;
        const range = document.createRange();
        range.selectNodeContents(el);
        return [...range.getClientRects()].some((r) => r.width > 0 && (r.left < left - 1 || r.right > right + 1)) || el.scrollWidth > el.clientWidth + 1;
      })
      .map((el) => el.textContent);
  });

/** The eyes: one column, each 44 px, none over any words. */
async function eyesStand(page: Page) {
  const eyes = await page.locator('.book-rows .eye-toggle').evaluateAll((els) =>
    els.map((el) => {
      const eye = el.getBoundingClientRect();
      const row = el.closest('.book-rows__row, tr')!;
      const over = [...row.querySelectorAll('.book-rows__words, td:not(.book-rows__table-eye)')].some((words) => {
        const w = words.getBoundingClientRect();
        return w.right > eye.left + 1 && w.left < eye.right - 1;
      });
      return { width: eye.width, height: eye.height, right: Math.round(eye.right), inTable: !!el.closest('table'), over };
    }),
  );
  expect(eyes.length).toBeGreaterThan(3);
  for (const eye of eyes) {
    expect(eye.width).toBeGreaterThanOrEqual(44);
    expect(eye.height).toBeGreaterThanOrEqual(44);
    expect(eye.over).toBe(false);
  }
  expect(new Set(eyes.filter((e) => !e.inTable).map((e) => e.right)).size).toBe(1);
}

for (const width of [1180, 1024, 820, 1440, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the book's words on the GM's card (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: width === 820 ? 1180 : 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (97-G1, 97-H2): the card reads as the frame draws it, top to bottom, the danger's box edged in the accent.
      test('the jetty of the frame', async ({ page }) => {
        await openCard(page, '1');
        const tops = await page.locator('.book-rows').evaluate((rows) =>
          ['Black piles lean', 'Straw.', 'Bell buoy.', 'Ferryman.', 'Wants:', 'Danger.', 'Slick planks.', 'A tired smuggler', 'Burns under water', 'Nothing. The bell stills.'].map((words) => {
            const found = [...rows.querySelectorAll('p, li, td')].find((el) => el.textContent?.replace('➽', '').trim().startsWith(words) || (el.textContent ?? '').includes(` ${words}`));
            return found ? found.getBoundingClientRect().top : null;
          }),
        );
        expect(tops).not.toContain(null);
        expect([...tops].sort((a, b) => a! - b!)).toEqual(tops);
        await eyesStand(page);
        const edge = await box(page, 'Danger.').evaluate((el) => {
          const probe = document.createElement('div');
          probe.style.color = 'var(--accent)';
          el.appendChild(probe);
          const accent = getComputedStyle(probe).color;
          probe.remove();
          const { borderLeftWidth, borderTopWidth, borderLeftColor } = getComputedStyle(el);
          return { wider: parseFloat(borderLeftWidth) > parseFloat(borderTopWidth), accent: borderLeftColor === accent };
        });
        expect(edge).toEqual({ wider: true, accent: true });
        expect(await cut(page)).toEqual([]);
        await shot(page, `frame-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (102-G1): a long room is met as its headings, all shut, each a tap of at least 56 px across the card,
      // and the words before them and the page after them are in sight.
      test('the headings, all shut', async ({ page }) => {
        await openCard(page, 'folds');
        const folds = page.locator('.book-rows__fold');
        await expect(folds).toHaveText(['2 Drifting Lamps', 'Crack in the Floor', 'Salt Bins', 'Chalk Marks', 'Under the Bins']);
        await expect(page.getByText('Low beams (hung with old nets).', { exact: false })).toBeVisible();
        await expect(page.getByText('pp. 6-7')).toBeVisible();
        await expect(page.getByText('Two lit lamps drift', { exact: false })).toHaveCount(0);
        const drawn = await page.locator('.book-rows').evaluate((rows) => {
          const probe = document.createElement('div');
          probe.style.color = 'var(--book-subhead)';
          rows.appendChild(probe);
          const wanted = getComputedStyle(probe).color;
          probe.remove();
          const { left, right } = rows.getBoundingClientRect();
          return [...rows.querySelectorAll<HTMLElement>('.book-rows__fold')].map((fold) => {
            const at = fold.getBoundingClientRect();
            const section = getComputedStyle(fold.closest('.book-rows__section')!);
            return { high: at.height >= 56, wide: at.left <= left + 1 && at.right >= right - 1, rule: section.borderTopWidth, colour: getComputedStyle(fold).color === wanted };
          });
        });
        for (const fold of drawn) expect(fold).toEqual({ high: true, wide: true, rule: '1px', colour: true });
        await expect(page.locator('.book-rows__section').last()).toHaveCSS('border-bottom-width', '1px');
        // The words of every heading start 24 px from the card's edge, after the chevron.
        const starts = await page.locator('.book-rows__fold-name').evaluateAll((names) => names.map((name) => Math.round(name.getBoundingClientRect().left - name.closest('.book-rows')!.getBoundingClientRect().left)));
        expect(starts).toEqual([24, 24, 24, 24, 24]);
        expect(await cut(page)).toEqual([]);
        await shot(page, `folds-shut-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (102-G2, 102-H1; reading 2): two sections open, one under the other, their rows and eyes in the card's own
      // columns; the heading of a section shut again says that players see one of its rows, on the heading's line.
      test('two sections open, and one shut with a row shown', async ({ page }) => {
        await openCard(page, 'folds');
        const fold = (name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
        await fold('Chalk Marks').click();
        await page.getByRole('switch', { name: /^Show players: Nine tallies/ }).click();
        await fold('Chalk Marks').click();
        await expect(fold('Chalk Marks')).toHaveAccessibleName('Chalk Marks 1 shown');
        await fold('2 Drifting Lamps').click();
        await fold('Salt Bins').click();
        await expect(page.getByText('Four long bins of black oak', { exact: false })).toBeVisible();
        await eyesStand(page);
        const said = await fold('Chalk Marks').evaluate((el) => {
          const [name, shown] = ['.book-rows__fold-name', '.book-rows__shown'].map((part) => el.querySelector(part)!.getBoundingClientRect());
          return { sameLine: Math.abs(name!.top + name!.height / 2 - (shown!.top + shown!.height / 2)) < 4, atRight: Math.abs(shown!.right - el.getBoundingClientRect().right) < 1 };
        });
        expect(said).toEqual({ sameLine: true, atRight: true });
        expect(await cut(page)).toEqual([]);
        await shot(page, `folds-open-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (reading 2; messy data): a heading of several lines with an eye of its own keeps "1 shown" whole beside
      // its words; a heading with nothing under it is no button, and its words stand in line with the others'.
      test('the longest heading, shut with a row shown', async ({ page }) => {
        await openCard(page, 'long');
        const fold = page.getByRole('button', { name: /^Under the seaward half/ });
        await fold.click();
        await page.getByRole('switch', { name: /^Show players: Saltmarshwatchtower\S+ is cut/ }).click();
        await fold.click();
        await expect(fold).toHaveAccessibleName(/not pegged 1 shown$/);
        await expect(page.getByRole('button', { name: /^The landward half/ })).toHaveCount(0);
        const names = await page.locator('.book-rows__fold-name').evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().left)));
        expect(names).toHaveLength(2);
        expect(names[1]).toBe(names[0]);
        const shown = (await fold.locator('.book-rows__shown').boundingBox())!;
        expect(shown.height).toBeLessThan(32);
        await eyesStand(page);
        expect(await cut(page)).toEqual([]);
        await fold.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `test-results/layout-screens/gm-place-book-heading-long-${width}-${scheme}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });

      // Purpose (ticket #1671: "the longest invented text reads well"): the longest words, names and numbers stay whole
      // inside the card, its one section open, and the eyes keep their column.
      test('the longest invented text', async ({ page }) => {
        await openCard(page, 'long');
        await page.getByRole('button', { name: /^Under the seaward half/ }).click();
        await expect(page.getByText('999 eels').first()).toBeVisible();
        await expect(page.getByText('The last line says who paid.', { exact: false })).toBeVisible();
        await eyesStand(page);
        expect(await cut(page)).toEqual([]);
        await shot(page, `long-${width}-${scheme}`);
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    });
  }
}

// Purpose: while the eyes are still being read their place is kept, so no row moves under a finger when they come. The
// gallery draws the same words with the eyes and without them.
test('no row moves when the eyes come', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/gallery.html?theme=light');
  const rows = page.locator('#book-rows .book-rows');
  await expect(rows).toHaveCount(10);
  await page.evaluate(() => document.fonts.ready);
  await expect(rows.nth(0).getByRole('switch').first()).toBeVisible();
  await expect(rows.nth(2).getByRole('switch')).toHaveCount(0);
  const heights = await rows.evaluateAll((all) => all.map((el) => Math.round(el.getBoundingClientRect().height)));
  expect(heights[2]).toBe(heights[0]);
});

// Purpose (92-6): an eye's tap opens it at once, and the eye alone glows; no toast stands over the page.
test('an eye’s tap opens it, with its glow and no toast', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openCard(page, '1');
  const eye = page.getByRole('switch', { name: 'Show players: Straw' });
  await eye.click();
  await expect(eye).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('.book-rows__glow').filter({ has: eye })).toHaveClass(/reveal-glow/);
  await expect(page.locator('.toast')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/layout-screens/gm-place-book-eye-tapped-1180.png' });
});

for (const width of [1180, 375] as const) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the linked names (${width} px, ${scheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme: scheme, reducedMotion: 'reduce' });

      // Purpose (#2355; 55-8 A): each name the packs can open is the Link in text, dotted in the accent and not bold, with
      // a tap at least 44 px each way; one that nothing answers is words. In the danger's box the creature's name takes
      // its own tap, over the box's, and the box keeps the rest of its line: the stat block opens, not the encounter.
      test('take their own taps over the row’s', async ({ page }) => {
        await openCard(page, '1');
        const links = page.locator('.book-rows .link-in-text');
        await expect(links).toHaveText(['ferryman', 'What rises', 'drowned lantern', 'tide crabs']);
        await expect(page.locator('.book-rows .book-rows__name')).toHaveCount(0);
        const drawn = await links.evaluateAll((all) =>
          all.map((link) => {
            const probe = document.createElement('span');
            probe.style.color = 'var(--accent)';
            link.parentElement!.appendChild(probe);
            const accent = getComputedStyle(probe).color;
            probe.remove();
            const style = getComputedStyle(link);
            const over = getComputedStyle(link, '::after');
            return { accent: style.color === accent, dotted: style.textDecorationStyle === 'dotted', light: style.fontWeight === getComputedStyle(link.parentElement!).fontWeight, high: link.getBoundingClientRect().height >= 43.5, wide: Math.max(link.getBoundingClientRect().width, parseFloat(over.width)) >= 43.5 };
          }),
        );
        for (const link of drawn) expect(link).toEqual({ accent: true, dotted: true, light: true, high: true, wide: true });
        const crabs = links.last();
        await crabs.scrollIntoViewIfNeeded();
        const at = (await crabs.boundingBox())!;
        const hit = (x: number, y: number) => page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.className ?? '', [x, y]);
        expect(await hit(at.x + at.width / 2, at.y + at.height / 2)).toBe('link-in-text');
        const danger = (await box(page, 'Danger.').boundingBox())!;
        expect(await hit(danger.x + 12, danger.y + 8)).toBe('book-rows__tap');
        await shot(page, `links-${width}-${scheme}`);
        await crabs.click();
        await expect(page.getByRole('dialog')).toContainText('A clicking shore scavenger.');
      });

      // Purpose (#2356; Francis, 28 Dec 2026): the box of a thing that a person here holds opens its details with Give at the
      // foot, the one accent, as wide as the card's words and with the open hand before its word; Give opens the Give sheet.
      test('and a held thing’s details, with Give at the foot', async ({ page }) => {
        await openCard(page, '1');
        await page.getByRole('button', { name: 'Open Drowned lantern', exact: true }).click();
        const details = page.getByRole('dialog', { name: 'Drowned lantern' });
        const give = details.locator('.button-primary');
        await expect(give).toHaveText('Give');
        await expect(give.locator('svg')).toHaveCount(1);
        const name = `held-details-${width}-${scheme}`;
        await waitForSettled(page, name);
        const [foot, body] = [(await give.boundingBox())!, (await details.locator('.book-detail__body').boundingBox())!];
        expect(Math.abs(foot.width - body.width)).toBeLessThanOrEqual(1);
        expect(foot.height).toBeGreaterThanOrEqual(44);
        expect(foot.y).toBeGreaterThanOrEqual(body.y + body.height);
        await page.screenshot({ path: `test-results/layout-screens/gm-place-book-${name}.png` });
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
        await give.click();
        await expect(page.getByRole('dialog', { name: 'Give the drowned lantern' })).toBeVisible();
      });
    });
  }
}

// Purpose (#2486; Francis, 2026-12-29): a stat line in a box of the place has the encounter card's look (97-G13): its labels
// in the book-label colour, its values in the ink, no box of its own, a bracket on the line of its die; the longest too.
for (const width of [1180, 375] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`a stat line's look (${width} px, ${colorScheme})`, () => {
      test.use({ viewport: { width, height: 820 }, colorScheme, reducedMotion: 'reduce' });
      for (const words of ['1', 'long'] as const) {
        test(`labels, values, no box: ${words}`, async ({ page }) => {
          await openCard(page, words);
          // The long one's danger stands under a heading, shut at first.
          if (words === 'long') await page.locator('.book-rows__fold').first().click();
          const line =page.locator('.book-rows__stat--tap').first();
          await line.scrollIntoViewIfNeeded();
          await expect(line.locator('.stat-block__label').first()).toHaveText('AC');
          const look = await line.evaluate((el) => {
            const probe = document.createElement('span');
            probe.style.color = 'var(--book-label)';
            el.append(probe);
            const label = getComputedStyle(probe).color;
            probe.style.color = 'var(--ink)';
            const ink = getComputedStyle(probe).color;
            probe.remove();
            const own = getComputedStyle(el);
            return {
              labels: [...el.querySelectorAll('.stat-block__label')].every((l) => getComputedStyle(l).color === label),
              values: own.color === ink,
              shade: own.backgroundColor,
              border: own.borderTopWidth,
              diceApart: [...el.querySelectorAll('.stat-block__die')].filter((d) => d.getClientRects().length > 1).length,
            };
          });
          expect(look).toEqual({ labels: true, values: true, shade: 'rgba(0, 0, 0, 0)', border: '0px', diceApart: 0 });
          expect(await cut(page)).toEqual([]);
          await page.locator('.book-rows__box').filter({ has: line }).screenshot({ path: `test-results/layout-screens/stat-line-${words}-${width}-${colorScheme}.png` });
        });
      }
    });
  }
}

test.describe('a box’s taps', () => {
  test.use({ viewport: { width: 375, height: 820 }, reducedMotion: 'reduce' });

  // Purpose: the whole box answers a finger, and the stat line in it answers for itself: a tap in the box's corner
  // starts the encounter; a tap on the middle of the stat line opens the creature and starts nothing.
  test('the box takes a tap anywhere, the stat line takes its own', async ({ page }) => {
    await openCard(page, '1');
    const danger = box(page, 'Danger.');
    await danger.scrollIntoViewIfNeeded();
    const at = (await danger.boundingBox())!;
    const hit = (x: number, y: number) => page.evaluate(([px, py]) => document.elementFromPoint(px!, py!)?.closest('button')?.className ?? '', [x, y]);
    expect(await hit(at.x + 12, at.y + 8)).toBe('book-rows__tap');
    expect(await hit(at.x + at.width - 12, at.y + at.height - 8)).toBe('book-rows__tap');
    const stat = (await danger.locator('.book-rows__stat--tap').boundingBox())!;
    expect(stat.height).toBeGreaterThanOrEqual(44);
    expect(await hit(stat.x + stat.width / 2, stat.y + stat.height / 2)).toContain('book-rows__stat--tap');
    await danger.locator('.book-rows__stat--tap').click();
    await expect(page.getByRole('dialog')).toContainText('A clicking shore scavenger.');
    await shot(page, 'creature-375');
  });
});
