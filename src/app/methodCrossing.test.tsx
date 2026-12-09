// @vitest-environment jsdom
// The exploration method at a crossing and by hand (EB7, ticket #804; spec encounter-loop-b, "A crossing" and "By
// hand"; elb-2 C, elb-12 A, elb-13 A; frames 69-17, 69-18 A, B and E, 69-19 B to D), clicked through against the
// stand-in database: Move on's sheet beside the time strip, as the place page puts it. Invented places, rules and people.
// The tests, purpose first:
//   - Before the tap, a way into an Area played another way says "Changes to Trekking, as The Shingle Beach is played.";
//     a way inside the same Area says nothing of the method.
//   - The move changes the method in the same request: one log line; no time passes for the change (the clock moves by
//     the way's turns only); the toast says "Now exploring by Trekking."; the band reads the new method from step 1.
//   - One Undo puts back the party, the clock and the method; the toast's Undo and the log's Undo leave the same state.
//   - "Exploration method…" in the band's ⋯ opens the method switch; a pick acts at once, with a toast and Undo; the
//     method in force again changes nothing; the pick holds over a move inside the same Area.
//   - The log's lines: the GM's names the method; a player's says "Exploring by Trekking now." after the move.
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

const TURN = 600;

/**
 * A campaign with two ways of exploring, Delving (turns, the dungeon's) and Trekking (4-hour steps, the point-to-point
 * Areas'), and an adventure pack: the Sunken Mill (a dungeon Area: the Reed Stair, the Sluice Gate) and the Shingle
 * Beach (a point-to-point Area: Arrival). The expedition is Delving at the Reed Stair.
 */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  const pack = (id: string, name: string, kind: string) => {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: '2026-12-09T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, pack_name: name, option_choices: {}, overrides: {}, priority: 1 });
  };
  const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  pack('pack-fen', 'Fen Rules', 'setting');
  entry('pack-fen', 'rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        { id: 'delve', name: 'Delving', step: { value: 1, unit: 'turn' }, forArea: 'dungeon', procedure: [], checks: [], movement: {} },
        { id: 'trek', name: 'Trekking', step: { value: 4, unit: 'hour' }, forArea: 'pointToPoint', procedure: [], checks: [], movement: {} },
      ],
    },
  });
  pack('pack-mill', 'The Sunken Mill', 'adventure');
  entry('pack-mill', 'location', 'mill', 'The Sunken Mill', { type: 'area', mode: 'dungeon' });
  entry('pack-mill', 'location', 'beach', 'The Shingle Beach', { type: 'area', mode: 'pointToPoint', arrivalId: 'arrival' });
  entry('pack-mill', 'location', 'stair', 'The Reed Stair', { type: 'location', key: '1', parentId: 'mill' });
  entry('pack-mill', 'location', 'sluice', 'The Sluice Gate', { type: 'location', key: '2', parentId: 'mill' });
  entry('pack-mill', 'location', 'arrival', 'Arrival', { type: 'location', key: '0', parentId: 'beach' });
  entry('pack-mill', 'route', 'stair-sluice', 'stair-sluice', { from: 'stair', to: 'sluice', travel: [{ by: 'wade', name: 'Wading', value: 1, unit: 'turn' }] });
  entry('pack-mill', 'route', 'stair-arrival', 'stair-arrival', { from: 'stair', to: 'arrival', travel: [{ by: 'walk', name: 'Walk', value: 2, unit: 'turn' }] });
  entry('pack-mill', 'route', 'sluice-arrival', 'sluice-arrival', { from: 'sluice', to: 'arrival', travel: [{ by: 'walk', name: 'Walk', value: 2, unit: 'turn' }] });
  world.signInAs(gm);
  // A session running, so the band shows the expedition's method and count.
  await world.db.rpc('start_session', { campaign });
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'delve' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  world.tables.places.push({
    id: 'place-stair', campaign_id: campaign, name: 'The Reed Stair', description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-mill', pack_entry_id: 'stair', pack_type: null, pack_parent_id: 'mill', pack_key: '1',
    players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-12-09T00:00:00Z', updated_at: '2026-12-09T00:00:00Z',
  });
  world.tables.group_places.push({ id: 'visit-stair', campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: 'place-stair', shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  return { gm, sam, campaign, expedition, user };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The Move on sheet beside the time strip, as the place page puts it; it opens again on "Move on". */
function Page({ t, startOpen = true }: { t: Table; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <ToastHost>
      <SceneMoveProvider>
        <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />
        <button type="button" onClick={() => setOpen(true)}>
          Open Move on
        </button>
        {open && <MoveOnWiring db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} onClose={() => setOpen(false)} onElsewhere={() => undefined} onBlocked={() => undefined} onMoved={() => setOpen(false)} />}
      </SceneMoveProvider>
    </ToastHost>
  );
}

const clock = (t: Table) => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!.seconds);
const expeditionRow = (t: Table) => world.tables.expeditions.find((x) => x.id === t.expedition)!;
const hereNow = (t: Table) => world.tables.group_places.find((g) => g.campaign_id === t.campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id;
const placeOf = (t: Table, entryId: string) => world.tables.places.find((p) => p.campaign_id === t.campaign && p.pack_entry_id === entryId && !p.undone)?.id;
/** What a crossing changes, and its Undo puts back. */
const state = (t: Table) => ({ clock: clock(t), place: hereNow(t), mode: expeditionRow(t).mode, stepsFrom: expeditionRow(t).steps_from ?? null });
const moveSheet = (name: string) => screen.findByRole('dialog', { name: `Move on: ${name}` });

async function crossToTheBeach(t: Table, user: ReturnType<typeof userEvent.setup>) {
  const list = within(await screen.findByRole('dialog'));
  await user.click(await list.findByRole('button', { name: 'Walk, 2 turns, to 0. Arrival' }));
  const step = await moveSheet('Walk to 0. Arrival');
  await waitFor(() => expect(step.textContent).toContain('Changesto Trekking, as The Shingle Beach is played.'));
  await user.click(within(step).getByRole('button', { name: 'Move' }));
  await waitFor(() => expect(expeditionRow(t).mode).toBe('trek'));
}

describe('The method at a crossing (EB7)', () => {
  it('a way inside the same Area says nothing of the method; a way into the beach says what changes', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    const list = within(await screen.findByRole('dialog'));
    await user.click(await list.findByRole('button', { name: 'Wading, 1 turn, to 2. The Sluice Gate' }));
    const inside = await moveSheet('Wading to 2. The Sluice Gate');
    // The step waits for the strip's method before it could say anything: give it the time a crossing's line takes.
    await new Promise((r) => setTimeout(r, 200));
    expect(inside.textContent).not.toContain('Changes');
    await user.click(within(inside).getByRole('button', { name: 'Back' }));
    await user.click(await within(await screen.findByRole('dialog')).findByRole('button', { name: 'Walk, 2 turns, to 0. Arrival' }));
    const across = await moveSheet('Walk to 0. Arrival');
    await waitFor(() => expect(across.textContent).toContain('Changesto Trekking, as The Shingle Beach is played.'));
  }, 30000);

  it('the move changes the method in its own request; no time passes for it; the toast says so and the band counts from 1', async () => {
    const t = await table();
    const before = clock(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await crossToTheBeach(t, user);
    // The clock moved by the way's 2 turns, and no more: the change itself takes no time (elb-12 A).
    expect(clock(t)).toBe(before + 2 * TURN);
    expect(expeditionRow(t).steps_from).toBe(before + 2 * TURN);
    expect(hereNow(t)).toBe(placeOf(t, 'arrival'));
    // One line: the move's request holds the clock, the visit and the method.
    const moves = world.tables.events.filter((e) => e.type === 'place.moveOn');
    expect(new Set(moves.map((e) => e.request_id)).size).toBe(1);
    expect(moves.some((e) => e.target_table === 'expeditions')).toBe(true);
    expect(await screen.findByText(/Moved to Arrival.*Now exploring by Trekking\./)).toBeTruthy();
    // The band reads the new method from its first step.
    await waitFor(() => expect(document.body.textContent).toMatch(/Trekking.{0,3}hour 1/));
  }, 30000);

  it('one Undo puts back the party, the clock and the method; the toast and the log leave the same state', async () => {
    const t = await table();
    const start = state(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await crossToTheBeach(t, user);
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(expeditionRow(t).mode).toBe('delve'));
    const byToast = state(t);
    expect(byToast).toEqual(start);
    // Again, undone this time from the log's line.
    await user.click(screen.getByRole('button', { name: 'Open Move on' }));
    await crossToTheBeach(t, user);
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    const logUser = userEvent.setup();
    // The newest line opens to show its Undo, as the log's own Undo does it.
    await logUser.click((await screen.findAllByRole('button', { name: /^You moved the party to Arrival: Walk, 2 turns\. Now exploring by Trekking\./ }))[0]!);
    await logUser.click(await screen.findByRole('button', { name: /^Undo: You moved the party to Arrival/ }));
    await waitFor(() => expect(expeditionRow(t).mode).toBe('delve'));
    expect(state(t)).toEqual(byToast);
  }, 30000);

  it('the log: the GM’s line names the method; a player’s says “Exploring by Trekking now.”', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await crossToTheBeach(t, user);
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    expect(await screen.findByText(/^You moved the party to Arrival: Walk, 2 turns\. Now exploring by Trekking\./)).toBeTruthy();
    cleanup();
    world.signInAs(t.sam);
    const sam = { id: t.sam, roles: { [t.campaign]: 'player' } } as CurrentUser;
    render(<LogView db={world.db} user={sam} campaignId={t.campaign} />);
    expect(await screen.findByText(/^The party moved on: 2 turns\. Exploring by Trekking now\./)).toBeTruthy();
  }, 30000);
});

