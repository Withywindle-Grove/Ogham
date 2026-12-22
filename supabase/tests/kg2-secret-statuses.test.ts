// KG-2 (#968; spec docs/specs/keep-pack-gaps.md, "Who reads what"; kpg-5, kpg-6, P-3, P-6; hard rule 5): the
// database keeps a secret condition's parts from players (supabase/migrations/20261211080000_kg2_968_secret_statuses.sql).
// TEST project only; an invented pack: "Fen lure" (players see "Restless"; its name, effect and length secret),
// "Mire dread" (its levels' names secret), "Nameless dread" (a secret name with no name for players) and "Soaked" (no
// secret part). Purposes, one sentence each:
//   - No player reads a secret condition's library entry, on any road (a plain select, the campaign's library, the
//     hidden part, a pack update's line); the GM reads it whole.
//   - Put on, a status from a secret condition keeps on its row only what players may read: the name players see, no
//     secret effect, no secret level's name, no condition id, and a secret length as a secret timer (whatever the
//     device sent); its colour and symbol stay (kpg-5). The GM's table keeps the truth, and no player reads it.
//   - No player read holds the true name, the condition's id, the secret effect or a secret level's name: the status,
//     the GM's tables, the events and the log's names (a players' log line names the status as players see it).
//   - Show copies a part onto the status, which both players then read; Undo from the log takes it back; a hide hides
//     it again, and its Undo shows it again. A shown length runs on the status; hidden again, it is a secret timer
//     with the time it had. With nothing hidden the condition's id is back on the status.
//   - Only the GM shows or hides; a player's call is refused and changes nothing.
//   - Put on again while it runs, a secret condition stacks or steps up its own status; put on again after it ended, it
//     starts with every part hidden.
//   - A secret name with no name for players is refused, never shown as the truth.
//   - A condition with no secret part is put on exactly as before.
//   - Push on puts a condition id the setting doesn't hold on by its name alone, with no condition id (Francis, 12 Dec:
//     "add it by name"); a known one, or a secret one by an old id, goes on as putting it on does; an old id two
//     conditions claim is refused (driver's rule, 12 Dec).
//   - A patch naming a secret condition by an old id (its `replaces`) is the GM's, an old id two secret conditions
//     claim included, and a plain entry holding that id in another campaign's pack doesn't clear it (local review 2 of
//     PR 1062, Important 1); an id a plain condition of the same pack still has leaves a patch the players'.
//   - A secret condition's old ids are read from the whole entry (a `replaces` its gmOnly list keeps apart too), each
//     trimmed: a patch naming one is the GM's, and a status put on by one is put on as the secret it is (local review 3
//     of PR 1062, Important 1). Invented: "Bog mist" (players see "Damp"), "Reed haunt" (players see "Wary").
//   - An old id two secret conditions claim in a `replaces` kept apart, or with spaces round it, is still a claim: a
//     Push on naming it is refused, never put on by its name (driver's ruling, round 4 of PR 1062's local review).
//   - Every blank the app's .trim() takes counts, a tab and a no-break space included, in an old id and in a patch's
//     own ids; a `replaces` that is no list, or lists a number and blanks, claims nothing (local review 4 of PR 1062).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { toCharacterRef, type CharacterRef } from '../../src/modules/characters/commands.ts';
import { advanceTime, startExpedition, toClock, type Clock } from '../../src/modules/expedition/play.ts';
import {
  addStatus,
  hideStatusPart,
  pushOn,
  removeStatus,
  setStatusTime,
  showStatusPart,
  stepStatus,
  toCharacterStatus,
  type CharacterStatus,
  type Condition,
  type NewStatus,
  type StatusPart,
} from '../../src/modules/expedition/statusPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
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

const DAY = 24 * 3600;
const FEN_LURE = {
  id: 'fen-lure',
  name: 'Fen lure',
  appearsAs: 'Restless',
  notes: 'Must follow the marsh lights at night',
  icon: '☾',
  tone: 'harm',
  duration: { value: 3, unit: 'day' },
  gmOnly: ['name', 'notes', 'duration'],
};
const MIRE_DREAD = {
  id: 'mire-dread',
  name: 'Mire dread',
  notes: 'Cannot rest within sight of water',
  levels: [
    { id: 'uneasy', name: 'Uneasy' },
    { id: 'shaking', name: 'Shaking' },
  ],
  gmOnly: ['levels'],
};
const NAMELESS = { id: 'nameless-dread', name: 'Nameless dread', gmOnly: ['name'] };
/** A long effect (600 characters), readable (the ache) or secret (the shadow). */
const LONG_WORDS = 'The cold creeps up from the reeds and settles behind the eyes. '.repeat(10).slice(0, 600);
const LONG_ACHE = { id: 'long-ache', name: 'Long ache', appearsAs: 'Sore', notes: LONG_WORDS, gmOnly: ['name'] };
const LONG_SHADOW = { id: 'long-shadow', name: 'Long shadow', appearsAs: 'Chilled', notes: LONG_WORDS, gmOnly: ['name', 'notes'] };
const SOAKED = { id: 'soaked', name: 'Soaked', notes: 'Wet through' };
/** A secret condition renamed in its pack: a device holding the older setting still names it "bog-cold". */
const BOG_CHILL = { id: 'bog-chill', name: 'Bog chill', appearsAs: 'Shivering', replaces: ['bog-cold'], gmOnly: ['name'] };

function packFile(version: string, conditions: Record<string, unknown>[], patches: Record<string, unknown>[] = []) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fenreach Afflictions', version }, conditions, ...(patches.length > 0 ? { patches } : {}) }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

/** What no player read may hold while every part is hidden. */
const SECRETS = ['Fen lure', 'fen-lure', 'marsh lights', 'mire-dread', 'Uneasy', 'Shaking', 'Nameless dread'];
const leaksIn = (value: unknown) => SECRETS.filter((word) => JSON.stringify(value).includes(word));

let campaignId = '';
let packId = '';
let wren: CharacterRef;
let ash: CharacterRef;

/** A condition as the GM's device reads it (its truth). */
const asCondition = (c: Record<string, unknown>): Condition => ({
  id: String(c.id),
  name: String(c.name),
  icon: (c.icon as string | undefined) ?? null,
  stacks: false,
  levels: (c.levels as Condition['levels']) ?? null,
  defaultRounds: null,
  note: (c.notes as string | undefined) ?? null,
});
const putOn = (who: CharacterRef[], status: NewStatus, requestId?: string) =>
  as(world.gm, addStatus, { target: { campaignId, characters: who, secret: status.secret }, status }, requestId);
const fenLure = (): NewStatus => ({ name: 'Fen lure', condition: asCondition(FEN_LURE), timer: { seconds: 3 * DAY, unit: 'day' }, secret: false });
const statusOf = async (id: string): Promise<CharacterStatus> => toCharacterStatus(must(await world.admin.from('character_statuses').select('*').eq('id', id).single()));
const truthOf = async (id: string) => must(await world.admin.from('status_hidden_parts').select('*').eq('id', id).single());
const clockOf = async (): Promise<Clock> => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));
const days = async (n: number) => ok(as(world.gm, advanceTime, { campaignId, clock: await clockOf(), seconds: n * DAY }));
const players = () => [
  { who: 'player A, who plays Wren', person: world.playerA },
  { who: 'player B, who plays Ash', person: world.playerB },
];

