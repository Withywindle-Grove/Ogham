// @vitest-environment jsdom
// sf-8 (plan dec-scene-feedback; page 44, TR1 and TR2, approved 2026-11-26): found treasure on the GM's place page, on
// the stand-in database (the old rows of a place, with their Give and their arrow, went with the old place card, #1693).
// Invented places and things only. In plain words:
//   * #1672 (97-G28): a hoard's box in the book's words opens Treasure here, one list of every treasure at the place with what is left of each: a
//     row's words open the item (#1543), its hand opens the one Give sheet; Send all to party stash is one send with one
//     Undo; what went is listed under it, each with "Take it back" (no arrow), which runs the send's Undo once;
//   * part of a stack leaves the rest; someone outside the party can be given it (#1732); a receiver past their limit is
//     still given to, and the toast says so;
//   * a magic item goes under its plain name.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { giveFind } from '../modules/expedition/findSend.ts';
import type { TurnClock } from '../modules/expedition/placeKnowledge.ts';
import { advanceTime } from '../modules/expedition/play.ts';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { forgetPackPlaces, loadGroupPlaces, setPlace, type GroupPlace } from '../modules/expedition/placePlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { newestUndo, newToasts } from '../testing/toasts.ts';
import { openFromBox, ScenePlace } from '../testing/scenePlace.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { createAppRegistry } from './commandRegistry.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const registry = createAppRegistry();
let world: FakeWorld;
let gmId: string;
let campaign: string;
const gm = (): CurrentUser => ({ id: gmId, roles: { [campaign]: 'gm' } }) as CurrentUser;

const SHED = {
  id: 'net-shed',
  name: 'The net shed',
  key: '3',
  type: 'area',
  playerView: { text: 'Nets hang to dry over a cold brazier.' },
  gm: {
    text: {
      blocks: [
        { title: 'Crate', box: [{ p: 'It is nailed shut.' }], tap: { hoard: 'Crate' } },
        { title: 'Sea chest', box: [{ p: 'Its lid is swollen.' }], tap: { hoard: 'Sea chest' } },
      ],
    },
  },
  hoards: [
    { name: 'Crate', text: 'Eight flasks of lamp oil, dry.' },
    { name: 'Sea chest', text: 'Two moon opals and a keg of iron nails.' },
  ],
  treasure: [
    { text: 'Bronze ring', magicItem: { name: 'Ring of the Drowned Bell', text: 'Its wearer is steadier against harm.', noticed: 'Cold to the touch.' } },
    { text: 'Lamp oil', qty: 8, hoard: 'Crate' },
    { text: 'Moon opal', qty: 2, hoard: 'Sea chest' },
    { text: 'Iron nail', qty: 999, hoard: 'Sea chest' },
  ],
};

async function atShed(extra: { text: string; coins?: Record<string, number>; itemId?: string; hoard: string }[] = []): Promise<{ trip: string; row: GroupPlace }> {
  const shed = { ...SHED, treasure: [...SHED.treasure, ...extra] };
  world.tables.packs.push({ id: 'pack-reed', owner_user_id: gmId, campaign_id: null, name: 'The Reed Marches', kind: 'adventure', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
  world.tables.campaign_packs.push({ id: 'cp-reed', campaign_id: campaign, pack_id: 'pack-reed', pack_name: 'The Reed Marches', option_choices: {}, priority: 1 });
  world.tables.library_entries.push({ id: 'entry-net-shed', pack_id: 'pack-reed', kind: 'location', pack_entry_id: shed.id, name: shed.name, data: shed });
  const started = (await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never)) as unknown as { data: { id: string } | null };
  const trip = started.data!.id;
  const moved = await runCommand(registry, world.db, gm(), setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: 'pack-reed', packEntryId: shed.id, name: shed.name, data: shed } });
  if (!moved.ok) throw new Error(moved.message);
  return { trip, row: (await loadGroupPlaces(world.db, campaign, trip))!.get(1)! };
}

/** The expedition's step for the "turn N" words: a turn of ten minutes, the expedition started at the clock's 0. */
const TURNS: TurnClock = { startedAt: 0, step: { value: 1, unit: 'turn' }, units: { turn: 600, hour: 3600, day: 86400 } };

