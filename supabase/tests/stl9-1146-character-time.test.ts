// STL9 (ticket #1146): a character's time in a settlement (supabase/migrations/20261212230000_stl9_1146_character_time.sql;
// docs/specs/town-settlement.md, SM4 and Testing Decisions "Seam 2"; rulings ts-11, ts-12, ts-40, ts-57). A local stack,
// CI's or the test project; invented places and people. What it checks, in plain words:
//   * a player's first visit in a block is recorded at once, in the clock's block, and moves the character there;
//   * a second visit becomes a request marked "Second visit at dusk" with the place and the part; the GM's Yes records
//     it and one Undo takes back both; No records nothing; a plain answer to it is refused;
//   * Asynchronous off: only the clock's block; on, or left behind while the party is away: an earlier block since
//     arrival, never a later one than the clock's;
//   * a visit shifted by a second is the same block, and a hand-written "second visit" gets no visit from a Yes;
//   * a player acts only for their own character, an outsider for none, nobody writes the rows by hand;
//   * a player reads other characters' places, never what they did there (ts-57; hard rule 5);
//   * a player's own Undo of a visit marks it undone and the character's place goes back;
//   * the logged commands and their makings match the app's.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { UNDOABLE_MAKINGS, undoChange } from '../../src/core/undo.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { loadWhereabouts, startExpedition } from '../../src/modules/expedition/play.ts';
import { answerSecondVisit, loadCharacterTime, spendTime, type SpendTimeInput, type SpendTimeResult } from '../../src/modules/expedition/settlementTime.ts';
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

const BLOCK = 14_400;
const REED_MARKET = { key: 'reed-market', name: 'the Reed Market' };
const EEL_AND_LANTERN = { key: 'eel-and-lantern', name: 'the Eel and Lantern' };

