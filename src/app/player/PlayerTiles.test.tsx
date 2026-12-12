// @vitest-environment jsdom
// la-5, la-12 (LA4 and LA5 of docs/specs/look-of-the-app.md; page 79, 79-11, approved 2026-12-09): the Player tab's
// head band and its left column's tiles. Seam B: the drawn screen, read as a person reads it. The columns, the tiles'
// spans and the band's line are a real browser's to measure (tests/layout/playerTiles.spec.ts). Against the shared
// P1-like character (Brannoch: the reed spear in hand, the eel knife pinned, the storm lantern lit). Invented names
// only. In plain words:
//   1. On a landscape tablet the head and the notices box stand in one band above both columns, the notices opposite
//      the head; "No notices" when nothing waits. Neither is in a column.
//   2. The left column reads, in order: hit points, Armour class, Attack, the weapon in hand, the light, the level, then
//      At hand.
//   3. On a phone: the head, the notices box, then the tiles, hit points first; there is no band.
//   4. The right column reads, in order (la-11, 79-9 E): the Scores tile, the Saves tile, then Movement and the load
//      side by side, each in the tiles' place; then the traits.
//   5. A die's glyph stands before every roll in the two columns' tiles (la-12): the weapon's roll to hit and its
//      damage, the scores' roll, the saves' roll; and each glyph comes just before the die it shows.
//   6. On a phone the saves keep their place under the vitals (ps-2a), as a tile, and the scores and movement follow
//      At hand (phone order kept).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addP1Character, P1_CAMPAIGN } from '../../testing/layoutP1Character.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

/** A window this many pixels wide: matchMedia answers min-width and max-width queries for it. */
function windowOf(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query);
    const max = /max-width:\s*(\d+)px/.exec(query);
    const matches = (!min || width >= Number(min[1])) && (!max || width <= Number(max[1])) && Boolean(min || max);
    return { matches, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
}

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

/** Brannoch's Player tab, as the layout page's ?p1=1 makes him, at a window this wide. */
async function brannoch(width: number) {
  windowOf(width);
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  await addP1Character(world, { gm, sam, fenPack });
  world.signInAs(sam);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  await screen.findByRole('region', { name: 'Vitals' });
  // Every tile drawn: the light in its tile and the level in its own.
  await waitFor(() => expect(document.querySelector('.player-tiles__light .light-block')).toBeTruthy());
  await waitFor(() => expect(document.querySelector('.player-tiles__level .player-level')).toBeTruthy());
}

const order = (el: Element) => [...document.querySelectorAll('*')].indexOf(el);

describe('the Player tab’s head band and tiles (la-5, la-12)', () => {
  it('puts the head in one band above both columns on a tablet; the notices are the Menu bar’s, with no box', async () => {
    await brannoch(1180);
    const band = document.querySelector<HTMLElement>('.player__band')!;
    expect(band).toBeTruthy();
    expect(band.querySelector('.player-head')).toBeTruthy();
    // mpd-3: no notices box anywhere; the bar's Notices counts nothing when nothing waits.
    expect(document.querySelector('.player__notices, .notices-box')).toBeNull();
    expect(within(document.querySelector('.top-row--menu-bar') as HTMLElement).getByRole('button', { name: 'Notices' })).toBeTruthy();
    for (const column of document.querySelectorAll('.player__pane--play, .player__right')) {
      expect(column.querySelector('.player-head')).toBeNull();
    }
  });

  it('reads the left column in 79-11’s order: hit points, Armour class, Attack, the weapon, the light, the level, At hand', async () => {
    await brannoch(1180);
    const column = document.querySelector<HTMLElement>('.player__pane--play')!;
    const hp = within(column).getByRole('group', { name: 'Hit points' });
    const [ac, attack] = [...column.querySelectorAll('.vitals__tiles .tile > .stat-tile')];
    expect(ac!.textContent).toMatch(/^Armour class/);
    expect(attack!.textContent).toMatch(/^Attack/);
    const weapon = within(column).getByRole('region', { name: 'Weapon in hand' });
    const light = column.querySelector('.player-tiles__light')!;
    const level = within(column).getByRole('region', { name: 'Level' });
    const atHand = within(column).getByRole('region', { name: 'At hand' });
    const places = [hp, ac!, attack!, weapon, light, level, atHand].map(order);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    // The weapon is in its tile row, the level in its tile.
    expect(weapon.closest('.player-tiles__in-hand')).toBeTruthy();
    expect(level.closest('.player-tiles__level')).toBeTruthy();
  });

  it('stacks the head, the notices box, then the tiles on a phone, with no band', async () => {
    await brannoch(375);
    expect(document.querySelector('.player__band')).toBeNull();
    const column = document.querySelector<HTMLElement>('.player__pane--play')!;
    const head = column.querySelector('.player-head')!;
    const notices = column.querySelector('.player__notices--phone')!;
    const hp = within(column).getByRole('group', { name: 'Hit points' });
    expect(order(head)).toBeLessThan(order(notices));
    expect(order(notices)).toBeLessThan(order(hp));
    expect(await within(notices as HTMLElement).findByText('No notices')).toBeTruthy();
  });
});

