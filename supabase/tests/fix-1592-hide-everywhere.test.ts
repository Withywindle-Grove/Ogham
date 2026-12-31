// #1592 (hard rule 5; Francis, 22 Dec 2026, "Both rules"): "Hide it again" also hides the told name, and a told power's
// name, in the other rows that players read and in those rows' log lines: spent uses and pins (character_play), party XP
// (party_xp_lines), camp meals and firewood (camp_entries). Migration *_fix_1592_hide_everywhere.sql. Tests on what the
// database stores and sends, never on what a screen draws. TEST project or a local database only; invented names (Wren
// and Ash; dented horns that are truly Horns of the Fen Warden, with a power each).
//
// Purposes, one sentence each:
//   H1 Everything told, the power used and pinned, the horn's XP counted and one eaten at camp, then everything hidden:
//      no player finds the true name or the power in any table or log line, and the GM still reads all of it in the log.
//   H2 Only the name hidden: the spent use, the pin (in its place), the XP and the meal go by the name the line shows.
//   H3 Only the power hidden: its spent use and its pin leave the row, its log lines are the GM's, and the told name
//      stays in the XP and the meal, whose log lines the players still read.
//   H4 The Undo of the hide puts back the uses, the pins in their order, the words, and every log line the player read.
//   H5 The Undo of the hide still works after the player used another ability, and keeps that use.
//   H6 Another told copy of the item, held by the same character, keeps its uses, its pin and its log lines.
//   H7 Told again after a hide: the spent use is still spent and pinned, under the true name.
//   H8 The name hidden first and the power after it, then all told again: the spent use is still spent.
//   H9 XP that was shared out already, and XP words the GM wrote around the name, are renamed too.
//   H10 A horn used by one character and then given to another: the first one's row and log lines hide the name too.
//   H11 The Undo of the tell hides the names as a hide does, and the Undo of that Undo brings them back.
//   H12 A tell with no hide before it changes no other row, as before this ticket.
//   H13 No role of the app may read or write what the database keeps of the hidden names.
//   H14 A player's Undo of a meal whose log line is now the GM's is refused, and gives no food back without the meal.
//   H15 A power told and used before the name was told leaves the row at a hide too, and is still spent when told again.
//   H16 The GM's Undo of an unpin, or of a change of XP words, made before the hide is refused: the name stays out.
//   H17 A use or a pin sent after the hide is refused; another ability's use goes through, and the key works once told.
//   H18 A tell undone and then made anew brings back the use, the pin and the words.
//   H19 A spent use that is no whole number, which its player can write, does not stop the GM's hide.
//   H20 Two told copies hidden one after the other: telling the first again gives no spent use back.
//   H21 Two pinned powers of one item come back in the order they had.
//   H22 With nothing hidden, a player's own Undo of a pin and of a use of the item's power still works.
//   H23 A late use or pin is refused also while another character carries a told copy; that character still uses theirs.
//   H24 A pin that stayed for a second copy does not block later pins and uses once that copy is gone.
//   H25 Once the name is told again, the GM's Undo of an older change of XP words works again.
//   H26 A list of uses that has no room for the longer true name stops no hide and no tell.
//   H27 A new outer name, given while the true one is hidden, does not open the Undo of older XP words.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { addToPartyXp, editPartyXpLine } from '../../src/modules/characters/partyXp.ts';
import { pinToAtHand } from '../../src/modules/characters/pins.ts';
import { useAbility } from '../../src/modules/characters/playState.ts';
import { eatAtCamp, openCamp } from '../../src/modules/expedition/campPlay.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { addItem, editItemLook, moveItem, removeItem, tellItem, untellItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), await userOf(person), command, input);
  if (!done.ok) throw new Error(`${command.name}: ${done.message}`);
  return done.value;
}

type Row = Record<string, unknown>;
type Line = { id: string; type: string; target_table: string; target_id: string; before: Row | null; after: Row | null };

const HORNS = 27;
/** Horn 21 has a second power; by the alphabet it comes after the first. */
const SECOND_POWER = 'Wake the reeds 21x';
const nameOf = (n: number) => `Horn of the Fen Warden ${n}x`;
const powerOf = (n: number) => `Call the mist ${n}x`;
const faceOf = (n: number) => `Dented horn ${n}x`;
const keyOf = (n: number) => `${nameOf(n)}: ${powerOf(n)}`;
const faceKeyOf = (n: number) => `${faceOf(n)}: ${powerOf(n)}`;

