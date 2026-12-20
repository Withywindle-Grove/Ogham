// Pack 10b fix round 3 (supabase/migrations/20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql; the second
// delta review of PR 1060, findings 1 and 2; Francis's ruling (a), 2026-12-20; hard rules 4 and 5). Tests on what the
// database stores and sends, never on what a screen draws. TEST project or a local stack only; invented names (Wren and
// Ash of the Ember Hollow: a Wand of the cinder moth in "magic-wand", whose word is "Wand of power"; a Lantern of the
// hollow ember in "misc-magic"; a Bell of the sleeping fox in "magic" alone; Ember-moth arrows in "magic-arrows"; none
// with an "appears as", so each is named by its category's word).
//
// Purposes, each a test below:
//   F1 A hidden magic wand made with no "appears as" is named by its face's word ("Wand"), never the true category's
//      ("Wand of power"): no read of a player's (row or log) holds the true category, its word or the true name.
//   F2 A category whose magic word is not first ("misc-magic") is magic: the line carries "misc" and the word "Misc",
//      and "That it's magic" is a fact the GM can tell (the true category comes back; the name stays "Misc").
//   F3 A category that is only "magic" shows no word: no category on the line or its copy, and the name "Item".
//   F4 A player's read of the entries (public.campaign_library) names each by its face's word and carries the face's
//      category.
//   F5 A hide: the true name hidden while the spark stays told names it by the true category's word (the player knows
//      it is magic); hiding "magic" then names it by the face's word; hiding both at once does too. No read of a
//      player's holds the truth while the hide stands.
//   F6 The look's edit: an emptied "appears as" names it by the face's word.
//   G1 A tell the GM undoes (rather than hides): the lines made between the tell and its Undo that held the told charges
//      (a charge used, and its Undo) are the GM's; no read of a player's holds them or the truth; the GM reads them.
//   G2 A part merged back into its stack: "the true name" told on six arrows, two handed to Ash, handed back (the part
//      joins the stack and goes), then the true name and the spark hidden on the stack: the part's own log lines (its
//      making and its removal) are the GM's; no read of a player's holds the truth; the GM reads them.
//   E1 An entry that goes after its line was made: the GM's own read still names the true category (kept for the GM
//      alone); a player's names none; a tell of the charges on the line leaves the face's category.
//   J1 (fix 3b, 20261219230000) The same hidden arrows with no "appears as" added twice to one carrier join one stack,
//      named by the face's word.
//   R  The one rewrite, replayed (its block between its two marker lines): lines as the database stored them before it
//      (the true category, and its word as the name) read as the face after it: in play with the entry gone (R1), thrown
//      away with the entry gone (R2), in play in "misc-magic" with its entry there (R3); the GM's read names the true
//      category of each (R4); run again, nothing changes (R5); the thrown-away line's removal undone comes back as the
//      face, its truth still the GM's (R6).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { useCharge } from '../../src/modules/inventory/charges.ts';
import { addItem, editItemLook, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;
/** The migration's own rewrite, the block between its two marker lines. */
const REWRITE = MIGRATION.slice(MIGRATION.indexOf('-- The rewrite (fix 3)'), MIGRATION.indexOf('-- The rewrite ends.'));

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
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const refOf = (line: { id: string; version?: number }, carrier: CarrierRef = wren()) => ({ id: line.id, carrier });

const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0];
type LogLine = { id: string; type: string; target_id: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
const eventsOn = async (person: Person, target: string) =>
  must(await person.db.from('events').select('id, type, target_id, before, after').eq('campaign_id', world.campaignId).eq('target_id', target).order('seq')) as LogLine[];
/** What a reader can read of a line: the row, and every log line on it. */
const sees = async (person: Person, lineId: string) => JSON.stringify({ line: (await lineRow(person, lineId)) ?? null, log: await eventsOn(person, lineId) });
const leaksIn = (value: string, secrets: readonly string[]) => secrets.filter((word) => value.includes(word));

const WAND = ['magic-wand', 'Wand of power', 'Wands of power', 'cinder moth'];
const LANTERN = ['misc-magic', 'Wondrous oddment', 'hollow ember'];
const BELL = ['Enchanted thing', 'sleeping fox'];
const ARROWS = ['magic-arrows', 'Arrow of power', 'Arrows of power', 'Ember-moth'];

const pack = async (key: string, carrier: CarrierRef = wren(), qty = 1) =>
  ok(as(world.gm, addItem, { carrier, item: { libraryEntryId: entries[key]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' }));
const trueCategories = async (person: Person) =>
  must(await person.db.rpc('line_true_categories', { campaign: world.campaignId })) as { line_id: string; category: string }[];
const truthOf = async (lineId: string) => (await trueCategories(world.gm)).find((r) => r.line_id === lineId)?.category;
const faceOf = async (person: Person, id: string) => {
  const row = await lineRow(person, id);
  return { name: row.name as string, column: row.category as string, copy: (row.item_data as { category?: unknown }).category };
};
const lastOfType = async (lineId: string, type: string) => (await eventsOn(world.gm, lineId)).filter((e) => e.type === type).pop()!;
const undo = (eventId: string) => ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: world.gm.id }));
const forPlayers = async (lineId: string, secrets: readonly string[]) => {
  for (const person of [world.playerA, world.playerB]) expect(leaksIn(await sees(person, lineId), secrets)).toEqual([]);
};

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Ember Hollow Rules' },
      rulesSets: [
        {
          id: 'hollow-rules',
          name: 'Hollow rules',
          itemCategories: [
            { id: 'magic-wand', name: 'Wands of power', singular: 'Wand of power', unidentified: true },
            { id: 'misc-magic', name: 'Wondrous oddments', singular: 'Wondrous oddment', unidentified: true },
            { id: 'magic', name: 'Enchanted things', singular: 'Enchanted thing', unidentified: true },
            { id: 'magic-arrows', name: 'Arrows of power', singular: 'Arrow of power', unidentified: true },
          ],
        },
      ],
      items: [
        { id: 'wand-01', name: 'Wand of the cinder moth', category: 'magic-wand' },
        { id: 'odd-02', name: 'Lantern of the hollow ember', category: 'misc-magic' },
        { id: 'bell-03', name: 'Bell of the sleeping fox', category: 'magic' },
        { id: 'arrows-04', name: 'Ember-moth arrows', category: 'magic-arrows', stack: 20 },
        { id: 'wand-05', name: 'Wand of the ash wren', category: 'magic-wand' },
        { id: 'wand-06', name: 'Wand of the grey heron', category: 'magic-wand' },
        { id: 'wand-07', name: 'Wand of the reed bittern', category: 'magic-wand' },
        { id: 'odd-08', name: 'Lantern of the low marsh', category: 'misc-magic' },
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

describe("F. a hidden magic item's face never names its magic category (finding 1)", () => {
  it("F1: a hidden wand with no \"appears as\" is named by its face's word; no read of a player's holds the truth", async () => {
    const wand = await pack('wand-01');
    expect(await faceOf(world.playerA, wand.id)).toEqual({ name: 'Wand', column: 'wand', copy: 'wand' });
    await forPlayers(wand.id, WAND);
    expect(await truthOf(wand.id)).toBe('magic-wand');
    expect(await trueCategories(world.playerA)).toEqual([]);
  });

  it('F2: a category whose magic word is not first is magic: the face, and "magic" a fact the GM can tell', async () => {
    const lantern = await pack('odd-02');
    expect(await faceOf(world.playerA, lantern.id)).toEqual({ name: 'Misc', column: 'misc', copy: 'misc' });
    await forPlayers(lantern.id, LANTERN);
    expect(await truthOf(lantern.id)).toBe('misc-magic');
    expect(await ok(as(world.gm, tellItem, { line: refOf(lantern), fact: 'magic' }))).toBeTruthy();
    // Telling "magic" alone leaves the face's word as the name (tell_item renames only when the true name is told), while
    // a hide of the true name with the spark told names it by the true category's word (F5): the driver's ⚑ on fix 3.
    expect(await lineRow(world.playerA, lantern.id)).toMatchObject({ name: 'Misc', category: 'misc-magic', revealed_fields: ['magic'] });
  });

  it('F3: a category that is only "magic" shows no word: no category, and the name "Item"', async () => {
    const bell = await pack('bell-03');
    expect(await faceOf(world.playerA, bell.id)).toEqual({ name: 'Item', column: '', copy: '' });
    await forPlayers(bell.id, BELL);
    expect(await truthOf(bell.id)).toBe('magic');
  });

  it("F4: a player's read of the entries names each by its face's word, with the face's category", async () => {
    await pack('wand-01');
    await pack('bell-03');
    const library = must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId, packs: [packId] })) as { kind: string; pack_entry_id: string; name: string; data: Record<string, unknown> }[];
    const entry = (id: string) => library.find((r) => r.pack_entry_id === id);
    expect(entry('wand-01')).toMatchObject({ name: 'Wand', data: { category: 'wand' } });
    expect(entry('odd-02')).toMatchObject({ name: 'Misc', data: { category: 'misc' } });
    expect(entry('bell-03')).toMatchObject({ name: 'Item', data: { category: '' } });
    expect(leaksIn(JSON.stringify(library.filter((r) => r.kind === 'item')), [...WAND, ...LANTERN, ...BELL])).toEqual([]);
  });

  it("F5: a hide names it by the face's word once \"magic\" is hidden; no read of a player's holds the truth", async () => {
    const wand = await pack('wand-01');
    await ok(as(world.gm, tellItem, { line: refOf(wand), fact: 'name' }));
    expect(await lineRow(world.playerA, wand.id)).toMatchObject({ name: 'Wand of the cinder moth', category: 'magic-wand' });
    // The true name hidden, the spark still told: the player knows it is magic, so the true category's word is right.
    await ok(as(world.gm, untellItem, { line: refOf(wand), fact: 'name' }));
    expect(await lineRow(world.playerA, wand.id)).toMatchObject({ name: 'Wand of power', identified: false, revealed_fields: ['magic'], category: 'magic-wand' });
    await ok(as(world.gm, untellItem, { line: refOf(wand), fact: 'magic' }));
    expect(await faceOf(world.playerA, wand.id)).toEqual({ name: 'Wand', column: 'wand', copy: 'wand' });
    await forPlayers(wand.id, WAND);
    expect(leaksIn(await sees(world.gm, wand.id), ['cinder moth'])).toEqual(['cinder moth']);
    // Both hidden at once.
    const other = await pack('wand-01');
    await ok(as(world.gm, tellItem, { line: refOf(other), fact: 'name' }));
    await ok(as(world.gm, untellItem, { line: refOf(other), fact: ['name', 'magic'] }));
    expect(await faceOf(world.playerA, other.id)).toEqual({ name: 'Wand', column: 'wand', copy: 'wand' });
    await forPlayers(other.id, WAND);
  });

  it("F6: the look's edit: an emptied \"appears as\" names it by the face's word", async () => {
    const wand = await pack('wand-01');
    await ok(as(world.gm, editItemLook, { line: refOf(wand), appearsAs: 'Charred stick', noticed: '' }));
    expect((await lineRow(world.playerA, wand.id)).name).toBe('Charred stick');
    await ok(as(world.gm, editItemLook, { line: refOf(await lineRow(world.gm, wand.id)), appearsAs: '', noticed: '' }));
    expect(await faceOf(world.playerA, wand.id)).toEqual({ name: 'Wand', column: 'wand', copy: 'wand' });
    await forPlayers(wand.id, WAND);
  });
});

