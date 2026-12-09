// EB8 (ticket #805): locks and ways that open (supabase/migrations/20261209150000_eb8_805_way_states.sql;
// docs/specs/encounter-loop-b.md, "A locked way", "A way that opens after an event", EB8; elb-6 A, elb-7 A). TEST
// project or CI's local database; invented places, keys and people. What it checks, in plain words:
//   * a lock's Yes: the move and the way left open are one request; one Undo puts the party back and locks it again; a
//     way open already writes nothing more; a route with no lock is refused and nothing moves;
//   * Open the way: one Simple line, the GM's; open already is refused; a route that waits for nothing is refused; Undo
//     closes it, and it can be opened again;
//   * hidden means hidden: a player is never sent a closed `onlyAfter` way, nor a `hidden` way that waits for nothing,
//     and never a lock's key, note or state; once opened, the way is sent like any other, `hidden` or not (#805's ⚑ 1,
//     ruled A, 9 Dec 2026), and its Undo unsends it; a player reads no row and no line of a way's state;
//   * a player and an outsider can't open a way or leave a lock open, through the app, the function or the table;
//   * the logged command and its making match the app's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { UNDOABLE_MAKINGS, undoChange } from '../../src/core/undo.ts';
import { openRoutes } from '../../src/modules/expedition/moveOnWays.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { moveOn, openWay, type MoveOnInput } from '../../src/modules/expedition/placeMove.ts';
import { loadGroupPlaces, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition, toClock } from '../../src/modules/expedition/play.ts';
import { loadRenames } from '../../src/modules/expedition/renamedPlaces.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { readRoute } from '../../src/modules/library/routes.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  return runCommand(registry, asDb(person), await userOf(person), command, input, { requestId });
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const NOTE = 'Iron-bound oak. Forced, it is heard in the yard.';
const WAITS = 'when three lamps are lit';