let packId = '';
let entries: Record<string, string> = {};
const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
const wrenPlays = () => ({ campaignId: world.campaignId, id: world.wrenId, ownerUserId: world.playerA.id, approval: 'approved' as const });
const wrenCamps = () => ({ campaignId: world.campaignId, id: world.wrenId, ownerUserId: world.playerA.id });

const READ = ['events', 'character_play', 'party_xp_lines', 'camp_entries', 'inventory_lines', 'xp_shares', 'notes'] as const;
/** Every row of the tables above that this person may read, as text. */
async function sweep(person: Person): Promise<string> {
  const rows = await Promise.all(READ.map(async (table) => [table, must(await person.db.from(table).select('*').eq('campaign_id', world.campaignId).limit(1000))]));
  return JSON.stringify(rows);
}
/** Which of the words a person finds anywhere. */
const finds = async (person: Person, ...words: string[]) => {
  const text = (await sweep(person)).toLowerCase();
  return words.filter((word) => text.includes(word.toLowerCase()));
};
const playRow = async (person: Person = world.playerB, actorId = world.wrenId) =>
  must(await person.db.from('character_play').select('uses_spent, pins').eq('actor_id', actorId).single()) as { uses_spent: Record<string, number>; pins: { kind: string; key: string }[] };
const xpWords = async (id: string) => must(await world.playerB.db.from('party_xp_lines').select('what').eq('id', id).single()).what as string;
const mealWords = async (id: string) => must(await world.playerB.db.from('camp_entries').select('food_name').eq('id', id).single()).food_name as string;
/** The log lines a person reads that hold one of the words. */
const linesWith = async (person: Person, ...words: string[]) =>
  (must(await person.db.from('events').select('id, type, target_table, target_id, before, after').eq('campaign_id', world.campaignId).order('seq').limit(1000)) as Line[]).filter((e) =>
    words.some((word) => JSON.stringify([e.before, e.after]).includes(word)),
  );
const newest = async (type: string, target: string) =>
  must(await world.admin.from('events').select('id').eq('target_id', target).eq('type', type).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (eventId: string) => ok(world.gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: world.gm.id });

