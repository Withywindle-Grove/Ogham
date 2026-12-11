// DT-A (ticket #944): the dungeon turn's database (supabase/migrations/20261211130000_dt_a_944_dungeon_turn.sql;
// docs/specs/dungeon-turn.md, DT1 to DT4 and Testing Decisions "Seam 2"; sitting B, sb-2). TEST project or CI's local
// database; invented places, ways and people. What it checks, in plain words:
//   * Player Actions: a player chooses their own character's action, never another's; the GM sets any character's;
//     every member of the campaign reads every line and its log line (sb-2), an outsider none, and no line holds a
//     chance; a new choice closes the old one and one Undo from the log puts it back; Clear closes it and its Undo
//     opens it again; nothing is ever removed (hard rule 4);
//   * the clock moving on (Next turn, Set time…) closes every live line and the familiar mark in its own request, and
//     its one Undo opens them again;
//   * the familiar mark: the GM's switch, refused when it is that way already, Undo; players read none of it;
//   * a hidden way: never in a player's ways on until the GM reveals it; a second call hides it again; Undo from the
//     log; the GM's alone; a way the pack doesn't hide can't be "revealed";
//   * a door's state: set and undone by the GM alone, as the pack has it at first (locked with `locked`, else stuck);
//   * the logged commands and their makings match the app's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { UNDOABLE_MAKINGS, undoChange } from '../../src/core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { clearTurnAction, revealWay, setDoorState, setTurnAction, setTurnFamiliar } from '../../src/modules/expedition/dungeonTurn.ts';
import { placeFromPack } from '../../src/modules/expedition/placeFromPack.ts';
import { loadGroupPlaces, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { advanceTime, setTime, startExpedition, toClock } from '../../src/modules/expedition/play.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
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

// From the Lamp Cellar (3): the Coal Chute (4), a plain way; the Bolt Hole (11), a hidden way; the Strongroom (7),
// behind a locked door; the Pantry (5), behind a plain door.
const cellarPack = () => {
  const walk = [{ by: 'walk', name: 'Walk', value: 1, unit: 'turn' }];
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 3,
      meta: { name: 'Lamp Cellar', version: '0.1', kind: 'adventure' },
      locations: [
        { id: 'lc-cellar', name: 'The Lamp Cellar', type: 'area', key: '3', playerView: { text: 'Oil jars in rows.' } },
        { id: 'lc-chute', name: 'The Coal Chute', type: 'area', key: '4', playerView: { text: 'Black dust.' } },
        { id: 'lc-bolt', name: 'The Bolt Hole', type: 'area', key: '11', playerView: { text: 'A crawl behind the jars.' } },
        { id: 'lc-strongroom', name: 'The Strongroom', type: 'area', key: '7', playerView: { text: 'Iron shelves.' } },
        { id: 'lc-pantry', name: 'The Pantry', type: 'area', key: '5', playerView: { text: 'Hooks and sacks.' } },
      ],
      routes: [
        { id: 'lc-route-chute', from: 'lc-cellar', to: 'lc-chute', hidden: false, oneWay: false, travel: walk },
        { id: 'lc-route-bolt', from: 'lc-cellar', to: 'lc-bolt', hidden: true, type: 'secret', oneWay: false, travel: walk },
        { id: 'lc-route-strongroom', from: 'lc-cellar', to: 'lc-strongroom', hidden: false, type: 'door', oneWay: false, travel: walk, locked: { keyItemId: 'lc-iron-key', note: 'Banded.' } },
        { id: 'lc-route-pantry', from: 'lc-cellar', to: 'lc-pantry', hidden: false, type: 'door', oneWay: false, travel: walk },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

type LineRow = { id: string; actor_id: string; action_id: string; closed: string | null; undone: boolean };

describe('the dungeon turn (DT-A)', () => {
  let campaign = '';
  let cellarPackId = '';
  let wren: CharacterRef;
  let ash: CharacterRef;
  const route: Record<'chute' | 'bolt' | 'strongroom' | 'pantry', string> = { chute: '', bolt: '', strongroom: '', pantry: '' };
  /** The ways a player is sent from the cellar before any reveal: the chute and the two doors. */
  const plain = () => [route.chute, route.strongroom, route.pantry].sort();
  const rowIdOf = async (entryId: string) => must(await world.admin.from('library_entries').select('id').eq('pack_id', cellarPackId).eq('kind', 'route').eq('pack_entry_id', entryId).single()).id as string;
  const placeOf = async (entryId: string) => {
    const entry = ((await loadCampaignEntries(asDb(world.gm), campaign)) ?? []).find((e) => e.kind === 'location' && e.packId === cellarPackId && e.packEntryId === entryId);
    if (!entry) throw new Error(`no location ${entryId}`);
    return (await ok(as(world.gm, placeFromPack, { campaignId: campaign, entry }))).id;
  };
  const clockNow = async () => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaign).single()));
  const lines = async () => must(await world.admin.from('turn_actions').select('id, actor_id, action_id, closed, undone').eq('campaign_id', campaign).order('created_at')) as LineRow[];
  const live = async () => (await lines()).filter((l) => l.closed === null && !l.undone).map((l) => [l.actor_id, l.action_id]);
  const eventsOf = async (requestId: string) => must(await world.admin.from('events').select('id, type, level, target_table, before, after, audience').eq('request_id', requestId).order('seq'));
  const sent = async (person: Person) => (must(await person.db.rpc('campaign_ways_on', { campaign })) as { group_number: number; route_id: string }[]).filter((r) => r.group_number === 1).map((r) => r.route_id).sort();
  /** Undoes this campaign's newest change of a kind that is not undone yet, from the log, as `person`. */
  const undoNewest = async (type: string, person: Person = world.gm) => {
    const made = must(await world.admin.from('events').select('id').eq('campaign_id', campaign).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }));
    const undone = new Set(must(await world.admin.from('events').select('reverts_event_id').eq('campaign_id', campaign).not('reverts_event_id', 'is', null)).map((e) => e.reverts_event_id));
    const newest = made.find((e) => !undone.has(e.id))!;
    return as(person, undoChange, { campaignId: campaign, eventId: newest.id as string, authorUserId: person.id });
  };
  const nextTurn = async (requestId?: string) => ok(as(world.gm, advanceTime, { campaignId: campaign, clock: await clockNow(), seconds: 600 }, requestId));
  const familiarRows = async () => must(await world.admin.from('turn_states').select('familiar, closed, undone').eq('campaign_id', campaign).order('created_at'));
  const doorRows = async () => must(await world.admin.from('door_states').select('route_entry_id, state, undone').eq('campaign_id', campaign).order('created_at'));

  beforeAll(async () => {
    world = await buildWorld();
    campaign = world.campaignId;
    const refOf = async (id: string) => toCharacterRef(must(await world.admin.from('actors').select('id, campaign_id, owner_type, owner_user_id, approval, status').eq('id', id).single()));
    wren = await refOf(world.wrenId);
    ash = await refOf(world.ashId);
    cellarPackId = await ok(as(world.gm, importPack, { pack: cellarPack() }));
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId: cellarPackId }));
    route.chute = await rowIdOf('lc-route-chute');
    route.bolt = await rowIdOf('lc-route-bolt');
    route.strongroom = await rowIdOf('lc-route-strongroom');
    route.pantry = await rowIdOf('lc-route-pantry');
    const cellar = await placeOf('lc-cellar');
    const trip = (await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', placeId: cellar }))).id;
    // The party stands in the Lamp Cellar, shown it, so its ways are sent (mc-28b).
    const visit = (await loadGroupPlaces(asDb(world.gm), campaign, trip))!.get(1)!;
    await ok(as(world.gm, showPiece, { campaignId: campaign, row: visit, piece: visit.pieces[0]! }));
  }, 300_000);

  afterAll(async () => {
    await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
    await tearDownWorld(world);
  }, 60_000);

  describe('Player Actions (DT2, sb-2)', () => {
    it("a player chooses their own character's action; every member reads it and its line, an outsider nothing, and no line holds a chance", async () => {
      // Purpose: sb-2 enforced by the database: Player A writes Wren's line; Player B and the GM read it as it fills in,
      // the log line too; an outsider reads none; the row carries the action, the place and the clock, never a chance.
      const requestId = crypto.randomUUID();
      await ok(as(world.playerA, setTurnAction, { character: wren, actionId: 'search', actionName: 'Search' }, requestId));
      for (const person of [world.playerA, world.playerB, world.gm]) {
        const read = must(await person.db.from('turn_actions').select('*').eq('campaign_id', campaign).is('closed', null).eq('undone', false));
        expect(read.map((r) => [r.actor_id, r.action_id, r.action_name])).toEqual([[wren.id, 'search', 'Search']]);
        expect(Object.keys(read[0]!).some((key) => key.includes('chance'))).toBe(false);
        expect(read[0]!.place_id).toBeTruthy();
        expect(read[0]!.created_by).toBe(world.playerA.id);
      }
      expect(must(await world.outsider.db.from('turn_actions').select('id').eq('campaign_id', campaign))).toEqual([]);
      expect((await eventsOf(requestId)).map((e) => [e.type, e.target_table, e.level, e.audience])).toEqual([['turnAction.set', 'turn_actions', 'simple', 'all']]);
      expect(must(await world.playerB.db.from('events').select('id').eq('request_id', requestId))).toHaveLength(1);
    });

    it("a player can't write another player's character's line, through the app, the function or the table", async () => {
      // Purpose: a player writes only their own (sb-2); the table takes no write from a device, the GM's included.
      expect(await as(world.playerB, setTurnAction, { character: wren, actionId: 'listen', actionName: 'Listen' })).toMatchObject({ ok: false });
      expect((await world.playerB.db.rpc('set_turn_action', { actor: wren.id, action_id: 'listen', action_name: 'Listen' })).error).toBeTruthy();
      expect((await world.playerB.db.rpc('clear_turn_action', { actor: wren.id })).error).toBeTruthy();
      expect((await world.outsider.db.rpc('set_turn_action', { actor: wren.id, action_id: 'listen', action_name: 'Listen' })).error).toBeTruthy();
      const direct = await world.playerA.db.from('turn_actions').insert({ campaign_id: campaign, actor_id: wren.id, group_number: 1, clock_seconds: 0, action_id: 'listen', action_name: 'Listen' }).select();
      expect(direct.error).toBeTruthy();
      const closing = await world.gm.db.from('turn_actions').update({ closed: 'cleared' }).eq('campaign_id', campaign).is('closed', null).select();
      expect(closing.error).toBeTruthy();
      expect(await live()).toEqual([[wren.id, 'search']]);
    });

    it('a new choice closes the old line; one Undo from the log, by the player, puts the old one back', async () => {
      // Purpose: one live line a character; the old line is closed, never removed (hard rule 4); the player's own Undo
      // marks the new line undone and opens the old one, in one step.
      await ok(as(world.playerA, setTurnAction, { character: wren, actionId: 'listen', actionName: 'Listen' }));
      expect(await live()).toEqual([[wren.id, 'listen']]);
      expect((await lines()).map((l) => [l.action_id, l.closed])).toEqual([['search', 'replaced'], ['listen', null]]);
      expect(await undoNewest('turnAction.set', world.playerA)).toMatchObject({ ok: true });
      expect(await live()).toEqual([[wren.id, 'search']]);
      expect((await lines()).map((l) => [l.action_id, l.closed, l.undone])).toEqual([['search', null, false], ['listen', null, true]]);
    });

    it("the same choice again changes nothing; Something else needs the player's words", async () => {
      // Purpose: a second tap on Ready writes no second line; "other" without words is refused, with them it stands.
      const requestId = crypto.randomUUID();
      await ok(as(world.playerA, setTurnAction, { character: wren, actionId: 'search', actionName: 'Search' }, requestId));
      expect(await eventsOf(requestId)).toEqual([]);
      expect(await as(world.playerA, setTurnAction, { character: wren, actionId: 'other', actionName: 'Something else' })).toMatchObject({ ok: false, message: 'Say what they do first.' });
      await ok(as(world.playerA, setTurnAction, { character: wren, actionId: 'other', actionName: 'Something else', words: 'Tap the walls with a pole' }));
      expect(must(await world.playerB.db.from('turn_actions').select('words').eq('actor_id', wren.id).is('closed', null).eq('undone', false))).toEqual([{ words: 'Tap the walls with a pole' }]);
    });

    it("the GM sets any character's line (Set for); Clear closes a line and its Undo opens it again", async () => {
      // Purpose: the GM writes Ash's line; Clear (the toast's Undo, or the GM's) closes it; its own Undo from the log
      // opens it again; clearing with no live line is refused.
      await ok(as(world.gm, setTurnAction, { character: ash, actionId: 'talk', actionName: 'Talk and plan' }));
      expect(must(await world.admin.from('turn_actions').select('created_by').eq('actor_id', ash.id).is('closed', null).eq('undone', false))).toEqual([{ created_by: world.gm.id }]);
      await ok(as(world.playerB, clearTurnAction, { character: ash }));
      expect((await live()).filter(([actor]) => actor === ash.id)).toEqual([]);
      expect(await as(world.playerB, clearTurnAction, { character: ash })).toMatchObject({ ok: false, message: "There's no choice to clear." });
      expect(await undoNewest('turnAction.clear', world.playerB)).toMatchObject({ ok: true });
      expect((await live()).filter(([actor]) => actor === ash.id)).toEqual([[ash.id, 'talk']]);
    });
  });

  describe('the clock moving on closes the turn (DT1, DT2)', () => {
    it('Next turn closes every live line and the familiar mark in its own request; its one Undo opens them again', async () => {
      // Purpose: "Next turn clears the lines" with nothing erased: the closes share the clock's request (one log line,
      // one Undo); the Undo's own put-back of the clock closes nothing.
      await ok(as(world.gm, setTurnFamiliar, { campaignId: campaign, group: 1, familiar: true }));
      const before = await live();
      expect(before.length).toBe(2);
      const requestId = crypto.randomUUID();
      await nextTurn(requestId);
      expect(await live()).toEqual([]);
      expect((await familiarRows()).filter((r) => !r.undone).map((r) => r.closed)).toEqual([true]);
      const closes = (await eventsOf(requestId)).filter((e) => e.target_table === 'turn_actions');
      expect(closes.map((e) => [e.type, (e.after as { closed: string }).closed])).toEqual([['time.advance', 'turn'], ['time.advance', 'turn']]);
      expect(await undoNewest('time.advance')).toMatchObject({ ok: true });
      expect((await live()).sort()).toEqual([...before].sort());
      expect((await familiarRows()).filter((r) => !r.undone).map((r) => r.closed)).toEqual([false]);
    });

    it('after Next turn a new choice is a new line; Undo of that Next turn waits for the new choice to be undone', async () => {
      // Purpose: the next turn starts empty; opening last turn's line over a new one is refused in words, not a crash.
      await nextTurn();
      await ok(as(world.playerA, setTurnAction, { character: wren, actionId: 'search', actionName: 'Search' }));
      expect(await live()).toEqual([[wren.id, 'search']]);
      expect(await undoNewest('time.advance')).toMatchObject({ ok: false, message: "That's changed since. Undo the later change first." });
      expect(await live()).toEqual([[wren.id, 'search']]);
    });

    it('Set time… closes the lines too: a correction splits the turn', async () => {
      // Purpose: the spec's "Fragile" note: a correction by Set time… ends the turn's lines; what is chosen after it is
      // a new line at the new clock.
      const clock = await clockNow();
      await ok(as(world.gm, setTime, { campaignId: campaign, clock, to: clock.seconds + 60 }));
      expect(await live()).toEqual([]);
      await ok(as(world.playerA, setTurnAction, { character: wren, actionId: 'search', actionName: 'Search' }));
      const seconds = must(await world.admin.from('turn_actions').select('clock_seconds').eq('actor_id', wren.id).is('closed', null).eq('undone', false).single()).clock_seconds;
      expect(seconds).toBe(clock.seconds + 60);
    });
  });

  describe('the familiar mark (DT1)', () => {
    it('the GM turns it on and off; the same way again is refused; Undo puts it back; a player reads and writes none of it', async () => {
      // Purpose: the GM's switch, logged, with Undo; the players' turn tile is unchanged, so they read no row or line.
      await nextTurn();
      await ok(as(world.gm, setTurnFamiliar, { campaignId: campaign, group: 1, familiar: true }));
      expect(await as(world.gm, setTurnFamiliar, { campaignId: campaign, group: 1, familiar: true })).toMatchObject({ ok: false, message: 'This turn is on familiar ground already.' });
      await ok(as(world.gm, setTurnFamiliar, { campaignId: campaign, group: 1, familiar: false }));
      expect((await familiarRows()).filter((r) => !r.undone && !r.closed).map((r) => r.familiar)).toEqual([false]);
      expect(await undoNewest('turn.setFamiliar')).toMatchObject({ ok: true });
      expect((await familiarRows()).filter((r) => !r.undone && !r.closed).map((r) => r.familiar)).toEqual([true]);
      expect(await as(world.playerA, setTurnFamiliar, { campaignId: campaign, group: 1, familiar: false })).toMatchObject({ ok: false });
      expect((await world.playerA.db.rpc('set_turn_familiar', { campaign, party_group: 1, familiar: false })).error).toBeTruthy();
      expect(must(await world.playerA.db.from('turn_states').select('id').eq('campaign_id', campaign))).toEqual([]);
      expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', campaign).eq('target_table', 'turn_states'))).toEqual([]);
    });
  });

  describe('a hidden way (DT3, way.reveal)', () => {
    it("is never in a player's ways on until the GM reveals it; a second call hides it again; Undo from the log shows it again", async () => {
      // Purpose: hard rule 5: the hidden route reaches a player's device only once revealed, and leaves it when hidden
      // again; nothing is removed (the row's `shown`, then its Undo).
      const withBolt = () => [...plain(), route.bolt].sort();
      expect(await sent(world.playerA)).toEqual(plain());
      const requestId = crypto.randomUUID();
      await ok(as(world.gm, revealWay, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-bolt', label: '11. The Bolt Hole', shown: true }, requestId));
      expect((await eventsOf(requestId)).map((e) => [e.type, e.target_table, e.level, e.audience])).toEqual([['way.reveal', 'way_reveals', 'simple', 'gm']]);
      expect(await sent(world.playerA)).toEqual(withBolt());
      expect(await as(world.gm, revealWay, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-bolt', label: '11. The Bolt Hole', shown: true })).toMatchObject({ ok: false, message: 'That way is shown already.' });
      await ok(as(world.gm, revealWay, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-bolt', label: '11. The Bolt Hole', shown: false }));
      expect(await sent(world.playerA)).toEqual(plain());
      expect(await undoNewest('way.reveal')).toMatchObject({ ok: true });
      expect(await sent(world.playerA)).toEqual(withBolt());
      expect(await undoNewest('way.reveal')).toMatchObject({ ok: true });
      expect(await sent(world.playerA)).toEqual(plain());
      expect(must(await world.admin.from('way_reveals').select('undone').eq('campaign_id', campaign))).toEqual([{ undone: true }]);
    });

    it("is the GM's alone; a way the pack doesn't hide can't be revealed; a player reads no row or line of it", async () => {
      // Purpose: can() and the database agree; the table takes no write from a device; the reveal's row and line are
      // the GM's (players learn of it from their ways on).
      for (const person of [world.playerA, world.outsider]) {
        expect(await as(person, revealWay, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-bolt', label: '', shown: true })).toMatchObject({ ok: false });
        expect((await person.db.rpc('reveal_way', { campaign, pack: cellarPackId, route: 'lc-route-bolt' })).error).toBeTruthy();
      }
      expect((await world.gm.db.from('way_reveals').insert({ campaign_id: campaign, pack_id: cellarPackId, route_entry_id: 'lc-route-bolt' }).select()).error).toBeTruthy();
      expect(await as(world.gm, revealWay, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-chute', label: '4. The Coal Chute', shown: true })).toMatchObject({ ok: false, message: "That way isn't hidden." });
      await ok(as(world.gm, revealWay, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-bolt', label: '11. The Bolt Hole', shown: true }));
      expect(must(await world.playerA.db.from('way_reveals').select('id').eq('campaign_id', campaign))).toEqual([]);
      expect(must(await world.playerA.db.from('events').select('id').eq('campaign_id', campaign).eq('target_table', 'way_reveals'))).toEqual([]);
    });
  });

  describe("a door's state (DT4)", () => {
    it('the GM sets it and undoes it; at first it is as the pack has it; the same state again is refused', async () => {
      // Purpose: Opens / Stays shut and Spike are logged with Undo; a locked door starts locked, a plain one stuck; the
      // first change makes the row and its Undo marks it undone (hard rule 4).
      expect(await as(world.gm, setDoorState, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-strongroom', state: 'locked', label: 'The strongroom door' })).toMatchObject({ ok: false, message: 'The door is locked already.' });
      expect(await as(world.gm, setDoorState, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-pantry', state: 'stuck', label: 'The pantry door' })).toMatchObject({ ok: false, message: 'The door is stuck already.' });
      await ok(as(world.gm, setDoorState, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-strongroom', state: 'open', label: 'The strongroom door' }));
      await ok(as(world.gm, setDoorState, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-strongroom', state: 'spiked', label: 'The strongroom door' }));
      expect(await doorRows()).toEqual([{ route_entry_id: 'lc-route-strongroom', state: 'spiked', undone: false }]);
      expect(await undoNewest('door.setState')).toMatchObject({ ok: true });
      expect(await doorRows()).toEqual([{ route_entry_id: 'lc-route-strongroom', state: 'open', undone: false }]);
      expect(await undoNewest('door.setState')).toMatchObject({ ok: true });
      expect(await doorRows()).toEqual([{ route_entry_id: 'lc-route-strongroom', state: 'open', undone: true }]);
      expect(await as(world.gm, setDoorState, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-chute', state: 'open', label: '' })).toMatchObject({ ok: false, message: "That way isn't a door." });
    });

    it("is the GM's alone; a player reads no row or line of it", async () => {
      // Purpose: can() and the database agree, the table takes no write from a device, and a door's state stays the GM's.
      expect(await as(world.playerB, setDoorState, { campaignId: campaign, packId: cellarPackId, route: 'lc-route-pantry', state: 'open', label: '' })).toMatchObject({ ok: false });
      expect((await world.playerB.db.rpc('set_door_state', { campaign, pack: cellarPackId, route: 'lc-route-pantry', state: 'open' })).error).toBeTruthy();
      expect((await world.gm.db.from('door_states').insert({ campaign_id: campaign, pack_id: cellarPackId, route_entry_id: 'lc-route-pantry', state: 'open' }).select()).error).toBeTruthy();
      expect(must(await world.playerB.db.from('door_states').select('id').eq('campaign_id', campaign))).toEqual([]);
      expect(must(await world.playerB.db.from('events').select('id').eq('campaign_id', campaign).eq('target_table', 'door_states'))).toEqual([]);
    });
  });

  it('the logged commands and their makings match the app’s', async () => {
    // Purpose: each command is logged Simple, the GM's where it is the GM's alone, and its Undo marks its row undone, as
    // src/core/undo.ts says.
    expect(must(await world.admin.from('logged_commands').select('name, level, gm_only').in('name', ['turnAction.set', 'turnAction.clear', 'turn.setFamiliar', 'way.reveal', 'door.setState']).order('name'))).toEqual([
      { name: 'door.setState', level: 'simple', gm_only: true },
      { name: 'turn.setFamiliar', level: 'simple', gm_only: true },
      { name: 'turnAction.clear', level: 'simple', gm_only: false },
      { name: 'turnAction.set', level: 'simple', gm_only: false },
      { name: 'way.reveal', level: 'simple', gm_only: true },
    ]);
    const makings = must(await world.admin.from('undoable_makings').select('name').in('name', ['turnAction.set', 'turnAction.clear', 'turn.setFamiliar', 'way.reveal', 'door.setState'])).map((r) => r.name).sort();
    expect(makings).toEqual(['door.setState', 'turn.setFamiliar', 'turnAction.set', 'way.reveal']);
    for (const name of makings) expect(UNDOABLE_MAKINGS).toContain(name);
  });
});
