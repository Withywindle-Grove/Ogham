// STL3 (ticket #1141): where a character is (supabase/migrations/20261212140000_stl3_1141_settlement_record.sql;
// docs/specs/town-settlement.md, SM2 and Testing Decisions "Seam 2"; rulings ts-5, ts-7, ts-14, ts-43, ts-57). A local
// stack, CI's or the test project; invented places and people. What it checks, in plain words:
//   * End expedition at a place moves the clock by the transit time, ends the expedition, puts each character who went
//     into that settlement and sets Asynchronous; one Undo from the log puts all of it back;
//   * a typed name ("Other") makes the place as a new settlement, and its Undo marks the place undone too;
//   * Start expedition with some characters: those taken leave their settlement, the others keep theirs; its Undo
//     puts the ones taken back;
//   * only the GM ends at a place, starts, and sets Asynchronous; nobody writes the rows by hand;
//   * a player reads every character's settlement and place through public.campaign_whereabouts, never the rows
//     (hard rule 5), and an outsider reads nothing;
//   * the logged commands and their makings match the app's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { UNDOABLE_MAKINGS, undoChange } from '../../src/core/undo.ts';
import { endExpeditionAt, loadWhereabouts, setAsynchronous, startExpedition, toExpedition, type Expedition } from '../../src/modules/expedition/play.ts';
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

type Row = { actor_id: string; place_id: string; left_by: string | null; undone: boolean };

