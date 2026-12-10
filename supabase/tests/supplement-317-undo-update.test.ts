// Undo an Update (spec supplement-import, "Undo an Update"; ticket #317; ⚑ B-2 ruled A at sitting B). The GM's pack
// The Sedge Almanac, attached to the campaign, is updated from version 1 to version 2: the kindred Ash-kin is renamed
// Ash-born (entry `replaces`), the spell Mud step (in Pell's book) and Bog hum (no one's) are left out, the item Reed
// lantern (with a hidden note) is left out, and the spell Reed call changes. An Old charm left out by an earlier Update
// and kept, marked removed (Pell holds one), is in neither version. The Update's Undo is the same command, saving back
// the version read just before it (loadStoredPack). TEST project only (CI: a local Supabase); invented content.
//   Purpose:
//   1. After the Undo, the pack reads as before the Update: its details, and its entries for the GM (hidden fields
//      included) and for a player (hidden fields left out).
//   2. After the Undo, Pell's sheet reads as before: his kindred is Ash-kin again and his Mud step is no longer Off.
//   3. The entries the Update kept or dropped come back unmarked; the Old charm, kept by an earlier Update, stays kept.
//   4. The Update is logged: the campaign's log gains only its "library.update" lines, for the Update and for its Undo,
//      and no other line (library.update is now in public.logged_commands; m3-health checks its row matches the app).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { settingInPlay } from '../../src/modules/library/settingInPlay.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries, loadCampaignPacks } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadPackEntries, loadStoredPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson, type PackEntry, type ReadPack } from '../../src/modules/library/packFile.ts';
import { entryByRef, REMOVED_OFF } from '../../src/modules/library/stack.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await loadCurrentUser(asDb(person)), command, input);
}

const NAME = 'The Sedge Almanac';
const LANTERN_SECRET = 'Its flame shows the drowned.';

function almanac(version: '0' | '1' | '2'): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: version === '2' ? `${NAME}, revised` : NAME, version, kind: 'setting', notes: `Notes of version ${version}.`, author: 'The Reed Press' },
      races: [version === '2' ? { id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] } : { id: 'ash-kin', name: 'Ash-kin' }],
      spells: [
        ...(version === '2' ? [] : [{ id: 'mud-step', name: 'Mud step', lists: { 'reed-list': 1 } }]),
        { id: 'reed-call', name: version === '2' ? 'Reed call, louder' : 'Reed call', lists: { 'reed-list': version === '2' ? 2 : 1 } },
        ...(version === '2' ? [] : [{ id: 'bog-hum', name: 'Bog hum', lists: { 'reed-list': 1 } }]),
      ],
      items: [
        ...(version === '0' ? [{ id: 'old-charm', name: 'Old charm', category: 'gear' }] : []),
        ...(version === '2' ? [{ id: 'eel-trap', name: 'Eel trap', category: 'gear' }] : [{ id: 'reed-lantern', name: 'Reed lantern', category: 'gear', notes: LANTERN_SECRET, gmOnly: ['notes'] }]),
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

type Row = { kind: string; pack_entry_id: string; name: string; removed: boolean };
const rows = async () =>
  must(await world.admin.from('library_entries').select('kind, pack_entry_id, name, removed').eq('pack_id', packId).order('kind').order('pack_entry_id')) as Row[];
const details = async () =>
  must(await world.admin.from('packs').select('name, version, kind, format_version, source, notes, extra_meta').eq('id', packId).single());
const byKey = (entries: PackEntry[] | null) => [...(entries ?? [])].sort((a, b) => `${a.kind}/${a.packEntryId}`.localeCompare(`${b.kind}/${b.packEntryId}`));
/** What Pell's sheet reads, on the device of the person given: his kindred's name, and his Mud step's Off mark. */
async function pellReads(person: Person) {
  const [packs, entries] = await Promise.all([loadCampaignPacks(asDb(person), world.campaignId), loadCampaignEntries(asDb(person), world.campaignId)]);
  const setting = settingInPlay(packs!, entries!, null);
  return { kindred: entryByRef(setting.all, 'race', 'ash-kin')?.name, mudStepOff: entryByRef(setting.all, 'spell', 'mud-step')?.optionOff ?? null };
}
const logSince = async (seq: number) =>
  must(await world.admin.from('events').select('type, target_table').eq('campaign_id', world.campaignId).gt('seq', seq).order('seq')) as { type: string; target_table: string }[];

let packId = '';
let pellId = '';
let before: Awaited<ReturnType<typeof details>>;
let beforeRows: Row[] = [];
let beforeForGm: PackEntry[] = [];
let beforeForPlayer: PackEntry[] = [];
let beforeSheet: Awaited<ReturnType<typeof pellReads>>;
let updatedRows: Row[] = [];
let updatedSheet: Awaited<ReturnType<typeof pellReads>>;
let lastSeq = 0;

beforeAll(async () => {
  world = await buildWorld();
  const made = await as(world.gm, importPack, { pack: almanac('0') });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  if (!attached.ok) throw new Error(attached.message);
  pellId = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Pell', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', race_ref: 'ash-kin', spell_book: ['mud-step'] })
      .select('id')
      .single(),
  ).id as string;
  must(
    await world.admin
      .from('inventory_lines')
      .insert({ campaign_id: world.campaignId, actor_id: pellId, name: 'Old charm', category: 'gear', qty: 1, how_got: 'bought', source_pack_id: packId, source_entry_id: 'old-charm' })
      .select('id')
      .single(),
  );
  // An earlier Update leaves out the Old charm, which Pell holds: kept, marked removed (#316).
  const earlier = await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: almanac('1') });
  if (!earlier.ok) throw new Error(earlier.message);

  // What the pack and Pell's sheet read before the Update, and the version its Undo saves back.
  before = await details();
  beforeRows = await rows();
  beforeForGm = byKey(await loadPackEntries(asDb(world.gm), packId));
  beforeForPlayer = byKey(await loadPackEntries(asDb(world.playerA), packId));
  beforeSheet = await pellReads(world.playerA);
  const previous = await loadStoredPack(asDb(world.gm), packId);
  if (!previous || previous === 'missing') throw new Error('the stored pack did not load');
  lastSeq = Math.max(0, ...(must(await world.admin.from('events').select('seq').eq('campaign_id', world.campaignId)) as { seq: number }[]).map((e) => e.seq));

  const updated = await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: almanac('2') });
  if (!updated.ok) throw new Error(updated.message);
  updatedRows = await rows();
  updatedSheet = await pellReads(world.playerA);

  const undone = await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: previous });
  if (!undone.ok) throw new Error(undone.message);
}, 300_000);

