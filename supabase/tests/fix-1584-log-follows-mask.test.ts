// #1584 and #1232 (hard rule 5): the log lines about setting rules follow the mask. An item the library shows players
// masked (cursed, a negative magic bonus, `startsUnidentified`, or a category the campaign's rules mark unidentified)
// is never named to a player by the log: not by a homebrew save, change or delete, not by a pack Update, not by an Undo.
// Tests on what the database sends to a player's own client. TEST project or a local database only; invented names.
//
// Purposes, one sentence each:
//   Homebrew
//   - As a player, not allowed: no log line holds the name or the words of a masked item the GM saves, changes and
//     deletes as homebrew, whichever of the five ways masks it; the GM reads all three lines.
//   - As a player, not allowed: the save that opens an item masked only by `startsUnidentified` holds its old truth, so
//     its line is the GM's; so is the save that masks a plain item; so is the Undo of an opening.
//   - Several entries deleted in one statement: each line follows its own entry (the plain one is still announced).
//   - One entry changed twice in one transaction, opened by the first change: both lines are the GM's.
//   - With no note of the state before, or one that can't be read, the line is the GM's.
//   - As a player, allowed: a plain item's save, change and delete are announced, and so is an item put on sale, and an
//     item its own `startsUnidentified: false` opens in a category marked unidentified.
//   - As a player, not allowed: the log line of a patch deleted after the secret condition it names (#1725); a patch
//     deleted while its open condition is still there is announced.
//   - As a player, not allowed: the log line of a patch deleted after the entry whose hidden field it changes.
//   - As a player, not allowed: the row of a patch whose target entry is gone, in the library table or through the
//     campaign's library (review of PR 1629, E1); the GM reads it in both.
//   - As a player, not allowed, in the same two reads: the row of a patch on a deleted item the players still know, or
//     that a starting kit or a patron's garb still names (E2); the GM reads it in both.
//   - As a player, allowed, in the same two reads: a patch on an item they know whose entry is there, in the patch's own
//     pack or in another the campaign uses; whose entry is kept, marked removed; or that is named by an old id (E2).
//   - As a player, allowed: a patch on an open spell, saved, changed and deleted while the spell is there, is announced
//     (#1857).
//   - The row of a patch that names a spell by an id no entry has: the GM's, until a spell whose `replaces` lists the id
//     is saved; the players' then, unless that spell hides the field the patch changes (#1857).
//   - The row of a patch that names a spell held by another pack: the players' while the campaign uses that pack, unless
//     the spell hides the field the patch changes; the GM's before the pack comes and once it is taken off (#1857).
//   Pack Updates
//   - As a player, not allowed: the players' line names no masked item an Update adds, changes or removes; the GM's line
//     names them all.
//   - A category the Update itself marks, or stops marking, unidentified: its items are the GM's to read about.
//   - A pack two campaigns use: an item masked in one of them is named in neither campaign's players' line.
//   - As a player, allowed: plain items an Update adds, changes and removes are announced.
//   - #1232: a patch arriving with the secret condition it names is the GM's; one on an open condition is announced, and
//     so is a patch removed together with the plain item it names, or with the open condition it names.
//   - As a player, allowed: patches on a plain item that stays in its pack are announced when an Update adds, changes and
//     removes them (#1857).
//   - As a player, not allowed: the players' line of an Update that removes, changes or adds a patch whose secret condition
//     an earlier Update removed.
//   Deletions
//   - A campaign with masked and plain homebrew is still deleted whole, its homebrew pack with it (the only way that
//     pack goes); so is a pack in use.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { attachPack, detachPack } from '../../src/modules/library/campaignPacks.ts';
import { deleteHomebrewEntry, saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { deletePack, importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Fields = Record<string, unknown>;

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

/** A pack file, read as the app reads it. */
function packOf(name: string, version: string, parts: Fields) {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version }, ...parts }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}
/** A rules set naming item categories; `true` marks one unidentified. */
const rulesMarking = (id: string, categories: Record<string, boolean>) => ({
  id,
  name: id,
  itemCategories: Object.entries(categories).map(([category, unidentified]) => ({ id: category, name: category, ...(unidentified ? { unidentified: true } : {}) })),
});

beforeAll(async () => {
  world = await buildWorld();
  // The campaign's rules: "oddment" is marked unidentified, "trinket" is a plain category.
  const rules = await ok(as(world.gm, importPack, { pack: packOf('Peatwater rules', '1', { rulesSets: [rulesMarking('peatwater-rules', { trinket: false, oddment: true })] }) }));
  await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId: rules }));
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

// ---- Homebrew --------------------------------------------------------------------------------------------------------

