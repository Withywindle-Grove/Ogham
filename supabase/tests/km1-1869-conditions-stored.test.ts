// KM1 (#1869; PKT1 of docs/specs/pack-tab.md; migration 20261230000020_km1_1869_conditions_stored.sql): a thing keeps its
// conditions. The rules met through the app are the shared scenarios' (src/testing/scenarios/thingConditions.scenario.ts,
// run on this database by scenarios.test.ts). Here: what only the real database can answer. Invented names only.
//   Purpose:
//   1. Nobody writes the column directly, not the GM either: a new line with a condition, a change and a clearing are
//      refused. The inner functions can't be called, and the calls themselves refuse whoever may not mark.
//   2. The canary (hard rule 5): a player gets a line's conditions only where that player may read the line, from the
//      table, the log and each of the screens' reads; and a condition on an unidentified thing tells no player anything
//      its hidden part keeps, marked, split, ended or undone.
//   3. A drop logged before the column was there comes back by its Undo, with no conditions.
//   4. One request sent twice, at once or later, marks once and ends once, and answers the same line both times. Two
//      devices that mark or end from the same copy: one goes through and the other is told it changed.
//   5. A part marked off a magic item's line stays tied to that magic item.
//   6. A split part goes back only into a stack with the conditions it left; a condition list of another shape or of more
//      than 20 is refused by the table itself.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { taggedDb } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addItem, moveItem, removeItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { endCondition, markCondition } from '../../src/modules/inventory/markCondition.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let packId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<I, T, O>(person: Person, command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}
const carrier = (actorId: string, owner: Person): CarrierRef => ({ campaignId: world.campaignId, actorId, locationId: null, ownerUserId: owner.id, archived: false });
const wren = () => carrier(world.wrenId, world.playerA);
const freshLine = async (values: Row = {}) =>
  must(
    await world.admin.from('inventory_lines').insert({ campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Eel spear', category: 'gear', qty: 1, how_got: 'found', ...values }).select('id').single(),
  ).id as string;
const lineOf = async (id: string) => (must(await world.admin.from('inventory_lines').select('*').eq('id', id)) as Row[])[0];
const linesOf = async (type: string, id: string) => must(await world.admin.from('events').select('*').eq('type', type).eq('target_id', id).order('seq', { ascending: false })) as Row[];
/** The log's Undo. */
const undo = async (person: Person, eventId: unknown) => runCommand(registry, asDb(person), await userOf(person), undoChange, { campaignId: world.campaignId, eventId: String(eventId), authorUserId: person.id });
/** The database's function as a device calls it, under a request id of its own or one said (a retry). */
const rpc = (person: Person, name: 'mark_condition' | 'end_condition', args: Row, requestId: string = crypto.randomUUID()) =>
  (taggedDb(asDb(person), { type: name === 'mark_condition' ? 'inventory.markCondition' : 'inventory.endCondition', level: 'simple', requestId }) as unknown as Person['db']).rpc(name, args);

const BENT = { id: 'bent' };
const PACK = {
  format: 'tabletop-pack',
  formatVersion: 4,
  meta: { id: 'fen-wear', name: 'Fen wear', version: '1.0.0', kind: 'setting' },
  rulesSets: [{ id: 'fen-wear-rules', name: 'Fen wear rules', itemCategories: [{ id: 'relic', name: 'Relics', singular: 'Relic', unidentified: true }] }],
  conditions: [{ id: 'bent', name: 'Bent', appliesTo: 'item', notes: 'Hits less.' }],
  // The entry's id says nothing: a line holds it, told or not, and did before it held conditions.
  items: [{ id: 'relic-7',name: 'Eelbane of the Drowned Abbot', category: 'relic', cursed: true, stack: 5, appearsAs: 'Pale hooks', noticed: 'Cold.', properties: ['Calls the eel queen'] }],
};
/** What the unidentified thing keeps from players. */
const SECRETS = ['Eelbane', 'Drowned Abbot', 'eel queen', 'cursed'];

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(JSON.stringify(PACK));
  if (!read.ok) throw new Error(read.message);
  packId = await ok(world.gm, importPack, { pack: read.pack });
  await ok(world.gm, attachPack, { campaignId: world.campaignId, packId });
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

/** Everything about lines and their conditions a person's device can read: the table, the log, and the screens' reads. */
async function readOf(person: Person): Promise<string> {
  const lines = await person.db.from('inventory_lines').select('*').eq('campaign_id', world.campaignId);
  const events = await person.db.from('events').select('*').eq('campaign_id', world.campaignId);
  const reads = await Promise.all(['scene_for_players', 'player_tab_for_players', 'pack_for_players', 'log_names'].map((name) => person.db.rpc(name, { campaign: world.campaignId })));
  for (const { error } of [lines, events, ...reads]) expect(error).toBeNull();
  return JSON.stringify([lines.data, events.data, reads.map((r) => r.data as unknown)]);
}

describe('conditions on things, in the database', () => {
  it('takes no direct write of the column from anyone, and keeps its inner functions to itself', async () => {
    const id = await freshLine();
    await ok(world.playerA, markCondition, { line: { id, carrier: wren() }, qty: 1, condition: BENT });
    const forged = [{ id: 'bent', name: 'Forged' }];
    for (const person of [world.gm, world.playerA]) {
      const row = { campaign_id: world.campaignId, actor_id: world.wrenId, name: 'Forged spear', qty: 1, how_got: 'found' };
      expect((await person.db.from('inventory_lines').insert({ ...row, conditions: forged }).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('inventory_lines').update({ conditions: forged }).eq('id', id).select('id')).error?.code).toBe('42501');
      expect((await person.db.from('inventory_lines').update({ conditions: [] }).eq('id', id).select('id')).error?.code).toBe('42501');
      // A write that says what is there already changes nothing, so an ordinary change beside it goes through.
      expect((await person.db.from('inventory_lines').update({ notes: `Seen by ${person.id}` }).eq('id', id).select('id')).error).toBeNull();
    }
    for (const inner of ['guard_conditions', 'may_mark_thing', 'thing_condition', 'marked_off_from', 'marked_part_of', 'undo_marked_part']) {
      expect((await world.gm.db.rpc(inner, {})).error, inner).not.toBeNull();
    }
    for (const person of [world.playerB, world.outsider]) {
      expect((await rpc(person, 'mark_condition', { line: id, how_many: 1, custom_name: 'Forged' })).error?.code).toBe('42501');
      expect((await rpc(person, 'end_condition', { line: id, condition_id: 'bent' })).error?.code).toBe('42501');
    }
    expect((await lineOf(id))!.conditions).toEqual([{ id: 'bent', name: 'Bent' }]);
  });

  it('sends a player the conditions of the lines that player reads, and of no other', async () => {
    const draft = must(
      await world.admin.from('actors').insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'draft' }).select('id').single(),
    ).id as string;
    const [hidden, open] = [await freshLine({ actor_id: draft }), await freshLine()];
    const said = { name: 'Canary mark', words: 'Canary words' };
    await ok(world.playerB, markCondition, { line: { id: hidden, carrier: carrier(draft, world.playerB) }, qty: 1, condition: said });
    await ok(world.playerA, markCondition, { line: { id: open, carrier: wren() }, qty: 1, condition: { name: 'Open mark', words: 'Open words' } });
    // A draft and what it carries are its player's alone until it is sent: the GM reads neither.
    const words = ['Canary mark', 'Canary words', 'Open mark', 'Open words'];
    const seen = async (person: Person) => {
      const read = await readOf(person);
      return words.filter((word) => read.includes(word));
    };
    expect(await seen(world.playerB)).toEqual(words);
    for (const person of [world.gm, world.playerA]) expect(await seen(person)).toEqual(['Open mark', 'Open words']);
    const outside = must(await world.outsider.db.from('inventory_lines').select('id').eq('campaign_id', world.campaignId)) as Row[];
    expect(outside).toEqual([]);
  });

  it('tells no player what an unidentified thing hides, through its condition', async () => {
    const entry = must(await world.gm.db.from('library_entries').select('id').eq('pack_id', packId).eq('pack_entry_id', 'relic-7').single()) as { id: string };
    const item = { libraryEntryId: entry.id, name: 'Eelbane of the Drowned Abbot', category: 'relic', weightCoin: null, slots: null, stack: 5 };
    const line = await ok(world.gm, addItem, { carrier: wren(), item, qty: 5, howGot: 'found' });
    expect(line.identified).toBe(false);
    const ref = { id: line.id, carrier: wren() };
    const quiet = async (step: string) => {
      for (const player of [world.playerA, world.playerB]) {
        const read = await readOf(player);
        expect(read.includes('Pale hooks'), step).toBe(true);
        expect(SECRETS.filter((word) => read.includes(word)), step).toEqual([]);
      }
    };
    await quiet('before');
    const part = await ok(world.playerA, markCondition, { line: ref, qty: 2, condition: BENT });
    expect((await lineOf(part))!).toMatchObject({ identified: false, name: 'Pale hooks', conditions: [{ id: 'bent', name: 'Bent' }] });
    await quiet('a part marked');
    expect(await ok(world.playerA, endCondition, { line: { id: part, carrier: wren() }, conditionId: 'bent' })).toBe(line.id);
    await quiet('ended and joined');
    expect(await undo(world.playerA, (await linesOf('inventory.endCondition', line.id))[0]!.id)).toMatchObject({ ok: true });
    expect((await lineOf(part))!).toMatchObject({ identified: false, name: 'Pale hooks', qty: 2, conditions: [{ id: 'bent', name: 'Bent' }] });
    await quiet('the end undone');
    const more = await ok(world.playerA, markCondition, { line: ref, qty: 1, condition: { name: 'Damp', words: '' } });
    expect(await undo(world.playerA, (await linesOf('inventory.markCondition', more))[0]!.id)).toMatchObject({ ok: true });
    expect([await lineOf(more), (await lineOf(line.id))!.qty]).toEqual([undefined, 3]);
    await quiet('a mark undone');
  });

  it('brings back a thing dropped before conditions were kept', async () => {
    const id = await freshLine();
    await ok(world.playerA, removeItem, { line: { id, carrier: wren() }, qty: 1, of: 1 });
    const dropped = (await linesOf('inventory.remove', id))[0]!;
    runSql(
      sqlTarget(),
      `do $old$ begin
         alter table public.events disable trigger user;
         update public.events e set before = e.before - 'conditions' where e.id = '${String(dropped.id)}';
         alter table public.events enable trigger user;
       end $old$;`,
    );
    expect((await linesOf('inventory.remove', id))[0]!.before).not.toHaveProperty('conditions');
    expect(await undo(world.playerA, dropped.id)).toMatchObject({ ok: true });
    expect((await lineOf(id))!).toMatchObject({ name: 'Eel spear', conditions: [] });
  });

  it('marks and ends once for a request sent twice, and once for two devices with the same copy', async () => {
    const id = await freshLine({ qty: 6 });
    const request = crypto.randomUUID();
    const args = { line: id, how_many: 2, condition_id: 'bent' };
    const twice = await Promise.all([rpc(world.playerA, 'mark_condition', args, request), rpc(world.playerA, 'mark_condition', args, request)]);
    expect(twice.map((r) => r.error)).toEqual([null, null]);
    const part = twice[0]!.data as string;
    expect(twice[1]!.data).toBe(part);
    expect((await rpc(world.playerA, 'mark_condition', args, request)).data).toBe(part);
    expect([(await lineOf(id))!.qty, (await lineOf(part))!.qty]).toEqual([4, 2]);

    const over = crypto.randomUUID();
    const ended = await Promise.all([1, 2].map(() => rpc(world.playerA, 'end_condition', { line: part, condition_id: 'bent' }, over)));
    expect(ended.map((r) => [r.error, r.data])).toEqual([[null, id], [null, id]]);
    expect([(await lineOf(id))!.qty, await lineOf(part)]).toEqual([6, undefined]);

    const seen = (await lineOf(id))!.version;
    const both = await Promise.all([world.gm, world.playerA].map((person) => rpc(person, 'mark_condition', { line: id, how_many: 6, custom_name: 'Damp', seen_version: seen })));
    expect(both.map((r) => r.error?.code ?? 'done').sort()).toEqual(['GR409', 'done']);
    const [mark] = (await lineOf(id))!.conditions as Row[];
    const off = await Promise.all([world.gm, world.playerA].map((person) => rpc(person, 'end_condition', { line: id, condition_id: mark!.id })));
    expect(off.map((r) => r.error?.code ?? 'done').sort()).toEqual(['GR409', 'done']);
  });

  it('keeps a part marked off a magic item’s line tied to that magic item', async () => {
    const id = await freshLine({ qty: 3 });
    // The row as a send of a shown row leaves it; only its lines matter here. The table is written by the database alone.
    runSql(
      sqlTarget(),
      `insert into public.magic_items (campaign_id, source, pack_id, spot, face, name, line_ids)
       values ('${world.campaignId}', 'npc:ferryman', '${packId}', 0, 'Pale hooks', 'Pale hooks', array['${id}'::uuid]);`,
    );
    const part = await ok(world.playerA, markCondition, { line: { id, carrier: wren() }, qty: 1, condition: BENT });
    // The part is the magic item too: a row naming both lines, or neither, is what this finds.
    const tied = `if not exists (select 1 from public.magic_items m where m.line_ids = array['${id}'::uuid, '${part}'::uuid]) then raise exception 'not tied'; end if;`;
    expect(() => runSql(sqlTarget(), `do $tied$ begin ${tied} end $tied$;`)).not.toThrow();
  });

  it('puts a split part back only into a stack marked as it was, and holds the list to its shape', async () => {
    const id = await freshLine({ qty: 5 });
    const line = { id, carrier: wren() };
    const given = await ok(world.playerA, moveItem, { line, to: carrier(world.ashId, world.playerB), qty: 2, of: 5 });
    await ok(world.playerA, markCondition, { line, qty: 3, condition: BENT });
    const refused = await undo(world.playerA, (await linesOf('inventory.move', id))[0]!.id);
    expect(refused).toMatchObject({ ok: false, message: 'It’s changed since, so it can’t go back.'.replaceAll('’', "'") });
    expect([(await lineOf(id))!.qty, (await lineOf(given.id))!.qty]).toEqual([3, 2]);

    for (const conditions of [{}, 'bent', Array.from({ length: 21 }, (_, i) => ({ id: `c${i}`, name: 'Worn' }))]) {
      expect((await world.admin.from('inventory_lines').update({ conditions }).eq('id', id)).error?.code).toBe('23514');
    }
    for (let i = 1; i < 20; i += 1) must(await rpc(world.playerA, 'mark_condition', { line: id, how_many: 3, custom_name: `Worn ${i}` }));
    expect((await rpc(world.playerA, 'mark_condition', { line: id, how_many: 3, custom_name: 'Worn out' })).error?.message).toBe('A thing has 20 conditions at most.');
  });
});
