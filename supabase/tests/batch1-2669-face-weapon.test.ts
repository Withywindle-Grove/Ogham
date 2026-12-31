// #2669 (hard rule 5): an unidentified magic weapon reads as a weapon before its magic is told, as a plain weapon does; and
// #1636: a homebrew item saved without `startsUnidentified` is no longer masked
// (supabase/migrations/20270102001380_batch1_2669_1636_unidentified_items.sql). TEST project or a local stack only; invented
// names (a Reed pike and a Mire flask in "magic-misc", a Fen spear made on a base, Eel arrows in "magic-arrows").
//
// Purposes, each a test below:
//   W1 A hidden magic weapon in "magic-misc" gives its player the category `weapon`, on the line, its copy, the log and the
//      entry, with no "magic" in it; the player's device draws the same icon kind before and after the tell; the GM's read
//      names the true category; a tell brings it back, and a hide puts `weapon` back.
//   W2 Its name with no "appears as" is the word of `weapon` too, as a plain weapon's, on the line and in the entry a player
//      reads, after an edit of its look and after a tell and a hide; and a second one joins the first in one stack.
//   W3 `magic-weapon`, `magic` alone, magic arrows, a thing made on a base and a magic thing with no attack numbers read as
//      before; a plain flask with attack numbers keeps its own category.
//   W4 The entry deleted: the GM's read still names the true category, and a player's shows `weapon`.
//   R  The rewrite of the stored rows, replayed: a hidden line from before, in play and thrown away, shows `weapon`, its log
//      lines too, and its name the word of `weapon` where it was the old word; a look the GM typed that is the old word
//      stays; a line told is left as it is, but for a name that is the old word, and an Undo of its tell, or a hide,
//      shows `weapon` and its word, never the old one; a line whose name is told and magic hidden again shows `weapon` and
//      keeps its true name; a plain line and its log are left as they are; the GM's read of the true category is unchanged; run again, nothing changes.
//   H1 A homebrew item saved without `startsUnidentified` and with nothing else changed: a player reads it unmasked, and no
//      player reads the log line of that save. Its Undo is refused with a reason; a save with the mark masks it again.
//   H2 The same for a `gmOnly` list that names a part the item has not, and for an Update of a pack.
//   H3 A save that changes nothing writes nothing and logs nothing, the item still masked.
//   H4 A kept entry marked removed keeps its hidden part.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addItem, editItemLook, loadInventory, removeItem, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { isWeaponByKind } from '../../src/modules/inventory/packView.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/20270102001380_batch1_2669_1636_unidentified_items.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;
/** The migration's own rewrite, the block between its two marker lines. */
const REWRITE = MIGRATION.slice(MIGRATION.indexOf('-- The rewrite (#2669)'), MIGRATION.indexOf('-- The rewrite ends.'));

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

const ATTACK = { damage: '1d8' };
const ITEMS = [
  { id: 'pike-1', name: 'Pike of the ninth heron', category: 'magic-misc', appearsAs: 'Reed pike', weapon: ATTACK },
  { id: 'pike-2', name: 'Pike of the tenth heron', category: 'magic-misc', weapon: ATTACK, stack: 5 },
  { id: 'pike-3', name: 'Pike of the last heron', category: 'magic-misc', appearsAs: 'Long pike', weapon: ATTACK },
  { id: 'pike-4', name: 'Pike of the drowned heron', category: 'magic-misc', weapon: ATTACK },
  { id: 'pike-5', name: 'Misc', category: 'magic-misc', weapon: ATTACK },
  { id: 'blade-1', name: 'Blade of the still weir', category: 'magic-weapon', weapon: ATTACK },
  { id: 'odd-1', name: 'Oddity of the drowned bell', category: 'magic', appearsAs: 'Oddity', weapon: ATTACK },
  { id: 'arrow-1', name: 'Arrows of the grey eel', category: 'magic-arrows', weapon: { magicBonus: 1 } },
  { id: 'spear-1', name: 'Spear of the low fen', category: 'magic-misc', baseId: 'spear', weapon: ATTACK },
  { id: 'idol-1', name: 'Idol of the cold reed', category: 'magic-misc', appearsAs: 'Small idol' },
  { id: 'spear', name: 'Spear', category: 'weapon', weapon: ATTACK },
  { id: 'flask', name: 'Mire flask', category: 'misc', weapon: ATTACK },
].map((item) => (item.category.includes('magic') ? { ...item, startsUnidentified: true } : item));