async function page(turns: TurnClock | null = null) {
  const { row } = await atShed();
  drawn(row, turns);
}

/** The place page drawn (again) for a trip already set up. */
function drawn(row: GroupPlace, turns: TurnClock | null) {
  render(
    <ToastHost>
      <ScenePlace db={world.db} user={gm()} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} expeditionId={String(world.tables.expeditions[0]!.id)} row={row} turns={turns} />
    </ToastHost>,
  );
}

/** Treasure here, opened from a hoard's box in the book's words. */
const openList = (hoard = 'Crate') => openFromBox(`Open the treasure: ${hoard}`, 'Treasure here');
const sheet = (name: string | RegExp = 'Treasure here'): HTMLElement => screen.getByRole('dialog', { name });
/** A row's hand on Treasure here, by the treasure's words. */
const hand = (words: string): HTMLElement => within(sheet()).getByRole('button', { name: `Give ${words}` });
/** Every treasure on the list, as its row names it. */
const listed = (): (string | null)[] => [...sheet().querySelectorAll('.treasure-row__name')].map((n) => n.textContent);
/** Where each thing sent from here went, as the lines under the list say it. */
const sentLines = (): (string | null)[] => [...sheet().querySelectorAll('.hoard-sent')].map((n) => n.textContent);
const toStash = async (name: string) => userEvent.click(within(sheet(name)).getByRole('button', { name: 'Send to party stash' }));
/** The newest toast's Undo; an older send's toast may stand behind it (std-49). */
const undo = async () => userEvent.click(newestUndo());
/** Everything in play, by name and count: what an Undo must put back. */
const held = () => world.tables.inventory_lines.map((l) => [l.name, l.qty]);

beforeEach(() => {
  world = createFakeDb();
  gmId = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gmId);
  world.signInAs(gmId);
  forgetPackPlaces();
  forgetCampaignSetting();
});
afterEach(cleanup);