/** The hosted sheet's sections, once its parts are drawn. */
async function sheetDrawn() {
  await waitFor(() => expect(document.querySelector('.player-sheet-tiles .score-row')).toBeTruthy());
}

/** The die each glyph in `root` shows, with the words that follow it (its die named first). */
const glyphsIn = (root: Element) =>
  [...root.querySelectorAll('.die-glyph')].map((glyph) => {
    const die = /die-glyph--d(\d+)/.exec(glyph.getAttribute('class') ?? '')![1];
    const after = glyph.parentElement!.textContent ?? '';
    return { die, words: after };
  });

describe('the Player tab’s right column and die glyphs (la-11, la-12)', () => {
  // Purpose 4.
  it('reads the right column as tiles in 79-9 E’s order: Scores, Saves, Movement and the load, then the traits', async () => {
    await brannoch(1180);
    await sheetDrawn();
    const right = document.querySelector<HTMLElement>('.player__right')!;
    const tiles = right.querySelector('.player-sheet-tiles')!;
    const scores = within(right).getByRole('region', { name: 'Scores' });
    const saves = tiles.querySelector('.save-tiles')!.closest('section')!;
    const movement = within(right).getByRole('region', { name: 'Movement' });
    const traits = within(right).getByRole('region', { name: 'Abilities and traits' });
    for (const tile of [scores, saves, movement]) expect(tiles.contains(tile)).toBe(true);
    expect(tiles.contains(traits)).toBe(false);
    const [speedCol, loadCol] = [...movement.querySelectorAll('.sheet__pair-col')];
    expect(speedCol!.textContent).toMatch(/^Movement/);
    expect(loadCol!.textContent).toMatch(/^Encumbrance/);
    const places = [scores, saves, speedCol!, loadCol!, traits].map(order);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });

  // Purpose 5.
  it('puts a die’s glyph before every roll in both columns: the weapon’s, the scores’ and the saves’', async () => {
    await brannoch(1180);
    await sheetDrawn();
    const weapon = within(document.querySelector<HTMLElement>('.player__pane--play')!).getByRole('region', { name: 'Weapon in hand' });
    const weaponGlyphs = glyphsIn(weapon).map((g) => g.die);
    expect(weaponGlyphs).toEqual(expect.arrayContaining(['20', '6']));
    const right = document.querySelector<HTMLElement>('.player__right')!;
    const scores = within(right).getByRole('region', { name: 'Scores' });
    const saves = right.querySelector('.save-tiles')!.closest('section')!;
    for (const tile of [scores, saves]) {
      const heading = tile.querySelector('.rule-heading')!;
      const [glyph] = glyphsIn(heading);
      expect(glyph).toEqual({ die: '20', words: expect.stringMatching(/^Roll d20/) });
      // The glyph is the line's first part: nothing of the roll comes before it.
      const line = heading.querySelector('.die-glyph')!.parentElement!;
      expect(line.firstElementChild).toBe(heading.querySelector('.die-glyph'));
    }
  });

  // Purpose 6.
  it('keeps the phone’s order: the saves as a tile under the vitals, the scores and movement after At hand', async () => {
    await brannoch(375);
    await waitFor(() => expect(document.querySelector('.player-sheet-tiles .save-tiles')).toBeTruthy());
    await sheetDrawn();
    const column = document.querySelector<HTMLElement>('.player__pane--play')!;
    const vitals = within(column).getByRole('region', { name: 'Vitals' });
    const saves = column.querySelector('.save-tiles')!;
    const atHand = within(column).getByRole('region', { name: 'At hand' });
    const scores = within(column).getByRole('region', { name: 'Scores' });
    const movement = within(column).getByRole('region', { name: 'Movement' });
    expect(saves.closest('.player-sheet-tiles')).toBeTruthy();
    expect(scores.closest('.player-sheet-tiles')).toBeTruthy();
    const places = [vitals, saves, atHand, scores, movement].map(order);
    expect(places).toEqual([...places].sort((a, b) => a - b));
  });
});