describe("G. a tell undone, and a part merged back, keep what was told the GM's (finding 2)", () => {
  it("G1: the lines between a tell and its Undo that held the told charges are the GM's", async () => {
    const wand = await pack('wand-01');
    must(await world.admin.from('inventory_lines').update({ charges_hidden: true }).eq('id', wand.id).select('id'));
    must(await world.admin.from('inventory_line_secrets').insert({ id: wand.id, campaign_id: world.campaignId, charges_total: 3 }).select('id'));
    await ok(as(world.gm, tellItem, { line: refOf(await lineRow(world.gm, wand.id)), fact: 'charges' }));
    expect(await lineRow(world.playerA, wand.id)).toMatchObject({ charges_left: 3, category: 'magic-wand' });
    await ok(as(world.playerA, useCharge, { line: refOf(await lineRow(world.gm, wand.id)), hidden: false }));
    await undo((await lastOfType(wand.id, 'inventory.useCharge')).id);
    // The log lines that hold a told count (a number, not the null of a count still hidden).
    const holdsCount = (log: LogLine[]) => log.filter((e) => typeof e.before?.charges_left === 'number' || typeof e.after?.charges_left === 'number').map((e) => e.type);
    // Before the tell's Undo, the charge's lines hold the told count for the player (it was told then).
    expect(holdsCount(await eventsOn(world.playerA, wand.id))).toContain('inventory.useCharge');
    await undo((await lastOfType(wand.id, 'inventory.tell')).id);
    expect(await lineRow(world.playerA, wand.id)).toMatchObject({ name: 'Wand', category: 'wand', charges_hidden: true, charges_left: null });
    for (const person of [world.playerA, world.playerB]) expect(holdsCount(await eventsOn(person, wand.id))).toEqual([]);
    await forPlayers(wand.id, WAND);
    expect(holdsCount(await eventsOn(world.gm, wand.id))).toEqual(expect.arrayContaining(['inventory.tell', 'inventory.useCharge']));
  });

  it("G2: a part merged back into its stack: once the stack's truth is hidden, the part's lines are the GM's", async () => {
    const arrows = await pack('arrows-04', wren(), 6);
    await ok(as(world.gm, tellItem, { line: refOf(arrows), fact: 'name' }));
    const part = (await ok(as(world.playerA, moveItem, { line: refOf(await lineRow(world.gm, arrows.id)), to: ash(), qty: 2, of: 6 }))) as InventoryLine;
    expect(part.id).not.toBe(arrows.id);
    await ok(as(world.playerB, moveItem, { line: refOf(await lineRow(world.gm, part.id), ash()), to: wren(), qty: 2, of: 2 }));
    expect(await lineRow(world.gm, part.id)).toBeUndefined();
    expect(await lineRow(world.gm, arrows.id)).toMatchObject({ qty: 6 });
    // Before the hide, the part's lines hold the true name for the players (it was told then).
    expect(leaksIn(await sees(world.playerB, part.id), ['Ember-moth'])).toEqual(['Ember-moth']);
    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, arrows.id)), fact: ['name', 'magic'] }));
    expect(await faceOf(world.playerA, arrows.id)).toEqual({ name: 'Arrows', column: 'arrows', copy: 'arrows' });
    await forPlayers(part.id, ARROWS);
    await forPlayers(arrows.id, ARROWS);
    const gmLog = await eventsOn(world.gm, part.id);
    expect(gmLog.some((e) => e.before === null) && gmLog.some((e) => e.after === null)).toBe(true);
  });
});

