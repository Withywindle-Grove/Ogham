// The level-up loop, LU7b (#834; supabase/migrations/20261212020000_lu7b_834_spell_book_guard.sql). TEST project only;
// invented names (Wren, Odo, Dame Orrin, river pearls). In plain words:
//   1. The spell book (lu-22, lu-26, lu-31): a player confirms a level that learns a spell and a cantrip, and both go in
//      the book in the same change; the owner's Undo from the log takes them off, and the GM's leaves the same state;
//      a plain change of an approved character's book by its player is still refused, and a spell twice is refused.
//   2. A mentor's words (hard rule 5; Francis, 11 Dec: hide them): a player reads a shown mentor's words and never who
//      the person is (the pack, its entry, the character); a hidden mentor not at all, nor an outsider; the GM reads all.
//   3. Treasure counted once (lu-3): part of a counted stack split off counts nothing, nor after the split's Undo;
//      treasure added to a counted stack counts once, and only it; the Undo of a merge keeps the count right; an undone
//      count frees its units.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { confirmLevel, markMentor, showMentor, hideMentor, type LevellingCharacter, type MentorWords } from '../../src/modules/characters/levelUpData.ts';
import { addToPartyXp } from '../../src/modules/characters/partyXp.ts';
import { loadShownMentors } from '../../src/modules/characters/trainingData.ts';
import { addItem, moveItem, type CarrierRef, type ItemCopy } from '../../src/modules/inventory/inventory.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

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
const said = (done: { ok: true } | { ok: false; message: string }) => (done.ok ? 'done' : done.message);
const latestEvent = async (campaignId: string, type: string) =>
  must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('type', type).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1))[0]!.id as string;
const undo = (person: Person, campaignId: string, eventId: string, author: Person) => as(person, undoChange, { campaignId, eventId, authorUserId: author.id });

type Table = { campaignId: string; odo: LevellingCharacter; dame: string };

/** A fresh campaign: Odo (player B's, a level 3 caster whose book holds one spell) and Dame Orrin, a person of it. */
async function freshTable(): Promise<Table> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Fen Almanac', created_by: world.gm.id }).select().single());
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaign.id, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
  const [odo, dame] = must(
    await world.admin
      .from('actors')
      .insert([
        { campaign_id: campaign.id, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', level: 3, classes: [{ classRef: 'hedge-caster', level: 3, xp: 5000 }], hp_max: 8, hp_current: 8, spell_book: ['glimmer'], creation: { method: 'rolled' }, expertise: { 'herb-lore': 2 } },
        { campaign_id: campaign.id, kind: 'npc', name: 'Dame Orrin', owner_type: 'gm', owner_user_id: null, approval: 'approved', status: 'active', level: 7, classes: [{ classRef: 'lantern-warden', level: 7, xp: 0 }], hp_max: null, hp_current: null, spell_book: [], creation: {}, expertise: {} },
      ])
      .select('id, campaign_id, owner_user_id'),
  ) as { id: string; campaign_id: string; owner_user_id: string | null }[];
  return { campaignId: campaign.id as string, odo: { id: odo!.id, campaignId: odo!.campaign_id, ownerUserId: odo!.owner_user_id }, dame: dame!.id };
}
const bookOf = async (id: string) => must(await world.admin.from('actors').select('level, spell_book').eq('id', id).single());

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('1. the spell book (lu-22, lu-26, lu-31)', () => {
  const learned = { spells: ['mire-grip'], cantrips: ['reed-hum'] };

  // Purpose (lu-26): a player confirms a level that learns a spell and a cantrip: both go in the book with the level,
  // in one change of the character, so one Undo takes the whole level back.
  it('a player takes a level that learns spells; they go in the book', async () => {
    const t = await freshTable();
    await ok(as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3, picks: learned }));
    expect(await bookOf(t.odo.id)).toEqual({ level: 4, spell_book: ['glimmer', 'mire-grip', 'reed-hum'] });
    const lines = must(await world.admin.from('events').select('after').eq('campaign_id', t.campaignId).eq('type', 'level.confirm').eq('target_table', 'actors')) as { after: Record<string, unknown> }[];
    expect(lines).toHaveLength(1);
    expect(lines[0]!.after.spell_book).toEqual(['glimmer', 'mire-grip', 'reed-hum']);
  });

  // Purpose (lu-31, lu-32, the two doors): the owner's Undo from the log takes the spells off with the level; the GM's
  // Undo of the same level leaves the same state.
  it("the owner's Undo takes the spells off, and the GM's leaves the same state", async () => {
    const after: unknown[] = [];
    for (const who of [world.playerB, world.gm]) {
      const t = await freshTable();
      await ok(as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3, picks: learned }));
      await ok(undo(who, t.campaignId, await latestEvent(t.campaignId, 'level.confirm'), world.playerB));
      after.push(await bookOf(t.odo.id));
    }
    expect(after).toEqual([{ level: 3, spell_book: ['glimmer'] }, { level: 3, spell_book: ['glimmer'] }]);
  });

  // Purpose (cr-13, hard rule 3): outside a level-up, a player still can't change an approved character's book; a level
  // that would put a spell in twice is refused whole; a pick that is not a list of ids is refused.
  it('a plain change of the book is still refused, and so is a spell twice', async () => {
    const t = await freshTable();
    expect((await world.playerB.db.from('actors').update({ spell_book: ['glimmer', 'mire-grip'] }).eq('id', t.odo.id).select('id')).error).toBeTruthy();
    expect(said(await as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3, picks: { spells: ['glimmer'] } }))).toBe('Each spell goes in the book once.');
    expect(said(await as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3, picks: { spells: 'mire-grip' } }))).toBe("The level's picks don't fit.");
    expect(await bookOf(t.odo.id)).toEqual({ level: 3, spell_book: ['glimmer'] });
  });
});

