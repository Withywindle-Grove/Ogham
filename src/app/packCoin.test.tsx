// @vitest-environment jsdom
// The coin on the Pack page (K9, K10; December step 6, piece c; pu-8; perf P7b, #730; DC7, #892). What each act of the
// Purse pop-up does is packPage/pursePopUp.test.tsx's. Invented coins and names only (hard rule 2). Purposes:
//   1. Hidden means hidden: another player's Pack shows only their own coin, and a player's Pack never asks the
//      database for a purse that isn't its own player's (and the database sends a player no other living purse).
//   2. Coin weighs one a coin (FB-11, #1399): a purse full of coin adds every coin to the load's figure, and Load says
//      how many of it are coin. In slots (#1872), coin takes the slots the setting says, and the score it names moves
//      the limit.
//   3. A spend and a give show before the database answers; one that it refuses brings the coin back and says why.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { openTab } from '../testing/playerTabs.ts';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign = '';
let gm = '';
let sam = '';
let tess = '';
let wren = '';
let moss = '';
type User = ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  localStorage.removeItem('grimoire.packOpen');
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Wren (Sam's) and Moss (Tess's) in a campaign whose invented rules name three coins; each purse holds `coins`. */
async function coinWorld(coins: { wren?: Record<string, number>; moss?: Record<string, number> } = {}) {
  gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  tess = world.addPerson('tess@lantern.example', 'Tess');
  campaign = world.addCampaign('The Ash Barrows', gm);
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  moss = world.addCharacter(campaign, 'Moss', { ownerId: tess });
  world.addMember(campaign, sam, 'player', wren);
  world.addMember(campaign, tess, 'player', moss);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  world.tables.library_entries.push({
    id: 'entry-fen-rules',
    pack_id: 'pack-fen',
    kind: 'rulesSet',
    pack_entry_id: 'fen-rules',
    name: 'Fen rules',
    data: {
      id: 'fen-rules',
      name: 'Fen rules',
      encumbrance: { mode: 'coin', coin: { maxLoadCoin: 1200, tiers: [{ label: 'Light', max: 400, movement: '125' }, { label: 'Laden', max: 1200, movement: '60' }], overMax: 'Stuck in the mud' } },
      currency: [
        { key: 'crown', label: 'crowns', valueInBase: 100 },
        { key: 'heron', label: 'herons', valueInBase: 10 },
        { key: 'bit', label: 'bits', valueInBase: 1 },
      ],
    },
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 1 });
  world.tables.inventory_lines.push({
    id: 'line-coil',
    campaign_id: campaign,
    actor_id: wren,
    location_id: null,
    library_entry_id: null,
    name: 'Coil of reed rope',
    category: 'gear',
    weight_coin: 50,
    slots: null,
    stack: 1,
    qty: 1,
    container_line_id: null,
    equipped: false,
    how_got: 'found',
    cost: '',
    notes: '',
    item_data: {},
    source_pack_id: null,
    source_entry_id: null,
    charges_left: null,
    charges_hidden: false,
    charges_used: 0,
    spent_shown: false,
    last_roll: null,
    pinned: false,
    at_hand_hidden: false,
    approval: 'approved',
    per_units: 1,
    version: 1,
    created_at: '2026-10-23T10:00:00Z',
  });
  // The purse rows are made on the first read; then each holds what the test gives it.
  world.signInAs(gm);
  await world.db.from('purses' as never).select('*');
  world.tables.purses.find((p) => p.actor_id === wren)!.coins = coins.wren ?? {};
  world.tables.purses.find((p) => p.actor_id === moss)!.coins = coins.moss ?? {};
  world.signInAs(sam);
}

async function openPack(name = 'Wren'): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Pack');
  // A name ending in "s" takes the mark alone ("Moss’ pack"; Home One audit of #50 round 3, finding 1).
  expect(await screen.findByRole('heading', { name: /s$/.test(name) ? `${name}’ pack` : `${name}’s pack` })).toBeTruthy();
  return user;
}

