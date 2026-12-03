// Spec supplement-import, review fixes, database part (findings 3 and 6, nit 9 of the review on #393;
// supabase/migrations/20261203140000_supplement_review_fixes_db.sql). TEST project only (CI: a local Supabase);
// invented content.
//   Purpose:
//   3. An Undo of an Update restores a kept entry the Update brought back: Update 1 keeps the Old charm (Pell holds
//      one), marked removed; Update 2 brings it back as "Old charm, polished" with new data and a new hidden part; the
//      Undo of Update 2 gives it back its earlier name, data and hidden part exactly, in the same row, marked removed,
//      and logs it as removed.
//   6. The weather's optional rule reads the campaign's choice through the option's rename: a choice stored under the
//      old id "lantern-oil" turns on weather that asks for "lamp-oil:on"; a choice under the new id wins; "off" stays
//      off; and an old id still one of the pack's options is no rename.
//   9. A kept item that starts unidentified reads as kept on a player's device: the campaign's library sends its face
//      marked removed, its truth still hidden.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { enterWeather } from '../../src/modules/expedition/weatherPlay.ts';
import { addItem, type CarrierRef } from '../../src/modules/inventory/inventory.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadBeforeUpdate, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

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
function packOf(json: Record<string, unknown>): ReadPack {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, ...json }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

const packIds: string[] = [];

beforeAll(async () => {
  world = await buildWorld();
}, 300_000);

afterAll(async () => {
  await world.admin.from('actors').delete().eq('campaign_id', world.campaignId).eq('name', 'Pell');
  for (const id of packIds) await world.admin.from('packs').delete().eq('id', id);
  await tearDownWorld(world);
}, 60_000);

// --- Finding 3 -------------------------------------------------------------------------------------------------------

const OLD_SECRET = 'It was pawned by the Lantern Warden.';
const NEW_SECRET = 'Polished, it shows the drowned.';
function almanac(version: '0' | '1' | '2'): ReadPack {
  return packOf({
    meta: { name: 'The Bog Almanac', version, kind: 'setting' },
    items: [
      { id: 'rope', name: 'Rope', category: 'gear', slots: 1 },
      ...(version === '0' ? [{ id: 'old-charm', name: 'Old charm', category: 'gear', slots: 1, notes: OLD_SECRET, gmOnly: ['notes'] }] : []),
      ...(version === '2'
        ? [{ id: 'old-charm', name: 'Old charm, polished', category: 'gear', slots: 2, description: 'Bright as a coin.', notes: NEW_SECRET, origin: 'The fen', gmOnly: ['notes', 'origin'] }]
        : []),
    ],
  });
}

describe('an Undo of an Update restores a kept entry the Update brought back (finding 3)', () => {
  type Charm = { id: string; name: string; data: unknown; removed: boolean };
  let almanacId = '';
  let keptRow: Charm;
  let keptSecret: unknown;
  let broughtBack: Charm;
  let undoneLines: { after: { added?: string[]; changed?: string[]; removed?: string[] } }[] = [];
  const charm = async () =>
    must(await world.admin.from('library_entries').select('id, name, data, removed').eq('pack_id', almanacId).eq('pack_entry_id', 'old-charm').single()) as Charm;
  const secretOf = async (id: string) => (must(await world.admin.from('library_entry_secrets').select('data').eq('id', id)) as { data: unknown }[])[0]?.data ?? null;

  beforeAll(async () => {
    almanacId = await ok(as(world.gm, importPack, { pack: almanac('0') }));
    packIds.push(almanacId);
    await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId: almanacId }));
    const pell = must(
      await world.admin
        .from('actors')
        .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Pell', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' })
        .select('id')
        .single(),
    ).id as string;
    must(
      await world.admin
        .from('inventory_lines')
        .insert({ campaign_id: world.campaignId, actor_id: pell, name: 'Old charm', category: 'gear', qty: 1, how_got: 'bought', source_pack_id: almanacId, source_entry_id: 'old-charm' })
        .select('id'),
    );
    // Update 1 leaves out the Old charm, which Pell holds: kept, marked removed (#316).
    await ok(as(world.gm, updatePack, { packId: almanacId, ownerUserId: world.gm.id, pack: almanac('1') }));
    keptRow = await charm();
    keptSecret = await secretOf(keptRow.id);
    // What the toast's Undo saves back, read just before Update 2.
    const before = await loadBeforeUpdate(asDb(world.gm), almanacId);
    if (!before || before === 'missing') throw new Error('the stored pack did not load');
    // Update 2 brings it back, renamed, with new data and a new hidden part.
    await ok(as(world.gm, updatePack, { packId: almanacId, ownerUserId: world.gm.id, pack: almanac('2') }));
    broughtBack = await charm();
    const seq = Math.max(0, ...(must(await world.admin.from('events').select('seq').eq('campaign_id', world.campaignId)) as { seq: number }[]).map((e) => e.seq));
    await ok(as(world.gm, updatePack, { packId: almanacId, ownerUserId: world.gm.id, ...before }));
    undoneLines = must(
      await world.admin.from('events').select('after').eq('campaign_id', world.campaignId).eq('type', 'library.update').gt('seq', seq),
    ) as typeof undoneLines;
  }, 300_000);

  it('the case it starts from: kept after Update 1, then written over by Update 2', () => {
    expect(keptRow).toMatchObject({ name: 'Old charm', removed: true });
    expect(keptSecret).toEqual({ gmOnly: ['notes'], notes: OLD_SECRET });
    expect(broughtBack).toMatchObject({ id: keptRow.id, name: 'Old charm, polished', removed: false });
  });

  it("after the Undo, the entry has its earlier name, data and hidden part exactly, in the same row, marked removed", async () => {
    const now = await charm();
    expect(now).toEqual(keptRow);
    expect(await secretOf(now.id)).toEqual(keptSecret);
  });

  it('the Undo logs the entry it puts back as kept as removed, not as changed or added', () => {
    expect(undoneLines.length).toBeGreaterThan(0);
    const said = (part: 'added' | 'changed' | 'removed') => undoneLines.flatMap((line) => line.after[part] ?? []);
    expect(said('removed')).toContain('Old charm, polished');
    expect([...said('added'), ...said('changed')]).not.toContain('Old charm');
  });
});