describe("1b. a level's other picks: a trait's rolled spell and expertise (part 4)", () => {
  const rolled = { 'fen-gifts': { listId: 'fen-gifts', spell: 'mire-grip', level: 1 } };
  const picksOf = async (id: string) => must(await world.admin.from('actors').select('level, creation, expertise').eq('id', id).single());

  // Purpose (lu-26, lu-31; 20261212030000_lu7b_834_creation_guard.sql): a player confirms a level whose trait rolled a
  // spell and that adds expertise points: the creation record keeps the roll and the points are added, in the level's
  // one change; the owner's Undo takes both back, and the GM's leaves the same state.
  it("a level writes a trait's rolled spell and new expertise; either Undo takes them back", async () => {
    const after: unknown[] = [];
    for (const who of [world.playerB, world.gm]) {
      const t = await freshTable();
      await ok(as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3, picks: { traitSpells: rolled, expertise: { 'herb-lore': 3, 'reed-craft': 1 } } }));
      expect(await picksOf(t.odo.id)).toEqual({ level: 4, creation: { method: 'rolled', traitSpells: rolled }, expertise: { 'herb-lore': 3, 'reed-craft': 1 } });
      await ok(undo(who, t.campaignId, await latestEvent(t.campaignId, 'level.confirm'), world.playerB));
      after.push(await picksOf(t.odo.id));
    }
    expect(after).toEqual([
      { level: 3, creation: { method: 'rolled' }, expertise: { 'herb-lore': 2 } },
      { level: 3, creation: { method: 'rolled' }, expertise: { 'herb-lore': 2 } },
    ]);
  });

  // Purpose (ex-2, cr-13, hard rule 3): a level can't take expertise points away from a player's character, and outside a
  // level-up a player still can't change an approved character's creation record.
  it('a level that takes points away is refused, and a plain change of the record still is', async () => {
    const t = await freshTable();
    // The guard's refusal is a permission one (42501), which the app words as such.
    expect(said(await as(world.playerB, confirmLevel, { character: t.odo, classIndex: 0, level: 4, hpGain: 3, picks: { expertise: { 'herb-lore': 1 } } }))).toBe("You don't have permission to do that.");
    expect((await world.playerB.db.from('actors').update({ creation: { method: 'rolled', traitSpells: rolled } }).eq('id', t.odo.id).select('id')).error).toBeTruthy();
    expect(await picksOf(t.odo.id)).toEqual({ level: 3, creation: { method: 'rolled' }, expertise: { 'herb-lore': 2 } });
  });
});

