// The GM's Players page in the standard look (#2461; pictures 1-page and 3-link, approved by Francis 2026-12-29), in a
// real browser. Test pictures: test-results/layout-screens/players-page-<state>-<width>-<scheme>.png. Purposes, in plain
// words:
//   In each state nothing overlaps or scrolls sideways and axe finds no serious problem; every heading is red; the page
//   has at most one main-color button, and it is the thing to do next; the buttons at a foot are equal and fill it.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { openTab } from './playerTabs.ts';

const LONG = 'The Company of the Drowned Bell Tower beyond the long lantern-lit causeway';

async function players(page: Page, query: string, campaign: RegExp) {
  await page.goto(`/layout.html?as=gm${query}`);
  await page.getByRole('button', { name: campaign }).first().click();
  await openTab(page, 'Players');
  await expect(page.getByRole('heading', { name: 'Players and characters' })).toBeVisible();
}

/** The foot that holds this button: its buttons' boxes. */
const foot = (button: Locator) =>
  button.evaluate((el) => {
    const row = el.parentElement!;
    const inner = row.getBoundingClientRect();
    const boxes = [...row.children].map((b) => b.getBoundingClientRect());
    return {
      widths: [...new Set(boxes.map((b) => Math.round(b.width)))],
      heights: [...new Set(boxes.map((b) => Math.round(b.height)))],
      list: new Set(boxes.map((b) => Math.round(b.top))).size > 1,
      left: Math.round(boxes[0]!.left - inner.left),
      right: Math.round(inner.right - boxes[boxes.length - 1]!.right),
    };
  });

interface State {
  name: string;
  /** The page's one main-color button, by its words; null with none. */
  main: RegExp | null;
  open: (page: Page) => Promise<void>;
}

