// A growth at each level, and the rolls a character still has from levels it already passed (#2569, part 2;
// …_level_2569_earlier_rolls.sql): public.confirm_level's `picks.growth`, public.roll_earlier_level and its table,
// public.earlier_rolls. Test database only; invented names. In plain words:
//   1. A level's growth stands after the ones before it, every other detail stays, and the record keeps it; a growth that
//      does not fit is refused. The Undo takes it out again, but not once a detail changed after it.
//   2. An earlier level's roll is kept, a miss too, once for a level; its Undo makes the level owe it again.
//   3. Only the owner and the GM may, only for a level reached that owes one, and only they read the record.
//   4. The app's reader and the database say the same levels.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { rollEarlier, type EarlierPicks } from '../../src/modules/characters/earlierRoll.ts';
import { levelsOwed, loadEarlierLevels, type EarlierLevels } from '../../src/modules/characters/earlierLevels.ts';
import { confirmLevel, type LevellingCharacter } from '../../src/modules/characters/levelUpData.ts';
import { EARLIER_LEVEL_CASES, EARLIER_SPELL_CASES, EARLIER_SPELLS } from '../../src/testing/earlierLevelCases.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaign: string;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

const DETAILS = { tables: { 'moss-kin-looks': 'Damp, green hair' }, age: '110', height: '52', averaged: ['height'], growth: ['Moss on both heels'] };

/** A character of player A's at a level, straight into the table: no record of any level. */
async function hero(over: Record<string, unknown> = {}, level = 3): Promise<LevellingCharacter> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: campaign, kind: 'pc', name: 'Wren', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active',
        level, classes: [{ classRef: 'lantern-warden', level, xp: 0 }], hp_max: 12, hp_current: 12, fields: { languages: 'Common', _details: DETAILS }, spell_book: ['cold-wick'], ...over,
      })
      .select('id')
      .single(),
  );
  return { id: row.id as string, campaignId: campaign, ownerUserId: world.playerA.id };
}
const sheet = async (who: LevellingCharacter) => must(await world.admin.from('actors').select('level, spell_book, fields').eq('id', who.id).single());
const growths = async (who: LevellingCharacter) => ((await sheet(who)).fields as { _details: { growth?: string[] } })._details.growth;
const growth = (words: string): EarlierPicks => ({ growth: [words], words: [`Moss growth: ${words}`] });
const sign = (spells: string[], row = '7–8'): EarlierPicks => ({ roll: { steps: [{ table: 'new-sign', row }], added: spells }, spells, words: ['Fen signs: a roll'] });
const owed = async (person: Person, who: LevellingCharacter) => {
  const read = (await loadEarlierLevels(asDb(person), who.id)) as EarlierLevels;
  return { growth: levelsOwed('growth', read), roll: levelsOwed('roll', read) };
};
/** Undoes the newest change of a kind on this character, from its record's line. */
async function undo(person: Person, who: LevellingCharacter, type: string, author = person) {
  const table = type === 'level.confirm' ? 'level_ups' : 'earlier_rolls';
  const rows = must(await world.admin.from(table).select('id').eq('actor_id', who.id).eq('undone', false).order('created_at', { ascending: false }).limit(1));
  const line = must(await world.admin.from('events').select('id').eq('target_id', rows[0]!.id).eq('type', type).single());
  return as(person, undoChange, { campaignId: campaign, eventId: line.id as string, authorUserId: author.id });
}
const call = (person: Person, args: Record<string, unknown>) => (person.db as unknown as { rpc: (name: string, args: unknown) => PromiseLike<{ data: { id: string } | null; error: { message: string } | null }> }).rpc('roll_earlier_level', args);