const packOf = (version: string, items: unknown[]) => {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Reed pikes', version }, items }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const refOf = (line: { id: string; version?: number }) => ({ id: line.id, carrier: wren() });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0];
const eventsOn = async (person: Person, target: string) =>
  must(await person.db.from('events').select('id, type, before, after').eq('campaign_id', world.campaignId).eq('target_id', target).order('seq'));
/** All that a person reads of a line: its row and its log lines. */
const sees = async (person: Person, id: string) => JSON.stringify({ line: await lineRow(person, id), log: await eventsOn(person, id) });
const pack = async (key: string) =>
  ok(as(world.gm, addItem, { carrier: wren(), item: { libraryEntryId: entries[key]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' }));
const categoryOf = async (person: Person, id: string) => {
  const row = await lineRow(person, id);
  return [row.category as string, (row.item_data as { category?: unknown }).category];
};
/** Whether the person's device draws the line as a weapon (its icon, and Wield or Hold). */
const drawnAsWeapon = async (person: Person, id: string) => {
  const line = (await loadInventory(asDb(person), world.campaignId))!.lines.find((l) => l.id === id);
  return line ? isWeaponByKind(line) : null;
};
const trueCategoryOf = async (id: string) =>
  (must(await world.gm.db.rpc('line_true_categories', { campaign: world.campaignId })) as { line_id: string; category: string }[]).find((t) => t.line_id === id)?.category;
const playerEntry = async (id: string) =>
  (must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId })) as { id: string; name: string; data: Record<string, unknown> }[]).find((e) => e.id === id);
const tell = async (id: string, fact: 'magic' | 'name') => ok(as(world.gm, tellItem, { line: refOf(await lineRow(world.gm, id)), fact }));

beforeAll(async () => {
  world = await buildWorld();
  packId = await ok(as(world.gm, importPack, { pack: packOf('1', ITEMS) }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('an unidentified magic weapon reads as a weapon (#2669)', () => {
  it('W1 shows `weapon` until its magic is told, and again once it is hidden', async () => {
    const { id } = await pack('pike-1');
    expect(await categoryOf(world.playerA, id)).toEqual(['weapon', 'weapon']);
    expect(await drawnAsWeapon(world.playerA, id)).toBe(true);
    for (const person of [world.playerA, world.playerB]) expect(await sees(person, id)).not.toMatch(/magic-misc|"misc"|ninth heron/);
    expect(await playerEntry(entries['pike-1']!)).toMatchObject({ name: 'Reed pike', data: { category: 'weapon' } });
    expect(await trueCategoryOf(id)).toBe('magic-misc');

    await tell(id, 'magic');
    expect(await categoryOf(world.playerA, id)).toEqual(['magic-misc', 'magic-misc']);
    expect(await drawnAsWeapon(world.playerA, id)).toBe(true);

    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, id)), fact: 'magic' }));
    expect(await categoryOf(world.playerA, id)).toEqual(['weapon', 'weapon']);
    expect(await trueCategoryOf(id)).toBe('magic-misc');
  });

  it('W2 is named by the word of `weapon`, and a second one joins it', async () => {
    const first = await pack('pike-2');
    const named = async () => (await lineRow(world.playerA, first.id)).name as string;
    expect(await named()).toBe('Weapon');
    expect((await playerEntry(entries['pike-2']!))?.name).toBe('Weapon');
    const second = await pack('pike-2');
    expect(second.id).toBe(first.id);
    expect((await lineRow(world.playerA, first.id)).qty).toBe(2);

    const look = async (appearsAs: string) => ok(as(world.gm, editItemLook, { line: refOf(await lineRow(world.gm, first.id)), appearsAs, noticed: '' }));
    await look('Wet pike');
    expect(await named()).toBe('Wet pike');
    await look('');
    expect(await named()).toBe('Weapon');
    await tell(first.id, 'name');
    expect(await named()).toBe('Pike of the tenth heron');
    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, first.id)), fact: ['name', 'magic'] }));
    expect(await named()).toBe('Weapon');
    expect(await categoryOf(world.playerA, first.id)).toEqual(['weapon', 'weapon']);
  });

  it('W3 leaves every other face as it was', async () => {
    const shown: Record<string, unknown> = {};
    for (const key of ['blade-1', 'odd-1', 'arrow-1', 'spear-1', 'idol-1', 'flask']) shown[key] = await categoryOf(world.playerA, (await pack(key)).id);
    expect(shown).toEqual({
      'blade-1': ['weapon', 'weapon'], 'odd-1': ['', ''], 'arrow-1': ['arrows', 'arrows'], 'spear-1': ['misc', 'misc'], 'idol-1': ['misc', 'misc'], flask: ['misc', 'misc'],
    });
  });
});