const STATES: State[] = [
  { name: 'waiting', main: /^Approve$/, open: (page) => players(page, '', /The Drowned Marches/) },
  { name: 'waiting-class', main: /^Approve$/, open: (page) => players(page, '&gmWaiting=1', /The Fen Reckoning/) },
  { name: 'none', main: /^Invite a player$/, open: (page) => players(page, '&date=1&first=1', /The Reckoning Mere/) },
  {
    name: 'form',
    main: /^Make invite link$/,
    open: async (page) => {
      await players(page, '&date=1&first=1', /The Reckoning Mere/);
      await page.getByRole('button', { name: 'Invite a player' }).click();
    },
  },
  {
    name: 'link',
    main: /^Copy link$/,
    open: async (page) => {
      await players(page, '&date=1&first=1', /The Reckoning Mere/);
      await page.getByRole('button', { name: 'Invite a player' }).click();
      await page.getByRole('button', { name: 'Make invite link' }).click();
      await expect(page.getByRole('button', { name: 'Deactivate link', exact: true })).toBeVisible();
    },
  },
  {
    name: 'send-back',
    main: /^Send back$/,
    open: async (page) => {
      await players(page, '&gmWaiting=1', /The Fen Reckoning/);
      await page.getByRole('button', { name: 'Send back' }).click();
    },
  },
  {
    name: 'delete',
    main: null,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      await page.getByRole('button', { name: 'Delete Hollis' }).click();
      await expect(page.getByText('Delete Hollis?')).toBeVisible();
    },
  },
  { name: 'requests', main: /^Approve$/, open: (page) => players(page, '&viewScene=1', /The Drowned Marches/) },
  { name: 'sheet-change', main: /^Approve$/, open: (page) => players(page, '&g1133c=sheetChange', /The Drowned Marches/) },
  {
    name: 'refuse',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '&g1133c=sheetChange', /The Drowned Marches/);
      await page.getByRole('button', { name: 'Refuse' }).click();
      await expect(page.getByLabel(/^Why \(optional/)).toBeVisible();
    },
  },
  {
    // On a device that can share: Copy code, Share and Copy link are equal thirds.
    name: 'link-share',
    main: /^Copy link$/,
    open: async (page) => {
      await page.addInitScript(() => Object.defineProperty(navigator, 'share', { value: () => Promise.resolve(), configurable: true }));
      await players(page, '&date=1&first=1', /The Reckoning Mere/);
      await page.getByRole('button', { name: 'Invite a player' }).click();
      await page.getByRole('button', { name: 'Make invite link' }).click();
      await expect(page.getByRole('button', { name: 'Share', exact: true })).toBeVisible();
    },
  },
  {
    // The invites can't be read: the error band, and Try again under it.
    name: 'unread',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '&unread=invites', /The Drowned Marches/);
      await expect(page.getByText(/Couldn't load the players and invites/)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    },
  },
  {
    // A stay and a night in town, asked of the GM: small names over the fields, No or Not available at the left.
    name: 'town-asks',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '&placePage=spot&session=running&townAsks=gm', /The Drowned Marches/);
      const no = page.getByRole('button', { name: 'Not available' });
      await expect(no).toBeVisible();
      // The two answers are one size (std-6), 56 px high or more.
      const size = (e: Element) => [getComputedStyle(e).fontSize, Math.round(e.getBoundingClientRect().width), Math.round(e.getBoundingClientRect().height)];
      const answer = await no.evaluate(size);
      expect(await page.getByRole('button', { name: 'Yes', exact: true }).first().evaluate(size)).toEqual(answer);
      expect(answer[2]).toBeGreaterThanOrEqual(56);
    },
  },
  // The three cards with a field of their own: a sale, an escape roll, a secret activity.
  ...(['sell', 'escape', 'secret'] as const).map((ask) => ({
    name: `ask-${ask}`,
    main: /^Approve$/,
    open: async (page: Page) => {
      await players(page, `&townAsks=${ask}`, /The Drowned Marches/);
      await expect(page.getByLabel(ask === 'sell' ? 'Your offer, in words' : 'A note for them').first()).toBeVisible();
      // Offer and Send have their sign, and an escape roll's outcome is one joined choice (#2484).
      if (ask !== 'secret') await expect(page.getByRole('button', { name: ask === 'sell' ? 'Offer' : 'Send', exact: true }).locator('svg')).toHaveCount(1);
      if (ask === 'escape') await expect(page.getByRole('group', { name: 'Outcome' })).toHaveClass(/button-row/);
    },
  })),
  {
    // A request to train: Not yet and Allow, both plain.
    name: 'training',
    main: /^Invite a player$/,
    open: async (page) => {
      await players(page, '&p1=1&levelUp=downtime&training=gm', /The Storm Lantern Road/);
      await expect(page.getByRole('button', { name: 'Allow', exact: true }).first()).toHaveClass(/button-secondary/);
    },
  },
  {
    // A party's name, being changed.
    name: 'rename',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      const parties = page.locator('.gm-players .companies');
      await parties.getByRole('button', { name: /^Rename/ }).first().click();
      await expect(parties.getByRole('textbox')).toBeVisible();
    },
  },
  {
    // The form opens on another level than the character's own, 1 (#2484).
    name: 'ask-level',
    main: /^Ask for level 2$/,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      await page.getByRole('button', { name: 'Ask for a different level' }).click();
      await expect(page.getByRole('button', { name: 'More level' })).toBeVisible();
    },
  },
  {
    // An archived character's row; its two buttons stay on one line on a phone.
    name: 'archived',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      await page.getByRole('button', { name: /^More for Wren/ }).click();
      await page.getByRole('button', { name: 'Remove character' }).click();
      await page.getByRole('group', { name: /^Remove Wren/ }).getByRole('button', { name: 'Remove' }).click();
      const erase = page.getByRole('button', { name: /^Delete .*permanently|^Delete permanently/ });
      await expect(erase).toBeVisible();
      expect((await erase.boundingBox())!.height).toBeLessThanOrEqual(48);
    },
  },
  {
    // A party with a long name, the form of a new one, and the empty party's Delete.
    name: 'parties',
    main: /^Approve$/,
    open: async (page) => {
      await players(page, '', /The Drowned Marches/);
      await page.getByRole('button', { name: 'Parties options' }).click();
      await page.getByRole('button', { name: 'New party (GM)' }).click();
      await page.getByLabel('Party name').fill(LONG);
      await page.getByRole('button', { name: 'Create party' }).click();
      await expect(page.getByRole('button', { name: `Delete ${LONG}` })).toBeVisible();
      await page.getByRole('button', { name: 'Parties options' }).click();
      await page.getByRole('button', { name: 'New party (GM)' }).click();
      await page.getByLabel('Party name').scrollIntoViewIfNeeded();
    },
  },
];