beforeAll(async () => {
  world = await buildWorld();
  campaign = must(await world.admin.from('campaigns').insert({ name: 'The Heron Fen', created_by: world.gm.id, mode: 'downtime' }).select('id').single()).id as string;
  must(
    await world.admin
      .from('members')
      .insert([
        { campaign_id: campaign, user_id: world.gm.id, base_role: 'gm' },
        { campaign_id: campaign, user_id: world.playerA.id, base_role: 'player' },
        { campaign_id: campaign, user_id: world.playerB.id, base_role: 'player' },
      ])
      .select(),
  );
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('1. a growth with the level', () => {
  const level = (who: LevellingCharacter, picks: Record<string, unknown>, person = world.playerA) => as(person, confirmLevel, { character: who, classIndex: 0, level: 4, hpGain: 4, figures: { languages: 'Common, Eelish' }, picks });

  // Purpose: the new growth stands after the one from creation, the other details and the level's figures stay, the
  // record keeps it, and the owner's Undo puts the sheet back as it was.
  it('adds it after the ones before, keeps the rest, and the Undo takes it out', async () => {
    const who = await hero();
    const before = await sheet(who);
    await level(who, { growth: [' Reeds behind the ears '], words: ['Moss growth: Reeds behind the ears'] });
    expect((await sheet(who)).fields).toEqual({ languages: 'Common, Eelish', _details: { ...DETAILS, growth: ['Moss on both heels', 'Reeds behind the ears'] } });
    expect(must(await world.playerA.db.from('level_ups').select('picks').eq('actor_id', who.id).single()).picks).toMatchObject({ growth: [' Reeds behind the ears '] });
    await undo(world.playerA, who, 'level.confirm');
    expect(await sheet(who)).toEqual(before);
  }, 120_000);

  // Purpose: a character whose details were never filled in gets its first growth, in the shape the app reads.
  it('starts the details of a character that has none', async () => {
    const who = await hero({ fields: {} });
    await level(who, { growth: ['Duckweed under the nails'] });
    expect((await sheet(who)).fields).toEqual({ languages: 'Common, Eelish', _details: { tables: {}, growth: ['Duckweed under the nails'] } });
  }, 120_000);

  // Purpose: one level gives one growth of 1 to 200 letters; anything else is refused and the level is not taken.
  it('refuses a growth that does not fit', async () => {
    const who = await hero();
    for (const wrong of ['Reeds', { a: 1 }, [], [7], [' '], ['x'.repeat(201)], ['Reeds', 'Lichen']]) {
      await expect(level(who, { growth: wrong }), JSON.stringify(wrong).slice(0, 20)).rejects.toThrow("The level's picks don't fit.");
    }
    expect(await sheet(who)).toMatchObject({ level: 3, fields: { _details: DETAILS } });
  }, 120_000);

  // Purpose: a detail changed after the level is not lost by the level's Undo: the Undo is refused.
  it('refuses the Undo once a detail changed after it', async () => {
    const who = await hero();
    await level(who, { growth: ['Reeds behind the ears'] });
    const now = (await sheet(who)).fields as { _details: object };
    must(await world.gm.db.from('actors').update({ fields: { ...now, _details: { ...now._details, age: '111' } } as never }).eq('id', who.id).select('id'));
    await expect(undo(world.playerA, who, 'level.confirm')).rejects.toThrow("That's changed since. Undo the later change first.");
    expect(await growths(who)).toEqual(['Moss on both heels', 'Reeds behind the ears']);
  }, 120_000);
});

describe('2. a roll for a level taken before', () => {
  // Purpose: the growths owed are the levels less the growths on the sheet; each is kept on its level, the lowest first or
  // not, and once each is made none is left.
  it('keeps a growth for each level that owes one, and no more', async () => {
    const who = await hero();
    expect((await owed(world.playerA, who)).growth).toEqual([2, 3]);
    await as(world.playerA, rollEarlier, { character: who, level: 3, picks: growth('Reeds behind the ears') });
    expect((await owed(world.playerA, who)).growth).toEqual([2]);
    await expect(as(world.playerA, rollEarlier, { character: who, level: 3, picks: growth('A snail') })).rejects.toThrow('No roll is left for that level.');
    await as(world.gm, rollEarlier, { character: who, level: 2, picks: growth('Reeds behind the ears') });
    expect((await owed(world.gm, who)).growth).toEqual([]);
    expect((await sheet(who)).fields).toEqual({ languages: 'Common', _details: { ...DETAILS, growth: ['Moss on both heels', 'Reeds behind the ears', 'Reeds behind the ears'] } });
    for (const at of [1, 2, 3, 4]) await expect(as(world.gm, rollEarlier, { character: who, level: at, picks: growth('A snail') })).rejects.toThrow('No roll is left for that level.');
  }, 120_000);

  // Purpose: a level taken with its growth or its roll owes none, while one taken without still does.
  it('counts what a level’s own record holds', async () => {
    const who = await hero();
    await as(world.playerA, confirmLevel, { character: who, classIndex: 0, level: 4, hpGain: 4, picks: { growth: ['Lichen'], roll: { steps: [{ table: 'new-sign', row: '2–3' }] }, spells: [] } });
    await as(world.playerA, confirmLevel, { character: who, classIndex: 0, level: 5, hpGain: 4, picks: {} });
    expect(await owed(world.playerA, who)).toEqual({ growth: [2, 3, 5], roll: [2, 3, 5] });
    await expect(as(world.playerA, rollEarlier, { character: who, level: 4, picks: sign([]) })).rejects.toThrow('No roll is left for that level.');
    await as(world.playerA, rollEarlier, { character: who, level: 5, picks: sign([]) });
    expect(await owed(world.playerA, who)).toEqual({ growth: [2, 3, 5], roll: [2, 3] });
  }, 120_000);

  // Purpose: more growths on the sheet than levels (set by Edit) owe none.
  it('owes no growth when the sheet holds enough', async () => {
    const who = await hero({ fields: { _details: { tables: {}, growth: ['a', 'b', 'c', 'd'] } } });
    expect((await owed(world.playerA, who)).growth).toEqual([]);
    await expect(as(world.playerA, rollEarlier, { character: who, level: 3, picks: growth('A snail') })).rejects.toThrow('No roll is left for that level.');
  }, 120_000);

  // Purpose: a sign joins the book once; a miss and a sign the book holds change nothing on the sheet, and all three are
  // kept, so their levels owe none.
  it('keeps a sign, a repeat and a miss', async () => {
    const who = await hero({}, 4);
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: sign(['marsh-door', 'marsh-door']) });
    expect((await sheet(who)).spell_book).toEqual(['cold-wick', 'marsh-door']);
    await as(world.playerA, rollEarlier, { character: who, level: 3, picks: sign(['cold-wick']) });
    await as(world.playerA, rollEarlier, { character: who, level: 4, picks: sign([], '2–3') });
    expect((await sheet(who)).spell_book).toEqual(['cold-wick', 'marsh-door']);
    expect((await owed(world.playerA, who)).roll).toEqual([]);
    const kept = must(await world.playerA.db.from('earlier_rolls').select('level, kind, picks, actor_event_id').eq('actor_id', who.id).order('level'));
    expect(kept.map((r) => [r.level, r.kind, (r.picks as { spells: string[] }).spells, r.actor_event_id !== null])).toEqual([
      [2, 'roll', ['marsh-door', 'marsh-door'], true],
      [3, 'roll', ['cold-wick'], false],
      [4, 'roll', [], false],
    ]);
    // Its own line in the log, for the owner and the GM.
    const lines = must(await world.playerA.db.from('events').select('type, target_table').eq('target_id', (must(await world.admin.from('earlier_rolls').select('id').eq('actor_id', who.id).eq('level', 4).single()) as { id: string }).id));
    expect(lines).toEqual([{ type: 'level.rollEarlier', target_table: 'earlier_rolls' }]);
  }, 120_000);

  // Purpose: the owner's own Undo takes the sign out of the book (which a player can't change otherwise) or the growth off
  // the sheet, and the level owes its roll again; so does the Undo of a miss, and the GM's Undo.
  it('owes the roll again after its Undo', async () => {
    const who = await hero();
    const before = await sheet(who);
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: sign(['marsh-door']) });
    await undo(world.playerA, who, 'level.rollEarlier');
    expect(await sheet(who)).toEqual(before);
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: sign([]) });
    await undo(world.playerA, who, 'level.rollEarlier');
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: growth('Lichen') });
    await undo(world.gm, who, 'level.rollEarlier', world.playerA);
    expect(await sheet(who)).toEqual(before);
    expect(await owed(world.playerA, who)).toEqual({ growth: [2, 3], roll: [2, 3] });
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: sign(['marsh-door']) });
    expect((await sheet(who)).spell_book).toEqual(['cold-wick', 'marsh-door']);
  }, 120_000);
});