/** A hidden pike as the database stored it before the migration: the old word on the row, its copy, its name and its log lines. */
const asBefore = (lineId: string) => {
  const old = (s: string) => `case when ${s} ->> 'category' = 'weapon' then '{"category": "misc"}'::jsonb else '{}'::jsonb end
    || case when ${s} #>> '{item_data,category}' = 'weapon'
         then jsonb_build_object('item_data', (${s} -> 'item_data') || '{"category": "misc"}'::jsonb) else '{}'::jsonb end
    || case when ${s} ->> 'name' = 'Weapon' then '{"name": "Misc"}'::jsonb else '{}'::jsonb end`;
  runSql(
    sqlTarget(),
    `do $seed$ begin
  alter table public.inventory_lines disable trigger user;
  update public.inventory_lines set category = 'misc', item_data = item_data || '{"category": "misc"}'::jsonb,
    name = case when name = 'Weapon' then 'Misc' else name end where id = '${lineId}';
  update public.events set before = before || ${old('before')}, after = after || ${old('after')}
  where target_table = 'inventory_lines' and target_id = '${lineId}';
  set constraints all immediate;
  alter table public.inventory_lines enable trigger user;
end $seed$;`,
  );
};

describe('the rewrite of the stored rows (#2669)', () => {
  it('R changes the hidden lines alone, and a second run changes nothing', async () => {
    expect(REWRITE).toMatch(/^-- The rewrite \(#2669\)\r?\ndo \$rewrite\$/);
    const [looked, thrown, told, plain] = [await pack('pike-1'), await pack('pike-1'), await pack('pike-3'), await pack('flask')];
    const worded = (await pack('pike-2')).id;
    // Told with no look of its own: a tell of its magic leaves its name the old word.
    const bare = await pack('pike-4');
    // Its true name told and its magic hidden again, then thrown away; its true name is the old word itself.
    const named = await pack('pike-5');
    await tell(named.id, 'name');
    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, named.id)), fact: 'magic' }));
    asBefore(named.id);
    await ok(as(world.playerA, removeItem, { line: refOf(await lineRow(world.gm, named.id)), qty: 1, of: 1 }));
    const typed = await pack('pike-1');
    await ok(as(world.gm, editItemLook, { line: refOf(await lineRow(world.gm, typed.id)), appearsAs: 'Misc', noticed: '' }));
    for (const id of [looked.id, thrown.id, told.id, worded, typed.id, bare.id]) asBefore(id);
    expect((await lineRow(world.playerA, worded)).name).toBe('Misc');
    await tell(told.id, 'magic');
    await tell(bare.id, 'magic');
    expect(await lineRow(world.playerA, bare.id)).toMatchObject({ category: 'magic-misc', name: 'Misc' });
    await ok(as(world.playerA, removeItem, { line: refOf(await lineRow(world.gm, thrown.id)), qty: 1, of: 1 }));
    // The old word reads as hidden to the player and as the true category to the GM, before the rewrite too.
    expect(await drawnAsWeapon(world.playerA, looked.id)).toBe(false);
    expect(await trueCategoryOf(looked.id)).toBe('magic-misc');
    const untouched = async () => [await lineRow(world.gm, told.id), await lineRow(world.gm, plain.id), await eventsOn(world.gm, plain.id)];
    const before = await untouched();
    const lines = async () => must(await world.gm.db.from('events').select('id').eq('campaign_id', world.campaignId)).length;
    const count = await lines();

    runSql(sqlTarget(), REWRITE);

    expect(await categoryOf(world.playerA, looked.id)).toEqual(['weapon', 'weapon']);
    expect(await drawnAsWeapon(world.playerA, looked.id)).toBe(true);
    for (const id of [looked.id, thrown.id, worded]) {
      for (const person of [world.playerA, world.playerB]) expect(await sees(person, id)).not.toMatch(id === worded ? /"misc"|"Misc"/ : /"misc"|magic-misc/);
    }
    expect((await lineRow(world.playerA, looked.id)).name).toBe('Reed pike');
    expect((await lineRow(world.playerA, worded)).name).toBe('Weapon');
    expect(await lineRow(world.playerA, typed.id)).toMatchObject({ category: 'weapon', name: 'Misc', appears_as: 'Misc' });
    expect(await trueCategoryOf(looked.id)).toBe('magic-misc');
    expect(await untouched()).toEqual(before);
    expect(await lines()).toBe(count);

    const all = async () => JSON.stringify([
      must(await world.gm.db.from('inventory_lines').select('*').eq('campaign_id', world.campaignId).order('id')),
      must(await world.gm.db.from('events').select('*').eq('campaign_id', world.campaignId).order('seq')),
    ]);
    const once = await all();
    runSql(sqlTarget(), REWRITE);
    expect(await all()).toBe(once);

    const removal = (await eventsOn(world.gm, named.id)).at(-1);
    expect(removal).toMatchObject({ after: null, before: { identified: true, category: 'weapon', name: 'Misc', item_data: { category: 'weapon' } } });

    // An Undo of the tell from before the rewrite.
    expect(await lineRow(world.playerA, bare.id)).toMatchObject({ category: 'magic-misc', name: 'Weapon' });
    for (const id of [told.id, bare.id]) {
      const tellLine = (await eventsOn(world.gm, id)).find((e) => e.type === 'inventory.tell');
      await ok(as(world.gm, undoChange, { eventId: tellLine!.id as string, campaignId: world.campaignId, authorUserId: world.gm.id }));
      expect(await categoryOf(world.playerA, id)).toEqual(['weapon', 'weapon']);
      expect(await sees(world.playerA, id)).not.toMatch(/"misc"|"Misc"|magic-misc/);
    }
    // Told and hidden again.
    await tell(bare.id, 'magic');
    await ok(as(world.gm, untellItem, { line: refOf(await lineRow(world.gm, bare.id)), fact: 'magic' }));
    expect(await lineRow(world.playerA, bare.id)).toMatchObject({ category: 'weapon', name: 'Weapon' });
  });
});

