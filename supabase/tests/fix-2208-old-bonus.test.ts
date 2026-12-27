// Ticket #2208 (hard rule 5): the copy of an unidentified item made before its setting split the magic bonus out of the
// item's plain figure. Migration …_fix_2208_old_bonus.sql. Tests on what the database sends and keeps, never on what a
// screen draws. A local slot or CI's local database; invented names only (the Fen Rules' Reed shield and Eel spear).
//
// Purposes, each a test below:
//   After the Update that splits the bonus, the copy of an unidentified item equals that of one added after it: a shield, a
//     cursed shield, worn armour and a weapon; so does that of one named but still partly hidden. Its holder and another
//     player read the plain figure on the line and find the old one nowhere in the log, which has no new line about it, and
//     its version stays. The GM's armour class stays, and the holder's is that of a new shield.
//   A figure that is not the setting's with the bonus in it stays, and so do the copy of an item that was never
//     unidentified, that of one whose bonus is told, and that of one told in full. Hidden again, the last two get the plain
//     figure; so does the Undo of the tell.
//   The Undo of an older change (a told name, a removal) works after the Update, and brings the plain figure back.
//   The Update taken back: the figures go back, on the line and in its log; also where the pack keeps the block for the GM,
//     in both versions or in one. Only to a copy that held the figure: one that a later version brings, kept for the GM,
//     reaches no player, on the line or in the log.
//   An edit of the one item does what the Update does, and an entry whose armour the pack now keeps for the GM too.
//   An Update by the pack's owner reaches a campaign that another person runs, and a retired one.
//   An ordinary write still meets each trigger made again: it is logged, takes the item's details, is refused with an old
//     version or in a retired campaign, and drops a link mark; no member can let a change past them.
//   The Update works out no carrier's load for a line it moves (one for each line stopped a large Update), and an ordinary
//     write still does.
//   A tell of the bonus on an old copy gives what the same tell gives on a new one, for each kind of item and once for the
//     cursed shield, and its Undo puts the copy back with the plain figure; a figure that is not the exact sum stays beside the bonus.
//   The clean-up of what is there now (the migration's block replayed): lines and log lines get the plain figure, a retired
//     campaign's too, with no version moved; what they were is kept, for the database alone; run twice, nothing more
//     changes; the statement in the migration's header puts every figure back; and an Undo after the clean-up works.
//   The database reads a figure with a bonus in it as the app does.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { wornGearOf } from '../../src/app/EquipWarning.tsx';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { latestChange, undoChange } from '../../src/core/undo.ts';
import { workOutAc } from '../../src/modules/characters/play.ts';
import type { FactId } from '../../src/modules/inventory/hiddenFacts.ts';
import { addItem, removeItem, tellItem, untellItem, type CarrierRef, type InventoryLine } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries, type CampaignPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { adjustDice } from '../../src/modules/library/patches.ts';
import { settingInPlay } from '../../src/modules/library/settingInPlay.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(
  import.meta.glob<string>('../migrations/*_fix_2208_old_bonus.sql', { query: '?raw', import: 'default', eager: true }),
)[0]!;
const cleanUp = MIGRATION.slice(MIGRATION.indexOf('-- The clean-up (#2208)'), MIGRATION.indexOf('-- The clean-up ends.'));
/** The header's statement, without its comment marks. */
const putBack = MIGRATION.slice(MIGRATION.indexOf('--   do $back$'), MIGRATION.indexOf('--   end $back$;') + '--   end $back$;'.length).replace(/^--/gm, '');