/** The Purse tile, a button named "Purse: <the coin's words>"; it opens the Purse pop-up. */
const coinRow = () => screen.findByRole('button', { name: /^Purse: / });
/** The coin's words as the Purse tile says them: its name without "Purse: " and its tags. */
const coinWords = async () => (await coinRow()).getAttribute('aria-label')!.replace(/^Purse: /, '').replace(/(, new)?(, waiting)?$/, '');
const purseOf = (actorId: string) => world.tables.purses.find((p) => p.actor_id === actorId)!.coins as Record<string, number>;
const sheet = () => screen.getByRole('dialog');
/** The tile's word, its first coin. */
const tileWord = async () => (await coinRow()).querySelector('.raised-tile__word')!;
/** Types an amount of herons in the Purse pop-up. */
const typeHerons = async (user: User, count: string) => user.type(within(sheet()).getByRole('textbox', { name: /heron/i }), count);
const newLoad = () => screen.findByRole('button', { name: /^Load: / });

describe('hidden means hidden, and coin weighs one a coin', () => {
  it('another player’s Pack shows only their own coin, and the Pack asks for no purse but its own player’s', async () => {
    await coinWorld({ wren: { heron: 30 }, moss: { crown: 7 } });
    world.signInAs(tess);
    const asked: unknown[] = [];
    const from = world.db.from.bind(world.db);
    vi.spyOn(world.db, 'from').mockImplementation(((table: string) => {
      const query = from(table as never);
      if (table !== 'purses') return query;
      const eq = query.select.bind(query);
      return Object.assign(query, {
        select: (...args: unknown[]) => {
          const chain = (eq as (...a: unknown[]) => { eq: (c: string, v: unknown) => unknown })(...args);
          const realEq = chain.eq.bind(chain);
          chain.eq = (column: string, value: unknown) => {
            if (column === 'actor_id') asked.push(value);
            return realEq(column, value);
          };
          return chain;
        },
      });
    }) as never);
    await openPack('Moss');
    expect(await coinWords()).toBe('7 crowns');
    expect(document.body.textContent).not.toMatch(/30 herons/);
    expect(asked.every((id) => id === moss)).toBe(true);
    // On the campaign store (perf P5, #729) the Pack asks by no character: its one read of the coin carries every purse
    // the read rule gives her, Moss's and never Wren's.
    const { data } = await world.db.rpc('pack_for_players', { campaign });
    const purses = (data as { parts: { purses: { actor_id: string | null }[] } }).parts.purses.map((p) => p.actor_id);
    expect(purses).toContain(moss);
    expect(purses).not.toContain(wren);
  });

  it('the database sends a player no other living character’s purse, whatever the Pack asks', async () => {
    await coinWorld({ wren: { heron: 30 }, moss: { crown: 7 } });
    world.signInAs(tess);
    const { data } = await world.db.from('purses').select('actor_id, coins');
    const actors = (data ?? []).map((p) => p.actor_id);
    expect(actors).toContain(moss);
    expect(actors).not.toContain(wren);
  });

  it('a purse full of coin adds every coin to the load, and Load says how many are coin', async () => {
    await coinWorld({ wren: { crown: 999, heron: 999, bit: 999 } });
    const user = await openPack();
    await coinRow();
    // The rope's 50 and her 2,997 coins, one weight each, every kind alike.
    expect((await newLoad()).getAttribute('aria-label')).toMatch(/3,047 of 1,200/);
    await user.click(await newLoad());
    const things = within(await screen.findByRole('dialog', { name: 'Load' })).getByRole('list', { name: 'What you carry, heaviest first' });
    expect(within(things).getAllByRole('listitem')[0]!.textContent).toMatch(/^Purse.*2,997/);
  });

  it('counts coin in slots where the setting says how many take one, and moves the limit by the score it names', async () => {
    await coinWorld({ wren: { crown: 150, bit: 51 } });
    Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'slot' } } });
    Object.assign(world.tables.inventory_lines.find((l) => l.id === 'line-coil')!, { slots: 1 });
    Object.assign(world.tables.actors.find((a) => a.id === wren)!, { fields: { grit: 16 } });
    const rules = world.tables.library_entries.find((e) => e.id === 'entry-fen-rules')!.data as { encumbrance: Record<string, unknown> };
    rules.encumbrance = {
      mode: 'slot',
      slot: { coinsPerSlot: 100, tiers: [{ label: 'Light', maxSlots: 2, movement: '125' }, { label: 'Laden', maxSlots: 6, movement: '60' }] },
      scoreLimit: { ability: 'GRIT', table: [{ min: 16, add: 3 }] },
    };
    await openPack();
    await coinRow();
    // The rope's slot and 3 for 201 coins, of 6 and the 3 of the score.
    await waitFor(async () => expect((await newLoad()).getAttribute('aria-label')).toContain('4 of 9'));
  });
});

