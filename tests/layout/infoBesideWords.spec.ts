// Each ⓘ immediately after the words it explains (std-21, #2456; the drawing approved by Francis on 29 Dec 2026), on the
// app's own screens, on a tablet and at 375 px, light and dark: the ring's place after the last letter, 44 px, no higher
// line, no sideways scrolling, and the part's own taps. Part 1 (the words were there): Hidden fields, Start a new
// campaign, Force march, Which season?, What players see, What players will see, A note for them. Part 2 (no words stood
// beside it): where a rule comes from, Resolve encounter's XP, the split, Give XP, XP from the GM, the watch's cap, Set by
// hand, Start time, Character fields, a player's Notes. Invented names only (hard rule 2). It saves a picture of each in
// test-results/layout-screens/2456-<place>-<width>-<scheme>.png.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';
import { departStart, openDepart, timeOption } from './depart.ts';
import { infoPlaceProblems, topEdgeIsItsOwn } from './infoPlace.ts';
import { openTab } from './playerTabs.ts';

const SIZES = [
  { width: 1180, height: 820 },
  { width: 375, height: 812 },
] as const;

const marches = (page: Page) =>
  page
    .getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ })
    .first()
    .click();

async function playerLevel(page: Page, query: string) {
  await page.goto(`/layout.html?as=player&new=player&p1=1&${query}`);
  await page.getByRole('button', { name: /The Storm Lantern Road/ }).click();
  await page.locator('.player-page .level-tile').click();
}

async function gmRules(page: Page, group: RegExp) {
  await page.goto('/layout.html?as=gm');
  await marches(page);
  await openTab(page, 'Rules');
  await page.getByRole('button', { name: group }).click();
}

async function shareSheet(page: Page): Promise<Locator> {
  await page.goto('/layout.html?as=gm&share=capped');
  await marches(page);
  await page.getByRole('button', { name: 'Start session' }).click();
  await openDepart(page);
  await departStart(page);
  await timeOption(page, 'End expedition');
  const card = page.getByRole('region', { name: 'Expedition ended' });
  await card.getByRole('radio', { name: 'Yes' }).or(card.getByRole('button', { name: 'Yes', exact: true })).first().click();
  await card.getByRole('button', { name: /^Share party XP, / }).click();
  return page.getByRole('dialog', { name: 'Share party XP' });
}

async function fenTrek(page: Page, as: 'gm' | 'player', name: RegExp) {
  await page.goto(`/layout.html?as=${as}`);
  await page.getByRole('button', { name }).click();
  if (as === 'player') await openTab(page, 'Scene');
}

/**
 * One place: how it is opened (it returns what the picture shows in its middle), how many ⓘ `WithInfo` places there at
 * least, and what else must hold.
 */
interface Place {
  name: string;
  infos: number;
  open: (page: Page) => Promise<Locator>;
  also?: (page: Page) => Promise<void>;
}

