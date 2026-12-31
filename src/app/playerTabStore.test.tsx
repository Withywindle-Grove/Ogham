// @vitest-environment jsdom
// The Player tab on the campaign store (perf P4, #728; docs/specs/performance-store.md, The read functions, Moving the
// screens, Seam 2; rulings pa-5, pa-9; sitting B ⚑ 6, ⚑ 17). Against the shared P1-like character (Brannoch). Invented
// names only (hard rule 2). What it checks, in plain words:
//   1. On a player's own Player tab, the hosted sheet, the left and the casting status read their tables only inside the
//      store's two reads (the Scene's and the Player tab's); the tab's read is made, and the Scene's tables are not read
//      twice inside it.
//   2. A change the GM makes to the character's sheet reaches the tab with the campaign's tick: the GM approves a
//      waiting Max HP change, and the player gets the new Max HP in place (no toast: table 92-T).
//   3. The GM's own screen never reads the Player tab's store (⚑ 17).
//   4. A refused Player tab read is the screen's one error with Try again (C11, ⚑ 6), and Try again opens it.
// Perf P3f (#759; the Scene's casting status):
//   5. A player's Scene, opened from a quiet Player tab, sends no `actors`, `members`, `companies` or
//      `character_alignments` request of its own: the casting status takes the character the screen already holds as
//      its sheet, and it shows no log lines (#2312).
//   6. The casting status shows and hides as before: with a coat on that stops the class's casting, its ring is on the
//      Player tab, still after the Scene and the Pack; never on the Scene; and with a class the coat does not stop, none.
//   7. With the screen's character (as the store's host gives it) as its sheet, the casting status is the same as with
//      the sheet read on its own, and reads no `actors` or `character_alignments`.
// #810 (a change on the Player tab reads each slice once, not the change's read and the hosted sheet's again):
//   8. Wield on a pinned row reads the Scene's slice once and the Player tab's once (the tick's), and the knife is in hand.
//   9. Temporary hit points taken in the hosted sheet read the Scene's slice and the Player tab's once each, and Vitals
//      shows the band.
// The local review of #819 (nit 1):
//  10. A save on the Player tab shown in Magic's place (Magic left open for a character with no spells) reads the
//      Scene's slice: the hosted sheet there is off the store, so the save itself asks for the read.
//  11. A use given back on an ability's page (#2210) reads the Scene's slice and the Player tab's once each, and the
//      pinned row at the left shows the new count.
//  12. After another person's change the left reads the campaign's settings once, not for the log and again for the lines (#1850; the
//      speed gate's 6 requests at a turn).
import { useMemo } from 'react';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { loadMyCharacters } from '../core/myCharacters.ts';
import { loadCharacterPlay } from '../modules/characters/playState.ts';
import { loadInventory } from '../modules/inventory/inventory.ts';
import { useCastingStatus, type CastingNow } from './EquipWarning.tsx';
import type { EquipSheet } from './storedPack.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { QUELL } from '../testing/layoutP1Ability.ts';
import { addP1Character, P1_CAMPAIGN, type P1Head } from '../testing/layoutP1Character.ts';
import { numberedTicks } from '../testing/numberedTicks.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { keepPlaceForReload, notePlace, noteTab } from './placeOnReload.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm = '';
let sam = '';
let brannoch = '';
const fenPack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;

beforeEach(async () => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/?new=player');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Brannoch in the world `beforeEach` made, with the layout page's head `head`: each test builds him once, as it needs him. */
async function withBrannoch(head?: P1Head) {
  brannoch = await addP1Character(world, { gm, sam, fenPack, ...(head ? { head } : {}) });
}

/** The Player tab's own files and the hooks they read through: a read sent from one of them is on its own path. */
const TAB_FILES = ['/CharacterSheet.tsx', '/PackPage.tsx', '/useCarriedLoad.ts', '/EquipWarning.tsx', '/useLeftPack.tsx', '/PlayerPageLeft.tsx', '/LeftPins.tsx', '/PlayerPageRight.tsx', '/PlayerPageHeader.tsx', '/PlayerSheetParts.tsx'];
/** The tables those parts read that the store now holds (the setting rules, the campaign's settings and the log stay outside, pa-9). */
const STORE_TABLES = ['actors', 'character_alignments', 'field_definitions', 'companies', 'sheet_changes', 'inventory_lines', 'locations', 'character_play'];

/** Every rpc by name, every table read by name, and each read of a store table one of the tab's files sent on its own path. */
function countReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const names: string[] = [];
  const own: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    names.push(`from:${t}`);
    const stack = new Error().stack ?? '';
    const file = TAB_FILES.find((f) => stack.includes(f));
    if (file && !stack.includes('playerTabForPlayers') && !stack.includes('sceneForPlayers') && STORE_TABLES.includes(t)) own.push(`${t} from ${file}`);
    return from(t);
  }) as never);
  vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
    names.push(`rpc:${name}`);
    return rpc(name, args);
  }) as never);
  return { own, rpc: (name: string) => names.filter((n) => n === `rpc:${name}`).length };
}