async function show(status: CharacterStatus, part: StatusPart, showing = true) {
  const requestId = crypto.randomUUID();
  const done = await ok(as(world.gm, showing ? showStatusPart : hideStatusPart, { character: wren, status, part }, requestId));
  return { done, requestId };
}
/** Undo from the log: the request's event on the GM's table. */
async function undoRequest(requestId: string) {
  const event = must(await world.admin.from('events').select('id').eq('request_id', requestId).eq('target_table', 'status_hidden_parts').single());
  return ok(as(world.gm, undoChange, { campaignId, eventId: event.id as string, authorUserId: world.gm.id }));
}

/** Everything a player's device can read here: the library, the statuses, the GM's tables, the log. */
async function playerReads(person: Person) {
  const [entries, secrets, library, statuses, hidden, timers, events, names] = await Promise.all([
    person.db.from('library_entries').select('*').eq('pack_id', packId),
    person.db.from('library_entry_secrets').select('*').eq('pack_id', packId),
    person.db.rpc('campaign_library', { campaign: campaignId }),
    person.db.from('character_statuses').select('*').eq('campaign_id', campaignId),
    person.db.from('status_hidden_parts').select('*').eq('campaign_id', campaignId),
    person.db.from('status_secrets').select('*').eq('campaign_id', campaignId),
    person.db.from('events').select('*').eq('campaign_id', campaignId),
    person.db.rpc('log_names', { campaign: campaignId }),
  ]);
  return { entries: entries.data, secrets: secrets.data, library: library.data, statuses: statuses.data, hidden: hidden.data, timers: timers.data, events: events.data, names: names.data };
}

beforeAll(async () => {
  world = await buildWorld();
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Fenreach Ferry', created_by: world.gm.id }).select().single());
  campaignId = campaign.id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaignId, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaignId, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active', level: 1 });
  const rows = must(await world.admin.from('actors').insert([pc('Wren', world.playerA), pc('Ash', world.playerB)]).select());
  const ref = (name: string) => toCharacterRef(rows.find((r) => r.name === name) as Parameters<typeof toCharacterRef>[0]);
  wren = ref('Wren');
  ash = ref('Ash');
  packId = await ok(as(world.gm, importPack, { pack: packFile('1', [FEN_LURE, MIRE_DREAD, NAMELESS, SOAKED, LONG_ACHE, LONG_SHADOW, BOG_CHILL]) }));
  await ok(as(world.gm, attachPack, { campaignId, packId }));
  await ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }));
}, 300_000);