// --- Finding 6 -------------------------------------------------------------------------------------------------------

const NOT_ROLLED = "The weather isn't rolled on this expedition.";

describe("the weather's optional rule reads the choice through the option's rename (finding 6)", () => {
  /** A setting whose day weather runs only with "lamp-oil:on"; its option lamp-oil replaces lantern-oil. */
  const fen = { renamed: '', ambiguous: '' };
  const make = async (name: string, alsoOld: boolean) => {
    const id = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name }).select('id').single()).id as string;
    packIds.push(id);
    const option = (entryId: string, replaces?: string[]) => ({
      pack_id: id,
      kind: 'option',
      pack_entry_id: entryId,
      name: entryId,
      data: { id: entryId, name: entryId, choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }], default: 'off', ...(replaces ? { replaces } : {}) },
    });
    must(
      await world.admin
        .from('library_entries')
        .insert([
          { pack_id: id, kind: 'rulesSet', pack_entry_id: 'fen-oil', name: 'Fen oil', data: { id: 'fen-oil', name: 'Fen oil', weather: { tables: { any: 'fen-sky' }, onlyWithOption: 'lamp-oil:on' } } },
          { pack_id: id, kind: 'table', pack_entry_id: 'fen-sky', name: 'Fen sky', data: { id: 'fen-sky', name: 'Fen sky', die: 'd6', rows: [{ min: 1, max: 6, result: 'Drizzle' }] } },
          option('lamp-oil', ['lantern-oil']),
          ...(alsoOld ? [option('lantern-oil')] : []),
        ])
        .select('id'),
    );
    return id;
  };

  beforeAll(async () => {
    fen.renamed = await make('Fen oil', false);
    // The old id is still one of the pack's options: the claim is refused (replaces.ts, story 19).
    fen.ambiguous = await make('Fen oil, muddled', true);
  }, 120_000);

  /** A fresh campaign on the pack with these stored choices, players rolling the weather, a Wilderness trip at 0. */
  async function trip(pack: string, choices: Record<string, string>) {
    const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Lamp Road', created_by: world.gm.id, settings: { weatherRolledBy: 'players' } }).select().single());
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: campaign.id, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: campaign.id, user_id: world.playerA.id, base_role: 'player' },
        ])
        .select(),
    );
    must(await world.admin.from('campaign_packs').insert({ campaign_id: campaign.id, pack_id: pack, option_choices: choices, priority: 1 }).select());
    const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: campaign.id, mode: 'wilderness' }).select().single());
    return { campaignId: campaign.id as string, expeditionId: expedition.id as string };
  }
  /** Player A's try at the first weather step: where the database put its start, or the words it refused with. */
  async function enter(pack: string, choices: Record<string, string>): Promise<number | string> {
    const t = await trip(pack, choices);
    const done = await as(world.playerA, enterWeather, { campaignId: t.campaignId, expeditionId: t.expeditionId, period: 0, startsAt: 0, tableId: 'fen-sky', roll: '2', rolledBy: 'players' as const });
    return done.ok ? done.value.startsAt : done.message;
  }

  it('a choice stored under the old id turns the weather on after the rename', async () => {
    expect(await enter(fen.renamed, { 'lantern-oil': 'on' })).toBe(0);
  });

  it('the new id comes first: "off" under it keeps the weather off, whatever the old id holds', async () => {
    expect(await enter(fen.renamed, { 'lamp-oil': 'off', 'lantern-oil': 'on' })).toBe(NOT_ROLLED);
    expect(await enter(fen.renamed, { 'lamp-oil': 'on' })).toBe(0);
  });

  it('"off" under the old id keeps it off', async () => {
    expect(await enter(fen.renamed, { 'lantern-oil': 'off' })).toBe(NOT_ROLLED);
  });

  it('an old id still one of the pack\'s options is no rename: its choice does not move', async () => {
    expect(await enter(fen.ambiguous, { 'lantern-oil': 'on' })).toBe(NOT_ROLLED);
  });
});