const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I): Promise<O> {
  const user = (await loadCurrentUser(asDb(person))) as CurrentUser;
  const done = await runCommand(registry, asDb(person), user, command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}

type Data = Record<string, unknown>;
/** Each item's figures: with the bonus in them, and split. */
const FIGURES = {
  shield: [{ armour: { acBonus: 2 } }, { armour: { acBonus: 1, magicBonus: 1 } }],
  // Its curse is a fact of its own, so one told by name is still partly hidden.
  cursed: [{ armour: { acBonus: -1 } }, { armour: { acBonus: 1, magicBonus: -2 } }],
  mail: [{ armour: { aac: 16, ac: 3, base: 16 } }, { armour: { aac: 14, ac: 5, base: 14, magicBonus: 2 } }],
  spear: [{ weapon: { damage: '1d6+1' } }, { weapon: { damage: '1d6', magicBonus: 1 } }],
  // The old figure is not the new one with its bonus in it.
  odd: [{ armour: { acBonus: 4 } }, { armour: { acBonus: 1, magicBonus: 1 } }],
  // Never unidentified, by its category.
  known: [{ armour: { acBonus: 2 } }, { armour: { acBonus: 1, magicBonus: 1 } }],
  // With words for its bonus, so it can be told before the split.
  worded: [{ bonus: '+1', armour: { acBonus: 2 } }, { bonus: '+1', armour: { acBonus: 1, magicBonus: 1 } }],
} as const;
type ItemId = keyof typeof FIGURES;
/** The items whose old copy moves. */
const MOVED = ['shield', 'cursed', 'mail', 'spear'] as const;
const plainOf = (id: ItemId): Data =>
  Object.fromEntries(
    Object.entries(FIGURES[id][1]).flatMap(([block, figures]) => (typeof figures === 'object' ? [[block, Object.fromEntries(Object.entries(figures as Data).filter(([key]) => key !== 'magicBonus'))]] : [])),
  );
const itemOf = (id: ItemId, split: boolean): Data => ({
  id,
  name: `Eel Lord's ${id}`,
  appearsAs: `Reed ${id}`,
  category: id === 'known' ? 'plain-ward' : 'ward',
  slot: id === 'spear' ? 'hand' : id === 'mail' ? 'armour' : 'shield',
  looks: 'Bound in [[item:odd|reed]].',
  ...(id === 'cursed' ? { cursed: true } : {}),
  ...FIGURES[id][split ? 1 : 0],
});

function fenRules(split: boolean) {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Rules', version: split ? '0.2' : '0.1' },
      rulesSets: [
        {
          id: 'fen-rules',
          name: 'Fen rules',
          attack: { style: 'ascending', unarmouredAC: 10 },
          itemCategories: [
            { id: 'ward', name: 'Wards', singular: 'Ward', unidentified: true },
            { id: 'plain-ward', name: 'Plain wards', singular: 'Plain ward' },
          ],
        },
      ],
      items: (Object.keys(FIGURES) as ItemId[]).map((id) => itemOf(id, split)),
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

let world: World;
let packId: string;
let entries: Map<string, string>;
const update = (split: boolean) => as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: fenRules(split) });

