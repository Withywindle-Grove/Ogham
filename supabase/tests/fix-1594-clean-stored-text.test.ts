// #1594 (hard rule 5; Francis, 22 Dec 2026, "Yes, clean it with the fix"): the one clean-up of the secret text that two
// fixed leaks left stored. Migration *_fix_1594_clean_stored_text.sql; its own statement is taken from the file and run
// here on rows put in as the old code wrote them. TEST project or a local database only; invented names (Reed the
// Ferrywarden and Moss of the Bog Lights; a Ring of the stilled heron that looks like a "Tarnished band").
//
// Purposes, one sentence each:
//   C1 A find that started unidentified: its run and the run's log lines go by the name its pack line was made with, and
//      no player reads the true name.
//   C2 A plain find's run and log lines are the same before and after.
//   C3 An approved character's send-back note and ticked parts are emptied, on the row and in each log line for everyone;
//      no other player reads them.
//   C4 An "Allowed: ..." note on an approved character and in a log line for everyone, the note of a character still sent
//      back, and a log line for its owner alone, are the same before and after.
//   C5 A second run changes nothing, no row of any table is lost, and the clean-up writes no log line.
//   C6 The versions and times of the changed rows stay.
//   C7 What each value was is kept where no role of the app may read it, and the statement in the migration's header puts
//      it back, but not over a row that has changed since.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { applyActivity } from '../../src/modules/expedition/activityPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { startTravelDay } from '../../src/modules/expedition/travelPlay.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const [MIGRATION = ''] = Object.values(import.meta.glob<string>('../migrations/*_fix_1594_clean_stored_text.sql', { query: '?raw', import: 'default', eager: true }));
const CLEAN = /^do \$clean\$[\s\S]*?^\$clean\$;/m.exec(MIGRATION)?.[0] ?? '';
/** The header's statement, for one campaign. */
const back = (campaignId: string) =>
  (/^-- {3}do \$back\$[\s\S]*?^-- {3}end \$back\$;/m.exec(MIGRATION)?.[0] ?? '')
    .replace(/^-- {3}/gm, '')
    .replaceAll('from private.cleaned_text k', `from (select * from private.cleaned_text t where t.campaign_id = '${campaignId}') k`);

const RING = { id: 'ring-01', name: 'Ring of the stilled heron', category: 'magic-ring', appearsAs: 'Tarnished band' };
const LANTERN = { id: 'lantern-04', name: 'Hooded lantern', category: 'light' };
const NOTE = 'Your secret oath to the heron court is too strong.';
const ALLOWED = 'Allowed: a second lantern';

let world: World;
let packId = '';
let campaignId = '';
const ids = { reed: '', moss: '', tern: '', wisp: '', ringRun: '', lanternRun: '' };
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}

type Row = Record<string, unknown>;
const all = async (reader: World['admin'] | Person['db'], table: 'activity_runs' | 'actors' | 'events') =>
  must(await reader.from(table).select('*').eq(...(['campaign_id', campaignId] as const)).order(table === 'events' ? 'seq' : 'id')) as Row[];
const everything = async () => ({ runs: await all(world.admin, 'activity_runs'), actors: await all(world.admin, 'actors'), events: await all(world.admin, 'events') });
type Everything = Awaited<ReturnType<typeof everything>>;
const byId = (rows: Row[], id: string) => rows.find((r) => r.id === id)!;
const linesOf = (state: Everything, target: string) => state.events.filter((e) => e.target_id === target);
/** What the other player reads of the three tables. */
const readBy = async (person: Person) => JSON.stringify(await Promise.all((['activity_runs', 'actors', 'events'] as const).map((table) => all(person.db, table))));