describe('2b. an Edit after the roll', () => {
  // Purpose: a detail changed after an earlier roll is not lost by that roll's Undo: the Undo is refused.
  it('refuses the Undo once a detail changed after it', async () => {
    const who = await hero();
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: growth('Lichen') });
    const now = (await sheet(who)).fields as { _details: object };
    must(await world.gm.db.from('actors').update({ fields: { ...now, _details: { ...now._details, age: '111' } } as never }).eq('id', who.id).select('id'));
    await expect(undo(world.playerA, who, 'level.rollEarlier')).rejects.toThrow("That's changed since. Undo the later change first.");
    expect(await growths(who)).toEqual(['Moss on both heels', 'Lichen']);
    expect((await owed(world.playerA, who)).growth).toEqual([3]);
  }, 120_000);
});

describe('4. the app and the database say the same levels', () => {
  // Purpose: the database takes a roll for exactly the levels the app's reader shows, also where the character's level and
  // its class's own differ.
  it.each(EARLIER_LEVEL_CASES)('$what', async ({ level, classes, owed: levels }) => {
    const who = await hero({ classes }, level);
    expect((await owed(world.playerA, who)).roll).toEqual(levels);
    const taken: number[] = [];
    for (const at_level of [1, 2, 3, 4, 5, 6]) {
      const { error } = await call(world.playerA, { campaign, actor: who.id, kind: 'roll', class_at: 0, at_level, picks: sign([]) });
      if (error) expect(error.message).toBe('No roll is left for that level.');
      else taken.push(at_level);
    }
    expect(taken).toEqual(levels);
  }, 120_000);
});

