// What a class or a kindred gives after a character was made, picked by its player (#2803;
// supabase/migrations/20270102002200_new_picks_2803_by_the_player.sql). A local stack or the TEST project; invented names.
// What is owed, and the Undo, stand in the shared scenarios (src/testing/scenarios/newPicks.scenario.ts); here is what
// only the real database can show. In plain words:
//   1. A request sent twice adds once, and two devices at the same moment never take more than is owed.
//   2. A character not in play, and one of another campaign, get nothing.
//   3. The pick opens no other door: a player's direct write of the book, the list or the record is refused as before, and
//      so is an Undo that only claims to be of a pick. A list is undone by its player only while no spell was added since.
//   4. A table that players are not sent, and a change that the database does not read surely, go to the GM or are refused.
//   5. The GM's own way still works.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { setSpellBook } from '../../src/modules/characters/spellBook.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { newPicksPack } from '../../src/testing/scenarios/newPicksPack.ts';
import { tagged } from './sendTwice.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const NOT_OWED = "That pick isn't owed to this character now.";
const ASK_GM = 'Only your GM can pick this one.';

let world: World;
let campaign: string;
let packId: string;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}

/** An approved character of Player A's in the campaign, of one of the pack's classes. */
async function hero(classRef: string, over: Record<string, unknown> = {}): Promise<CharacterRef> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: campaign, kind: 'pc', name: 'Sedge', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active', level: 1, classes: [{ classRef, level: 1, xp: 0 }], race_ref: 'dry-folk', creation: {}, spell_book: [], ...over })
      .select('id')
      .single(),
  ) as { id: string };
  return { id: row.id, campaignId: campaign, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false };
}
const saved = async (c: CharacterRef) => must(await world.admin.from('actors').select('creation, spell_book').eq('id', c.id).single()) as { creation: unknown; spell_book: string[] };
type Rpc = { rpc: (name: string, args: unknown) => PromiseLike<{ error: { message: string; code?: string } | null }> };
/** The call itself, past the app's own check. */
const call = (c: CharacterRef, pick: { spells?: string[]; list?: string }, db: unknown = world.playerA.db, at = campaign) => (db as Rpc).rpc('pick_owed', { campaign: at, actor: c.id, ...pick });
const why = async (...args: Parameters<typeof call>) => (await call(...args)).error?.message ?? null;