const save = (data: Fields, campaignId = world.campaignId) => ok(as(world.gm, saveHomebrewEntry, { campaignId, campaignName: 'The Reedmouth Delve', kind: 'item', data }));
const drop = (id: string) => ok(as(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'item', packEntryId: id }));
/** The log lines about homebrew entries this person reads that hold a word, oldest first. */
async function linesHolding(person: Person, word: string) {
  const lines = must(
    await person.db.from('events').select('id, type, audience, target_id, before, after').eq('campaign_id', world.campaignId).eq('target_table', 'library_entries').order('seq'),
  );
  return lines.filter((line) => JSON.stringify(line).includes(word));
}
/** Every log line of the campaign a player reads, whatever it is about, that holds a word. */
async function playerReads(word: string) {
  const all = [];
  for (const person of [world.playerA, world.playerB]) all.push(...must(await person.db.from('events').select('*').eq('campaign_id', world.campaignId)));
  return all.filter((line) => JSON.stringify(line).includes(word)).map((line) => `${line.type as string} ${JSON.stringify(line.after ?? line.before)}`);
}
const entryId = async (id: string) =>
  must(await world.gm.db.from('library_entries').select('id, packs!inner(campaign_id)').eq('packs.campaign_id', world.campaignId).eq('pack_entry_id', id).single()).id as string;

/** Saves, changes and deletes one masked item; `word` stands in its name and its words. */
async function saveChangeDelete(word: string, masked: Fields) {
  const item = { id: word, name: `Lamp of ${word}`, category: 'trinket', description: `Its ${word} burns the bearer.`, ...masked };
  await save(item);
  await save({ ...item, description: `Its ${word} burns the bearer twice.` });
  await drop(word);
  expect(await playerReads(word)).toEqual([]);
  expect((await linesHolding(world.gm, word)).map((line) => line.type)).toEqual(['homebrew.save', 'homebrew.save', 'homebrew.delete']);
}