describe("a character's time in a settlement (STL9)", () => {
  let campaign = '';
  /** The settlement the last settle() made: each test reads only its own rows. */
  let here = '';
  let wren: CharacterRef;
  let ash: CharacterRef;
  const ref = (id: string, owner: string): CharacterRef => ({ id, campaignId: campaign, ownerType: 'user', ownerUserId: owner, approval: 'approved', archived: false });
  /** Wren and Ash just arrived (`arrivedBefore` seconds ago) in a fresh settlement; no expedition, Asynchronous off. */
  const settle = async (arrivedBefore = 0) => {
    must(await world.admin.from('expeditions').update({ ended_at: 0, summary: { seconds: 0 } }).eq('campaign_id', campaign).is('ended_at', null).eq('undone', false).select());
    must(await world.admin.from('campaigns').update({ asynchronous: false }).eq('id', campaign).select('id'));
    const clock = Number(must(await world.admin.from('campaign_clocks').select('seconds').eq('campaign_id', campaign).single()).seconds);
    const place = must(await world.admin.from('places').insert({ campaign_id: campaign, name: `Mossford ${crypto.randomUUID().slice(0, 8)}` }).select('id').single());
    for (const actor of [world.wrenId, world.ashId]) {
      must(await world.admin.from('character_settlements').update({ left_by: 'moved' }).eq('actor_id', actor).is('left_by', null).eq('undone', false).select('id'));
      must(await world.admin.from('character_settlements').insert({ campaign_id: campaign, actor_id: actor, place_id: place.id, arrived_seconds: clock - arrivedBefore }).select('id'));
    }
    here = place.id as string;
    return clock;
  };
  const dusk = (start: number) => ({ start, seconds: BLOCK, partId: 'dusk', partName: 'dusk' });
  const spend = (person: Person, input: Omit<SpendTimeInput, 'block'> & { block?: SpendTimeInput['block'] }, start: number) =>
    as(person, spendTime, { block: dusk(start), ...input } as SpendTimeInput);
  const rows = async () => must(await world.admin.from('character_time').select('actor_id, kind, spot, undone, request_id').eq('place_id', here).order('created_at')) as { actor_id: string; kind: string; spot: string | null; undone: boolean; request_id: string | null }[];
  const spotOf = async (person: Person, actor: string) => (await loadWhereabouts(asDb(person), campaign))!.find((w) => w.actorId === actor)?.spot ?? null;
  /** Undoes this campaign's newest change of a kind that is not undone yet, from the log, as `person`. */
  const undoNewest = async (type: string, person: Person = world.gm) => {
    const made = must(await world.admin.from('events').select('id').eq('campaign_id', campaign).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }));
    const undone = new Set(must(await world.admin.from('events').select('reverts_event_id').eq('campaign_id', campaign).not('reverts_event_id', 'is', null)).map((e) => e.reverts_event_id));
    const newest = made.find((e) => !undone.has(e.id))!;
    return as(person, undoChange, { campaignId: campaign, eventId: newest.id as string, authorUserId: person.id });
  };

  beforeAll(async () => {
    world = await buildWorld();
    campaign = world.campaignId;
    wren = ref(world.wrenId, world.playerA.id);
    ash = ref(world.ashId, world.playerB.id);
  }, 300_000);

  afterAll(async () => {
    await tearDownWorld(world);
  }, 60_000);

  it("a player's first visit is recorded at once and moves the character there; others read only where", async () => {
    // Purpose: ts-11 and ts-14 with ts-57: Player A's visit takes the clock's block and puts Wren at the Reed Market;
    // Player B reads where Wren is, never the visit itself; an outsider reads nothing; a second pass changes nothing.
    const now = await settle();
    const spent = await ok<SpendTimeResult>(spend(world.playerA, { character: wren, kind: 'visit', spot: REED_MARKET }, now));
    expect(spent.kind).toBe('recorded');
    expect(await rows()).toEqual([{ actor_id: world.wrenId, kind: 'visit', spot: 'reed-market', undone: false, request_id: null }]);
    expect(await spotOf(world.playerB, world.wrenId)).toBe('reed-market');
    expect(await spotOf(world.gm, world.wrenId)).toBe('reed-market');
    expect(must(await world.playerB.db.from('character_time').select('id').eq('campaign_id', campaign))).toEqual([]);
    expect((await loadCharacterTime(asDb(world.playerA), campaign))!.map((r) => r.spot)).toEqual(['reed-market']);
    expect(must(await world.outsider.db.from('character_time').select('id').eq('campaign_id', campaign))).toEqual([]);
    // Ash's pass, twice: one row.
    await ok(spend(world.playerB, { character: ash, kind: 'pass' }, now));
    await ok(spend(world.playerB, { character: ash, kind: 'pass' }, now));
    expect((await rows()).filter((r) => r.actor_id === world.ashId)).toHaveLength(1);
  });

  it("a second visit becomes a marked request; the GM's Yes records it and one Undo takes back both", async () => {
    // Purpose: ts-12 ("the app refuses nothing"): the second visit in one block goes to the GM marked "Second visit at
    // dusk" with the place; a plain answer is refused; Yes records the visit and moves Wren; the log's one Undo puts
    // the request back to waiting, marks the visit undone and Wren is back at the Reed Market.
    const now = await settle();
    await ok(spend(world.playerA, { character: wren, kind: 'visit', spot: REED_MARKET }, now));
    const second = await ok<SpendTimeResult>(spend(world.playerA, { character: wren, kind: 'visit', spot: EEL_AND_LANTERN }, now));
    expect(second.kind).toBe('asked');
    if (second.kind !== 'asked') return;
    expect(second.request.text).toBe('Second visit at dusk: the Eel and Lantern');
    expect(second.request.prompt.settlementVisit).toMatchObject({ spot: 'eel-and-lantern', spotName: 'the Eel and Lantern', partName: 'dusk', blockStart: now });
    expect((await rows()).filter((r) => r.kind === 'visit')).toHaveLength(1);
    const plain = await world.gm.db.rpc('answer_request', { request: second.request.id, answer: { kind: 'yesNo', yes: true, note: '' } });
    expect(plain.error?.message).toBe('Answer a second visit with its own Yes or No.');

    const answered = await ok(as(world.gm, answerSecondVisit, { request: second.request, yes: true }));
    expect(answered.status).toBe('answered');
    expect((await rows()).filter((r) => r.kind === 'visit' && !r.undone).map((r) => [r.spot, r.request_id])).toEqual([['reed-market', null], ['eel-and-lantern', second.request.id]]);
    expect(await spotOf(world.playerB, world.wrenId)).toBe('eel-and-lantern');

    await ok(undoNewest('settlement.answerVisit'));
    const back = must(await world.admin.from('requests').select('status').eq('id', second.request.id).single());
    expect(back.status).toBe('waiting');
    expect((await rows()).filter((r) => r.request_id === second.request.id).map((r) => r.undone)).toEqual([true]);
    expect(await spotOf(world.gm, world.wrenId)).toBe('reed-market');
  });

  it("the GM's No records nothing, and the GM's own extra visit is recorded at once", async () => {
    // Purpose: ts-12's other answer: No answers the request and makes no visit; the GM acting for a character asks no
    // one.
    const now = await settle();
    await ok(spend(world.playerA, { character: wren, kind: 'visit', spot: REED_MARKET }, now));
    const second = await ok<SpendTimeResult>(spend(world.playerA, { character: wren, kind: 'visit', spot: EEL_AND_LANTERN }, now));
    if (second.kind !== 'asked') throw new Error('The second visit was not a request.');
    const before = (await rows()).length;
    const answered = await ok(as(world.gm, answerSecondVisit, { request: second.request, yes: false }));
    expect(answered.answer).toMatchObject({ kind: 'yesNo', yes: false });
    expect((await rows()).length).toBe(before);
    const gmVisit = await ok<SpendTimeResult>(spend(world.gm, { character: wren, kind: 'visit', spot: EEL_AND_LANTERN }, now));
    expect(gmVisit.kind).toBe('recorded');
  });

  it("takes only the clock's block with Asynchronous off; with it on, an earlier block since arrival, never a later one", async () => {
    // Purpose: SM4 and ts-40, enforced by the database: off, a passed block is refused; on, Wren fills a block she
    // missed; never one before she arrived, never one after the clock's.
    const now = await settle(2 * BLOCK);
    const passed = await spend(world.playerA, { character: wren, kind: 'custom', words: 'Mends the eel nets' }, now - BLOCK);
    expect(passed.ok ? 'done' : passed.message).toBe('That time has passed.');
    const later = await spend(world.playerA, { character: wren, kind: 'pass' }, now + BLOCK);
    expect(later.ok ? 'done' : later.message).toBe("That time hasn't come yet.");
    must(await world.admin.from('campaigns').update({ asynchronous: true }).eq('id', campaign).select('id'));
    const earlier = await ok<SpendTimeResult>(spend(world.playerA, { character: wren, kind: 'custom', words: 'Mends the eel nets' }, now - BLOCK));
    expect(earlier.kind).toBe('recorded');
    const before = await spend(world.playerA, { character: wren, kind: 'pass' }, now - 3 * BLOCK);
    expect(before.ok ? 'done' : before.message).toBe('That was before they arrived.');
    const stillLater = await spend(world.playerA, { character: wren, kind: 'pass' }, now + BLOCK);
    expect(stillLater.ok ? 'done' : stillLater.message).toBe("That time hasn't come yet.");
    must(await world.admin.from('campaigns').update({ asynchronous: false }).eq('id', campaign).select('id'));
  });

  it('a character left behind while the party is away fills an earlier block with Asynchronous off', async () => {
    // Purpose: ts-8 and ts-40: Ash stays when the party takes only Wren; with the expedition under way Ash may fill a
    // block he missed, though Asynchronous is off; never one after the clock's.
    const now = await settle(2 * BLOCK);
    await ok(as(world.gm, startExpedition, { campaignId: campaign, mode: 'dungeon', who: [world.wrenId] }));
    const earlier = await ok<SpendTimeResult>(spend(world.playerB, { character: ash, kind: 'custom', words: 'Waits at the eel weirs' }, now - BLOCK));
    expect(earlier.kind).toBe('recorded');
    const later = await spend(world.playerB, { character: ash, kind: 'pass' }, now + BLOCK);
    expect(later.ok ? 'done' : later.message).toBe("That time hasn't come yet.");
  });

  it('a visit shifted by a second still counts as the same block, and a forged second visit is refused', async () => {
    // Purpose: ts-12's limit can't be stepped round: a start one second later overlaps the visited block and goes to
    // the GM. A request a player wrote by hand with a second visit's mark, for a block after the clock's, gets no
    // visit from the GM's Yes.
    const now = await settle();
    await ok(spend(world.playerA, { character: wren, kind: 'visit', spot: REED_MARKET }, now));
    const shifted = await ok<SpendTimeResult>(as(world.playerA, spendTime, { character: wren, kind: 'visit', block: { ...dusk(now), start: now - 1 }, spot: EEL_AND_LANTERN }));
    expect(shifted.kind).toBe('asked');
    const [stay] = must(await world.admin.from('character_settlements').select('id, place_id').eq('actor_id', world.wrenId).is('left_by', null).eq('undone', false));
    const forged = must(await world.playerA.db.rpc('send_request', {
      campaign, actor: world.wrenId, kind: 'askGm', body: 'Second visit at dusk: the Eel and Lantern',
      prompt: { settlementVisit: { stayId: stay!.id, placeId: stay!.place_id, spot: 'eel-and-lantern', spotName: 'the Eel and Lantern', partId: 'dusk', partName: 'dusk', blockStart: now + 10 * BLOCK, blockSeconds: BLOCK } },
    })) as { id: string };
    const yes = await world.gm.db.rpc('answer_settlement_visit', { request: forged.id, yes: true });
    expect(yes.error?.message).toBe("That isn't a second visit.");
    expect((await rows()).filter((r) => r.kind === 'visit' && !r.undone)).toHaveLength(1);
  });

  it("a player acts only for their own character, nobody writes the rows by hand, and a character not in a settlement can't act", async () => {
    // Purpose: Seam 2's allowed and not-allowed cases enforced by the database itself (not only can()).
    const now = await settle();
    const args = { actor: world.wrenId, kind: 'pass', block_start: now, block_seconds: BLOCK, part_id: 'dusk', part_name: 'dusk' };
    for (const person of [world.playerB, world.outsider]) {
      expect((await person.db.rpc('spend_time', args)).error?.code).toBe('42501');
    }
    const [stay] = must(await world.admin.from('character_settlements').select('id, place_id').eq('actor_id', world.wrenId).is('left_by', null).eq('undone', false));
    for (const person of [world.gm, world.playerA]) {
      const made = await person.db.from('character_time').insert({ campaign_id: campaign, actor_id: world.wrenId, stay_id: stay!.id, place_id: stay!.place_id, kind: 'pass', block_start: now, block_seconds: BLOCK, part_id: 'dusk', part_name: 'dusk' }).select('id');
      expect(made.error).toBeTruthy();
    }
    expect(await rows()).toEqual([]);
    must(await world.admin.from('character_settlements').update({ left_by: 'expedition' }).eq('id', stay!.id).select('id'));
    const away = await world.playerA.db.rpc('spend_time', args);
    expect(away.error?.message).toBe("That character isn't in a settlement.");
  });

  it("a player's own Undo of a visit marks it undone, and the character's place goes back", async () => {
    // Purpose: hard rule 4 and the toast's Undo for a player: the visit stays, marked undone; Wren is where she was.
    const now = await settle();
    await ok(spend(world.playerA, { character: wren, kind: 'visit', spot: REED_MARKET }, now));
    expect(await spotOf(world.playerA, world.wrenId)).toBe('reed-market');
    await ok(undoNewest('settlement.act', world.playerA));
    expect((await rows()).map((r) => r.undone)).toEqual([true]);
    expect(await spotOf(world.playerA, world.wrenId)).toBeNull();
  });

  it('the logged commands and their makings match the app', async () => {
    // Purpose: the database's lists name the two commands as the app does (src/core/undo.ts, the registry).
    const logged = must(await world.admin.from('logged_commands').select('name, level, gm_only').in('name', ['settlement.act', 'settlement.answerVisit']).order('name'));
    expect(logged).toEqual([
      { name: 'settlement.act', level: 'simple', gm_only: false },
      { name: 'settlement.answerVisit', level: 'simple', gm_only: true },
    ]);
    expect(registry.logLevel('settlement.act')).toBe('simple');
    expect(registry.logLevel('settlement.answerVisit')).toBe('simple');
    const makings = must(await world.admin.from('undoable_makings').select('name').in('name', ['settlement.act', 'settlement.answerVisit']).order('name'));
    expect(makings).toEqual([{ name: 'settlement.act' }, { name: 'settlement.answerVisit' }]);
    expect(UNDOABLE_MAKINGS).toEqual(expect.arrayContaining(['settlement.act', 'settlement.answerVisit']));
  });
});