const PLACES: Place[] = [
  {
    name: 'training',
    infos: 2,
    open: async (page) => {
      await playerLevel(page, 'levelUp=downtime&training=plan');
      await page.getByRole('dialog', { name: 'Level 4 waits' }).getByRole('button', { name: 'Plan training' }).click();
      return page.getByRole('dialog', { name: 'Training for level 4' });
    },
  },
  {
    name: 'level-notice',
    infos: 1,
    open: async (page) => {
      await playerLevel(page, 'levelUp=downtime&training=plan');
      return page.getByRole('dialog', { name: 'Level 4 waits' });
    },
  },
  {
    name: 'level-up-preview',
    infos: 1,
    open: async (page) => {
      await playerLevel(page, 'levelUp=preview');
      const sheet = page.getByRole('dialog', { name: /reaches level 4/ });
      await expect(sheet).toBeVisible();
      return sheet.getByRole('table', { name: 'What changes at level 4' });
    },
  },
  {
    name: 'party-xp',
    infos: 1,
    open: async (page) => {
      await playerLevel(page, 'partyXp=1');
      await page.getByRole('dialog', { name: 'Experience' }).getByRole('button', { name: 'Not shared out yet, 55' }).click();
      return page.getByRole('dialog', { name: 'Party XP' });
    },
  },
  {
    name: 'foes-xp',
    infos: 3,
    open: async (page) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&encounter=after&foesXp=messy');
      await marches(page);
      await page.locator('.encounter-stage__panel').getByRole('button', { name: 'Resolve encounter' }).click();
      return page.getByRole('dialog', { name: 'Resolve encounter' });
    },
  },
  {
    name: 'split',
    infos: 2,
    // Its heading stands over the table since #2515, so the column that holds both is the picture's middle.
    open: async (page) => (await shareSheet(page)).locator('.share-xp__right'),
    also: async (page) => {
      // The capped ⓘ lies over the row's one tap, and the row still opens where the XP comes from.
      const split = page.getByRole('table', { name: 'The split' });
      await split.getByRole('button', { name: /^Capped: one level at a time/ }).click();
      await expect(page.getByRole('dialog', { name: 'Why it is capped' })).toBeVisible();
      await page.keyboard.press('Escape');
      // The row's stretched tap lies over the figure, so the pointer is sent to the place, not to the figure.
      await split.locator('.share-xp__gets-figure').first().click({ force: true });
      await expect(page.getByRole('dialog', { name: /XP$/ }).last()).toBeVisible();
      await expect(page.getByRole('table', { name: /share$/ })).toBeVisible();
    },
  },
  {
    name: 'xp-from-gm',
    infos: 1,
    open: async (page) => {
      await (await shareSheet(page)).getByRole('button', { name: 'XP from the GM' }).click();
      return page.getByRole('dialog', { name: 'XP from the GM' });
    },
  },
  {
    name: 'give-xp',
    infos: 1,
    open: async (page) => {
      await page.goto('/layout.html?as=gm&givexp=1');
      await marches(page);
      await timeOption(page, 'Grant XP');
      const pop = page.getByRole('dialog', { name: 'Give XP or a level' });
      await expect(pop.getByText(/^Wren.*, Odo, Sister Hale/)).toBeVisible();
      return pop;
    },
    // The field under the label keeps its own tap where the ⓘ's 44 px reach over it.
    also: async (page) => {
      expect(await topEdgeIsItsOwn(page, '.give-xp__to')).toBe(true);
      // As drawn: as much space over the button as under it (a phone's sheet has a little more under it).
      const why = (await page.locator('#give-xp-why').boundingBox())!;
      const give = (await page.getByRole('button', { name: 'Give XP to 3' }).boundingBox())!;
      const card = (await page.getByRole('dialog', { name: 'Give XP or a level' }).boundingBox())!;
      const over = give.y - (why.y + why.height);
      expect(over, 'px over the button').toBeGreaterThanOrEqual(23);
      expect(Math.abs(card.y + card.height - (give.y + give.height) - over), 'px under the button against over it').toBeLessThanOrEqual(5);
    },
  },
  {
    name: 'watch',
    infos: 1,
    open: async (page) => {
      await fenTrek(page, 'gm', /The Reed Camp/);
      await page.getByRole('button', { name: 'Add to the 1st watch' }).click();
      return page.getByRole('dialog', { name: 'Add to the 1st watch' });
    },
  },
  {
    name: 'set-by-hand',
    infos: 1,
    open: async (page) => {
      await fenTrek(page, 'gm', /The Long Fen Road/);
      await page.getByRole('button', { name: 'Set by hand' }).click();
      return page.getByRole('dialog', { name: /^Today's / });
    },
  },
  {
    name: 'start-time',
    infos: 1,
    open: async (page) => {
      await gmRules(page, /^Time and calendar/);
      return page.getByLabel('Hour', { exact: true });
    },
  },
  {
    name: 'character-fields',
    infos: 0,
    open: async (page) => {
      await gmRules(page, /^Character fields/);
      const fold = page.getByRole('button', { name: /^Character fields/ });
      await expect(fold).toHaveAttribute('aria-expanded', 'true');
      // The ⓘ stands beside the fold's name, before its count (#2509), outside its tap: the fold stays as it is.
      await infoAfterFold(page, fold, page.getByRole('button', { name: 'About character fields' }), '.campaign-rules__name');
      return fold;
    },
  },
  {
    name: 'hidden-fields',
    infos: 0,
    open: async (page) => {
      await gmRules(page, /^Character fields/);
      const hide = page.getByRole('list', { name: 'Character fields' }).getByRole('button', { name: /^Hide / });
      await hide.first().click();
      const fold = page.getByRole('button', { name: /^Hidden fields \(\d+\)$/ });
      await fold.click();
      await infoAfterFold(page, fold, page.getByRole('button', { name: 'About hidden fields' }));
      return fold;
    },
  },
  {
    name: 'notes',
    infos: 1,
    open: async (page) => {
      await page.goto('/layout.html?as=player&placePage=spots&session=running&party=five');
      await marches(page);
      await openTab(page, 'Scene');
      await page.getByRole('group', { name: 'Scene facts' }).getByRole('button', { name: /^Caller/ }).click();
      await page.getByRole('button', { name: 'Notes', exact: true }).click();
      const sheet = page.getByRole('dialog', { name: 'Notes' });
      await sheet.getByRole('textbox').fill('The ferryman lied about the ledger.\n\nAsk Mother Tallow who paid him.');
      await expect(sheet.getByText('Saved')).toBeVisible();
      await expect(sheet.getByRole('heading', { name: 'Notes', exact: true })).toBeVisible();
      return sheet;
    },
  },
  {
    name: 'new-campaign',
    infos: 0,
    open: async (page) => {
      await page.goto('/layout.html?as=gm');
      const start = page.getByRole('button', { name: '+ Start a new campaign (as GM)' });
      await infoAfterButton(start, page.getByRole('button', { name: 'About Start a new campaign' }));
      return start;
    },
  },
  {
    name: 'force-march',
    infos: 0,
    open: async (page) => {
      await fenTrek(page, 'player', /The Long Fen Road/);
      const march = page.getByRole('button', { name: 'Force march' });
      await infoAfterButton(march, page.getByRole('button', { name: 'About About forced marches' }));
      return march;
    },
  },
  {
    name: 'which-season',
    infos: 1,
    open: async (page) => {
      await page.goto('/layout.html?as=gm&date=1&g1133c=season');
      await page.getByRole('button', { name: /The Wet Road/ }).click();
      await page.getByRole('button', { name: 'Roll for weather', exact: true }).click();
      await page.getByRole('button', { name: 'Which season?', exact: true }).click();
      return page.getByRole('dialog', { name: 'Which season?' });
    },
  },
  {
    name: 'what-players-see',
    infos: 2,
    open: async (page) => {
      await page.goto('/layout.html?as=gm&new=pack&k22=1');
      await marches(page);
      await openTab(page, 'Players');
      await page.getByRole('button', { name: 'Open Wren of the Lantern Wardens’ pack' }).click();
      await page.getByRole('button', { name: /^Bronze ring/ }).click();
      await page.getByRole('dialog', { name: 'Bronze ring' }).getByRole('button', { name: 'Edit what players see' }).click();
      return page.getByRole('dialog', { name: 'What players see' });
    },
    also: async (page) => expect(await topEdgeIsItsOwn(page, '.what-players-see__field')).toBe(true),
  },
  {
    name: 'reveal',
    infos: 1,
    open: async (page) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&waiting=2');
      await marches(page);
      await expect(page.getByText('Opening…')).toHaveCount(0);
      await page.getByRole('region', { name: /^Encounter waiting, / }).first().getByRole('switch', { name: 'An encounter shown to the players' }).click();
      return page.getByRole('dialog', { name: 'An encounter: Reveal to players' });
    },
    also: async (page) => expect(await topEdgeIsItsOwn(page, '.reveal-words__box')).toBe(true),
  },
  {
    name: 'note-for-them',
    infos: 1,
    open: async (page) => {
      await page.goto('/layout.html?as=gm&placePage=spot&session=running&townAsks=gm');
      await marches(page);
      await openTab(page, 'Players');
      const waiting = page.getByRole('region', { name: 'Waiting for you' });
      await waiting.getByText(/A night of carousing/).first().click();
      return waiting.getByRole('textbox', { name: 'A note for them' });
    },
  },
];

