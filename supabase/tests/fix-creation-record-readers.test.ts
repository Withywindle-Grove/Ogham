// Hard rule 5: the coin and the shopping of a character's creation are its player's and the GM's. Migration
// *_fix_creation_record_readers.sql. TEST project or a local database only; invented names.
//
// Purposes, one sentence each:
//   R1 Once a character is approved, another player reads none of these parts: not in the row, not in a log line of a
//      later change, not in a copy; the scores and the picks they still read, and the coin is in the purse.
//   R2 Sent back, its player and the GM read the whole record again; approved again, it is closed again and paid once.
//   R3 The Undo of the approval brings the whole record back, and the Undo of that Undo closes it and pays again.
//   R4 A character that joins at once, by its player's own send, is paid and closed too.
//   R5 A character that is made approved keeps its parts apart from the first moment, and gets them back when sent back.
//   R6 The moves write no log line, and every other change of the record is logged and guarded as before.
//   R7 A deleted character leaves nothing behind.
//   R8 A player who was removed reads nothing; the GM who sends the character back reads the whole record, and so does its
//      player after the Undo of the removal.
//   R9 No role of the app may read the kept parts, or call the functions that make them.
//   R10 The part for old rows: the parts of the rows and of the old log lines move, a line keeps its readers, its time and
//      its Undo, no log line is written, a retired campaign is reached, and a second run changes nothing.
//   R11 The way back in the file's header puts the rows and the lines back as they were.
//   R12 A pick finished after the approval adds its coin to the kept parts, beside the coin of the others.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { removePlayer } from '../../src/core/campaignCommands.ts';
import { loadCharacterCopy } from '../../src/core/characterCopy.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { deleteCharacter, resubmitCharacter, reviewCharacter, sendCharacter, toCharacterRef } from '../../src/modules/characters/commands.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const [MIGRATION = ''] = Object.values(import.meta.glob<string>('../migrations/*_fix_creation_record_readers.sql', { query: '?raw', import: 'default', eager: true }));
const MOVE = /^do \$move\$[\s\S]*?^\$move\$;/m.exec(MIGRATION)?.[0] ?? '';
const BACK = (/^-- {3}do \$back\$[\s\S]*?end \$back\$;/m.exec(MIGRATION)?.[0] ?? '').replace(/^-- {3}/gm, '');

type Row = Record<string, unknown>;
/** Any private part, by its key or by the words of the allowance on the gear. */
const PRIVATE = /startingMoney|traitMoney|moneyCoin|moneyTouched|moneyRecorded|spentBase|bought|gearOwed|Starting coin/;
const OPEN: Row = {
  method: 'guided',
  scores: { reed: 9, heron: 14 },
  spellList: 'bog-lights',
  specialApprovals: [{ step: 'class', entryId: 'warden', name: 'Lantern Warden', requirement: 'heron 15' }],
};
const COIN = { step: 'gear', entryId: 'starting-coin', name: 'Starting coin 190', requirement: '3d6 gives 3 to 18' };
const WHOLE: Row = {
  ...OPEN,
  specialApprovals: [...(OPEN.specialApprovals as Row[]), COIN],
  startingMoney: 15,
  traitMoney: { 'reed-cutter': 2 },
  moneyCoin: { key: 'heron', valueInBase: 10 },
  moneyTouched: true,
  moneyRecorded: '3d6',
  spentBase: 30,
  bought: [{ id: 'cloak', name: 'Eel-skin cloak', price: 30 }],
  gearOwed: [{ cost: '3 herons', steps: [['+', 'step-1', 'cloak', 1, 0]] }],
};
const PAID = { heron: 14 };
const sqlJson = (value: Row) => `'${JSON.stringify(value).replaceAll("'", "''")}'::jsonb`;

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}

const add = async (name: string, approval: 'pending' | 'draft' | 'approved' = 'pending', campaign = world.campaignId) =>
  must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: campaign, kind: 'pc', name, owner_type: 'user', owner_user_id: world.playerA.id, approval, creation: WHOLE })
      .select('id')
      .single(),
  ).id as string;
