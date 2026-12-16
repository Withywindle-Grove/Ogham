// @vitest-environment jsdom
// Locks and ways that open (EB8, ticket #805; spec encounter-loop-b, "A locked way" and "A way that opens after an
// event"; elb-6 A, elb-7 A; frames 69-10, 69-11 B to D and F, 69-12 B, C and F), clicked through against the stand-in
// database: Move on's sheet beside the time strip, as the place page puts it. Invented places, keys and people.
// The tests, purpose first:
//   - A locked way's row says "Locked: the strongroom door."; its step names the key and who carries it, then the
//     pack's note, and asks "Do they get through?".
//   - With no one carrying the key the step says "No one in the party carries it."; a lock that names no key shows the
//     lock and its note only.
//   - Yes moves the party and leaves the way open, in one request; the toast says "The strongroom door is open."; once
//     open, the way has no lock line and asks nothing.
//   - One Undo puts the party back and locks the way again; the toast's Undo and the log's leave the same state.
//   - A way not open says "Not open: when three lamps are lit." (or "Not open.") and offers Open the way in place of its
//     ways; Open the way opens it for the campaign with a toast and Undo, the row becomes a way as any other, and the
//     players' ways on gain it, never before; its Undo, by the toast or the log, closes it again.
//   - Opening a way the pack also marks `hidden` reveals it to players (#805's ⚑ 1, ruled A) and its row loses "Hidden
//     from players"; its Undo, by the toast or the log, unsends it; a `hidden` way that waits for nothing stays unsent.
//   - The log: the GM's lines say the door is open and the way opened; a player's line says nothing of the door.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LogView } from './LogView.tsx';
import { MoveOnWiring } from './MoveOn.tsx';
import { SceneMoveProvider } from './sceneMove.tsx';
import { SceneTime } from './SceneTime.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
  sessionStorage.clear();
});
afterEach(() => cleanup());

const NOTE = 'Iron-bound oak. Forced, it is heard in the yard.';

/**
 * A campaign at Port Saltwick's customs house: the party (Wren, Sam's; Ash, Priya's hireling) stands in 6. The Counting
 * Room. From it: 4. The Customs Shed (a plain way); 7. The Strongroom (the strongroom door, locked, opened by the Iron
 * key); 8. The Cellar (locked, no key named); 5. The Reed Gate (not open until three lamps are lit); 9. The Bell Loft
 * (not open, no words). Wren carries the Iron key unless `keyless`. With `secret`, the pack also marks the Reed Gate's
 * way `hidden`, and adds 11. The Bolt Hole, behind a `hidden` way that waits for nothing.
 */
