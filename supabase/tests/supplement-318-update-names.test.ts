// The Update preview names the characters it changes (spec supplement-import, "The Update preview's names"; ticket
// #318; frame 56-5). The GM imports The Reed Zine (the kindred Ash-kin, the spells Mud step and Reed call) and attaches
// it to two of their campaigns. Wren (The Reedmouth Delve) is Ash-kin; Pell (The Ash Barrows) has Mud step in his book;
// Moss, in a third campaign of the GM's that does not use the zine, has Mud step too. The new version renames Ash-kin
// to Ash-born and leaves out Mud step. TEST project only (CI: a local Supabase); invented content.
//   Purpose:
//   1. The GM's preview names Wren and Pell, each with their campaign and what changes; Moss, in a campaign not using
//      the zine, is not named; the button counts the two campaigns.
//   2. The preview saves nothing: the library keeps the old version until Update is pressed.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { updatePreview } from '../../src/app/packImport.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadLibrary, loadPackEntries } from '../../src/modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await loadCurrentUser(asDb(person)), command, input);
}

const NAME = 'The Reed Zine';

function zine(version: '1' | '2'): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { name: NAME, version, kind: 'setting' },
      races: [version === '1' ? { id: 'ash-kin', name: 'Ash-kin' } : { id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] }],
      spells: [...(version === '1' ? [{ id: 'mud-step', name: 'Mud step', lists: { 'reed-list': 1 } }] : []), { id: 'reed-call', name: 'Reed call', lists: { 'reed-list': 1 } }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

let packId = '';
let thirdId = '';
const made: string[] = [];

beforeAll(async () => {
  world = await buildWorld();
  const imported = await as(world.gm, importPack, { pack: zine('1') });
  if (!imported.ok) throw new Error(imported.message);
  packId = imported.value;
  for (const campaignId of [world.campaignId, world.otherCampaignId]) {
    const attached = await as(world.gm, attachPack, { campaignId, packId });
    if (!attached.ok) throw new Error(attached.message);
  }
  // A third campaign of the GM's, not using the zine.
  thirdId = must(await world.admin.from('campaigns').insert({ name: 'The Silted Weir', created_by: world.gm.id }).select('id').single()).id as string;
  must(await world.admin.from('members').insert({ campaign_id: thirdId, user_id: world.gm.id, base_role: 'gm' }).select());
  must(await world.admin.from('actors').update({ race_ref: 'ash-kin' }).eq('id', world.wrenId).select('id'));
  for (const [campaignId, name] of [
    [world.otherCampaignId, 'Pell'],
    [thirdId, 'Moss'],
  ] as const) {
    const row = must(
      await world.admin.from('actors').insert({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: world.gm.id, approval: 'approved', spell_book: ['mud-step'] }).select('id').single(),
    );
    made.push(row.id as string);
  }
}, 300_000);

afterAll(async () => {
  if (made.length > 0) await world.admin.from('actors').delete().in('id', made);
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('the Update preview names who it changes (#318)', () => {
  it('names Wren and Pell with their campaigns, not Moss, and counts the two campaigns', async () => {
    const target = (await loadLibrary(asDb(world.gm), world.gm.id))?.find((p) => p.id === packId);
    if (!target) throw new Error('the zine should be in the library');
    const preview = await updatePreview(asDb(world.gm), target, zine('2'));
    if (!preview.ok) throw new Error(preview.message);
    if (preview.preview.mode !== 'update') throw new Error('an update');
    expect(preview.preview.campaigns).toBe(2);
    expect(preview.preview.changes.map((c) => [c.name, c.campaignName, c.changes])).toEqual([
      ['Pell', 'The Ash Barrows', ["Pell's spell Mud step is no longer in The Reed Zine. It stays on Pell's sheet, marked Off."]],
      ['Wren of the Lantern Wardens', 'The Reedmouth Delve', ["Wren of the Lantern Wardens's kindred Ash-kin is now called Ash-born. Wren of the Lantern Wardens keeps it."]],
    ]);
  });

  it('saves nothing: the library still holds the old version', async () => {
    const entries = (await loadPackEntries(asDb(world.gm), packId)) ?? [];
    expect(entries.map((e) => e.packEntryId).sort()).toEqual(['ash-kin', 'mud-step', 'reed-call']);
  });
});
