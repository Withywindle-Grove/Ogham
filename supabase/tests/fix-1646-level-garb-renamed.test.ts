// The app's own path for a level's garb that an Update renamed (#1646; the database's side is #1356). Test database only;
// invented names (Odo, the Heron Mother, a heron lamp). In plain words: the player's device reads the campaign's setting
// rules, finds the garb their patron still names by its old id, and sends it with the level; the level is taken and the
// item is on the character. An item this device isn't given (renamed, and not for sale) is left out, and the level is
// still taken. The level's preview is written by hand here (its garb line alone), and the pack has no class, so the
// database doesn't judge the tier: fix-1356-confirm-level-checks.test.ts does.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { levelGarbOf } from '../../src/app/levelUpConfirm.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { confirmLevel } from '../../src/modules/characters/levelUpData.ts';
import type { LevelUpPreview } from '../../src/modules/characters/levelUpPreview.ts';
import { attachPack, loadCampaignEntries, loadCampaignPacks } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { settingInPlay } from '../../src/modules/library/settingInPlay.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let packId = '';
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

const GARB = ['reed-mantle', 'old-lamp', 'old-hood'];
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Heron shrines', version: '2', kind: 'homebrew' },
  patrons: [{ id: 'heron-mother', name: 'The Heron Mother', holyGarb: [{ atSpellLevel: 2, text: 'A reed mantle, a lamp and a hood', itemIds: GARB }] }],
  items: [
    { id: 'reed-mantle', name: 'Reed mantle', category: 'clothing', forSale: false },
    // Both renamed by an Update: the lamp is for sale, so a player's device is given it; the hood is not.
    { id: 'heron-lamp', name: 'Heron lamp', category: 'clothing', value: '5 gp', forSale: true, replaces: ['old-lamp'] },
    { id: 'heron-hood', name: 'Heron hood', category: 'clothing', forSale: false, replaces: ['old-hood'] },
  ],
});

beforeAll(async () => {
  world = await buildWorld();
  const read = readPackJson(packFile);
  if (!read.ok) throw new Error(read.message);
  packId = await ok(as(world.gm, importPack, { pack: read.pack }));
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('a level’s garb that an Update renamed, from the player’s device (lu-27)', () => {
  // Purpose (#1646): a player whose patron names the lamp by its old id takes the level, and the renamed lamp is on the
  // character with the rest of the garb their device can find.
  it('gives the player the renamed item with the level', async () => {
    const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Heron Fen', created_by: world.gm.id }).select('id').single()).id as string;
    must(
      await world.admin
        .from('members')
        .insert([
          { campaign_id: campaign, user_id: world.gm.id, base_role: 'gm' },
          { campaign_id: campaign, user_id: world.playerB.id, base_role: 'player' },
        ])
        .select(),
    );
    await ok(as(world.gm, attachPack, { campaignId: campaign, packId }));
    const odo = must(
      await world.admin
        .from('actors')
        .insert({ campaign_id: campaign, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', level: 3, classes: [{ classRef: 'hedge-caster', level: 3, xp: 5000 }], hp_max: 8, hp_current: 8, spell_book: [], creation: { patron: { id: 'heron-mother', name: 'The Heron Mother' } }, expertise: {} })
        .select('id')
        .single(),
    ).id as string;

    const player = asDb(world.playerB);
    const [packs, entries] = await Promise.all([loadCampaignPacks(player, campaign), loadCampaignEntries(player, campaign)]);
    const setting = settingInPlay(packs!, entries!, null);
    const preview: LevelUpPreview = {
      from: 3,
      to: 4,
      hp: { kind: 'none' },
      changes: [],
      abilities: [{ key: 'garb:2', name: 'Garb', tag: 'New', from: 'garb', sub: '', note: '', uses: null, change: null, itemIds: GARB, garb: 'The Heron Mother’s tier 2 garb' }],
      choices: [],
      source: null,
    };
    await ok(as(world.playerB, confirmLevel, { character: { id: odo, campaignId: campaign, ownerUserId: world.playerB.id }, classIndex: 0, level: 4, hpGain: 3, garb: levelGarbOf(preview, setting.items) }));

    expect(must(await world.admin.from('actors').select('level').eq('id', odo).single()).level).toBe(4);
    const lines = must(await world.admin.from('inventory_lines').select('name').eq('actor_id', odo).order('name')) as { name: string }[];
    expect(lines.map((l) => l.name)).toEqual(['Heron lamp', 'Reed mantle']);
  });
});