describe('where a character is (STL3)', () => {
  let campaign = '';
  const clockSeconds = async () => Number(must(await world.admin.from('campaign_clocks').select('seconds').eq('campaign_id', campaign).single()).seconds);
  const asynchronous = async () => must(await world.admin.from('campaigns').select('asynchronous').eq('id', campaign).single()).asynchronous as boolean;
  const rows = async () => must(await world.admin.from('character_settlements').select('actor_id, place_id, left_by, undone').eq('campaign_id', campaign).order('created_at')) as Row[];
  /** Each character's live settlement: [actor, place]. */
  const live = async () => (await rows()).filter((r) => r.left_by === null && !r.undone).map((r) => [r.actor_id, r.place_id]).sort();
  const expeditionOf = async (id: string) => toExpedition(must(await world.admin.from('expeditions').select('*').eq('id', id).single()));
  const placeNamed = async (name: string) => must(await world.admin.from('places').select('id, undone').eq('campaign_id', campaign).eq('name', name));
  /** Undoes this campaign's newest change of a kind that is not undone yet, from the log, as `person`. */
  const undoNewest = async (type: string, person: Person = world.gm) => {
    const made = must(await world.admin.from('events').select('id').eq('campaign_id', campaign).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }));
    const undone = new Set(must(await world.admin.from('events').select('reverts_event_id').eq('campaign_id', campaign).not('reverts_event_id', 'is', null)).map((e) => e.reverts_event_id));
    const newest = made.find((e) => !undone.has(e.id))!;
    return as(person, undoChange, { campaignId: campaign, eventId: newest.id as string, authorUserId: person.id });
  };
  const start = async (who?: string[]) => ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', ...(who ? { who } : {}) }));
  const endAt = async (expedition: Expedition, where: { placeId?: string; place?: string }, transitSeconds: number, asynchronousOn?: boolean, requestId?: string) =>
    ok(as(world.gm, endExpeditionAt, { campaignId: campaign, expedition, ...where, transitSeconds, ...(asynchronousOn === undefined ? {} : { asynchronous: asynchronousOn }) }, requestId));

  beforeAll(async () => {
    world = await buildWorld();
    campaign = world.campaignId;
  }, 300_000);

  afterAll(async () => {
    await tearDownWorld(world);
  }, 60_000);

  it('End expedition at a typed name moves the clock, ends the expedition, makes the place and puts each character who went there; one Undo puts it all back', async () => {
    // Purpose: SM2 and ts-5 enforced by the database in one request: the transit time moves the clock, "Other" makes
    // the settlement, both characters who went are in it, Asynchronous is what the GM chose; the log's one Undo
    // reverses every part (hard rule 4: the rows and the place are marked undone, never removed).
    const trip = await start();
    expect([...trip.whoWent].sort()).toEqual([world.wrenId, world.ashId].sort());
    const before = await clockSeconds();
    const requestId = crypto.randomUUID();
    const ended = await endAt(trip, { place: 'Mossford' }, 7200, true, requestId);
    expect(ended.endedAt).toBe(before + 7200);
    expect(await clockSeconds()).toBe(before + 7200);
    const [mossford] = await placeNamed('Mossford');
    expect(mossford).toBeTruthy();
    expect(await live()).toEqual([[world.ashId, mossford!.id], [world.wrenId, mossford!.id]].sort());
    expect(await asynchronous()).toBe(true);
    const types = new Set(must(await world.admin.from('events').select('type').eq('request_id', requestId)).map((e) => e.type));
    expect([...types]).toEqual(['expedition.endAt']);
    // A repeat of the same request changes nothing more.
    await endAt(trip, { place: 'Mossford' }, 7200, true, requestId);
    expect(await clockSeconds()).toBe(before + 7200);
    expect((await rows()).length).toBe(2);

    await ok(undoNewest('expedition.endAt'));
    expect(await clockSeconds()).toBe(before);
    expect((await expeditionOf(trip.id)).endedAt).toBeNull();
    expect(await live()).toEqual([]);
    expect((await rows()).every((r) => r.undone)).toBe(true);
    expect((await placeNamed('Mossford')).map((p) => p.undone)).toEqual([true]);
    expect(await asynchronous()).toBe(false);
  });

  it('End expedition at a picked place with no transit leaves the clock, and turns Asynchronous off unless the GM sets it', async () => {
    // Purpose: ts-5 ("the GM may skip the travel") and ts-7 (Asynchronous starts off at each arrival unless set):
    // a transit of 0 moves nothing, and Asynchronous on before arrival is off after it.
    const trip = (await world.admin.from('expeditions').select('*').eq('campaign_id', campaign).is('ended_at', null).eq('undone', false).single()).data;
    const open = trip ? toExpedition(trip) : await start();
    const eelsReach = must(await world.admin.from('places').insert({ campaign_id: campaign, name: "Eel's Reach" }).select('id').single()).id as string;
    await ok(as(world.gm, setAsynchronous, { campaignId: campaign, on: true }));
    const before = await clockSeconds();
    await endAt(await expeditionOf(open.id), { placeId: eelsReach }, 0);
    expect(await clockSeconds()).toBe(before);
    expect(await live()).toEqual([[world.ashId, eelsReach], [world.wrenId, eelsReach]].sort());
    expect(await asynchronous()).toBe(false);
  });

  it('Start expedition with some characters: those taken leave their settlement, the others stay; Undo puts the ones taken back', async () => {
    // Purpose: SM2's "a character not taken stays" and ts-43 (the party stays until the GM starts again): Wren goes,
    // Ash keeps Eel's Reach; arriving elsewhere moves only Wren; Undo of Start opens Wren's row again.
    const [eelsReach] = (await live()).map(([, place]) => place);
    const trip = await start([world.wrenId]);
    expect(trip.whoWent).toEqual([world.wrenId]);
    expect(await live()).toEqual([[world.ashId, eelsReach]]);
    expect((await rows()).filter((r) => r.actor_id === world.wrenId && r.left_by === 'expedition')).toHaveLength(1);

    await ok(undoNewest('expedition.start'));
    expect(await live()).toEqual([[world.ashId, eelsReach], [world.wrenId, eelsReach]].sort());

    const again = await start([world.wrenId]);
    await endAt(again, { place: 'Saltmere' }, 3600);
    const [saltmere] = await placeNamed('Saltmere');
    expect(await live()).toEqual([[world.ashId, eelsReach], [world.wrenId, saltmere!.id]].sort());
  });

  it('refuses who goes when it is empty or names a character not in play here, and an end with no place or a negative transit', async () => {
    // Purpose: the rules SM2 rests on: at least one character goes, each one of this campaign's characters in play;
    // End expedition always names where the party is, and time never runs back.
    const otherCharacter = must(await world.admin.from('actors').select('id').eq('campaign_id', world.otherCampaignId).limit(1));
    const someoneElse = otherCharacter[0]?.id ?? crypto.randomUUID();
    const empty = await world.gm.db.rpc('start_expedition_taking', { campaign, mode_id: 'dungeon', who: [] });
    expect(empty.error?.message).toBe('Pick who goes.');
    const stranger = await world.gm.db.rpc('start_expedition_taking', { campaign, mode_id: 'dungeon', who: [someoneElse] });
    expect(stranger.error?.message).toBe('Only characters in play can go.');
    const trip = await start();
    const nowhere = await world.gm.db.rpc('end_expedition_at', { expedition: trip.id, transit_seconds: 0 });
    expect(nowhere.error?.message).toBe('Pick where the party is.');
    const backwards = await world.gm.db.rpc('end_expedition_at', { expedition: trip.id, place_name: 'Mossford', transit_seconds: -60 });
    expect(backwards.error?.message).toBe("The transit time can't be below 0.");
    expect((await expeditionOf(trip.id)).endedAt).toBeNull();
  });

  it('only the GM ends at a place, starts with who goes, and sets Asynchronous; nobody writes the rows by hand', async () => {
    // Purpose: Seam 2's allowed and not-allowed cases, enforced by the database itself (not only can()).
    const trip = (await world.admin.from('expeditions').select('*').eq('campaign_id', campaign).is('ended_at', null).eq('undone', false).single()).data!;
    for (const person of [world.playerA, world.outsider]) {
      const ended = await person.db.rpc('end_expedition_at', { expedition: trip.id as string, place_name: 'Mossford', transit_seconds: 0 });
      expect(ended.error?.code).toBe('42501');
    }
    // The GM ends it at Saltmere: both characters are in a settlement again.
    await endAt(await expeditionOf(trip.id as string), { place: 'Saltmere' }, 0);
    expect(await live()).toHaveLength(2);
    const started = await world.playerA.db.rpc('start_expedition_taking', { campaign, mode_id: 'dungeon', who: [world.wrenId] });
    expect(started.error).toBeTruthy();
    const flipped = await world.playerA.db.from('campaigns').update({ asynchronous: true }).eq('id', campaign).select('id');
    expect(flipped.data ?? []).toEqual([]);
    expect(await asynchronous()).toBe(false);
    const somePlace = (await live())[0]![1];
    for (const person of [world.gm, world.playerA]) {
      const made = await person.db.from('character_settlements').insert({ campaign_id: campaign, actor_id: world.wrenId, place_id: somePlace, arrived_seconds: 0 }).select('id');
      expect(made.error).toBeTruthy();
    }
    const moved = await world.gm.db.from('character_settlements').update({ left_by: 'moved' }).eq('campaign_id', campaign).is('left_by', null).select('id');
    expect(moved.error?.code).toBe('42501');
    expect(await live()).toHaveLength(2);
  });

  it("a player reads where every character is through the view, never the rows; an outsider reads nothing", async () => {
    // Purpose: hard rule 5 and ts-14: Player A reads Wren's and Ash's settlement and place by
    // public.campaign_whereabouts; a direct read of the table gives nothing; an outsider gets nothing from either.
    const expected = (await live()).map(([actor, place]) => [actor, place]).sort();
    for (const person of [world.playerA, world.playerB, world.gm]) {
      const seen = (await loadWhereabouts(asDb(person), campaign))!;
      expect(seen.map((w) => [w.actorId, w.placeId]).sort()).toEqual(expected);
      expect(seen.every((w) => w.placeName.length > 0)).toBe(true);
    }
    for (const person of [world.playerA, world.playerB]) {
      expect(must(await person.db.from('character_settlements').select('id').eq('campaign_id', campaign))).toEqual([]);
    }
    expect(must(await world.outsider.db.rpc('campaign_whereabouts', { campaign }))).toEqual([]);
    expect(must(await world.outsider.db.from('character_settlements').select('id').eq('campaign_id', campaign))).toEqual([]);
  });

  it('Asynchronous is switched by the GM with its own line, and its Undo from the log switches it back', async () => {
    // Purpose: ts-7 and ts-45: the GM's toggle, kept with the campaign, one Simple line, Undo from the log.
    expect(await asynchronous()).toBe(false);
    await ok(as(world.gm, setAsynchronous, { campaignId: campaign, on: true }));
    expect(await asynchronous()).toBe(true);
    const line = must(await world.admin.from('events').select('level').eq('campaign_id', campaign).eq('type', 'settlement.asynchronous').order('seq', { ascending: false }).limit(1));
    expect(line[0]?.level).toBe('simple');
    await ok(undoNewest('settlement.asynchronous'));
    expect(await asynchronous()).toBe(false);
  });

  it('the logged commands and their makings match the app', async () => {
    // Purpose: the database's lists name the two commands as the app does (src/core/undo.ts, the registry).
    const logged = must(await world.admin.from('logged_commands').select('name, level, gm_only').in('name', ['expedition.endAt', 'settlement.asynchronous']).order('name'));
    expect(logged).toEqual([
      { name: 'expedition.endAt', level: 'simple', gm_only: true },
      { name: 'settlement.asynchronous', level: 'simple', gm_only: true },
    ]);
    expect(registry.logLevel('expedition.endAt')).toBe('simple');
    expect(registry.logLevel('settlement.asynchronous')).toBe('simple');
    const makings = must(await world.admin.from('undoable_makings').select('name').eq('name', 'expedition.endAt'));
    expect(makings).toEqual([{ name: 'expedition.endAt' }]);
    expect(UNDOABLE_MAKINGS).toContain('expedition.endAt');
  });
});
