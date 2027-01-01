// A character in play picks a patron when its rule went on later (#2681; …_patron_2681_pick_in_play.sql). A local stack or
// the TEST project; invented names (Odo, Circle Ombrey, a dusk hood). In plain words:
//   1. The owner, or the GM for them, picks it once: the patron goes on the record, the garb of each tier reached in the
//      pack, free, in the same request; the same request sent again changes nothing.
//   2. Undo takes both out; only whoever picked it or the GM may, and not once the garb was used or a level was taken.
//   3. Refused, with nothing changed: another person, a character not in play, one that has a patron, a patron whose rule
//      is off or that doesn't take the class, and garb that isn't this patron's or is of a tier not reached.
//   4. A player still can't write the patron on the record directly.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import { encodeEventTag } from '../../src/core/eventTags.ts';
import type { Db } from '../../src/core/supabase.ts';
import type { CharacterRef } from '../../src/modules/characters/commands.ts';
import { confirmLevel } from '../../src/modules/characters/levelUpData.ts';
import { pickPatron, undoPickPatron } from '../../src/modules/characters/patronPick.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaign = '';
let items: Record<string, string> = {};
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I, requestId?: string) {
  const done = await runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input, requestId ? { requestId } : {});
  return done.ok ? 'done' : done.message;
}

const RECORD = { scores: { STR: 9 } };
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Dusk circles', version: '1', kind: 'homebrew' },
  options: [
    { id: 'circles', name: 'Circles', default: 'on', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
    { id: 'far-circles', name: 'Far circles', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
  ],
  classes: [
    {
      id: 'reed-singer',
      name: 'Reed singer',
      progression: [
        { level: 1, spellSlots: [1, 0] },
        { level: 3, spellSlots: [2, 1] },
        { level: 5, spellSlots: [2, 2, 1] },
      ],
    },
    { id: 'eel-catcher', name: 'Eel catcher', progression: [{ level: 1 }] },
  ],
  patrons: [
    {
      id: 'circle-ombrey',
      name: 'Circle Ombrey',
      option: 'circles',
      followers: { classes: ['reed-singer'] },
      holyGarb: [
        { atSpellLevel: 0, text: 'A dusk hood', itemIds: ['dusk-hood'] },
        { atSpellLevel: 2, text: 'A pierced lamp', itemIds: ['pierced-lamp'] },
        { atSpellLevel: 3, text: 'A moth cloak', itemIds: ['moth-cloak'] },
      ],
    },
    { id: 'circle-farrow', name: 'Circle Farrow', option: 'far-circles', followers: { classes: ['reed-singer'] } },
  ],
  items: [
    { id: 'dusk-hood', name: 'Dusk hood', category: 'clothing', forSale: false },
    { id: 'pierced-lamp', name: 'Pierced lamp', category: 'gear', forSale: false },
    { id: 'moth-cloak', name: 'Moth cloak', category: 'clothing', forSale: false },
    { id: 'eel-spear', name: 'Eel spear', category: 'gear' },
  ],
});

/** A level 3 reed singer of player A's, made before the circles went on. */
async function hero(over: Record<string, unknown> = {}): Promise<CharacterRef> {
  const row = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: campaign, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active',
        level: 3, classes: [{ classRef: 'reed-singer', level: 3, xp: 0 }], hp_max: 8, hp_current: 8, creation: RECORD, ...over,
      })
      .select('id')
      .single(),
  );
  return { id: row.id as string, campaignId: campaign, ownerType: 'user', ownerUserId: world.playerA.id, approval: 'approved', archived: false };
}
const record = async (c: CharacterRef) => must(await world.admin.from('actors').select('creation').eq('id', c.id).single()).creation as Record<string, unknown>;
const pack = async (c: CharacterRef) => must(await world.admin.from('inventory_lines').select('id, name, qty, how_got').eq('actor_id', c.id).order('name')) as { id: string; name: string; qty: number; how_got: string }[];
const pick = (person: Person, c: CharacterRef, garb: string[] = ['dusk-hood', 'pierced-lamp'], patronId = 'circle-ombrey', requestId?: string) =>
  as(person, pickPatron, { character: c, patronId, garb: garb.map((g) => items[g]!) }, requestId);
const undo = (person: Person, c: CharacterRef, author = person) => as(person, undoPickPatron, { campaignId: campaign, characterId: c.id, authorUserId: author.id });
/** The function itself, past the command's own rule. */
const call = async (person: Person, name: string, args: Record<string, unknown>) =>
  (await (person.db as unknown as { rpc: (name: string, args: unknown) => PromiseLike<{ error: { message: string } | null }> }).rpc(name, args)).error?.message ?? 'done';
const REFUSED = "You don't have permission to do that.";