describe('3. who may, and what is refused', () => {
  const args = (who: LevellingCharacter, over: Record<string, unknown> = {}) => ({ campaign, actor: who.id, kind: 'growth', class_at: 0, at_level: 2, picks: growth('Lichen'), ...over });

  // Purpose: another player and an outsider can neither keep a roll nor read one, and nobody writes the table by hand.
  it('is the owner’s and the GM’s alone', async () => {
    const who = await hero();
    for (const person of [world.playerB, world.outsider]) expect((await call(person, args(who))).error?.message).toBe("You don't have permission to do that.");
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: growth('Lichen') });
    const rows = async (person: Person) => must(await person.db.from('earlier_rolls').select('level').eq('actor_id', who.id));
    expect([await rows(world.playerA), await rows(world.gm), await rows(world.playerB), await rows(world.outsider)]).toEqual([[{ level: 2 }], [{ level: 2 }], [], []]);
    const record = must(await world.admin.from('earlier_rolls').select('id').eq('actor_id', who.id).single()).id as string;
    for (const person of [world.playerB, world.outsider]) expect(must(await person.db.from('events').select('id').eq('target_id', record))).toEqual([]);
    for (const person of [world.playerA, world.gm]) {
      expect((await person.db.from('earlier_rolls').insert({ campaign_id: campaign, actor_id: who.id, kind: 'roll', level: 3 }).select()).error).toBeTruthy();
      expect((await person.db.from('earlier_rolls').update({ level: 3 }).eq('id', record).select()).error).toBeTruthy();
      const gone = await person.db.from('earlier_rolls').delete().eq('id', record).select();
      expect(gone.error !== null || gone.data!.length === 0).toBe(true);
    }
    expect(await rows(world.gm)).toEqual([{ level: 2 }]);
  }, 120_000);

  // Purpose: a level not reached, a level that is none, and picks of a wrong shape are refused, and nothing is written.
  it('refuses a level not reached and picks that do not fit', async () => {
    const who = await hero();
    const said = async (over: Record<string, unknown>) => (await call(world.playerA, args(who, over))).error?.message;
    for (const at_level of [4, 0, -1, null]) expect(await said({ at_level })).toBe('No roll is left for that level.');
    expect(await said({ kind: 'roll', at_level: 1, picks: sign([]) })).toBe('No roll is left for that level.');
    expect(await said({ kind: 'roll', class_at: 1, picks: sign([]) })).toBe('That character has no such class.');
    const steps = [{ table: 'new-sign', row: '1' }];
    for (const over of [
      { kind: 'luck' }, { kind: null }, { picks: null }, { picks: [] }, { picks: {} }, { picks: { growth: 'Lichen' } }, { picks: { growth: ['a', 'b'] } }, { picks: { growth: ['x'.repeat(201)] } },
      { picks: { growth: ['Lichen'], spells: ['marsh-door'] } }, { class_at: 1 }, { picks: { growth: ['Lichen'], words: ['x'.repeat(8000)] } },
      { kind: 'roll', picks: {} }, { kind: 'roll', picks: { roll: { steps: [] }, spells: [] } }, { kind: 'roll', picks: { roll: { steps } } }, { kind: 'roll', picks: { roll: { steps }, spells: [7] } },
      { kind: 'roll', picks: { roll: { steps }, spells: Array.from({ length: 11 }, (_, n) => `sign-${n}`) } }, { kind: 'roll', picks: { roll: { steps }, spells: [], growth: ['Lichen'] } },
    ]) expect(await said(over), JSON.stringify(over).slice(0, 60)).toBe("That roll doesn't fit.");
    expect(must(await world.admin.from('earlier_rolls').select('id').eq('actor_id', who.id))).toEqual([]);
    expect(await growths(who)).toEqual(DETAILS.growth);
  }, 120_000);

  // Purpose: with the class in the campaign's setting rules, a class that makes no roll at each level is refused, and the
  // one that does is not; a growth is the kindred's, so the class does not matter to it.
  it('refuses a roll the class does not make', async () => {
    const file = readPackJson(JSON.stringify({
      format: 'tabletop-pack', formatVersion: 2, meta: { name: 'Fen signs', version: '1', kind: 'homebrew' },
      classes: [{ id: 'lantern-warden', name: 'Lantern warden', spellcasting: { listId: 'fen-signs', runeRoll: 'new-sign' } }, { id: 'reed-walker', name: 'Reed walker' }],
    }));
    if (!file.ok) throw new Error(JSON.stringify(file));
    const packId = await as(world.gm, importPack, { pack: file.pack });
    await as(world.gm, attachPack, { campaignId: campaign, packId });
    const warden = await hero();
    const walker = await hero({ classes: [{ classRef: 'reed-walker', level: 3, xp: 0 }] });
    await as(world.playerA, rollEarlier, { character: warden, level: 2, picks: sign(['marsh-door']) });
    await expect(as(world.playerA, rollEarlier, { character: walker, level: 2, picks: sign(['marsh-door']) })).rejects.toThrow('That class makes no roll at each level.');
    await as(world.playerA, rollEarlier, { character: walker, level: 2, picks: growth('Lichen') });
  }, 120_000);

  // Purpose: once the campaign's packs hold spells, only one of them can go into the book this way; a sign the book has
  // already still counts as a repeat.
  it('refuses a spell the setting rules don’t have', async () => {
    const file = readPackJson(JSON.stringify({
      format: 'tabletop-pack', formatVersion: 2, meta: { name: 'More fen signs', version: '1', kind: 'homebrew' },
      spells: EARLIER_SPELLS,
    }));
    if (!file.ok) throw new Error(JSON.stringify(file));
    const packId = await as(world.gm, importPack, { pack: file.pack });
    await as(world.gm, attachPack, { campaignId: campaign, packId });
    const who = await hero();
    await expect(as(world.playerA, rollEarlier, { character: who, level: 2, picks: sign(['marsh-door', 'the-sky-itself']) })).rejects.toThrow("That spell isn't in your setting rules.");
    expect((await sheet(who)).spell_book).toEqual(['cold-wick']);
    await as(world.playerA, rollEarlier, { character: who, level: 2, picks: sign(['marsh-door']) });
    await as(world.playerA, rollEarlier, { character: who, level: 3, picks: sign(['cold-wick']) });
    expect((await sheet(who)).spell_book).toEqual(['cold-wick', 'marsh-door']);
    // The cases the stand-in is held to as well (src/modules/characters/earlierLevels.test.ts).
    for (const { what, level, spells, said } of EARLIER_SPELL_CASES) {
      const { error } = await call(world.playerA, args(await hero(), { kind: 'roll', at_level: level, picks: sign(spells) }));
      expect(error?.message ?? null, what).toBe(said);
    }
  }, 120_000);

  // Purpose: a request that arrives twice (a lost answer sent again) gets the row it made, and adds nothing.
  it('gives a repeated request the row it made', async () => {
    const who = await hero();
    const requestId = crypto.randomUUID();
    const send = () => tagged(world.playerA, 'level.rollEarlier', requestId).rpc('roll_earlier_level', args(who) as never) as unknown as PromiseLike<{ data: { id: string }; error: unknown }>;
    const [one, two] = [await send(), await send()];
    expect([one.error, two.error]).toEqual([null, null]);
    expect(two.data.id).toBe(one.data.id);
    expect(await growths(who)).toEqual(['Moss on both heels', 'Lichen']);
  }, 120_000);

  // Purpose: a draft and a character out of play make no such roll.
  it('refuses a character that is not in play', async () => {
    const draft = await hero({ approval: 'draft' });
    const dead = await hero({ status: 'dead' });
    for (const who of [draft, dead]) expect((await call(world.playerA, args(who))).error?.message).toBe("That character isn't in play in this campaign.");
  }, 120_000);

  // Purpose: two devices that send the same level at the same time leave one result.
  it('keeps one result of two sent at once', async () => {
    const who = await hero();
    const both = await Promise.all([call(world.playerA, args(who, { picks: growth('Lichen') })), call(world.gm, args(who, { picks: growth('A snail') }))]);
    expect(both.filter((r) => r.error === null)).toHaveLength(1);
    expect(both.find((r) => r.error)!.error!.message).toBe('No roll is left for that level.');
    expect(await growths(who)).toHaveLength(2);
  }, 120_000);
});