async function table({ keyless = false, secret = false }: { keyless?: boolean; secret?: boolean } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Salt Ledger', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  const pack = (id: string, name: string, kind: string) => {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, pack_name: name, option_choices: {}, overrides: {}, priority: 1 });
  };
  const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  pack('pack-fen', 'Fen Rules', 'setting');
  entry('pack-fen', 'rulesSet', 'fen-rules', 'Fen rules', { exploration: { modes: [{ id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], movement: {} }] } });
  pack('pack-quay', 'The Salt Quay', 'adventure');
  for (const [id, key, name] of [['counting', '6', 'The Counting Room'], ['shed', '4', 'The Customs Shed'], ['strongroom', '7', 'The Strongroom'], ['cellar', '8', 'The Cellar'], ['gate', '5', 'The Reed Gate'], ['loft', '9', 'The Bell Loft']] as const) {
    entry('pack-quay', 'location', id, name, { type: 'location', key });
  }
  entry('pack-quay', 'item', 'iron-key', 'Iron key', { category: 'gear' });
  const walk = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
  entry('pack-quay', 'route', 'to-shed', 'to-shed', { from: 'counting', to: 'shed', travel: walk });
  entry('pack-quay', 'route', 'to-strongroom', 'to-strongroom', { from: 'counting', to: 'strongroom', travel: walk, barrier: { name: 'The strongroom door', extraTurns: 0 }, locked: { keyItemId: 'iron-key', note: NOTE } });
  entry('pack-quay', 'route', 'to-cellar', 'to-cellar', { from: 'counting', to: 'cellar', travel: walk, locked: { note: 'Opens from the far side only.' } });
  entry('pack-quay', 'route', 'to-gate', 'to-gate', { from: 'counting', to: 'gate', travel: walk, onlyAfter: { note: 'when three lamps are lit' }, ...(secret ? { hidden: true } : {}) });
  entry('pack-quay', 'route', 'to-loft', 'to-loft', { from: 'counting', to: 'loft', travel: walk, onlyAfter: {} });
  if (secret) {
    entry('pack-quay', 'location', 'bolt', 'The Bolt Hole', { type: 'location', key: '11' });
    entry('pack-quay', 'route', 'to-bolt', 'to-bolt', { from: 'counting', to: 'bolt', travel: walk, hidden: true });
  }
  if (!keyless) {
    world.tables.inventory_lines.push({
      id: 'line-iron-key', campaign_id: campaign, location_id: null, actor_id: wren, library_entry_id: 'entry-item-iron-key', name: 'Iron key', category: 'gear', weight_coin: null, slots: null, stack: 1,
      container_line_id: null, equipped: false, cost: '', notes: '', item_data: {}, source_pack_id: 'pack-quay', source_entry_id: 'iron-key', charges_left: null, charges_hidden: false, charges_used: 0,
      spent_shown: false, last_roll: null, pinned: false, at_hand_hidden: false, approval: 'approved', per_units: 1, qty: 1, how_got: 'found', created_at: '2026-12-09T00:00:00Z', version: 1,
    });
  }
  world.signInAs(gm);
  await world.db.rpc('start_session', { campaign });
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-counting', campaign_id: campaign, name: 'The Counting Room', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-quay', pack_entry_id: 'counting', pack_type: null, pack_parent_id: null, pack_key: '6',
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-09T00:00:00Z', updated_at: '2026-12-09T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-counting', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-counting', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
  // Something of the Counting Room shown to the party, so the players' ways on read its ways (mc-28b).
  world.tables.place_pieces.push({ id: 'piece-desk', campaign_id: campaign, place_id: 'place-counting', kind: 'exit', body: 'A clerk’s desk', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', undone: false });
  world.tables.piece_shows.push({ id: 'show-desk', campaign_id: campaign, group_place_id: 'visit-counting', piece_id: 'piece-desk', group_number: 1, shown: true, shown_at: '2026-12-09T00:01:00Z', undone: false });
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  return { gm, sam, campaign, expedition, user };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The Move on sheet beside the time strip, as the place page puts it; it opens again on "Open Move on". */
function Page({ t }: { t: Table }) {
  const [open, setOpen] = useState(true);
  return (
    <ToastHost>
      <SceneMoveProvider>
        <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Salt Ledger', role: 'gm', line: null }} />
        <button type="button" onClick={() => setOpen(true)}>
          Open Move on
        </button>
        {open && <MoveOnWiring db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} onClose={() => setOpen(false)} onElsewhere={() => undefined} onBlocked={() => undefined} onMoved={() => setOpen(false)} />}
      </SceneMoveProvider>
    </ToastHost>
  );
}

const hereNow = (t: Table) => world.tables.group_places.find((g) => g.campaign_id === t.campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id;
const placeOf = (t: Table, entryId: string) => world.tables.places.find((p) => p.campaign_id === t.campaign && p.pack_entry_id === entryId && !p.undone)?.id;
const standing = (t: Table, state: 'open' | 'opened') => world.tables.way_states.filter((w) => w.campaign_id === t.campaign && w.state === state && !w.undone).map((w) => w.route_entry_id);
const clock = (t: Table) => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!.seconds);
/** What a lock's Yes changes, and its Undo puts back. */
const lockState = (t: Table) => ({ clock: clock(t), place: hereNow(t), open: standing(t, 'open') });
const rowOf = async (name: string) => within(await screen.findByRole('group', { name }));
const listSheet = () => screen.findByRole('dialog', { name: /where to\?/ });

async function throughTheDoor(t: Table, user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(await listSheet()).getByRole('button', { name: 'Walk, 1 turn, to 7. The Strongroom' }));
  const step = await screen.findByRole('dialog', { name: 'Move on: Walk to 7. The Strongroom' });
  await user.click(within(step).getByRole('button', { name: 'Yes' }));
  await waitFor(() => expect(hereNow(t)).toBe(placeOf(t, 'strongroom')));
}

