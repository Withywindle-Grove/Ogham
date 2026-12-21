// Pack 10b follow-up (#1034; Francis's ⚑ 1 answered "Yes", 2026-12-19; hard rule 5): the stored rows of hidden magic
// items handed out before 20261219200000 are rewritten to the face's category, as that migration does going forward
// (supabase/migrations/20261219210000_pack10b_1034_category_rewrite_in_play.sql, its block replayed here between its two
// marker lines). TEST project or a local stack only; invented names (Wren carries a Dull band, truly the Band of the
// sunken mere, category "magic-ring"; a Plain band, truly the Band of the low reeds, is told "magic"; a Grey band, truly
// the Band of the drowned bell, was thrown away while hidden).
//
// Purposes, each a test below:
//   R1 An item handed out before the rewrite (its row, its copy and its log lines holding "magic-ring") shows the face
//      after it: the row and its copy read "ring", and no read of a player's (row or log) holds "magic-ring"; nothing is
//      deleted (the line and each of its log lines are still there).
//   R2 A told item keeps its true category: its row, its copy and its log lines are left as they were.
//   R3 The GM's true-category read is unchanged: it names "magic-ring" for the hidden band (and not the told one).
//   R4 A line thrown away while hidden: its removal's log line (the whole row) reads the face after the rewrite.
//   R5 The rewrite run again changes nothing.
//   R6 A hide that stood before the rewrite keeps the earlier lines that held the true name the GM's (part C is a read
//      rule, so it reads hides made before as after): the band told by name, then hidden again, then the rewrite: no read
//      of a player's holds the true name or "magic-ring".
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { addItem, removeItem, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20261219210000_pack10b_1034_category_rewrite_in_play.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;
/** The migration's own rewrite, the block between its two marker lines. */
const REWRITE = MIGRATION.slice(MIGRATION.indexOf('-- The rewrite (#1034)'), MIGRATION.indexOf('-- The rewrite ends.'));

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

let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const refOf = (line: { id: string; version?: number }) => ({ id: line.id, carrier: wren() });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0];
const eventsOn = async (person: Person, target: string) =>
  must(await person.db.from('events').select('id, type, before, after').eq('campaign_id', world.campaignId).eq('target_id', target).order('seq')) as {
    id: string; type: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null;
  }[];