const rowOf = async (id: string) => must(await world.admin.from('actors').select('*').eq('id', id).single()) as Row;
const ref = async (id: string) => toCharacterRef((await rowOf(id)) as never);
const approve = async (id: string) => ok(world.gm, reviewCharacter, { character: await ref(id), decision: 'approved' as const });
const sendBack = async (id: string) => ok(world.gm, reviewCharacter, { character: await ref(id), decision: 'rejected' as const, note: 'A longer story, please.' });
const purseOf = async (id: string) => must(await world.admin.from('purses').select('coins').eq('actor_id', id).single()).coins;
const linesOf = async (id: string) => must(await world.admin.from('events').select('*').eq('target_id', id).order('seq')) as Row[];
/** What a person reads of a character: its row and its log lines. */
const readBy = async (person: Person, id: string) => ({
  row: must(await person.db.from('actors').select('*').eq('id', id)) as Row[],
  lines: must(await person.db.from('events').select('*').eq('target_id', id).order('seq')) as Row[],
});
const recordFor = async (person: Person, id: string) => (await readBy(person, id)).row[0]?.creation;
const undoLine = (line: Row) => ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: line.id as string, authorUserId: line.actor_user_id as string | null });
const undo = async (id: string, type: string | null, reverts?: unknown) => {
  const line = (await linesOf(id)).filter((l) => (reverts ? l.reverts_event_id === reverts : l.type === type)).at(-1)!;
  await undoLine(line);
  return line.id;
};
/** Another player reads the character, and nothing private of it; the open part is there. */
async function closedToOthers(id: string, says: string) {
  const read = await readBy(world.playerB, id);
  expect(read.row, says).toHaveLength(1);
  expect(JSON.stringify(read), says).not.toMatch(PRIVATE);
  expect(read.row[0]!.creation, says).toMatchObject(OPEN);
}
const keptCount = (id: string) => Number(/"n":\s*(\d+)/.exec(runSql(sqlTarget(), `select count(*)::int as n from private.creation_kept where actor_id = '${id}'`))?.[1]);