describe('A locked way (EB8, elb-6 A)', () => {
  it('its row says it is locked; its step names the key, who carries it, the note, and asks “Do they get through?”', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await waitFor(async () => expect((await rowOf('7. The Strongroom')).getByText('Locked: the strongroom door.')).toBeTruthy());
    // The lock's row carries no obstacle warning of its own: the lock line says it (69-11 D).
    expect((await rowOf('7. The Strongroom')).queryByText(/An obstacle/)).toBeNull();
    await user.click((await rowOf('7. The Strongroom')).getByRole('button', { name: 'Walk, 1 turn, to 7. The Strongroom' }));
    const step = within(await screen.findByRole('dialog', { name: 'Move on: Walk to 7. The Strongroom' }));
    const block = within(step.getByRole('group', { name: 'Locked: the strongroom door' }));
    expect(block.getByText(/^Opens with the/).textContent).toBe('Opens with the Iron key. Wren carries it.');
    expect(block.getByText('Iron key').tagName).toBe('STRONG');
    expect(block.getByText(NOTE)).toBeTruthy();
    expect(step.getByText('Do they get through?')).toBeTruthy();
    expect(step.getByRole('button', { name: 'Yes' })).toBeTruthy();
    expect(step.getByRole('button', { name: 'No' })).toBeTruthy();
    // No Move: the answer is the GM's (no accent).
    expect(step.queryByRole('button', { name: 'Move' })).toBeNull();
  }, 30000);

  it('with no one carrying the key it says so; a lock that names no key shows the lock and its note only', async () => {
    const t = await table({ keyless: true });
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(within(await listSheet()).getByRole('button', { name: 'Walk, 1 turn, to 7. The Strongroom' }));
    const step = within(await screen.findByRole('dialog', { name: 'Move on: Walk to 7. The Strongroom' }));
    expect(step.getByText(/^Opens with the/).textContent).toBe('Opens with the Iron key. No one in the party carries it.');
    expect(step.getByText('Do they get through?')).toBeTruthy();
    await user.click(step.getByRole('button', { name: 'Back' }));
    // The cellar's lock names no key and the way no obstacle: "Locked", its note, and the question.
    expect((await rowOf('8. The Cellar')).getByText('Locked.')).toBeTruthy();
    await user.click((await rowOf('8. The Cellar')).getByRole('button', { name: 'Walk, 1 turn, to 8. The Cellar' }));
    const cellar = within(await screen.findByRole('dialog', { name: 'Move on: Walk to 8. The Cellar' }));
    const block = within(cellar.getByRole('group', { name: 'Locked' }));
    expect(block.queryByText(/Opens with/)).toBeNull();
    expect(block.getByText('Opens from the far side only.')).toBeTruthy();
    expect(cellar.getByText('Do they get through?')).toBeTruthy();
  }, 30000);

  it('Yes moves the party and leaves the way open in one request; the toast says the door is open; then nothing is asked', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await throughTheDoor(t, user);
    expect(standing(t, 'open')).toEqual(['to-strongroom']);
    const moves = world.tables.events.filter((e) => e.type === 'place.moveOn');
    expect(new Set(moves.map((e) => e.request_id)).size).toBe(1);
    expect(moves.some((e) => e.target_table === 'way_states')).toBe(true);
    // Finding 3: open, never "unlocked".
    expect(await screen.findByText(/^Moved to The Strongroom.*The strongroom door is open\.$/)).toBeTruthy();
    // The way back to the Counting Room is the same route: open now, no lock line and no question.
    await user.click(screen.getByRole('button', { name: 'Open Move on' }));
    const back = await rowOf('6. The Counting Room');
    expect(back.queryByText(/Locked/)).toBeNull();
    // Open now, the way moves in one tap (sl-9): no step, no question.
    await user.click(back.getByRole('button', { name: 'Walk, 1 turn, to 6. The Counting Room' }));
    await waitFor(() => expect(hereNow(t)).toBe('place-counting'));
    expect(screen.queryByRole('dialog', { name: 'Move on: Walk to 6. The Counting Room' })).toBeNull();
    expect(screen.queryByText('Do they get through?')).toBeNull();
  }, 30000);

  it('one Undo puts the party back and locks the way again; the toast and the log leave the same state', async () => {
    const t = await table();
    const start = lockState(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await throughTheDoor(t, user);
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(hereNow(t)).toBe('place-counting'));
    const byToast = lockState(t);
    expect(byToast).toEqual(start);
    // Locked again: the row says so.
    await user.click(screen.getByRole('button', { name: 'Open Move on' }));
    await waitFor(async () => expect((await rowOf('7. The Strongroom')).getByText('Locked: the strongroom door.')).toBeTruthy());
    // Again, undone this time from the log's line.
    await throughTheDoor(t, user);
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    const logUser = userEvent.setup();
    await logUser.click((await screen.findAllByRole('button', { name: /^You moved the party to The Strongroom: Walk, 1 turn\. The strongroom door is open\./ }))[0]!);
    await logUser.click(await screen.findByRole('button', { name: /^Undo: You moved the party to The Strongroom/ }));
    await waitFor(() => expect(hereNow(t)).toBe('place-counting'));
    expect(lockState(t)).toEqual(byToast);
  }, 30000);
});

