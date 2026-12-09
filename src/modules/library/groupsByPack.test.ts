// A pick group is keyed by its pack and id (ticket #341; docs/specs/supplement-switches.md, "The campaign's allowed
// state"; review R8, ruled at sitting C 2026-12-01). A group's id is unique only within its own pack: two packs attached
// to one campaign can each have a group "boons", of different modes, and each must gate its own members only, read by
// its own `mode` and `of`. Through the real import, attach and setOptions commands on the fake database and the
// campaign's loaded setting. Invented content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from '../../app/campaignSetting.ts';
import type { CampaignSetting } from './settingInPlay.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { listOf, pickKey, withPicks } from './campaignAllowed.ts';
import { attachPack, loadCampaignPacks, setPackOptions, type CampaignPack } from './campaignPacks.ts';
import { importPack } from './library.ts';
import { entriesInPlay } from './optionGate.ts';
import { readPackJson } from './packFile.ts';

type Which = 'reed' | 'salt' | 'mist';

/** Three invented packs, each with a group "boons": a pick many of classes, a pick one, a pick many of races. Each has a class and a kindred naming it. */
const packs: Record<Which, string> = {
  reed: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Reed Zine', version: '1', kind: 'setting', id: 'reed-zine', requires: ['fen-rules'] },
    groups: [{ id: 'boons', name: 'Reed boons', mode: 'pickMany', of: 'classes' }],
    classes: [{ id: 'reed-warden', name: 'Reed warden', group: 'boons' }],
    races: [{ id: 'reed-kin', name: 'Reed kin', group: 'boons' }],
  }),
  salt: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Salt Zine', version: '1', kind: 'setting', id: 'salt-zine', requires: ['fen-rules'] },
    groups: [{ id: 'boons', name: 'Salt boons', mode: 'pickOne' }],
    options: [{ id: 'salt-tide', name: 'Salt tide', group: 'boons', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
    classes: [{ id: 'salt-warden', name: 'Salt warden', group: 'boons' }],
    races: [{ id: 'salt-kin', name: 'Salt kin', group: 'boons' }],
  }),
  mist: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Mist Zine', version: '1', kind: 'setting', id: 'mist-zine', requires: ['fen-rules'] },
    groups: [{ id: 'boons', name: 'Mist boons', mode: 'pickMany', of: 'races' }],
    classes: [{ id: 'mist-warden', name: 'Mist warden', group: 'boons' }],
    races: [{ id: 'mist-kin', name: 'Mist kin', group: 'boons' }],
  }),
};

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);
const links: Record<Which, string> = { reed: '', salt: '', mist: '' };

const attach = async (which: Which) => {
  const read = readPackJson(packs[which]);
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
  links[which] = attached.value.id;
};

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaignId = world.addCampaign('The Lantern Road', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaignId]: 'gm' } };
  forgetCampaignSetting(campaignId);
  for (const which of ['reed', 'salt', 'mist'] as const) await attach(which);
});

const loaded = async (): Promise<CampaignSetting> => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  if (!setting) throw new Error('the setting did not load');
  return setting;
};
const link = async (which: Which): Promise<CampaignPack> => (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === links[which])!;
/** The classes and kindreds in play, by id. */
const inPlay = (setting: CampaignSetting) =>
  entriesInPlay(setting.all)
    .filter((e) => e.kind === 'class' || e.kind === 'race')
    .map((e) => e.packEntryId)
    .sort();
/** Members of one pack's "boons" allowed or not, saved as the pick list does (one rules.setOptions on that pack's link). */
const allow = async (which: Which, ids: string[], allowed: boolean) => {
  const pack = await link(which);
  const saved = await run(setPackOptions, { campaignId, campaignPackId: links[which], optionChoices: withPicks(pack.optionChoices, ids, allowed) });
  if (!saved.ok) throw new Error(saved.message);
};
/** One pack's own entries, as the reader of its lists takes them. */
const entriesOf = async (which: Which) => {
  const { packId } = await link(which);
  return world.tables.library_entries.filter((e) => e.pack_id === packId).map((e) => ({ kind: String(e.kind), packEntryId: String(e.pack_entry_id), data: e.data as Record<string, unknown> }));
};

describe('three packs with a group of the same id, each of its own mode (R8)', () => {
  // Purpose: attached fresh, each pack's "boons" gates only the members of its own kind, read by its own mode and `of`:
  // the reed class and the mist kindred are kept out (sp-3), while the salt pick-one gates nothing, and the reed kindred
  // and the mist class are not of their own group's kind, so they stay in play.
  it('gates each pack’s own members by its own group', async () => {
    const setting = await loaded();
    expect(inPlay(setting)).toEqual(['mist-warden', 'reed-kin', 'salt-kin', 'salt-warden']);
    expect(setting.all.find((e) => e.packEntryId === 'reed-warden')).toMatchObject({ optionOff: pickKey('reed-warden'), packId: (await link('reed')).packId });
    expect(setting.all.find((e) => e.packEntryId === 'mist-kin')).toMatchObject({ optionOff: pickKey('mist-kin'), packId: (await link('mist')).packId });
  });

  // Purpose: allowing a member of one pack's "boons" brings in only that member; the other pack's "boons" keeps its own out.
  it('allows one pack’s member and leaves the other pack’s group as it was', async () => {
    await allow('reed', ['reed-warden'], true);
    expect(inPlay(await loaded())).toEqual(['mist-warden', 'reed-kin', 'reed-warden', 'salt-kin', 'salt-warden']);
    await allow('mist', ['mist-kin'], true);
    await allow('reed', ['reed-warden'], false);
    expect(inPlay(await loaded())).toEqual(['mist-kin', 'mist-warden', 'reed-kin', 'salt-kin', 'salt-warden']);
  });

  // Purpose: a member's allowed state sits on its own pack's link only.
  it('stores each pack’s picks on its own link', async () => {
    await allow('mist', ['mist-kin'], true);
    expect((await link('mist')).optionChoices[pickKey('mist-kin')]).toBe('on');
    expect(Object.keys((await link('reed')).optionChoices)).not.toContain(pickKey('mist-kin'));
  });

  // Purpose: the list a switched-off member is named in (56-4) is its own pack's "boons", by that pack's name for it.
  it('names a member’s list from its own pack’s group', async () => {
    expect(listOf(pickKey('reed-warden'), await link('reed'), await entriesOf('reed'))).toBe('Reed boons');
    expect(listOf(pickKey('mist-kin'), await link('mist'), await entriesOf('mist'))).toBe('Mist boons');
  });
});
