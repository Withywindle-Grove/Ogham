// Ticket #2139 (specs/magic-tab.md, MGT1; hard rule 5): the spells a scroll or a book holds (`items[].spells`) are the
// GM's until nothing of the thing is hidden. No migration of its own: `spells` is not on private.face_keys (#2047,
// 20261226020620_fix_2047_face_parts.sql), so it is one of private.late_parts. These tests hold that lock shut. On what
// the database sends, never on what a screen draws. A local slot or CI's local database; invented names only. No spell
// here has an entry of its own, so its id in a player's read can only come from the scroll.
//
// Purposes, each a test below:
//   As a player, not allowed: an unidentified scroll's line, its log lines, the campaign library and the stored entry name
//     none of its spells; nor do they after the scroll is split, given away, handed back, removed and put back. The GM's
//     read of the entry has them.
//   As a player, allowed: an identified book's line and entry name its spells; a scroll's line does once its true name is
//     told and nothing else of it is hidden. The Undo of that tell, and "Hide it again", take them off the line and out of
//     every log line.
//   A scroll whose curse is still hidden keeps its spells the GM's after its true name is told; told everything, it shows
//     them.
//   A patch on a scroll's spells reaches no player before the spells may be known, and does after.
//   A scroll whose entry is gone from the pack names its spells to the GM alone, on the kept row.
//   A homebrew scroll masked by `startsUnidentified` alone, saved, changed and handed out, names its spells to no player.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import type { FactId } from '../../src/modules/inventory/hiddenFacts.ts';
import { addItem, moveItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { saveHomebrewEntry } from '../../src/modules/library/homebrew.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const user = (await loadCurrentUser(asDb(person))) as CurrentUser;
  const done = await runCommand(registry, asDb(person), user, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const SPELLS = ['q-hush-the-mire', 'q-fen-lamp'];
const SECRET = /q-hush-the-mire|q-fen-lamp|q-patched-mist/;
const SCROLL = { name: 'Scroll of the Hushed Mire', category: 'scroll', appearsAs: 'Damp scroll', looks: 'Reed paper.', weightCoin: 1, stack: 10, spells: SPELLS };

interface Table {
  world: World;
  packId: string;
  entries: Map<string, string>;
}
async function table(): Promise<Table> {
  const world = await buildWorld();
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Hushed Mire Rules' },
      rulesSets: [
        {
          id: 'mire-rules',
          name: 'Mire rules',
          itemCategories: [
            { id: 'scroll', name: 'Scrolls', singular: 'Scroll', unidentified: true },
            { id: 'book', name: 'Books', singular: 'Book' },
          ],
        },
      ],
      items: [
        { id: 'scroll-01', ...SCROLL },
        { id: 'scroll-02', ...SCROLL, name: 'Scroll of the Sour Mire', cursed: true },
        { id: 'scroll-03', ...SCROLL, name: 'Scroll of the Lost Mire' },
        { id: 'book-01', name: 'Reed-bound book', category: 'book', spells: SPELLS },
      ],
      patches: [{ id: 'mist-mark', name: 'Mist mark', match: { kind: 'item', ids: ['scroll-01'] }, change: { spells: ['q-patched-mist'] } }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  const packId = await as(world.gm, importPack, { pack: read.pack });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  return { world, packId, entries: new Map(rows.map((r) => [r.pack_entry_id, r.id])) };
}
async function clear(on: Table | undefined) {
  if (!on) return;
  await on.world.admin.from('packs').delete().eq('id', on.packId);
  await tearDownWorld(on.world);
}

let t: Table;
beforeAll(async () => {
  t = await table();
}, 300_000);
afterAll(() => clear(t), 120_000);

const wren = (on: Table): CarrierRef => ({ campaignId: on.world.campaignId, actorId: on.world.wrenId, locationId: null, ownerUserId: on.world.playerA.id, archived: false });
const ash = (on: Table): CarrierRef => ({ campaignId: on.world.campaignId, actorId: on.world.ashId, locationId: null, ownerUserId: on.world.playerB.id, archived: false });
const addEntry = (on: Table, libraryEntryId: string, qty = 1) =>
  as(on.world.gm, addItem, { carrier: wren(on), item: { libraryEntryId, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 }, qty, howGot: 'found' });
const add = (on: Table, id: string, qty = 1) => addEntry(on, on.entries.get(id)!, qty);
const refOf = (on: Table, line: Pick<InventoryLine, 'id'>) => ({ id: line.id, carrier: wren(on) });
const tell = (on: Table, line: InventoryLine, fact: FactId | 'everything') => as(on.world.gm, tellItem, { line: refOf(on, line), fact });
const spellsOn = async (person: Person, id: string) => (must(await person.db.from('inventory_lines').select('item_data').eq('id', id))[0]!.item_data as Record<string, unknown>).spells;
const logOf = async (person: Person, id: string) => JSON.stringify(must(await person.db.from('events').select('before, after').eq('target_id', id)));
const entryOf = async (on: Table, person: Person, id: string) => ((await loadCampaignEntries(asDb(person), on.world.campaignId)) ?? []).find((e) => e.packEntryId === id);
async function undoLatest(on: Table, by: Person, type: string) {
  const eventId = await latestChange(asDb(by), on.world.campaignId, type, by.id, null);
  if (!eventId) throw new Error(`no ${type} line`);
  await as(by, undoChange, { campaignId: on.world.campaignId, eventId, authorUserId: by.id });
}
/** Everything a person reads of the campaign's things: every line, kept row and log line, and the entry given. */
async function readsOf(on: Table, person: Person, entryId: string) {
  const { campaignId } = on.world;
  const [lines, kept, log, stored, library] = await Promise.all([
    person.db.from('inventory_lines').select('*').eq('campaign_id', campaignId),
    person.db.from('inventory_line_secrets').select('*').eq('campaign_id', campaignId),
    person.db.from('events').select('*').eq('campaign_id', campaignId),
    person.db.from('library_entries').select('*').eq('id', on.entries.get(entryId)!),
    entryOf(on, person, entryId),
  ]);
  return { lines: must(lines), kept: must(kept), log: must(log), stored: must(stored), library };
}
async function noPlayerReads(on: Table, entryId: string, when: string) {
  for (const person of [on.world.playerA, on.world.playerB]) {
    const reads = await readsOf(on, person, entryId);
    expect(reads.lines.length, `${when}: the lines are read`).toBeGreaterThan(0);
    for (const [road, rows] of Object.entries(reads)) expect(JSON.stringify(rows) ?? '', `${when}: ${road}`).not.toMatch(SECRET);
  }
}

describe('#2139: an unidentified scroll does not tell its spells', () => {
  it('as a player, not allowed: no road names them, also after a split, a give, a hand-back, a removal and its Undo', async () => {
    // A world of its own: every line and log line of the campaign is read.
    const fresh = await table();
    try {
      const { gm, playerA, playerB } = fresh.world;
      const scroll = await add(fresh, 'scroll-01', 3);
      await noPlayerReads(fresh, 'scroll-01', 'added');
      expect(await entryOf(fresh, playerA, 'scroll-01')).toMatchObject({ name: 'Damp scroll', data: { looks: SCROLL.looks } });
      expect((await entryOf(fresh, gm, 'scroll-01'))?.data).toMatchObject({ spells: SPELLS });
      const part = await as(playerA, moveItem, { line: refOf(fresh, scroll), to: ash(fresh), qty: 1, of: 3 });
      await noPlayerReads(fresh, 'scroll-01', 'split');
      await as(playerB, moveItem, { line: { id: part.id, carrier: ash(fresh) }, to: wren(fresh), qty: 1, of: 1 });
      await noPlayerReads(fresh, 'scroll-01', 'handed back');
      const [stack] = must(await gm.db.from('inventory_lines').select('id, qty').eq('campaign_id', fresh.world.campaignId)) as { id: string; qty: number }[];
      expect(stack!.qty).toBe(3);
      await as(playerA, removeItem, { line: refOf(fresh, stack!), qty: 3, of: 3 });
      await undoLatest(fresh, playerA, 'inventory.remove');
      await noPlayerReads(fresh, 'scroll-01', 'removed and put back');
      await as(playerA, moveItem, { line: refOf(fresh, stack!), to: ash(fresh), qty: 3, of: 3 });
      await noPlayerReads(fresh, 'scroll-01', 'given');
    } finally {
      await clear(fresh);
    }
  }, 300_000);

  it('as a player, allowed: an identified book names its spells, on its line and in the library', async () => {
    const book = await add(t, 'book-01');
    for (const person of [t.world.playerA, t.world.playerB]) {
      expect(await spellsOn(person, book.id)).toEqual(SPELLS);
      expect((await entryOf(t, person, 'book-01'))?.data).toMatchObject({ spells: SPELLS });
    }
  });

  it('the true name brings them where nothing else is hidden; its Undo, and "Hide it again", take them back', async () => {
    const scroll = await add(t, 'scroll-01');
    const { gm, playerA, playerB } = t.world;
    for (const back of ['Undo', 'hide'] as const) {
      await tell(t, scroll, 'name');
      for (const person of [playerA, playerB]) expect(await spellsOn(person, scroll.id), back).toEqual(SPELLS);
      if (back === 'Undo') await undoLatest(t, gm, 'inventory.tell');
      else await as(gm, untellItem, { line: refOf(t, scroll), fact: ['name', 'magic'] });
      for (const person of [playerA, playerB]) {
        expect(await spellsOn(person, scroll.id), back).toBeUndefined();
        expect(await logOf(person, scroll.id), back).not.toMatch(SECRET);
      }
    }
  });

  it('a scroll whose curse is still hidden keeps them the GM’s after its name is told', async () => {
    const scroll = await add(t, 'scroll-02');
    const { playerA, playerB } = t.world;
    await tell(t, scroll, 'name');
    for (const person of [playerA, playerB]) {
      expect(await spellsOn(person, scroll.id)).toBeUndefined();
      expect(await logOf(person, scroll.id)).not.toMatch(SECRET);
      expect(JSON.stringify(await entryOf(t, person, 'scroll-02'))).not.toMatch(SECRET);
    }
    await tell(t, scroll, 'everything');
    for (const person of [playerA, playerB]) expect(await spellsOn(person, scroll.id)).toEqual(SPELLS);
  });

  it('a patch on them reaches no player before they may be known, and does after', async () => {
    // A world of its own: a tell on any line of the scroll opens a patch to the campaign.
    const fresh = await table();
    try {
      const { gm, playerA, playerB } = fresh.world;
      const scroll = await add(fresh, 'scroll-01');
      const patchOf = (person: Person) => entryOf(fresh, person, 'mist-mark');
      expect(await patchOf(gm)).toBeDefined();
      for (const person of [playerA, playerB]) {
        expect(await patchOf(person)).toBeUndefined();
        expect(JSON.stringify(must(await person.db.from('library_entries').select('*').eq('pack_id', fresh.packId).neq('pack_entry_id', 'book-01')))).not.toMatch(SECRET);
      }
      await tell(fresh, scroll, 'name');
      for (const person of [playerA, playerB]) expect(await patchOf(person)).toBeDefined();
    } finally {
      await clear(fresh);
    }
  }, 300_000);

  it('a scroll whose entry is gone names them to the GM alone', async () => {
    const { world } = t;
    const scroll = await add(t, 'scroll-03');
    must(await world.admin.from('library_entries').delete().eq('id', t.entries.get('scroll-03')!).select('id'));
    const kept = async (person: Person) => must(await person.db.from('inventory_line_secrets').select('kept').eq('id', scroll.id));
    expect(await kept(world.gm)).toEqual([{ kept: { spells: SPELLS } }]);
    for (const person of [world.playerA, world.playerB]) {
      expect(await kept(person)).toEqual([]);
      expect(await spellsOn(person, scroll.id)).toBeUndefined();
      expect(await logOf(person, scroll.id)).not.toMatch(SECRET);
    }
  });

  it('a homebrew scroll that only says it starts unidentified names them to no player', async () => {
    const fresh = await table();
    try {
      const { gm, campaignId } = fresh.world;
      const data = { id: 'own-scroll', name: 'Scroll of the Kept Mire', category: 'book', appearsAs: 'Dry scroll', startsUnidentified: true, spells: SPELLS };
      for (const weightCoin of [1, 2]) await as(gm, saveHomebrewEntry, { campaignId, campaignName: 'The Reedmouth Delve', kind: 'item', data: { ...data, weightCoin } });
      expect((await entryOf(fresh, gm, 'own-scroll'))?.data).toMatchObject({ spells: SPELLS });
      const [row] = must(await gm.db.from('library_entries').select('id').eq('pack_entry_id', 'own-scroll')) as { id: string }[];
      fresh.entries.set('own-scroll', row!.id);
      await addEntry(fresh, row!.id);
      await noPlayerReads(fresh, 'own-scroll', 'homebrew');
    } finally {
      await clear(fresh);
    }
  }, 300_000);
});