describe('E. an entry that goes keeps its truth for the GM alone (ruling (a))', () => {
  it("E1: the entry deleted after the line was made: the GM's read names the true category; a tell of the charges leaves the face", async () => {
    const wand = await pack('wand-05');
    must(await world.admin.from('library_entries').delete().eq('id', entries['wand-05']!).select('id'));
    expect(await faceOf(world.playerA, wand.id)).toEqual({ name: 'Wand', column: 'wand', copy: 'wand' });
    expect(await truthOf(wand.id)).toBe('magic-wand');
    expect(await trueCategories(world.playerA)).toEqual([]);
    // Hidden charges told on a line whose entry is gone (the one fact that can be told there).
    must(await world.admin.from('inventory_lines').update({ charges_hidden: true }).eq('id', wand.id).select('id'));
    must(await world.admin.from('inventory_line_secrets').insert({ id: wand.id, campaign_id: world.campaignId, charges_total: 3 }).select('id'));
    await ok(as(world.gm, tellItem, { line: refOf(await lineRow(world.gm, wand.id)), fact: 'charges' }));
    expect(await lineRow(world.playerA, wand.id)).toMatchObject({ category: 'wand', charges_left: 3 });
    await forPlayers(wand.id, WAND);
    expect(await truthOf(wand.id)).toBe('magic-wand');
  });
});