/** As it stood before the file: the whole record in the row, and the GM's change of it in a log line for everyone. */
function plantOld(id: string) {
  runSql(
    sqlTarget(),
    `do $plant$ begin
       alter table public.actors disable trigger user; alter table public.events disable trigger user;
       update public.actors set creation = ${sqlJson({ ...WHOLE, spellList: 'tide-songs' })} where id = '${id}';
       delete from private.creation_kept where actor_id = '${id}';
       insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience, request_id)
         values ('${world.campaignId}', 'character.edit', 'simple', '${world.gm.id}', 'actors', '${id}',
           jsonb_build_object('creation', ${sqlJson(WHOLE)}), jsonb_build_object('creation', ${sqlJson({ ...WHOLE, spellList: 'tide-songs' })}), 'all', gen_random_uuid());
       alter table public.events enable trigger user; alter table public.actors enable trigger user;
     end $plant$;`,
  );
}

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("who reads the coin and the shopping of a character's creation", () => {
  it('R1 another player reads none of it after the approval, in the row, the log or a copy', async () => {
    const id = await add('Tamsin Reedwalker');
    await approve(id);
    expect(await purseOf(id)).toEqual(PAID);
    await closedToOthers(id, 'approved');
    // A later change of the record: the GM's, with the old parts in it, as a page opened before would save it.
    must(await world.gm.db.from('actors').update({ creation: { ...WHOLE, spellList: 'tide-songs' } }).eq('id', id).select('id').single());
    const read = await readBy(world.playerB, id);
    expect(JSON.stringify(read)).not.toMatch(PRIVATE);
    expect(read.row[0]!.creation).toMatchObject({ spellList: 'tide-songs' });
    expect(read.lines.some((l) => (l.after as Row | null)?.creation !== undefined)).toBe(true);
    expect(JSON.stringify(await loadCharacterCopy(asDb(world.playerB), id, 'The Reed Marches'))).not.toMatch(PRIVATE);
  });

  it('R2 sent back it is whole for its player and the GM; approved again it is closed and paid once', async () => {
    const id = await add('Moss of the Weir');
    await approve(id);
    await sendBack(id);
    for (const person of [world.playerA, world.gm]) expect(await recordFor(person, id)).toEqual(WHOLE);
    const others = await readBy(world.playerB, id);
    expect(others.row).toEqual([]);
    expect(JSON.stringify(others)).not.toMatch(PRIVATE);
    expect(keptCount(id)).toBe(0);
    await ok(world.playerA, resubmitCharacter, { character: await ref(id) });
    await approve(id);
    await closedToOthers(id, 'approved again');
    expect(await purseOf(id)).toEqual(PAID);
  });

  it('R3 the Undo of the approval brings it back whole, and the Undo of the Undo closes it and pays', async () => {
    const id = await add('Wren of the Lantern Wardens');
    await approve(id);
    const approval = await undo(id, 'character.review');
    expect((await rowOf(id)).approval).toBe('pending');
    expect(await recordFor(world.playerA, id)).toEqual(WHOLE);
    expect(await purseOf(id)).toEqual({});
    await undo(id, null, approval);
    expect((await rowOf(id)).approval).toBe('approved');
    await closedToOthers(id, 'approved by the Undo');
    expect(await purseOf(id)).toEqual(PAID);
  });

  it('R4 a character that joins at once by its own player is paid and closed', async () => {
    const was = must(await world.admin.from('campaigns').select('settings').eq('id', world.campaignId).single()).settings as Row;
    must(await world.admin.from('campaigns').update({ settings: { ...was, characterApproval: false } }).eq('id', world.campaignId).select('id').single());
    try {
      const id = await add('Eel of the Sluice', 'draft');
      const sent = await ok(world.playerA, sendCharacter, { character: await ref(id) });
      expect(sent.approval).toBe('approved');
      expect(await purseOf(id)).toEqual(PAID);
      await closedToOthers(id, 'joined at once');
    } finally {
      must(await world.admin.from('campaigns').update({ settings: was }).eq('id', world.campaignId).select('id').single());
    }
  });

  it('R5 a character made approved keeps its parts apart from the first moment, and gets them back', async () => {
    const id = await add('Tern of the Causeway', 'approved');
    await closedToOthers(id, 'made approved');
    await sendBack(id);
    expect(await recordFor(world.playerA, id)).toEqual(WHOLE);
  });

  it('R6 the moves write no log line, and other changes of the record are logged and guarded as before', async () => {
    const id = await add('Sedge of the Lock');
    const before = (await linesOf(id)).length;
    await approve(id);
    const lines = (await linesOf(id)).slice(before);
    expect(lines.map((l) => l.type)).toEqual(['character.review']);
    expect((lines[0]!.after as Row).creation).toBeUndefined();
    const refused = await world.playerA.db.from('actors').update({ creation: { ...OPEN, scores: { reed: 18 } } }).eq('id', id).select('id');
    expect(refused.error?.message).toBe('Only the GM can change how an approved character was made.');
    must(await world.gm.db.from('actors').update({ creation: { ...OPEN, scores: { reed: 10 } } }).eq('id', id).select('id').single());
    expect(((await linesOf(id)).at(-1)!.after as Row).creation).toMatchObject({ scores: { reed: 10 } });
  });

  it('R7 a deleted character leaves nothing behind', async () => {
    const id = await add('Rush of the Ford');
    await approve(id);
    expect(keptCount(id)).toBe(1);
    must(await world.admin.from('actors').update({ status: 'archived' }).eq('id', id).select('id').single());
    await ok(world.playerA, deleteCharacter, { character: await ref(id) });
    expect(keptCount(id)).toBe(0);
    expect(JSON.stringify(await readBy(world.playerB, id))).not.toMatch(PRIVATE);
  });

  it('R9 no role of the app may read the kept parts or call the functions', () => {
    const said = runSql(
      sqlTarget(),
      `select coalesce(string_agg(r.role || ' ' || r.what, ', '), 'none') as may from (
         select g.role, t.name as what from unnest(array['anon', 'authenticated']) g(role), unnest(array['private.creation_kept', 'private.creation_lines_kept']) t(name)
         where has_table_privilege(g.role, t.name, 'select')
         union all
         select g.role, p.proname from unnest(array['anon', 'authenticated']) g(role), pg_proc p
         where p.pronamespace = 'private'::regnamespace
           and p.proname in ('is_gear_approval', 'creation_private', 'creation_open', 'creation_whole', 'settle_creation_record', 'strip_creation_private')
           and has_function_privilege(g.role, p.oid, 'execute')) r`,
    );
    expect(said).toMatch(/"may":\s*"none"/);
  });

  it('R12 a pick finished after the approval adds its coin beside the others', async () => {
    const id = await add('Alder Fenn');
    await approve(id);
    must(await world.gm.db.from('actors').update({ creation: { ...OPEN, traitMoney: { 'eel-smoker': 4 } } }).eq('id', id).select('id').single());
    await closedToOthers(id, 'a late pick');
    await sendBack(id);
    expect(await recordFor(world.playerA, id)).toEqual({ ...WHOLE, traitMoney: { 'reed-cutter': 2, 'eel-smoker': 4 } });
  });

  it('R10 the part for old rows moves the parts of rows and lines, once, with nothing lost', async () => {
    expect(MOVE).not.toBe('');
    const id = await add('Reed the Ferrywarden');
    await approve(id);
    const retired = await add('Alder of the Mill', 'approved', world.otherCampaignId);
    plantOld(id);
    plantOld(retired);
    runSql(sqlTarget(), `update public.campaigns set retired_at = now() where id = '${world.otherCampaignId}'`);
    expect(JSON.stringify(await readBy(world.playerB, id))).toMatch(PRIVATE);
    const before = { row: await rowOf(id), lines: await linesOf(id), retired: await rowOf(retired) };
    const open = { ...OPEN, spellList: 'tide-songs' };

    runSql(sqlTarget(), MOVE);
    const read = await readBy(world.playerB, id);
    expect(JSON.stringify(read)).not.toMatch(PRIVATE);
    expect(read.lines.at(-1)).toMatchObject({ before: { creation: OPEN }, after: { creation: open } });
    const after = { row: await rowOf(id), lines: await linesOf(id), retired: await rowOf(retired) };
    expect(after.row).toEqual({ ...before.row, creation: open });
    expect(after.retired).toEqual({ ...before.retired, creation: open });
    expect(after.lines).toEqual([...before.lines.slice(0, -1), { ...before.lines.at(-1), before: { creation: OPEN }, after: { creation: open } }]);

    runSql(sqlTarget(), MOVE);
    expect({ row: await rowOf(id), lines: await linesOf(id), retired: await rowOf(retired) }).toEqual(after);
    runSql(sqlTarget(), `update public.campaigns set retired_at = null where id = '${world.otherCampaignId}'`);
    // The old line's Undo still works, and the parts are whole: a send-back shows them.
    await undoLine(after.lines.at(-1)!);
    await closedToOthers(id, 'the old line undone');
    await sendBack(id);
    expect(await recordFor(world.playerA, id)).toEqual(WHOLE);
  });

  it('R11 the way back in the header puts the rows and the lines back as they were', async () => {
    expect(BACK).not.toBe('');
    const id = await add('Osier of the Bank');
    await approve(id);
    plantOld(id);
    const was = { row: await rowOf(id), line: (await linesOf(id)).at(-1)! };
    runSql(sqlTarget(), MOVE);
    // It runs, is compared, and is rolled back by the error that carries the answer: the file's triggers stay.
    const compared = BACK.replace(
      /end \$back\$;$/,
      `raise exception 'BACK row % line %',
         (select a.creation = ${sqlJson(was.row.creation as Row)} from public.actors a where a.id = '${id}'),
         (select e.before = ${sqlJson(was.line.before as Row)} and e.after = ${sqlJson(was.line.after as Row)} from public.events e where e.id = '${was.line.id as string}');
       end $back$;`,
    );
    expect(() => runSql(sqlTarget(), compared)).toThrow(/BACK row t line t/);
    expect(JSON.stringify(await readBy(world.playerB, id))).not.toMatch(PRIVATE);
  });

  // Last: Player A leaves the campaign.
  it('R8 a removed player reads nothing, and the record stays whole through the removal and its Undo', async () => {
    const id = await add('Heron of the Narrows');
    await approve(id);
    await ok(world.gm, removePlayer, { campaignId: world.campaignId, userId: world.playerA.id, closeLinks: false } as never);
    expect((await rowOf(id)).owner_type).toBe('gm');
    expect(await readBy(world.playerA, id)).toEqual({ row: [], lines: [] });
    await closedToOthers(id, 'its player was removed');
    const removal = must(await world.admin.from('events').select('id, actor_user_id').eq('campaign_id', world.campaignId).eq('type', 'member.remove').order('seq').limit(1).single());
    await ok(world.gm, undoChange, { campaignId: world.campaignId, eventId: removal.id as string, authorUserId: removal.actor_user_id as string });
    expect((await rowOf(id)).owner_user_id).toBe(world.playerA.id);
    await closedToOthers(id, 'its player is back');
    await sendBack(id);
    for (const person of [world.playerA, world.gm]) expect(await recordFor(person, id)).toEqual(WHOLE);
  });
});
