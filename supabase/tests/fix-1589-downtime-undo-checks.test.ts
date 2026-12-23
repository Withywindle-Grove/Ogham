// #1589 (hard rule 5; the whole-app audit, rows 46 and 47): secret check results and the Undo of Downtime
// (supabase/migrations/20261225030000_fix_1589_downtime_undo_checks.sql). TEST project or a local database only;
// invented content.
//
// Purposes, one sentence each:
//   - Undo of End expedition is refused once Downtime has started, and a secret check of the expedition that goes on
//     after both Undos stays closed.
//   - Undo of End downtime is refused while an expedition is under way, and opens no secret result.
//   - Undo of a Start expedition that ended Downtime still works.
//   - Undo of End expedition with no Downtime since still works.
//   - Undo of Start downtime closes the results it opened, their log lines and the notes on them; an Undo of that Undo
//     opens them again, and a third Undo closes them again.
//   - Undo of Start downtime leaves open what something else opened: the GM's hand, an earlier Downtime that stands, an
//     open check, and a result recorded in the Downtime itself.
//   - Undo of a Start expedition that ended Downtime opens no secret check recorded in that expedition: it waits, with its
//     lines and notes, for the next Start downtime, and the Undo of that one closes it again.
//   - Undo of End downtime opens no secret check recorded since, and leaves open what that Downtime had opened.
//   - A secret check undone before Start downtime stays closed at that Downtime, with its log lines and a note on them.
//   - A secret check undone before Start downtime and put back after it stays closed until the next Downtime.
//   - Such a check stays closed at an Undo that goes back into that same Downtime, with its log lines and the note on them.
//   - Such a check, opened by the next Downtime, closes again when that next one is undone, though the first one stands.
//   - A result opened by a Downtime, undone, and put back after that Downtime was undone comes back closed.
//   - A result that was open and then undone keeps its log lines for the players, as before.
//   - The two functions the log's read rule asks for each line kept for Downtime are planned once (plpgsql).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { addNote } from '../../src/core/notes.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { endDowntime, endExpedition, startDowntime, startExpedition } from '../../src/modules/expedition/play.ts';
import { recordCheck, revealCheck } from '../../src/modules/expedition/reminderPlay.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const CHANGED_SINCE = "That's changed since. Undo the later change first.";

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
async function ok<T>(result: Promise<{ ok: true; value: T } | { ok: false; message: string }>): Promise<T> {
  const done = await result;
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

/** A fresh campaign in Adventure, with no expedition: the world's GM and Player A. */
async function freshTable() {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Drowned Bell Stair', created_by: world.gm.id, mode: 'adventure' }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
      ])
      .select(),
  );
  return campaign.id as string;
}

const setOut = (campaignId: string) => ok(as(world.gm, startExpedition, { campaignId, mode: 'dungeon' }));
const end = (campaignId: string, expedition: Awaited<ReturnType<typeof setOut>>) => ok(as(world.gm, endExpedition, { campaignId, expedition }));
const downtime = (campaignId: string) => ok(as(world.gm, startDowntime, { campaignId, refills: {} }));
const backToAdventure = (campaignId: string) => ok(as(world.gm, endDowntime, { campaignId }));
const check = (campaignId: string, name: string, secret = true) =>
  ok(as(world.gm, recordCheck, { campaignId, record: { checkKey: 'gm:listen', name, source: 'gm' as const, outcome: 'miss' as const, modifiers: [], secret } }));

/** The newest log line on a table's rows (or on one row): what the log's Undo takes back. */
async function newestLine(campaignId: string, table: string, row?: string): Promise<string> {
  const lines = world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', table);
  return must(await (row ? lines.eq('target_id', row) : lines).order('seq', { ascending: false }).limit(1))[0]!.id as string;
}
const undoLine = (campaignId: string, eventId: string) => as(world.gm, undoChange, { campaignId, eventId, authorUserId: world.gm.id });
/** Undoes the newest change to the campaign itself: Start downtime, End downtime, or an Undo of one. */
const undoMode = async (campaignId: string) => ok(undoLine(campaignId, await newestLine(campaignId, 'campaigns')));
/** Undoes the newest change to one check result: its recording, or an Undo of it. */
const undoCheck = async (campaignId: string, result: { id: string }) => ok(undoLine(campaignId, await newestLine(campaignId, 'check_results', result.id)));
const noteOn = (campaignId: string, line: string, text: string) => ok(as(world.gm, addNote, { campaignId, text, annotatesEventId: line }));
const modeOf = async (campaignId: string) => must(await world.admin.from('campaigns').select('mode').eq('id', campaignId).single()).mode as string;