describe('J. the same hidden thing added again joins its stack (fix 3b)', () => {
  it("J1: hidden arrows with no \"appears as\" added twice to Ash join one stack named by the face's word", async () => {
    const first = await pack('arrows-04', ash(), 6);
    expect(await faceOf(world.playerB, first.id)).toEqual({ name: 'Arrows', column: 'arrows', copy: 'arrows' });
    const second = await pack('arrows-04', ash(), 6);
    expect(second.id).toBe(first.id);
    expect(await lineRow(world.gm, first.id)).toMatchObject({ qty: 12, name: 'Arrows', category: 'arrows' });
  });
});

/** A snapshot rewritten as the database stored it before 20261219200000: the true category, and its word as the name. */
const OLD_SNAPSHOT = (column: string, trueCategory: string, faceWord: string, trueWord: string) => `case when jsonb_typeof(${column}) is distinct from 'object' then ${column} else ${column}
      || case when ${column} ? 'category' then jsonb_build_object('category', '${trueCategory}') else '{}'::jsonb end
      || case when jsonb_typeof(${column} -> 'item_data') = 'object' and (${column} -> 'item_data') ? 'category'
           then jsonb_build_object('item_data', (${column} -> 'item_data') || jsonb_build_object('category', '${trueCategory}')) else '{}'::jsonb end
      || case when ${column} ->> 'name' = '${faceWord}' then jsonb_build_object('name', '${trueWord}') else '{}'::jsonb end end`;