describe("2. a mentor's words (hard rule 5)", () => {
  const ORRIN: MentorWords = { name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trainsTo: 6, place: 'The Fenwatch keep, a day north' };

  // Purpose (hard rule 5; Francis, 11 Dec): a player reads a shown mentor's words and never who the person is; a hidden
  // mentor not at all, nor an outsider ever; the GM reads every row, the person included.
  it('a player reads the words of a shown mentor only, never the person', async () => {
    const t = await freshTable();
    const mentor = await ok(as(world.gm, markMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    const words = async (person: Person) => must(await person.db.rpc('shown_mentors', { campaign: t.campaignId }));
    expect(await words(world.playerA)).toEqual([]);
    await ok(as(world.gm, showMentor, { campaignId: t.campaignId, person: { actorId: t.dame }, words: ORRIN }));
    const read = await words(world.playerA);
    expect(read).toEqual([{ id: mentor.id, name: 'Dame Orrin', classes: ['lantern-warden'], level: 7, trains_to: 6, place: 'The Fenwatch keep, a day north', shown: true }]);
    expect(JSON.stringify(read)).not.toContain(t.dame);
    expect(await loadShownMentors(asDb(world.playerB), t.campaignId)).toEqual([{ id: mentor.id, ...ORRIN }]);
    for (const person of [world.playerA, world.playerB, world.outsider]) {
      expect(must(await person.db.from('mentors').select('id').eq('campaign_id', t.campaignId))).toEqual([]);
    }
    expect(await words(world.outsider)).toEqual([]);
    expect(must(await world.gm.db.from('mentors').select('actor_id, shown').eq('campaign_id', t.campaignId))).toEqual([{ actor_id: t.dame, shown: true }]);
    const version = must(await world.admin.from('mentors').select('version').eq('id', mentor.id).single()).version as number;
    await ok(as(world.gm, hideMentor, { mentor: { ...mentor, version } }));
    expect(await words(world.playerA)).toEqual([]);
  });
});

describe('3. treasure counted once (lu-3)', () => {
  const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
  const ash = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.ashId, locationId: null, ownerUserId: world.playerB.id, archived: false });
  let pearl: ItemCopy;

  beforeAll(async () => {
    const read = readPackJson(
      JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Fen treasure' },
        items: [{ id: 'river-pearl', name: 'River pearl', category: 'treasure', weightCoin: 1, slots: 1, stack: 10, value: { gp: 5 } }],
      }),
    );
    if (!read.ok) throw new Error(read.message);
    const pack = await ok(as(world.gm, importPack, { pack: read.pack }));
    await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId: pack }));
    const entry = must(await world.gm.db.from('library_entries').select('id').eq('pack_id', pack).single()).id as string;
    pearl = { libraryEntryId: entry, name: 'River pearl', category: 'treasure', weightCoin: 1, slots: 1, stack: 10 };
  }, 120_000);

  const count = (lineId: string) => as(world.gm, addToPartyXp, { campaignId: world.campaignId, source: 'treasure', amount: 5, what: 'River pearls', from: { kind: 'inventory_line', ref: lineId } });
  const pearls = async () =>
    (must(await world.admin.from('inventory_lines').select('id, actor_id, qty').eq('campaign_id', world.campaignId).eq('name', 'River pearl').order('created_at')) as { id: string; actor_id: string; qty: number }[]);
  const countsOf = async (lineId: string) =>
    (must(await world.admin.from('party_xp_counts').select('units, party_xp_lines!inner(undone)').eq('line_id', lineId)) as unknown as { units: number; party_xp_lines: { undone: boolean } }[])
      .filter((c) => !c.party_xp_lines.undone)
      .reduce((sum, c) => sum + c.units, 0);
  const version = async (id: string) => must(await world.admin.from('inventory_lines').select('version').eq('id', id).single()).version as number;

  // Purpose (lu-3; review of #1049, Important 4): part of a counted stack handed to another character is the same
  // treasure: it counts nothing, nor does the stack, before or after the hand-over's Undo.
  it('part of a counted stack split off counts nothing, nor after its Undo', async () => {
    const stack = await ok(as(world.playerA, addItem, { carrier: wren(), item: pearl, qty: 3, howGot: 'found' }));
    const first = await ok(count(stack.id));
    expect(first.from).toEqual({ kind: 'inventory_line', ref: stack.id });
    expect(await countsOf(stack.id)).toBe(3);
    await ok(as(world.playerA, moveItem, { line: { id: stack.id, carrier: wren(), version: await version(stack.id) }, to: ash(), qty: 1, of: 3 }));
    const part = (await pearls()).find((l) => l.actor_id === world.ashId)!;
    expect([await countsOf(stack.id), await countsOf(part.id)]).toEqual([2, 1]);
    expect(said(await count(stack.id))).toBe('That treasure has been counted already.');
    expect(said(await count(part.id))).toBe('That treasure has been counted already.');
    await ok(undo(world.playerA, world.campaignId, await latestEvent(world.campaignId, 'inventory.move'), world.playerA));
    expect((await pearls()).map((l) => l.qty)).toEqual([3]);
    expect(await countsOf(stack.id)).toBe(3);
    expect(said(await count(stack.id))).toBe('That treasure has been counted already.');
  });

  // Purpose (lu-3; review of #1049, Important 4): pearls found later and given onto a counted stack count once, and only
  // they (the line's second count, named after it); the Undo of the merge leaves two uncounted between the two lines;
  // an undone count frees its units.
  it('treasure added to a counted stack counts once, and only it', async () => {
    const [stack] = await pearls();
    const found = await ok(as(world.playerB, addItem, { carrier: ash(), item: pearl, qty: 2, howGot: 'found' }));
    await ok(as(world.playerB, moveItem, { line: { id: found.id, carrier: ash(), version: await version(found.id) }, to: wren(), qty: 2, of: 2 }));
    expect((await pearls()).map((l) => l.qty)).toEqual([5]);
    expect(await countsOf(stack!.id)).toBe(3);
    // The merge's Undo: two pearls go back to Ash; between the two lines two are still not counted.
    await ok(undo(world.playerB, world.campaignId, await latestEvent(world.campaignId, 'inventory.move'), world.playerB));
    expect((await pearls()).map((l) => l.qty)).toEqual([3, 2]);
    expect((await countsOf(stack!.id)) + (await countsOf(found.id))).toBe(3);
    await ok(as(world.playerB, moveItem, { line: { id: found.id, carrier: ash(), version: await version(found.id) }, to: wren(), qty: 2, of: 2 }));
    expect((await pearls()).map((l) => l.qty)).toEqual([5]);
    const second = await ok(count(stack!.id));
    expect(second.from).toEqual({ kind: 'inventory_line', ref: `${stack!.id}#2` });
    expect(await countsOf(stack!.id)).toBe(5);
    expect(said(await count(stack!.id))).toBe('That treasure has been counted already.');
    await ok(undo(world.gm, world.campaignId, await latestEvent(world.campaignId, 'xp.addToParty'), world.gm));
    expect(await countsOf(stack!.id)).toBe(3);
    expect((await ok(count(stack!.id))).from).toEqual({ kind: 'inventory_line', ref: `${stack!.id}#3` });
  });

  // Purpose (hard rules 3 and 5): every member reads the counts, nobody writes them through the API, an outsider reads none.
  it('members read the counts; nobody writes them', async () => {
    const rows = must(await world.playerB.db.from('party_xp_counts').select('line_id, units').eq('campaign_id', world.campaignId));
    expect(rows.length).toBeGreaterThan(0);
    expect(must(await world.outsider.db.from('party_xp_counts').select('line_id').eq('campaign_id', world.campaignId))).toEqual([]);
    for (const person of [world.playerA, world.gm]) {
      expect((await person.db.from('party_xp_counts').update({ units: 0 }).eq('campaign_id', world.campaignId).select()).error).toBeTruthy();
    }
  });
});
