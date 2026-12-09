// The book's one look on the Player tab and the screens cef-10 reaches (spec docs/specs/creation-entry-format.md, CEF4,
// #707; rulings cef-1, cef-7, cef-10, cef-11; page 70's G2 for the Player tab, approved 2026-12-06; cef-10's screens
// have no frame and are approved from these pictures at sitting C). At 1180 × 820, 1440 × 900 and 375 × 812, light and
// dark, each screen as the layout page opens it with invented data. Purposes, in plain words:
//   1. Every book sub-heading on the screen (`.book-subhead`, and the screens' own headings that read its tokens) is
//      700, in ink in light and in the muted colour in dark; every book label is in the book label's colour.
//   2. Labelled lines that follow each other sit 8 px apart.
//   3. The stock table's title bar keeps its letter-spacing (the token holding its old value).
//   4. The page's own checks (44 px targets 8 px apart, no sideways scroll, nothing under 14 px) and axe find nothing.
// It saves a picture of each in test-results/layout-screens/cef10-<screen>-<size>-<scheme>.png for sitting C. Every
// name is invented (hard rule 2).
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems, waitForSettled } from './checks.ts';

type Scheme = 'light' | 'dark';
const SIZES = [
  { name: 'tablet', width: 1180, height: 820 },
  { name: 'pc', width: 1440, height: 900 },
  { name: 'phone', width: 375, height: 812 },
] as const;

/** Every heading that reads the book sub-heading's look (bookFaces.css and the twelve CSS readers CEF1 moved). */
const SUBHEADS = [
  '.book-subhead',
  '.book-type .pick-group__title',
  '.book-type .campaign-fields__legend',
  '.where-to__heading',
  '.players-page__heading',
  '.find-card__head',
  '.waiting-card__title',
  '.place-page__heading',
  '.keeper-box__heading',
  '.marching__title',
  '.stash__head',
  '.call-card__heading',
].join(', ');

async function open(page: Page, url: string, size: (typeof SIZES)[number], scheme: Scheme) {
  if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
  await page.setViewportSize({ width: size.width, height: size.height });
  await page.goto(url);
}

