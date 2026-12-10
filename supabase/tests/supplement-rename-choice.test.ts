// A campaign's rule choice on a renamed option keeps its choice (spec supplement-import, "Renamed ids read through";
// ticket #315, part b). The GM imports Fen Rules with the option "lantern-oil", attaches it choosing "scarce", then
// updates the pack to a version that renames the option "lamp-oil" through `replaces`. The campaign's setting reads the
// choice through the rename; the stored choices keep their old key (no stored id is rewritten). TEST project only;
// invented content. Not run by the cloud session that wrote it (no database there): CI's database job runs it.
//   Purpose: after the Update, the campaign's choice in play for the renamed option, and its rules set's byOption, are
//   the choice made under the old id; and the campaign pack's stored choices are exactly as they were.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { choiceInPlay, settingInPlay } from '../../src/modules/library/settingInPlay.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { attachPack, loadCampaignEntries, loadCampaignPacks } from '../../src/modules/library/campaignPacks.ts';
import { importPack, updatePack } from '../../src/modules/library/library.ts';
import { readPackJson, type ReadPack } from '../../src/modules/library/packFile.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), await userOf(person), command, input);
}

const choices = [{ id: 'full', name: 'Full flasks' }, { id: 'scarce', name: 'Scarce' }];
function fenRules(version: string, option: Record<string, unknown>): ReadPack {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 2,
      meta: { name: 'Fen Rules', version },
      options: [{ name: 'Lamp oil', default: 'full', choices, ...option }],
      rulesSets: [{ id: 'fen-rules', name: 'Fen rules', oilNote: 'none', byOption: { [`${String(option.id)}=full`]: { oilNote: 'Full' }, [`${String(option.id)}=scarce`]: { oilNote: 'Scarce' } } }],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
}

let packId = '';
beforeAll(async () => {
  world = await buildWorld();
  const made = await as(world.gm, importPack, { pack: fenRules('1', { id: 'lantern-oil' }) });
  if (!made.ok) throw new Error(made.message);
  packId = made.value;
  const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId, optionChoices: { 'lantern-oil': 'scarce' } });
  if (!attached.ok) throw new Error(attached.message);
  const updated = await as(world.gm, updatePack, { packId, ownerUserId: world.gm.id, pack: fenRules('2', { id: 'lamp-oil', replaces: ['lantern-oil'] }) });
  if (!updated.ok) throw new Error(updated.message);
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe("a campaign's rule choice on a renamed option", () => {
  it('keeps its choice: the choice in play and the rules set read it under the new id', async () => {
    const packs = await loadCampaignPacks(asDb(world.gm), world.campaignId);
    const entries = await loadCampaignEntries(asDb(world.gm), world.campaignId);
    if (!packs || !entries) throw new Error('The campaign would not load.');
    expect(entries.some((e) => e.kind === 'option' && e.packEntryId === 'lamp-oil')).toBe(true);
    const setting = settingInPlay(packs, entries, null);
    expect(choiceInPlay(setting, 'lamp-oil')).toBe('scarce');
    expect(setting.rulesSets.find((r) => r.id === 'fen-rules')?.oilNote).toBe('Scarce');
  });

  it('rewrites no stored id: the campaign pack still stores the choice under the old id', async () => {
    const [row] = must(await world.admin.from('campaign_packs').select('option_choices').eq('campaign_id', world.campaignId).eq('pack_id', packId));
    expect(row!.option_choices).toEqual({ 'lantern-oil': 'scarce' });
  });
});
