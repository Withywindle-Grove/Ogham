// Ticket #2157 (hard rule 5; docs/07-content-packs.md, Links; after #2103): an item line, a status and a log line hold their
// own copy of a pack's words, and a link mark in it (`[[kind:id|label]]`) follows the players' rule. Migration
// …_fix_2157_link_marks_on_lines.sql. Tests on what the database sends, through the app's own commands. Invented names only.
//
// Purposes, each a test below:
//   M1 A line of a known item: its name is plain words, its notes keep the mark a player may open and give any other as its
//      label, a field's label too; the line and its log lines hold no id for either player, and part of it split off, handed
//      over and brought back by the Undo is the same.
//   M2 An unidentified item: its look and "noticed" are plain words, and its face keeps no mark at all.
//   M3 A tell of one power whose words hold a mark, then of the next, keeps both on the line; hidden again, each goes, and
//      the GM's Undo of the hide brings it back; told everything, nothing is left to tell; a told field whose label holds a
//      mark is found and hidden again.
//   M4 A line made before the change, with the marks still on it: the facts told of it read as told, the next tell keeps
//      them, a hide takes the hidden one off (a field whose label holds the mark on the line alone too), using up some of it logs no new name, and an Undo of a tell puts back the line
//      as it was.
//   M5 A stack made before the change and one more of the same item still join, identified or not; so do two made after it.
//   M6 A status from a condition with a secret part, one whose notes the GM shows, and an ordinary one: their names, notes
//      and levels are plain words for the players, and the GM's own copy keeps the marks.
//   M7 A secret name shown and hidden again leaves the players' log, with and without a mark in it.
//   M8 A homebrew entry that holds a mark, saved, changed and deleted: its log lines are the GM's alone, with the words as
//      written, and the Undo of a change gives the marks back; an entry without a mark keeps its line for everyone.
//   M9 A pack's Update line names its entries in plain words.
//   M10 A check's name, note and rolled row, and the words the GM shows for it, are plain words in the row, the log and the
//      players' read.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { toCharacterRef } from '../../src/modules/characters/commands.ts';
import { recordCheck, revealCheck, setCheckRoll, showCheckWords } from '../../src/modules/expedition/reminderPlay.ts';
import { addStatus, hideStatusPart, showStatusPart, toCharacterStatus } from '../../src/modules/expedition/statusPlay.ts';
import type { FactId } from '../../src/modules/inventory/hiddenFacts.ts';
import { addItem, moveItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;

/** The word no player may read: the id every mark below names, but the key's. */
const SECRET = 'false-abbot';
const MONK = `[[npc:${SECRET}|the monk]]`;
const KEY = '[[item:silver-key|the key]]';
const POWERS = [`Burns for ${MONK}`, 'Sings at dusk', `Fears ${MONK}`];
const PLAIN_POWERS = ['Burns for the monk', 'Sings at dusk', 'Fears the monk'];
const LABEL = `Sworn to ${MONK}`;

const pack = (version: string, more: Row = {}) => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Line Marks', version },
      items: [
        { id: 'silver-key', name: 'Silver key', category: 'gear' },
        { id: 'bone-flute', name: 'Bone flute', category: 'gear', forSale: false },
        {
          id: 'lamp',
          name: `Lamp of ${MONK}`,
          category: 'gear',
          stack: 5,
          notes: `Lost by ${MONK}; it hangs on ${KEY}, beside [[item:bone-flute|a flute]].`,
          fields: { [`Kept by ${MONK}`]: 'yes' },
        },
        {
          id: 'ring',
          name: `Ring of ${MONK}`,
          category: 'ring',
          startsUnidentified: true,
          appearsAs: `Dull ring of ${MONK}`,
          noticed: `Smells of ${MONK}.`,
          looks: `Worn like ${KEY} by ${MONK}.`,
          notes: `Made by ${MONK}.`,
          properties: POWERS,
          fields: { [LABEL]: `By ${MONK}` },
          gmOnly: [`fields.${LABEL}`],
        },
        { id: 'dart', name: `Dart of ${MONK}`, category: 'gear', stack: 20, startsUnidentified: true, appearsAs: `Thin dart of ${MONK}`, noticed: `Made by ${MONK}.` },
      ],
      conditions: [
        { id: 'fen-ill', name: `Ill from ${MONK}`, appearsAs: `Pale as ${MONK}`, notes: `Cured by ${MONK}.`, gmOnly: ['name'] },
        { id: 'fen-plain-ill', name: 'Fen shivers', appearsAs: 'Shaking', notes: 'Rest.', gmOnly: ['name'] },
        { id: 'fen-chill', name: 'Fen chill', notes: `Cured by ${MONK}.`, gmOnly: ['notes'] },
        { id: 'fen-damp', name: `Damp from ${MONK}`, notes: 'Dry off.' },
      ],
      spells: [{ id: 'hush', name: 'Hush', level: 1, description: 'Quiet.' }],
      ...more,
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

let world: World;
let packId = '';
let entries: Map<string, string>;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const holder = (actorId: string, owner: Person): CarrierRef => ({ campaignId: world.campaignId, actorId, locationId: null, ownerUserId: owner.id, archived: false });
const wren = () => holder(world.wrenId, world.playerA);
const add = (id: string, qty = 1) =>
  as(world.gm, addItem, { carrier: wren(), item: { libraryEntryId: entries.get(id)!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' });
const ref = (line: Pick<InventoryLine, 'id'>) => ({ id: line.id, carrier: wren() });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0] as Row;
const dataOf = async (id: string) => (await lineRow(world.playerB, id)).item_data as Row;
const logOf = async (person: Person, id: string) => must(await person.db.from('events').select('type, before, after').eq('target_id', id).order('seq')) as { type: string; before: Row | null; after: Row | null }[];
const tell = (line: Pick<InventoryLine, 'id'>, fact: FactId | 'everything') => as(world.gm, tellItem, { line: ref(line), fact });
const untell = (line: Pick<InventoryLine, 'id'>, fact: FactId) => as(world.gm, untellItem, { line: ref(line), fact });
async function undoLatest(type: string, by = world.gm) {
  const eventId = await latestChange(asDb(by), world.campaignId, type, by.id, null);
  if (!eventId) throw new Error(`no ${type} line`);
  await as(by, undoChange, { campaignId: world.campaignId, eventId, authorUserId: by.id });
}
/** Neither player reads the id in the row or in its log lines. */
async function nothingRead(table: 'inventory_lines' | 'character_statuses', id: string) {
  for (const person of [world.playerA, world.playerB]) {
    const rows = must(await person.db.from(table).select('*').eq('id', id));
    expect(rows).toHaveLength(1);
    expect(JSON.stringify([rows, await logOf(person, id)])).not.toContain(SECRET);
  }
}

beforeAll(async () => {
  world = await buildWorld();
  packId = await as(world.gm, importPack, { pack: pack('1') });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  entries = new Map(rows.map((r) => [r.pack_entry_id, r.id]));
  must(await world.admin.from('known_items').insert({ campaign_id: world.campaignId, item_id: 'silver-key' }).select('item_id'));
}, 120_000);
afterAll(async () => {
  if (!world) return;
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 120_000);

const LAMP_NOTES = `Lost by the monk; it hangs on ${KEY}, beside a flute.`;

/** A line as it stood before the change: the marks on it, in its log lines too. */
const asBefore = (id: string, words: Row) => {
  const literal = JSON.stringify(words).replaceAll("'", "''");
  runSql(
    sqlTarget(),
    `do $old$ begin
     alter table public.inventory_lines disable trigger user;
     update public.inventory_lines l set name = coalesce(w.v ->> 'name', l.name), appears_as = coalesce(w.v ->> 'appears_as', l.appears_as),
       noticed = coalesce(w.v ->> 'noticed', l.noticed), item_data = l.item_data || coalesce(w.v -> 'item_data', '{}'::jsonb)
     from (select '${literal}'::jsonb as v) w where l.id = '${id}';
     alter table public.inventory_lines enable trigger user;
     update public.events e set after = e.after || (to_jsonb(l) - 'version' - 'updated_at')
     from public.inventory_lines l where e.target_id = l.id and l.id = '${id}' and e.before is null;
     end $old$`,
  );
};

describe('link marks in the words an item line, a status and the log keep (#2157)', () => {
  // Purpose: M1.
  it("a known item's line holds plain words and the mark a player may open, and so does its log; a part handed over and its Undo too", async () => {
    const lamp = await add('lamp', 4);
    expect(await lineRow(world.playerA, lamp.id)).toMatchObject({ name: 'Lamp of the monk', item_data: { notes: LAMP_NOTES, fields: { 'Kept by the monk': 'yes' } } });
    await nothingRead('inventory_lines', lamp.id);
    const part = await as(world.playerA, moveItem, { line: ref(lamp), to: holder(world.ashId, world.playerB), qty: 1, of: 4 });
    expect(await lineRow(world.playerB, part.id)).toMatchObject({ name: 'Lamp of the monk', item_data: { notes: LAMP_NOTES } });
    await nothingRead('inventory_lines', part.id);
    await undoLatest('inventory.move', world.playerA);
    expect(await lineRow(world.playerA, lamp.id)).toMatchObject({ qty: 4, name: 'Lamp of the monk' });
    await nothingRead('inventory_lines', lamp.id);
    await world.admin.from('inventory_lines').delete().eq('id', lamp.id);
  });

  // Purpose: M2.
  it("an unidentified item's look, \"noticed\" and face hold no mark at all", async () => {
    const ring = await add('ring');
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({
      identified: false,
      name: 'Dull ring of the monk',
      appears_as: 'Dull ring of the monk',
      noticed: 'Smells of the monk.',
      item_data: { looks: 'Worn like the key by the monk.' },
    });
    await nothingRead('inventory_lines', ring.id);
  });

  // Purpose: M3.
  it('told facts whose words hold a mark stay told, are hidden again, and come back with the Undo', async () => {
    const ring = await add('ring');
    await tell(ring, 'power:0');
    await tell(ring, 'power:1');
    expect((await dataOf(ring.id)).properties).toEqual(PLAIN_POWERS.slice(0, 2));
    // Told already: nothing changes, and no second line.
    const before = (await logOf(world.gm, ring.id)).length;
    await tell(ring, 'power:0');
    expect(await logOf(world.gm, ring.id)).toHaveLength(before);
    await untell(ring, 'power:0');
    expect((await dataOf(ring.id)).properties).toEqual(['Sings at dusk']);
    await undoLatest('inventory.untell');
    expect((await dataOf(ring.id)).properties).toEqual(PLAIN_POWERS.slice(0, 2));
    await tell(ring, 'everything');
    expect(await lineRow(world.playerA, ring.id)).toMatchObject({
      identified: true,
      name: 'Ring of the monk',
      item_data: { properties: PLAIN_POWERS, notes: 'Made by the monk.', fields: { 'Sworn to the monk': 'By the monk' } },
    });
    const all = (await logOf(world.gm, ring.id)).length;
    await tell(ring, 'everything');
    expect(await logOf(world.gm, ring.id)).toHaveLength(all);
    await nothingRead('inventory_lines', ring.id);
    // The app names a field by the pack's label.
    await untell(ring, `fields.${LABEL}`);
    expect((await dataOf(ring.id)).fields ?? {}).toEqual({});
    await untell(ring, 'power:2');
    expect((await dataOf(ring.id)).properties).toEqual(PLAIN_POWERS.slice(0, 2));
    // Something is hidden again, so the item's own notes went with it.
    expect(await dataOf(ring.id)).not.toHaveProperty('notes');
    await nothingRead('inventory_lines', ring.id);
  });

  // Purpose: M4.
  it('a line made before the change: its told facts read as told, a tell keeps them, a hide takes one off, and using some logs no new name', async () => {
    const old = await add('ring');
    await tell(old, 'power:0');
    await tell(old, 'power:1');
    asBefore(old.id, { name: `Dull ring of ${MONK}`, appears_as: `Dull ring of ${MONK}`, noticed: `Smells of ${MONK}.`, item_data: { properties: POWERS.slice(0, 2) } });
    const stood = await lineRow(world.gm, old.id);
    await tell(old, 'power:2');
    expect((await dataOf(old.id)).properties).toEqual(PLAIN_POWERS);
    await undoLatest('inventory.tell');
    expect((await lineRow(world.gm, old.id)).item_data).toEqual(stood.item_data);
    await untell(old, 'power:0');
    expect((await dataOf(old.id)).properties).toEqual(['Sings at dusk']);

    // A told field whose label still holds the mark on the line, where the told fact is plain words already.
    await tell(old, `fields.${LABEL}`);
    asBefore(old.id, { item_data: { fields: { [LABEL]: `By ${MONK}` } } });
    await untell(old, `fields.${LABEL}`);
    expect((await dataOf(old.id)).fields ?? {}).toEqual({});

    const lamp = await add('lamp', 3);
    asBefore(lamp.id, { name: `Lamp of ${MONK}`, item_data: { notes: `Lost by ${MONK}.` } });
    must(await world.playerA.db.from('inventory_lines').update({ qty: 2 }).eq('id', lamp.id).select('id'));
    const last = (await logOf(world.gm, lamp.id)).at(-1)!;
    expect([last.before, last.after]).toEqual([{ qty: 3 }, { qty: 2 }]);
    await world.admin.from('inventory_lines').delete().eq('id', lamp.id);
  });

  // Purpose: M5.
  it.each([
    ['lamp', { name: `Lamp of ${MONK}` }],
    ['dart', { name: `Thin dart of ${MONK}`, appears_as: `Thin dart of ${MONK}`, noticed: `Made by ${MONK}.` }],
  ])('a stack of the %s made before the change takes one more of the same', async (id, words) => {
    const old = await add(id, 2);
    asBefore(old.id, words);
    const joined = await add(id, 1);
    expect(joined.id).toBe(old.id);
    expect(await lineRow(world.playerA, old.id)).toMatchObject({ qty: 3 });
    // And a stack whose words are plain already, one more again.
    await world.admin.from('inventory_lines').delete().eq('id', old.id);
    const fresh = await add(id, 2);
    expect((await add(id, 1)).id).toBe(fresh.id);
    await world.admin.from('inventory_lines').delete().eq('id', fresh.id);
  });

  const character = async () => toCharacterRef(must(await world.admin.from('actors').select('id, campaign_id, owner_type, owner_user_id, approval, status').eq('id', world.wrenId).single()) as never);
  const put = async (id: string, name: string, levels: { id: string; name: string }[] | null = null) => {
    const [status] = await as(world.gm, addStatus, {
      target: { campaignId: world.campaignId, characters: [await character()], secret: false },
      status: { name, condition: { id, name, icon: null, stacks: false, levels, defaultRounds: null, note: null }, timer: null, secret: false },
    } as never) as unknown as { id: string }[];
    return status!.id;
  };
  const statusRow = async (person: Person, id: string) => must(await person.db.from('character_statuses').select('*').eq('id', id).single()) as Row;
  const part = async (command: typeof showStatusPart, id: string, which: 'name' | 'notes') =>
    as(world.gm, command, { character: await character(), status: toCharacterStatus((await statusRow(world.gm, id)) as never), part: which });

  // Purpose: M6.
  it("a status's name, notes and levels are plain words for the players, and the GM's own copy keeps the marks", async () => {
    const secret = await put('fen-ill', 'Whatever');
    expect(await statusRow(world.playerA, secret)).toMatchObject({ name: 'Pale as the monk', note: 'Cured by the monk.' });
    await nothingRead('character_statuses', secret);
    const kept = must(await world.gm.db.from('status_hidden_parts').select('name, note').eq('id', secret).single());
    expect(kept).toEqual({ name: `Ill from ${MONK}`, note: `Cured by ${MONK}.` });

    const chill = await put('fen-chill', 'Fen chill');
    expect((await statusRow(world.playerB, chill)).note).toBeNull();
    await part(showStatusPart, chill, 'notes');
    expect((await statusRow(world.playerB, chill)).note).toBe('Cured by the monk.');
    await nothingRead('character_statuses', chill);

    const damp = await put('fen-damp', `Damp from ${MONK}`, [{ id: 'one', name: `As ${MONK}` }]);
    expect(await statusRow(world.playerA, damp)).toMatchObject({ name: 'Damp from the monk', levels: [{ id: 'one', name: 'As the monk' }] });
    await nothingRead('character_statuses', damp);
  });

  // Purpose: M7.
  it.each([
    ['with a mark', 'fen-ill', 'Ill from the monk'],
    ['with none', 'fen-plain-ill', 'Fen shivers'],
  ])("a secret name %s, shown and hidden again, leaves the players' log", async (_which, id, trueName) => {
    const running = must(await world.admin.from('character_statuses').select('id').eq('actor_id', world.wrenId).is('ended_at', null));
    if (running.length > 0) await world.admin.from('character_statuses').delete().in('id', running.map((r) => r.id as string));
    const status = await put(id, 'Whatever');
    await part(showStatusPart, status, 'name');
    expect((await statusRow(world.playerB, status)).name).toBe(trueName);
    expect(JSON.stringify(await logOf(world.playerB, status))).toContain(trueName);
    await part(hideStatusPart, status, 'name');
    expect((await statusRow(world.playerB, status)).name).not.toBe(trueName);
    for (const person of [world.playerA, world.playerB]) expect(JSON.stringify(await logOf(person, status))).not.toContain(trueName);
    expect(JSON.stringify(await logOf(world.gm, status))).toContain(trueName);
  });

  // Purpose: M8.
  it("the log lines of a homebrew entry that holds a mark are the GM's, as written; one without a mark is everyone's", async () => {
    const home = { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve' };
    const save = (id: string, description: string) => as(world.gm, saveHomebrewEntry, { ...home, kind: 'spell', data: { id, name: `Own ${id}`, level: 1, description } });
    const lines = async (person: Person) =>
      (must(await person.db.from('events').select('type, before, after').eq('campaign_id', world.campaignId).in('type', ['homebrew.save', 'homebrew.delete']).eq('target_table', 'library_entries').order('seq')) as Row[]);
    await save('hush', `Taught by ${MONK}.`);
    await save('hush', 'Taught by nobody.');
    await as(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'spell', packEntryId: 'hush' });
    // The Undo of a change gives the GM the entry back with its marks.
    await save('hymn', `Sung by ${MONK}.`);
    await save('hymn', 'Sung by nobody.');
    await undoLatest('homebrew.save');
    const back = must(await world.gm.db.from('library_entries').select('data').eq('kind', 'spell').eq('pack_entry_id', 'hymn')) as { data: Row }[];
    expect(back.map((e) => e.data.description)).toEqual([`Sung by ${MONK}.`]);
    await save('chime', 'Rings.');
    for (const person of [world.playerA, world.playerB]) {
      const read = await lines(person);
      expect(JSON.stringify(read)).not.toContain(SECRET);
      expect(read.map((l) => l.type)).toEqual(['homebrew.delete', 'homebrew.save']);
      expect(JSON.stringify(read)).toContain('Rings.');
    }
    const [made, changed] = await lines(world.gm);
    expect(made!.after).toMatchObject({ data: { description: `Taught by ${MONK}.` } });
    expect(changed!.before).toMatchObject({ data: { description: `Taught by ${MONK}.` } });
  });

  // Purpose: M10.
  it("a check's name, note and row, and the words shown for it, are plain words in the record, the log and the players' read", async () => {
    const made = await as(world.gm, recordCheck, { campaignId: world.campaignId, record: { checkKey: 'gm:tracks', name: `Tracks of ${MONK}`, source: 'gm', outcome: 'hit', modifiers: [], note: `Seen by ${MONK}.` } });
    const rolled = await as(world.gm, setCheckRoll, { campaignId: world.campaignId, result: made, tableId: 'tracks', roll: '3', rowText: `Tracks: ${MONK}, 2d6` });
    expect(rolled).toMatchObject({ name: 'Tracks of the monk', note: 'Seen by the monk.', rowText: 'Tracks: the monk, 2d6' });
    if (!rolled.revealed) await as(world.gm, revealCheck, { campaignId: world.campaignId, result: rolled });
    await as(world.gm, showCheckWords, { campaignId: world.campaignId, resultId: made.id, words: `You see ${MONK}.` });
    for (const person of [world.playerA, world.playerB]) {
      const rows = must(await person.db.from('check_results').select('*').eq('id', made.id));
      const shown = must(await person.db.rpc('revealed_words', { campaign: world.campaignId })) as { words: string }[];
      const log = must(await person.db.from('events').select('after, before').eq('campaign_id', world.campaignId).like('type', 'check.%')) as Row[];
      expect(rows).toHaveLength(1);
      expect(shown.map((s) => s.words)).toContain('You see the monk.');
      expect(JSON.stringify(log)).toContain('You see the monk.');
      expect(JSON.stringify([rows, shown, log])).not.toContain(SECRET);
    }
  });

  // Purpose: M9.
  it("a pack's Update line names its entries in plain words", async () => {
    await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: pack('2', { spells: [{ id: 'hush', name: `Hush of ${MONK}`, level: 1, description: 'Quiet.' }] }) });
    for (const person of [world.playerA, world.playerB]) {
      const updates = must(await person.db.from('events').select('after').eq('campaign_id', world.campaignId).eq('type', 'library.update')) as { after: Row }[];
      expect(updates).toHaveLength(1);
      expect(updates[0]!.after.changed).toEqual(['Hush of the monk']);
      expect(JSON.stringify(updates)).not.toContain(SECRET);
    }
  });
});