type Fact = Parameters<typeof tellItem.run>[2]['fact'];
const give = async (n: number, carrier = wren(), qty = 3) =>
  (await ok(world.gm, addItem, { carrier, item: { libraryEntryId: entries[`horn-${n}`]!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' })).id;
const tell = (id: string, fact: Fact = 'everything', carrier = wren()) => ok(world.gm, tellItem, { line: { id, carrier }, fact });
const hide = (id: string, fact: Fact = 'everything', carrier = wren()) => ok(world.gm, untellItem, { line: { id, carrier }, fact });
const spend = (ability: string, spent = 1) => ok(world.playerA, useAbility, { character: wrenPlays(), ability, spent, of: 3 });
const pin = (key: string) => ok(world.playerA, pinToAtHand, { character: wrenPlays(), kind: 'trait', key, pinned: true });
const count = async (n: number, id: string, what = nameOf(n)) =>
  (await ok(world.gm, addToPartyXp, { campaignId: world.campaignId, source: 'treasure', amount: 10, what, from: { kind: 'inventory_line', ref: id } })).id;
let day = 0;
async function eat(id: string): Promise<string> {
  day += 1;
  const camp = await ok(world.gm, openCamp, { target: { campaignId: world.campaignId, group: 1, mine: true }, day });
  return (await ok(world.playerA, eatAtCamp, { campId: camp.id, actor: wrenCamps(), fromPot: false, lineId: id })).id;
}
/** A told horn whose power was used twice and pinned, whose XP was counted, and one of which was eaten. */
async function usedHorn(n: number) {
  const id = await give(n);
  await tell(id);
  await spend(keyOf(n), 2);
  await pin(keyOf(n));
  return { id, xp: await count(n, id), meal: await eat(id) };
}

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Warden horns' },
      rulesSets: [{ id: 'fen-horn-rules', name: 'Fen horn rules', itemCategories: [{ id: 'horn', name: 'Horns', singular: 'Horn', unidentified: true }] }],
      items: Array.from({ length: HORNS }, (_, i) => i + 1).map((n) => ({
        id: `horn-${n}`,
        name: nameOf(n),
        category: 'horn',
        stack: 20,
        appearsAs: faceOf(n),
        abilities: [
          { name: powerOf(n), note: 'A fog bank rolls out.', uses: { count: 3, per: 'day' } },
          ...(n === 21 ? [{ name: SECOND_POWER, note: 'The reeds stir.', uses: { count: 1, per: 'day' } }] : []),
        ],
      })),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  packId = await ok(world.gm, importPack, { pack: read.pack });
  await ok(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId));
  entries = Object.fromEntries(rows.map((r) => [r.pack_entry_id as string, r.id as string]));
  await ok(world.gm, startExpedition, { campaignId: world.campaignId, mode: 'wilderness', place: 'The Reed Jetty' });
}, 300_000);

afterAll(async () => {
  await world.admin.from('campaign_packs').delete().eq('campaign_id', world.campaignId).eq('pack_id', packId);
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('a hide reaches the other rows that hold the told name (#1592)', () => {
  it('H1: everything hidden: no player finds the name or the power anywhere, and the GM reads all of it', async () => {
    const horn = await usedHorn(1);
    expect(await finds(world.playerB, nameOf(1), powerOf(1))).toEqual([nameOf(1), powerOf(1)]);
    await hide(horn.id);
    expect(await finds(world.playerB, nameOf(1), powerOf(1))).toEqual([]);
    expect(await finds(world.playerA, nameOf(1), powerOf(1))).toEqual([]);
    expect([await xpWords(horn.xp), await mealWords(horn.meal)]).toEqual([faceOf(1), faceOf(1)]);
    const tables = new Set((await linesWith(world.gm, nameOf(1))).map((e) => e.target_table));
    expect([...tables]).toEqual(expect.arrayContaining(['character_play', 'party_xp_lines', 'camp_entries', 'inventory_lines']));
  });

  it('H2: only the name hidden: the uses, the pin, the XP and the meal go by the shown name', async () => {
    await pin('Night eyes');
    const horn = await usedHorn(2);
    await pin('Bog lore');
    const pinsBefore = (await playRow()).pins.map((p) => p.key);
    await hide(horn.id, 'name');
    const row = await playRow();
    expect(row.uses_spent[faceKeyOf(2)]).toBe(2);
    expect(row.pins.map((p) => p.key)).toEqual(pinsBefore.map((key) => (key === keyOf(2) ? faceKeyOf(2) : key)));
    expect([await xpWords(horn.xp), await mealWords(horn.meal)]).toEqual([faceOf(2), faceOf(2)]);
    expect(await finds(world.playerB, nameOf(2))).toEqual([]);
  });

  it('H3: only the power hidden: its use and its pin leave the row, and the told name stays in the XP and the meal', async () => {
    const horn = await usedHorn(3);
    await hide(horn.id, 'ability:0');
    expect(await finds(world.playerB, powerOf(3))).toEqual([]);
    expect([await xpWords(horn.xp), await mealWords(horn.meal)]).toEqual([nameOf(3), nameOf(3)]);
    const readable = (await linesWith(world.playerB, nameOf(3))).map((e) => e.target_id);
    expect(readable).toEqual(expect.arrayContaining([horn.xp, horn.meal]));
  });

  it('H4: the Undo of the hide puts all of it back', async () => {
    const horn = await usedHorn(4);
    await pin('Reed craft');
    const [row, lines] = [await playRow(), (await linesWith(world.playerB, nameOf(4), powerOf(4))).map((e) => e.id)];
    await hide(horn.id);
    expect(await finds(world.playerB, nameOf(4), powerOf(4))).toEqual([]);
    await undo(await newest('inventory.untell', horn.id));
    expect(await playRow()).toEqual(row);
    expect([await xpWords(horn.xp), await mealWords(horn.meal)]).toEqual([nameOf(4), nameOf(4)]);
    expect((await linesWith(world.playerB, nameOf(4), powerOf(4))).map((e) => e.id)).toEqual(lines);
  });

  it('H5: the Undo of the hide works after another ability was used, and keeps that use', async () => {
    const horn = await usedHorn(5);
    await hide(horn.id);
    await spend('Fire breath 5x', 1);
    await undo(await newest('inventory.untell', horn.id));
    expect((await playRow()).uses_spent).toMatchObject({ [keyOf(5)]: 2, 'Fire breath 5x': 1 });
  });

  it('H6: another told copy held by the same character keeps its uses, its pin and its log lines', async () => {
    const horn = await usedHorn(6);
    // Two lines of one item stand apart in one pack while one of them is hidden.
    await hide(horn.id);
    const other = await give(6, ash(), 1);
    await tell(other, 'everything', ash());
    await ok(world.gm, moveItem, { line: { id: other, carrier: ash() }, to: wren(), qty: 1, of: 1 });
    await spend(keyOf(6), 1);
    await pin(keyOf(6));
    await tell(horn.id);
    const held = must(await world.admin.from('inventory_lines').select('id, name').eq('actor_id', world.wrenId).eq('name', nameOf(6))) as { id: string }[];
    expect(held.map((l) => l.id).sort()).toEqual([horn.id, other].sort());
    const [row, lines] = [await playRow(), (await linesWith(world.playerB, powerOf(6))).filter((e) => e.target_table === 'character_play').map((e) => e.id)];
    expect(row.uses_spent[keyOf(6)]).toBe(2);
    await hide(horn.id);
    expect(await playRow()).toEqual(row);
    expect(lines.length).toBeGreaterThan(0);
    expect((await linesWith(world.playerB, powerOf(6))).filter((e) => e.target_table === 'character_play').map((e) => e.id)).toEqual(lines);
    expect(await xpWords(horn.xp)).toBe(faceOf(6));
  });

  it('H7: told again after a hide: the use is still spent and pinned under the true name', async () => {
    const horn = await usedHorn(7);
    await hide(horn.id);
    expect(Object.keys((await playRow()).uses_spent)).not.toContain(keyOf(7));
    await tell(horn.id);
    const row = await playRow();
    expect(row.uses_spent[keyOf(7)]).toBe(2);
    expect(row.pins).toContainEqual({ kind: 'trait', key: keyOf(7) });
    expect([await xpWords(horn.xp), await mealWords(horn.meal)]).toEqual([nameOf(7), nameOf(7)]);
  });

  it('H8: the name hidden, then the power, then all told again: the use is still spent', async () => {
    const horn = await usedHorn(8);
    await hide(horn.id, 'name');
    await hide(horn.id, 'ability:0');
    expect(await finds(world.playerB, nameOf(8), powerOf(8))).toEqual([]);
    await tell(horn.id);
    const row = await playRow();
    expect(row.uses_spent[keyOf(8)]).toBe(2);
    expect(Object.keys(row.uses_spent)).not.toContain(faceKeyOf(8));
  });

  it('H9: XP shared out already, and words the GM wrote around the name, are renamed too', async () => {
    const horn = await give(9);
    await tell(horn);
    const xp = await count(9, horn, `Sold the ${nameOf(9).toUpperCase()} at the ferry`);
    must(await world.gm.db.rpc('share_out_party_xp', { campaign: world.campaignId, lines: [xp], shares: [{ actor: world.wrenId, gains: [] }] }));
    await hide(horn);
    expect(await xpWords(xp)).toBe(`Sold the ${faceOf(9)} at the ferry`);
    expect(await finds(world.playerB, nameOf(9))).toEqual([]);
  });

  it('H10: used by one character, then given to another: the first one hides the name too', async () => {
    const horn = await usedHorn(10);
    await ok(world.gm, moveItem, { line: { id: horn.id, carrier: wren() }, to: ash(), qty: 2, of: 2 });
    await hide(horn.id, 'everything', ash());
    expect(await finds(world.playerB, nameOf(10), powerOf(10))).toEqual([]);
  });

  it('H11: the Undo of the tell hides the names, and the Undo of that Undo brings them back', async () => {
    const horn = await usedHorn(11);
    // The meal changed the line's count, not what is told of it, so the tell can still be undone.
    await undo(await newest('inventory.tell', horn.id));
    expect(await finds(world.playerB, nameOf(11), powerOf(11))).toEqual([]);
    const undone = must(await world.admin.from('events').select('id').eq('target_id', horn.id).not('reverts_event_id', 'is', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
    await undo(undone);
    expect((await playRow()).uses_spent[keyOf(11)]).toBe(2);
    expect([await xpWords(horn.xp), await mealWords(horn.meal)]).toEqual([nameOf(11), nameOf(11)]);
    expect((await linesWith(world.playerB, powerOf(11))).some((e) => e.target_table === 'character_play')).toBe(true);
  });

  it('H12: a tell with no hide before it changes no other row', async () => {
    const horn = await give(12);
    const xp = await count(12, horn, faceOf(12));
    await spend(faceKeyOf(12), 1);
    await tell(horn);
    expect(await xpWords(xp)).toBe(faceOf(12));
    expect((await playRow()).uses_spent[faceKeyOf(12)]).toBe(1);
  });

  it("H14: a player's Undo of their meal, once the name is hidden, is refused and gives no food back", async () => {
    const horn = await usedHorn(13);
    await hide(horn.id);
    const meal = must(await world.admin.from('events').select('request_id').eq('target_id', horn.meal).single()).request_id as string;
    const food = must(await world.admin.from('events').select('id').eq('request_id', meal).eq('target_id', horn.id).single()).id as string;
    const undone = await runCommand(registry, asDb(world.playerA), await userOf(world.playerA), undoChange, { campaignId: world.campaignId, eventId: food, authorUserId: world.playerA.id });
    expect(undone.ok).toBe(false);
    expect(must(await world.admin.from('inventory_lines').select('qty').eq('id', horn.id).single()).qty).toBe(2);
    expect(must(await world.admin.from('camp_entries').select('undone').eq('id', horn.meal).single()).undone).toBe(false);
  });

  it('H15: a power used under the face, before the name was told, is hidden with the rest', async () => {
    const horn = await give(15);
    await tell(horn, 'ability:0');
    await spend(faceKeyOf(15), 2);
    await pin(faceKeyOf(15));
    await tell(horn, 'name');
    await hide(horn);
    expect(await finds(world.playerB, nameOf(15), powerOf(15))).toEqual([]);
    await tell(horn);
    expect((await playRow()).uses_spent[keyOf(15)]).toBe(2);
  });

  it("H16: the GM's Undo of an older unpin or change of XP words, while the name is hidden, is refused and writes nothing back", async () => {
    const horn = await usedHorn(16);
    await ok(world.gm, editPartyXpLine, { campaignId: world.campaignId, lineId: horn.xp, amount: 10, what: 'Sold at the ferry' });
    await ok(world.playerA, pinToAtHand, { character: wrenPlays(), kind: 'trait', key: keyOf(16), pinned: false });
    const unpinned = must(await world.admin.from('events').select('id').eq('target_table', 'character_play').eq('target_id', world.wrenId).order('seq', { ascending: false }).limit(1))[0]!.id as string;
    await hide(horn.id);
    const row = await playRow();
    const undone = await runCommand(registry, asDb(world.gm), await userOf(world.gm), undoChange, { campaignId: world.campaignId, eventId: unpinned, authorUserId: world.playerA.id });
    expect(undone.ok).toBe(false);
    const reworded = await runCommand(registry, asDb(world.gm), await userOf(world.gm), undoChange, { campaignId: world.campaignId, eventId: await newest('xp.editPartyLine', horn.xp), authorUserId: world.gm.id });
    expect(reworded.ok).toBe(false);
    expect(await xpWords(horn.xp)).toBe('Sold at the ferry');
    expect(await playRow()).toEqual(row);
    expect(await finds(world.playerB, nameOf(16), powerOf(16))).toEqual([]);
  });

  it('H17: a use or a pin that a device sends after the hide is refused, and another ability still works', async () => {
    const horn = await usedHorn(17);
    await hide(horn.id);
    await expect(spend(keyOf(17), 3)).rejects.toThrow('changed since');
    await expect(pin(keyOf(17))).rejects.toThrow('changed since');
    expect(await finds(world.playerB, nameOf(17), powerOf(17))).toEqual([]);
    await spend('Fire breath 17x', 1);
    await tell(horn.id);
    await spend(keyOf(17), 3);
    expect((await playRow()).uses_spent).toMatchObject({ [keyOf(17)]: 3, 'Fire breath 17x': 1 });
  });

  it('H18: told anew after the tell was undone: the use, the pin and the words are back', async () => {
    const horn = await usedHorn(18);
    await undo(await newest('inventory.tell', horn.id));
    expect(await finds(world.playerB, nameOf(18), powerOf(18))).toEqual([]);
    await tell(horn.id);
    const row = await playRow();
    expect(row.uses_spent[keyOf(18)]).toBe(2);
    expect(row.pins).toContainEqual({ kind: 'trait', key: keyOf(18) });
    expect([await xpWords(horn.xp), await mealWords(horn.meal)]).toEqual([nameOf(18), nameOf(18)]);
  });

  it('H19: a spent use that is no whole number does not stop the hide', async () => {
    const horn = await usedHorn(19);
    const row = await playRow(world.playerA);
    must(await world.playerA.db.from('character_play').update({ uses_spent: { ...row.uses_spent, [keyOf(19)]: 1.5 } }).eq('actor_id', world.wrenId).select('actor_id'));
    await hide(horn.id);
    expect(await finds(world.playerB, nameOf(19), powerOf(19))).toEqual([]);
  });

  it('H20: two told copies hidden one after the other, then the first told again: the use is still spent', async () => {
    const first = (await usedHorn(20)).id;
    await hide(first);
    const second = await give(20, ash(), 1);
    await tell(second, 'everything', ash());
    await ok(world.gm, moveItem, { line: { id: second, carrier: ash() }, to: wren(), qty: 1, of: 1 });
    await tell(first);
    expect((await playRow()).uses_spent[keyOf(20)]).toBe(2);
    await hide(first);
    await hide(second);
    expect(await finds(world.playerB, nameOf(20), powerOf(20))).toEqual([]);
    await tell(first);
    expect((await playRow()).uses_spent[keyOf(20)]).toBe(2);
  });

  it('H21: two pinned powers of one item come back in their old order', async () => {
    const horn = await give(21);
    await tell(horn);
    await pin(keyOf(21));
    await pin(`${nameOf(21)}: ${SECOND_POWER}`);
    const pins = (await playRow()).pins;
    await hide(horn);
    expect(await finds(world.playerB, SECOND_POWER, powerOf(21))).toEqual([]);
    await undo(await newest('inventory.untell', horn));
    expect((await playRow()).pins).toEqual(pins);
  });

  it("H22: a player's own Undo of a pin and of a use still works while nothing about the item is hidden", async () => {
    const horn = await give(22);
    await tell(horn);
    const before = await playRow();
    await spend(keyOf(22), 1);
    await pin(keyOf(22));
    for (const type of ['character.pin', 'character.useAbility'])
      await ok(world.playerA, undoChange, { campaignId: world.campaignId, eventId: await newest(type, world.wrenId), authorUserId: world.playerA.id });
    expect(await playRow()).toEqual(before);
  });

  it('H23: a late use is refused also while another character carries a told copy, who can still use theirs', async () => {
    const horn = await usedHorn(23);
    const other = await give(23, ash(), 1);
    await tell(other, 'everything', ash());
    await hide(horn.id);
    await expect(spend(keyOf(23), 3)).rejects.toThrow('changed since');
    await expect(pin(keyOf(23))).rejects.toThrow('changed since');
    expect(JSON.stringify(await playRow())).not.toContain(powerOf(23));
    const ashPlays = { campaignId: world.campaignId, id: world.ashId, ownerUserId: world.playerB.id, approval: 'approved' as const };
    await ok(world.playerB, useAbility, { character: ashPlays, ability: keyOf(23), spent: 1, of: 3 });
    expect((await playRow(world.playerB, world.ashId)).uses_spent[keyOf(23)]).toBe(1);
  });

  it('H24: a pin that stayed for a second copy does not block later pins once that copy is gone', async () => {
    const first = (await usedHorn(24)).id;
    await hide(first);
    const second = await give(24, ash(), 1);
    await tell(second, 'everything', ash());
    await ok(world.gm, moveItem, { line: { id: second, carrier: ash() }, to: wren(), qty: 1, of: 1 });
    await tell(first);
    await hide(first);
    expect((await playRow()).pins).toContainEqual({ kind: 'trait', key: keyOf(24) });
    await ok(world.gm, removeItem, { line: { id: second, carrier: wren() }, qty: 1, of: 1 });
    await pin('Mire step 24x');
    await spend('Fire breath 24x', 1);
    expect((await playRow()).pins).toContainEqual({ kind: 'trait', key: 'Mire step 24x' });
  });

  it("H25: the GM's Undo of older XP words works again once the name is told again", async () => {
    const horn = await usedHorn(25);
    await ok(world.gm, editPartyXpLine, { campaignId: world.campaignId, lineId: horn.xp, amount: 10, what: 'Sold at the ferry' });
    await hide(horn.id);
    await tell(horn.id);
    await undo(await newest('xp.editPartyLine', horn.xp));
    expect(await xpWords(horn.xp)).toBe(nameOf(25));
  });

  it('H27: after the GM gives the hidden item another outer name, the Undo of older XP words is still refused', async () => {
    const horn = await usedHorn(27);
    await ok(world.gm, editPartyXpLine, { campaignId: world.campaignId, lineId: horn.xp, amount: 10, what: 'Sold at the ferry' });
    await hide(horn.id);
    await ok(world.gm, editItemLook, { line: { id: horn.id, carrier: wren() }, appearsAs: 'Cracked horn 27x', noticed: '' });
    await expect(undo(await newest('xp.editPartyLine', horn.xp))).rejects.toThrow('changed since');
    expect(await finds(world.playerB, nameOf(27))).toEqual([]);
  });

  it('H26: a full list of uses stops neither a hide nor a tell, and a use with no room is kept apart', async () => {
    const long = await give(26);
    await tell(long, 'ability:0');
    await spend(faceKeyOf(26), 1);
    const row = await playRow(world.playerA);
    // The list may take 4,000 bytes: filled so that the shown name's key fits and the longer true one does not.
    const [full] = JSON.parse(
      runSql(
        sqlTarget(),
        `select f.uses, pg_column_size(f.uses) as bytes from generate_series(1, 190) l, generate_series(1, 24) m, lateral (
          select '${JSON.stringify(row.uses_spent)}'::jsonb || jsonb_build_object(repeat('y', m), 1)
            || (select jsonb_object_agg('Filler ' || g || ' ' || repeat('x', l), 1) from generate_series(1, 20) g) as uses) f
        where pg_column_size(f.uses) <= 4000 order by 2 desc limit 1`,
      ),
    ) as { uses: Record<string, number>; bytes: number }[];
    expect(full!.bytes).toBeGreaterThan(3992);
    must(await world.playerA.db.from('character_play').update({ uses_spent: full!.uses }).eq('actor_id', world.wrenId).select('actor_id'));
    await hide(long, 'ability:0');
    await tell(long, 'name');
    await tell(long, 'ability:0');
    expect((await playRow()).uses_spent).not.toHaveProperty([keyOf(26)]);
    must(await world.playerA.db.from('character_play').update({ uses_spent: row.uses_spent }).eq('actor_id', world.wrenId).select('actor_id'));
    await hide(long);
    expect(await finds(world.playerB, nameOf(26))).toEqual([]);
    await tell(long);
    expect((await playRow()).uses_spent[keyOf(26)]).toBe(1);
  });

  it('H13: no role of the app may read or write what is kept of the hidden names', () => {
    const rights = JSON.parse(
      runSql(
        sqlTarget(),
        "select c.relname as name, r.role, has_table_privilege(r.role, c.oid, 'select, insert, update, delete') as may from pg_class c, unnest(array['anon', 'authenticated']) r(role) where c.relnamespace = 'private'::regnamespace and c.relname in ('kept_names', 'hidden_name_lines', 'hidden_use_keys') order by 1, 2",
      ),
    ) as { name: string; role: string; may: boolean }[];
    expect(rights.map((r) => r.may)).toEqual(Array(6).fill(false));
  });
});