const sees = async (person: Person, id: string) => JSON.stringify({ line: (await lineRow(person, id)) ?? null, log: await eventsOn(person, id) });
const pack = async (key: string) =>
  ok(as(world.gm, addItem, { carrier: wren(), item: { libraryEntryId: entries[key]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' }));
/** A line as the database stored it before 20261219200000: its true category on the row, its copy and its log lines. */
const asBefore = (lineId: string) =>
  runSql(
    sqlTarget(),
    `do $seed$ begin
  alter table public.inventory_lines disable trigger user;
  update public.inventory_lines set category = 'magic-ring', item_data = item_data || '{"category": "magic-ring"}'::jsonb where id = '${lineId}';
  update public.events set
    before = case when before ? 'category' then before || '{"category": "magic-ring"}'::jsonb else before end
      || case when jsonb_typeof(before -> 'item_data') = 'object' and (before -> 'item_data') ? 'category'
           then jsonb_build_object('item_data', (before -> 'item_data') || '{"category": "magic-ring"}'::jsonb) else '{}'::jsonb end,
    after = case when after ? 'category' then after || '{"category": "magic-ring"}'::jsonb else after end
      || case when jsonb_typeof(after -> 'item_data') = 'object' and (after -> 'item_data') ? 'category'
           then jsonb_build_object('item_data', (after -> 'item_data') || '{"category": "magic-ring"}'::jsonb) else '{}'::jsonb end
  where target_table = 'inventory_lines' and target_id = '${lineId}';
  set constraints all immediate;
  alter table public.inventory_lines enable trigger user;
end $seed$;`,
  );
const rewrite = () => runSql(sqlTarget(), REWRITE);
const categoryOf = async (person: Person, id: string) => {
  const row = await lineRow(person, id);
  return { column: row.category as string, copy: (row.item_data as { category?: unknown }).category };
};

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Sunken Mere Rules' },
      rulesSets: [{ id: 'mere-rules', name: 'Mere rules', itemCategories: [{ id: 'magic-ring', name: 'Rings of power', singular: 'Ring', unidentified: true }] }],
      items: [
        { id: 'ring-11', name: 'Band of the sunken mere', category: 'magic-ring', appearsAs: 'Dull band' },
        { id: 'ring-12', name: 'Band of the low reeds', category: 'magic-ring', appearsAs: 'Plain band' },
        { id: 'ring-13', name: 'Band of the drowned bell', category: 'magic-ring', appearsAs: 'Grey band' },
        { id: 'ring-14', name: 'Band of the still weir', category: 'magic-ring', appearsAs: 'Worn band' },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', packId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('the rewrite of hidden magic items already in play (#1034, ⚑ 1)', () => {
  it('replays the block, and every case reads as it should after it', async () => {
    expect(REWRITE).toMatch(/^-- The rewrite \(#1034\)\r?\ndo \$rewrite\$/);
    // Lines as the database stored them before the follow-up.
    const dull = await pack('ring-11');
    const plain = await pack('ring-12');
    const grey = await pack('ring-13');
    const worn = await pack('ring-14');
    for (const line of [dull, plain, grey, worn]) await asBefore(line.id);
    // The plain band is told "magic" (its true category, rightly); the grey band thrown away while hidden; the worn band
    // told by name, then its name hidden again (a hide that stands before the rewrite).
    await ok(as(world.gm, tellItem, { line: refOf(await lineRow(world.gm, plain.id)), fact: 'magic' }));
    await ok(as(world.playerA, removeItem, { line: refOf(await lineRow(world.gm, grey.id)), qty: 1, of: 1 }));
    await ok(as(world.gm, tellItem, { line: refOf(await lineRow(world.gm, worn.id)), fact: 'name' }));
    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, worn.id)), fact: ['name', 'magic'] }));
    await asBefore(worn.id);
    expect(await sees(world.playerA, dull.id)).toContain('magic-ring');
    expect(await sees(world.playerA, grey.id)).toContain('magic-ring');
    const dullLogBefore = (await eventsOn(world.gm, dull.id)).length;
    const plainBefore = { row: await lineRow(world.gm, plain.id), log: await eventsOn(world.gm, plain.id) };

    rewrite();

    // R1: the hidden band shows the face; nothing is deleted.
    expect(await categoryOf(world.playerA, dull.id)).toEqual({ column: 'ring', copy: 'ring' });
    for (const person of [world.playerA, world.playerB]) expect(await sees(person, dull.id)).not.toContain('magic-ring');
    expect(await eventsOn(world.gm, dull.id)).toHaveLength(dullLogBefore);
    // R2: the told band keeps its true category, row, copy and log alike.
    expect(await lineRow(world.gm, plain.id)).toEqual(plainBefore.row);
    expect(await eventsOn(world.gm, plain.id)).toEqual(plainBefore.log);
    expect(await categoryOf(world.playerA, plain.id)).toEqual({ column: 'magic-ring', copy: 'magic-ring' });
    // R3: the GM's own read still names the true category of the hidden band, and none for the told one.
    const truths = must(await world.gm.db.rpc('line_true_categories', { campaign: world.campaignId })) as { line_id: string; category: string }[];
    expect(truths.find((t) => t.line_id === dull.id)?.category).toBe('magic-ring');
    expect(truths.some((t) => t.line_id === plain.id)).toBe(false);
    expect(must(await world.playerA.db.rpc('line_true_categories', { campaign: world.campaignId }))).toEqual([]);
    // R4: the band thrown away while hidden: its removal's line reads the face.
    const removal = (await eventsOn(world.gm, grey.id)).find((e) => e.after === null)!;
    expect(removal.before).toMatchObject({ category: 'ring', item_data: { category: 'ring' } });
    expect(await sees(world.playerA, grey.id)).not.toContain('magic-ring');
    // R6: the hide that stood before: no read of a player's holds the true name or category.
    for (const person of [world.playerA, world.playerB]) {
      const read = await sees(person, worn.id);
      expect(read).not.toContain('magic-ring');
      expect(read).not.toContain('Band of the still weir');
    }
    // R5: run again, nothing changes.
    const after = { dull: await sees(world.gm, dull.id), grey: await sees(world.gm, grey.id), worn: await sees(world.gm, worn.id) };
    rewrite();
    expect({ dull: await sees(world.gm, dull.id), grey: await sees(world.gm, grey.id), worn: await sees(world.gm, worn.id) }).toEqual(after);
    // The block reads every line and log line of the project, and runs twice: slow on the shared test project.
  }, 300_000);
});