describe('homebrew: a masked item’s log lines are the GM’s', () => {
  it('#1584:a cursed item in a plain category', async () => {
    await saveChangeDelete('mirecurse', { cursed: true });
  });

  it('#1584:a cursed item whose pack hides the curse', async () => {
    await saveChangeDelete('hiddencurse', { cursed: true, gmOnly: ['cursed'] });
  });

  it('#1584:an item with a negative magic bonus', async () => {
    await saveChangeDelete('dullbonus', { weapon: { damage: '1d4', magicBonus: -1 } });
  });

  it('#1584:an item masked only by startsUnidentified', async () => {
    await saveChangeDelete('ashflag', { startsUnidentified: true });
  });

  it('#1584:an item masked only by its category', async () => {
    await saveChangeDelete('oddkind', { category: 'oddment' });
  });

  it('#1584:the save that opens an item masked only by startsUnidentified', async () => {
    await save({ id: 'opened-orb', name: 'Orb of fenlight', category: 'trinket', description: 'Its fenlight shows the drowned.', startsUnidentified: true });
    await save({ id: 'opened-orb', name: 'Glass orb', category: 'trinket', description: 'Plain glass.' });
    expect(await playerReads('fenlight')).toEqual([]);
    expect(await linesHolding(world.gm, 'fenlight')).toHaveLength(2);
    // It is open now: its next change is announced.
    await save({ id: 'opened-orb', name: 'Glass orb', category: 'trinket', description: 'Plain clear glass.' });
    expect(await playerReads('Plain clear glass')).not.toEqual([]);
  });

  it('#1584:the save that masks a plain item', async () => {
    await save({ id: 'closed-bell', name: 'Tin bell', category: 'trinket', description: 'A tin bell.' });
    await save({ id: 'closed-bell', name: 'Bell of gravecall', category: 'trinket', description: 'Its gravecall wakes the barrow.', startsUnidentified: true });
    expect(await playerReads('gravecall')).toEqual([]);
    expect(await linesHolding(world.gm, 'gravecall')).toHaveLength(1);
  });

  it('#1584:the Undo of a save that opened an item', async () => {
    await save({ id: 'undone-comb', name: 'Comb of eelsong', category: 'trinket', description: 'Its eelsong drowns the vain.', startsUnidentified: true });
    await save({ id: 'undone-comb', name: 'Bone comb', category: 'trinket', description: 'A bone comb.', startsUnidentified: false });
    const opening = (await linesHolding(world.gm, 'eelsong')).at(-1)!;
    await ok(as(world.gm, undoChange, { campaignId: world.campaignId, eventId: opening.id as string, authorUserId: world.gm.id }));
    expect(await playerReads('eelsong')).toEqual([]);
    expect(await linesHolding(world.gm, 'eelsong')).toHaveLength(3);
  });

  it('#1584:several entries deleted in one statement, each line by its own entry', async () => {
    await save({ id: 'heap-1', name: 'Ring of heapdusk', category: 'trinket', startsUnidentified: true });
    await save({ id: 'heap-2', name: 'Heapdawn hook', category: 'trinket' });
    await save({ id: 'heap-3', name: 'Mask of heapdusk', category: 'trinket', startsUnidentified: true });
    const ids = await Promise.all(['heap-1', 'heap-2', 'heap-3'].map(entryId));
    must(await world.gm.db.from('library_entries').delete().in('id', ids).select('id'));
    expect(await playerReads('heapdusk')).toEqual([]);
    expect(await linesHolding(world.gm, 'heapdusk')).toHaveLength(4);
    // The plain hook, deleted in the same statement: its save and its deletion are announced.
    expect(await linesHolding(world.playerA, 'Heapdawn')).toHaveLength(2);
  });

  it('#1584:an entry opened, then changed again, in one transaction', async () => {
    await save({ id: 'twice-key', name: 'Key of twicelock', category: 'trinket', description: 'Its twicelock opens graves.', startsUnidentified: true });
    const id = await entryId('twice-key');
    runSql(
      sqlTarget(),
      `do $$ begin
        update public.library_entries set name = 'Iron key', data = '{"id":"twice-key","name":"Iron key","category":"trinket"}' where id = '${id}';
        update public.library_entries set name = 'Old iron key', data = '{"id":"twice-key","name":"Old iron key","category":"trinket"}' where id = '${id}';
      end $$`,
    );
    expect(await playerReads('twicelock')).toEqual([]);
    expect((await linesHolding(world.gm, id)).map((line) => line.audience)).toEqual(['gm', 'gm', 'gm']);
  });

  it('#1584:no note of the state before, or one that cannot be read, makes the line the GM’s', async () => {
    await save({ id: 'noteless-cup', name: 'Clay cup', category: 'trinket' });
    const id = await entryId('noteless-cup');
    for (const note of ['', 'not a note']) {
      runSql(
        sqlTarget(),
        `do $$ declare seen text; begin
          perform set_config('grimoire.masked_before', '${note}', true);
          select a.who_sees into seen from public.library_entries e cross join lateral private.log_audience('library_entries', to_jsonb(e), null) a where e.id = '${id}';
          if seen is distinct from 'gm' then raise exception 'the line would be read by: %', seen; end if;
        end $$`,
      );
    }
  });

  it('a plain item’s save, change and delete are announced to players', async () => {
    await save({ id: 'plainrope', name: 'Plainrope', category: 'trinket', weightCoin: 5 });
    await save({ id: 'plainrope', name: 'Plainrope', category: 'trinket', weightCoin: 6 });
    await drop('plainrope');
    expect((await linesHolding(world.playerA, 'Plainrope')).map((line) => line.type)).toEqual(['homebrew.save', 'homebrew.save', 'homebrew.delete']);
  });

  it('a plain item put on sale is announced; while it was not for sale it was the GM’s', async () => {
    await save({ id: 'saleboat', name: 'Saleboat', category: 'trinket', forSale: false });
    expect(await linesHolding(world.playerA, 'Saleboat')).toEqual([]);
    await save({ id: 'saleboat', name: 'Saleboat', category: 'trinket', forSale: true });
    expect(await linesHolding(world.playerA, 'Saleboat')).toHaveLength(1);
  });

  it('an item its own startsUnidentified: false opens, in a category marked unidentified, is announced', async () => {
    const pin = { id: 'openpin', name: 'Openpin', category: 'oddment', startsUnidentified: false };
    await save({ ...pin, weightCoin: 5 });
    await save({ ...pin, weightCoin: 6 });
    await drop('openpin');
    expect((await linesHolding(world.playerA, 'Openpin')).map((line) => line.type)).toEqual(['homebrew.save', 'homebrew.save', 'homebrew.delete']);
  });

  /** Saves a homebrew condition, and a patch that names it by its id. */
  async function saveConditionAndPatch(id: string, more: Fields = {}) {
    const entry = (kind: 'condition' | 'patch', data: Fields) => ok(as(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data }));
    await entry('condition', { id, name: `The ${id}`, ...more });
    await entry('patch', { id: `mark-of-${id}`, name: 'A mark', match: { kind: 'condition', ids: [id] }, change: { icon: '☽' } });
  }
  const dropEntry = (kind: 'condition' | 'patch', packEntryId: string) => ok(as(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind, packEntryId }));

  it('#1725:a patch deleted after the secret condition it names', async () => {
    await saveConditionAndPatch('fen-mourning', { appearsAs: 'Restless', gmOnly: ['name'] });
    await dropEntry('condition', 'fen-mourning');
    await dropEntry('patch', 'mark-of-fen-mourning');
    expect((await linesHolding(world.gm, 'fen-mourning')).map((line) => line.type)).toEqual(['homebrew.save', 'homebrew.save', 'homebrew.delete', 'homebrew.delete']);
    expect(await playerReads('fen-mourning')).toEqual([]);
  });

  it('#1629-D1:a patch deleted after the spell whose hidden field it changes', async () => {
    const entry = (kind: 'spell' | 'patch', data: Fields) => ok(as(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data }));
    await entry('spell', { id: 'eel-call', name: 'Eel call', notes: 'It calls eels', gmOnly: ['notes'] });
    await entry('patch', { id: 'eel-call-mark', name: 'A mark', match: { kind: 'spell', ids: ['eel-call'] }, change: { notes: 'pikeward-secret' } });
    await ok(as(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'spell', packEntryId: 'eel-call' }));
    await dropEntry('patch', 'eel-call-mark');
    expect((await linesHolding(world.gm, 'pikeward-secret')).map((line) => line.type)).toEqual(['homebrew.save', 'homebrew.delete']);
    expect(await playerReads('pikeward-secret')).toEqual([]);
  });

  /** A homebrew spell and a homebrew condition, each with a hidden part and a patch on it; then the spell and the condition are deleted, the patches kept. */
  async function patchesLeftBehind(spell: string, condition: string) {
    const entry = (kind: 'spell' | 'condition' | 'patch', data: Fields) => ok(as(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data }));
    await entry('spell', { id: spell, name: 'Pike call', notes: 'It calls pike', gmOnly: ['notes'] });
    await entry('patch', { id: `${spell}-mark`, name: 'A mark', match: { kind: 'spell', ids: [spell] }, change: { notes: 'gillward-secret' } });
    await entry('condition', { id: condition, name: 'Fen keening', appearsAs: 'Restless', gmOnly: ['name'] });
    await entry('patch', { id: `${condition}-mark`, name: 'A mark', match: { kind: 'condition', ids: [condition] }, change: { icon: '☽' } });
    await ok(as(world.gm, deleteHomebrewEntry, { campaignId: world.campaignId, kind: 'spell', packEntryId: spell }));
    await dropEntry('condition', condition);
    return [`${condition}-mark`, `${spell}-mark`];
  }

  it('#1629-E1:a patch whose target entry is gone, read from the library table', async () => {
    const marks = await patchesLeftBehind('pike-call', 'fen-keening');
    const read = async (person: Person) => must(await person.db.from('library_entries').select('pack_entry_id').in('pack_entry_id', marks).order('pack_entry_id')).map((row) => row.pack_entry_id);
    expect(await read(world.gm)).toEqual(marks);
    expect({ playerA: await read(world.playerA), playerB: await read(world.playerB) }).toEqual({ playerA: [], playerB: [] });
  });

  it('#1629-E1:a patch whose target entry is gone, read through the campaign’s library', async () => {
    const marks = await patchesLeftBehind('perch-call', 'fen-wailing');
    const read = async (person: Person) =>
      (must(await person.db.rpc('campaign_library', { campaign: world.campaignId })) as { pack_entry_id: string }[])
        .map((row) => row.pack_entry_id)
        .filter((id) => marks.includes(id))
        .sort();
    expect(await read(world.gm)).toEqual(marks);
    expect({ playerA: await read(world.playerA), playerB: await read(world.playerB) }).toEqual({ playerA: [], playerB: [] });
  });

  /** Which of these patches each person reads, in the library table and through the campaign's library. */
  async function patchRows(marks: string[]) {
    const read = async (person: Person) => ({
      table: must(await person.db.from('library_entries').select('pack_entry_id').in('pack_entry_id', marks)).map((row) => row.pack_entry_id as string).sort(),
      library: (must(await person.db.rpc('campaign_library', { campaign: world.campaignId })) as { pack_entry_id: string }[])
        .map((row) => row.pack_entry_id)
        .filter((id) => marks.includes(id))
        .sort(),
    });
    return { gm: await read(world.gm), playerA: await read(world.playerA), playerB: await read(world.playerB) };
  }
  /** What patchRows answers when each person reads these. */
  const reads = (gm: string[], players: string[]) => {
    const both = (ids: string[]) => ({ table: [...ids].sort(), library: [...ids].sort() });
    return { gm: both(gm), playerA: both(players), playerB: both(players) };
  };
  /** The players know these items, as when one was given to the party. */
  const makeKnown = async (...ids: string[]) => must(await world.admin.from('known_items').insert(ids.map((item_id) => ({ campaign_id: world.campaignId, item_id }))).select('item_id'));
  /** A homebrew patch on an item, "<item>-mark". */
  const markItem = (id: string, change: Fields) =>
    ok(as(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind: 'patch', data: { id: `${id}-mark`, name: 'A mark', match: { kind: 'item', ids: [id] }, change } }));

  // Purpose (review of PR 1629, E2): an item the players know, with a hidden field, is deleted and the patch on it stays:
  // the patch is the GM's alone, as nothing is left to say which of its fields were secret.
  it('#1629-E2:a patch on a known item that is gone', async () => {
    await save({ id: 'tench-comb', name: 'Tench comb', category: 'trinket', forSale: false, notes: 'It calls tench', gmOnly: ['notes'] });
    await makeKnown('tench-comb');
    await markItem('tench-comb', { notes: 'gillward-secret' });
    await drop('tench-comb');
    expect(await patchRows(['tench-comb-mark'])).toEqual(reads(['tench-comb-mark'], []));
  });

  // Purpose (E2): the same for an item nobody was told of, which a starting kit or a patron's garb still names after an
  // Update of its pack took it away.
  it('#1629-E2:a patch on a starting kit’s item, or a patron’s garb item, that is gone', async () => {
    const hidden = { category: 'trinket', forSale: false, notes: 'It calls tench', gmOnly: ['notes'] };
    const parts = {
      startingKits: [{ id: 'fen-kit', name: 'Fen kit', items: [{ itemId: 'kit-gourd', qty: 1 }] }],
      patrons: [{ id: 'tench-mother', name: 'The Tench Mother', holyGarb: [{ atSpellLevel: 2, text: 'A scaled hood', itemIds: ['garb-hood'] }] }],
    };
    const reel = { id: 'fen-reel', name: 'Fen reel', category: 'trinket' };
    const packId = await ok(
      as(world.gm, importPack, { pack: packOf('Fen kits', '1', { ...parts, items: [reel, { id: 'kit-gourd', name: 'Gourd', ...hidden }, { id: 'garb-hood', name: 'Hood', ...hidden }] }) }),
    );
    await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
    // On a plain field, so the players read both while the items are there: the kit and the garb do open them.
    for (const id of ['kit-gourd', 'garb-hood']) await markItem(id, { weightCoin: 7 });
    const marks = ['garb-hood-mark', 'kit-gourd-mark'];
    expect(await patchRows(marks)).toEqual(reads(marks, marks));
    // On the hidden field, with the items gone.
    for (const id of ['kit-gourd', 'garb-hood']) await markItem(id, { notes: 'gillward-secret' });
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf('Fen kits', '2', { ...parts, items: [reel] }) }));
    expect(must(await world.gm.db.from('library_entries').select('pack_entry_id').eq('pack_id', packId).eq('kind', 'item')).map((row) => row.pack_entry_id)).toEqual(['fen-reel']);
    expect(await patchRows(marks)).toEqual(reads(marks, []));
  });

  // Purpose (E2): what must stay open. The players know four items not for sale: one in the patch's own pack, one in
  // another pack the campaign uses, one its pack's Update kept, marked removed, and one named by an old id. They read the
  // patch on each; the same patch is closed once its item is deleted.
  it('a patch on a known item whose entry is there, kept as removed, or named by an old id stays the players’', async () => {
    const plain = { category: 'trinket', forSale: false };
    await save({ id: 'own-float', name: 'Cork float', ...plain });
    await save({ id: 'new-creel', name: 'Creel', ...plain, replaces: ['old-creel'] });
    const packId = await ok(
      as(world.gm, importPack, { pack: packOf('Fen tackle', '1', { items: [{ id: 'pack-gaff', name: 'Gaff', ...plain }, { id: 'kept-trace', name: 'Trace', ...plain }] }) }),
    );
    await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
    must(await world.admin.from('library_entries').update({ removed: true }).eq('pack_id', packId).eq('pack_entry_id', 'kept-trace').select('id').single());
    const named = ['own-float', 'old-creel', 'pack-gaff', 'kept-trace'];
    await makeKnown(...named);
    for (const id of named) await markItem(id, { weightCoin: 7 });
    const marks = named.map((id) => `${id}-mark`);
    expect(await patchRows(marks)).toEqual(reads(marks, marks));
    await drop('own-float');
    expect(await patchRows(marks)).toEqual(reads(marks, marks.filter((mark) => mark !== 'own-float-mark')));
  });

  it('a patch deleted while the open condition it names is still there is announced', async () => {
    await saveConditionAndPatch('reed-damp');
    await dropEntry('patch', 'mark-of-reed-damp');
    expect((await linesHolding(world.playerA, 'mark-of-reed-damp')).map((line) => line.type)).toEqual(['homebrew.save', 'homebrew.delete']);
  });

  /** Saves a homebrew spell, or a homebrew patch "<id>-<word>" that names a spell by that id and makes this change. */
  const saveEntry = (kind: 'spell' | 'patch', data: Fields) => ok(as(world.gm, saveHomebrewEntry, { campaignId: world.campaignId, campaignName: 'The Reedmouth Delve', kind, data }));
  const markSpell = (id: string, word: string, change: Fields) => saveEntry('patch', { id: `${id}-${word}`, name: 'A mark', match: { kind: 'spell', ids: [id] }, change });

  // Purpose (#1857): what must stay announced, on an entry that is not a condition: the lines of a patch on an open spell
  // that is still there, for both players.
  it('a patch on an open spell, saved, changed and deleted while the spell is there, is announced', async () => {
    await saveEntry('spell', { id: 'bream-call', name: 'Bream call', notes: 'It calls bream' });
    await markSpell('bream-call', 'mark', { notes: 'It calls two bream' });
    await markSpell('bream-call', 'mark', { notes: 'It calls three bream' });
    await dropEntry('patch', 'bream-call-mark');
    const mark = (await linesHolding(world.gm, 'bream-call-mark'))[0]!.target_id as string;
    for (const person of [world.gm, world.playerA, world.playerB]) {
      expect((await linesHolding(person, mark)).map((line) => line.type)).toEqual(['homebrew.save', 'homebrew.save', 'homebrew.delete']);
    }
  });

  // Purpose (#1857): the `replaces` link alone changes the answer, both ways. Two patches name a spell by an id no entry
  // has: both are the GM's. A spell that lists the id as its old one is saved, hiding its notes: the patch on its open
  // part is the players', the patch on its notes stays the GM's.
  it('a patch that names an old id is read by the spell that replaces it', async () => {
    const marks = ['old-roach-call-notes', 'old-roach-call-range'];
    await markSpell('old-roach-call', 'notes', { notes: 'gillward-secret' });
    await markSpell('old-roach-call', 'range', { range: '30 ft' });
    expect(await patchRows(marks)).toEqual(reads(marks, []));
    const spell = { id: 'roach-call', name: 'Roach call', range: '10 ft', notes: 'It calls roach', gmOnly: ['notes'] };
    await saveEntry('spell', spell);
    expect(await patchRows(marks)).toEqual(reads(marks, []));
    await saveEntry('spell', { ...spell, replaces: ['old-roach-call'] });
    expect(await patchRows(marks)).toEqual(reads(marks, ['old-roach-call-range']));
  });

  // Purpose (#1857): another pack of the campaign alone changes the answer, and changes it back. The homebrew patches name
  // a spell that only that pack holds, its notes hidden: the GM's before the pack comes; while the campaign uses it, the
  // patch on the open part is the players' and the one on the notes is not; once it is taken off, both are the GM's again.
  it('a patch whose spell is in another pack is read by that pack, until the pack is taken off the campaign', async () => {
    const marks = ['dace-call-notes', 'dace-call-range'];
    await markSpell('dace-call', 'notes', { notes: 'gillward-secret' });
    await markSpell('dace-call', 'range', { range: '30 ft' });
    const packId = await ok(as(world.gm, importPack, { pack: packOf('Fen calls', '1', { spells: [{ id: 'dace-call', name: 'Dace call', range: '10 ft', notes: 'It calls dace', gmOnly: ['notes'] }] }) }));
    expect(await patchRows(marks)).toEqual(reads(marks, []));
    const link = await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
    expect(await patchRows(marks)).toEqual(reads(marks, ['dace-call-range']));
    await ok(as(world.gm, detachPack, { campaignId: world.campaignId, campaignPackId: link.id }));
    expect(await patchRows(marks)).toEqual(reads(marks, []));
  });
});