beforeAll(async () => {
  world = await buildWorld();
  campaign = must(await world.admin.from('campaigns').insert({ name: 'The Heron Fen', created_by: world.gm.id, mode: 'downtime' }).select('id').single()).id as string;
  must(await world.admin.from('members').insert([world.gm, world.playerA, world.playerB].map((p, i) => ({ campaign_id: campaign, user_id: p.id, base_role: i === 0 ? 'gm' : 'player' }))).select());
  const made = await as(world.gm, importPack, {
    pack: newPicksPack({
      patches: [
        // A change the database does not read surely: one value deep inside a list's levels.
        { id: 'odd-moss', name: 'Odd moss', byOption: 'deep-lore=on', match: { kind: 'spellList', ids: ['moss-knacks'] }, change: { 'levels[level=1].spells': { append: ['lost-tune'] } } },
      ],
    }),
  });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  const attached = await as(world.gm, attachPack, { campaignId: campaign, packId });
  if (!attached.ok) throw new Error(attached.message);
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('public.pick_owed', () => {
  it('1. a request sent twice adds once', async () => {
    const c = await hero('lamps');
    const requestId = crypto.randomUUID();
    const send = () => why(c, { spells: ['dim-lamp'] }, tagged(world.playerA, 'character.pickOwed', requestId));
    expect([await send(), await send()]).toEqual([null, null]);
    expect((await saved(c)).spell_book).toEqual(['dim-lamp']);
    expect(must(await world.admin.from('events').select('id').eq('target_id', c.id).eq('type', 'character.pickOwed'))).toHaveLength(1);
  });

  it('1. two devices at the same moment take no more than is owed', async () => {
    const c = await hero('powers', { spell_book: ['soft-step'] });
    const said = await Promise.all([why(c, { spells: ['green-sleep'] }), why(c, { spells: ['slow-drip'] })]);
    expect(said.sort()).toEqual([NOT_OWED, null].sort());
    expect((await saved(c)).spell_book).toHaveLength(2);
  });

  it('2. a character not in play, or named with another campaign, gets nothing', async () => {
    for (const over of [{ approval: 'draft' }, { approval: 'pending' }, { status: 'dead' }]) {
      const c = await hero('lamps', over);
      expect(await why(c, { spells: ['dim-lamp'] }), JSON.stringify(over)).toBe("That character isn't in play in this campaign.");
      expect((await saved(c)).spell_book).toEqual([]);
    }
    const c = await hero('lamps');
    expect(await why(c, { spells: ['dim-lamp'] }, world.playerA.db, world.campaignId)).toBe("You don't have permission to do that.");
    expect(await why(c, {})).toBe(NOT_OWED);
    expect(await why(c, { spells: ['dim-lamp'], list: 'lamp-lore' })).toBe(NOT_OWED);
  });

  it('3. the player still writes neither the book nor the record by hand, before or after a pick', async () => {
    const c = await hero('two-lists');
    const byHand = async (...more: { spell_book: string[] }[]) => {
      for (const change of [...more, { spell_book: ['dim-lamp'] }, { creation: { spellList: 'lamp-lore', extra: 1 } }]) {
        const { data, error } = await (world.playerA.db as unknown as World['admin']).from('actors').update(change).eq('id', c.id).select('id');
        expect(error !== null || (data ?? []).length === 0, JSON.stringify(change)).toBe(true);
      }
    };
    await byHand();
    expect(await why(c, { list: 'moss-knacks' })).toBeNull();
    expect(await why(c, { spells: ['soft-step'] })).toBeNull();
    await byHand({ spell_book: [] });
    expect(await saved(c)).toEqual({ creation: { spellList: 'moss-knacks' }, spell_book: ['soft-step'] });
    // The record of the picks is nobody's to read.
    expect((await (world.playerA.db as unknown as { schema: (s: string) => World['admin'] }).schema('private').from('owed_picks').select('*')).error).not.toBeNull();
  });

  it("3. the log line is the function's own, and a line that only bears its name opens no Undo", async () => {
    // The GM's own change of the book, sent under the pick's name: the player's Undo of it is refused.
    const c = await hero('lamps', { spell_book: ['dim-lamp'] });
    must(await (tagged(world.gm, 'character.pickOwed', crypto.randomUUID()) as World['admin']).from('actors').update({ spell_book: ['dim-lamp', 'heron-eye'] }).eq('id', c.id).select());
    const [fake] = must(await world.admin.from('events').select('id, actor_user_id').eq('target_id', c.id).eq('type', 'character.pickOwed'));
    expect(await as(world.playerA, undoChange, { campaignId: campaign, eventId: fake!.id, authorUserId: world.playerA.id })).toMatchObject({ ok: false });
    expect((await saved(c)).spell_book).toEqual(['dim-lamp', 'heron-eye']);
    // And a pick sent under another name is logged as a pick.
    const d = await hero('lamps');
    expect(await why(d, { spells: ['fog-bell'] }, tagged(world.playerA, 'character.edit', crypto.randomUUID()))).toBeNull();
    expect(must(await world.admin.from('events').select('type').eq('target_id', d.id).neq('type', 'character.create')).map((e) => e.type)).toContain('character.pickOwed');
  });

  it('3. once the GM changed the book after the pick, the Undo says so and takes nothing', async () => {
    const c = await hero('lamps');
    expect(await why(c, { spells: ['fog-bell'] })).toBeNull();
    const [line] = must(await world.admin.from('events').select('id').eq('target_id', c.id).eq('type', 'character.pickOwed'));
    expect(await as(world.gm, setSpellBook, { character: c, spellIds: ['fog-bell', 'heron-eye'] })).toMatchObject({ ok: true });
    expect(await as(world.playerA, undoChange, { campaignId: campaign, eventId: line!.id, authorUserId: world.playerA.id })).toMatchObject({ ok: false });
    expect((await saved(c)).spell_book).toEqual(['fog-bell', 'heron-eye']);
  });

  it('3. a list is not undone by its player once a spell was added, so no second list gives its first spells', async () => {
    const c = await hero('two-lists');
    const undoOf = async (who: Person, type: string) => {
      const lines = must(await world.admin.from('events').select('id, after').eq('target_id', c.id).eq('type', 'character.pickOwed').is('reverts_event_id', null).order('seq', { ascending: false }));
      const line = lines.find((l) => type in (l.after as object))!;
      return as(who, undoChange, { campaignId: campaign, eventId: line.id, authorUserId: world.playerA.id });
    };
    expect(await why(c, { list: 'moss-knacks' })).toBeNull();
    expect(await why(c, { spells: ['soft-step'] })).toBeNull();
    expect(await undoOf(world.playerA, 'creation')).toMatchObject({ ok: false });
    expect(await saved(c)).toEqual({ creation: { spellList: 'moss-knacks' }, spell_book: ['soft-step'] });
    // The spell first, then the list.
    expect(await undoOf(world.playerA, 'spell_book')).toMatchObject({ ok: true });
    expect(await undoOf(world.playerA, 'creation')).toMatchObject({ ok: true });
    expect(await saved(c)).toEqual({ creation: {}, spell_book: [] });
    // The GM may undo the list at any time.
    expect(await why(c, { list: 'moss-knacks' })).toBeNull();
    expect(await why(c, { spells: ['soft-step'] })).toBeNull();
    expect(await undoOf(world.gm, 'creation')).toMatchObject({ ok: true });
    expect(await saved(c)).toEqual({ creation: {}, spell_book: ['soft-step'] });
  });

  it('4. a kindred’s table that players are not sent gives no pick', async () => {
    const [table] = must(await world.admin.from('library_entries').select('id, data').eq('pack_id', packId).eq('pack_entry_id', 'bog-roll'));
    const closed = await hero('plain', { race_ref: 'bog-folk' });
    must(await world.admin.from('library_entries').update({ data: { ...(table!.data as object), gmOnly: true } }).eq('id', table!.id).select());
    expect(await why(closed, { spells: ['frog-friend'] })).toBe(NOT_OWED);
    must(await world.admin.from('library_entries').update({ data: table!.data }).eq('id', table!.id).select());
    expect(await why(closed, { spells: ['frog-friend'] })).toBeNull();
  });

  it('4. a list that a change makes unsure goes to the GM, and the GM’s own way still works (5)', async () => {
    const choose = async (choice: string) => must(await world.admin.from('campaign_packs').update({ option_choices: { 'deep-lore': choice } }).eq('campaign_id', campaign).eq('pack_id', packId).select());
    const c = await hero('powers');
    await choose('on');
    expect(await why(c, { spells: ['soft-step'] })).toBe(ASK_GM);
    expect(await as(world.gm, setSpellBook, { character: c, spellIds: ['soft-step'] })).toMatchObject({ ok: true });
    await choose('off');
    expect(await why(c, { spells: ['slow-drip'] })).toBeNull();
    expect((await saved(c)).spell_book).toEqual(['soft-step', 'slow-drip']);
  });
});
