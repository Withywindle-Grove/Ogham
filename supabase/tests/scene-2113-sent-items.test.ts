// A send writes down which magic item each thing was (#2113, #2112; migration
// 20261226021122_scene_2113_sent_items_written_down.sql; hard rule 5). The rules as a GM and a player meet them are the
// shared scenarios of sentItems.scenario.ts (src/testing/scenarios, run on this database by scenarios.test.ts). Here: what
// only the real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. A thing given while an Update of its pack runs is written down as nothing, and the send does not wait for the
//      Update: the book it was read from is being changed, so which item it was is not sure. The thing has no eyes in the
//      GM's Pack, and its owner reads nothing of the item its key names after the Update.
//   2. No player reads the GM's line that holds the items, nor calls the functions that make it.
//   3. A `from` that is not what the app sends (another shape, a pack the campaign does not have, a row the send does not
//      name) never stops the send, and writes nothing down.
//   4. A record from before the change, with no length of its list, still finds its item.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { loadCarriedMagicEyes, loadMagicItemEyes, loadShownMagicRows, showMagicRow } from '../../src/modules/expedition/magicItemRows.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
const HERON = 'Comb of the Heron';
const TIDES = 'Comb of Nine Tides';
let world: World;
let pack = '';
let place = '';
let hall = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;

async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const comb = (name: string): Row => ({ text: 'A shell comb', magicItem: { name, properties: [{ id: 'sl-keen', lead: 'Keen', text: 'It never dulls.' }] } });
const revNow = async () => must(await world.admin.from('packs').select('content_rev').eq('id', pack).single()).content_rev as number;

/** The GM sends Wren the comb with this `from`; the GM's line of the send, and the line the comb became. */
async function sendComb(from: unknown): Promise<{ sent: Row & { id: string }; line: string }> {
  const thing = { name: 'A shell comb', qty: 1, from } as never;
  await ok(world.gm, giveFind, { campaignId: world.campaignId, to: world.wrenId, placeId: place, things: [thing], coins: {}, rows: ['0:thing'] });
  const [sent] = must(await world.admin.from('events').select('*').eq('campaign_id', world.campaignId).eq('type', 'find.give').eq('target_table', 'places').order('seq', { ascending: false }).limit(1));
  const [line] = must(await world.admin.from('events').select('target_id').eq('request_id', sent!.request_id!).eq('target_table', 'inventory_lines'));
  return { sent: sent as Row & { id: string }, line: line!.target_id as string };
}

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Sedge Hall', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  place = must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: 'The Sedge Hall', pack_id: pack, pack_entry_id: 'sedge-hall' }).select('id').single()).id as string;
  const data = { id: 'sedge-hall', name: 'The Sedge Hall', treasure: [comb(HERON)] };
  hall = must(await world.admin.from('library_entries').insert({ pack_id: pack, kind: 'location', pack_entry_id: 'sedge-hall', name: 'The Sedge Hall', data: data as never }).select('id').single()).id as string;
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

// Purpose 3.
it.each([
  ['words', 'the hall'],
  ['a list', [1]],
  ['nothing', null],
  ['another pack', { row: '0:thing', pack: crypto.randomUUID(), rev: 1 }],
  ['no version', { row: '0:thing' }],
])('a send whose `from` is %s goes, and writes nothing down', async (_what, from) => {
  const { sent, line } = await sendComb(from);
  expect((sent.after as Row).items).toEqual([]);
  expect(await loadCarriedMagicEyes(asDb(world.gm), world.campaignId, line)).toBe('none');
});

// Purpose 3.
it('a thing that says a row its send does not name is written down as nothing', async () => {
  const { sent } = await sendComb({ row: '1:thing', pack, rev: await revNow() });
  expect((sent.after as Row).items).toEqual([]);
});

// Purpose 2.
it("keeps the send's items from every player", async () => {
  const { sent } = await sendComb({ row: '0:thing', pack, rev: await revNow() });
  expect((sent.after as { items: Row[] }).items).toMatchObject([{ name: HERON }]);
  expect(must(await world.playerA.db.from('events').select('id').eq('id', sent.id))).toEqual([]);
  expect(must(await world.gm.db.from('events').select('id').eq('id', sent.id))).toHaveLength(1);
  const [may] = JSON.parse(
    runSql(sqlTarget(), `select has_function_privilege('authenticated', 'private.packs_held(uuid)', 'execute') as held, has_function_privilege('authenticated', 'private.write_down_sent(uuid, uuid, jsonb, uuid, text[], jsonb)', 'execute') as written`),
  ) as Row[];
  expect(may).toEqual({ held: false, written: false });
});

// Purpose 4.
it('finds the item of a record that has no length of its list', async () => {
  const { line } = await sendComb({ row: '0:thing', pack, rev: await revNow() });
  must(await world.admin.from('magic_items').update({ list_length: null } as never).eq('campaign_id', world.campaignId).select('id'));
  const renamed = { id: 'sedge-hall', name: 'The Sedge Hall', treasure: [comb('Comb of the Grey Heron')] };
  must(await world.admin.from('library_entries').update({ data: renamed as never }).eq('id', hall).select('id'));
  expect(await loadMagicItemEyes(asDb(world.gm), { campaignId: world.campaignId, lineId: line })).toMatchObject({ rows: [{ text: 'Comb of the Grey Heron' }, {}] });
});

// Purpose 1.
it('a thing given while an Update of its pack runs is written down as nothing, without a wait', async () => {
  const rev = await revNow();
  const mark = `scene-2113 hold ${crypto.randomUUID()}`;
  const update = runSqlLater(
    sqlTarget(),
    `do $$ begin /* ${mark} */ update public.library_entries set data = jsonb_set(data, '{treasure}', '${JSON.stringify([comb(TIDES)])}') where id = '${hall}'; perform pg_sleep(6); end $$`,
  );
  const running = () =>
    (JSON.parse(runSql(sqlTarget(), `select exists (select 1 from pg_stat_activity h where h.wait_event = 'PgSleep' and h.query like '%${mark}%' and h.pid <> pg_backend_pid()) as yes`)) as { yes: boolean }[])[0]!.yes;
  for (let tries = 0; !running(); tries += 1) {
    if (tries > 20) throw new Error('The Update never started.');
    await new Promise((next) => setTimeout(next, 50));
  }
  const { sent, line } = await sendComb({ row: '0:thing', pack, rev });
  expect(running(), 'the send did not wait for the Update').toBe(true);
  expect((sent.after as Row).items).toEqual([]);
  await update;

  expect(await revNow()).toBeGreaterThan(rev);
  expect(await loadCarriedMagicEyes(asDb(world.gm), world.campaignId, line)).toBe('none');
  await ok(world.gm, showMagicRow, { campaignId: world.campaignId, placeId: place, itemKey: '0:thing', rowId: '' });
  expect((await loadShownMagicRows(asDb(world.playerA), world.campaignId))!.get(line)).toBeUndefined();
}, 60_000);