describe('found treasure (sf-8)', () => {
  // Purpose (97-G28): any hoard's box opens every treasure at the place, in the pack's order, each with its count, its
  // own hand and what it does; the edit row stands under them; Send all to party stash is the one accent.
  it.each(['Crate', 'Sea chest'])('lists all treasure here from the box of the %s, each with Give, and one accent', async (hoard) => {
    await page();
    await openList(hoard);
    expect(listed()).toEqual(['Bronze ring', '8 lamp oil', '2 moon opal', '999 iron nail']);
    expect([...sheet().querySelectorAll('.treasure-row')].every((row) => row.querySelectorAll('button').length === 2)).toBe(true);
    expect(sheet().querySelector('.treasure-row')?.textContent).toBe('Bronze ring – Its wearer is steadier against harm.');
    expect(within(sheet()).getByRole('button', { name: "Edit the piece's words" })).toBeTruthy();
    expect([...sheet().querySelectorAll('.button-primary, .stacked-button--primary')].map((b) => b.textContent)).toEqual(['Send all to party stash']);
  });

  // Purpose (#1543): a row's words open the item itself: its name and its words, and Give, which opens the Give sheet; ✕
  // on either goes back to the list.
  it('a row opens its item, which can be given from there', async () => {
    await page();
    await openList();
    await userEvent.click(within(sheet()).getByRole('button', { name: /^Bronze ring/ }));
    const item = sheet('Bronze ring');
    expect(within(item).getByText('Its wearer is steadier against harm.')).toBeTruthy();
    // Its name is the one title of a pop-up (std-5, #2384), said once.
    expect(within(item).getAllByText('Bronze ring').map((n) => n.tagName)).toEqual(['H2']);
    await userEvent.click(within(item).getByRole('button', { name: 'Give' }));
    await userEvent.click(within(sheet('Give the bronze ring')).getByRole('button', { name: 'Close' }));
    await userEvent.click(within(sheet('Bronze ring')).getByRole('button', { name: 'Close' }));
    expect(listed()).toHaveLength(4);
    expect(held()).toEqual([]);
  });

  // Purpose (#2036): a coat of the setting found in a hoard reads its armour class in the style the campaign chose.
  it('reads a found coat’s armour class in the style the campaign chose', async () => {
    const both = ['ascending', 'descending'].map((id) => ({ id, name: id }));
    const fen = (kind: string, id: string, data: Record<string, unknown>) => world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name: String(data.name), data: { id, ...data } });
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'Fen Rules', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {} });
    world.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: { 'fen-ac': 'descending' }, priority: 2 });
    fen('option', 'fen-ac', { name: 'Armour class', default: 'ascending', ruleKey: 'ac-style', choices: both });
    fen('item', 'scaled-coat', { name: 'Scaled coat', category: 'armour', armour: { ac: 5, aac: 14 } });
    const { row } = await atShed([{ text: 'Scaled coat', itemId: 'scaled-coat', hoard: 'Crate' }]);
    drawn(row, null);
    await openList();
    await userEvent.click(within(sheet()).getByRole('button', { name: /^Scaled coat/ }));
    await waitFor(() => expect(sheet('Scaled coat').textContent).toMatch(/Armour class\s*5/));
  });

  // Purpose (#1659): part of a stack goes; the list and the next Give count what is left; the toast's Undo and the log's
  // leave the same: nobody has it, and all eight are back.
  it('gives part of a stack, and counts what is left', async () => {
    const wren = world.addCharacter(campaign, 'Wren', {});
    await page();
    const start = held();
    for (const way of ['toast', 'take back'] as const) {
      await openList();
      await userEvent.click(hand('8 lamp oil'));
      const box = within(sheet('Give 8 lamp oil')).getByLabelText('How many');
      await userEvent.clear(box);
      await userEvent.type(box, '5');
      await userEvent.click(within(sheet('Give 5 lamp oil')).getByRole('radio', { name: 'Wren' }));
      await userEvent.click(within(sheet('Give 5 lamp oil')).getByRole('button', { name: 'Give' }));
      expect(await screen.findByText('Sent to Wren: 5 lamp oil.')).toBeTruthy();
      expect(world.tables.inventory_lines.map((l) => [l.name, l.qty, l.actor_id])).toEqual([['Lamp oil', 5, wren]]);
      await waitFor(() => expect(listed()).toContain('3 lamp oil'));
      if (way === 'toast') await undo();
      else {
        await userEvent.click(within(sheet()).getByRole('button', { name: /^5 lamp oil/ }));
        await userEvent.click(within(sheet('5 lamp oil')).getByRole('button', { name: 'Take it back' }));
      }
      await waitFor(() => expect(listed()).toContain('8 lamp oil'));
      expect(held()).toEqual(start);
      await userEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    }
  });

  // Purpose (#1732): treasure given to someone outside the party leaves the list and is in nobody's pack; no line says it
  // was sent, as it can't be taken back; the toast's Undo puts it back on the list.
  it('gives a treasure to someone outside the party, with Undo', async () => {
    await page();
    await openList();
    await userEvent.click(hand('bronze ring'));
    await userEvent.click(within(sheet('Give the bronze ring')).getByRole('radio', { name: 'Someone else' }));
    await userEvent.type(within(sheet('Give the bronze ring')).getByLabelText('Who or what gets it'), 'Old Marrow');
    await userEvent.click(within(sheet('Give the bronze ring')).getByRole('button', { name: 'Give' }));
    expect(await screen.findByText('Gave bronze ring away to Old Marrow.')).toBeTruthy();
    await waitFor(() => expect(listed()).toEqual(['8 lamp oil', '2 moon opal', '999 iron nail']));
    expect(held()).toEqual([]);
    expect(sentLines()).toEqual([]);
    await undo();
    await waitFor(() => expect(listed()).toHaveLength(4));
  });

  // Purpose (#2048): a coin that only a rules set an optional rule switches off lists has no word of the setting's in
  // Treasure here, so the pack's own words stand; with the rule on, it reads by the setting's word.
  it.each([['off', 'A pouch of rings'],['on', '7 rings']])('names a hoard’s coin by the rules sets in force, with the optional rule %s', async (choice, words) => {
    const { row } = await atShed([{ text: 'A pouch of rings', coins: { ring: 7 }, hoard: 'Crate' }]);
    Object.assign(world.tables.campaign_packs[0]!, { option_choices: { 'ring-money': choice } });
    const rule = { default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }] };
    const rings = { option: 'ring-money=on', currency: [{ key: 'ring', label: 'rings', valueInBase: 1 }] };
    for (const [kind, id, data] of [['option', 'ring-money', rule], ['rulesSet', 'ring-rules', rings]] as const) world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-reed', kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
    drawn(row, null);
    await openList();
    await waitFor(() => expect(listed().at(-1)).toBe(words));
  });

  // Purpose: a receiver past their limit is still given to, and the send's toast says so, as the Pack's own does; within
  // the limit it says nothing.
  it('gives past the receiver’s limit, with the warning in the toast', async () => {
    const wren = world.addCharacter(campaign, 'Wren', {});
    world.addCharacter(campaign, 'Ash', {});
    Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { encumbrance: { mode: 'coin' } } });
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'Fen Rules', kind: 'setting', version: '1', format_version: 4, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
    world.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, priority: 2 });
    const encumbrance = { mode: 'coin', coin: { maxLoadCoin: 1000, tiers: [{ label: 'Loaded', max: 1000, effect: 'Slower' }], overMax: 'Stuck' } };
    world.tables.library_entries.push({ id: 'entry-fen-rules', pack_id: 'pack-fen', kind: 'rulesSet', pack_entry_id: 'fen-rules', name: 'Fen rules', data: { id: 'fen-rules', name: 'Fen rules', encumbrance } });
    await page();
    world.tables.inventory_lines.push({
      id: 'line-anvil', campaign_id: campaign, actor_id: wren, location_id: null, library_entry_id: null, name: 'Small anvil', category: 'gear', weight_coin: 1100, slots: null, stack: 1, qty: 1,
      container_line_id: null, equipped: false, how_got: 'found', cost: '', notes: '', item_data: {}, source_pack_id: null, source_entry_id: null, charges_left: null, charges_hidden: false, charges_used: 0,
      spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, version: 1, created_at: '2026-10-23T10:00:00Z',
    });
    await openList();
    for (const who of ['Ash', 'Wren'] as const) {
      const [words, title] = who === 'Ash' ? ['2 moon opal', 'Give 2 moon opal'] : ['bronze ring', 'Give the bronze ring'];
      await userEvent.click(hand(words));
      await userEvent.click(within(sheet(title)).getByRole('radio', { name: who }));
      await userEvent.click(within(sheet(title)).getByRole('button', { name: 'Give' }));
      expect(await screen.findByText(`Sent to ${who}: ${words}.`)).toBeTruthy();
      if (who === 'Ash') await new Promise((done) => setTimeout(done, 200));
      else await waitFor(() => expect(document.querySelector('.toast__warning')?.textContent).toBe('Over the limit: 1,100 of 1,000.'));
      expect(document.querySelectorAll('.toast__warning')).toHaveLength(who === 'Ash' ? 0 : 1);
    }
    expect(world.tables.inventory_lines.some((l) => l.name === 'Bronze ring' && l.actor_id === wren)).toBe(true);
  });

  // Purpose: Send all to party stash sends what is left of everything in one change: one toast, and its one Undo puts
  // everything back, a part given before it staying given. With nothing left the list closes, and focus is on the box it
  // was opened from, never lost on the page; opened again it says who has what.
  it('sends all that is left to the party stash as one change with one Undo', async () => {
    world.addCharacter(campaign, 'Wren', {});
    await page();
    await openList();
    await userEvent.click(hand('2 moon opal'));
    await userEvent.click(within(sheet('Give 2 moon opal')).getByRole('button', { name: 'Lower How many' }));
    await userEvent.click(within(sheet('Give 1 moon opal')).getByRole('radio', { name: 'Wren' }));
    await userEvent.click(within(sheet('Give 1 moon opal')).getByRole('button', { name: 'Give' }));
    await waitFor(() => expect(listed()).toContain('1 moon opal'));
    const before = held();
    const sends = () => new Set(world.tables.events.filter((e) => e.type === 'find.give').map((e) => e.request_id)).size;
    expect(sends()).toBe(1);
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Send all to party stash' }));
    expect(await screen.findByText('Put in the party stash: bronze ring, 8 lamp oil, 1 moon opal, 999 iron nail.')).toBeTruthy();
    expect(sends()).toBe(2);
    expect(screen.queryByRole('dialog')).toBeNull();
    // The hoard's box says that it is given (#2383).
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Open the treasure: Crate, given' })));
    await undo();
    await waitFor(() => expect(held()).toEqual(before));
    await openList();
    await waitFor(() => expect(listed()).toEqual(['Bronze ring', '8 lamp oil', '1 moon opal', '999 iron nail']));
    // Sent again: the list has nothing left to give and says who has what.
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Send all to party stash' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openList('Sea chest, given');
    await waitFor(() => expect(sentLines()).toEqual(['Sent to Wren.', 'In the party stash.']));
  });

  // Purpose: what was sent is listed under the treasure left, with where it went; its sheet offers "Take it back", with no
  // arrow; a tap runs the send's Undo once with no toast (page 92 part 2, 92-7: the list shows the thing back). The thing
  // went under its plain name. The send's own toast may still stand (std-49).
  it('a sent treasure says where it went; Take it back undoes the send once, with no toast', async () => {
    await page();
    await openList();
    await userEvent.click(hand('bronze ring'));
    await toStash('Give the bronze ring');
    await screen.findByText('Put in the party stash: bronze ring.');
    expect(world.tables.inventory_lines.map((l) => l.name)).toEqual(['Bronze ring']);
    await waitFor(() => expect(sentLines()).toEqual(['In the party stash.']));

    // Still open, with focus on the hand that took the ring's place, never lost on the page.
    expect(listed()).not.toContain('Bronze ring');
    await waitFor(() => expect(document.activeElement).toBe(hand('8 lamp oil')));
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await openList();
    await userEvent.click(within(sheet()).getByRole('button', { name: /^Bronze ring/ }));
    expect(within(sheet('Bronze ring')).getByText('In the party stash.')).toBeTruthy();
    const back = within(sheet('Bronze ring')).getByRole('button', { name: 'Take it back' });
    expect(back.querySelector('.list-row__chevron, svg[data-chevron]')).toBeNull();
    await userEvent.click(back);
    await waitFor(() => expect(listed()).toContain('Bronze ring'));
    expect(world.tables.inventory_lines).toHaveLength(0);
    expect(world.tables.events.filter((e) => e.reverts_event_id).length).toBeGreaterThan(0);
    expect(screen.queryByText('Taken back from the party stash: bronze ring.')).toBeNull();
    expect(newToasts(['Put in the party stash: bronze ring.'])).toEqual([]);
    expect(sentLines()).toEqual([]);
  });

  // Purpose (TR1): in an expedition under way, a sent piece's sheet names the turn it was sent in, "turn 3".
  it('a sent piece names the turn it was sent in', async () => {
    // Twenty minutes in: the third turn of ten minutes.
    world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = 1200;
    await page(TURNS);
    await openList();
    await userEvent.click(hand('bronze ring'));
    await toStash('Give the bronze ring');
    await screen.findByText('Put in the party stash: bronze ring.');
    await waitFor(() => expect(sentLines()).toHaveLength(1));
    // The clock moves on two turns after the send: the line still names the turn it was sent in, read from the clock's
    // own changes in the log.
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const moved = await runCommand(registry, world.db, gm(), advanceTime, { campaignId: campaign, clock: { id: String(clock.id), campaignId: campaign, seconds: 1200, version: Number(clock.version) }, seconds: 1200 });
    expect(moved.ok).toBe(true);
    // Drawn afresh, so the clock is read again (now 2400, with its change in the log).
    const trip = String(world.tables.expeditions[0]!.id);
    cleanup();
    drawn((await loadGroupPlaces(world.db, campaign, trip))!.get(1)!, TURNS);
    await openList();
    expect(await within(sheet()).findByText('In the party stash, turn 3.')).toBeTruthy();
  });

  // Purpose (#1601): a piece sent more than 1,000 moves of the clock ago still names the turn it was sent in: the read
  // of the clock's moves goes back to the oldest send from this place.
  it('a piece sent more than 1,000 moves of the clock ago names its turn', async () => {
    const { row } = await atShed();
    const sent = await runCommand(registry, world.db, gm(), giveFind, { campaignId: campaign, to: null, placeId: row.place!.id, things: [{ name: 'Bronze ring', qty: 1 }], coins: {}, rows: ['0:thing'] });
    if (!sent.ok) throw new Error(sent.message);
    const clock = world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!;
    const move = (seq: number, seconds: number) =>
      world.tables.events.push({ id: `move-${seq}`, seq, campaign_id: campaign, type: 'clock.advance', level: 'verbose', audience: 'all', actor_user_id: gmId, target_table: 'campaign_clocks', target_id: clock.id, before: { seconds: 0 }, after: { seconds }, fiat: false, reason: null, reverts_event_id: null, request_id: `move-request-${seq}`, created_at: '2026-12-01T10:00:00Z' });
    // Twenty minutes in at the send, the third turn of ten minutes; then the clock's later moves.
    move(-1, 1200);
    for (let n = 0; n < 1100; n += 1) move(1_000_000 + n, 6000);
    drawn(row, TURNS);
    await openList();
    expect(await within(sheet()).findByText('In the party stash, turn 3.')).toBeTruthy();
  });

  // Purpose: when the send can't be undone (the thing has changed since), the error toast gives the reason, as every
  // refused command on this page does, and no pop-up opens (sf-27: the refusal pop-up is drawn after 5 Dec).
  it('Take it back refused: the error toast gives the reason, no pop-up', async () => {
    await page();
    await openList();
    await userEvent.click(hand('bronze ring'));
    await toStash('Give the bronze ring');
    await screen.findByText('Put in the party stash: bronze ring.');
    world.tables.inventory_lines = [];
    await waitFor(() => expect(sentLines()).toHaveLength(1));
    await userEvent.click(within(sheet()).getByRole('button', { name: /^Bronze ring/ }));
    await userEvent.click(within(sheet('Bronze ring')).getByRole('button', { name: 'Take it back' }));
    expect(await screen.findByText("That's changed since. Undo the later change first.")).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: "Can't take it back" })).toBeNull();
  });

  // Purpose: with everything sent, the list has no treasure and no Send all (never a disabled button), only what was sent
  // and the edit row.
  it('with everything sent, the list has no Send all', async () => {
    await page();
    await openList();
    await userEvent.click(within(sheet()).getByRole('button', { name: 'Send all to party stash' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await openList('Crate, given');
    await waitFor(() => expect(listed()).toEqual([]));
    expect(within(sheet()).queryByRole('button', { name: 'Send all to party stash' })).toBeNull();
    expect(within(sheet()).getAllByText('In the party stash.')).toHaveLength(1);
    expect(within(sheet()).getByRole('button', { name: "Edit the piece's words" })).toBeTruthy();
  });

  // Purpose (fxl-1, ⚑ 4 A): a hoard partly sent still gives what is left, and says what went.
  it('a hoard partly sent still gives the rest', async () => {
    await page();
    await openList('Sea chest');
    await userEvent.click(hand('2 moon opal'));
    await toStash('Give 2 moon opal');
    await screen.findByText('Put in the party stash: 2 moon opal.');
    await waitFor(() => expect(sentLines()).toEqual(['In the party stash.']));
    expect(listed()).toEqual(['Bronze ring', '8 lamp oil', '999 iron nail']);
    expect(hand('999 iron nail')).toBeTruthy();
  });
});

describe('Give opens in the middle (FX3-3, #813; fx3-7; 77-E1)', () => {
  /** The pop-up open now is the centred card (`.dialog--centred`, 440 to 720 px from 700 px), never the Side panel. */
  const centred = (name?: string) => {
    expect(sheet(name).className).toContain('dialog--centred');
    expect(sheet(name).className).not.toContain('dialog--side');
    expect(document.querySelector('.dialog__backdrop--side')).toBeNull();
  };

  // Purpose (fx3-7; 77-E1): on a tablet and the PC, Treasure here, an item's sheet and the Give sheet open as the centred
  // card, as every other pop-up does, never as a panel fixed at the right edge (F-018).
  it('Treasure here and the sheets over it open as the centred card on a tablet', async () => {
    await page();
    await openList();
    centred();
    await userEvent.click(within(sheet()).getByRole('button', { name: /^Bronze ring/ }));
    centred('Bronze ring');
    await userEvent.click(within(sheet('Bronze ring')).getByRole('button', { name: 'Give' }));
    centred('Give the bronze ring');
  });
});
