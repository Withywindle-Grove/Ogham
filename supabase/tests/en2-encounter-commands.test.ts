// The encounter loop, EN2 (#639; docs/specs/encounter-loop.md, "EN2" and Testing Decisions, Seam 2;
// supabase/migrations/20261205100000_en2_encounter_answers.sql). TEST project only; invented names ("Lurkers", the
// Reed Jetty).
//   1. encounter.meet makes a waiting encounter with no check behind it, for one piece and for all (two cards from
//      places are allowed); a player and an outsider are refused; Undo takes it away. encounter.queue is unchanged:
//      it still refuses a miss and still makes one card a hit. A dice count is kept as the book writes it ("1d4";
//      sitting C, C2 "A"; 20261206150000_en_sitc_meet_dice_count.sql), a multiplied one too ("1d4 × 10"; #2074,
//      20261226021622_fight_2074_multiplied_count.sql); any other count is refused.
//   2. The four steps, on a hit's card and on a place's: each writes its line, read in the spec's words by the log's
//      own wording; distance refuses a number that isn't whole or is below 0; a step answered twice in one run is
//      refused until the first is undone.
//   3. Hidden means hidden: a player reads the three open lines (the other side's name in brackets) and nothing else:
//      no reaction line, no answer record, no waiting encounter, and nothing of the check, the row or the reaction
//      inside the three lines they read. Proved after a full run and after Again, with the first run's reaction
//      standing; Undo's lines follow the line they undo.
//   4. A split party: the open lines go to the encounter's group alone (a hit's group from its key; a place's from the
//      GM), and the other group's players read none. A place's card met with the group left out while both groups
//      stand at the place names no group, and its lines go to group 1 alone (what the database does today; F1).
//      Undo of an open step's line goes to the same group as the line it undoes.
//   5. Undo of a step is a reversing event and marks its record undone; Again's answers leave the first run's lines.
//   6. check.dismiss: the GM's line with the check's shown name ("Encounter check" when it has none); a player reads
//      nothing of it and is refused; Undo reverses it.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { describeEntry, groupEntries, loadLog, loadLogNames } from '../../src/core/events.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { loadWaitingEncounters, meetEncounter, queueEncounter, type WaitingEncounter } from '../../src/modules/expedition/encounterPlay.ts';
import { answerDistance, answerInitiative, answerReaction, answerSurprise, dismissCheck, DISTANCE_REFUSED } from '../../src/modules/expedition/encounterSteps.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { addPiece, loadGroupPlaces } from '../../src/modules/expedition/placePlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { recordCheck, type CheckResult } from '../../src/modules/expedition/reminderPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);

/** The columns an answer's record (and so its line) may carry: nothing of the check, its table, its row or a reaction. */
const ANSWER_KEYS = ['id', 'campaign_id', 'encounter_id', 'run', 'kind', 'answer', 'other_name', 'distance', 'unit', 'group_number', 'undone', 'created_by', 'created_at', 'updated_at'];
const OPEN_LINES = ['encounter.surprise', 'encounter.distance', 'encounter.initiative'];

type Trail = Awaited<ReturnType<typeof freshTrail>>;

/**
 * A fresh campaign with an expedition under way at the Reed Jetty: Reed (player A's) and Moss (player B's) in the
 * party, two people at the jetty (pieces), and the newcomer a member with no character.
 */