afterAll(async () => {
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('a secret condition is the GM’s (KG-2)', () => {
  it('no player reads its library entry, by a plain select, the campaign’s library or its hidden part', async () => {
    for (const { who, person } of players()) {
      const plain = must(await person.db.from('library_entries').select('pack_entry_id').eq('pack_id', packId)) as { pack_entry_id: string }[];
      expect(plain.map((e) => e.pack_entry_id), who).toEqual(['soaked']);
      const library = must(await person.db.rpc('campaign_library', { campaign: campaignId })) as { pack_entry_id: string }[];
      expect(library.map((e) => e.pack_entry_id), who).toEqual(['soaked']);
      expect(must(await person.db.from('library_entry_secrets').select('id').eq('pack_id', packId)), who).toEqual([]);
    }
  });

  it('the GM reads it whole: its readable part with its gmOnly list, its hidden part with the truth', async () => {
    const entry = must(await world.gm.db.from('library_entries').select('id, data').eq('pack_id', packId).eq('pack_entry_id', 'fen-lure').single());
    expect(entry.data).toMatchObject({ appearsAs: 'Restless', icon: '☾', tone: 'harm', gmOnly: ['name', 'notes', 'duration'] });
    expect(entry.data).not.toHaveProperty('notes');
    const hidden = must(await world.gm.db.from('library_entry_secrets').select('data').eq('id', entry.id).single());
    expect(hidden.data).toMatchObject({ name: 'Fen lure', notes: FEN_LURE.notes, duration: FEN_LURE.duration });
  });
});

describe('a status from a secret condition (KG-2)', () => {
  let fen: CharacterStatus;
  let dread: CharacterStatus;

  it('keeps only what players may read on its row, its truth in the GM’s table, and a secret length as a secret timer', async () => {
    fen = (await ok(putOn([wren], fenLure())))[0]!;
    expect(fen).toMatchObject({ name: 'Restless', conditionId: null, note: null, secret: true, endsAt: null, totalSeconds: null, icon: '☾', tone: 'harm' });
    const timer = must(await world.admin.from('status_secrets').select('total_seconds, unit').eq('id', fen.id).single());
    expect(timer).toEqual({ total_seconds: 3 * DAY, unit: 'day' });
    expect(await truthOf(fen.id)).toMatchObject({ condition_id: 'fen-lure', name: 'Fen lure', note: FEN_LURE.notes, players_name: 'Restless', parts: ['duration', 'name', 'notes'], shown: [] });
  });

  it('keeps a secret level’s name off the row, and an effect that isn’t secret on it', async () => {
    dread = (await ok(putOn([wren], { name: 'Mire dread', condition: asCondition(MIRE_DREAD), timer: null, secret: false })))[0]!;
    const row = must(await world.admin.from('character_statuses').select('name, note, levels, level, condition_id').eq('id', dread.id).single());
    expect(row).toEqual({ name: 'Mire dread', note: MIRE_DREAD.notes, levels: [{}, {}], level: 0, condition_id: null });
    expect((await truthOf(dread.id)).levels).toEqual(MIRE_DREAD.levels);
  });

  it('no player read holds the true name, the condition’s id, the secret effect or a secret level’s name', async () => {
    for (const { who, person } of players()) {
      const reads = await playerReads(person);
      expect(leaksIn(reads), who).toEqual([]);
      expect(reads.hidden, who).toEqual([]);
      expect(reads.timers, who).toEqual([]);
      const names = reads.statuses as { id: string; name: string }[];
      expect(names.find((s) => s.id === fen.id)?.name, who).toBe('Restless');
      expect((reads.names as { status_truths: unknown[] }).status_truths, who).toEqual([]);
    }
  });

  it('the GM’s log names read the truth', async () => {
    const names = must(await world.gm.db.rpc('log_names', { campaign: campaignId })) as { status_truths: { id: string; name: string }[] };
    expect(names.status_truths.find((t) => t.id === fen.id)?.name).toBe('Fen lure');
  });

  it('show copies the name to the status both players read; Undo from the log takes it back', async () => {
    const { done, requestId } = await show(fen, 'name');
    expect(done.name).toBe('Fen lure');
    for (const { who, person } of players()) {
      const row = must(await person.db.from('character_statuses').select('name, condition_id').eq('id', fen.id).single());
      expect(row, who).toEqual({ name: 'Fen lure', condition_id: null });
    }
    const logged = must(await world.admin.from('events').select('type, target_table').eq('request_id', requestId)) as { type: string; target_table: string }[];
    expect(logged.map((e) => `${e.type} ${e.target_table}`).sort()).toEqual(['status.show character_statuses', 'status.show status_hidden_parts']);
    await undoRequest(requestId);
    expect((await statusOf(fen.id)).name).toBe('Restless');
    expect((await truthOf(fen.id)).shown).toEqual([]);
  });

  // Purpose: once a show is undone, no player's log holds the truth it showed (review of PR 1062, Important 1).
  it('after the Undo of a show, no player’s log holds the true name it showed', async () => {
    for (const { who, person } of players()) {
      const reads = await playerReads(person);
      expect(leaksIn(reads.events), who).toEqual([]);
    }
  });

  // Purpose: while a part is shown, players still read the line that put the status on and the show's own line.
  it('while a part is shown, both players read the line that put it on and the show’s line', async () => {
    const { requestId } = await show(await statusOf(fen.id), 'name');
    for (const { who, person } of players()) {
      const events = must(
        await person.db.from('events').select('type, request_id, after').eq('campaign_id', campaignId).eq('target_table', 'character_statuses').eq('target_id', fen.id),
      ) as { type: string; request_id: string | null; after: { name?: string } | null }[];
      expect(events.some((e) => e.type === 'status.add'), who).toBe(true);
      expect(events.some((e) => e.request_id === requestId && e.after?.name === 'Fen lure'), who).toBe(true);
    }
    await show(await statusOf(fen.id), 'name', false);
  });

  it('a hide hides a shown part again, and its Undo from the log shows it again', async () => {
    await show(fen, 'notes');
    expect((await statusOf(fen.id)).note).toBe(FEN_LURE.notes);
    const { requestId } = await show(await statusOf(fen.id), 'notes', false);
    expect((await statusOf(fen.id)).note).toBeNull();
    expect(must(await world.playerA.db.from('character_statuses').select('note').eq('id', fen.id).single()).note).toBeNull();
    await undoRequest(requestId);
    expect((await statusOf(fen.id)).note).toBe(FEN_LURE.notes);
    await show(await statusOf(fen.id), 'notes', false);
  });

  it('a shown length runs on the status; hidden again, it is a secret timer with the time it had', async () => {
    await show(await statusOf(fen.id), 'duration');
    let row = await statusOf(fen.id);
    expect(row.secret).toBe(false);
    expect(row.totalSeconds).toBe(3 * DAY);
    // The GM gives it 5 days from now: the old secret end (3 days) no longer ends it.
    await ok(as(world.gm, setStatusTime, { character: wren, status: row, secondsLeft: 5 * DAY }));
    await days(4);
    row = await statusOf(fen.id);
    expect(row.endedAt).toBeNull();
    await show(row, 'duration', false);
    row = await statusOf(fen.id);
    expect(row).toMatchObject({ secret: true, endsAt: null, totalSeconds: null, unit: null });
    const clock = await clockOf();
    const timer = must(await world.admin.from('status_secrets').select('ends_at').eq('id', fen.id).single());
    expect(Number(timer.ends_at) - clock.seconds).toBe(DAY);
    expect(must(await world.playerB.db.from('character_statuses').select('ends_at, secret').eq('id', fen.id).single())).toEqual({ ends_at: null, secret: true });
  });

  it('Undo from the log takes back a shown length, and a hidden one, across the status and both GM tables', async () => {
    const before = await statusOf(fen.id);
    const shown = await show(before, 'duration');
    expect((await statusOf(fen.id)).secret).toBe(false);
    await undoRequest(shown.requestId);
    expect(await statusOf(fen.id)).toMatchObject({ secret: true, endsAt: null, totalSeconds: null });
    expect((await truthOf(fen.id)).shown).toEqual([]);
    await show(await statusOf(fen.id), 'duration');
    const running = await statusOf(fen.id);
    const hidden = await show(running, 'duration', false);
    expect((await statusOf(fen.id)).secret).toBe(true);
    await undoRequest(hidden.requestId);
    expect(await statusOf(fen.id)).toMatchObject({ secret: false, endsAt: running.endsAt, totalSeconds: running.totalSeconds });
    expect((await truthOf(fen.id)).shown).toEqual(['duration']);
    await show(await statusOf(fen.id), 'duration', false);
    expect((await statusOf(fen.id)).secret).toBe(true);
  });

  it('Undo from the log of the show that left nothing hidden takes the condition’s id off again', async () => {
    for (const part of ['name', 'notes'] as const) await show(await statusOf(fen.id), part);
    const last = await show(await statusOf(fen.id), 'duration');
    expect((await statusOf(fen.id)).conditionId).toBe('fen-lure');
    await undoRequest(last.requestId);
    expect(await statusOf(fen.id)).toMatchObject({ conditionId: null, secret: true, name: 'Fen lure' });
    for (const part of ['name', 'notes'] as const) await show(await statusOf(fen.id), part, false);
    expect(await statusOf(fen.id)).toMatchObject({ conditionId: null, name: 'Restless', note: null });
  });

  it('with nothing hidden the condition’s id is back on the status; a hide takes it off again', async () => {
    for (const part of ['name', 'notes', 'duration'] as const) await show(await statusOf(fen.id), part);
    expect((await statusOf(fen.id)).conditionId).toBe('fen-lure');
    await show(await statusOf(fen.id), 'name', false);
    expect(await statusOf(fen.id)).toMatchObject({ conditionId: null, name: 'Restless' });
    for (const part of ['notes', 'duration'] as const) await show(await statusOf(fen.id), part, false);
  });

  // Purpose: after hides and Undos of shows, no player's log holds a hidden part's truth: the true name, the secret
  // effect, the secret length or the condition's id (review of PR 1062, Important 1; hard rule 5).
  it('hidden again, no part’s truth stays in a player’s log: name, effect, length or condition id', async () => {
    for (const { who, person } of players()) {
      const reads = await playerReads(person);
      expect(leaksIn(reads.events), who).toEqual([]);
      expect(leaksIn(reads.names), who).toEqual([]);
      const lines = (reads.events ?? []) as { target_id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null }[];
      const timed = lines.filter((e) => e.target_id === fen.id && [e.before, e.after].some((v) => v?.ends_at != null || v?.total_seconds != null));
      expect(timed, who).toEqual([]);
    }
  });

  it('a level’s name is shown on its own; put on again, the status steps up through the GM’s table', async () => {
    await show(dread, 'level:1');
    const row = must(await world.playerA.db.from('character_statuses').select('levels').eq('id', dread.id).single());
    expect(row.levels).toEqual([{}, { id: 'shaking', name: 'Shaking' }]);
    const [again] = await ok(putOn([wren], { name: 'Mire dread', condition: asCondition(MIRE_DREAD), timer: null, secret: false }));
    expect(again).toMatchObject({ id: dread.id, level: 1 });
    expect(must(await world.admin.from('character_statuses').select('id').eq('actor_id', wren.id).is('ended_at', null)).length).toBe(2);
  });

  it('its player steps it down through its hidden levels; the hidden names stay hidden', async () => {
    const stepped = await ok(as(world.playerA, stepStatus, { character: wren, status: await statusOf(dread.id), step: -1 as const }));
    expect(stepped.level).toBe(0);
    const row = must(await world.playerA.db.from('character_statuses').select('levels, level, ended_at').eq('id', dread.id).single());
    expect(row).toEqual({ levels: [{}, { id: 'shaking', name: 'Shaking' }], level: 0, ended_at: null });
  });

  it('only the GM shows or hides: a player’s call is refused and changes nothing', async () => {
    const refused = await as(world.playerA, showStatusPart, { character: wren, status: await statusOf(fen.id), part: 'name' as const });
    expect(refused.ok).toBe(false);
    const direct = await world.playerA.db.rpc('show_status_part', { status: fen.id, part: 'name' });
    expect(direct.error).not.toBeNull();
    const hidden = await world.playerB.db.rpc('hide_status_part', { status: dread.id, part: 'level:1' });
    expect(hidden.error).not.toBeNull();
    expect((await statusOf(fen.id)).name).toBe('Restless');
    expect((await truthOf(dread.id)).shown).toEqual(['level:1']);
  });

  // Purpose: a level's name hidden again leaves the players' log too (review of PR 1062, Important 1).
  it('hidden again, a level’s name leaves the players’ log', async () => {
    await show(await statusOf(dread.id), 'level:1', false);
    for (const { who, person } of players()) {
      const events = must(await person.db.from('events').select('before, after').eq('campaign_id', campaignId).eq('target_id', dread.id));
      expect(JSON.stringify(events), who).not.toContain('Shaking');
    }
  });

  it('refuses a part the pack does not keep secret', async () => {
    const refused = await world.gm.db.rpc('show_status_part', { status: dread.id, part: 'name' });
    expect(refused.error?.message).toMatch(/isn.t kept from the party/);
  });

  it('put on again after it ended, it starts with every part hidden', async () => {
    await ok(as(world.gm, removeStatus, { character: wren, status: await statusOf(fen.id) }));
    const fresh = (await ok(putOn([ash], fenLure())))[0]!;
    expect(fresh.id).not.toBe(fen.id);
    expect(fresh).toMatchObject({ name: 'Restless', note: null, conditionId: null, secret: true });
    expect((await truthOf(fresh.id)).shown).toEqual([]);
  });

  it('a secret name with no name for players is refused, never shown as the truth', async () => {
    const refused = await putOn([wren], { name: 'Nameless dread', condition: asCondition(NAMELESS), timer: null, secret: false });
    expect(refused.ok).toBe(false);
    expect(must(await world.admin.from('character_statuses').select('id').eq('campaign_id', campaignId).ilike('name', '%Nameless%'))).toEqual([]);
  });

  it('a condition with no secret part is put on as before: its id and name on the row, nothing in the GM’s table', async () => {
    const soaked = (await ok(putOn([wren], { name: 'Soaked', condition: asCondition(SOAKED), timer: null, secret: false })))[0]!;
    expect(soaked).toMatchObject({ name: 'Soaked', conditionId: 'soaked', tone: null });
    expect(must(await world.admin.from('status_hidden_parts').select('id').eq('id', soaked.id))).toEqual([]);
  });
});

describe('a long effect (KG-2)', () => {
  // Purpose: an effect as long as a pack may write it (600 characters here) reaches the row whole, put on readable or
  // shown later, never refused by the row's own length rule.
  it('is put on whole when readable, and shown whole when secret', async () => {
    const ache = (await ok(putOn([wren], { name: 'Long ache', condition: asCondition(LONG_ACHE), timer: null, secret: false })))[0]!;
    expect(ache.note).toBe(LONG_WORDS);
    const shadow = (await ok(putOn([wren], { name: 'Long shadow', condition: asCondition(LONG_SHADOW), timer: null, secret: false })))[0]!;
    expect(shadow.note).toBeNull();
    await show(shadow, 'notes');
    expect(must(await world.playerB.db.from('character_statuses').select('note').eq('id', shadow.id).single()).note).toBe(LONG_WORDS);
  });
});

describe('a condition named by an old id, or by one that matches nothing (review of PR 1062, Important 2)', () => {
  // Purpose: a device holding a setting from before a rename puts the secret condition on as the secret it now is,
  // never plainly with its true name and id on the row.
  it('an id the entry’s replaces lists is put on as the secret condition it now is', async () => {
    const [made] = await ok(putOn([ash], { name: 'Bog chill', condition: { ...asCondition(BOG_CHILL), id: 'bog-cold' }, timer: null, secret: false }));
    expect(made).toMatchObject({ name: 'Shivering', conditionId: null });
    expect(await truthOf(made!.id)).toMatchObject({ condition_id: 'bog-chill', name: 'Bog chill', players_name: 'Shivering' });
  });

  // Purpose: a condition whose id matches nothing in the campaign's setting rules is refused, never put on plainly.
  it('a condition’s id that matches nothing is refused, and nothing is put on', async () => {
    const refused = await putOn([ash], { name: 'Marsh fever', condition: { ...asCondition(SOAKED), id: 'marsh-fever', name: 'Marsh fever' }, timer: null, secret: false });
    expect(refused.ok).toBe(false);
    expect(must(await world.admin.from('character_statuses').select('id').eq('campaign_id', campaignId).eq('name', 'Marsh fever'))).toEqual([]);
  });
});

describe('Push on and a condition the setting may not know (Francis, 12 Dec: add it by name)', () => {
  const pushed = (status: NewStatus, who: CharacterRef = ash) => as(world.gm, pushOn, { target: { campaignId, characters: [who], secret: false }, status });

  // Purpose: Push on with a condition id the campaign's setting rules don't hold (not by its id, not through a
  // `replaces`) is not refused: the status goes on by its name alone, with no condition id and nothing in the GM's table.
  it('a Push on whose condition matches nothing puts the status on by its name, with no condition id', async () => {
    const [made] = await ok(pushed({ name: 'Reed fever', condition: { ...asCondition(SOAKED), id: 'reed-fever', name: 'Reed fever' }, timer: null, secret: false }));
    expect(made).toMatchObject({ name: 'Reed fever', conditionId: null, source: 'rest' });
    expect(must(await world.admin.from('character_statuses').select('condition_id').eq('id', made!.id))).toEqual([{ condition_id: null }]);
    expect(must(await world.admin.from('status_hidden_parts').select('id').eq('id', made!.id))).toEqual([]);
  });

  // Purpose: Push on naming a secret condition by an old id (one its `replaces` lists) still puts it on as the secret
  // it now is: the name players see on the row, no id, the truth in the GM's table.
  it('a Push on naming a secret condition by its old id is still put on as the secret it is', async () => {
    const [made] = await ok(pushed({ name: 'Bog chill', condition: { ...asCondition(BOG_CHILL), id: 'bog-cold' }, timer: null, secret: false }, wren));
    expect(made).toMatchObject({ name: 'Shivering', conditionId: null, source: 'rest' });
    expect(await truthOf(made!.id)).toMatchObject({ condition_id: 'bog-chill', name: 'Bog chill', players_name: 'Shivering' });
  });

  // Purpose: Push on of a condition the setting holds still works: a plain one with its id on the row, a secret one as
  // the secret it is (its true name and id kept off the row).
  it('a Push on of a known condition still puts it on: a plain one by its id, a secret one under the name players see', async () => {
    const [plain] = await ok(pushed({ name: 'Soaked', condition: asCondition(SOAKED), timer: null, secret: false }));
    expect(plain).toMatchObject({ name: 'Soaked', conditionId: 'soaked' });
    // Wren's own Fen lure was taken off above, so this one is new.
    const [secret] = await ok(pushed({ name: 'Fen lure', condition: asCondition(FEN_LURE), timer: null, secret: false }, wren));
    expect(secret).toMatchObject({ name: 'Restless', conditionId: null, source: 'rest' });
    expect(await truthOf(secret!.id)).toMatchObject({ condition_id: 'fen-lure', name: 'Fen lure' });
  });
});

describe('a pack update names no secret condition to players (KG-2)', () => {
  // Purpose: the players' line of a pack update names neither a secret condition changed nor one removed.
  it('the players’ line names only the condition with no secret part', async () => {
    const v2 = packFile('2', [{ ...FEN_LURE, notes: 'Must follow the marsh lights until dawn' }, NAMELESS, { ...SOAKED, notes: 'Wet to the bone' }]);
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: v2 }));
    for (const { who, person } of players()) {
      const lines = must(await person.db.from('events').select('after').eq('campaign_id', campaignId).eq('type', 'library.update'));
      expect(lines.length, who).toBeGreaterThan(0);
      expect(leaksIn(lines), who).toEqual([]);
      expect(JSON.stringify(lines), who).not.toContain('Mire dread');
      expect(JSON.stringify(lines), who).toContain('Soaked');
    }
  });

  // Purpose: an entry the update keeps, marked removed, because a status still uses it keeps its hidden part (the
  // readable part written back as it is splits nothing again).
  it('a secret condition kept as removed keeps its hidden part', async () => {
    const kept = (await world.admin.from('library_entries').select('id, removed').eq('pack_id', packId).eq('pack_entry_id', 'mire-dread').maybeSingle()).data;
    if (kept) {
      const hidden = must(await world.admin.from('library_entry_secrets').select('data').eq('id', kept.id).single());
      expect(hidden.data).toMatchObject({ levels: MIRE_DREAD.levels });
    }
    const entry = must(await world.admin.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'fen-lure').single());
    const fen = must(await world.admin.from('library_entry_secrets').select('data').eq('id', entry.id).single());
    expect(fen.data).toMatchObject({ name: 'Fen lure', notes: 'Must follow the marsh lights until dawn' });
  });

  // Purpose: a patch on a secret condition that changes no secret part (its symbol) still names the condition's id, so
  // no player reads it or a line naming it; the GM's line names it (review of PR 1062, Important 3).
  it('an icon-only patch on a secret condition reaches no player, by a read or the update’s line; the GM’s line names it', async () => {
    const seen = must(await world.admin.from('events').select('seq').eq('campaign_id', campaignId).order('seq', { ascending: false }).limit(1).single()).seq as number;
    const patch = { id: 'lure-mark', match: { kind: 'condition', ids: ['fen-lure'] }, change: { icon: '☽' } };
    const v3 = packFile('3', [{ ...FEN_LURE, notes: 'Must follow the marsh lights until dawn' }, NAMELESS, { ...SOAKED, notes: 'Wet to the bone' }], [patch]);
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: v3 }));
    for (const { who, person } of players()) {
      const entries = must(await person.db.from('library_entries').select('pack_entry_id, data').eq('pack_id', packId));
      const library = must(await person.db.rpc('campaign_library', { campaign: campaignId }));
      const lines = must(await person.db.from('events').select('before, after').eq('campaign_id', campaignId).gt('seq', seen));
      expect(JSON.stringify({ entries, library, lines }), who).not.toContain('fen-lure');
    }
    const gmLines = must(await world.gm.db.from('events').select('after').eq('campaign_id', campaignId).eq('type', 'library.update').gt('seq', seen));
    // The GM's line names the added patch by what it matches ("condition fen-lure").
    expect(JSON.stringify(gmLines)).toContain('condition fen-lure');
  });
});