beforeAll(async () => {
  world = await buildWorld();
  campaign = must(await world.admin.from('campaigns').insert({ name: 'The Dusk Fen', created_by: world.gm.id }).select('id').single()).id as string;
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
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  const imported = await runCommand(registry, asDb(world.gm), (await loadCurrentUser(asDb(world.gm))) as CurrentUser, importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  expect(await as(world.gm, attachPack, { campaignId: campaign, packId: imported.value })).toBe('done');
  const entries = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', imported.value).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  items = Object.fromEntries(entries.map((e) => [e.pack_entry_id, e.id]));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('1. the pick', () => {
  // Purpose: the record is as creation writes it, the garb is in the pack, free, and the Log has one line that names it.
  it('puts the patron on the record and its garb in the pack, once for a request', async () => {
    for (const person of [world.playerA, world.gm]) {
      const c = await hero();
      const requestId = crypto.randomUUID();
      expect(await pick(person, c, undefined, undefined, requestId)).toBe('done');
      const lines = await pack(c);
      expect(lines.map(({ name, qty, how_got }) => [name, qty, how_got])).toEqual([['Dusk hood', 1, 'found'], ['Pierced lamp', 1, 'found']]);
      const saved = await record(c);
      expect(saved).toEqual({
        ...RECORD,
        patron: { id: 'circle-ombrey', name: 'Circle Ombrey' },
        patronGarb: { patron: 'circle-ombrey', items: ['dusk-hood', 'pierced-lamp'], lines: lines.map((l) => ({ id: l.id, qty: 1 })) },
      });
      expect(await pick(person, c, undefined, undefined, requestId)).toBe('done');
      expect(await pack(c)).toHaveLength(2);
      const events = must(await world.playerB.db.from('events').select('type, level, actor_user_id').eq('target_id', c.id).eq('request_id', requestId));
      expect(events).toEqual([{ type: 'character.pickPatron', level: 'simple', actor_user_id: person.id }]);
    }
  }, 120_000);
});

describe('2. its Undo', () => {
  // Purpose: the record is as it was before and the garb is out, with a full copy of each line in the log; then one may
  // pick again, and that pick has its own Undo.
  it('takes the patron and the garb out, and lets one pick again', async () => {
    const c = await hero();
    expect(await pick(world.playerA, c)).toBe('done');
    expect(await undo(world.playerA, c)).toBe('done');
    expect(await record(c)).toEqual(RECORD);
    expect(await pack(c)).toEqual([]);
    const gone = must(await world.admin.from('events').select('before, reverts_event_id').eq('campaign_id', campaign).eq('type', 'character.undoPickPatron').eq('target_table', 'inventory_lines'));
    expect(gone.map((e) => (e.before as { name: string }).name).sort()).toEqual(['Dusk hood', 'Pierced lamp']);
    expect(gone.every((e) => e.reverts_event_id)).toBe(true);
    expect(await undo(world.playerA, c)).toBe('That was already undone.');
    expect(await pick(world.playerA, c)).toBe('done');
    expect(await undo(world.gm, c, world.playerA)).toBe('done');
    expect(await record(c)).toEqual(RECORD);
  }, 120_000);

  // Purpose: the GM's pick is the GM's to undo, and nobody else's.
  it('is for whoever picked it, or the GM', async () => {
    const c = await hero();
    expect(await pick(world.gm, c)).toBe('done');
    for (const person of [world.playerA, world.playerB, world.outsider]) expect(await call(person, 'undo_pick_patron', { campaign, actor: c.id })).toBe(REFUSED);
    expect(await undo(world.gm, c)).toBe('done');
  }, 120_000);

  // Purpose (review, 1): a device can name a save of its own "character.pickPatron". Neither a draft's save nor a change in
  // play is a pick by that name alone, so the patron that the GM approved stays.
  it('never takes off a patron that creation gave, whatever name a save was sent with', async () => {
    const made = { ...RECORD, patron: { id: 'circle-ombrey', name: 'Circle Ombrey' } };
    const c = await hero({ approval: 'draft' });
    const tag = () => encodeEventTag({ type: 'character.pickPatron', level: 'simple', requestId: crypto.randomUUID() });
    const saved = await world.playerA.db.from('actors').update({ creation: made }).eq('id', c.id).select('id').setHeader('x-grimoire-command', tag());
    expect(saved.error).toBeNull();
    must(await world.playerA.db.from('actors').update({ approval: 'pending' }).eq('id', c.id).select('id'));
    must(await world.gm.db.from('actors').update({ approval: 'approved' }).eq('id', c.id).select('id'));
    const named = must(await world.admin.from('events').select('id').eq('target_id', c.id).eq('type', 'character.pickPatron'));
    expect(named, 'the save carries the name').toHaveLength(1);
    expect(await call(world.playerA, 'undo_pick_patron', { campaign, actor: c.id })).toBe('That was already undone.');
    expect(await record(c)).toMatchObject({ patron: { id: 'circle-ombrey' } });
  }, 120_000);

  // Purpose (review, 1): the functions name their own lines, so a device that sends another name can't make the pick or its
  // Undo read as something else, which another Undo might then put back in part.
  it('names its own lines, whatever name the device sent', async () => {
    const c = await hero();
    const sent = (name: string, args: Record<string, unknown>) =>
      (world.playerA.db as unknown as { rpc: (name: string, args: unknown) => { setHeader: (name: string, value: string) => PromiseLike<{ error: { message: string } | null }> } })
        .rpc(name, { campaign, actor: c.id, ...args })
        .setHeader('x-grimoire-command', encodeEventTag({ type: 'inventory.remove', level: 'simple', requestId: crypto.randomUUID() }));
    expect((await sent('pick_patron', { patron: 'circle-ombrey', garb: [items['dusk-hood']] })).error).toBeNull();
    const garb = (await pack(c))[0]!.id;
    expect((await sent('undo_pick_patron', {})).error).toBeNull();
    const types = must(await world.admin.from('events').select('type').in('target_id', [c.id, garb]).in('type', ['character.pickPatron', 'character.undoPickPatron', 'inventory.remove']).order('seq'));
    expect(types.map((e) => e.type).sort()).toEqual(['character.pickPatron', 'character.pickPatron', 'character.undoPickPatron', 'character.undoPickPatron']);
  }, 120_000);

  // Purpose: garb in use stays, and so does the patron with it: nothing is half undone.
  it('is refused once the garb was worn, or a level was taken', async () => {
    const c = await hero();
    expect(await pick(world.playerA, c)).toBe('done');
    const hood = (await pack(c))[0]!;
    must(await world.playerA.db.from('inventory_lines').update({ equipped: true }).eq('id', hood.id).select('id'));
    expect(await undo(world.playerA, c)).toBe("The garb has been used since, so this can't be undone.");
    expect(await pack(c)).toHaveLength(2);
    expect(await record(c)).toMatchObject({ patron: { id: 'circle-ombrey' } });

    const d = await hero();
    expect(await pick(world.playerA, d)).toBe('done');
    expect(await as(world.playerA, confirmLevel, { character: { id: d.id, campaignId: campaign, ownerUserId: world.playerA.id }, classIndex: 0, level: 4, hpGain: 3 })).toBe('done');
    expect(await undo(world.playerA, d)).toBe('A level was taken since. Undo the level first.');
  }, 120_000);
});

describe('3. what is refused', () => {
  // Purpose: only the owner and the GM, by the function itself too, and only for a character in play.
  it('another person, and a character not in play', async () => {
    const c = await hero();
    for (const person of [world.playerB, world.outsider]) expect(await call(person, 'pick_patron', { campaign, actor: c.id, patron: 'circle-ombrey', garb: [] })).toBe(REFUSED);
    for (const over of [{ approval: 'pending' }, { status: 'archived' }, { status: 'dead' }]) {
      const d = await hero(over);
      expect(await call(world.gm, 'pick_patron', { campaign, actor: d.id, patron: 'circle-ombrey', garb: [] }), JSON.stringify(over)).toBe("That character isn't in play in this campaign.");
    }
    expect(await record(c)).toEqual(RECORD);
  }, 120_000);

  // Purpose: a patron already picked is never changed here; one that is off, unknown or for another class is no choice.
  it('a second patron, one that is off, and one for another class', async () => {
    const c = await hero();
    expect(await pick(world.playerA, c, [], 'circle-farrow')).toBe("That isn't in this campaign's setting rules now.");
    expect(await pick(world.playerA, c, [], 'circle-nowhere')).toBe("That isn't in this campaign's setting rules now.");
    expect(await record(c)).toEqual(RECORD);
    expect(await pick(world.playerA, c, [])).toBe('done');
    expect(await pick(world.playerA, c, [])).toBe('That was picked already.');
    const catcher = await hero({ classes: [{ classRef: 'eel-catcher', level: 3, xp: 0 }] });
    expect(await pick(world.playerA, catcher, [])).toBe("That isn't open to this character's class.");
  }, 120_000);

  // Purpose: free garb is this patron's alone, each once, and only of the tiers reached: level 3 casts spells of level 2.
  it('garb of a later tier, of nobody, or twice', async () => {
    const c = await hero();
    for (const garb of [['moth-cloak'], ['eel-spear'], ['dusk-hood', 'dusk-hood']]) expect(await pick(world.playerA, c, garb), garb.join()).toBe("That garb isn't given with it.");
    expect(await pack(c)).toEqual([]);
    expect(await record(c)).toEqual(RECORD);
    const older = await hero({ level: 5, classes: [{ classRef: 'reed-singer', level: 5, xp: 0 }] });
    expect(await pick(world.playerA, older, ['dusk-hood', 'pierced-lamp', 'moth-cloak'])).toBe('done');
  }, 120_000);
});

describe('4. the way in stays narrow', () => {
  // Purpose: a player's direct write of the patron is refused, before a pick and after one.
  it('a player writes no patron on the record directly', async () => {
    const c = await hero();
    const direct = () => world.playerA.db.from('actors').update({ creation: { ...RECORD, patron: { id: 'circle-ombrey', name: 'Circle Ombrey' } } }).eq('id', c.id).select('id');
    expect((await direct()).error?.message).toBe('Only the GM can change how an approved character was made.');
    expect(await pick(world.playerA, c)).toBe('done');
    expect((await direct()).error?.message).toBe('Only the GM can change how an approved character was made.');
  }, 120_000);
});