async function freshTrail() {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Fen Crossing', created_by: world.gm.id }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaign.id, user_id: world.playerB.id, base_role: 'player' },
        { campaign_id: campaign.id, user_id: world.newcomer.id, base_role: 'player' },
      ])
      .select(),
  );
  const pc = (name: string, owner: Person) => ({ campaign_id: campaign.id, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const [, moss] = must(await world.admin.from('actors').insert([pc('Reed the Ferrywarden', world.playerA), pc('Moss of the Bog Lights', world.playerB)]).select('id')) as { id: string }[];
  const campaignId = campaign.id as string;
  const trip = await ok(as(world.gm, startExpedition, { campaignId, mode: 'wilderness', place: 'The Reed Jetty' }));
  const placeId = (await loadGroupPlaces(asDb(world.gm), campaignId, trip.id))!.get(1)!.placeId!;
  const lurkers = await ok(as(world.gm, addPiece, { campaignId, placeId, kind: 'person' as const, text: 'Three bog lurkers crouch in the reeds.' }));
  const harl = await ok(as(world.gm, addPiece, { campaignId, placeId, kind: 'person' as const, text: 'Old Harl mends a net.' }));
  return { campaignId, expeditionId: trip.id, placeId, lurkers, harl, moss: { id: moss!.id, campaignId, ownerUserId: world.playerB.id } };
}

const hitIn = (t: Trail, key = 'check:mode:wander', outcome: 'hit' | 'miss' = 'hit') =>
  ok(as(world.gm, recordCheck, { campaignId: t.campaignId, record: { checkKey: key, name: 'Wandering things', source: 'mode' as const, outcome, modifiers: [] } })) as Promise<CheckResult>;
const cardOf = async (t: Trail, key?: string) => ok(as(world.gm, queueEncounter, { campaignId: t.campaignId, result: await hitIn(t, key) }));
const meet = (person: Person, t: Trail, pieces: { piece?: string; statBlockId?: string; count?: number | string }[], group?: number) =>
  as(person, meetEncounter, { campaignId: t.campaignId, placeId: t.placeId, pieces, group });
/** A full run on a card: surprise (the other side), 40 feet, the party first, Neutral. */
async function fullRun(t: Trail, card: WaitingEncounter, run: number, otherName = 'Lurkers') {
  const step = { campaignId: t.campaignId, encounterId: card.id, run, otherName };
  await ok(as(world.gm, answerSurprise, { ...step, answer: 'others' as const }));
  await ok(as(world.gm, answerDistance, { ...step, distance: 40, unit: 'feet' }));
  await ok(as(world.gm, answerInitiative, { ...step, answer: 'party' as const }));
  await ok(as(world.gm, answerReaction, { ...step, result: 'Neutral' }));
}
const latestEvent = async (t: Trail, type: string) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (person: Person, t: Trail, eventId: string) => as(person, undoChange, { campaignId: t.campaignId, eventId, authorUserId: world.gm.id });
/** The log lines a person reads in the campaign, oldest first, in the log's own words (Verbose with `verbose`). */
async function wordsFor(person: Person, t: Trail, verbose = false) {
  const log = await loadLog(asDb(person), t.campaignId, { verbose });
  const names = await loadLogNames(asDb(person), t.campaignId, person.id);
  return groupEntries(log!.events).map((entry) => describeEntry(entry, names, registry)).reverse();
}
/** The lines a person reads that an encounter's answers, its cards or a dismissal wrote, oldest first. */
const encounterLines = async (person: Person, t: Trail) =>
  must(
    await person.db
      .from('events')
      .select('type, target_table, before, after, reverts_event_id, audience')
      .eq('campaign_id', t.campaignId)
      .in('target_table', ['encounter_answers', 'waiting_encounters', 'check_dismissals'])
      .order('seq'),
  ) as { type: string; target_table: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; reverts_event_id: string | null }[];

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('encounter.meet (enc-19, SB-5)', () => {
  let t: Trail;
  beforeAll(async () => {
    t = await freshTrail();
  }, 120_000);

  it('makes a waiting encounter with no check, for one piece and for all; two cards from places are allowed', async () => {
    const one = await ok(meet(world.gm, t, [{ piece: t.lurkers, count: 3 }]));
    const all = await ok(meet(world.gm, t, [{ piece: t.lurkers }, { piece: t.harl }]));
    expect(one).toMatchObject({ checkResultId: null, placeId: t.placeId, state: 'waiting', expeditionId: t.expeditionId, pieces: [{ piece: t.lurkers, count: 3 }] });
    expect(all.pieces).toHaveLength(2);
    expect(all.id).not.toBe(one.id);
    const line = must(await world.admin.from('events').select('level, audience').eq('campaign_id', t.campaignId).eq('type', 'encounter.meet'));
    expect(line.every((l) => l.level === 'verbose' && l.audience === 'gm')).toBe(true);
    expect(await wordsFor(world.gm, t, true)).toContain('You queued an encounter from a place.');
  });

  it('refuses a player and an outsider, and a piece of another place', async () => {
    expect((await meet(world.playerA, t, [{ piece: t.lurkers }])).ok).toBe(false);
    expect((await world.playerA.db.rpc('meet_encounter', { place: t.placeId, pieces: [{ piece: t.lurkers }] })).error?.code).toBe('42501');
    expect((await world.outsider.db.rpc('meet_encounter', { place: t.placeId, pieces: [{ piece: t.lurkers }] })).error?.code).toBe('42501');
    expect(said(await meet(world.gm, t, []))).toBe('Pick who they meet first.');
    expect(said(await meet(world.gm, t, [{ piece: '00000000-0000-0000-0000-000000000001' }]))).toBe("That isn't someone at this place.");
  });

  // Purpose (sitting C, C2 "A"): a dice count is kept as the book writes it, for the GM to roll; a count that is neither
  // a whole number from 1 to 999 nor a short dice count is refused, words and all.
  it('keeps a dice count as written, and refuses any other count', async () => {
    const card = await ok(meet(world.gm, t, [{ piece: t.lurkers, count: '1d4' }]));
    expect(card.pieces).toEqual([{ piece: t.lurkers, count: '1d4' }]);
    expect((await ok(meet(world.gm, t, [{ statBlockId: 'bog-lurker', count: '2d6+1' }]))).pieces).toEqual([{ statBlockId: 'bog-lurker', count: '2d6+1' }]);
    for (const count of ['1d4; drop table', '0', 'abc', 0, 1000, 2.5, '1d4444444444']) {
      expect(said(await meet(world.gm, t, [{ piece: t.lurkers, count }]))).toBe("That isn't someone at this place.");
    }
  });

  // Purpose (#2074): a multiplied dice count ("1d4 × 10") is kept as written, with or without spaces; one whose highest roll
  // is below 1 or above 999, the most a count may be, is refused, so no pack makes a fight of thousands.
  it('keeps a multiplied dice count, up to 999', async () => {
    for (const count of ['1d4 × 10', '1d4×10', '1d4 x 10', '2d6 + 1 × 10', '1d4 − 1', '9d10+9 × 10']) {
      expect((await ok(meet(world.gm, t, [{ statBlockId: 'bog-lurker', count }]))).pieces).toEqual([{ statBlockId: 'bog-lurker', count }]);
    }
    for (const count of ['1d10 × 100', '9d11+1 × 10', '1d4 × 0', '1d4-9 × 10', '1d4  × 10', '1d4 ×', '1d4 × 10 × 10', '1d4 × 10; drop table', '10d100 + 100 × 0001']) {
      expect(said(await meet(world.gm, t, [{ statBlockId: 'bog-lurker', count }]))).toBe("That isn't someone at this place.");
    }
  });

  it('Undo takes the card away (marked undone, never removed)', async () => {
    const card = await ok(meet(world.gm, t, [{ statBlockId: 'bog-lurker', count: 2 }]));
    await ok(undo(world.gm, t, await latestEvent(t, 'encounter.meet')));
    expect(must(await world.admin.from('waiting_encounters').select('undone').eq('id', card.id).single()).undone).toBe(true);
  });

  it('encounter.queue is unchanged: a miss is refused in its words, and a hit makes one card', async () => {
    const hit = await hitIn(t);
    const first = await ok(as(world.gm, queueEncounter, { campaignId: t.campaignId, result: hit }));
    const again = await ok(as(world.gm, queueEncounter, { campaignId: t.campaignId, result: hit }));
    expect(again.id).toBe(first.id);
    expect(must(await world.admin.from('waiting_encounters').select('id').eq('check_result_id', hit.id))).toHaveLength(1);
    // The GM's list of hits' cards still reads with place cards beside them (a place's card is EN5's to show).
    const listed = await loadWaitingEncounters(asDb(world.gm), t.campaignId, t.expeditionId);
    expect(listed?.map((c) => c.encounter.id)).toContain(first.id);
    // The database itself keeps one card a hit, whatever a device sends.
    const second = await world.admin.from('waiting_encounters').insert({ campaign_id: t.campaignId, check_result_id: hit.id }).select();
    expect(second.error).toBeTruthy();
    const miss = await hitIn(t, 'check:mode:quiet', 'miss');
    expect(said(await as(world.gm, queueEncounter, { campaignId: t.campaignId, result: miss }))).toBe('Only a hit that stands can wait as an encounter.');
    // Exactly one source: a hit's card keeps no place, whatever a device sends; a card with neither is refused.
    const both = must(await world.admin.from('waiting_encounters').insert({ campaign_id: t.campaignId, check_result_id: (await hitIn(t, 'check:mode:both')).id, place_id: t.placeId, pieces: [{ piece: t.lurkers }] }).select('place_id, pieces').single());
    expect(both).toEqual({ place_id: null, pieces: null });
    expect((await world.admin.from('waiting_encounters').insert({ campaign_id: t.campaignId }).select()).error).toBeTruthy();
  });
});

describe('the four steps (enc-3, enc-5, enc-20, enc-14) and hidden means hidden (enc-6, enc-21)', () => {
  let t: Trail;
  let card: WaitingEncounter;
  beforeAll(async () => {
    t = await freshTrail();
    card = await cardOf(t);
  }, 120_000);

  it('each step writes its line in the spec’s words, for the GM', async () => {
    await fullRun(t, card, 1);
    const words = await wordsFor(world.gm, t);
    expect(words.slice(-4)).toEqual(['The other side was surprised (Lurkers).', 'They met at 40 feet.', 'The party won initiative.', 'The reaction was Neutral (Lurkers).']);
  });

  it('the other answers read in their own words', async () => {
    const place = await ok(meet(world.gm, t, [{ piece: t.harl }]));
    const step = { campaignId: t.campaignId, encounterId: place.id, otherName: 'Old Harl' };
    const lines: string[] = [];
    let run = 1;
    for (const answer of ['party', 'both', 'neither'] as const) {
      await ok(as(world.gm, answerSurprise, { ...step, run: run++, answer }));
      lines.push((await wordsFor(world.gm, t)).at(-1)!);
    }
    for (const answer of ['others', 'tie'] as const) {
      await ok(as(world.gm, answerInitiative, { ...step, run: run++, answer }));
      lines.push((await wordsFor(world.gm, t)).at(-1)!);
    }
    await ok(as(world.gm, answerDistance, { ...step, run, distance: 0, unit: 'paces' }));
    lines.push((await wordsFor(world.gm, t)).at(-1)!);
    expect(lines).toEqual(['The party was surprised.', 'Both sides were surprised.', 'No one was surprised.', 'The other side won initiative (Old Harl).', 'Initiative was tied.', 'They met at 0 paces.']);
  });

  it('distance refuses a number that isn’t whole or is below 0, on the device and in the database', async () => {
    const step = { campaignId: t.campaignId, encounterId: card.id, run: 9, otherName: 'Lurkers', unit: 'feet' };
    expect(said(await as(world.gm, answerDistance, { ...step, distance: 12.5 }))).toBe(DISTANCE_REFUSED);
    expect(said(await as(world.gm, answerDistance, { ...step, distance: -1 }))).toBe(DISTANCE_REFUSED);
    for (const distance of [12.5, -1]) {
      const direct = await world.gm.db.rpc('answer_encounter', { encounter: card.id, run: 9, kind: 'distance', answer: '', other_name: 'Lurkers', distance, unit: 'feet' });
      expect(direct.error?.message).toBe(DISTANCE_REFUSED);
    }
  });

  it('a step answered twice in one run is refused until the first is undone (Back uses the same Undo)', async () => {
    const step = { campaignId: t.campaignId, encounterId: card.id, run: 1, otherName: 'Lurkers' };
    expect(said(await as(world.gm, answerSurprise, { ...step, answer: 'both' as const }))).toBe('That step was answered. Undo it first.');
  });

  it('a player reads the three open lines, the name in brackets, and nothing else; after Again too', async () => {
    // Again: run 2 on the hit's card, with run 1's reaction standing.
    await fullRun(t, card, 2);
    for (const player of [world.playerA, world.playerB]) {
      const lines = await encounterLines(player, t);
      // The open steps of the hit's card (two runs) and of the place's card (six runs of one step each).
      expect(lines.length).toBe(12);
      expect(new Set(lines.map((l) => l.type))).toEqual(new Set(OPEN_LINES));
      for (const line of lines) {
        expect(line.target_table).toBe('encounter_answers');
        expect(Object.keys(line.after ?? {}).every((key) => ANSWER_KEYS.includes(key))).toBe(true);
        expect(line.after?.kind).not.toBe('reaction');
      }
      // Nothing of the records, the cards or the check.
      expect(must(await player.db.from('encounter_answers').select('id').eq('campaign_id', t.campaignId))).toEqual([]);
      expect(must(await player.db.from('waiting_encounters').select('id').eq('campaign_id', t.campaignId))).toEqual([]);
      expect(must(await player.db.from('events').select('id').eq('campaign_id', t.campaignId).eq('type', 'encounter.reaction'))).toEqual([]);
      expect(must(await player.db.from('events').select('id').eq('campaign_id', t.campaignId).in('type', ['encounter.queue', 'encounter.meet']))).toEqual([]);
    }
    const words = await wordsFor(world.playerA, t);
    expect(words).toContain('The other side was surprised (Lurkers).');
    expect(words).toContain('They met at 40 feet.');
    expect(words).toContain('The party won initiative.');
    expect(words.some((w) => w.includes('reaction') || w.includes('Neutral'))).toBe(false);
    // A member with no character reads them too (one group: every member).
    expect((await encounterLines(world.newcomer, t)).length).toBe(12);
    expect(await encounterLines(world.outsider, t)).toEqual([]);
  });

  it('Undo of a step is a reversing event and marks its record undone; its line follows the line it undoes', async () => {
    const surprise = await latestEvent(t, 'encounter.surprise');
    const reaction = await latestEvent(t, 'encounter.reaction');
    await ok(undo(world.gm, t, surprise));
    await ok(undo(world.gm, t, reaction));
    const reversals = must(await world.admin.from('events').select('reverts_event_id, audience').in('reverts_event_id', [surprise, reaction]));
    expect(Object.fromEntries(reversals.map((r) => [r.reverts_event_id, r.audience]))).toEqual({ [surprise]: 'all', [reaction]: 'gm' });
    const undone = must(await world.admin.from('encounter_answers').select('kind, run, undone').eq('encounter_id', card.id).eq('undone', true));
    expect(undone.map((a) => `${a.kind} ${a.run}`).sort()).toEqual(['reaction 2', 'surprise 2']);
    // The first run's lines stay in the log.
    expect(must(await world.admin.from('encounter_answers').select('id').eq('encounter_id', card.id).eq('run', 1).eq('undone', false))).toHaveLength(4);
    // A player reads the surprise's undo line, never the reaction's.
    const playerUndos = (await encounterLines(world.playerA, t)).filter((l) => l.reverts_event_id !== null);
    expect(playerUndos.map((l) => l.reverts_event_id)).toEqual([surprise]);
    // Back on a step answered again: allowed once the first is undone.
    await ok(as(world.gm, answerSurprise, { campaignId: t.campaignId, encounterId: card.id, run: 2, otherName: 'Lurkers', answer: 'neither' as const }));
  });

  it("a player can't answer a step, nor write a record by hand", async () => {
    const step = { campaignId: t.campaignId, encounterId: card.id, run: 3, otherName: 'Lurkers' };
    expect((await as(world.playerA, answerSurprise, { ...step, answer: 'party' as const })).ok).toBe(false);
    expect((await world.playerA.db.rpc('answer_encounter', { encounter: card.id, run: 3, kind: 'surprise', answer: 'party', other_name: 'Lurkers' })).error?.code).toBe('42501');
    expect((await world.gm.db.from('encounter_answers').insert({ campaign_id: t.campaignId, encounter_id: card.id, run: 3, kind: 'surprise', answer: 'party', other_name: 'Lurkers' }).select()).error).toBeTruthy();
  });
});

describe('a split party (fm-1): the encounter’s group alone reads its lines', () => {
  let t: Trail;
  let mossGroup: number;
  beforeAll(async () => {
    t = await freshTrail();
    mossGroup = await ok(as(world.playerB, chooseGroup, { character: t.moss, group: null }));
  }, 120_000);

  it("a hit of the other group's check: its players read the lines, the party's don't", async () => {
    const card = await cardOf(t, `check:mode:wander@group${mossGroup}`);
    await fullRun(t, card, 1);
    const line = must(await world.admin.from('events').select('audience, group_number').eq('campaign_id', t.campaignId).eq('type', 'encounter.surprise').single());
    expect(line).toEqual({ audience: 'group', group_number: mossGroup });
    expect((await encounterLines(world.playerB, t)).map((l) => l.type)).toEqual(OPEN_LINES);
    expect(await encounterLines(world.playerA, t)).toEqual([]);
  });

  it("a place's card met by the party: the party's players read the lines, the other group's don't", async () => {
    const card = await ok(meet(world.gm, t, [{ piece: t.harl }], 1));
    expect(card.groupNumber).toBe(1);
    await ok(as(world.gm, answerInitiative, { campaignId: t.campaignId, encounterId: card.id, run: 1, otherName: 'Old Harl', answer: 'tie' as const }));
    expect((await encounterLines(world.playerA, t)).map((l) => l.type)).toEqual(['encounter.initiative']);
    expect((await encounterLines(world.playerB, t)).map((l) => l.type)).toEqual(OPEN_LINES);
  });

  it("a place's card met with the group left out, both groups standing at the place: today the card names no group and its lines go to group 1 alone", async () => {
    // Right after the split, both groups stand at the Reed Jetty.
    const standing = (await loadGroupPlaces(asDb(world.gm), t.campaignId, t.expeditionId))!;
    expect(standing.get(1)?.placeId).toBe(t.placeId);
    expect(standing.get(mossGroup)?.placeId).toBe(t.placeId);
    const card = await ok(meet(world.gm, t, [{ piece: t.lurkers }]));
    expect(card.groupNumber).toBeNull();
    await ok(as(world.gm, answerSurprise, { campaignId: t.campaignId, encounterId: card.id, run: 1, otherName: 'Lurkers', answer: 'neither' as const }));
    const line = must(await world.admin.from('events').select('audience, group_number').eq('campaign_id', t.campaignId).eq('type', 'encounter.surprise').order('seq', { ascending: false }).limit(1).single());
    expect(line).toEqual({ audience: 'group', group_number: 1 });
    expect((await encounterLines(world.playerA, t)).map((l) => l.type)).toEqual(['encounter.initiative', 'encounter.surprise']);
    expect((await encounterLines(world.playerB, t)).map((l) => l.type)).toEqual(OPEN_LINES);
  });

  it("Undo of an open step's line goes to the same group as the line it undoes", async () => {
    const card = await ok(meet(world.gm, t, [{ piece: t.harl }], mossGroup));
    await ok(as(world.gm, answerDistance, { campaignId: t.campaignId, encounterId: card.id, run: 1, otherName: 'Old Harl', distance: 30, unit: 'feet' }));
    const answered = await latestEvent(t, 'encounter.distance');
    await ok(undo(world.gm, t, answered));
    const original = must(await world.admin.from('events').select('audience, group_number, group_user_ids').eq('id', answered).single());
    const reversal = must(await world.admin.from('events').select('audience, group_number, group_user_ids').eq('reverts_event_id', answered).single());
    expect(original).toMatchObject({ audience: 'group', group_number: mossGroup });
    expect(reversal).toEqual(original);
    // Moss's player reads the undo line; the party's player reads neither line.
    expect((await encounterLines(world.playerB, t)).filter((l) => l.reverts_event_id !== null)).toHaveLength(1);
    expect((await encounterLines(world.playerA, t)).filter((l) => l.type === 'encounter.distance' || l.reverts_event_id !== null)).toEqual([]);
  });
});

describe('check.dismiss (G-225, enc-10, SB-2)', () => {
  let t: Trail;
  beforeAll(async () => {
    t = await freshTrail();
  }, 120_000);

  it("writes the GM's line with the check's shown name, or Encounter check", async () => {
    await ok(as(world.gm, dismissCheck, { campaignId: t.campaignId, checkKey: 'check:mode:harbour', name: 'Encounters in the harbour' }));
    expect((await wordsFor(world.gm, t)).at(-1)).toBe('You dismissed an encounter check (Encounters in the harbour).');
    const nameless = await ok(as(world.gm, dismissCheck, { campaignId: t.campaignId, checkKey: 'check:mode:mist', name: ' ' }));
    expect(nameless.name).toBe('Encounter check');
    expect((await wordsFor(world.gm, t)).at(-1)).toBe('You dismissed an encounter check (Encounter check).');
    const row = must(await world.admin.from('check_dismissals').select('expedition_id, check_key').eq('id', nameless.id).single());
    expect(row).toEqual({ expedition_id: t.expeditionId, check_key: 'check:mode:mist' });
  });

  it('a player reads nothing of it and is refused', async () => {
    for (const player of [world.playerA, world.playerB, world.newcomer]) {
      expect(await encounterLines(player, t)).toEqual([]);
      expect(must(await player.db.from('check_dismissals').select('id').eq('campaign_id', t.campaignId))).toEqual([]);
    }
    expect((await as(world.playerA, dismissCheck, { campaignId: t.campaignId, checkKey: 'check:mode:harbour', name: 'Encounters in the harbour' })).ok).toBe(false);
    expect((await world.playerA.db.rpc('dismiss_check', { campaign: t.campaignId, check_key: 'check:mode:harbour', name: 'x' })).error?.code).toBe('42501');
  });

  it('Undo reverses it: a reversing event, and the record marked undone', async () => {
    const line = await latestEvent(t, 'check.dismiss');
    await ok(undo(world.gm, t, line));
    expect(must(await world.admin.from('events').select('id').eq('reverts_event_id', line))).toHaveLength(1);
    expect(must(await world.admin.from('check_dismissals').select('undone').eq('check_key', 'check:mode:mist').single()).undone).toBe(true);
  });
});