beforeAll(async () => {
  world = await buildWorld();
  packId = await as(world.gm, importPack, { pack: fenRules(false) });
  await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  const rows = must(await world.gm.db.from('library_entries').select('id, pack_entry_id').eq('pack_id', packId).eq('kind', 'item')) as { id: string; pack_entry_id: string }[];
  entries = new Map(rows.map((r) => [r.pack_entry_id, r.id]));
}, 300_000);
beforeEach(() => update(false), 60_000);
afterAll(async () => {
  if (!world) return;
  if (packId) await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 120_000);

const wren = (): CarrierRef => ({ campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false });
const refOf = (line: { id: string }) => ({ id: line.id, carrier: wren() });
const add = (id: ItemId) =>
  as(world.gm, addItem, {
    carrier: wren(),
    item: { libraryEntryId: entries.get(id)!, name: 'Whatever the device says', category: 'junk', weightCoin: null, slots: null, stack: 1 },
    qty: 1,
    howGot: 'found',
  });
const tell = (line: { id: string }, fact: FactId | 'everything') => as(world.gm, tellItem, { line: refOf(line), fact });
const untell = (line: { id: string }, fact: FactId | 'everything') => as(world.gm, untellItem, { line: refOf(line), fact });
const remove = (line: { id: string }) => as(world.gm, removeItem, { line: refOf(line), qty: 1, of: 1 });
const lineRow = async (person: Person, id: string) => must(await person.db.from('inventory_lines').select('*').eq('id', id))[0]!;
const copyOn = async (id: string, person: Person = world.playerA) => (await lineRow(person, id)).item_data as Data;
const blocksOf = (data: Data) => Object.fromEntries(Object.entries(data).filter(([key]) => key === 'weapon' || key === 'armour'));
const blocksOn = async (id: string, person: Person = world.playerA) => blocksOf(await copyOn(id, person));
/** The weapon and armour blocks of every copy that a person reads in the log of a line, oldest first. */
async function loggedBlocks(person: Person, id: string) {
  const rows = must(await person.db.from('events').select('before, after').eq('target_id', id).order('seq')) as unknown as { before: Data | null; after: Data | null }[];
  return rows.flatMap((row) => [row.before, row.after]).flatMap((side) => (side?.item_data ? [blocksOf(side.item_data as Data)] : []));
}
/** The log of the line, as this person reads it, holds copies of the item, and each has these figures. */
async function expectLogged(person: Person, id: string, blocks: Data) {
  const logged = await loggedBlocks(person, id);
  expect(logged.length).toBeGreaterThan(0);
  expect(logged).toEqual(logged.map(() => blocks));
}
async function undoLatest(type: string) {
  const eventId = await latestChange(asDb(world.gm), world.campaignId, type, world.gm.id, null);
  if (!eventId) throw new Error(`no ${type} line`);
  await as(world.gm, undoChange, { campaignId: world.campaignId, eventId, authorUserId: world.gm.id });
}
/** Lays a figure on lines and on every copy their log holds, as the app stored them before the fix. */
function layOld(lines: { id: string }[], blocks: Data) {
  const ids = lines.map((line) => `'${line.id}'`).join(', ');
  const old = `'${JSON.stringify(blocks)}'::jsonb`;
  runSql(
    sqlTarget(),
    `do $old$ begin
     alter table public.inventory_lines disable trigger user;
     update public.inventory_lines set item_data = item_data || ${old} where id in (${ids});
     set constraints all immediate;
     alter table public.inventory_lines enable trigger user;
     update public.events set before = case when before ? 'item_data' then jsonb_set(before, '{item_data}', (before -> 'item_data') || ${old}) else before end,
       after = case when after ? 'item_data' then jsonb_set(after, '{item_data}', (after -> 'item_data') || ${old}) else after end
     where target_id in (${ids});
     end $old$;`,
  );
}
/** Wren's armour class with one line worn, from what this person's device reads. */
async function armourClass(person: Person, id: string) {
  const link = { id: 'link-fen', campaignId: world.campaignId, packId, name: 'Fen Rules', shortName: 'Fen Rules', version: '0.2', kind: 'setting', optionChoices: {}, priority: 1, overrides: {}, campaignHomebrew: false } as CampaignPack;
  const setting = settingInPlay([link], (await loadCampaignEntries(asDb(person), world.campaignId)) ?? [], {});
  const row = await lineRow(person, id);
  const line = { id, name: row.name, category: row.category, details: row.item_data, sourceEntryId: row.source_entry_id, sourcePackId: row.source_pack_id, equipped: true, baseArmourId: null, version: 1 } as unknown as InventoryLine;
  return workOutAc({ rulesSets: setting.rulesSets, chosenStyle: null, worn: wornGearOf([line], setting), filled: {}, abilityName: (k) => k, seesHidden: person === world.gm }).value;
}
/** A campaign of the outsider's that uses the pack, with one Reed shield in it. */
async function outsidersCampaign(name: string) {
  const { admin, gm, outsider } = world;
  const campaign = must(await admin.from('campaigns').insert({ name, created_by: gm.id }).select('id').single()).id as string;
  must(await admin.from('members').insert({ campaign_id: campaign, user_id: outsider.id, base_role: 'gm' }).select());
  must(await admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: packId }).select());
  const actor = must(await admin.from('actors').insert({ campaign_id: campaign, kind: 'pc', name: 'Teal', owner_type: 'user', owner_user_id: outsider.id, approval: 'approved' }).select('id').single());
  const line = must(await admin.from('inventory_lines').insert({ campaign_id: campaign, actor_id: actor.id, library_entry_id: entries.get('shield')!, name: 'x', qty: 1, how_got: 'found' }).select('id').single()).id as string;
  return { campaign, line };
}
const retire = async (campaign: string) => must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', campaign).select('id'));