describe('a patch naming a secret condition by an old id is the GM’s (review of PR 1062, automatic review, Important 1)', () => {
  /** A plain condition, and a second secret one: with Bog chill they claim old ids in three ways. */
  const REED_ITCH = { id: 'reed-itch', name: 'Reed itch' };
  const FEN_SHADE = { id: 'fen-shade', name: 'Fen shade', appearsAs: 'Pale', replaces: ['marsh-ague'], gmOnly: ['name'] };
  const PATCHES = [
    { id: 'lure-mark', match: { kind: 'condition', ids: ['fen-lure'] }, change: { icon: '☽' } },
    // Bog chill's old id, which it alone claims: the secret condition itself.
    { id: 'chill-mark', match: { kind: 'condition', ids: ['bog-cold'] }, change: { icon: '❄' } },
    // An id the plain Reed itch still has: Bog chill's claim on it finds nothing.
    { id: 'itch-mark', match: { kind: 'condition', ids: ['reed-itch'] }, change: { icon: '✳' } },
    // An old id two secret conditions claim: it finds neither.
    { id: 'ague-mark', match: { kind: 'condition', ids: ['marsh-ague'] }, change: { icon: '✦' } },
  ];
  let seen = 0;
  const playersPatches = async (person: Person) =>
    must(await person.db.from('library_entries').select('kind, data').eq('pack_id', packId).eq('kind', 'patch')).map((e) => JSON.stringify(e.data));

  beforeAll(async () => {
    const conditions = [
      { ...FEN_LURE, notes: 'Must follow the marsh lights until dawn' },
      NAMELESS,
      { ...SOAKED, notes: 'Wet to the bone' },
      { ...BOG_CHILL, replaces: ['bog-cold', 'reed-itch', 'marsh-ague'] },
      REED_ITCH,
      FEN_SHADE,
    ];
    // The conditions come first, in an update of their own: an update's players' line is worked out against the
    // entries the pack already has, so a patch arriving with its secret condition in one update is another case
    // (Bog chill left the pack at version 2).
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packFile('4', conditions, PATCHES.slice(0, 1)) }));
    seen = must(await world.admin.from('events').select('seq').eq('campaign_id', campaignId).order('seq', { ascending: false }).limit(1).single()).seq as number;
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packFile('5', conditions, PATCHES) }));
  }, 120_000);

  // Purpose: a patch that changes only a secret condition's symbol and names it by its old id (one its `replaces`
  // lists) reaches no player, by a read or the update's line, and so carries no id to a player; the GM's line names it.
  it('a symbol-only patch naming a secret condition by its old id reaches no player; the GM’s line names it', async () => {
    for (const { who, person } of players()) {
      const entries = must(await person.db.from('library_entries').select('pack_entry_id, data').eq('pack_id', packId));
      const library = must(await person.db.rpc('campaign_library', { campaign: campaignId }));
      const lines = must(await person.db.from('events').select('before, after').eq('campaign_id', campaignId).gt('seq', seen));
      expect(JSON.stringify({ entries, library, lines }), who).not.toContain('bog-cold');
      expect(JSON.stringify({ entries, library, lines }), who).not.toContain('bog-chill');
    }
    const gmLines = must(await world.gm.db.from('events').select('after').eq('campaign_id', campaignId).eq('type', 'library.update').gt('seq', seen));
    expect(JSON.stringify(gmLines)).toContain('condition bog-cold');
  });

  // Purpose: an id a condition still has is that condition, never one whose `replaces` lists it, so a patch on the
  // plain Reed itch stays the players'.
  it('a patch naming an id a plain condition still has stays the players’, though a secret condition’s replaces lists it', async () => {
    for (const { who, person } of players()) expect((await playersPatches(person)).some((p) => p.includes('"reed-itch"')), who).toBe(true);
  });

  // Purpose (local review 2 of PR 1062, Important 1; as the rest rule, driver's rule 12 Dec: a GM-only fact never
  // reaches a player): an old id two secret conditions both claim could name either secret, so a patch naming it is the
  // GM's, and no player reads it.
  it('a patch naming an old id two secret conditions both claim is the GM’s, and no player reads it', async () => {
    for (const { who, person } of players()) expect((await playersPatches(person)).some((p) => p.includes('"marsh-ague"')), who).toBe(false);
  });

  const pushOnBy = (id: string, name: string) =>
    as(world.gm, pushOn, { target: { campaignId, characters: [ash], secret: false }, status: { name, condition: { ...asCondition(SOAKED), id, name }, timer: null, secret: false } });
  const named = async (name: string) => must(await world.admin.from('character_statuses').select('id').eq('campaign_id', campaignId).eq('name', name));

  // Purpose (driver's rule, 12 Dec: a GM-only fact never reaches a player): Push on naming an old id two secret
  // conditions both claim is refused, and nothing is put on; by name is only for an id nothing in the setting claims.
  it('a Push on naming an old id two secret conditions both claim is refused, and nothing is put on', async () => {
    expect((await pushOnBy('marsh-ague', 'Marsh ague')).ok).toBe(false);
    expect(await named('Marsh ague')).toEqual([]);
  });

  // Purpose (as above): an old id one secret and one plain condition both claim is refused too, and nothing is put on.
  it('a Push on naming an old id a secret and a plain condition both claim is refused, and nothing is put on', async () => {
    // Reed wrack, a plain condition, now claims Bog chill's old id too.
    const REED_WRACK = { id: 'reed-wrack', name: 'Reed wrack', replaces: ['bog-cold'] };
    const conditions = [
      { ...FEN_LURE, notes: 'Must follow the marsh lights until dawn' },
      NAMELESS,
      { ...SOAKED, notes: 'Wet to the bone' },
      { ...BOG_CHILL, replaces: ['bog-cold', 'reed-itch', 'marsh-ague'] },
      REED_ITCH,
      FEN_SHADE,
      REED_WRACK,
    ];
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packFile('6', conditions, PATCHES) }));
    expect((await pushOnBy('bog-cold', 'Bog cold')).ok).toBe(false);
    expect(await named('Bog cold')).toEqual([]);
  });
});

