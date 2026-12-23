// The app's own path for a level's garb that an Update renamed (#1646; the database's side is #1356). Test database only;
// invented names (Odo, the Heron Mother, the Eel Father, the Toad Aunt, a heron lamp). In plain words:
//   1. The player's device reads the campaign's setting rules, finds the garb their patron still names by its old id, and
//      sends it with the level; the level is taken and the item is on the character. An item this device isn't given
//      (renamed, and not for sale) is left out, and the level is still taken.
//   2. Where the database can't settle the rename (two items claim the old id, and this device is given only one), it
//      refuses the garb, in one of two ways; the app sends the level once more without that item, and it is taken.
// The level's preview is written by hand here (its garb line alone), and the pack has no class, so the database doesn't
// judge the tier: fix-1356-confirm-level-checks.test.ts does.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { sendWithGarb } from '../../src/app/levelUpConfirm.ts';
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

/** Each patron's garb, as the pack names it. */
const GARB = {
  'heron-mother': ['reed-mantle', 'old-lamp', 'old-hood'],
  'eel-father': ['reed-mantle', 'old-bell'],
  'toad-aunt': ['reed-mantle', 'old-drum'],
  'moth-uncle': ['hide-drum'],
};
const cloth = { category: 'clothing', forSale: false };
// For sale, so a player's device is given it, whatever id a garb names.
const sold = { category: 'clothing', value: '5 gp', forSale: true };
const packFile = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Heron shrines', version: '2', kind: 'homebrew' },
  patrons: Object.entries(GARB).map(([id, itemIds]) => ({ id, name: id, holyGarb: [{ atSpellLevel: 2, text: 'Garb', itemIds }] })),
  items: [
    { id: 'reed-mantle', name: 'Reed mantle', ...cloth },
    // Both renamed by an Update: the lamp is for sale, the hood is not.
    { id: 'heron-lamp', name: 'Heron lamp', ...sold, replaces: ['old-lamp'] },
    { id: 'heron-hood', name: 'Heron hood', ...cloth, replaces: ['old-hood'] },
    // The old bell, claimed by two items: a player's device is given the tin one alone.
    { id: 'tin-bell', name: 'Tin bell', ...sold, replaces: ['old-bell'] },
    { id: 'horn-bell', name: 'Horn bell', ...cloth, replaces: ['old-bell'] },
    // The old drum, the same; but the hide drum is also the Moth Uncle's garb, by its own id.
    { id: 'hide-drum', name: 'Hide drum', ...sold, replaces: ['old-drum'] },
    { id: 'bone-drum', name: 'Bone drum', ...cloth, replaces: ['old-drum'] },
  ],
});

/** Odo, who follows this patron, takes level 4 as the player's device sends it: each send's answer, the level and the pack after. */
async function odoLevels(patron: keyof typeof GARB) {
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
      .insert({ campaign_id: campaign, kind: 'pc', name: 'Odo', owner_type: 'user', owner_user_id: world.playerB.id, approval: 'approved', status: 'active', level: 3, classes: [{ classRef: 'hedge-caster', level: 3, xp: 5000 }], hp_max: 8, hp_current: 8, spell_book: [], creation: { patron: { id: patron, name: patron } }, expertise: {} })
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
    abilities: [{ key: 'garb:2', name: 'Garb', tag: 'New', from: 'garb', sub: '', note: '', uses: null, change: null, itemIds: GARB[patron], garb: 'Tier 2 garb' }],
    choices: [],
    source: null,
  };
  const answers: string[] = [];
  await sendWithGarb(preview, setting.items, async (garb) => {
    const done = await as(world.playerB, confirmLevel, { character: { id: odo, campaignId: campaign, ownerUserId: world.playerB.id }, classIndex: 0, level: 4, hpGain: 3, garb: [...garb] });
    answers.push(done.ok ? 'done' : done.message);
    return done;
  });
  const lines = must(await world.admin.from('inventory_lines').select('name').eq('actor_id', odo).order('name')) as { name: string }[];
  return { answers, level: must(await world.admin.from('actors').select('level').eq('id', odo).single()).level as number, pack: lines.map((l) => l.name) };
}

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
    expect(await odoLevels('heron-mother')).toEqual({ answers: ['done'], level: 4, pack: ['Heron lamp', 'Reed mantle'] });
  });

  // Purpose (review of PR 1893, finding 1): an old id two items claim is refused as no garb at all; the level is taken
  // at the second send, with the garb the database can settle. The answer's words are the ones the app reads.
  it('takes the level without an item whose old id two items claim', async () => {
    expect(await odoLevels('eel-father')).toEqual({ answers: ["That item isn't in this campaign's setting rules.", 'done'], level: 4, pack: ['Reed mantle'] });
  });

  // Purpose (second review of PR 1893, finding 1): the same, where another patron names the item by its new id: the
  // database refuses it as another patron's garb, in other words, and the level is still taken.
  it('takes the level without such an item that is another patron’s garb', async () => {
    expect(await odoLevels('toad-aunt')).toEqual({ answers: ["The level's picks don't fit.", 'done'], level: 4, pack: ['Reed mantle'] });
  });
});