/** What Player A reads, through their own client: the results, the results' log lines, the notes and the notes' log lines. */
async function playerReads(campaignId: string) {
  const db = world.playerA.db;
  const lines = async (table: string) => must(await db.from('events').select('id').eq('campaign_id', campaignId).eq('target_table', table)).length;
  return {
    results: must(await db.from('check_results').select('name').eq('campaign_id', campaignId).order('name')).map((r) => r.name as string),
    resultLines: await lines('check_results'),
    notes: must(await db.from('notes').select('text').eq('campaign_id', campaignId).order('text')).map((n) => n.text as string),
    noteLines: await lines('notes'),
  };
}
const NOTHING = { results: [], resultLines: 0, notes: [], noteLines: 0 };

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('no Undo leaves an expedition under way in Downtime (row 46)', () => {
  it('Undo of End expedition is refused once Downtime has started; after both Undos, a new secret check stays closed', async () => {
    const campaignId = await freshTable();
    const expedition = await setOut(campaignId);
    await end(campaignId, expedition);
    const ended = await newestLine(campaignId, 'expeditions');
    await downtime(campaignId);

    expect(await undoLine(campaignId, ended)).toMatchObject({ ok: false, message: CHANGED_SINCE });
    expect(must(await world.admin.from('expeditions').select('ended_at').eq('id', expedition.id).single()).ended_at).not.toBeNull();
    expect(await modeOf(campaignId)).toBe('downtime');

    // The later change first, as the words say: then the expedition is under way again, in Adventure.
    await undoMode(campaignId);
    await ok(undoLine(campaignId, ended));
    expect(must(await world.admin.from('expeditions').select('ended_at').eq('id', expedition.id).single()).ended_at).toBeNull();
    await check(campaignId, 'Listen at the bell');
    expect(await playerReads(campaignId)).toEqual(NOTHING);
  });

  it('Undo of End downtime is refused while an expedition is under way, and opens no secret result', async () => {
    const campaignId = await freshTable();
    await downtime(campaignId);
    await backToAdventure(campaignId);
    const ended = await newestLine(campaignId, 'campaigns');
    await setOut(campaignId);
    const listen = await check(campaignId, 'Listen at the bell');
    await noteOn(campaignId, await newestLine(campaignId, 'check_results', listen.id), 'The bell wardens heard them.');

    expect(await undoLine(campaignId, ended)).toMatchObject({ ok: false, message: CHANGED_SINCE });
    expect(await modeOf(campaignId)).toBe('adventure');
    expect(await playerReads(campaignId)).toEqual(NOTHING);
  });

  it('Undo of a Start expedition that ended Downtime still works', async () => {
    const campaignId = await freshTable();
    await downtime(campaignId);
    const expedition = await setOut(campaignId);
    expect(await modeOf(campaignId)).toBe('adventure');
    await ok(undoLine(campaignId, await newestLine(campaignId, 'expeditions', expedition.id)));
    expect(await modeOf(campaignId)).toBe('downtime');
    expect(must(await world.admin.from('expeditions').select('undone').eq('id', expedition.id).single())).toEqual({ undone: true });
  });

  it('Undo of End expedition with no Downtime since still works', async () => {
    const campaignId = await freshTable();
    const expedition = await setOut(campaignId);
    await end(campaignId, expedition);
    await ok(undoLine(campaignId, await newestLine(campaignId, 'expeditions')));
    expect(must(await world.admin.from('expeditions').select('ended_at').eq('id', expedition.id).single()).ended_at).toBeNull();
    expect(await modeOf(campaignId)).toBe('adventure');
  });
});