describe('a patch by a secret condition’s old id stays the GM’s in every campaign (local review 2 of PR 1062, Important 1)', () => {
  /** A pack of its own, named apart (packFile names every pack "Fenreach Afflictions"). */
  const packNamed = (name: string, conditions: Record<string, unknown>[], patches: Record<string, unknown>[] = []) => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version: '1' }, conditions, ...(patches.length > 0 ? { patches } : {}) }));
    if (!read.ok) throw new Error(read.message);
    return read.pack;
  };
  let secretPack = '';
  let plainPack = '';
  const campaigns: string[] = [];
  const newCampaign = async (name: string, player: Person) => {
    const id = must(await world.admin.from('campaigns').insert({ name, created_by: world.gm.id }).select().single()).id as string;
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: id, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: id, user_id: player.id, base_role: 'player' },
        ])
        .select(),
    );
    campaigns.push(id);
    return id;
  };

  beforeAll(async () => {
    // The secret pack: Bog chill (once Bog cold) and a symbol-only patch written against the old id.
    secretPack = await ok(
      as(world.gm, importPack, { pack: packNamed('Saltmarsh Chills', [BOG_CHILL], [{ id: 'chill-mark', match: { kind: 'condition', ids: ['bog-cold'] }, change: { icon: '❄' } }]) }),
    );
    // A plain pack that still holds a condition with the old id.
    plainPack = await ok(as(world.gm, importPack, { pack: packNamed('Saltmarsh Weather', [{ id: 'bog-cold', name: 'Bog cold' }]) }));
    // The first campaign holds both packs; the second, the secret pack alone.
    const first = await newCampaign('The Saltmarsh Wharf', world.latecomer);
    const second = await newCampaign('The Saltmarsh Ferry', world.newcomer);
    await ok(as(world.gm, attachPack, { campaignId: first, packId: secretPack }));
    await ok(as(world.gm, attachPack, { campaignId: first, packId: plainPack }));
    await ok(as(world.gm, attachPack, { campaignId: second, packId: secretPack }));
  }, 120_000);

  afterAll(async () => {
    for (const id of [secretPack, plainPack]) if (id) await world.admin.from('packs').delete().eq('id', id);
    for (const id of campaigns) await world.admin.from('campaigns').delete().eq('id', id);
  }, 60_000);

  // Purpose: a plain condition holding the old id in another campaign's pack doesn't clear the secret, so the player
  // of a campaign with the secret pack alone never reads the patch, or the old id it names.
  it('the second campaign’s player reads no patch naming the old id, though the first campaign holds a plain Bog cold', async () => {
    const patches = must(await world.newcomer.db.from('library_entries').select('data').eq('pack_id', secretPack).eq('kind', 'patch'));
    expect(JSON.stringify(patches)).not.toContain('bog-cold');
  });

  // Purpose (local review 3 of PR 1062, nit): the read above is no empty read: the GM reads the patch.
  it('the GM reads the patch naming the old id', async () => {
    const patches = must(await world.gm.db.from('library_entries').select('data').eq('pack_id', secretPack).eq('kind', 'patch'));
    expect(JSON.stringify(patches)).toContain('bog-cold');
  });

  // Purpose: tested pack by pack, a plain Bog cold in another pack of the same campaign doesn't clear the secret either,
  // so the first campaign's player doesn't read the patch (the cost: that player misses a patch that may be plain).
  it('the first campaign’s player reads no patch naming the old id either', async () => {
    const patches = must(await world.latecomer.db.from('library_entries').select('data').eq('pack_id', secretPack).eq('kind', 'patch'));
    expect(JSON.stringify(patches)).not.toContain('bog-cold');
  });
});

