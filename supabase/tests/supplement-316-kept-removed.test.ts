// A removed entry still in use stays on the sheet, marked Off (spec supplement-import, "A removed entry kept, marked
// Off"; ticket #316; sp-16 F4/I3; ⚑ B-1 ruled A). The GM imports The Reed Zine (the spells Mud step, Reed call and Bog
// hum, the patron The Lantern Warden with a hidden cult, the item Reed lantern), attaches it, and Pell (Player A's) has
// Mud step in his book, follows the Warden and holds a Reed lantern. An Update leaves out Mud step, Bog hum, the Warden
// and the lantern. TEST project only (CI: a local Supabase); invented content.
//   Purpose:
//   1. Mud step, which Pell uses, stays readable by name, marked removed; Bog hum, which no one uses, is gone.
//   2. Mud step is offered nowhere: it is out of the campaign's entries in play and out of the library's own list and
//      counts; Pell's sheet reads it by name, marked Off, on his player's device; his lantern's row says "Off".
//   3. As a player, the kept patron's and the kept lantern's hidden fields stay hidden; the GM still reads them from
//      the hidden part.
//   4. The option Fen damage, which the campaign chose, is kept too; a campaign attaching the pack afterwards gets no
//      choice for it.
//   5. A failed Update saves nothing: every entry is there, none marked removed.
//   6. A later file that brings Mud step back makes it an entry like any other, no longer marked.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { lineInPlay } from '../../src/app/lineInPlay.ts';
import { settingInPlay } from '../../src/modules/library/settingInPlay.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries, loadCampaignPacks } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadLibrary, loadPackEntries, updatePack } from '../../src/modules/library/library.ts';
import { entriesInPlay } from '../../src/modules/library/optionGate.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { entryByRef, REMOVED_OFF } from '../../src/modules/library/stack.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await loadCurrentUser(asDb(person)), command, input);
}

const NAME = 'The Reed Zine';
const CULT = 'The Order of the Shuttered Lamp';
const LANTERN_SECRET = 'Its flame shows the drowned.';

function zine(version: '1' | '2' | '3'): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: NAME, version, kind: 'setting' },
      options: version === '1' ? [{ id: 'fen-damage', name: 'Fen damage', default: 'bronze', choices: [{ id: 'bronze', name: 'Bronze' }, { id: 'iron', name: 'Iron' }] }] : [],
      spells: [
        ...(version === '2' ? [] : [{ id: 'mud-step', name: 'Mud step', lists: { 'reed-list': 1 } }]),
        { id: 'reed-call', name: 'Reed call', lists: { 'reed-list': 1 } },
        ...(version === '1' ? [{ id: 'bog-hum', name: 'Bog hum', lists: { 'reed-list': 1 } }] : []),
      ],
      patrons: version === '2' ? [] : [{ id: 'lantern-warden', name: 'The Lantern Warden', followers: { classes: ['reed-warden'] }, cult: CULT }],
      items: version === '2' ? [{ id: 'eel-trap', name: 'Eel trap', category: 'gear' }] : [{ id: 'reed-lantern', name: 'Reed lantern', category: 'gear', notes: LANTERN_SECRET, gmOnly: ['notes'] }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

type Row = { id: string; kind: string; pack_entry_id: string; name: string; removed: boolean };
const rows = async () =>
  must(await world.admin.from('library_entries').select('id, kind, pack_entry_id, name, removed').eq('pack_id', packId).order('pack_entry_id')) as Row[];

let packId = '';
let pellId = '';
let afterFailed: Row[] = [];
let failedError: unknown = null;

beforeAll(async () => {
  world = await buildWorld();
  const made = await as(world.gm, importPack, { pack: zine('1') });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  if (!attached.ok) throw new Error(attached.message);
  pellId = must(
    await world.admin
      .from('actors')
      .insert({
        campaign_id: world.campaignId,
        kind: 'pc',
        name: 'Pell',
        owner_type: 'user',
        owner_user_id: world.playerA.id,
        approval: 'approved',
        spell_book: ['mud-step'],
        creation: { patron: { id: 'lantern-warden', name: 'The Lantern Warden' } },
      })
      .select('id')
      .single(),
  ).id as string;
  must(
    await world.admin
      .from('inventory_lines')
      .insert({ campaign_id: world.campaignId, actor_id: pellId, name: 'Reed lantern', category: 'gear', qty: 1, how_got: 'bought', source_pack_id: packId, source_entry_id: 'reed-lantern' })
      .select('id')
      .single(),
  );
  // 4: an Update that fails part-way (an entry of no kind the library has, written after the removals): nothing saved.
  const failed = await world.gm.db.rpc('import_pack', {
    meta: { name: NAME, version: '2', keep: [{ kind: 'spell', pack_entry_id: 'mud-step' }] },
    entries: [{ kind: 'no-such-kind', pack_entry_id: 'reed-call', name: 'Reed call', data: {} }],
    replace_pack_id: packId,
  });
  failedError = failed.error;
  afterFailed = await rows();
  const updated = await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: zine('2') });
  if (!updated.ok) throw new Error(updated.message);
}, 300_000);