describe('A way that opens after an event (EB8, elb-7 A)', () => {
  const playersWays = async (t: Table) => {
    world.signInAs(t.sam);
    const read = await world.db.rpc('campaign_ways_on', { campaign: t.campaign });
    world.signInAs(t.gm);
    return ((read.data ?? []) as { route_id: string }[]).map((r) => r.route_id);
  };

  it('says what opens it and offers Open the way in place of its ways; with no words, “Not open.”', async () => {
    const t = await table();
    render(<Page t={t} />);
    const gate = await rowOf('5. The Reed Gate');
    expect(gate.getByText('Not open: when three lamps are lit.')).toBeTruthy();
    expect(gate.getByRole('button', { name: 'Open the way to 5. The Reed Gate' })).toBeTruthy();
    expect(gate.queryByRole('button', { name: /^Walk/ })).toBeNull();
    // Its players read no row yet, so the GM's row says nothing of what they read (69-12 B).
    expect(gate.queryByText(/Unexplored/)).toBeNull();
    expect((await rowOf('9. The Bell Loft')).getByText('Not open.')).toBeTruthy();
    // Never sent to a player before it is opened (hidden means hidden).
    expect(await playersWays(t)).not.toContain('entry-route-to-gate');
  }, 30000);

  it('Open the way opens it for the campaign, with a toast and Undo; the row is a way as any other; players gain it', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click((await rowOf('5. The Reed Gate')).getByRole('button', { name: 'Open the way to 5. The Reed Gate' }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual(['to-gate']));
    expect(await screen.findByText('Opened the way to 5. The Reed Gate.')).toBeTruthy();
    await waitFor(async () => expect((await rowOf('5. The Reed Gate')).getByRole('button', { name: 'Walk, 1 turn, to 5. The Reed Gate' })).toBeTruthy());
    expect((await rowOf('5. The Reed Gate')).queryByText(/Not open/)).toBeNull();
    expect(await playersWays(t)).toContain('entry-route-to-gate');
    expect(world.tables.events.filter((e) => e.type === 'way.open')).toHaveLength(1);
  }, 30000);

  it('its Undo closes the way again; the toast and the log leave the same state', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click((await rowOf('5. The Reed Gate')).getByRole('button', { name: 'Open the way to 5. The Reed Gate' }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual(['to-gate']));
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(standing(t, 'opened')).toEqual([]));
    await waitFor(async () => expect((await rowOf('5. The Reed Gate')).getByText('Not open: when three lamps are lit.')).toBeTruthy());
    const byToast = { opened: standing(t, 'opened'), players: await playersWays(t) };
    expect(byToast.players).not.toContain('entry-route-to-gate');
    // Again, undone this time from the log's line.
    await user.click((await rowOf('5. The Reed Gate')).getByRole('button', { name: 'Open the way to 5. The Reed Gate' }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual(['to-gate']));
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    const logUser = userEvent.setup();
    await logUser.click((await screen.findAllByRole('button', { name: /^You opened the way to 5\. The Reed Gate/ }))[0]!);
    await logUser.click(await screen.findByRole('button', { name: /^Undo: You opened the way to 5\. The Reed Gate/ }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual([]));
    expect({ opened: standing(t, 'opened'), players: await playersWays(t) }).toEqual(byToast);
  }, 30000);

  it('opening a way the pack also marks hidden reveals it; its Undo, by the toast or the log, unsends it; a hidden way that waits for nothing stays unsent', async () => {
    // Purpose: #805's ⚑ 1, ruled A (9 Dec 2026): Open the way sends the way to players even when the pack marks it
    // `hidden`, and the GM's row stops saying "Hidden from players"; the toast's Undo and the log's both leave it unsent
    // and hidden again; a `hidden` way with no `onlyAfter` is never sent, and its row stays "Hidden from players".
    const t = await table({ secret: true });
    render(<Page t={t} />);
    const user = userEvent.setup();
    expect((await rowOf('5. The Reed Gate')).getByText('Hidden from players')).toBeTruthy();
    expect((await rowOf('11. The Bolt Hole')).getByText('Hidden from players')).toBeTruthy();
    expect(await playersWays(t)).not.toContain('entry-route-to-gate');
    await user.click((await rowOf('5. The Reed Gate')).getByRole('button', { name: 'Open the way to 5. The Reed Gate' }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual(['to-gate']));
    await waitFor(async () => expect((await rowOf('5. The Reed Gate')).queryByText('Hidden from players')).toBeNull());
    expect((await rowOf('11. The Bolt Hole')).getByText('Hidden from players')).toBeTruthy();
    expect(await playersWays(t)).toContain('entry-route-to-gate');
    expect(await playersWays(t)).not.toContain('entry-route-to-bolt');
    // Undone by the toast.
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(standing(t, 'opened')).toEqual([]));
    await waitFor(async () => expect((await rowOf('5. The Reed Gate')).getByText('Hidden from players')).toBeTruthy());
    const byToast = { opened: standing(t, 'opened'), players: await playersWays(t) };
    expect(byToast.players).not.toContain('entry-route-to-gate');
    // Again, undone this time from the log's line.
    await user.click((await rowOf('5. The Reed Gate')).getByRole('button', { name: 'Open the way to 5. The Reed Gate' }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual(['to-gate']));
    expect(await playersWays(t)).toContain('entry-route-to-gate');
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    const logUser = userEvent.setup();
    await logUser.click((await screen.findAllByRole('button', { name: /^You opened the way to 5\. The Reed Gate/ }))[0]!);
    await logUser.click(await screen.findByRole('button', { name: /^Undo: You opened the way to 5\. The Reed Gate/ }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual([]));
    expect({ opened: standing(t, 'opened'), players: await playersWays(t) }).toEqual(byToast);
  }, 30000);
});

describe('The log (EB8)', () => {
  it('the GM’s lines say the door is open and the way opened; a player’s move line says nothing of the door', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click((await rowOf('5. The Reed Gate')).getByRole('button', { name: 'Open the way to 5. The Reed Gate' }));
    await waitFor(() => expect(standing(t, 'opened')).toEqual(['to-gate']));
    await throughTheDoor(t, user);
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    expect(await screen.findByText(/^You moved the party to The Strongroom: Walk, 1 turn\. The strongroom door is open\./)).toBeTruthy();
    expect(await screen.findByText(/^You opened the way to 5\. The Reed Gate/)).toBeTruthy();
    cleanup();
    world.signInAs(t.sam);
    const sam = { id: t.sam, roles: { [t.campaign]: 'player' } } as CurrentUser;
    render(<LogView db={world.db} user={sam} campaignId={t.campaign} />);
    expect(await screen.findByText(/^The party moved on: 1 turn\./)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/strongroom door|Reed Gate|Iron key/);
  }, 30000);
});