// ---- Pack Updates ----------------------------------------------------------------------------------------------------

type Named = { added: string[]; changed: string[]; removed: string[] };
/** What a pack's Update lines name for one audience in a campaign, all its Updates together, as the GM reads them. */
async function updateNames(pack: string, audience: 'all' | 'gm', campaignId = world.campaignId): Promise<Named> {
  const lines = must(
    await world.gm.db.from('events').select('after').eq('campaign_id', campaignId).eq('type', 'library.update').eq('audience', audience).eq('after->>pack_name', pack).order('seq'),
  );
  const of = (key: keyof Named) => lines.flatMap((line) => (line.after as Named)[key]).sort();
  return { added: of('added'), changed: of('changed'), removed: of('removed') };
}
/** Imports a pack's first version into the campaign, then updates it to the second. */
async function updated(name: string, first: Fields, second: Fields, alsoIn: string[] = []) {
  const packId = await ok(as(world.gm, importPack, { pack: packOf(name, '1', first) }));
  for (const campaignId of [world.campaignId, ...alsoIn]) await ok(as(world.gm, attachPack, { campaignId, packId }));
  await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf(name, '2', second) }));
  return packId;
}
/** An Update that adds, changes and removes an item masked one way, beside a plain item changed. */
async function updateMasked(word: string, masked: Fields) {
  const item = (part: string, more: Fields = {}) => ({ id: `${word}-${part.toLowerCase()}`, name: `${part} of ${word}`, category: 'trinket', ...masked, ...more });
  const plain = { id: `${word}-rope`, name: 'Reed rope', category: 'trinket' };
  await updated(
    `Pack ${word}x`,
    { items: [item('Changed', { weightCoin: 1 }), item('Removed'), { ...plain, weightCoin: 1 }] },
    { items: [item('Changed', { weightCoin: 2 }), item('Added'), { ...plain, weightCoin: 2 }] },
  );
  expect(await playerReads(` of ${word}`)).toEqual([]);
  expect(await updateNames(`Pack ${word}x`, 'all')).toEqual({ added: [], changed: ['Reed rope'], removed: [] });
  expect(await updateNames(`Pack ${word}x`, 'gm')).toEqual({ added: [`Added of ${word}`], changed: [`Changed of ${word}`], removed: [`Removed of ${word}`] });
}