describe('a secret condition’s old ids are read from the whole entry, trimmed (local review 3 of PR 1062, Important 1)', () => {
  /** Bog mist keeps its `replaces` apart (its gmOnly list names it); Reed haunt lists its old id with spaces round it. */
  const BOG_MIST = { id: 'bog-mist', name: 'Bog mist', appearsAs: 'Damp', replaces: ['grey-mist'], gmOnly: ['name', 'replaces'] };
  const REED_HAUNT = { id: 'reed-haunt', name: 'Reed haunt', appearsAs: 'Wary', replaces: [' reed-ghost '], gmOnly: ['name'] };
  const PATCHES = [
    { id: 'mist-mark', match: { kind: 'condition', ids: ['grey-mist'] }, change: { icon: '☁' } },
    { id: 'ghost-mark', match: { kind: 'condition', ids: ['reed-ghost'] }, change: { icon: '☼' } },
  ];
  /** Old ids two secret conditions claim: "grey-haze" in a `replaces` kept apart, "reed-wraith" with spaces round it. */
  const AMBIGUOUS = [
    { id: 'grey-veil', name: 'Grey veil', appearsAs: 'Hazy', replaces: ['grey-haze'], gmOnly: ['name', 'replaces'] },
    { id: 'grey-shroud', name: 'Grey shroud', appearsAs: 'Hazy', replaces: ['grey-haze'], gmOnly: ['name', 'replaces'] },
    { id: 'reed-moan', name: 'Reed moan', appearsAs: 'Restive', replaces: [' reed-wraith '], gmOnly: ['name'] },
    { id: 'reed-sigh', name: 'Reed sigh', appearsAs: 'Restive', replaces: [' reed-wraith'], gmOnly: ['name'] },
  ];
  /**
   * Old ids padded with blanks other than a space, which the app's .trim() takes (local review 4 of PR 1062): one
   * claimant each with a tab and a no-break space, and two claimants each, for the rest's check.
   */
  const TIDE_MIST = { id: 'tide-mist', name: 'Tide mist', appearsAs: 'Clammy', replaces: ['\tsea-mist\t'], gmOnly: ['name'] };
  const SALT_HAUNT = { id: 'salt-haunt', name: 'Salt haunt', appearsAs: 'Chilled', replaces: ['\u00a0salt-ghost\u00a0'], gmOnly: ['name'] };
  const BLANK_PADDED = [
    TIDE_MIST,
    SALT_HAUNT,
    { id: 'dune-moan', name: 'Dune moan', appearsAs: 'Gritty', replaces: ['\tdune-wraith'], gmOnly: ['name'] },
    { id: 'dune-sigh', name: 'Dune sigh', appearsAs: 'Gritty', replaces: ['dune-wraith\t'], gmOnly: ['name'] },
    { id: 'marsh-wail', name: 'Marsh wail', appearsAs: 'Shaken', replaces: ['\u00a0marsh-keen'], gmOnly: ['name'] },
    { id: 'marsh-howl', name: 'Marsh howl', appearsAs: 'Shaken', replaces: ['marsh-keen\u00a0'], gmOnly: ['name'] },
    // A `replaces` that is no list, and one listing a number and blanks: neither claims anything.
    { id: 'odd-fog', name: 'Odd fog', appearsAs: 'Foggy', replaces: 'fog-old', gmOnly: ['name'] },
    { id: 'count-fog', name: 'Count fog', appearsAs: 'Foggy', replaces: [7, '  ', ''], gmOnly: ['name'] },
  ];
  const BLANK_PATCHES = [
    { id: 'sea-mark', match: { kind: 'condition', ids: ['sea-mist'] }, change: { icon: '≈' } },
    { id: 'salt-mark', match: { kind: 'condition', ids: ['salt-ghost'] }, change: { icon: '◇' } },
    // The patch's own id padded with a no-break space, naming Bog mist by its current id.
    { id: 'bog-mark', match: { kind: 'condition', ids: ['\u00a0bog-mist'] }, change: { icon: '◆' } },
    { id: 'fog-mark', match: { kind: 'condition', ids: ['fog-old'] }, change: { icon: '○' } },
    { id: 'seven-mark', match: { kind: 'condition', ids: ['7'] }, change: { icon: '●' } },
  ];
  let murkPack = '';
  let mereId = '';
  let moss: CharacterRef;
  const patchesOf = async (person: Person) => JSON.stringify(must(await person.db.from('library_entries').select('data').eq('pack_id', murkPack).eq('kind', 'patch')));
  const putOnBy = (oldId: string, condition: Record<string, unknown>) =>
    as(world.gm, addStatus, { target: { campaignId: mereId, characters: [moss], secret: false }, status: { name: String(condition.name), condition: { ...asCondition(condition), id: oldId }, timer: null, secret: false } });

  beforeAll(async () => {
    const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Saltmarsh Murk', version: '1' }, conditions: [BOG_MIST, REED_HAUNT, ...AMBIGUOUS, ...BLANK_PADDED], patches: [...PATCHES, ...BLANK_PATCHES] }));
    if (!read.ok) throw new Error(read.message);
    murkPack = await ok(as(world.gm, importPack, { pack: read.pack }));
    mereId = must(await world.admin.from('campaigns').insert({ name: 'The Saltmarsh Mere', created_by: world.gm.id }).select().single()).id as string;
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: mereId, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: mereId, user_id: world.playerA.id, base_role: 'player' },
        ])
        .select(),
    );
    const row = must(
      await world.admin
        .from('actors')
        .insert({ campaign_id: mereId, kind: 'pc', name: 'Moss', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1 })
        .select()
        .single(),
    );
    moss = toCharacterRef(row as Parameters<typeof toCharacterRef>[0]);
    await ok(as(world.gm, attachPack, { campaignId: mereId, packId: murkPack }));
    await ok(as(world.gm, startExpedition, { campaignId: mereId, mode: 'dungeon' }));
  }, 120_000);

  afterAll(async () => {
    if (murkPack) await world.admin.from('packs').delete().eq('id', murkPack);
    if (mereId) await world.admin.from('campaigns').delete().eq('id', mereId);
  }, 60_000);

  // Purpose: the reads below are no empty reads: the GM reads both patches.
  it('the GM reads both patches', async () => {
    const patches = await patchesOf(world.gm);
    expect(patches).toContain('grey-mist');
    expect(patches).toContain('reed-ghost');
  });

  // Purpose (A): a patch naming a secret condition by an old id its gmOnly list keeps apart still reaches it, so no
  // player reads the patch.
  it('no player reads a patch naming an old id the secret condition keeps apart', async () => {
    expect(await patchesOf(world.playerA)).not.toContain('grey-mist');
  });

  // Purpose (B): an old id written with spaces round it is the same old id, as the app reads it (replaces.ts trims
  // each), so no player reads a patch naming it.
  it('no player reads a patch naming an old id the secret condition lists with spaces round it', async () => {
    expect(await patchesOf(world.playerA)).not.toContain('reed-ghost');
  });

  // Purpose (private.condition_whole_in, one reading): a status put on by an old id the secret condition keeps apart is
  // put on as the secret it is, never refused.
  it('a status by an old id the secret condition keeps apart is put on as the secret it is', async () => {
    const [made] = await ok(putOnBy('grey-mist', BOG_MIST));
    expect(made).toMatchObject({ name: 'Damp', conditionId: null });
    expect(await truthOf(made!.id)).toMatchObject({ condition_id: 'bog-mist', name: 'Bog mist', players_name: 'Damp' });
  });

  // Purpose (as above): a status put on by an old id listed with spaces round it is put on as the secret it is.
  it('a status by an old id listed with spaces round it is put on as the secret it is', async () => {
    const [made] = await ok(putOnBy('reed-ghost', REED_HAUNT));
    expect(made).toMatchObject({ name: 'Wary', conditionId: null });
    expect(await truthOf(made!.id)).toMatchObject({ condition_id: 'reed-haunt', name: 'Reed haunt', players_name: 'Wary' });
  });

  const pushOnBy = (id: string, name: string) =>
    as(world.gm, pushOn, { target: { campaignId: mereId, characters: [moss], secret: false }, status: { name, condition: { ...asCondition(SOAKED), id, name }, timer: null, secret: false } });
  /** The rest's refusal of an old id more than one condition claims (…_kpg_rest_by_name.sql). */
  const MORE_THAN_ONE = /^More than one condition in this campaign's setting rules answers to that one\./;
  const namedHere = async (name: string) => must(await world.admin.from('character_statuses').select('id').eq('campaign_id', mereId).eq('name', name));

  // Purpose (driver's ruling, round 4: a GM-only fact never reaches a player): an old id two secret conditions claim
  // only in the `replaces` their gmOnly lists keep apart is still a claim, so a Push on naming it is refused, and
  // nothing is put on (never put on by its name).
  it('a Push on naming an old id two secret conditions claim in a replaces kept apart is refused, and nothing is put on', async () => {
    expect(await pushOnBy('grey-haze', 'Grey haze')).toMatchObject({ ok: false, message: expect.stringMatching(MORE_THAN_ONE) });
    expect(await namedHere('Grey haze')).toEqual([]);
  });

  // Purpose (as above): an old id two secret conditions list with spaces round it is still a claim, so a Push on naming
  // it is refused, and nothing is put on.
  it('a Push on naming an old id two secret conditions list with spaces round it is refused, and nothing is put on', async () => {
    expect(await pushOnBy('reed-wraith', 'Reed wraith')).toMatchObject({ ok: false, message: expect.stringMatching(MORE_THAN_ONE) });
    expect(await namedHere('Reed wraith')).toEqual([]);
  });

  // Purpose (local review 4 of PR 1062, Important 1): an old id padded with a tab is the same old id, as the app's .trim()
  // reads it, so no player reads a patch naming it.
  it('no player reads a patch naming an old id the secret condition lists with tabs round it', async () => {
    expect(await patchesOf(world.playerA)).not.toContain('sea-mist');
  });

  // Purpose (as above): an old id padded with a no-break space is the same old id, so no player reads a patch naming it.
  it('no player reads a patch naming an old id the secret condition lists with no-break spaces round it', async () => {
    expect(await patchesOf(world.playerA)).not.toContain('salt-ghost');
  });

  // Purpose (private.patch_ids, as the app's .trim()): a patch whose own id is padded with a no-break space still names
  // the secret condition by its current id, so no player reads it.
  it('no player reads a patch naming a secret condition by its current id padded with a no-break space', async () => {
    expect(await patchesOf(world.playerA)).not.toContain('bog-mist');
  });

  // Purpose: the reads above are no empty reads: the GM reads the three patches.
  it('the GM reads the patches naming the blank-padded ids', async () => {
    const patches = await patchesOf(world.gm);
    for (const id of ['sea-mist', 'salt-ghost', 'bog-mist']) expect(patches).toContain(id);
  });

  // Purpose: a `replaces` that is no list, or lists only a number and blanks, claims nothing, so a patch naming such an
  // id reaches no secret condition; one naming an id a real list claims does (asked of the database's own function, as
  // no player reads any of the three).
  it('a replaces that is no list, or lists a number and blanks, claims nothing: the patches naming them reach no secret condition', () => {
    const reaches = JSON.parse(
      runSql(
        sqlTarget(),
        `select pack_entry_id as patch, private.patch_hides_target_field(pack_id, data) as reaches from public.library_entries
          where pack_id = '${murkPack}' and pack_entry_id in ('fog-mark', 'seven-mark', 'sea-mark') order by pack_entry_id`,
      ),
    ) as { patch: string; reaches: boolean }[];
    expect(reaches).toEqual([
      { patch: 'fog-mark', reaches: false },
      { patch: 'sea-mark', reaches: true },
      { patch: 'seven-mark', reaches: false },
    ]);
  });

  // Purpose (review of PR 1629, E1): a patch naming an id no entry has is the GM's, as nothing tells an entry that never
  // was from a secret one since deleted.
  it('no player reads a patch naming an id no condition has; the GM reads it', async () => {
    const [player, gm] = [await patchesOf(world.playerA), await patchesOf(world.gm)];
    for (const id of ['"fog-old"', '"7"']) {
      expect(player).not.toContain(id);
      expect(gm).toContain(id);
    }
  });

  // Purpose (private.condition_whole_in): a status put on by an old id padded with a tab is put on as the secret it is.
  it('a status by an old id listed with tabs round it is put on as the secret it is', async () => {
    const [made] = await ok(putOnBy('sea-mist', TIDE_MIST));
    expect(made).toMatchObject({ name: 'Clammy', conditionId: null });
    expect(await truthOf(made!.id)).toMatchObject({ condition_id: 'tide-mist', name: 'Tide mist', players_name: 'Clammy' });
  });

  // Purpose (as above): a status put on by an old id padded with a no-break space is put on as the secret it is.
  it('a status by an old id listed with no-break spaces round it is put on as the secret it is', async () => {
    const [made] = await ok(putOnBy('salt-ghost', SALT_HAUNT));
    expect(made).toMatchObject({ name: 'Chilled', conditionId: null });
    expect(await truthOf(made!.id)).toMatchObject({ condition_id: 'salt-haunt', name: 'Salt haunt', players_name: 'Chilled' });
  });

  // Purpose (the rest's check): an old id two conditions list with a tab is still a claim, so a Push on naming it is
  // refused, and nothing is put on.
  it('a Push on naming an old id two conditions list with a tab is refused, and nothing is put on', async () => {
    expect(await pushOnBy('dune-wraith', 'Dune wraith')).toMatchObject({ ok: false, message: expect.stringMatching(MORE_THAN_ONE) });
    expect(await namedHere('Dune wraith')).toEqual([]);
  });

  // Purpose (as above): an old id two conditions list with a no-break space is still a claim: refused, nothing put on.
  it('a Push on naming an old id two conditions list with a no-break space is refused, and nothing is put on', async () => {
    expect(await pushOnBy('marsh-keen', 'Marsh keen')).toMatchObject({ ok: false, message: expect.stringMatching(MORE_THAN_ONE) });
    expect(await namedHere('Marsh keen')).toEqual([]);
  });
});