describe('a spend shown at once on the store (perf P7b, #730; page 71, A4, B1)', () => {
  /** Holds the database's answer to the next spend until the test lets it go. */
  function holdSpend() {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'purse_spend') return rpc(name, args);
      // The real request, with its headers and signal, sent once the gate opens.
      const real = rpc(name, args) as PromiseLike<unknown> & { setHeader: (k: string, v: string) => unknown; abortSignal?: (s: AbortSignal) => unknown };
      const builder = {
        setHeader: (key: string, value: string) => (real.setHeader(key, value), builder),
        abortSignal: (signal: AbortSignal) => (real.abortSignal?.(signal), builder),
        then: (done: (v: unknown) => unknown, fail?: (r: unknown) => unknown) => gate.then(() => real).then(done, fail),
      };
      return builder;
    }) as never);
    return { release };
  }

  // Purpose: the spend shows before the database answers: the sheet shuts and the tile drops at once, and the
  // toast has Undo (docs/specs/pack-tab.md, PKT8); after a second still waiting, the dashed "waiting" tag stands after the coin (pst-2); saved, it goes.
  it('shows the spend and its toast at once, the waiting tag after a second, and nothing more once saved', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    const held = holdSpend();
    await user.click(await coinRow());
    await typeHerons(user, '4');
    await user.click(within(sheet()).getByRole('button', { name: 'Spend' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Wren spent 4 herons')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    await waitFor(async () => expect((await tileWord()).textContent).toBe('26 herons'));
    expect((await coinRow()).querySelector('.sync-tag')).toBeNull();
    await waitFor(async () => expect((await coinRow()).querySelector('.sync-tag--waiting')!.textContent).toBe('waiting'), { timeout: 2000 });
    expect((await coinRow()).getAttribute('aria-label')).toBe('Purse: 26 herons, waiting');
    held.release();
    await waitFor(() => expect(purseOf(wren)).toEqual({ heron: 26 }));
    await waitFor(async () => expect((await coinRow()).querySelector('.sync-tag')).toBeNull());
    expect((await coinRow()).querySelector('.value-return')).toBeNull();
  });

  // Purpose (pst-1, pst-8; ⚑ 1 of P7b, C; page 92 part 2, 92-10): refused because the purse holds less by then, the coin
  // comes back with the fade, and the error toast says so and what it holds now, with no Undo and no Try again.
  it('a refused spend shows the error toast "Someone changed this first. It’s 8 herons now." and brings the coin back with the fade', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await typeHerons(user, '12');
    // Spent elsewhere meanwhile: the database holds 8, the screen still 30.
    purseOf(wren).heron = 8;
    await user.click(within(sheet()).getByRole('button', { name: 'Spend' }));
    const refusal = await screen.findByRole('alert');
    expect(refusal.textContent).toBe("Problem: Someone changed this first. It's 8 herons now.");
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect((await tileWord()).textContent).toBe('30 herons');
    expect((await tileWord()).querySelector('.value-return')).toBeTruthy();
    expect(purseOf(wren)).toEqual({ heron: 8 });
  });
});

describe('a give shown at once on the store (DC7, #892)', () => {
  // Purpose (pst-1, pst-8): a give refused because the purse holds less by then brings the coin back with the fade, and
  // the toast turns into the error toast with what it holds now, with no Undo.
  it('turns the toast into "Someone changed this first. It’s 8 herons now." and brings the coin back with the fade', async () => {
    await coinWorld({ wren: { heron: 30 } });
    const user = await openPack();
    await user.click(await coinRow());
    await typeHerons(user, '12');
    await user.click(within(sheet()).getByRole('button', { name: 'Give' }));
    await user.click(await screen.findByRole('radio', { name: 'Moss' }));
    purseOf(wren).heron = 8;
    await user.click(within(sheet()).getByRole('button', { name: /^Give/ }));
    const refusal = await screen.findByRole('alert');
    expect(refusal.textContent).toBe("Problem: Someone changed this first. It's 8 herons now.");
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect((await tileWord()).textContent).toBe('30 herons');
    expect((await tileWord()).querySelector('.value-return')).toBeTruthy();
    expect(purseOf(moss)).toEqual({});
  });
});