/** What breaks the book's look inside `scope`: each fault in words, so a failure names the element. */
async function lookProblems(scope: Locator, scheme: Scheme, subheads: string) {
  return scope.evaluate(
    (root, { scheme, subheads }) => {
      const token = (el: Element, t: string) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${t})`;
        el.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      };
      const seen = (el: Element) => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === 'fixed';
      const name = (el: Element) => `"${(el.textContent ?? '').trim().slice(0, 30)}" (${el.className})`;
      const faults: string[] = [];
      const heads = [...root.querySelectorAll(subheads)].filter(seen);
      for (const h of heads) {
        const s = getComputedStyle(h);
        const want = token(h.parentElement!, scheme === 'light' ? '--ink' : '--muted');
        if (s.fontWeight !== '700') faults.push(`${name(h)} weight ${s.fontWeight}`);
        // The stock table's item name is a quiet button, not a heading: it reads the colour only (CEF1's note).
        if (s.color !== want) faults.push(`${name(h)} colour ${s.color}, not ${want}`);
      }
      const labels = [...root.querySelectorAll('.book-line > .book-label')].filter(seen);
      for (const l of labels) {
        const want = token(l.parentElement!, '--book-label');
        if (getComputedStyle(l).color !== want) faults.push(`${name(l)} label colour ${getComputedStyle(l).color}, not ${want}`);
      }
      const lines = [...root.querySelectorAll('.book-line')].filter(seen);
      let pairs = 0;
      for (const line of lines) {
        const next = line.nextElementSibling;
        if (!next || !next.classList.contains('book-line') || next.classList.contains('book-line--sub') || !seen(next)) continue;
        // Two lines side by side (an item's Cost and Weight) are a row, not a pair one under the other.
        if (next.getBoundingClientRect().left >= line.getBoundingClientRect().right - 1) continue;
        const gap = next.getBoundingClientRect().top - line.getBoundingClientRect().bottom;
        pairs += 1;
        if (Math.abs(gap - 8) > 0.6) faults.push(`${name(line)} then ${name(next)}: ${gap.toFixed(1)} px apart`);
      }
      return { faults, heads: heads.length, labels: labels.length, pairs };
    },
    { scheme, subheads },
  );
}

async function settle(page: Page, box: Locator) {
  await expect(box).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await waitForSettled(page, 'cef-10');
}

/** One screen: how to open it, and the part of it the book's look is checked in. */
interface Screen {
  id: string;
  open: (page: Page, size: (typeof SIZES)[number], scheme: Scheme) => Promise<Locator>;
  /** At least this many sub-headings and pairs of lines, so the check never passes on an empty screen. */
  heads?: number;
  pairs?: number;
  labels?: number;
}

const SCREENS: Screen[] = [
  {
    // cef-1 on the Player tab: a class's entry, opened from Details' Class line, reads as it did at creation.
    id: 'player-class-entry',
    heads: 1,
    pairs: 1,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&p1=details', size, scheme);
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await expect(page.locator('.player-level')).toBeVisible();
      const fold = page.getByRole('region', { name: 'Details' }).getByRole('button', { name: 'Details' });
      await fold.scrollIntoViewIfNeeded();
      await fold.click();
      await page.getByRole('button', { name: 'Class: Lantern Warden. Open' }).click();
      const entry = page.getByRole('dialog').last();
      await settle(page, entry);
      return entry;
    },
  },
  {
    // G2 of page 70: a kindred opened from the Player tab, ending with Got it alone at the right, no rule over it.
    id: 'player-kindred-entry',
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&p1=details', size, scheme);
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await expect(page.locator('.player-level')).toBeVisible();
      const fold = page.getByRole('region', { name: 'Details' }).getByRole('button', { name: 'Details' });
      await fold.scrollIntoViewIfNeeded();
      await fold.click();
      await page.getByRole('button', { name: 'Kindred: Bog folk. Open' }).click();
      const entry = page.getByRole('dialog').last();
      await settle(page, entry);
      const foot = await entry.locator('.entry-panel__foot, .dialog__got-it').last().evaluate((f) => ({
        rule: getComputedStyle(f).borderTopStyle,
        buttons: [...f.querySelectorAll('button')].map((b) => b.textContent),
      }));
      expect(foot).toEqual({ rule: 'none', buttons: ['Got it'] });
      return entry;
    },
  },
  {
    // The Details lines on the Player tab (labelled lines).
    id: 'player-details',
    labels: 3,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&p1=details', size, scheme);
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await expect(page.locator('.player-level')).toBeVisible();
      const details = page.getByRole('region', { name: 'Details' });
      const fold = details.getByRole('button', { name: 'Details' });
      await fold.scrollIntoViewIfNeeded();
      await fold.click();
      await settle(page, details);
      return details;
    },
  },
  {
    // The knowledge sheet: a section opened, its place names as sub-headings.
    id: 'knowledge',
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?knowledge=1', size, scheme);
      const sheet = page.getByRole('dialog', { name: 'The Drowned Harbour: Knowledge' });
      await sheet.getByText('What everyone knows', { exact: true }).click();
      await settle(page, sheet);
      return sheet;
    },
  },
  {
    // The GM's stock table in a shop's sheet: its headings and lines; its title bar's spacing unchanged (3, below).
    id: 'stock-table',
    heads: 1,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=gm&gmTown=under&townPlaces=8&stock=3', size, scheme);
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      const places = page.locator('.place-page__card').getByRole('group', { name: 'Places in town' });
      await expect(places.getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
      const all = places.getByRole('button', { name: 'Show all 8' });
      if (await all.isVisible()) await all.click();
      await places.getByRole('button', { name: 'Open 3. The Reed Market' }).click();
      const sheet = page.getByRole('dialog').last();
      await expect(sheet.getByRole('table', { name: 'Market goods' })).toBeVisible();
      await settle(page, sheet);
      return sheet;
    },
  },
  {
    // A player's Scene with Where to?: its heading and the place's headings.
    id: 'where-to',
    heads: 1,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&placePage=spot&session=running&ways=1', size, scheme);
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
      const where = page.getByRole('region', { name: 'Where to?' }).first();
      await settle(page, where);
      return page.locator('body');
    },
  },
  {
    // A fact's pop-up on the players' Scene: its labelled lines.
    id: 'scene-fact',
    pairs: 1,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&placePage=spot&session=running&ways=1', size, scheme);
      await page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ }).click();
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Scene' }).click();
      await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Encounter check/ }).click();
      const pop = page.getByRole('dialog').last();
      await settle(page, pop);
      return pop;
    },
  },
  {
    // An item's sheet from the Pack (Add item's and the Pack's entry for a thing): Qualities and its lines.
    id: 'item-sheet',
    heads: 1,
    pairs: 3,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&fx2item=1', size, scheme);
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Pack' }).click();
      await page.getByRole('button', { name: /^Reed sling/ }).first().click();
      const sheet = page.getByRole('region', { name: 'Reed sling' });
      await settle(page, sheet);
      return sheet;
    },
  },
  {
    // Creation's Class step and a class's entry opened from its row (review of PR 713, nit 3): the step's group
    // titles in the book's look, and the entry's sub-headings and lines.
    id: 'creation-class',
    heads: 1,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=new&creation=full', size, scheme);
      const h1 = page.getByRole('heading', { level: 1 }).first();
      await page.getByRole('button', { name: /The Fen Census/ }).click();
      await page.getByRole('button', { name: 'Create your character' }).click();
      await page.getByRole('button', { name: /^Guided/ }).click();
      await page.getByRole('checkbox', { name: 'Pick Kindred, then calling' }).click();
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByLabel('Wit', { exact: true }).fill('10');
      await page.getByLabel('Lore', { exact: true }).fill('13');
      await page.getByRole('button', { name: 'Next', exact: true }).click();
      await page.getByRole('checkbox', { name: 'Pick Stone kin' }).click();
      await expect(h1).toHaveText('Class');
      await page.getByRole('button', { name: 'Reed Witch', exact: true }).click();
      await settle(page, page.locator('.entry-panel, .dialog').last());
      return page.locator('body');
    },
  },
  {
    // A spell's entry from the Magic tab (review of PR 713, nit 3).
    id: 'magic-spell-entry',
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&magic=1', size, scheme);
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await page.getByRole('button', { name: 'Magic', exact: true }).click();
      await page.getByRole('region', { name: 'Spells', exact: true }).getByRole('button', { name: /^The long lantern/ }).first().click();
      const entry = page.getByRole('dialog', { name: /^The long lantern/ });
      await settle(page, entry);
      return entry;
    },
  },
  {
    // Add item, one thing chosen (review of PR 713, nit 3): its labelled lines.
    id: 'add-item',
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&coin=1', size, scheme);
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'Pack' }).click();
      await page.getByRole('button', { name: 'Add item' }).first().click();
      await page.getByLabel('Search items').fill('storm');
      await page.getByRole('button', { name: /Storm lantern/ }).click();
      await expect(page.getByLabel('Cost')).toHaveValue('4 herons');
      const sheet = page.getByRole('region', { name: 'Add an item' });
      await settle(page, sheet);
      return sheet;
    },
  },
  {
    // At hand's pop-up for a burning light on the Player tab (frame M2n; review of PR 713, Important 2): "Light" and
    // "Refills", 8 px apart.
    id: 'at-hand-light',
    pairs: 1,
    labels: 2,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&p1=1', size, scheme);
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.getByRole('region', { name: 'At hand' }).getByRole('button', { name: 'Storm lantern', exact: true }).click();
      const pop = page.getByRole('dialog').last();
      await settle(page, pop);
      return pop;
    },
  },
  {
    // A status's pop-up on the Player tab (frame M2k; review of PR 713, Important 2): "Source" as a labelled line.
    id: 'status-sheet',
    labels: 1,
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&p1=1', size, scheme);
      await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
      await page.getByRole('button', { name: /^Chilled, .*Details$/ }).first().click();
      const pop = page.getByRole('dialog', { name: 'Chilled' });
      await settle(page, pop);
      return pop;
    },
  },
  {
    // Prepare, from the Magic tab.
    id: 'prepare',
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&magic=1', size, scheme);
      await page.getByRole('button', { name: /The Drowned Marches/ }).click();
      await page.getByRole('button', { name: 'Magic', exact: true }).click();
      await page.getByRole('button', { name: 'Prepare, For your next rest' }).click();
      const prepare = page.getByRole('dialog', { name: 'Prepare' });
      await settle(page, prepare);
      return prepare;
    },
  },
  {
    // The full sheet: beside the Player screen on a landscape tablet and the PC, from the menu on a phone.
    id: 'full-sheet',
    open: async (page, size, scheme) => {
      await open(page, '/layout.html?as=player&full=1', size, scheme);
      await page.getByRole('button', { name: /The Fen Ledger/ }).click();
      if (size.width < 600) {
        await page.locator('.top-row').getByRole('button', { name: 'Menu' }).click();
        await page.getByRole('dialog').getByRole('button', { name: 'Full character sheet', exact: true }).click();
      }
      const level = page.getByRole('region', { name: 'Level' });
      await settle(page, level);
      return page.locator('body');
    },
  },
];

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    for (const screen of SCREENS) {
      // Purposes 1, 2 and 4 on one screen.
      test(`${screen.id}: the book's look, and the page's checks (${size.name} ${size.width}, ${scheme})`, async ({ page }) => {
        const scope = await screen.open(page, size, scheme);
        const found = await lookProblems(scope, scheme, SUBHEADS);
        await page.screenshot({ path: `test-results/layout-screens/cef10-${screen.id}-${size.name}-${scheme}.png` });
        expect(found.faults).toEqual([]);
        expect(found.heads, 'sub-headings checked').toBeGreaterThanOrEqual(screen.heads ?? 0);
        expect(found.pairs, 'pairs of lines checked').toBeGreaterThanOrEqual(screen.pairs ?? 0);
        expect(found.labels, 'labels checked').toBeGreaterThanOrEqual(screen.labels ?? 0);
        if (screen.id === 'stock-table') {
          // Purpose 3: the title bar's letter-spacing is the token that holds its old value (0.06em), unchanged.
          const bar = await scope.locator('.stock-table caption').first().evaluate((el) => {
            const probe = document.createElement('span');
            probe.style.letterSpacing = 'var(--tracking-book-bar)';
            el.appendChild(probe);
            const want = getComputedStyle(probe).letterSpacing;
            probe.remove();
            return { got: getComputedStyle(el).letterSpacing, want, em: parseFloat(getComputedStyle(el).fontSize) * 0.06 };
          });
          expect(bar.got).toBe(bar.want);
          expect(parseFloat(bar.got)).toBeCloseTo(bar.em, 1);
        }
        expect(await layoutProblems(page)).toEqual([]);
        expect(await accessibilityProblems(page)).toEqual([]);
      });
    }
  }
}
