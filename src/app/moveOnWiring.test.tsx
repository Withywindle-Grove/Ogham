// @vitest-environment jsdom
// The GM's Travel, wired (piece 5b-0; dec-4 pieces b and d; pt-f2, pt-f3; #1681), clicked through against the stand-in
// database: the sheet fed with the ways from where the party is, the move made through the time strip's own advance.
// Here the sheet sits beside the strip under the provider, as the place page puts it.
// Invented places, rules and people. The tests, purpose first:
//   - One tap on a way moves the party and the clock by its turns as one place.moveOn, with no second step (sl-9), and
//     the move's encounter check is on the strip's card after it (dec-4 piece d).
//   - The move's toast (SL2b, #1055; 81-4 T): "Moved to …", and under it the way, its time and what follows, each part
//     only when it applies.
//   - The move's Undo, by the toast or by the log, leaves the same state: the party, the clock and the moves as before.
//   - A far end the campaign hasn't made is made from the pack first; Yes on an obstacle the GM decides moves with the
//     extra turns, and the move's check takes the passing place's chance.
//   - No on that obstacle moves nothing.
//   - The strip's one Undo puts back the place, the clock and the move's card lines (Departure 3).
//   - The sheet closes at the tap, before the answer (#2302); a move the database refuses (a stale
//     clock) says why, and the party and the clock are where they were.
//   - While the party is split (#2692), the page's group goes from its own place, under a title that names it, with its own
//     place's check alone, and one Undo brings it back; the other group stays, also where both stand at one place.
//   - Once the party has joined up again, the group that ended is not counted, and one tap moves the party (#2179).
//   - At a Location the pack marks a way out, End expedition ends the expedition through the strip, with Undo; with no
//     mark there is no such row (B10).
//   - A check that is a roll on its table: the move's toast names the table, never the check's id (B9, sl-9).
//   - Into a place whose "none" is in force: the toast says nothing of a check and none falls due; out of one: the
//     setting's (dg-4).
//   - Without the strip listening, Travel says where it works and moves nothing.
//   - A way with no time (SB10) is the caller's to move, with no time: the strip gets no move, so the clock stands.
//   - The way the players sent to the GM glows, with the caller's circle and name (SB16): the newest of this group that is
//     still a way on from here; not one put to the caller, another group's, or a way gone. A read that fails says so once.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STALE, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { endAtSettlement, endButton, endSheet, typeEndPlace } from '../testing/endExpedition.ts';
import { travelProps, travelRow } from '../testing/travel.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { LogView } from './LogView.tsx';
import { ASKED_UNREAD, MOVE_ON_NO_STRIP, MoveOnWiring } from './MoveOn.tsx';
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

