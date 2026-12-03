// Spec supplement-import, ticket #315 (part a): a renamed entry keeps working on every sheet. An Update renames the
// kindred "Ash-kin" to "Ash-born" (and a class and a patron) through entry `replaces`; a character who stored the old
// ids reads the new entries, and nothing stored is rewritten (F4, sp-16: the rename is resolved where an id is looked
// up). TEST project only (CI: a local Supabase); invented content. The rule-choice and place parts of the ticket's
// database test are #315's parts (b) and (c).
//   Purpose:
//   1. After the Update, a character with the old kindred, class and patron ids reads Ash-born, the Fen warden and
//      The Lantern Warden on its owner's device.
//   2. The character's stored row is read after the Update: its kindred, class and patron ids are the old ones still.
//   3. Comparing the newer file with the saved pack lists the kindred as renamed, not as one removed and one added.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { loadCampaignSetting } from '../../src/app/campaignSetting.ts';
import { runCommand } from '../../src/core/commands.ts';
import { loadCharacterSheet } from '../../src/core/characterSheet.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { patronOf } from '../../src/modules/characters/patrons.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack, loadPackEntries, updatePack } from '../../src/modules/library/library.ts';
import { comparePacks, readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { entryByRef } from '../../src/modules/library/stack.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await loadCurrentUser(asDb(person)), command, input);
}

const NAME = 'Reed Zine (renames)';

function zine(renamed: boolean): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: NAME, version: renamed ? '0.2' : '0.1', kind: 'setting' },
      races: [renamed ? { id: 'ash-born', name: 'Ash-born', replaces: ['ash-kin'] } : { id: 'ash-kin', name: 'Ash-kin' }],
      classes: [renamed ? { id: 'fen-warden', name: 'Fen warden', replaces: ['reed-warden'] } : { id: 'reed-warden', name: 'Reed warden' }],
      patrons: [
        renamed
          ? { id: 'the-lantern-warden', name: 'The Lantern Warden', replaces: ['lantern-warden'], followers: { classes: ['fen-warden'] } }
          : { id: 'lantern-warden', name: 'The Lantern Warden', followers: { classes: ['reed-warden'] } },
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

let packId = '';
let characterId = '';
const stored = { race_ref: 'ash-kin', classes: [{ classRef: 'reed-warden', level: 1, xp: 0 }], creation: { patron: { id: 'lantern-warden', name: 'The Lantern Warden' } } };

beforeAll(async () => {
  world = await buildWorld();
  const made = await as(world.gm, importPack, { pack: zine(false) });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  if (!attached.ok) throw new Error(attached.message);
  characterId = must(
    await world.admin
      .from('actors')
      .insert({ campaign_id: world.campaignId, kind: 'pc', name: 'Wynn Ashdown', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', ...stored })
      .select('id')
      .single(),
  ).id as string;
  const updated = await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: zine(true) });
  if (!updated.ok) throw new Error(updated.message);
}, 300_000);

afterAll(async () => {
  if (characterId) await world.admin.from('actors').delete().eq('id', characterId);
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id);
  await tearDownWorld(world);
}, 60_000);

describe('a renamed entry keeps working on every sheet', () => {
  it('a character with the old ids reads the new kindred, class and patron', async () => {
    const sheet = await loadCharacterSheet(asDb(world.playerA), characterId);
    const setting = await loadCampaignSetting(asDb(world.playerA), world.playerA.id, world.campaignId);
    if (!sheet || !setting) throw new Error('the sheet or the setting did not load');
    expect(entryByRef(setting.all, 'race', sheet.raceRef)?.name).toBe('Ash-born');
    expect(entryByRef(setting.all, 'class', sheet.classRef)?.name).toBe('Fen warden');
    expect(patronOf(sheet.creation, setting.all.filter((e) => e.kind === 'patron'))?.name).toBe('The Lantern Warden');
  });

  it('no stored id is rewritten: the row read after the Update keeps the old ids', async () => {
    const row = must(await world.admin.from('actors').select('race_ref, classes, creation').eq('id', characterId).single());
    expect(row).toEqual(stored);
  });

  it('comparing the newer file with the saved pack lists the kindred as renamed', async () => {
    const before = zine(false);
    const made = await as(world.gm, importPack, { pack: { ...before, meta: { ...before.meta, name: `${NAME} (compare)` } } });
    if (!made.ok) throw new Error(made.message);
    const saved = (await loadPackEntries(asDb(world.gm), made.value)) ?? [];
    const diff = comparePacks(saved, zine(true).entries);
    expect(diff.renamed.map((r) => [r.from.packEntryId, r.to.packEntryId]).sort()).toEqual([
      ['ash-kin', 'ash-born'],
      ['lantern-warden', 'the-lantern-warden'],
      ['reed-warden', 'fen-warden'],
    ]);
    expect(diff).toMatchObject({ added: [], removed: [] });
  });
});