/** Opens Brannoch's campaign as `who`. */
async function open(who: string) {
  world.signInAs(who);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: new RegExp(P1_CAMPAIGN) }));
  return user;
}

/** The Player tab, opened and settled. */
async function opened() {
  expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
  expect(await screen.findByRole('region', { name: 'Weapon in hand' })).toBeTruthy();
  await waitFor(() => expect(screen.queryByText('Opening…')).toBeNull());
  await act(async () => new Promise((done) => setTimeout(done, 300)));
}

describe('the Player tab on the campaign store (P4)', () => {
  beforeEach(() => withBrannoch());

  // Purpose 1.
  it("reads the sheet's, the left's and the casting status's tables only inside the store's reads", async () => {
    const reads = countReads();
    await open(sam);
    await opened();
    expect(reads.rpc('player_tab_for_players')).toBeGreaterThan(0);
    expect(reads.own).toEqual([]);
    // The weapon in hand and the pinned knife still come (from the store's lines).
    expect(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: /^Eel knife/ })).toBeTruthy();
  });

  // Purpose 2.
  it("brings the GM's answer to a sheet change with the tick, as the new Max HP and no toast", async () => {
    const campaign = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
    const hpMax = Number(world.tables.actors.find((a) => a.id === brannoch)!.hp_max);
    world.tables.sheet_changes.push({
      id: 'change-hp', campaign_id: campaign, actor_id: brannoch, requester_id: sam, field: 'hpMax', label: 'Max HP', from_value: hpMax, to_value: hpMax + 4,
      status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: sam, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
    });
    await open(sam);
    await opened();
    const reads = countReads();
    world.signInAs(gm);
    await act(async () => {
      await world.db.rpc('answer_sheet_change', { change: 'change-hp', approve: true, seen_version: 1 });
    });
    world.signInAs(sam);
    // The new Max HP shows in place, with no toast (table 92-T).
    await waitFor(() => expect(document.querySelector(`[aria-label*="of ${hpMax + 4}"]`)).not.toBeNull());
    expect(screen.queryByText(`Your GM approved Max HP ${hpMax + 4}.`)).toBeNull();
    expect(reads.rpc('player_tab_for_players')).toBeGreaterThan(0);
    expect(reads.own).toEqual([]);
  });

  // Purpose 3.
  it("keeps the GM's own screen off the Player tab's store", async () => {
    const reads = countReads();
    await open(gm);
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    expect(reads.rpc('player_tab_for_players')).toBe(0);
  });

  // Purpose 4.
  it('empties the screen on a refused read (pst-5, P8), and the next answer opens the tab', async () => {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
    let refusing = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) =>
      name === 'player_tab_for_players' && refusing ? Promise.resolve({ data: { refused: true }, error: null }) : rpc(name, args)) as never);
    await open(sam);
    const said = 'You can no longer see this.';
    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Vitals' })).toBeNull();
    refusing = false;
    // Coming back to the app reads the store again.
    window.dispatchEvent(new Event('focus'));
    expect(await screen.findByRole('region', { name: 'Vitals' })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(said)).toBeNull());
  });
});