/** A campaign in a creeping mode (Lurkers every 2 turns, 1 in 6), at the Jetty of an invented adventure pack. */
async function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player', world.addCharacter(campaign, 'Wren', { ownerId: sam }));
  const pack = (id: string, name: string, kind: string) => {
    world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '1', kind, format_version: 4, source: '', notes: '', updated_at: '2026-11-14T00:00:00Z', extra_meta: {} });
    world.tables.campaign_packs.push({ id: `link-${id}`, campaign_id: campaign, pack_id: id, pack_name: name, option_choices: {}, overrides: {}, priority: 1 });
  };
  const entry = (packId: string, kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${id}`, pack_id: packId, kind, pack_entry_id: id, name, data: { id, name, ...data } });
  pack('pack-fen', 'Fen Rules', 'setting');
  entry('pack-fen', 'rulesSet', 'fen-rules', 'Fen rules', {
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [{ id: 'lurk', name: 'Lurkers', icon: 'monster', kind: 'check', checkId: 'lurk' }],
          checks: [{ id: 'lurk', name: 'Lurkers', every: { value: 2, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: {} }],
          movement: {},
        },
      ],
    },
  });
  pack('pack-mere', 'Mere Tower', 'adventure');
  entry('pack-mere', 'location', 'jetty', 'The Jetty', { key: '1' });
  entry('pack-mere', 'location', 'islet', 'The Islet', { key: '2' });
  entry('pack-mere', 'location', 'cave', 'The Sea Cave', { key: '3' });
  entry('pack-mere', 'location', 'weir', 'The Weir', { key: '4', encounterCheck: { chance: { die: 'd6', on: [1, 2] } } });
  entry('pack-mere', 'route', 'jetty-islet', 'jetty-islet', { from: 'jetty', to: 'islet', travel: [{ by: 'row', name: 'Rowing', value: 1, unit: 'turn' }] });
  entry('pack-mere', 'route', 'cave-jetty', 'cave-jetty', { from: 'cave', to: 'jetty', travel: { value: 2, unit: 'turn' }, barrier: { name: 'the weir’s gap', extraTurns: 2, needsApproval: true, through: 'weir', note: 'Only at slack water.' } });
  world.signInAs(gm);
  const started = await world.db.rpc('start_expedition', { campaign, mode_id: 'creep' });
  if (started.error) throw new Error(started.error.message);
  const expedition = String(world.tables.expeditions.find((x) => x.campaign_id === campaign)!.id);
  const place = (id: string, entryId: string, name: string) =>
    world.tables.places.push({
      id, campaign_id: campaign, name, description: '', version: 1, undone: false, created_by: gm, pack_id: 'pack-mere', pack_entry_id: entryId, pack_type: null, pack_parent_id: null, pack_key: null,
      players_name: '', region_id: null, terrain_id: null, safety: null, town: {}, created_at: '2026-11-14T00:00:00Z', updated_at: '2026-11-14T00:00:00Z',
    });
  place('place-jetty', 'jetty', 'The Jetty');
  place('place-islet', 'islet', 'The Islet');
  const visit = (id: string, placeId: string, group: number) =>
    world.tables.group_places.push({ id, campaign_id: campaign, expedition_id: expedition, group_number: group, place_id: placeId, shown: true, created_at: new Date(Date.now() - 60000).toISOString(), undone: false, moved_on: false });
  visit('visit-jetty', 'place-jetty', 1);
  const user = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  return { gm, campaign, expedition, user, visit };
}
type Table = Awaited<ReturnType<typeof table>>;

/** The Move on sheet beside the time strip, as the place page will put it; the caller's pop-up shows the refusal. */
function Page({ t, strip = true, wiring = {} }: { t: Table; strip?: boolean; wiring?: Partial<Parameters<typeof MoveOnWiring>[0]> }) {
  const [blocked, setBlocked] = useState<string | null>(null);
  const [open, setOpen] = useState(true);
  return (
    <ToastHost>
      <SceneMoveProvider>
        {strip && <SceneTime db={world.db} user={t.user} campaign={{ id: t.campaign, name: 'The Ash Barrows', role: 'gm', line: null }} />}
        {open && <MoveOnWiring db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} {...travelProps} {...wiring} onClose={() => setOpen(false)} onBlocked={setBlocked} onMoved={() => setOpen(false)} />}
        {blocked && <p data-testid="blocked">{blocked}</p>}
      </SceneMoveProvider>
    </ToastHost>
  );
}

const clock = (t: Table) => Number(world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!.seconds);
const moves = (t: Table) => world.tables.place_moves.filter((m) => m.campaign_id === t.campaign && !m.undone);
const hereNow = (t: Table) => world.tables.group_places.find((g) => g.campaign_id === t.campaign && g.group_number === 1 && !g.moved_on && !g.undone)?.place_id;
const sheet = () => screen.findByRole('dialog');
const ISLET = travelRow('2. The Islet', 'rowing, 10 minutes');
const CAVE = travelRow('3. The Sea Cave', '40 minutes, past the weir’s gap');

describe('Move on, wired to the time strip', () => {
  // Purpose (sl-9; 81-4, F-013): one tap on a way moves the party and the clock by the way's turns, with no second step,
  // and puts the move's encounter check on the card.
  it('one tap moves the party and the clock by the way’s turns, then puts the move’s encounter check on the card', async () => {
    const t = await table();
    const before = clock(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(within(await sheet()).getByRole('button', { name: ISLET }));
    expect(screen.queryByRole('dialog', { name: 'Travel: Rowing to 2. The Islet' })).toBeNull();
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(moves(t)[0]).toMatchObject({ turns: 1, seconds: TURN, way_by: 'row', way_name: 'Rowing' });
    expect(clock(t)).toBe(before + TURN);
    expect(hereNow(t)).toBe('place-islet');
    expect(world.tables.events.filter((e) => e.type === 'place.moveOn')).not.toHaveLength(0);
    const due = within(await screen.findByRole('region', { name: /^Due/ }));
    expect(await due.findByRole('button', { name: 'Miss, Lurkers, now' })).toBeTruthy();
  }, 30000);

  // Purpose (SL2b #1055; 81-4 T, la-6): the move's toast says where on its first line, and under it the way, its time and
  // what follows, with Undo.
  it('the move’s toast reads “Moved to …” and, under it, the way, its time and what follows', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(within(await sheet()).getByRole('button', { name: ISLET }));
    await waitFor(() => expect(document.querySelector('.toast__detail')?.textContent).toBe('Rowing, 1 turn. Then Lurkers, 1 in 6.'));
    const toast = document.querySelector('.toast')!;
    expect(toast.textContent).toContain('Moved to The Islet');
    expect(within(toast as HTMLElement).getByRole('button', { name: 'Undo' })).toBeTruthy();
  }, 30000);

  // Purpose (SL2b #1055): each part of the second line only when it applies: a way with no name has no word, an
  // obstacle's extra turns count in its time, and a crossing's check reads as its step read it.
  it('the toast’s second line of a way with no name and an obstacle: its whole time and the passing place’s check', async () => {
    const t = await table();
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(await within(await sheet()).findByRole('button', { name: CAVE }));
    await user.click(within(await sheet()).getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(document.querySelector('.toast__detail')?.textContent).toBe('4 turns. Then Lurkers, with the Weir’s chance: 2 in 6.'));
  }, 30000);

  it('makes a far end from the pack first; Yes crosses the obstacle with its extra turns and the passing place’s chance', async () => {
    const t = await table();
    const before = clock(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(within(await sheet()).getByRole('button', { name: CAVE }));
    const shown = await sheet();
    const step = within(shown);
    expect(shown.textContent).toContain('ThenLurkers, with the Weir’s chance: 2 in 6.');
    expect(step.getByText('2 turns, and 2 more for the obstacle: 4 turns.')).toBeTruthy();
    await user.click(step.getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    const cave = world.tables.places.find((p) => p.campaign_id === t.campaign && p.pack_entry_id === 'cave' && !p.undone);
    expect(cave).toBeTruthy();
    expect(hereNow(t)).toBe(cave!.id);
    expect(moves(t)[0]).toMatchObject({ turns: 4, seconds: 4 * TURN, way_by: null });
    expect(clock(t)).toBe(before + 4 * TURN);
    // The move's check, with the Weir's chance (2 in 6).
    const due = within(await screen.findByRole('region', { name: /^Due/ }));
    expect(await due.findByText(/Lurkers, now/)).toBeTruthy();
    expect(due.getByText(/2 in 6|1–2/)).toBeTruthy();
  }, 30000);

  it('one Undo on the strip puts back the place, the clock and the move’s check line', async () => {
    const t = await table();
    const before = clock(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(await within(await sheet()).findByRole('button', { name: ISLET }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    const due = within(await screen.findByRole('region', { name: /^Due/ }));
    expect(await due.findByRole('button', { name: 'Miss, Lurkers, now' })).toBeTruthy();
    // The strip's own Undo is gone (st-1): a Move on's Undo is in its toast ("Moved to The Islet.": the toast names the place, not its key; mc-57).
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(moves(t)).toHaveLength(0));
    expect(clock(t)).toBe(before);
    expect(hereNow(t)).toBe('place-jetty');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Miss, Lurkers, now' })).toBeNull());
  }, 30000);

  // Purpose (sl-9; hard rule 4): the one-tap move's two doors agree: undone from the log's line, the party, the clock
  // and the moves are as the toast's Undo left them, and the move was reversed by an event, not erased.
  it('the toast’s Undo and the log’s leave the same state after a one-tap move', async () => {
    const t = await table();
    const before = clock(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(await within(await sheet()).findByRole('button', { name: ISLET }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(moves(t)).toHaveLength(0));
    const byToast = { clock: clock(t), here: hereNow(t), moves: moves(t).length };
    expect(byToast).toEqual({ clock: before, here: 'place-jetty', moves: 0 });
    cleanup();
    // Again, undone this time from the log's line.
    render(<Page t={t} />);
    await user.click(await within(await sheet()).findByRole('button', { name: ISLET }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    cleanup();
    render(<LogView db={world.db} user={t.user} campaignId={t.campaign} />);
    const logUser = userEvent.setup();
    await logUser.click((await screen.findAllByRole('button', { name: /^You moved the party to The Islet/ }))[0]!);
    await logUser.click(await screen.findByRole('button', { name: /^Undo: You moved the party to The Islet/ }));
    await waitFor(() => expect(moves(t)).toHaveLength(0));
    expect({ clock: clock(t), here: hereNow(t), moves: moves(t).length }).toEqual(byToast);
    // Nothing erased: both moves stay as rows, each undone.
    expect(world.tables.place_moves.filter((m) => m.campaign_id === t.campaign).every((m) => m.undone)).toBe(true);
  }, 30000);

  // Purpose (#2302): the sheet closes at the tap, so a refused move says why and leaves the party and the clock where they were.
  it('a move the database refuses says why and moves nothing', async () => {
    const t = await table();
    const before = clock(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    const islet = await within(await sheet()).findByRole('button', { name: ISLET });
    // Another GM device moves the clock meanwhile: this strip's copy is stale, and the database refuses the move.
    const row = world.tables.campaign_clocks.find((c) => c.campaign_id === t.campaign)!;
    row.version = Number(row.version) + 1;
    await user.click(islet);
    expect(await screen.findByText(STALE)).toBeTruthy();
    expect(moves(t)).toHaveLength(0);
    expect(clock(t)).toBe(before);
    expect(hereNow(t)).toBe('place-jetty');
    expect(screen.queryByRole('button', { name: ISLET })).toBeNull();
  }, 30000);

  // Purpose (#2302): the sheet does not stay for the answer (the time at the tap: sceneAdvanceMoves.test.tsx).
  it('closes the sheet while the answer is out', async () => {
    const t = await table();
    const before = clock(t);
    const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let answer = () => {};
    const gate = new Promise<void>((done) => (answer = done));
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'move_between_places') return rpc(name, args);
      const run = gate.then(() => rpc(name, args));
      return Object.assign(run, { setHeader: () => run });
    }) as never);
    render(<Page t={t} />);
    const islet = await within(await sheet()).findByRole('button', { name: ISLET });
    await userEvent.setup().click(islet);
    await waitFor(() => expect(screen.queryByRole('button', { name: ISLET })).toBeNull());
    expect(clock(t)).toBe(before);
    expect(screen.queryByText('Moved to The Islet.')).toBeNull();
    answer();
    await waitFor(() => expect(clock(t)).toBe(before + TURN));
  }, 30000);

  it('No on an obstacle the GM decides moves nothing', async () => {
    const t = await table();
    const before = clock(t);
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(await within(await sheet()).findByRole('button', { name: CAVE }));
    await user.click(within(await sheet()).getByRole('button', { name: 'No' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(moves(t)).toHaveLength(0);
    expect(clock(t)).toBe(before);
    expect(world.tables.places.some((p) => p.pack_entry_id === 'cave')).toBe(false);
  }, 30000);

  /** Moss goes off as Group 2, to stand at `place`. */
  async function split(t: Table, place: string) {
    await world.db.rpc('choose_party_group', { actor: world.addCharacter(t.campaign, 'Moss') });
    t.visit('visit-g2', place, 2);
  }
  const placeOfGroup = (t: Table, n: number) => world.tables.group_places.find((g) => g.campaign_id === t.campaign && g.group_number === n && !g.moved_on && !g.undone)?.place_id;
  const asGroup2 = { group: 2, groupLabel: 'Group 2' } as const;

  // Purpose (#2692): with two groups at two places, Travel on Group 2's page lists the ways from where Group 2 stands, its
  // title names the group, and a tap moves that group alone: the record and the toast say so, the check that follows is its
  // own place's, once, and one Undo brings that group back.
  it('while the party is split, the page’s group goes from its own place, with its own check, and the other stays', async () => {
    const t = await table();
    const islet = world.tables.library_entries.find((e) => e.pack_entry_id === 'islet')!;
    islet.data = { ...(islet.data as Record<string, unknown>), encounterCheck: { name: 'Mudlarks', chance: { die: 'd6', on: [1, 2] }, when: 'eachMove', replacesScheduled: true } };
    await split(t, 'place-islet');
    const before = clock(t);
    render(<Page t={t} wiring={asGroup2} />);
    const user = userEvent.setup();
    const list = within(await screen.findByRole('dialog', { name: 'Move on: Group 2' }));
    await user.click(list.getByRole('button', { name: travelRow('1. The Jetty', 'rowing, 10 minutes') }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(moves(t)[0]).toMatchObject({ group_number: 2, from_group_place_id: 'visit-g2', turns: 1, way_name: 'Rowing' });
    expect([placeOfGroup(t, 1), placeOfGroup(t, 2)]).toEqual(['place-jetty', 'place-jetty']);
    expect(clock(t)).toBe(before + TURN);
    await waitFor(() => expect(document.querySelector('.toast')?.textContent).toContain('Group 2 moved to The Jetty'));
    expect(document.querySelector('.toast__detail')?.textContent).toBe('Rowing, 1 turn. Then Mudlarks, 2 in 6.');
    const due = within(await screen.findByRole('region', { name: /^Due/ }));
    expect(await due.findByRole('button', { name: 'Miss, Mudlarks, now, Group 2' })).toBeTruthy();
    expect(due.getAllByRole('button', { name: /^Miss, / })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(moves(t)).toHaveLength(0));
    expect([placeOfGroup(t, 1), placeOfGroup(t, 2)]).toEqual(['place-jetty', 'place-islet']);
    expect(clock(t)).toBe(before);
  }, 30000);

  // Purpose (#2692): with two groups at one place, the tap takes the page's group and leaves the other where it is.
  it.each([1, 2])('with two groups at one place, Group %s goes alone', async (n) => {
    const t = await table();
    await split(t, 'place-jetty');
    render(<Page t={t} wiring={{ group: n, groupLabel: `Group ${n}` }} />);
    await userEvent.setup().click(await within(await sheet()).findByRole('button', { name: ISLET }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(placeOfGroup(t, n)).toBe('place-islet');
    expect(placeOfGroup(t, 3 - n)).toBe('place-jetty');
  }, 30000);

  // Purpose (#2692): a group's way with an obstacle asks as for the party, and Yes takes that group alone, with its extra turns.
  it('a way with an obstacle asks for the group, and Yes moves it alone', async () => {
    const t = await table();
    await split(t, 'place-jetty');
    render(<Page t={t} wiring={asGroup2} />);
    const user = userEvent.setup();
    await user.click(await within(await sheet()).findByRole('button', { name: CAVE }));
    await user.click(within(await sheet()).getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(moves(t)[0]).toMatchObject({ group_number: 2, turns: 4 });
    expect(placeOfGroup(t, 1)).toBe('place-jetty');
  }, 30000);

  // Purpose (#2177, #2692): at a place with no ways on, Somewhere else opens the picker, for one group of a split party too.
  it.each([true, false])('Somewhere else opens the picker (split: %s)', async (apart) => {
    const t = await table();
    world.tables.library_entries = world.tables.library_entries.filter((e) => e.kind !== 'route');
    if (apart) await split(t, 'place-islet');
    const onElsewhere = vi.fn();
    render(<Page t={t} wiring={{ onElsewhere, ...(apart ? asGroup2 : {}) }} />);
    await userEvent.setup().click(await within(await sheet()).findByRole('button', { name: /^Somewhere else/ }));
    expect(onElsewhere).toHaveBeenCalledTimes(1);
  }, 30000);

  // Purpose (#2179): a party that split and joined up again moves on, though the group that ended keeps its last visit
  // open, as the database leaves it.
  it('once the split party has joined up again, one tap moves it', async () => {
    const t = await table();
    const moss = world.addCharacter(t.campaign, 'Moss');
    await world.db.rpc('choose_party_group', { actor: moss });
    t.visit('visit-g2', 'place-jetty', 2);
    await world.db.rpc('join_party_groups', { campaign: t.campaign, from_group: 2, into_group: 1 });
    expect(world.tables.group_places.find((g) => g.id === 'visit-g2')).toMatchObject({ moved_on: false, undone: false });
    render(<Page t={t} />);
    await userEvent.setup().click(await within(await sheet()).findByRole('button', { name: ISLET }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(hereNow(t)).toBe('place-islet');
    expect(screen.queryByTestId('blocked')).toBeNull();
  }, 30000);

  // Purpose (B10; p2p-22, page 24 WY1d): at a Location the pack marks a way out, Move on's list ends with End
  // expedition; away from a town a tap closes Travel and asks where the party is, as the menu's does (#2251), and the
  // end has its toast with Undo. Elsewhere there is no such row.
  it('at a way out, End expedition ends the expedition through the strip, with Undo', async () => {
    const t = await table();
    const jetty = world.tables.library_entries.find((e) => e.pack_entry_id === 'jetty')!;
    jetty.data = { ...(jetty.data as Record<string, unknown>), wayOut: true };
    render(<Page t={t} />);
    const user = userEvent.setup();
    const list = within(await sheet());
    await user.click(await list.findByRole('button', { name: 'End expedition' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Travel' })).toBeNull());
    await endAtSettlement(user);
    await waitFor(() => expect(world.tables.expeditions.find((x) => x.id === t.expedition)!.ended_at).not.toBeNull());
    expect(world.tables.events.some((e) => e.type === 'expedition.endAt')).toBe(true);
    expect(await screen.findByText(/^Expedition ended\./)).toBeTruthy();
    expect(moves(t)).toHaveLength(0);
    await user.click((await screen.findAllByRole('button', { name: 'Undo' })).at(-1)!);
    await waitFor(() => expect(world.tables.expeditions.find((x) => x.id === t.expedition)!.ended_at).toBeNull());
  }, 30000);

  // Purpose (#1086's review, finding 5): a second tap on End expedition while the first is still saving says so
  // ("Still saving…") rather than nothing, and the expedition ends once.
  it('at a way out, a second End expedition while the first is saving says Still saving…', async () => {
    const t = await table();
    const jetty = world.tables.library_entries.find((e) => e.pack_entry_id === 'jetty')!;
    jetty.data = { ...(jetty.data as Record<string, unknown>), wayOut: true };
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(await within(await sheet()).findByRole('button', { name: 'End expedition' }));
    await typeEndPlace(user, 'Reed Cross');
    const end = endButton(await endSheet());
    fireEvent.click(end);
    fireEvent.click(end);
    expect(await screen.findByText('Still saving…')).toBeTruthy();
    await waitFor(() => expect(world.tables.expeditions.find((x) => x.id === t.expedition)!.ended_at).not.toBeNull());
    expect(world.tables.events.filter((e) => e.type === 'expedition.endAt' && e.target_table === 'expeditions')).toHaveLength(1);
  }, 30000);

  // Purpose (B10): with no way-out mark the list has no End expedition row (End expedition stays in the GM's menu).
  it('with no way-out mark, has no End expedition row', async () => {
    const t = await table();
    render(<Page t={t} />);
    const list = within(await sheet());
    await list.findByRole('button', { name: ISLET });
    expect(list.queryByRole('button', { name: 'End expedition' })).toBeNull();
  }, 30000);

  // Purpose (G-27, dg-4, #197's review P1): the "none" test is on the place the party moves INTO. A way into a place
  // whose pack says "none" puts no encounter check on the card, and the toast names none (the setting's Lurkers would be
  // in both, as the first tests show).
  it('into a place with no encounters: no check after the move, and none in its toast', async () => {
    const t = await table();
    const islet = world.tables.library_entries.find((e) => e.pack_entry_id === 'islet')!;
    islet.data = { ...(islet.data as Record<string, unknown>), encounterCheck: { none: true, note: 'The gulls keep the islet quiet.' } };
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(within(await sheet()).getByRole('button', { name: ISLET }));
    await waitFor(() => expect(moves(t)).toHaveLength(1));
    expect(screen.queryByRole('button', { name: /Lurkers, now/ })).toBeNull();
    // SL2b (#1055): the toast's second line has no "Then" either: the way and its time only.
    await waitFor(() => expect(document.querySelector('.toast__detail')?.textContent).toBe('Rowing, 1 turn.'));
  }, 30000);

  // Purpose (G-27, dg-4, #197's review P1): leaving a place whose pack says "none" for an ordinary one, the move
  // puts the setting's check on the card and its toast names it, as from any place.
  it('out of a place with no encounters into an ordinary one: the setting’s check after the move and in its toast', async () => {
    const t = await table();
    const jetty = world.tables.library_entries.find((e) => e.pack_entry_id === 'jetty')!;
    jetty.data = { ...(jetty.data as Record<string, unknown>), encounterCheck: { none: true, note: 'The harbour watch keeps the jetty quiet.' } };
    render(<Page t={t} />);
    const user = userEvent.setup();
    await user.click(within(await sheet()).getByRole('button', { name: ISLET }));
    await waitFor(() => expect(document.querySelector('.toast__detail')?.textContent).toBe('Rowing, 1 turn. Then Lurkers, 1 in 6.'));
    const due = within(await screen.findByRole('region', { name: /^Due/ }));
    expect(await due.findByRole('button', { name: 'Miss, Lurkers, now' })).toBeTruthy();
  }, 30000);

  // Purpose (B9; p2p-18, p2p-19, page 24 WY1a): a place's check with a table and no chance, standing in for the mode's,
  // is named by its table and is a roll on it: the move's toast reads "Then a roll on Encounters in the harbour"
  // (sl-9; 81-4), never the check's id.
  it('a check that is a roll on its table: the move’s toast names the table', async () => {
    const t = await table();
    world.tables.library_entries.push({ id: 'entry-table-harbour', pack_id: 'pack-fen', kind: 'table', pack_entry_id: 'harbour-encounters', name: 'Encounters in the harbour', data: { id: 'harbour-encounters', name: 'Encounters in the harbour', die: 'd20', rows: [{ min: 1, max: 10, result: 'Nothing stirs' }, { min: 11, max: 20, result: 'Gulls, mobbing the boat' }] } });
    const jetty = world.tables.library_entries.find((e) => e.pack_entry_id === 'jetty')!;
    jetty.data = { ...(jetty.data as Record<string, unknown>), encounterCheck: { when: 'eachMove', replacesScheduled: true, tableId: 'harbour-encounters', note: 'Roll d20 for an encounter each time the party rows to a new Location.' } };
    render(<Page t={t} />);
    await userEvent.click(within(await sheet()).getByRole('button', { name: ISLET }));
    await waitFor(() => expect(document.querySelector('.toast__detail')?.textContent).toBe('Rowing, 1 turn. Then a roll on Encounters in the harbour.'));
  }, 30000);

  it('without the time strip, says where Move on works and moves nothing', async () => {
    const t = await table();
    render(<Page t={t} strip={false} />);
    const user = userEvent.setup();
    await user.click(await within(await sheet()).findByRole('button', { name: ISLET }));
    expect(await screen.findByText(MOVE_ON_NO_STRIP)).toBeTruthy();
    expect(moves(t)).toHaveLength(0);
  }, 30000);

  // Purpose (SB10): a way the pack gives no time for reads "no time given", and a tap hands the place to the caller,
  // which moves the party there with no time: no move goes through the strip, so the clock stands and no check falls due.
  it('a way with no time: the place goes to the caller, and the clock stands', async () => {
    const t = await table();
    const before = clock(t);
    const islet = world.tables.library_entries.find((e) => e.pack_entry_id === 'jetty-islet')!;
    islet.data = { ...(islet.data as Record<string, unknown>), travel: undefined };
    const onNoTime = vi.fn();
    render(<Page t={t} wiring={{ onNoTime }} />);
    await userEvent.click(within(await sheet()).getByRole('button', { name: travelRow('2. The Islet', 'no time given') }));
    expect(onNoTime).toHaveBeenCalledTimes(1);
    expect(onNoTime.mock.calls[0]![0]).toMatchObject({ placeId: 'place-islet', packId: 'pack-mere', entryId: 'islet', name: 'The Islet' });
    expect([clock(t), moves(t)]).toEqual([before, []]);
  }, 30000);

  // Purpose (SB10): no time given with an obstacle that takes turns is a move of those turns, through the strip.
  it('a way with no time past an obstacle takes the obstacle’s turns', async () => {
    const t = await table();
    const cave = world.tables.library_entries.find((e) => e.pack_entry_id === 'cave-jetty')!;
    cave.data = { ...(cave.data as Record<string, unknown>), travel: undefined };
    const onNoTime = vi.fn();
    render(<Page t={t} wiring={{ onNoTime }} />);
    await userEvent.click(within(await sheet()).getByRole('button', { name: travelRow('3. The Sea Cave', '20 minutes, past the weir’s gap') }));
    await userEvent.click(within(await sheet()).getByRole('button', { name: 'Yes' }));
    await waitFor(() => expect(moves(t).map((m) => m.turns)).toEqual([2]));
    expect(onNoTime).not.toHaveBeenCalled();
  }, 30000);

  // Purpose (SB16): what a player sends reaches the GM's Travel: the row of the way asked for glows, and is read out with
  // the name of the caller whose circle it carries; with no caller, the one who asked.
  it('the way a player sent to the GM glows, with who asked', async () => {
    const t = await table();
    const wren = String(world.tables.actors.find((a) => a.name === 'Wren')!.id);
    const sam = String(world.tables.actors.find((a) => a.name === 'Wren')!.owner_user_id);
    // Something of the Jetty is shown, so the players have its ways (mc-28b).
    world.tables.place_pieces.push({ id: 'piece-jetty', place_id: 'place-jetty', campaign_id: t.campaign, kind: 'description', body: 'Tarred posts.', lead: '', position: 1, gm_value: '', gm_trigger: '', gm_stat_line: '', version: 1, undone: false, created_at: '2026-11-14T00:00:00Z', asset_id: null });
    world.tables.piece_shows.push({ id: 'show-jetty', campaign_id: t.campaign, group_place_id: 'visit-jetty', piece_id: 'piece-jetty', shown: true, shown_at: '2026-11-14T00:00:00Z', undone: false });
    world.signInAs(sam);
    const sent = await world.db.rpc('send_scene_suggestion', { actor: wren, what: { kind: 'travel', way: 'entry-route-jetty-islet', by: 'row' } });
    expect(sent.error).toBeNull();
    world.signInAs(t.gm);
    const people = [{ id: wren, name: 'Wren', initials: 'W', portraitAssetId: null }];
    render(<Page t={t} wiring={{ callerNow: { people, caller: null } }} />);
    const list = within(await sheet());
    const asked = await list.findByRole('button', { name: /^2\. The Islet – rowing, 10 minutes, asked by Wren$/ });
    expect(asked.classList.contains('travel-row--glowing')).toBe(true);
    expect(document.querySelectorAll('.travel-row--glowing')).toHaveLength(1);
  }, 30000);

  // Purpose (SB16): only the newest way sent to the GM for this page's group, still on from here, glows; and it carries
  // the caller's circle, whoever asked first. Each case adds a newer suggestion that must be passed over.
  it.each([
    ['one still with the caller', { to_gm: false }],
    ['another group’s', { group_number: 2 }],
    ['a way no longer on from here', { route_id: 'entry-route-gone' }],
    ['a rest', { route_id: null, way_by: null, rest_length: 'due' }],
  ])('passes over %s, and glows the newest that is for this GM’s list', async (_what, newer) => {
    const t = await table();
    const row = { suggestion_id: 's-1', group_number: 1, actor_id: 'actor-ash', mine: false, to_gm: true, passed: true, said_at: '2026-11-14T00:01:00Z', rest_length: null, wait_for: null, route_id: 'entry-route-cave-jetty', way_by: '', grid_id: null, path: null, doors: null, feet: null };
    const standing = [{ ...row, suggestion_id: 's-2', route_id: 'entry-route-jetty-islet', way_by: 'row', ...newer }, row, { ...row, suggestion_id: 's-0', route_id: 'entry-route-jetty-islet', way_by: 'row' }];
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'scene_suggestions_now' ? Promise.resolve({ data: standing, error: null }) : real(name as never, args))) as never);
    const person = (id: string, name: string) => ({ id, name, initials: name[0]!, portraitAssetId: null });
    render(<Page t={t} wiring={{ callerNow: { people: [person('actor-ash', 'Ash'), person('actor-wren', 'Wren')], caller: 'actor-wren' } }} />);
    expect(await within(await sheet()).findByRole('button', { name: /^3\. The Sea Cave – .*, asked by Wren$/ })).toBeTruthy();
    expect(document.querySelectorAll('.travel-row--glowing')).toHaveLength(1);
  }, 30000);

  // Purpose: the ways stand and nothing glows when the suggestions can't be read, and a toast says so.
  it('says when the players’ suggestions couldn’t be read, and keeps the ways', async () => {
    const t = await table();
    const real = world.db.rpc.bind(world.db);
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'scene_suggestions_now' ? Promise.resolve({ data: null, error: { message: 'offline' } }) : real(name as never, args))) as never);
    render(<Page t={t} />);
    expect(await screen.findByText(ASKED_UNREAD)).toBeTruthy();
    expect(within(await sheet()).getByRole('button', { name: ISLET })).toBeTruthy();
    expect(document.querySelector('.travel-row--glowing')).toBeNull();
  }, 30000);

  // Purpose: a re-read of the ways (the log changed) that again can't read the suggestions must not stack a second copy of the same toast on the one the sheet already showed.
  it('says the suggestions’ read failed once per opening, not again on each re-read', async () => {
    const t = await table();
    const real = world.db.rpc.bind(world.db);
    let failing = true;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'scene_suggestions_now' && failing ? Promise.resolve({ data: null, error: { message: 'offline' } }) : real(name as never, args))) as never);
    function Rereads() {
      const [version, setVersion] = useState(1);
      return (
        <ToastHost>
          <SceneMoveProvider>
            <button onClick={() => setVersion((v) => v + 1)}>Re-read</button>
            <MoveOnWiring db={world.db as unknown as Db} user={t.user} campaignId={t.campaign} expeditionId={t.expedition} version={version} {...travelProps} onClose={() => undefined} onBlocked={() => undefined} />
          </SceneMoveProvider>
        </ToastHost>
      );
    }
    render(<Rereads />);
    const first = await screen.findByText(ASKED_UNREAD);
    // The re-read stands for the log changing, not a tap on the page (a tap elsewhere would close the toast, page 92
    // part 2, ⚑ 9): the test's own button is pressed without a pointer.
    failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Re-read' }));
    await waitFor(() => expect(world.db.rpc).toHaveBeenCalledTimes(2));
    failing = true;
    fireEvent.click(screen.getByRole('button', { name: 'Re-read' }));
    await waitFor(() => expect(world.db.rpc).toHaveBeenCalledTimes(3));
    await new Promise((r) => setTimeout(r, 200));
    // The host shows one toast at a time and draws each new one as a new element: the first still standing means no second was shown.
    expect(first.isConnected).toBe(true);
    expect(screen.getByText(ASKED_UNREAD)).toBe(first);
  }, 30000);
});
