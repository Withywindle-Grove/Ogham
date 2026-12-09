// The setting's lift of the kindreds' limits read by a supplement's kindred through the cross-pack key (cl-1, spec
// creation-loop, seam 1; review of the creation loop, finding 1), through the real import, attach and setOptions
// commands on the fake database and the campaign's loaded setting, so the packs have the shape the app loads (a link's
// packId is the library row's id; another pack names it by its `meta.id`). Invented content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from './commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { runCommand, type Command, type CurrentUser } from '../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { attachPack, setPackOptions } from '../modules/library/campaignPacks.ts';
import { importPack } from '../modules/library/library.ts';
import { readPackJson } from '../modules/library/packFile.ts';

const fen = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Fen Rules', version: '1', kind: 'setting', id: 'fen-rules' },
  options: [{ id: 'lift-kindred-limits', name: 'Lift kindred limits', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
  classes: [{ id: 'reed-cutter', name: 'Reed cutter' }],
});
const zine = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'The Reed Zine', version: '1', kind: 'setting', id: 'reed-zine', requires: ['fen-rules'] },
  races: [{ id: 'stone-kin', name: 'Stone kin', classMaxLevels: { 'reed-cutter': 5 }, byOption: { 'fen-rules:lift-kindred-limits=on': { classMaxLevels: {} } } }],
});

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
let fenLink = '';
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);

const attach = async (text: string): Promise<string> => {
  const read = readPackJson(text);
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
  return attached.value.id;
};

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaignId = world.addCampaign('The Lantern Road', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaignId]: 'gm' } };
  forgetCampaignSetting(campaignId);
  fenLink = await attach(fen);
  await attach(zine);
});

const loaded = async (): Promise<CampaignSetting> => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  if (!setting) throw new Error('the setting did not load');
  return setting;
};
const stoneKinLimits = async () => (await loaded()).all.find((e) => e.kind === 'race' && e.packEntryId === 'stone-kin')!.data.classMaxLevels;

describe('a supplement’s kindred follows the setting’s lift in a real campaign (cl-1)', () => {
  // Purpose: with the setting's lift off the supplement's kindred keeps its limit; once the GM switches the lift on,
  // the kindred's cross-pack key "fen-rules:lift-kindred-limits=on" matches and its limits go.
  it('keeps the kindred’s limit with the lift off and drops it once the GM switches it on', async () => {
    expect(await stoneKinLimits()).toEqual({ 'reed-cutter': 5 });
    const saved = await run(setPackOptions, { campaignId, campaignPackId: fenLink, optionChoices: { 'lift-kindred-limits': 'on' } });
    if (!saved.ok) throw new Error(saved.message);
    expect(await stoneKinLimits()).toEqual({});
  });
});