describe('a change on the Player tab reads each slice once (#810)', () => {
  /** The campaign's id, for its numbered ticks. */
  const campaignOf = () => String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
  const settle = () => act(async () => new Promise((done) => setTimeout(done, 400)));
  /** Bark hide's page in the Abilities book, and its Take temporary hit points tapped. */
  async function openBark(user: ReturnType<typeof userEvent.setup>) {
    await user.click(await screen.findByRole('button', { name: 'Character' }));
    await user.click(screen.getByRole('button', { name: 'Abilities' }));
    const book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
    await user.click(book.getByRole('button', { name: 'Bark hide' }));
    await user.click(book.getByRole('button', { name: 'Take temporary hit points' }));
  }

  // Purpose 8.
  it('reads the Scene’s slice once after Wield on a pinned row', async () => {
    await withBrannoch();
    numberedTicks(world, campaignOf());
    const user = await open(sam);
    await opened();
    const reads = countReads();
    await user.click(within(screen.getByRole('region', { name: 'Pinned' })).getByRole('button', { name: 'Wield Eel knife' }));
    await waitFor(() => expect(world.tables.events.some((e) => e.type === 'inventory.equip')).toBe(true));
    await settle();
    await settle();
    expect(reads.rpc('scene_for_players')).toBe(1);
    // The Player tab's slice: once, by the campaign's tick, never a second time by the tap.
    expect(reads.rpc('player_tab_for_players')).toBe(1);
    // The change itself is made: the knife is in hand.
    expect(world.tables.inventory_lines.find((l) => l.name === 'Eel knife')!.equipped).toBe(true);
  });

  // Purpose 12.
  it('reads the campaign’s settings once for the left after the GM’s change', async () => {
    await withBrannoch();
    numberedTicks(world, campaignOf());
    const hpMax = Number(world.tables.actors.find((a) => a.id === brannoch)!.hp_max);
    world.tables.sheet_changes.push({
      id: 'change-hp', campaign_id: campaignOf(), actor_id: brannoch, requester_id: sam, field: 'hpMax', label: 'Max HP', from_value: hpMax, to_value: hpMax + 4,
      status: 'waiting', reason: '', answered_by: null, answered_at: null, undone: false, version: 1, created_by: sam, created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z',
    });
    await open(sam);
    await opened();
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    let settings = 0;
    vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
      if (t === 'campaigns' && (new Error().stack ?? '').includes('/useLeftPack.tsx')) settings++;
      return from(t);
    }) as never);
    world.signInAs(gm);
    await act(async () => {
      await world.db.rpc('answer_sheet_change', { change: 'change-hp', approve: true, seen_version: 1 });
    });
    world.signInAs(sam);
    await waitFor(() => expect(document.querySelector(`[aria-label*="of ${hpMax + 4}"]`)).not.toBeNull());
    await settle();
    await settle();
    expect(settings).toBe(1);
  });

  // Purpose 9.
  it('reads each slice once after the hosted sheet saves (temporary hit points taken)', async () => {
    await withBrannoch('bonushp');
    numberedTicks(world, campaignOf());
    const user = await open(sam);
    await opened();
    await openBark(user);
    const ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    const reads = countReads();
    await user.click(ask.getByRole('button', { name: 'Take 5 temporary hit points' }));
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === brannoch)!.bonus_hp).toBe(5));
    await settle();
    await settle();
    expect(reads.rpc('scene_for_players')).toBe(1);
    expect(reads.rpc('player_tab_for_players')).toBe(1);
    // What the player sees is kept: the band in Vitals.
    expect(await within(screen.getByRole('region', { name: 'Vitals' })).findByRole('img', { name: '5 temporary hit points from Bark hide, until you rest' })).toBeTruthy();
  });

  // Purpose 11.
  it('reads each slice once after a use given back on an ability’s page', async () => {
    await withBrannoch('abilitybook');
    numberedTicks(world, campaignOf());
    const user = await open(sam);
    await opened();
    const row = () => within(screen.getByRole('region', { name: 'Pinned', hidden: true })).getByRole('button', { name: new RegExp(`^${QUELL}`), hidden: true });
    expect(row().textContent).toContain('1 of 3 left');
    await user.click(await screen.findByRole('button', { name: 'Character' }));
    await user.click(screen.getByRole('button', { name: 'Abilities' }));
    const book = within(await screen.findByRole('dialog', { name: 'Abilities' }));
    await user.click(book.getByRole('button', { name: QUELL }));
    const reads = countReads();
    await user.click(book.getByRole('button', { name: `Give back a use of ${QUELL}` }));
    await waitFor(() => expect(world.tables.character_play.find((p) => p.actor_id === brannoch)!.uses_spent).toMatchObject({ [QUELL]: 1 }));
    await settle();
    await settle();
    expect(reads.rpc('scene_for_players')).toBe(1);
    expect(reads.rpc('player_tab_for_players')).toBe(1);
    expect(reads.own).toEqual([]);
    expect(row().textContent).toContain('2 of 3 left');
  });

  // Purpose 10.
  it('reads the Scene’s slice after a save on the Player tab shown in Magic’s place (no spells)', async () => {
    await withBrannoch('bonushp');
    const campaign = campaignOf();
    // No tick reaches the screen here, so the only read after the save is the one the save itself asks for.
    const live = world.db as unknown as { channel: (name: string) => { on: (kind: string, options: { table?: string }, told: () => void) => unknown } };
    const channel = live.channel.bind(live);
    live.channel = (name) => {
      const made = channel(name);
      const on = made.on.bind(made);
      made.on = (kind, options, told) => on(kind, options, options.table === 'campaign_ticks' ? () => undefined : told);
      return made;
    };
    // The Magic tab left open (a character whose spells went): the screen shows the Player tab in its place.
    notePlace(sam, { kind: 'campaign', campaign: { id: campaign, name: P1_CAMPAIGN, role: 'player', line: null, retiredAt: null } });
    noteTab(campaign, 'magic');
    keepPlaceForReload();
    world.signInAs(sam);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await opened();
    await openBark(user);
    const ask = within(await screen.findByRole('dialog', { name: 'Take temporary hit points' }));
    const reads = countReads();
    await user.click(ask.getByRole('button', { name: 'Take 5 temporary hit points' }));
    await waitFor(() => expect(world.tables.actors.find((a) => a.id === brannoch)!.bonus_hp).toBe(5));
    await settle();
    expect(reads.rpc('scene_for_players')).toBe(1);
  });
});

