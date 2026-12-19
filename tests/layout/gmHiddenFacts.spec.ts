// The GM's screens that read a pack's hidden part (#844, arch2-8; Francis, 9 Dec: "GM screens may show pack GM-only
// facts where such facts already show; players see nothing new"), in a real browser on the layout page. The pack keeps
// the named fields in its hidden part (`&hidden=kind:field`, as the database splits a pack's gmOnly list). Purposes:
//   Each GM screen the layout page can reach shows the hidden fact, in the place the screen already has for it.
//   The same screen with the hidden part never kept (`&unread=1`) does not show it, so the fact comes from the hidden
//   part and from nowhere else (a place's stored copy, another pack).
//   Nothing scrolls sideways, every tap is 44 px, and axe finds no serious problem.
//   Saves `test-results/layout-screens/hidden-facts-*.png`, one per screen (tablet landscape, light), for the pull
//   request's list.
import { expect, type Locator, type Page } from '@playwright/test';
import { test } from '../fails.ts';
import { accessibilityProblems, layoutProblems } from './checks.ts';

// Node's own bytes, as Playwright takes a picked file. (Declared here so the project needn't add Node's type definitions.)
declare const Buffer: { from(text: string): never };

// A newer River Rules for the Update preview: the mill reworded; the customs shed and the lock as the campaign made
// them. Each place keeps its GM notes from players (`gmOnly`), as the stored places do with &hidden=location:gm, so
// only a read without the hidden part would see the shed's and the lock's notes as new words.
const SHED = 'The Customs Shed on the Long Quay below the Seventeen Lanterns of Reedmouth';
const newerRiver = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { name: 'River Rules', version: '0.3', kind: 'setting' },
  locations: [
    { id: 'sunken-mill', name: 'The Sunken Mill', playerView: { text: 'A tall mill on stilts over the race.', exits: [{ text: 'A plank bridge (east)' }] }, gm: { notes: 'Old Tam keeps it.' }, gmOnly: ['gm'] },
    { id: 'customs-shed', name: SHED, playerView: { text: 'A tarred shed on the quay.', exits: [{ text: 'A side door to the river' }] }, gm: { notes: 'The clerk takes bribes.' }, gmOnly: ['gm'] },
    { id: 'fen-lock', name: 'The Fen Lock', playerView: { text: 'A stone lock.', exits: [{ text: 'The towpath (north)' }] }, gm: { notes: '' }, gmOnly: ['gm'] },
  ],
});

const campaignRow = (page: Page) => page.getByRole('button', { name: /The Drowned Marches of the Lantern Coast/ });

/** The GM's town with eight places, one of them opened. */
async function openTownPlace(page: Page, name: string) {
  const places = page.locator('.place-page__card').getByRole('group', { name: 'Places in town' });
  await expect(places.getByRole('button', { name: 'Open 1. The Lantern Chapel' })).toBeVisible();
  const all = places.getByRole('button', { name: 'Show all 8' });
  if (await all.isVisible()) await all.click();
  await places.getByRole('button', { name: `Open ${name}` }).click();
}

interface Screen {
  /** The picture's name: `hidden-facts-<picture>.png`. */
  picture: string;
  title: string;
  /** The layout page's address, the hidden fields included. */
  url: string;
  /** The screen starts from the list of campaigns, not from the campaign's row. */
  home?: boolean;
  /** From the campaign's row (or the list of campaigns) to the screen. */
  open?: (page: Page) => Promise<void>;
  /** The part of the page the picture shows. */
  part: string;
  /** The hidden fact on the screen. */
  fact: (page: Page) => Locator;
  /** Further hidden facts on the same screen. */
  more?: ((page: Page) => Locator)[];
  /** Something on the screen with or without the hidden part, so the screen has drawn before the fact is looked for. */
  ready: (page: Page) => Locator;
}