describe('#2208: an unidentified item’s copy from before its setting split the bonus out of its figure', () => {
  it('after the Update, the copy and its log are those of an item added after it', async () => {
    const old = Object.fromEntries(await Promise.all(MOVED.map(async (id) => [id, await add(id)] as const)));
    await tell(old.cursed!, 'name');
    const lines = async (id: string) => must(await world.gm.db.from('events').select('id').eq('target_id', id)).length;
    const state = async () => [await armourClass(world.gm, old.shield!.id), await lines(old.shield!.id), (await lineRow(world.gm, old.shield!.id)).version];
    const before = await state();
    await update(true);
    for (const id of MOVED) {
      const fresh = await add(id);
      if (id === 'cursed') await tell(fresh, 'name');
      for (const person of [world.playerA, world.playerB]) {
        expect(await blocksOn(old[id]!.id, person), id).toEqual(plainOf(id));
        expect(await copyOn(old[id]!.id, person), id).toEqual(await copyOn(fresh.id, person));
        await expectLogged(person, old[id]!.id, plainOf(id));
      }
    }
    expect(await state()).toEqual(before);
    const fresh = await add('shield');
    expect([await armourClass(world.gm, old.shield!.id), await armourClass(world.gm, fresh.id)]).toEqual([12, 12]);
    expect([await armourClass(world.playerA, old.shield!.id), await armourClass(world.playerA, fresh.id)]).toEqual([11, 11]);
  }, 120_000);

  it('a figure that is not the exact sum, a known item’s and a told one stay', async () => {
    const [odd, known, worded] = [await add('odd'), await add('known'), await add('worded')];
    await tell(worded, 'bonus');
    await update(true);
    expect(await blocksOn(odd.id)).toEqual({ armour: { acBonus: 4 } });
    for (const line of [known, worded]) expect(await blocksOn(line.id)).toEqual({ armour: { acBonus: 2 } });
    for (const line of [known, odd]) await expectLogged(world.playerA, line.id, await blocksOn(line.id));
    // Hidden again, the told figure goes; the Undo of that puts it back.
    await untell(worded, 'bonus');
    expect(await blocksOn(worded.id)).toEqual(plainOf('worded'));
    await undoLatest('inventory.untell');
    expect(await blocksOn(worded.id)).toEqual({ armour: { acBonus: 2 } });
  }, 120_000);

  it('an item told in full keeps its figure, until something of it is hidden again', async () => {
    const [shield, other] = [await add('shield'), await add('shield')];
    for (const line of [shield, other]) await tell(line, 'everything');
    await update(true);
    for (const line of [shield, other]) {
      expect(await blocksOn(line.id)).toEqual(FIGURES.shield[0]);
      expect(await armourClass(world.playerA, line.id)).toBe(12);
    }
    await undoLatest('inventory.tell');
    await untell(shield, 'name');
    for (const line of [shield, other]) expect(await lineRow(world.playerA, line.id)).toMatchObject({ identified: false, item_data: plainOf('shield') });
  }, 120_000);

  it('the Undo of an older change works after the Update, and brings the plain figure', async () => {
    const [named, gone] = [await add('cursed'), await add('cursed')];
    await tell(named, 'name');
    await remove(gone);
    await update(true);
    await undoLatest('inventory.tell');
    await undoLatest('inventory.remove');
    for (const line of [named, gone]) {
      expect(await lineRow(world.playerA, line.id)).toMatchObject({ identified: false, item_data: plainOf('cursed') });
      for (const person of [world.playerA, world.playerB, world.gm]) await expectLogged(person, line.id, plainOf('cursed'));
    }
  }, 120_000);

  it('the Update taken back takes the figures back, on the line and in its log', async () => {
    const old = await Promise.all(MOVED.map((id) => add(id)));
    const gone = await add('spear');
    await remove(gone);
    await update(true);
    for (const [i, id] of MOVED.entries()) expect(await blocksOn(old[i]!.id), id).toEqual(plainOf(id));
    await update(false);
    for (const [i, id] of MOVED.entries()) {
      expect(await blocksOn(old[i]!.id), id).toEqual(FIGURES[id][0]);
      await expectLogged(world.gm, old[i]!.id, FIGURES[id][0]);
    }
    await undoLatest('inventory.remove');
    expect(await blocksOn(gone.id)).toEqual(FIGURES.spear[0]);
  }, 120_000);

  it('the Update taken back reaches a block that the pack keeps for the GM, in both versions or in one', async () => {
    for (const [first, second] of [[true, true], [true, false], [false, true]] as const) {
      const versions = (split: boolean) => {
        const pack = fenRules(split);
        for (const entry of pack.entries) if (entry.kind === 'item' && (split ? second : first)) entry.data.gmOnly = ['armour', 'weapon'];
        return as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack });
      };
      const old = await Promise.all(MOVED.map((id) => add(id)));
      await versions(false);
      await versions(true);
      for (const [i, id] of MOVED.entries()) expect(await blocksOn(old[i]!.id), id).toEqual(plainOf(id));
      await versions(false);
      for (const [i, id] of MOVED.entries()) {
        expect(await blocksOn(old[i]!.id), `${id}, ${first}, ${second}`).toEqual(FIGURES[id][0]);
        await expectLogged(world.gm, old[i]!.id, FIGURES[id][0]);
      }
      await update(false);
      for (const line of old) await remove(line);
    }
  }, 120_000);

  it('a figure goes back only to a copy that held it: a later version’s, kept for the GM, reaches no player', async () => {
    // Three versions of one shield: its bonus split out, then both in one figure again, which the pack keeps for the GM.
    const version = async (armour: Data, more: Data = {}) =>
      must(await world.gm.db.from('library_entries').update({ data: { ...itemOf('shield', true), armour, ...more } as never }).eq('id', entries.get('shield')!).select('id'));
    const older = await add('shield');
    await version({ acBonus: 1, magicBonus: 1 });
    const [fresh, gone] = [await add('shield'), await add('shield')];
    await remove(gone);
    await version({ acBonus: 2 }, { gmOnly: ['armour'] });
    // The older one had 2 on it, so its player knows it; the others never did.
    expect(await blocksOn(older.id)).toEqual({ armour: { acBonus: 2 } });
    for (const line of [fresh, gone]) await expectLogged(world.playerA, line.id, { armour: { acBonus: 1 } });
    expect(await blocksOn(fresh.id)).toEqual({ armour: { acBonus: 1 } });

    // And a figure that the older one never held: 3, once the bonus became 2.
    await version({ acBonus: 1, magicBonus: 1 });
    await version({ acBonus: 1, magicBonus: 2 });
    await version({ acBonus: 3 }, { gmOnly: ['armour'] });
    for (const line of [older, fresh]) expect(await blocksOn(line.id)).toEqual({ armour: { acBonus: 1 } });
    for (const line of [older, fresh, gone]) for (const person of [world.playerA, world.playerB]) await expectLogged(person, line.id, { armour: { acBonus: 1 } });
  }, 120_000);

  it('an edit of the one item does the same, also when its armour becomes the GM’s', async () => {
    const [shield, mail] = [await add('shield'), await add('mail')];
    const edit = async (id: ItemId, more: Data) => must(await world.gm.db.from('library_entries').update({ data: { ...itemOf(id, true), ...more } as never }).eq('id', entries.get(id)!).select('id'));
    await edit('shield', {});
    await edit('mail', { gmOnly: ['armour'] });
    expect(await blocksOn(shield.id)).toEqual(plainOf('shield'));
    expect(await blocksOn(mail.id)).toEqual(plainOf('mail'));
  }, 120_000);

  it('the Update reaches a campaign another person runs, and a retired one', async () => {
    const made = [await outsidersCampaign('The Eel Weirs'), await outsidersCampaign('The Dry Weirs')];
    try {
      for (const { line } of made) expect(await blocksOn(line, world.outsider)).toEqual(FIGURES.shield[0]);
      await retire(made[1]!.campaign);
      await update(true);
      for (const { line } of made) {
        expect(await blocksOn(line, world.outsider)).toEqual(plainOf('shield'));
        await expectLogged(world.outsider, line, plainOf('shield'));
      }
      // The migration's own clean-up reaches a retired one too.
      layOld(made.map(({ line }) => ({ id: line })), FIGURES.shield[0]);
      runSql(sqlTarget(), cleanUp);
      for (const { line } of made) expect(await blocksOn(line, world.outsider)).toEqual(plainOf('shield'));
    } finally {
      await world.admin.from('campaigns').delete().in('id', made.map((m) => m.campaign));
    }
  }, 120_000);

  it('an ordinary write still meets each trigger made again, and no member can let one past', async () => {
    const dry = await outsidersCampaign('The Dry Weirs');
    try {
      const shield = await add('shield');
      // copy_item_details and words_for_players: the item's own name and details, its link mark as plain words.
      expect(await lineRow(world.playerA, shield.id)).toMatchObject({ name: 'Reed shield', item_data: { looks: 'Bound in reed.' } });
      const logged = async () => must(await world.gm.db.from('events').select('id').eq('target_id', shield.id)).length;
      expect(await logged()).toBe(1);
      const { version } = await lineRow(world.playerA, shield.id);
      const pin = (person: Person, id: string, seen: number, pinned: boolean) => person.db.from('inventory_lines').update({ pinned, version: seen }).eq('id', id).select('id, version');
      // Neither the setting's name in a request, nor a call of the function that sets one, lets a change past.
      const tries = [{ setting_name: 'grimoire.moving_figures', new_value: 'on', is_local: false }, { changes: [], everywhere: true }];
      for (const person of [world.playerA, world.gm]) {
        expect((await person.db.rpc('set_config' as never, tries[0] as never)).error).not.toBeNull();
        expect((await person.db.rpc('move_line_figures' as never, tries[1] as never)).error).not.toBeNull();
      }
      const headed = await world.playerA.db.from('inventory_lines').update({ pinned: true, version: version + 7 }).eq('id', shield.id).setHeader('grimoire.moving_figures', 'on').select('id');
      expect(headed.error?.code).toBe('GR409');
      expect((await pin(world.playerA, shield.id, version + 7, true)).error?.code).toBe('GR409');
      expect((await pin(world.playerA, shield.id, version, true)).data).toEqual([{ id: shield.id, version: version + 1 }]);
      expect(await logged()).toBe(2);
      const forged = await world.playerA.db.from('inventory_lines').update({ item_data: { armour: { acBonus: 9 } } as never }).eq('id', shield.id).select('id');
      expect(forged.error?.message).toBe('Only the GM can change what an item says about itself.');
      await retire(dry.campaign);
      const late = await lineRow(world.outsider, dry.line);
      expect((await pin(world.outsider, dry.line, late.version, true)).error?.message).toBe('This campaign is retired, so nothing in it can change.');
      // Same name, timing and events as before, so the same order.
      const triggers = runSql(
        sqlTarget(),
        `select string_agg(pg_get_triggerdef(oid), E'\\n' order by tgname) as defs from pg_trigger where tgrelid = 'public.inventory_lines'::regclass and pg_get_triggerdef(oid) like '%moving_figures%'`,
      );
      expect(triggers).toContain('CREATE CONSTRAINT TRIGGER settle_load_tier AFTER INSERT OR DELETE OR UPDATE ON public.inventory_lines DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN');
      for (const [name, when] of [['check_copy_version', 'BEFORE INSERT OR UPDATE'], ['copy_item_details', 'BEFORE INSERT OR UPDATE'], ['log_change', 'AFTER INSERT OR DELETE OR UPDATE'], ['refuse_when_retired', 'BEFORE INSERT OR DELETE OR UPDATE'], ['words_for_players', 'BEFORE INSERT OR UPDATE']]) {
        expect(triggers).toContain(`CREATE TRIGGER ${name} ${when} ON public.inventory_lines FOR EACH ROW WHEN`);
      }
    } finally {
      await world.admin.from('campaigns').delete().eq('id', dry.campaign);
    }
  }, 120_000);

  it('works out no load for the lines it moves, and an ordinary write still does', async () => {
    // Counted, not timed: a load reads its row of `carrier_loads`. Each change is taken back with its block.
    const line = await add('shield');
    const reads = `(select coalesce(sum(seq_scan + coalesce(idx_scan, 0)), 0) from pg_stat_xact_user_tables where schemaname = 'public' and relname = 'carrier_loads')`;
    const loadsOf = (change: string) => {
      try {
        runSql(
          sqlTarget(),
          `do $$ declare before bigint; begin
            before := ${reads};
            ${change};
            set constraints all immediate;
            raise exception 'READS % MOVED %.', ${reads} - before, (select item_data -> 'armour' ->> 'acBonus' from public.inventory_lines where id = '${line.id}');
          end $$`,
        );
      } catch (error) {
        const found = /READS (\d+) MOVED (\d+)/.exec(String(error));
        if (found) return { reads: Number(found[1]), figure: Number(found[2]) };
        throw error;
      }
      throw new Error('The block ended without its count.');
    };
    const split = JSON.stringify(itemOf('shield', true)).replaceAll("'", "''");
    expect(loadsOf(`update public.library_entries set data = '${split}'::jsonb where id = '${entries.get('shield')!}'`)).toEqual({ reads: 0, figure: 1 });
    const ordinary = loadsOf(`update public.inventory_lines set qty = 2 where id = '${line.id}'`);
    expect(ordinary.reads).toBeGreaterThan(0);
    expect(ordinary.figure).toBe(2);
  }, 120_000);

  it('a told bonus counts once on an old copy, and its Undo puts the copy back with the plain figure', async () => {
    await update(true);
    for (const id of MOVED) {
      const [old, fresh] = [await add(id), await add(id)];
      layOld([old], FIGURES[id][0]);
      const before = await copyOn(old.id);
      expect(blocksOf(before), id).toEqual(FIGURES[id][0]);
      await tell(fresh, 'bonus');
      await tell(old, 'bonus');
      expect(await blocksOn(old.id), id).toEqual(FIGURES[id][1]);
      expect(await copyOn(old.id), id).toEqual(await copyOn(fresh.id));
      if (id !== 'spear') for (const person of [world.gm, world.playerA]) expect(await armourClass(person, old.id), id).toBe(await armourClass(person, fresh.id));
      await undoLatest('inventory.tell');
      // Whole but for the old figure, which never comes back.
      expect(await copyOn(old.id), id).toEqual({ ...before, ...plainOf(id) });
    }
    const odd = await add('odd');
    layOld([odd], FIGURES.odd[0]);
    await tell(odd, 'bonus');
    expect(await blocksOn(odd.id)).toEqual({ armour: { acBonus: 4, magicBonus: 1 } });
  }, 120_000);

  it('replays the clean-up: lines and logs get the plain figure, quietly; what they were is kept and can be put back', async () => {
    await update(true);
    const [old, named, known, gone] = [await add('cursed'), await add('cursed'), await add('known'), await add('cursed')];
    await tell(named, 'name');
    await remove(gone);
    const moved = [old, named, gone];
    layOld(moved, FIGURES.cursed[0]);
    layOld([known], FIGURES.known[0]);
    const version = async () => (await lineRow(world.gm, old.id)).version;
    const wasVersion = await version();
    const logs = () => Promise.all([...moved, known].map((line) => loggedBlocks(world.gm, line.id)));
    const asStored = await logs();

    runSql(sqlTarget(), cleanUp);
    for (const line of [old, named]) expect(await blocksOn(line.id)).toEqual(plainOf('cursed'));
    expect(await blocksOn(known.id)).toEqual(FIGURES.known[0]);
    for (const line of moved) await expectLogged(world.playerB, line.id, plainOf('cursed'));
    await expectLogged(world.playerB, known.id, FIGURES.known[0]);
    expect(await version()).toBe(wasVersion);
    const cleaned = await logs();

    const kept = () => runSql(sqlTarget(), `select row_id, side, was, became, created_at from private.split_figures where campaign_id = '${world.campaignId}' order by row_id, side`);
    const once = kept();
    expect(once).toContain(old.id);
    expect(runSql(sqlTarget(), `select has_table_privilege('authenticated', 'private.split_figures', 'select') or has_table_privilege('anon', 'private.split_figures', 'select') as readable`)).toContain('false');
    runSql(sqlTarget(), cleanUp);
    expect(await logs()).toEqual(cleaned);
    expect(kept()).toEqual(once);

    runSql(sqlTarget(), putBack);
    for (const line of [old, named]) expect(await blocksOn(line.id)).toEqual(FIGURES.cursed[0]);
    expect(await logs()).toEqual(asStored);

    runSql(sqlTarget(), cleanUp);
    await undoLatest('inventory.tell');
    expect(await lineRow(world.playerA, named.id)).toMatchObject({ identified: false, item_data: plainOf('cursed') });
  }, 120_000);

  it('the database reads a figure with a bonus in it as the app does', () => {
    const dice = ['1d6', 'd6', ' 2D8 + 1 ', '1d6-1', '1d6−1', '1d6+1', '3', 'reed', '1d6+1d4'];
    const cases = dice.flatMap((figure) => [-2, -1, 0, 1].map((bonus) => ({ figure, bonus, app: adjustDice(figure, bonus) })));
    const rows = JSON.stringify(cases).replaceAll("'", "''");
    const answer = runSql(
      sqlTarget(),
      `select coalesce(string_agg(c.value::text, ' ; '), 'all the same') as differ from jsonb_array_elements('${rows}'::jsonb) c
       where private.figure_with(c.value -> 'figure', (c.value ->> 'bonus')::numeric) is distinct from nullif(c.value -> 'app', 'null'::jsonb)`,
    );
    expect(answer).toContain('all the same');
  });
});