describe('Undo of Start downtime closes what it opened (row 46)', () => {
  it('the results, their log lines and the notes on them close; an Undo of that Undo opens them again, and a third closes them', async () => {
    const campaignId = await freshTable();
    const listen = await check(campaignId, 'Listen at the bell');
    const line = await newestLine(campaignId, 'check_results', listen.id);
    await noteOn(campaignId, line, 'The bell wardens heard them.');
    await downtime(campaignId);
    // A note written while the line is open is stored as everyone's at once, its own log line too.
    await noteOn(campaignId, line, 'They were counting the strokes.');
    const all = { results: ['Listen at the bell'], resultLines: 1, notes: ['The bell wardens heard them.', 'They were counting the strokes.'], noteLines: 2 };
    expect(await playerReads(campaignId)).toEqual(all);

    await undoMode(campaignId);
    expect(await modeOf(campaignId)).toBe('adventure');
    expect(await playerReads(campaignId)).toEqual(NOTHING);

    await undoMode(campaignId);
    expect(await modeOf(campaignId)).toBe('downtime');
    expect(await playerReads(campaignId)).toEqual(all);

    await undoMode(campaignId);
    expect(await modeOf(campaignId)).toBe('adventure');
    expect(await playerReads(campaignId)).toEqual(NOTHING);
  });

  it('what the GM showed by hand, an earlier Downtime opened, was open, or was recorded in the Downtime stays open', async () => {
    const campaignId = await freshTable();
    await check(campaignId, 'Earlier Downtime');
    await downtime(campaignId);
    await backToAdventure(campaignId);
    const byHand = await check(campaignId, 'Shown by hand');
    await ok(as(world.gm, revealCheck, { campaignId, result: byHand }));
    await check(campaignId, 'Open check', false);
    await check(campaignId, 'Opened by this Downtime');
    await downtime(campaignId);
    await check(campaignId, 'Recorded in Downtime');
    expect((await playerReads(campaignId)).results).toHaveLength(5);

    await undoMode(campaignId);
    const reads = await playerReads(campaignId);
    expect(reads.results).toEqual(['Earlier Downtime', 'Open check', 'Recorded in Downtime', 'Shown by hand']);
    // One line each, and the line of the GM's reveal.
    expect(reads.resultLines).toBe(5);
  });
});

describe('an Undo that goes back into Downtime opens nothing new (Francis, 23 Dec 2026: "Keep them closed")', () => {
  it('Undo of a Start expedition: a check recorded in it stays closed until the next Start downtime, whose own Undo closes it again', async () => {
    const campaignId = await freshTable();
    await check(campaignId, 'Before Downtime');
    await downtime(campaignId);
    const expedition = await setOut(campaignId);
    const listen = await check(campaignId, 'Listen at the bell');
    await noteOn(campaignId, await newestLine(campaignId, 'check_results', listen.id), 'The bell wardens heard them.');
    const before = { ...NOTHING, results: ['Before Downtime'], resultLines: 1 };
    expect(await playerReads(campaignId)).toEqual(before);

    await ok(undoLine(campaignId, await newestLine(campaignId, 'expeditions', expedition.id)));
    expect(await modeOf(campaignId)).toBe('downtime');
    expect(await playerReads(campaignId)).toEqual(before);

    await backToAdventure(campaignId);
    await downtime(campaignId);
    expect(await playerReads(campaignId)).toEqual({ results: ['Before Downtime', 'Listen at the bell'], resultLines: 2, notes: ['The bell wardens heard them.'], noteLines: 1 });
    await undoMode(campaignId);
    expect(await playerReads(campaignId)).toEqual(before);
  });

  it('Undo of End downtime: a check recorded since stays closed, and what that Downtime had opened stays open', async () => {
    const campaignId = await freshTable();
    await check(campaignId, 'Before Downtime');
    await downtime(campaignId);
    await backToAdventure(campaignId);
    await check(campaignId, 'Listen at the bell');
    await undoMode(campaignId);
    expect(await modeOf(campaignId)).toBe('downtime');
    expect(await playerReads(campaignId)).toEqual({ ...NOTHING, results: ['Before Downtime'], resultLines: 1 });
  });
});