// --- Nit 9 -----------------------------------------------------------------------------------------------------------

describe('a kept item that starts unidentified reads as kept on a player\'s device (nit 9)', () => {
  const TRUTH = 'Ring of the Reedwife';
  let ringsId = '';
  const rings = (version: '1' | '2') =>
    packOf({
      meta: { name: 'Fen rings', version, kind: 'setting' },
      rulesSets: [{ id: 'fen-ring-rules', name: 'Fen ring rules', itemCategories: [{ id: 'ring', name: 'Rings', singular: 'Ring', unidentified: true }, { id: 'gear', name: 'Gear' }] }],
      items: [{ id: 'reed-lamp', name: 'Reed lamp', category: 'gear' }, ...(version === '1' ? [{ id: 'ring-07', name: TRUTH, category: 'ring', appearsAs: 'Bronze ring' }] : [])],
    });

  beforeAll(async () => {
    ringsId = await ok(as(world.gm, importPack, { pack: rings('1') }));
    packIds.push(ringsId);
    await ok(as(world.gm, attachPack, { campaignId: world.campaignId, packId: ringsId }));
    const entryId = must(await world.gm.db.from('library_entries').select('id').eq('pack_id', ringsId).eq('pack_entry_id', 'ring-07'))[0]!.id as string;
    const wren: CarrierRef = { campaignId: world.campaignId, actorId: world.wrenId, locationId: null, ownerUserId: world.playerA.id, archived: false };
    await ok(as(world.gm, addItem, { carrier: wren, item: { libraryEntryId: entryId, name: 'Bronze ring', category: 'ring', weightCoin: null, slots: null, stack: 1 }, qty: 1, howGot: 'found' }));
    // The Update leaves out the ring, which Wren holds: kept, marked removed (#316).
    await ok(as(world.gm, updatePack, { packId: ringsId, ownerUserId: world.gm.id, pack: rings('2') }));
  }, 300_000);

  it('the campaign library sends the player the ring\'s face, marked removed, with its truth still hidden', async () => {
    const rows = must(await world.playerA.db.rpc('campaign_library', { campaign: world.campaignId, packs: [ringsId] })) as { pack_entry_id: string; removed?: boolean }[];
    const ring = rows.find((row) => row.pack_entry_id === 'ring-07');
    expect(ring?.removed).toBe(true);
    expect(JSON.stringify(ring)).not.toContain(TRUTH);
    expect(rows.find((row) => row.pack_entry_id === 'reed-lamp')?.removed).toBe(false);
  });

  it("the player's device reads it as kept, under its face", async () => {
    const entries = (await loadCampaignEntries(asDb(world.playerA), world.campaignId, [ringsId])) ?? [];
    const ring = entries.find((entry) => entry.packEntryId === 'ring-07');
    expect(ring?.removed).toBe(true);
    expect(ring?.name).not.toBe(TRUTH);
    expect(entries.find((entry) => entry.packEntryId === 'reed-lamp')?.removed).toBeUndefined();
  });

  it('the GM reads it as kept too, by its own name', async () => {
    const entries = (await loadCampaignEntries(asDb(world.gm), world.campaignId, [ringsId])) ?? [];
    expect(entries.find((entry) => entry.packEntryId === 'ring-07')).toMatchObject({ name: TRUTH, removed: true });
  });
});