const asBefore = (lineId: string, trueCategory: string, faceWord: string, trueWord: string) =>
  runSql(
    sqlTarget(),
    `do $seed$ begin
  alter table public.inventory_lines disable trigger user;
  update public.inventory_lines set category = '${trueCategory}', item_data = item_data || jsonb_build_object('category', '${trueCategory}'),
    name = case when name = '${faceWord}' then '${trueWord}' else name end
  where id = '${lineId}';
  update public.events set before = ${OLD_SNAPSHOT('before', trueCategory, faceWord, trueWord)}, after = ${OLD_SNAPSHOT('after', trueCategory, faceWord, trueWord)}
  where target_table = 'inventory_lines' and target_id = '${lineId}';
  set constraints all immediate;
  alter table public.inventory_lines enable trigger user;
end $seed$;`,
  );
/** An entry deleted before the true category was kept: the entry and what its deletion kept, both gone. */
const goneBefore = (key: string) =>
  runSql(
    sqlTarget(),
    `do $gone$ begin
  delete from public.library_entries where id = '${entries[key]}';
  delete from private.kept_true_categories where pack_id = '${packId}' and pack_entry_id = '${key}';
end $gone$;`,
  );
const rewrite = () => runSql(sqlTarget(), REWRITE);

describe('R. the rewrite of lines already in play (ruling (a))', () => {
  it('replays the block, and every case reads as it should after it', async () => {
    expect(REWRITE).toMatch(/^-- The rewrite \(fix 3\)\r?\ndo \$rewrite\$/);
    const heron = await pack('wand-06');
    const bittern = await pack('wand-07');
    const marsh = await pack('odd-08');
    await ok(as(world.playerA, removeItem, { line: refOf(await lineRow(world.gm, bittern.id)), qty: 1, of: 1 }));
    // As the database stored them before: the true category, and its word as the name; two entries gone since.
    asBefore(heron.id, 'magic-wand', 'Wand', 'Wand of power');
    asBefore(bittern.id, 'magic-wand', 'Wand', 'Wand of power');
    asBefore(marsh.id, 'misc-magic', 'Misc', 'Wondrous oddment');
    goneBefore('wand-06');
    goneBefore('wand-07');
    expect(await sees(world.playerA, heron.id)).toContain('Wand of power');
    expect(await sees(world.playerA, bittern.id)).toContain('magic-wand');
    expect(await sees(world.playerA, marsh.id)).toContain('misc-magic');
    const heronLog = (await eventsOn(world.gm, heron.id)).length;

    rewrite();

    // R1: in play, its entry gone: the face, nothing deleted.
    expect(await faceOf(world.playerA, heron.id)).toEqual({ name: 'Wand', column: 'wand', copy: 'wand' });
    await forPlayers(heron.id, WAND);
    expect(await eventsOn(world.gm, heron.id)).toHaveLength(heronLog);
    // R2: thrown away, its entry gone: its removal's line reads the face.
    const removal = (await eventsOn(world.gm, bittern.id)).find((e) => e.after === null)!;
    expect(removal.before).toMatchObject({ name: 'Wand', category: 'wand', item_data: { category: 'wand' } });
    await forPlayers(bittern.id, WAND);
    // R3: in play in "misc-magic", its entry there.
    expect(await faceOf(world.playerA, marsh.id)).toEqual({ name: 'Misc', column: 'misc', copy: 'misc' });
    await forPlayers(marsh.id, LANTERN);
    // R4: the GM's own read names the true category of each line in play; a player's none.
    expect(await truthOf(heron.id)).toBe('magic-wand');
    expect(await truthOf(marsh.id)).toBe('misc-magic');
    expect(await trueCategories(world.playerA)).toEqual([]);
    // R5: run again, nothing changes.
    const after = { heron: await sees(world.gm, heron.id), bittern: await sees(world.gm, bittern.id), marsh: await sees(world.gm, marsh.id) };
    rewrite();
    expect({ heron: await sees(world.gm, heron.id), bittern: await sees(world.gm, bittern.id), marsh: await sees(world.gm, marsh.id) }).toEqual(after);
    // R6: the thrown-away wand brought back: the face, and its truth still the GM's.
    await undo(removal.id);
    expect(await faceOf(world.playerA, bittern.id)).toEqual({ name: 'Wand', column: 'wand', copy: 'wand' });
    expect(await truthOf(bittern.id)).toBe('magic-wand');
    // The block reads every line and log line of the project, and runs twice: slow on the shared test project.
  }, 300_000);
});