/** The tables the Scene's first open no longer reads on its own (P3f): the log view's party and the casting status's sheet. */
const SCENE_OWN = ['actors', 'members', 'companies', 'character_alignments'];

/**
 * Each table read the app sends, by name, from now on. Not the stand-in database's own reads inside an rpc it answers
 * (its `log_names` makes the 21 reads the real function makes in one request).
 */
function tableReads() {
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const names: string[] = [];
  vi.spyOn(world.db, 'from').mockImplementation(((t: string) => {
    if (!(new Error().stack ?? '').includes('fakeDb.ts')) names.push(t);
    return from(t);
  }) as never);
  return names;
}

/** Brannoch with spells, whose class's casting the coat he wears stops when `stopped` (an invented rule). */
async function caster(stopped: boolean) {
  await withBrannoch('spells');
  const warden = world.tables.library_entries.find((e) => e.kind === 'class' && e.pack_entry_id === 'lantern-warden')!;
  const data = warden.data as { spellcasting: Record<string, unknown> };
  if (stopped) data.spellcasting = { ...data.spellcasting, blockedBy: { armour: 'any' }, statusName: "Can't kindle" };
}

const RING = "Can't kindle, while worn. Details";

describe("the Scene's casting status and log on the campaign store (P3f)", () => {
  // Purpose 5.
  it('opens the Scene with no actors, members, companies or alignments request of its own', async () => {
    await withBrannoch();
    const user = await open(sam);
    await opened();
    const names = tableReads();
    await openTab(user, /Scene/);
    await act(async () => new Promise((done) => setTimeout(done, 500)));
    expect(names.filter((t) => SCENE_OWN.includes(t))).toEqual([]);
  });

  // Purpose 6.
  it('shows the casting ring on the Player tab, after the Scene and the Pack too, and never on the Scene', async () => {
    await caster(true);
    const user = await open(sam);
    await opened();
    expect(await screen.findByRole('button', { name: RING })).toBeTruthy();
    await openTab(user, /Scene/);
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    expect(screen.queryByRole('button', { name: RING })).toBeNull();
    await openTab(user, /Pack/);
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    await openTab(user, /Player/);
    expect(await screen.findByRole('button', { name: RING })).toBeTruthy();
  });

  // Purpose 6, the other half.
  it('shows no casting ring when the coat does not stop the class', async () => {
    await caster(false);
    const user = await open(sam);
    await opened();
    await openTab(user, /Scene/);
    await act(async () => new Promise((done) => setTimeout(done, 300)));
    await openTab(user, /Player/);
    await opened();
    expect(screen.queryByRole('button', { name: /while worn/ })).toBeNull();
  });

  // Purpose 7.
  it("gives the same casting status from the screen's character as from the sheet read on its own", async () => {
    await caster(true);
    world.signInAs(sam);
    const campaign = String(world.tables.actors.find((a) => a.id === brannoch)!.campaign_id);
    const character = (await loadMyCharacters(world.db, campaign, sam))!.find((c) => c.id === brannoch)!;
    const play = (await loadCharacterPlay(world.db, brannoch))!;
    const lines = (await loadInventory(world.db, campaign))!.lines;
    const seen: Record<string, CastingNow> = {};
    function Probe({ name, sheet }: { name: string; sheet?: EquipSheet }) {
      const stored = useMemo(() => ({ lines, play, ...(sheet ? { sheet } : {}) }), [sheet]);
      seen[name] = useCastingStatus(world.db, sam, campaign, brannoch, 0, stored);
      return null;
    }
    render(<Probe name="read" />);
    await waitFor(() => expect(seen.read?.statusName).toBe("Can't kindle"));
    const names = tableReads();
    render(<Probe name="character" sheet={character} />);
    await waitFor(() => expect(seen.character).toEqual(seen.read));
    await act(async () => new Promise((done) => setTimeout(done, 100)));
    expect(names.filter((t) => t === 'actors' || t === 'character_alignments')).toEqual([]);
  });
});