let old: Everything;
let cleaned: Everything;
let readBefore = '';
let readAfter = '';

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Weir Rules' },
      rulesSets: [{ id: 'weir-rules', name: 'Weir rules', itemCategories: [{ id: 'magic-ring', name: 'Rings of power', singular: 'Ring of power', unidentified: true }] }],
      items: [RING, LANTERN],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(world.gm, importPack, { pack: read.pack });
  const entries = Object.fromEntries(must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId)).map((r) => [r.pack_entry_id as string, r.id as string]));
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Fen Crossing', created_by: world.gm.id }).select('id').single()).id as string;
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
  await ok(world.gm, attachPack, { campaignId, packId });
  const pc = (name: string, owner: Person, approval = 'approved') => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval, status: 'active', level: 1 });
  const [reed, moss, tern, wisp] = must(
    await world.admin
      .from('actors')
      .insert([pc('Reed the Ferrywarden', world.playerA), pc('Moss of the Bog Lights', world.playerB), pc('Tern of the Weir', world.playerA, 'draft'), pc('Wisp of the Sluice', world.playerB)])
      .select('id'),
  ) as { id: string }[];
  Object.assign(ids, { reed: reed!.id, moss: moss!.id, tern: tern!.id, wisp: wisp!.id });
  await ok(world.gm, startExpedition, { campaignId, mode: 'wilderness', place: 'The Reed Jetty' });
  await ok(world.gm, startTravelDay, { campaignId, group: 1, day: 0, total: 8, pace: 'foot' as const, gmPerDay: null });
  const find = async (item: { id: string; name: string; category: string }) =>
    (
      (await ok(world.gm, applyActivity, {
        target: { campaignId, group: 1, mine: true, who: 'one', ownersNamed: [world.playerA.id] },
        activity: { id: 'drag-the-weir', name: 'Drag the weir' },
        actorIds: [ids.reed],
        finderId: ids.reed,
        rolls: [{ actorId: ids.reed, roll: 5 }],
        outcome: 'worked',
        spend: 1,
        yield: { item: { libraryEntryId: entries[item.id]!, name: item.name, category: item.category, weightCoin: null, slots: null, stack: 1 }, qty: 1 },
      })) as { id: string }
    ).id;
  ids.ringRun = await find(RING);
  ids.lanternRun = await find(LANTERN);

  // As the old code left them: the run by the device's name (#1588), the note and the ticks on the approved character and
  // in the approval's line for everyone (#1591). Beside each, a harmless one of its kind.
  const line = (actor: string, audience: string, before: Row, after: Row) =>
    `insert into public.events (campaign_id, type, level, target_table, target_id, before, after, audience, owner_user_id) values ('${campaignId}', 'character.approve', 'simple', 'actors', '${actor}', '${JSON.stringify(before)}', '${JSON.stringify(after)}', '${audience}', ${audience === 'owner' ? `'${world.playerA.id}'` : 'null'});`;
  runSql(
    sqlTarget(),
    `do $old$ begin
      alter table public.activity_runs disable trigger user;
      alter table public.actors disable trigger user;
      update public.activity_runs set yield_name = '${RING.name}' where id = '${ids.ringRun}';
      update public.events set after = after || '{"yield_name": "${RING.name}"}' where target_id = '${ids.ringRun}';
      update public.actors set review_note = '${NOTE}', review_sections = '{gear,spells}' where id = '${ids.reed}';
      update public.actors set review_note = '${ALLOWED}' where id = '${ids.moss}';
      update public.actors set review_note = '${ALLOWED}', review_sections = '{gear}' where id = '${ids.wisp}';
      update public.actors set review_note = '${NOTE}', review_sections = '{gear}' where id = '${ids.tern}';
      ${line(ids.reed, 'all', { approval: 'waiting', review_note: NOTE, review_sections: ['gear'] }, { approval: 'approved', review_note: ALLOWED, review_sections: [] })}
      ${line(ids.reed, 'all', { hp: 4 }, { hp: 3 })}
      ${line(ids.reed, 'all', { approval: 'approved', review_note: '' }, { approval: 'draft', review_note: NOTE, review_sections: ['spells'] })}
      ${line(ids.reed, 'owner', { review_note: '' }, { review_note: NOTE, review_sections: ['gear'] })}
      ${line(ids.moss, 'all', { review_note: '' }, { review_note: ALLOWED })}
      alter table public.actors enable trigger user;
      alter table public.activity_runs enable trigger user;
    end $old$;`,
  );
  old = await everything();
  readBefore = await readBy(world.playerB);
  runSql(sqlTarget(), CLEAN);
  cleaned = await everything();
  readAfter = await readBy(world.playerB);
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('campaign_id', campaignId);
  await world.admin.from('campaigns').delete().eq('id', campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('the stored secret text is cleaned once (#1594)', () => {
  it('C1: a find that started unidentified goes by the name its line was made with', () => {
    expect(readBefore).toContain(RING.name);
    expect(readAfter).not.toContain(RING.name);
    expect(byId(cleaned.runs, ids.ringRun).yield_name).toBe(RING.appearsAs);
    expect(linesOf(cleaned, ids.ringRun).map((e) => (e.after as Row).yield_name)).toEqual([RING.appearsAs]);
  });

  it('C2: a plain find stays as it was', () => {
    expect(byId(cleaned.runs, ids.lanternRun)).toEqual(byId(old.runs, ids.lanternRun));
    expect(byId(old.runs, ids.lanternRun).yield_name).toBe(LANTERN.name);
    expect(linesOf(cleaned, ids.lanternRun)).toEqual(linesOf(old, ids.lanternRun));
  });

  it("C3: an approved character's note and ticks are emptied, on the row and in the lines for everyone", () => {
    expect(readBefore).toContain(NOTE);
    expect(readAfter).not.toContain(NOTE);
    expect(byId(cleaned.actors, ids.reed)).toEqual({ ...byId(old.actors, ids.reed), review_note: '', review_sections: [] });
    // Words that stay, beside ticks that go: the header's way back (C7) must find this row too.
    expect(byId(cleaned.actors, ids.wisp)).toEqual({ ...byId(old.actors, ids.wisp), review_sections: [] });
    const forAll = linesOf(cleaned, ids.reed).filter((e) => e.audience === 'all' && e.type === 'character.approve');
    expect(forAll.map((e) => [e.before, e.after])).toEqual([
      [{ approval: 'waiting', review_note: '', review_sections: [] }, { approval: 'approved', review_note: ALLOWED, review_sections: [] }],
      [{ hp: 4 }, { hp: 3 }],
      // What a change wrote loses the two whole, so that the Undo of a send-back still finds the row as the line says.
      [{ approval: 'approved', review_note: '' }, { approval: 'draft' }],
    ]);
  });

  it('C4: "Allowed: ..." words, a character still sent back and a line for its owner stay as they were', () => {
    for (const id of [ids.moss, ids.tern]) {
      expect(byId(cleaned.actors, id)).toEqual(byId(old.actors, id));
      expect(linesOf(cleaned, id)).toEqual(linesOf(old, id));
    }
    const own = (state: Everything) => linesOf(state, ids.reed).filter((e) => e.audience === 'owner');
    expect(own(cleaned)).toEqual(own(old));
    expect(JSON.stringify(own(cleaned))).toContain(NOTE);
  });

  it('C5: a second run changes nothing, and no row is lost', async () => {
    runSql(sqlTarget(), CLEAN);
    expect(await everything()).toEqual(cleaned);
    for (const table of ['runs', 'actors', 'events'] as const) expect(cleaned[table].map((r) => r.id)).toEqual(old[table].map((r) => r.id));
  });

  it('C6: the versions and times stay', () => {
    const stamps = (rows: Row[]) => rows.map((r) => [r.version, r.updated_at, r.created_at]);
    expect(stamps(cleaned.runs)).toEqual(stamps(old.runs));
    expect(stamps(cleaned.actors)).toEqual(stamps(old.actors));
  });

  it('C7: what each value was is kept from every role of the app, and the header puts it back', async () => {
    const [may] = JSON.parse(
      runSql(sqlTarget(), "select has_table_privilege('authenticated', 'private.cleaned_text', 'select, insert, update, delete') or has_table_privilege('anon', 'private.cleaned_text', 'select, insert, update, delete') as may"),
    ) as { may: boolean }[];
    expect(may!.may).toBe(false);
    expect(back(campaignId)).toContain('do $back$');
    runSql(sqlTarget(), back(campaignId));
    expect(await everything()).toEqual(old);
    // Cleaned again, then sent back anew with other ticks: the way back leaves that row alone.
    runSql(sqlTarget(), CLEAN);
    runSql(
      sqlTarget(),
      `do $new$ begin
        alter table public.actors disable trigger user;
        update public.actors set review_sections = '{magic}' where id = '${ids.wisp}';
        alter table public.actors enable trigger user;
      end $new$;`,
    );
    runSql(sqlTarget(), back(campaignId));
    expect(byId((await everything()).actors, ids.wisp).review_sections).toEqual(['magic']);
  });
});