describe('a save that takes off all that was hidden (#1636)', () => {
  const save = (data: Record<string, unknown>) => ok(as(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind: 'item' as const, data }));
  const homebrew = async (id: string) =>
    must(await world.gm.db.from('library_entries').select('id, pack_id, version:name, packs!inner(campaign_id)').eq('packs.campaign_id', world.campaignId).eq('pack_entry_id', id).single());
  const logCount = async () => must(await world.gm.db.from('events').select('id').eq('campaign_id', world.campaignId)).length;

  it('H1 opens the item, its log line the GM’s, and a save with the mark masks it again', async () => {
    const lamp = { id: 'mere-lamp', name: 'Lamp of the mere', category: 'gear', appearsAs: 'Old lamp' };
    await save({ ...lamp, startsUnidentified: true });
    const { id } = await homebrew('mere-lamp');
    expect((await playerEntry(id as string))?.name).toBe('Old lamp');
    await save(lamp);
    expect((await playerEntry(id as string))?.name).toBe('Lamp of the mere');
    const log = async (person: Person) =>
      must(await person.db.from('events').select('id, type').eq('campaign_id', world.campaignId).eq('target_id', id as string).order('seq'));
    expect(await log(world.playerA)).toEqual([]);
    const saves = await log(world.gm);
    expect(saves.at(-1)?.type).toBe('homebrew.save');
    // The save took a hidden part away, and an Undo never makes one again: it says so, and the GM marks the item again.
    const undone = await as(world.gm, undoChange, { eventId: saves.at(-1)!.id as string, campaignId: world.campaignId, authorUserId: world.gm.id });
    expect(undone).toMatchObject({ ok: false, message: 'Making or deleting things can\'t be undone.' });
    await save({ ...lamp, startsUnidentified: true });
    expect((await playerEntry(id as string))?.name).toBe('Old lamp');
  });

  it('H2 also for a list that names a part the item has not, and for a pack’s Update', async () => {
    const cup = { id: 'mere-cup', name: 'Cup of the mere', category: 'gear' };
    await save({ ...cup, gmOnly: ['notes'] });
    const { id } = await homebrew('mere-cup');
    const hidden = async (entry: string) => must(await world.gm.db.from('library_entry_secrets').select('data').eq('id', entry));
    expect(await hidden(id as string)).toHaveLength(1);
    await save(cup);
    expect(await hidden(id as string)).toEqual([]);

    const items = ITEMS.map((item) => (item.id === 'idol-1' ? { ...item, startsUnidentified: undefined } : item));
    expect((await playerEntry(entries['idol-1']!))?.name).toBe('Small idol');
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf('2', items) }));
    expect((await playerEntry(entries['idol-1']!))?.name).toBe('Idol of the cold reed');
    expect((await playerEntry(entries['pike-1']!))?.name).toBe('Reed pike');
  });

  it('H3 writes and logs nothing for a save that changes nothing', async () => {
    const ring = { id: 'mere-ring', name: 'Ring of the mere', category: 'gear', appearsAs: 'Thin ring', startsUnidentified: true };
    await save(ring);
    const { id } = await homebrew('mere-ring');
    const count = await logCount();
    await save(ring);
    expect(await logCount()).toBe(count);
    expect((await playerEntry(id as string))?.name).toBe('Thin ring');
  });

  it('H4 keeps the hidden part of an entry marked removed', async () => {
    runSql(sqlTarget(), `update public.library_entries set removed = true where id = '${entries['blade-1']}'`);
    expect(must(await world.gm.db.from('library_entry_secrets').select('data').eq('id', entries['blade-1']!))).toEqual([{ data: { startsUnidentified: true } }]);
  });
});

describe('the entry deleted (#2669)', () => {
  it('W4 leaves the true category with the GM, and `weapon` with the player', async () => {
    const { id } = await pack('pike-3');
    runSql(sqlTarget(), `delete from public.library_entries where id = '${entries['pike-3']}'`);
    expect(await trueCategoryOf(id)).toBe('magic-misc');
    expect(await categoryOf(world.playerA, id)).toEqual(['weapon', 'weapon']);
  });
});