afterAll(async () => {
  if (pellId) await world.admin.from('actors').delete().eq('id', pellId);
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('Undo an Update (#317)', () => {
  it('the Update itself renamed and removed as #315 and #316 say (the case the Undo starts from)', () => {
    expect(updatedRows.map((r) => [r.kind, r.pack_entry_id, r.removed])).toEqual([
      ['item', 'eel-trap', false],
      ['item', 'old-charm', true],
      ['race', 'ash-born', false],
      ['spell', 'mud-step', true],
      ['spell', 'reed-call', false],
    ]);
    expect(updatedSheet).toEqual({ kindred: 'Ash-born', mudStepOff: REMOVED_OFF });
  });

  it("after the Undo, the pack's details read as before the Update", async () => {
    expect(await details()).toEqual(before);
  });

  it('after the Undo, its entries read as before, for the GM with the hidden note and for a player without it', async () => {
    const forGm = byKey(await loadPackEntries(asDb(world.gm), packId));
    expect(forGm).toEqual(beforeForGm);
    expect(forGm.find((e) => e.packEntryId === 'reed-lantern')?.data).toMatchObject({ notes: LANTERN_SECRET, gmOnly: ['notes'] });
    const forPlayer = byKey(await loadPackEntries(asDb(world.playerA), packId));
    expect(forPlayer).toEqual(beforeForPlayer);
    expect(JSON.stringify(forPlayer)).not.toContain(LANTERN_SECRET);
  });

  it("after the Undo, Pell's sheet reads as before: Ash-kin, and Mud step not Off", async () => {
    expect(beforeSheet).toEqual({ kindred: 'Ash-kin', mudStepOff: null });
    expect(await pellReads(world.playerA)).toEqual(beforeSheet);
    expect(await pellReads(world.gm)).toEqual(beforeSheet);
  });

  it('after the Undo, the entries come back unmarked, and the Old charm, kept by an earlier Update, stays kept', async () => {
    expect(await rows()).toEqual(beforeRows);
    expect(beforeRows.find((r) => r.pack_entry_id === 'old-charm')?.removed).toBe(true);
  });

  it('the Update and its Undo are logged in the campaign as "library.update" lines, and nothing else', async () => {
    const lines = await logSince(lastSeq);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.every((line) => line.type === 'library.update' && line.target_table === 'campaign_packs')).toBe(true);
    expect(must(await world.admin.from('logged_commands').select('name, level, gm_only').eq('name', 'library.update'))).toEqual([
      { name: 'library.update', level: 'simple', gm_only: false },
    ]);
  });
});