/** The ⓘ after a button as wide as its words: its 44 px begin where the button ends, on the button's middle line. */
async function infoAfterButton(button: Locator, info: Locator) {
  const [a, b] = [(await button.boundingBox())!, (await info.boundingBox())!];
  expect(Math.abs(b.x - (a.x + a.width)), 'the ⓘ begins where the button ends').toBeLessThanOrEqual(1);
  expect(Math.abs(b.y + b.height / 2 - (a.y + a.height / 2)), 'the ⓘ on the button’s middle line').toBeLessThanOrEqual(1);
  // No room at the button's sides beyond its padding: the button is as wide as its words.
  const words = await button.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getBoundingClientRect().width;
  });
  expect(a.width - words, 'the button is as wide as its words').toBeLessThanOrEqual(56);
}

/**
 * The ⓘ after a fold's words (or those of one part of it): 4 to 10 px from the last letter to the ring, on its line, and
 * its tap leaves the fold open.
 */
async function infoAfterFold(page: Page, fold: Locator, info: Locator, part?: string) {
  const right = await (part ? fold.locator(part) : fold).evaluate((el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let end = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) end = Math.max(end, r.right);
    }
    return end;
  });
  const box = (await info.boundingBox())!;
  // The ring begins 12.5 px inside the 44 px target.
  expect(box.x + 12.5 - right, 'px from the words to the ⓘ').toBeLessThanOrEqual(10);
  expect(box.x + 12.5 - right, 'px from the words to the ⓘ').toBeGreaterThanOrEqual(4);
  await info.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
}

for (const size of SIZES) {
  for (const scheme of ['light', 'dark'] as const) {
    test.describe(`ⓘ beside its words (${size.width} px, ${scheme})`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: scheme, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      for (const place of PLACES) {
        // Purpose: at this place each ⓘ stands immediately after the words it explains, as drawn or ruled, and nothing
        // around it lost its tap.
        test(place.name, async ({ page }) => {
          if (scheme === 'dark') await page.addInitScript(() => localStorage.setItem('grimoire.theme', 'dark'));
          const seen = await place.open(page);
          await expect(seen).toBeVisible();
          await page.evaluate(() => document.fonts.ready);
          // A toast that is still up would cover the picture's foot.
          await expect(page.locator('.toast')).toHaveCount(0, { timeout: 15_000 });
          await seen.evaluate((el) => {
            (document.activeElement as HTMLElement | null)?.blur();
            if (!el.matches('[role=dialog]')) el.scrollIntoView({ block: 'center' });
          });
          await page.screenshot({ path: `test-results/layout-screens/2456-${place.name}-${size.width}-${scheme}.png` });
          expect(await infoPlaceProblems(page, { atLeast: place.infos })).toEqual([]);
          expect(await layoutProblems(page)).toEqual([]);
          expect(await accessibilityProblems(page)).toEqual([]);
          await place.also?.(page);
        });
      }
    });
  }
}
