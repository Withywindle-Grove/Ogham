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
import { openRegion, travelOn } from './gmTiles.ts';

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
    // The harbour's own check and the jetty's stand-in check left the card with "Checks here" (pp93-1).
    title: "the GM's place page: Locations' one lines",
    url: '/layout.html?as=gm&placePage=spots&session=running&hidden=location:identity',
    part: 'main',
    fact: (page) => page.getByText('Where the bog road gives out.'),
    ready: (page) => page.getByText('What the tide left').first(),
  },
  {
    // #1742 (97-G24): a level's rules, from the hidden part, on Region's Rules. The place's own check sentence stood here
    // until the check's own switch left the GM's page (#1742; the Encounters switch, #1680, has no words of the book).
    picture: 'region-rules',
    title: "the GM's Region sheet at the jetty: the harbour's rule",
    url: '/layout.html?as=gm&placePage=spot&session=running&hidden=location:rules',
    open: async (page) => {
      await openRegion(page, 'Rules');
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog', { name: 'Region' }).getByText('Falling into the harbour'),
    ready: (page) => page.getByRole('dialog', { name: 'Region' }).locator('.region-sheet'),
  },
  // (A place's own procedure was a row of the Scene's ⋯, gpp-12; the row left it with #1670, scene-build SB2.)
  {
    picture: 'move-on',
    title: "Move on (GM): the far places' numbers",
    url: '/layout.html?as=gm&placePage=spot&ways=1&session=running&hidden=location:key,location:parentId',
    open: async (page) => {
      await travelOn(page);
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog').getByText(/^2\. The wreck$/),
    ready: (page) => page.getByRole('dialog').getByText(/The wreck$/).first(),
  },
  {
    picture: 'place-picker',
    title: 'the place picker: the places in the level of the place that holds them',
    // From the travel card's Move: Move on at a pack's place lists its ways and no longer opens the picker (#1681).
    url: '/layout.html?as=gm&placePage=spot&session=running&daylight=1&outdoors=1&travel=1&hidden=location:key,location:parentId',
    open: async (page) => {
      await page.getByRole('region', { name: "The party's travel" }).getByRole('button', { name: 'Move', exact: true }).click();
      await page.getByRole('button', { name: 'Place (optional)' }).click();
    },
    part: '[role="dialog"]',
    // A row with an arrow goes into the place; with no parents known every place is under World, and none goes in.
    fact: (page) => page.getByRole('dialog').getByRole('region', { name: 'World' }).locator('.place-row .icon'),
    ready: (page) => page.getByRole('dialog').getByRole('region', { name: 'World' }),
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
    // From the Scene's Hooks and rumours: the line Calls to adventure on a place's card needs the giver to be read at all.
    title: "Hooks and rumours: a hook's giver",
    url: '/layout.html?as=gm&placePage=wreck&session=running&hooksRumours=1&hidden=adventureHook:giver',
    open: async (page) => {
      await page.getByRole('button', { name: 'Time options' }).click();
      await page.getByText('Hooks and rumours', { exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: /^The Drowned Harbour$/ }).click();
      await page.getByRole('button', { name: /The harbour office wants the cog’s manifest/ }).click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog').getByText(/Mother Tallow/),
    ready: (page) => page.getByRole('dialog').getByText(/A cog lies stranded on the bar/),
  },
  {
    // The keeper's box of the old town page, as the person's own sheet of the town's page (#2246).
    picture: 'keeper-box',
    title: 'a person of a town: what they want, for the GM alone',
    url: '/layout.html?as=gm&session=running&townPage=inn&wants=1&hidden=npc:gm',
    open: async (page) => {
      await page.getByRole('button', { name: 'Open Widow Tamsel' }).click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog', { name: 'Widow Tamsel' }).getByText('Her brother’s boat back, and no questions about it.'),
    ready: (page) => page.getByRole('dialog', { name: 'Widow Tamsel' }).getByText(/a ring of keys at her belt/),
  },
  {
    // The old stock table's chance, in the details of a thing in the GM's shop (#2260, twn-45).
    picture: 'shop-stock',
    title: "the GM's shop: a thing's chance to be in stock",
    url: '/layout.html?as=gm&gmShop=place&hidden=item:availability',
    home: true,
    open: async (page) => {
      await page.getByRole('link', { name: 'Weir lens' }).click();
    },
    part: '[role="dialog"]',
    fact: (page) => page.getByRole('dialog', { name: 'Weir lens' }).getByText('2-in-6'),
    ready: (page) => page.getByRole('dialog', { name: 'Weir lens' }).getByText('A river pebble ground flat.'),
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