const screens: Screen[] = [
  {
    picture: 'place-page-harbour',
    // The harbour's own check and the jetty's stand-in check left the card with "Checks here" (pp93-1); their pack
    // sentence's home is the Rules sheet since gpp-7 (rules-sheet-check, below).
    title: "the GM's place page: Locations' one lines",
    url: '/layout.html?as=gm&placePage=spots&session=running&hidden=location:identity',
    part: 'main',
    fact: (page) => page.getByText('Where the bog road gives out.'),
    ready: (page) => page.getByText('What the tide left').first(),
  },
  {
    // gpp-7 (#1416): the place's own check sentence, from the hidden part, behind the ⓘ under the check's switch on
    // the Rules sheet (its home since the card's "Checks here" went, pp93-1). Hard rule 5: a player's Rules has none.
    picture: 'rules-sheet-check',
    title: "the GM's Rules sheet at the jetty: the harbour's check sentence behind its ⓘ",
    url: '/layout.html?as=gm&placePage=spot&session=running&hidden=location:encounterCheck',
    open: async (page) => {
      // The place card's own Rules button, not a tab: the open-tab rule's name match is a false positive here.
      // eslint-disable-next-line tome/layout-open-tab
      await page.locator('.place-page__card').getByRole('button', { name: 'Rules', exact: true }).click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog', { name: 'Rules' }).getByRole('button', { name: 'About Encounter check' }),
    ready: (page) => page.getByRole('dialog', { name: 'Rules' }).getByText('Falling into the harbour'),
  },
  {
    // gpp-12 (#1416): the place's own procedure, from the hidden part, in the pop-up the band's ⋯ opens during an
    // expedition (the strip's home since it left the GM's band, gpp-5). Without the hidden part the pop-up shows the
    // procedure the setting gives, else the app's own.
    picture: 'procedure-menu',
    title: "the band's ⋯ Procedure: the harbour's own procedure",
    url: '/layout.html?as=gm&placePage=spots&session=running&strip=long&hidden=location:procedure',
    open: async (page) => {
      await page.getByRole('button', { name: 'Time options' }).click();
      await page.getByRole('button', { name: 'Procedure' }).click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog', { name: 'Procedure' }).getByRole('img', { name: 'Look across the water' }),
    ready: (page) => page.getByRole('dialog', { name: 'Procedure' }).getByRole('group', { name: 'Sequence of play' }),
  },
  {
    picture: 'move-on',
    title: "Move on (GM): the far places' numbers",
    url: '/layout.html?as=gm&placePage=spot&ways=1&session=running&hidden=location:key,location:parentId',
    open: async (page) => {
      await page.getByRole('button', { name: 'Move on' }).first().click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog').getByText(/^2\.$/),
    ready: (page) => page.getByRole('dialog').getByText('The wreck'),
  },
  {
    picture: 'place-picker',
    title: "the place picker: Near here, the places that share the jetty's parent",
    url: '/layout.html?as=gm&placePage=spot&session=running&hidden=location:key,location:parentId',
    open: async (page) => {
      await page.getByRole('button', { name: 'Move on' }).first().click();
      await page.getByRole('button', { name: /Somewhere else/ }).click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog').getByText('Near here'),
    ready: (page) => page.getByRole('dialog').getByText('From your packs'),
  },
  {
    picture: 'place-map',
    title: 'the place map: the map the pack names for the harbour',
    url: '/layout.html?as=gm&placePage=spots&map=wanted&hidden=map:locationIds',
    part: 'main',
    fact: (page) => page.getByRole('button', { name: '+ Map' }),
    ready: (page) => page.getByText('What the tide left').first(),
  },
  {
    picture: 'calls-to-adventure',
    title: "Calls to adventure: a hook's giver",
    url: '/layout.html?as=gm&gmTown=under&calls=1&hidden=adventureHook:giver',
    open: async (page) => {
      await page.getByRole('button', { name: /^Calls to adventure/ }).click();
      await page.getByRole('button', { name: /^A debt come due/ }).click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog').getByText(/Marda Coyle/),
    ready: (page) => page.getByRole('dialog').getByText(/She names no sum/),
  },
  {
    picture: 'keeper-box',
    title: "the keeper's box: a person's GM leads",
    url: '/layout.html?as=gm&gmTown=under&townPlaces=8&people=1&hidden=npc:gm',
    open: (page) => openTownPlace(page, '1. The Lantern Chapel'),
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog').getByText('Demeanour (Lantern):'),
    ready: (page) => page.getByRole('dialog').getByText('Sister Orla').first(),
  },
  {
    picture: 'shop-stock',
    title: "the shop's stock table: each thing's chance",
    url: '/layout.html?as=gm&gmTown=under&townPlaces=8&stock=3&hidden=item:availability',
    open: (page) => openTownPlace(page, '3. The Reed Market'),
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('table', { name: 'Market goods' }).getByText('3-in-6'),
    ready: (page) => page.getByRole('table', { name: 'Market goods' }).getByText('A coil of rope'),
  },
  {
    picture: 'update-places',
    title: "an Update's preview of places: a place whose hidden notes did not change",
    url: '/layout.html?as=gm&refresh=1&hidden=location:gm',
    home: true,
    open: async (page) => {
      await page.getByRole('button', { name: 'Account and device options' }).click();
      await page.getByRole('button', { name: 'Rules library' }).click();
      await expect(page.getByText('River Rules').first()).toBeVisible();
      await page.getByLabel('Update River Rules from a file').setInputFiles({ name: 'river-rules.json', mimeType: 'application/json', buffer: Buffer.from(newerRiver) });
    },
    part: 'main',
    // Only the mill is reworded: the shed's and the lock's GM notes, read from the hidden part, are as the file has them.
    fact: (page) => page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Places, 1 reworded' }),
    ready: (page) => page.getByRole('region', { name: 'Preview' }).getByRole('heading', { name: 'Places in your campaigns' }),
  },
];

/** The layout page at the screen, with the hidden part kept (the GM's read lays it over) or never kept. */
async function openScreen(page: Page, screen: Screen, unread: boolean) {
  await page.goto(`${screen.url}${unread ? '&unread=1' : ''}`);
  if (!screen.home) await campaignRow(page).click();
  await screen.open?.(page);
  await expect(screen.ready(page)).toBeVisible();
}

test.describe('GM screens with a pack hidden part (tablet landscape, light)', () => {
  test.use({ viewport: { width: 1180, height: 820 }, colorScheme: 'light' });

  for (const screen of screens) {
    test(`${screen.title}: shown from the hidden part`, async ({ page }) => {
      await openScreen(page, screen, false);
      for (const fact of [screen.fact, ...(screen.more ?? [])]) await expect(fact(page).first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(await layoutProblems(page)).toEqual([]);
      expect(await accessibilityProblems(page)).toEqual([]);
      await page.setViewportSize({ width: 1180, height: 2400 });
      await page.locator(screen.part).first().screenshot({ path: `test-results/layout-screens/hidden-facts-${screen.picture}.png` });
    });

    test(`${screen.title}: not shown when the hidden part is never read`, async ({ page }) => {
      await openScreen(page, screen, true);
      for (const fact of [screen.fact, ...(screen.more ?? [])]) await expect(fact(page)).toHaveCount(0);
    });
  }
});