afterAll(async () => {
  if (pellId) await world.admin.from('actors').delete().eq('id', pellId);
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('a removed entry still in use (#316)', () => {
  it('keeps Mud step, the Warden and the lantern by name, marked removed; Bog hum, which no one uses, is gone', async () => {
    const now = await rows();
    expect(now.map((r) => [r.pack_entry_id, r.name, r.removed])).toEqual([
      ['eel-trap', 'Eel trap', false],
      ['fen-damage', 'Fen damage', true],
      ['lantern-warden', 'The Lantern Warden', true],
      ['mud-step', 'Mud step', true],
      ['reed-call', 'Reed call', false],
      ['reed-lantern', 'Reed lantern', true],
    ]);
  });

  it("offers Mud step nowhere, and Pell's sheet reads it by name, marked Off", async () => {
    // The library's own list and counts leave the kept entries out.
    const listed = await loadPackEntries(asDb(world.gm), packId);
    expect(listed?.map((e) => e.packEntryId).sort()).toEqual(['eel-trap', 'reed-call']);
    const library = await loadLibrary(asDb(world.gm), world.gm.id);
    expect(library?.find((p) => p.id === packId)?.counts).toEqual({ item: 1, spell: 1 });

    // Pell's player's device: the campaign's setting as it is read for his sheet.
    for (const person of [world.playerA, world.gm]) {
      const [packs, entries] = await Promise.all([loadCampaignPacks(asDb(person), world.campaignId), loadCampaignEntries(asDb(person), world.campaignId)]);
      const setting = settingInPlay(packs!, entries!, null);
      const mudStep = entryByRef(setting.all, 'spell', 'mud-step');
      expect(mudStep?.name).toBe('Mud step');
      expect(mudStep?.optionOff).toBe(REMOVED_OFF);
      expect(mudStep?.offLabel).toBe(`Off: no longer in ${NAME}`);
      expect(entriesInPlay(setting.all).filter((e) => e.kind === 'spell').map((e) => e.packEntryId)).toEqual(['reed-call']);
      // His lantern's row: "Off", as a patch's removed item's is (of-14).
      expect(lineInPlay(setting, { category: 'gear', details: {}, sourceEntryId: 'reed-lantern', sourcePackId: packId }).off).toBe(`Off: no longer in ${NAME}`);
    }
  });

  it("keeps the kept patron's hidden fields from the player; the GM still reads them", async () => {
    const player = must(await world.playerA.db.from('library_entries').select('id, kind, data').eq('pack_id', packId).eq('kind', 'patron'));
    expect(player).toHaveLength(1);
    expect(JSON.stringify(player)).not.toContain(CULT);
    expect(must(await world.playerA.db.from('library_entry_secrets').select('id').eq('pack_id', packId))).toEqual([]);
    const secrets = must(await world.gm.db.from('library_entry_secrets').select('id, data').eq('id', player[0]!.id as string));
    expect(secrets[0]?.data).toMatchObject({ cult: CULT });
  });

  it("keeps the kept lantern's gmOnly field from the player; the GM still reads it", async () => {
    const player = must(await world.playerA.db.from('library_entries').select('id, data').eq('pack_id', packId).eq('pack_entry_id', 'reed-lantern'));
    expect(player).toHaveLength(1);
    expect(JSON.stringify(player)).not.toContain(LANTERN_SECRET);
    const secrets = must(await world.gm.db.from('library_entry_secrets').select('data').eq('id', player[0]!.id as string));
    expect(secrets[0]?.data).toMatchObject({ notes: LANTERN_SECRET, gmOnly: ['notes'] });
  });

  it("keeps the option the campaign chose, and a campaign attaching the pack now gets no choice for it", async () => {
    const attached = await as(world.gm, attachPack, { campaignId: world.otherCampaignId, packId });
    expect(attached.ok).toBe(true);
    const links = must(await world.admin.from('campaign_packs').select('campaign_id, option_choices').eq('pack_id', packId));
    expect(links.find((l) => l.campaign_id === world.campaignId)?.option_choices).toEqual({ 'fen-damage': 'bronze' });
    expect(links.find((l) => l.campaign_id === world.otherCampaignId)?.option_choices).toEqual({});
    must(await world.admin.from('campaign_packs').delete().eq('pack_id', packId).eq('campaign_id', world.otherCampaignId).select('id'));
  });

  it('saved nothing from the failed Update', () => {
    // The entries' kind check (23514), met after the removals were written: so those were undone with it.
    expect((failedError as { code?: string } | null)?.code).toBe('23514');
    expect(afterFailed.map((r) => [r.pack_entry_id, r.removed])).toEqual([
      ['bog-hum', false],
      ['fen-damage', false],
      ['lantern-warden', false],
      ['mud-step', false],
      ['reed-call', false],
      ['reed-lantern', false],
    ]);
  });

  it('makes Mud step an entry like any other when a later file brings it back', async () => {
    const updated = await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: zine('3') });
    expect(updated.ok).toBe(true);
    const now = await rows();
    expect(now.map((r) => [r.pack_entry_id, r.removed])).toEqual([
      ['fen-damage', true],
      ['lantern-warden', false],
      ['mud-step', false],
      ['reed-call', false],
      ['reed-lantern', false],
    ]);
  });
});