// From the Counting Room (6): the Customs Shed (4), a plain way; the Strongroom (7), behind a locked door the Iron key
// opens; the Reed Gate (5), not open until three lamps are lit; the Water Stair (10), the same, and hidden besides; the
// Bolt Hole (11), hidden and waiting for nothing.
const quayPack = () => {
  const walk = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { name: 'Salt Quay', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'sq-counting', name: 'The Counting Room', type: 'area', key: '6', playerView: { text: 'Ledgers in rows.' } },
        { id: 'sq-shed', name: 'The Customs Shed', type: 'area', key: '4', playerView: { text: 'Crates and tar.' } },
        { id: 'sq-strongroom', name: 'The Strongroom', type: 'area', key: '7', playerView: { text: 'Iron shelves.' } },
        { id: 'sq-gate', name: 'The Reed Gate', type: 'area', key: '5', playerView: { text: 'Reeds over the water.' } },
        { id: 'sq-stair', name: 'The Water Stair', type: 'area', key: '10', playerView: { text: 'Steps into the dark.' } },
        { id: 'sq-bolt', name: 'The Bolt Hole', type: 'area', key: '11', playerView: { text: 'A crawl behind the ledgers.' } },
      ],
      routes: [
        { id: 'sq-route-shed', from: 'sq-counting', to: 'sq-shed', hidden: false, oneWay: false, travel: walk },
        { id: 'sq-route-strongroom', from: 'sq-counting', to: 'sq-strongroom', hidden: false, oneWay: false, travel: walk, barrier: { name: 'The strongroom door', extraTurns: 0, needsApproval: false, note: 'Banded.' }, locked: { keyItemId: 'sq-iron-key', note: NOTE } },
        { id: 'sq-route-gate', from: 'sq-counting', to: 'sq-gate', hidden: false, oneWay: false, travel: walk, onlyAfter: { note: WAITS } },
        { id: 'sq-route-stair', from: 'sq-counting', to: 'sq-stair', hidden: true, oneWay: false, travel: walk, onlyAfter: {} },
        { id: 'sq-route-bolt', from: 'sq-counting', to: 'sq-bolt', hidden: true, oneWay: false, travel: walk },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

type WayRow = { group_number: number; route_id: string };

describe('locks and ways that open (EB8)', () => {
  let campaign = '';
  let quay = '';
  let counting = '';
  let strongroom = '';
  const route: Record<'shed' | 'strongroom' | 'gate' | 'stair' | 'bolt', string> = { shed: '', strongroom: '', gate: '', stair: '', bolt: '' };
  const ways = async (person: Person) => must(await person.db.rpc('campaign_ways_on', { campaign })) as WayRow[];
  const sent = async (person: Person) => (await ways(person)).filter((r) => r.group_number === 1).map((r) => r.route_id).sort();
  const rowIdOf = async (entryId: string) => must(await world.admin.from('library_entries').select('id').eq('pack_id', quay).eq('kind', 'route').eq('pack_entry_id', entryId).single()).id as string;
  const placeOf = async (entryId: string) => {
    const entry = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).find((e) => e.kind === 'location' && e.packId === quay && e.packEntryId === entryId);
    if (!entry) throw new Error(`no location ${entryId}`);
    return (await ok(as(world.gm, placeFromPack, { campaignId: campaign, entry }))).id;
  };
  const clockNow = async () => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaign).single()));
  const hereNow = async () => must(await world.admin.from('group_places').select('place_id').eq('campaign_id', campaign).eq('group_number', 1).eq('undone', false).eq('moved_on', false)).map((v) => v.place_id);
  const states = async () => must(await world.admin.from('way_states').select('route_entry_id, state, label, undone').eq('campaign_id', campaign).order('created_at'));
  const standing = async (state: string) => (await states()).filter((s) => s.state === state && !s.undone).map((s) => s.route_entry_id);
  const eventsOf = async (requestId: string) => must(await world.admin.from('events').select('id, type, level, target_table, before, after').eq('request_id', requestId).order('seq'));
  const walkTo = async (placeId: string, opens?: { route: string; label: string | null }): Promise<MoveOnInput> => ({
    campaignId: campaign, placeId, turns: 1, seconds: 600, clock: await clockNow(), way: { by: 'walk', name: 'Walk' }, ...(opens ? { opens } : {}),
  });
  /** Undoes this campaign's newest change of a kind that is not undone yet (as a toast's Undo finds it). */
  const undoNewest = async (type: string) => {
    const made = must(await world.admin.from('events').select('id').eq('campaign_id', campaign).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }));
    const undone = new Set(must(await world.admin.from('events').select('reverts_event_id').eq('campaign_id', campaign).not('reverts_event_id', 'is', null)).map((e) => e.reverts_event_id));
    const newest = made.find((e) => !undone.has(e.id))!;
    return as(world.gm, undoChange, { campaignId: campaign, eventId: newest.id as string, authorUserId: world.gm.id });
  };
  /** The pack ids of the routes the GM's own reader offers (openRoutes, as Move on and the way out call it). */
  const gmOffers = async () => {
    const routes = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).flatMap((e) => {
      const read = e.packId === quay && e.kind === 'route' ? readRoute(e.packEntryId, e.data) : null;
      return read ? [{ route: read }] : [];
    });
    const renames = (await loadRenames(asDb(world.gm), quay)) ?? new Map<string, string>();
    return ((await openRoutes(asDb(world.gm), campaign, quay, routes, renames)) ?? []).map((r) => r.route.id).sort();
  };

  beforeAll(async () => {
    world = await buildWorld();
    campaign = world.campaignId;
    quay = await ok(as(world.gm, importPack, { pack: quayPack() }));
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: quay }));
    for (const key of Object.keys(route) as (keyof typeof route)[]) route[key] = await rowIdOf(`sq-route-${key}`);
    counting = await placeOf('sq-counting');
    strongroom = await placeOf('sq-strongroom');
    const trip = (await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', placeId: counting }))).id;
    // The party stands in the Counting Room, shown it, so its ways are sent (mc-28b).
    const visit = (await loadGroupPlaces(asDb(world.gm), campaign, trip))!.get(1)!;
    await ok(as(world.gm, showPiece, { campaignId: campaign, row: visit, piece: visit.pieces[0]! }));
  }, 300_000);

  afterAll(async () => {
    await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
    await tearDownWorld(world);
  }, 60_000);

  describe('hidden means hidden', () => {
    it('a player is sent the open ways and the locked one, never a closed `onlyAfter` way nor a hidden one, and nothing of a lock', async () => {
      // Purpose: hard rule 5: the closed way is the gate's doing (the plain and the locked ways are sent beside it), a
      // `hidden` way that waits for nothing is never sent, and nothing a player reads of the ways on, or of the Scene,
      // names the lock's key, its note, the obstacle's note or what opens a way; the GM's own reader leaves the closed
      // way out too, and offers the hidden one (the GM's alone).
      expect(await sent(world.playerA)).toEqual([route.shed, route.strongroom].sort());
      // A lock is an object (`"locked":{…}`); the marching order's own `"locked":false` is not a lock, so the scene's
      // whole payload is searched for the object, not the bare key.
      const theirs = JSON.stringify([await ways(world.playerA), must(await world.playerA.db.rpc('scene_for_players', { campaign }))]);
      for (const words of ['sq-iron-key', 'Iron-bound', 'Banded', WAITS, '"locked":{', '"onlyAfter"', 'keyItemId', route.gate, route.stair, route.bolt]) expect(theirs).not.toContain(words);
      expect(await gmOffers()).toEqual(['sq-route-bolt', 'sq-route-shed', 'sq-route-strongroom']);
    });
  });

  describe('Open the way (elb-7 A)', () => {
    it('opens it for the campaign in one Simple line; the players are sent it, a hidden one too; a hidden way that waits for nothing stays unsent', async () => {
      // Purpose: the GM's tap is one logged line of its own; from then the way is sent to a player like any other, and
      // the GM's reader offers it; opening a way the pack also marks `hidden` reveals it too (#805's ⚑ 1, ruled A, 9 Dec
      // 2026), while a `hidden` way with no `onlyAfter` is still never sent.
      const requestId = crypto.randomUUID();
      await ok(as(world.gm, openWay, { campaignId: campaign, packId: quay, route: 'sq-route-gate', label: '5. The Reed Gate' }, requestId));
      expect((await eventsOf(requestId)).map((e) => [e.type, e.target_table, e.level])).toEqual([['way.open', 'way_states', 'simple']]);
      expect(await standing('opened')).toEqual(['sq-route-gate']);
      expect(await sent(world.playerA)).toEqual([route.shed, route.strongroom, route.gate].sort());
      expect(await gmOffers()).toEqual(['sq-route-bolt', 'sq-route-gate', 'sq-route-shed', 'sq-route-strongroom']);
      await ok(as(world.gm, openWay, { campaignId: campaign, packId: quay, route: 'sq-route-stair', label: '10. The Water Stair' }));
      expect(await sent(world.playerA)).toEqual([route.shed, route.strongroom, route.gate, route.stair].sort());
      expect(await sent(world.playerA)).not.toContain(route.bolt);
      // The way sent says nothing of what opened it.
      expect(JSON.stringify(await ways(world.playerA))).not.toContain(WAITS);
    });

    it('refuses a way open already, and a way that waits for nothing', async () => {
      // Purpose: a second tap (another device) changes nothing and says why; the shed's way can't be "opened".
      expect(await as(world.gm, openWay, { campaignId: campaign, packId: quay, route: 'sq-route-gate', label: '5. The Reed Gate' })).toMatchObject({ ok: false, message: 'That way is open already.' });
      expect(await as(world.gm, openWay, { campaignId: campaign, packId: quay, route: 'sq-route-shed', label: '4. The Customs Shed' })).toMatchObject({ ok: false, message: "That way doesn't wait to be opened." });
    });

    it('Undo closes it again, and it can be opened again', async () => {
      // Purpose: the row is marked undone, never removed (hard rule 4); the players lose the way, the hidden one too
      // (unsent again after its Undo, #805's ⚑ 1, ruled A); a new opening stands.
      expect(await undoNewest('way.open')).toMatchObject({ ok: true });
      expect(await sent(world.playerA)).toEqual([route.shed, route.strongroom, route.gate].sort());
      expect(await undoNewest('way.open')).toMatchObject({ ok: true });
      expect(await standing('opened')).toEqual([]);
      expect((await states()).filter((s) => s.state === 'opened').every((s) => s.undone)).toBe(true);
      expect(await sent(world.playerA)).toEqual([route.shed, route.strongroom].sort());
      await ok(as(world.gm, openWay, { campaignId: campaign, packId: quay, route: 'sq-route-gate', label: '5. The Reed Gate' }));
      expect(await standing('opened')).toEqual(['sq-route-gate']);
    });
  });

  describe('a lock’s Yes (elb-6 A)', () => {
    it('moves the party and leaves the way open in one request; one Undo puts the party back and locks it again', async () => {
      // Purpose: the ruling's one tap and one Undo: the visit, the clock and the way's state share the move's request
      // and its line; the Undo marks the way's row undone and the party is back in the Counting Room.
      const before = (await clockNow()).seconds;
      const requestId = crypto.randomUUID();
      await ok(as(world.gm, moveOn, await walkTo(strongroom, { route: 'sq-route-strongroom', label: 'The strongroom door' }), requestId));
      const made = await eventsOf(requestId);
      expect(new Set(made.map((e) => e.type))).toEqual(new Set(['place.moveOn']));
      expect(made.filter((e) => e.target_table === 'way_states').map((e) => [e.before, (e.after as { state: string }).state])).toEqual([[null, 'open']]);
      expect(await standing('open')).toEqual(['sq-route-strongroom']);
      expect((await states()).find((s) => s.state === 'open')?.label).toBe('The strongroom door');
      expect(await hereNow()).toEqual([strongroom]);
      expect(await undoNewest('place.moveOn')).toMatchObject({ ok: true });
      expect(await hereNow()).toEqual([counting]);
      expect((await clockNow()).seconds).toBe(before);
      expect(await standing('open')).toEqual([]);
    });

    it('a way open already writes nothing more; a route with no lock is refused and nothing moves', async () => {
      // Purpose: the state is kept once (the unique standing row), and a device can't leave a lock-less way "open".
      await ok(as(world.gm, moveOn, await walkTo(strongroom, { route: 'sq-route-strongroom', label: 'The strongroom door' })));
      await ok(as(world.gm, moveOn, await walkTo(counting)));
      const requestId = crypto.randomUUID();
      await ok(as(world.gm, moveOn, await walkTo(strongroom, { route: 'sq-route-strongroom', label: 'The strongroom door' }), requestId));
      expect((await eventsOf(requestId)).some((e) => e.target_table === 'way_states')).toBe(false);
      expect(await standing('open')).toEqual(['sq-route-strongroom']);
      await ok(as(world.gm, moveOn, await walkTo(counting)));
      const clockBefore = (await clockNow()).seconds;
      expect(await as(world.gm, moveOn, await walkTo(strongroom, { route: 'sq-route-shed', label: null }))).toMatchObject({ ok: false, message: 'That way has no lock.' });
      expect(await hereNow()).toEqual([counting]);
      expect((await clockNow()).seconds).toBe(clockBefore);
    });

    it('a player reads no row and no line of a way’s state', async () => {
      // Purpose: hard rule 5 on the table and the log: the lock left open and the way opened are the GM's alone; a
      // player's copy of the move's line holds the visit and the clock, never the way's state.
      expect(must(await world.playerA.db.from('way_states').select('id').eq('campaign_id', campaign))).toEqual([]);
      expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', campaign).eq('target_table', 'way_states'))).toEqual([]);
      expect(must(await world.gm.db.from('events').select('id').eq('campaign_id', campaign).eq('target_table', 'way_states')).length).toBeGreaterThan(0);
    });
  });

  describe('who may', () => {
    it('a player and an outsider can’t open a way or leave a lock open, through the app, the function or the table', async () => {
      // Purpose: the GM's alone (can() and the database agree), and the table takes no write from a device.
      for (const person of [world.playerA, world.outsider]) {
        expect(await as(person, openWay, { campaignId: campaign, packId: quay, route: 'sq-route-stair', label: '' })).toMatchObject({ ok: false });
        const called = await person.db.rpc('open_way', { campaign, pack: quay, route: 'sq-route-stair' });
        expect(called.error).toBeTruthy();
        const moved = await person.db.rpc('move_between_places', { campaign, place: strongroom, turns: 1, by_seconds: 600, open_route: 'sq-route-strongroom' });
        expect(moved.error).toBeTruthy();
      }
      const direct = await world.playerA.db.from('way_states').insert({ campaign_id: campaign, pack_id: quay, route_entry_id: 'sq-route-stair', state: 'opened' }).select();
      expect(direct.error).toBeTruthy();
      const gmDirect = await world.gm.db.from('way_states').insert({ campaign_id: campaign, pack_id: quay, route_entry_id: 'sq-route-stair', state: 'opened' }).select();
      expect(gmDirect.error).toBeTruthy();
    });

    it('the logged command and its making match the app’s', async () => {
      // Purpose: way.open is logged Simple and the GM's, and its Undo marks its row undone, as src/core/undo.ts says.
      expect(must(await world.admin.from('logged_commands').select('name, level, gm_only').eq('name', 'way.open'))).toEqual([{ name: 'way.open', level: 'simple', gm_only: true }]);
      expect(must(await world.admin.from('undoable_makings').select('name').eq('name', 'way.open'))).toEqual([{ name: 'way.open' }]);
      expect(UNDOABLE_MAKINGS).toContain('way.open');
    });
  });
});