describe('The method by hand (EB7)', () => {
  async function pickByHand(user: ReturnType<typeof userEvent.setup>, name: string) {
    await user.click(await screen.findByRole('button', { name: 'Time options' }));
    await user.click(await screen.findByRole('button', { name: /^Exploration method…/ }));
    const pop = await screen.findByRole('dialog', { name: /Exploration method$/ });
    // Over the switch, the name of the Area the party is in.
    await waitFor(() => expect(pop.textContent).toContain('The Sunken Mill'));
    await user.click(within(pop).getByRole('button', { name }));
  }

  it('a pick acts at once, with a toast and Undo; the method in force again changes nothing', async () => {
    const t = await table();
    const start = state(t);
    render(<Page t={t} startOpen={false} />);
    const user = userEvent.setup();
    await pickByHand(user, 'Trekking');
    await waitFor(() => expect(expeditionRow(t).mode).toBe('trek'));
    expect(clock(t)).toBe(start.clock);
    expect(await screen.findByText('Now exploring by Trekking.')).toBeTruthy();
    expect(world.tables.events.filter((e) => e.type === 'expedition.method')).toHaveLength(1);
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(expeditionRow(t).mode).toBe('delve'));
    expect(state(t)).toEqual(start);
    // Delving again, picked while Delving is in force: nothing changes, nothing is logged.
    await pickByHand(user, 'Delving');
    await new Promise((r) => setTimeout(r, 200));
    expect(world.tables.events.filter((e) => e.type === 'expedition.method' && !e.reverts_event_id)).toHaveLength(1);
  }, 30000);

  it('a pick by hand holds over a move inside the same Area', async () => {
    const t = await table();
    render(<Page t={t} startOpen={false} />);
    const user = userEvent.setup();
    await pickByHand(user, 'Trekking');
    await waitFor(() => expect(expeditionRow(t).mode).toBe('trek'));
    await user.click(screen.getByRole('button', { name: 'Open Move on' }));
    await user.click(await within(await screen.findByRole('dialog', { name: /where to\?/ })).findByRole('button', { name: 'Wading, 1 turn, to 2. The Sluice Gate' }));
    const inside = await moveSheet('Wading to 2. The Sluice Gate');
    expect(inside.textContent).not.toContain('Changes');
    await user.click(within(inside).getByRole('button', { name: 'Move' }));
    await waitFor(() => expect(hereNow(t)).toBe(placeOf(t, 'sluice')));
    expect(expeditionRow(t).mode).toBe('trek');
  }, 30000);
});