describe('a secret check the GM undid (row 47)', () => {
  it('undone before Start downtime, it stays closed at that Downtime, with its log lines and a note on them', async () => {
    const campaignId = await freshTable();
    const wrong = await check(campaignId, 'Listen at the wrong door');
    await noteOn(campaignId, await newestLine(campaignId, 'check_results', wrong.id), 'There is nobody behind it.');
    await undoCheck(campaignId, wrong);
    await check(campaignId, 'Listen at the bell');
    await downtime(campaignId);
    expect(await playerReads(campaignId)).toEqual({ ...NOTHING, results: ['Listen at the bell'], resultLines: 1 });
  });

  it('undone before Start downtime and put back after it, it stays closed until the next Downtime', async () => {
    const campaignId = await freshTable();
    const listen = await check(campaignId, 'Listen at the bell');
    await undoCheck(campaignId, listen);
    await downtime(campaignId);
    await undoCheck(campaignId, listen);
    expect(must(await world.admin.from('check_results').select('undone').eq('id', listen.id).single())).toEqual({ undone: false });
    expect(await playerReads(campaignId)).toEqual(NOTHING);

    await backToAdventure(campaignId);
    await downtime(campaignId);
    // Its recording, the Undo and the Undo of that.
    expect(await playerReads(campaignId)).toEqual({ ...NOTHING, results: ['Listen at the bell'], resultLines: 3 });
  });

  it('undone before Start downtime and put back after it, no Undo back into that Downtime opens it', async () => {
    const campaignId = await freshTable();
    const listen = await check(campaignId, 'Listen at the bell');
    await noteOn(campaignId, await newestLine(campaignId, 'check_results', listen.id), 'The bell wardens heard them.');
    await undoCheck(campaignId, listen);
    await check(campaignId, 'Before Downtime');
    await downtime(campaignId);
    await undoCheck(campaignId, listen);
    const before = { ...NOTHING, results: ['Before Downtime'], resultLines: 1 };
    expect(await playerReads(campaignId)).toEqual(before);

    // The Undo of Start downtime, and the Undo of that.
    await undoMode(campaignId);
    await undoMode(campaignId);
    expect(await modeOf(campaignId)).toBe('downtime');
    expect(await playerReads(campaignId)).toEqual(before);

    // The Undo of End downtime.
    await backToAdventure(campaignId);
    await undoMode(campaignId);
    expect(await modeOf(campaignId)).toBe('downtime');
    expect(await playerReads(campaignId)).toEqual(before);
  });

  it('put back after one Downtime and opened by the next, it closes again when that next one is undone', async () => {
    const campaignId = await freshTable();
    const listen = await check(campaignId, 'Listen at the bell');
    await undoCheck(campaignId, listen);
    await downtime(campaignId);
    await undoCheck(campaignId, listen);
    await backToAdventure(campaignId);
    await downtime(campaignId);
    expect((await playerReads(campaignId)).results).toEqual(['Listen at the bell']);

    await undoMode(campaignId);
    expect(await modeOf(campaignId)).toBe('adventure');
    expect(await playerReads(campaignId)).toEqual(NOTHING);
    await undoMode(campaignId);
    expect((await playerReads(campaignId)).results).toEqual(['Listen at the bell']);
  });

  it('opened by a Downtime and undone, it comes back closed once that Downtime was undone', async () => {
    const campaignId = await freshTable();
    const listen = await check(campaignId, 'Listen at the bell');
    await downtime(campaignId);
    await undoCheck(campaignId, listen);
    await undoMode(campaignId);
    expect(await playerReads(campaignId)).toEqual(NOTHING);
    await undoCheck(campaignId, listen);
    expect(must(await world.admin.from('check_results').select('undone').eq('id', listen.id).single())).toEqual({ undone: false });
    expect(await playerReads(campaignId)).toEqual(NOTHING);
  });

  it('opened by a Downtime that stands and then undone, its log lines stay with the players, as before', async () => {
    const campaignId = await freshTable();
    const listen = await check(campaignId, 'Listen at the bell');
    await downtime(campaignId);
    await undoCheck(campaignId, listen);
    const reads = await playerReads(campaignId);
    expect(reads.results).toEqual([]);
    expect(reads.resultLines).toBeGreaterThanOrEqual(1);
  });
});

describe('the read rule of the log stays cheap (#1726)', () => {
  it('private.revealed_by_downtime and private.downtime_since are planned once (plpgsql)', () => {
    const found = JSON.parse(
      runSql(sqlTarget(), "select p.proname as name, l.lanname as language from pg_proc p join pg_language l on l.oid = p.prolang where p.pronamespace = 'private'::regnamespace and p.proname in ('revealed_by_downtime', 'downtime_since') order by p.proname"),
    ) as { name: string; language: string }[];
    expect(found).toEqual([
      { name: 'downtime_since', language: 'plpgsql' },
      { name: 'revealed_by_downtime', language: 'plpgsql' },
    ]);
  });
});