describe('a pack Update: the players’ line names no masked item', () => {
  it('#1584:cursed items added, changed and removed', async () => {
    await updateMasked('updcurse', { cursed: true });
  });

  it('#1584:items with a negative magic bonus added, changed and removed', async () => {
    await updateMasked('updbonus', { weapon: { damage: '1d4', magicBonus: -1 } });
  });

  it('#1584:items masked only by startsUnidentified added, changed and removed', async () => {
    await updateMasked('updflag', { startsUnidentified: true });
  });

  it('#1584:items masked only by their category added, changed and removed', async () => {
    await updateMasked('updkind', { category: 'oddment' });
  });

  it('#1584:an Update that opens an item masked only by startsUnidentified', async () => {
    const orb = { id: 'orb', name: 'Orb of updopen', category: 'trinket' };
    await updated('Pack opened', { items: [{ ...orb, startsUnidentified: true }] }, { items: [{ ...orb, weightCoin: 2 }] });
    expect(await playerReads('updopen')).toEqual([]);
    expect(await updateNames('Pack opened', 'gm')).toEqual({ added: [], changed: ['Orb of updopen'], removed: [] });
  });

  it('#1584:a category the Update itself marks unidentified', async () => {
    const charm = { id: 'charm', name: 'Charm of newmark', category: 'newmark-charm' };
    await updated(
      'Pack marking',
      { rulesSets: [rulesMarking('marking', { 'newmark-charm': false })], items: [{ ...charm, weightCoin: 1 }] },
      { rulesSets: [rulesMarking('marking', { 'newmark-charm': true })], items: [{ ...charm, weightCoin: 2 }, { ...charm, id: 'charm-2', name: 'Second charm of newmark' }] },
    );
    expect(await playerReads('harm of newmark')).toEqual([]);
    expect(await updateNames('Pack marking', 'gm')).toMatchObject({ added: ['Second charm of newmark'], changed: ['Charm of newmark'] });
  });

  it('#1584:a category the Update itself stops marking unidentified', async () => {
    const charm = { id: 'charm', name: 'Charm of oldmark', category: 'oldmark-charm' };
    await updated(
      'Pack unmarking',
      { rulesSets: [rulesMarking('unmarking', { 'oldmark-charm': true })], items: [{ ...charm, weightCoin: 1 }, { ...charm, id: 'charm-2', name: 'Second charm of oldmark' }] },
      { rulesSets: [rulesMarking('unmarking', { 'oldmark-charm': false })], items: [{ ...charm, weightCoin: 2 }] },
    );
    expect(await playerReads('harm of oldmark')).toEqual([]);
    expect(await updateNames('Pack unmarking', 'gm')).toMatchObject({ changed: ['Charm of oldmark'], removed: ['Second charm of oldmark'] });
  });

  it('#1584:an item masked in another campaign that uses the pack', async () => {
    const marks = await ok(as(world.gm, importPack, { pack: packOf('Barrow rules', '1', { rulesSets: [rulesMarking('barrow-rules', { 'barrow-charm': true })] }) }));
    await ok(as(world.gm, attachPack, { campaignId: world.otherCampaignId, packId: marks }));
    const charm = { id: 'charm', name: 'Charm of twocamps', category: 'barrow-charm' };
    await updated('Pack shared', { items: [{ ...charm, weightCoin: 1 }] }, { items: [{ ...charm, weightCoin: 2 }] }, [world.otherCampaignId]);
    expect(await playerReads('twocamps')).toEqual([]);
    for (const campaignId of [world.campaignId, world.otherCampaignId]) {
      expect((await updateNames('Pack shared', 'all', campaignId)).changed).toEqual([]);
      expect((await updateNames('Pack shared', 'gm', campaignId)).changed).toEqual(['Charm of twocamps']);
    }
  });

  it('plain items added, changed and removed are announced to players', async () => {
    const item = (part: string, more: Fields = {}) => ({ id: part.toLowerCase(), name: `${part} plainpack`, category: 'trinket', ...more });
    await updated('Pack plain', { items: [item('Changed', { weightCoin: 1 }), item('Removed')] }, { items: [item('Changed', { weightCoin: 2 }), item('Added')] });
    expect(await updateNames('Pack plain', 'all')).toEqual({ added: ['Added plainpack'], changed: ['Changed plainpack'], removed: ['Removed plainpack'] });
    // Both players read the one line.
    expect(await playerReads('Added plainpack')).toHaveLength(2);
  });

  it('#1232:a patch arriving with the secret condition it names is the GM’s, and so is its removal', async () => {
    const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
    const dread = { id: 'bog-dread', name: 'Bog dread', appearsAs: 'Restless', gmOnly: ['name'] };
    const patch = { id: 'dread-mark', match: { kind: 'condition', ids: ['bog-dread'] }, change: { icon: '☽' } };
    const packId = await updated('Pack dread', { items: [rope] }, { items: [rope], conditions: [dread], patches: [patch] });
    expect(await playerReads('bog-dread')).toEqual([]);
    expect(JSON.stringify((await updateNames('Pack dread', 'gm')).added)).toContain('bog-dread');
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf('Pack dread', '3', { items: [rope] }) }));
    expect(await playerReads('bog-dread')).toEqual([]);
    expect(JSON.stringify((await updateNames('Pack dread', 'gm')).removed)).toContain('bog-dread');
  });

  it('a patch arriving with an open condition it names is announced to players', async () => {
    const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
    const patch = { id: 'soaked-mark', match: { kind: 'condition', ids: ['fen-soaked'] }, change: { icon: '☂' } };
    await updated('Pack soaked', { items: [rope] }, { items: [rope], conditions: [{ id: 'fen-soaked', name: 'Fen-soaked' }], patches: [patch] });
    expect(JSON.stringify((await updateNames('Pack soaked', 'all')).added)).toContain('condition fen-soaked');
  });

  // Purpose (#1857): an Update's patches on plain items that stay in the pack are all in the players' line, none in the GM's.
  it('patches on plain items still in the pack are announced when added, changed and removed', async () => {
    const items = ['added', 'changed', 'removed'].map((part) => ({ id: `${part}-net`, name: `Net ${part}`, category: 'trinket' }));
    const patch = (part: string, weightCoin: number) => ({ id: `${part}-net-weight`, match: { kind: 'item', ids: [`${part}-net`] }, change: { weightCoin } });
    await updated('Pack netted', { items, patches: [patch('changed', 3), patch('removed', 3)] }, { items, patches: [patch('changed', 4), patch('added', 3)] });
    const names = await updateNames('Pack netted', 'all');
    for (const part of ['added', 'changed', 'removed'] as const) expect(names[part]).toEqual([expect.stringContaining(`item ${part}-net`)]);
    expect(await updateNames('Pack netted', 'gm')).toEqual({ added: [], changed: [], removed: [] });
    expect(await playerReads('item changed-net')).toHaveLength(2);
  });

  it('a patch removed together with the plain item it names is announced to players', async () => {
    const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
    const hook = { id: 'reed-hook', name: 'Reed hook', category: 'trinket' };
    const patch = { id: 'hook-weight', match: { kind: 'item', ids: ['reed-hook'] }, change: { weightCoin: 3 } };
    await updated('Pack unhooked', { items: [rope, hook], patches: [patch] }, { items: [rope] });
    expect(JSON.stringify((await updateNames('Pack unhooked', 'all')).removed)).toContain('item reed-hook');
  });

  it('a patch removed together with the open condition it names is announced to players', async () => {
    const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
    const patch = { id: 'chill-mark', match: { kind: 'condition', ids: ['reed-chill'] }, change: { icon: '☂' } };
    await updated('Pack thawed', { items: [rope], conditions: [{ id: 'reed-chill', name: 'Reed chill' }], patches: [patch] }, { items: [rope] });
    expect(JSON.stringify((await updateNames('Pack thawed', 'all')).removed)).toContain('condition reed-chill');
  });

  /** A pack whose patch names a secret condition; its second version drops the condition, its third is `last`. */
  async function patchOutlives(name: string, id: string, last: (patch: Fields) => Fields) {
    const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
    const patch = { id: 'outliving-mark', match: { kind: 'condition', ids: [id] }, change: { icon: '☽' } };
    const packId = await updated(
      name,
      { items: [rope], conditions: [{ id, name: `The ${id}`, appearsAs: 'Restless', gmOnly: ['name'] }], patches: [patch] },
      { items: [rope], patches: [patch] },
    );
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf(name, '3', { items: [rope], ...last(patch) }) }));
  }

  it('#1629-F3:a patch an Update removes after an earlier Update removed the secret condition it names', async () => {
    await patchOutlives('Pack outlived', 'mire-weeping', () => ({}));
    expect(await playerReads('mire-weeping')).toEqual([]);
    expect(JSON.stringify((await updateNames('Pack outlived', 'gm')).removed)).toContain('condition mire-weeping');
  });

  it('#1629-F3:a patch an Update changes after an earlier Update removed the secret condition it names', async () => {
    await patchOutlives('Pack altered', 'peat-weeping', (patch) => ({ patches: [{ ...patch, change: { icon: '☂' } }] }));
    expect(await playerReads('peat-weeping')).toEqual([]);
    expect(JSON.stringify((await updateNames('Pack altered', 'gm')).changed)).toContain('condition peat-weeping');
  });

  it('#1629-F3:a patch an Update adds after an earlier Update removed the secret condition it names', async () => {
    const rope = { id: 'rope', name: 'Reed rope', category: 'trinket' };
    const patch = { id: 'late-mark', match: { kind: 'condition', ids: ['silt-weeping'] }, change: { icon: '☽' } };
    const packId = await updated('Pack belated', { items: [rope], conditions: [{ id: 'silt-weeping', name: 'The silt-weeping', appearsAs: 'Restless', gmOnly: ['name'] }] }, { items: [rope] });
    await ok(as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: packOf('Pack belated', '3', { items: [rope], patches: [patch] }) }));
    expect(await playerReads('condition silt-weeping')).toEqual([]);
    expect(JSON.stringify((await updateNames('Pack belated', 'gm')).added)).toContain('condition silt-weeping');
  });
});