for (const size of [{ width: 1180, height: 820 }, { width: 375, height: 812 }]) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`the GM's Players page (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: size, colorScheme: scheme, reducedMotion: 'reduce' });
      for (const state of STATES) {
        test(state.name, async ({ page }) => {
          await state.open(page);
          await page.evaluate(() => document.fonts.ready);
          const look = await page.locator('.gm-players').evaluate((el) => {
            const label = document.createElement('i');
            label.style.color = 'var(--book-label)';
            el.append(label);
            const red = getComputedStyle(label).color;
            label.remove();
            const shown = (e: Element) => e.getBoundingClientRect().width > 0;
            return {
              notRed: [...el.querySelectorAll('h2, h3')].filter((h) => shown(h) && getComputedStyle(h).color !== red).map((h) => h.textContent),
              main: [...el.querySelectorAll('.button-primary')].filter(shown).map((b) => b.textContent),
            };
          });
          expect(look.notRed).toEqual([]);
          if (state.main) {
            expect(look.main).toHaveLength(1);
            expect(look.main[0]).toMatch(state.main);
          } else expect(look.main).toEqual([]);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await page.evaluate(() => scrollTo(0, 0));
          await page.screenshot({ path: `test-results/layout-screens/players-page-${state.name}-${size.width}-${scheme}.png`, fullPage: true });
        });
      }
    });
  }

  // Purpose: the same cards in Notices, which the page lends: whole, with the page's letters and sizes, and no
  // main-color button; the four answers stand in two rows of two on a tablet, and in a list on a phone (#2484).
  test(`a character and a sheet change in Notices (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await players(page, '&g1133c=sheetChange', /The Drowned Marches/);
    await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
    const popUp = page.getByRole('dialog', { name: 'Notices' });
    const card = popUp.getByRole('group', { name: /^New character waiting: / });
    await expect(card.getByRole('button', { name: 'Approve' })).toBeVisible();
    await expect(popUp.getByRole('group', { name: /^Sheet change waiting: / })).toBeVisible();
    await expect(popUp.locator('.button-primary')).toHaveCount(0);
    const names = await popUp.locator('.gm__approval .gm__row-name').evaluateAll((all) => all.map((el) => [getComputedStyle(el).fontSize, getComputedStyle(el).fontFamily.split(',')[0], getComputedStyle(el).marginTop]));
    const word = await card.getByText('Hit points', { exact: true }).evaluate((el) => getComputedStyle(el).fontFamily.split(',')[0]);
    expect(names).toEqual([['18px', word, '0px'], ['18px', word, '0px']]);
    const buttons = await popUp.locator('.gm__approval .button-secondary').evaluateAll((all) => all.map((el) => getComputedStyle(el).fontFamily.split(',')[0]));
    expect([...new Set(buttons)]).toEqual([word]);
    await page.evaluate(() => document.fonts.ready);
    const answers = await card.getByRole('button', { name: 'Approve' }).evaluate((el) => {
      const boxes = [...el.parentElement!.children].map((b) => b.getBoundingClientRect());
      const count = (all: number[]) => new Set(all.map(Math.round)).size;
      return { columns: count(boxes.map((b) => b.left)), rows: count(boxes.map((b) => b.top)), widths: count(boxes.map((b) => b.width)) };
    });
    expect(answers).toEqual(size.width === 375 ? { columns: 1, rows: 4, widths: 1 } : { columns: 2, rows: 2, widths: 1 });
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page, '[role="dialog"]')).toEqual([]);
    await page.screenshot({ path: `test-results/layout-screens/players-page-notices-${size.width}-light.png` });
  });

  // Purpose: while Notices holds the players' asks and characters, no "Waiting for you", no "Waiting for approval" and no
  // empty tile stand on the page behind it; closed, they are back (#2484).
  test(`no empty heading behind Notices (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await players(page, '&viewScene=1', /The Drowned Marches/);
    const waiting = page.locator('.gm-players .waiting-card--raised');
    const approval = page.locator('#gm-waiting-approval');
    await expect(waiting).toBeVisible();
    await expect(approval).toBeVisible();
    await page.getByRole('button', { name: /^Notices, \d+ waiting$/ }).click();
    const popUp = page.getByRole('dialog', { name: 'Notices' });
    await expect(popUp).toBeVisible();
    await expect(waiting).toBeHidden();
    await expect(approval).toBeHidden();
    await popUp.getByRole('button', { name: 'Close' }).click();
    await expect(waiting).toBeVisible();
    await expect(approval).toBeVisible();
  });

  // Purpose: a player's own Delete, on Your characters, has the same foot: Cancel first, Delete last, 56 px high.
  test(`a player's Delete on Your characters (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/layout.html?as=player');
    await page.getByRole('button', { name: /The Drowned Marches/ }).first().click();
    await page.locator('.top-row').getByRole('button', { name: 'Menu' }).first().click();
    await page.getByRole('dialog').getByRole('button', { name: 'Your characters', exact: true }).click();
    await page.getByRole('button', { name: /^(Delete|Remove) / }).first().click();
    const panel = page.locator('.remove-panel');
    await expect(panel).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect((await foot(panel.getByRole('button', { name: 'Cancel' }))).heights).toEqual([56]);
    expect(await layoutProblems(page)).toEqual([]);
    expect(await accessibilityProblems(page)).toEqual([]);
    await panel.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await page.screenshot({ path: `test-results/layout-screens/players-page-player-delete-${size.width}-light.png` });
  });

  // Purpose: the four answers to a character that waits are equal quarters on a tablet, and a list at full width, Approve
  // last, on a phone; the made link's own foot and Deactivate link fill their rows too.
  test(`the feet are equal and fill their rows (${size.width} px)`, async ({ page }) => {
    await page.setViewportSize(size);
    await players(page, '', /The Drowned Marches/);
    await page.evaluate(() => document.fonts.ready);
    const four = await foot(page.getByRole('button', { name: 'Approve', exact: true }));
    expect(four).toEqual({ widths: [expect.any(Number)], heights: [56], list: size.width === 375, left: 0, right: 0 });
    await page.getByRole('button', { name: 'Invite a player' }).click();
    await page.getByRole('button', { name: 'Make invite link' }).click();
    const off = await foot(page.getByRole('button', { name: 'Deactivate link', exact: true }));
    expect([off.left, off.right]).toEqual([0, 0]);
    const copy = await foot(page.getByRole('button', { name: 'Copy link', exact: true }));
    expect([copy.widths.length, copy.left, copy.right]).toEqual([1, 0, 0]);
  });
}