// ---- Deletions -------------------------------------------------------------------------------------------------------

describe('whole deletions still work', () => {
  it('a campaign, and with it its whole homebrew pack holding a masked and a plain item', async () => {
    const campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Short Watch', created_by: world.gm.id }).select('id').single()).id as string;
    must(await world.admin.from('members').insert({ campaign_id: campaignId, user_id: world.gm.id, base_role: 'gm' }).select('user_id'));
    await save({ id: 'watch-1', name: 'Watch lamp', category: 'trinket', startsUnidentified: true }, campaignId);
    await save({ id: 'watch-2', name: 'Watch rope', category: 'trinket' }, campaignId);
    const home = must(await world.admin.from('packs').select('id').eq('campaign_id', campaignId).single()).id as string;
    expect(must(await world.admin.from('library_entries').select('id').eq('pack_id', home))).toHaveLength(2);
    must(await world.admin.from('campaigns').delete().eq('id', campaignId).select('id'));
    expect(must(await world.admin.from('packs').select('id').eq('id', home))).toEqual([]);
    expect(must(await world.admin.from('library_entries').select('id').eq('pack_id', home))).toEqual([]);
  });

  it('a pack in use with a masked item', async () => {
    const packId = await ok(as(world.gm, importPack, { pack: packOf('Pack dropped', '1', { items: [{ id: 'lamp', name: 'Lamp', category: 'trinket', startsUnidentified: true }] }) }));
    await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId }));
    await ok(as(world.gm, deletePack, { packId, ownerUserId: world.gm.id }));
    expect(must(await world.admin.from('library_entries').select('id').eq('pack_id', packId))).toEqual([]);
  });
});
