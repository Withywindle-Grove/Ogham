// A required pack's group (cl-2, ticket #606; docs/specs/creation-loop.md; CL-1 ruled B at sitting B, 2026-12-05,
// cl-17): a supplement's class or kindred whose `group` names a pick-many group of a pack it requires (`meta.requires`)
// joins that group, gated by that group's gate but reading its own pack's rule: a supplement's member is off until the
// GM allows it (stored on its own pack link), the setting's own start allowed, and an adventure pack's start allowed
// too. Through the real import, attach and setOptions commands on the fake database and the campaign's loaded setting.
// Invented content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from '../../app/campaignSetting.ts';
import type { CampaignSetting } from './settingInPlay.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { allowedParts, partKey, pickKey, switchedOffAt, withPicks } from './campaignAllowed.ts';
import { attachPack, loadCampaignPacks, setPackOptions, type CampaignPack } from './campaignPacks.ts';
import { importPack } from './library.ts';
import { entriesInPlay } from './optionGate.ts';
import { readPackJson } from './packFile.ts';

type Which = 'fen' | 'reed' | 'tide' | 'moss' | 'bramble';

const packs: Record<Which, string> = {
  // The setting: a pick many of classes, "Callings", with one class of its own.
  fen: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Fen Rules', version: '1', kind: 'setting', id: 'fen-rules' },
    groups: [{ id: 'callings', name: 'Callings', mode: 'pickMany', of: 'classes' }],
    classes: [
      { id: 'bog-mage', name: 'Bog mage', group: 'callings' },
      { id: 'reed-cutter', name: 'Reed cutter' },
    ],
  }),
  // A supplement written for it: a class joining "Callings", one naming no group anyone has.
  reed: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'The Reed Zine', version: '1', kind: 'setting', id: 'reed-zine', requires: ['fen-rules'] },
    classes: [
      { id: 'lantern-warden', name: 'Lantern warden', group: 'callings' },
      { id: 'mist-caller', name: 'Mist caller', group: 'nowhere' },
    ],
  }),
  // An adventure for it: a class joining "Callings", and a pick many of its own with a kindred.
  tide: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Tide Barrow', version: '1', kind: 'adventure', id: 'tide-barrow', requires: ['fen-rules'] },
    groups: [{ id: 'barrow-folk', name: 'Barrow folk', mode: 'pickMany', of: 'races' }],
    classes: [{ id: 'tide-reader', name: 'Tide reader', group: 'callings' }],
    races: [{ id: 'barrow-kin', name: 'Barrow kin', group: 'barrow-folk' }],
    // An adventure part, whose allow Switch is not a pick list's (sp-12): its item is out until the part is allowed.
    parts: [{ id: 'sunk-steps', name: 'The sunk steps', kind: 'adventure' }],
    items: [{ id: 'tide-bell', name: 'Tide bell', part: 'sunk-steps' }],
  }),
  // A supplement that requires nothing: its "callings" names no group it can reach.
  moss: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Moss Notes', version: '1', kind: 'setting', id: 'moss-notes', prefers: 'fen-rules' },
    classes: [{ id: 'moss-tender', name: 'Moss tender', group: 'callings' }],
  }),
  // An add-on (B-1: a homebrew pack is a supplement too): a class joining "Callings", and a pick many of its own.
  // Attached only where a test says so.
  bramble: JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name: 'Bramble Homebrew', version: '1', kind: 'homebrew', id: 'bramble-homebrew', requires: ['fen-rules'] },
    groups: [{ id: 'thorn-folk', name: 'Thorn folk', mode: 'pickMany', of: 'races' }],
    classes: [{ id: 'thorn-witch', name: 'Thorn witch', group: 'callings' }],
    races: [{ id: 'briar-kin', name: 'Briar kin', group: 'thorn-folk' }],
  }),
};

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);
const links: Record<Which, string> = { fen: '', reed: '', tide: '', moss: '', bramble: '' };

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
  for (const which of ['fen', 'reed', 'tide', 'moss'] as const) await attach(which);
});

const loaded = async (): Promise<CampaignSetting> => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  if (!setting) throw new Error('the setting did not load');
  return setting;
};
const link = async (which: Which): Promise<CampaignPack> => (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === links[which])!;
/** The classes and kindreds creation offers, by id. */
const inPlay = async () =>
  entriesInPlay((await loaded()).all)
    .filter((e) => e.kind === 'class' || e.kind === 'race')
    .map((e) => e.packEntryId)
    .sort();
/** Members allowed or not on one pack's own link, as the pick list saves them. */
const allow = async (which: Which, ids: string[], allowed: boolean) => {
  const pack = await link(which);
  const saved = await run(setPackOptions, { campaignId, campaignPackId: links[which], optionChoices: withPicks(pack.optionChoices, ids, allowed) });
  if (!saved.ok) throw new Error(saved.message);
};

describe('a supplement’s class in the setting’s pick-many group (cl-2, CL-1 B)', () => {
  // Purpose: attached fresh, the setting's own member is offered, the supplement's member of the setting's group is
  // not (it starts off), the adventure's starts on, a group naming nothing reachable gates nothing.
  it('starts the supplement’s member off and the setting’s and the adventure’s on', async () => {
    expect(await inPlay()).toEqual(['barrow-kin', 'bog-mage', 'mist-caller', 'moss-tender', 'reed-cutter', 'tide-reader']);
    expect((await loaded()).all.find((e) => e.packEntryId === 'lantern-warden')).toMatchObject({ optionOff: pickKey('lantern-warden') });
  });

  // Purpose: allowed on its own pack's link, the supplement's member is offered; switched off again, it goes.
  it('offers the supplement’s member once the GM allows it, from its own pack link', async () => {
    await allow('reed', ['lantern-warden'], true);
    expect(await inPlay()).toContain('lantern-warden');
    expect((await link('fen')).optionChoices[pickKey('lantern-warden')]).toBeUndefined();
    await allow('reed', ['lantern-warden'], false);
    expect(await inPlay()).not.toContain('lantern-warden');
  });

  // Purpose: an add-on's member starts off as the supplement's does, in the setting's group and in its own (cl-17,
  // B-1); allowed on its own link, it is offered.
  it('starts an add-on’s member off, as a supplement’s', async () => {
    await attach('bramble');
    const offered = await inPlay();
    expect(offered).not.toContain('thorn-witch');
    expect(offered).not.toContain('briar-kin');
    await allow('bramble', ['thorn-witch'], true);
    expect(await inPlay()).toContain('thorn-witch');
  });

  // Purpose: an adventure pack's members start on, but its adventure part's allow Switch still starts off: the part's
  // item is out until the GM allows the part (cl-17, sp-12).
  it('still starts an adventure part off', async () => {
    const setting = await loaded();
    expect(entriesInPlay(setting.all).map((e) => e.packEntryId)).not.toContain('tide-bell');
    expect(allowedParts({ kind: 'adventure', optionChoices: (await link('tide')).optionChoices, parts: [{ id: 'sunk-steps', name: 'The sunk steps', kind: 'adventure' }] })).toEqual([]);
    expect(await inPlay()).toContain('tide-reader');
    const tide = await link('tide');
    const saved = await run(setPackOptions, { campaignId, campaignPackId: links.tide, optionChoices: { ...tide.optionChoices, [partKey('sunk-steps')]: 'on' } });
    if (!saved.ok) throw new Error(saved.message);
    expect(entriesInPlay((await loaded()).all).map((e) => e.packEntryId)).toContain('tide-bell');
  });

  // Purpose: an adventure's members, in its own group and in the setting's, are out once "off" is stored.
  it('takes an adventure’s member out once off is stored', async () => {
    await allow('tide', ['tide-reader', 'barrow-kin'], false);
    const offered = await inPlay();
    expect(offered).not.toContain('tide-reader');
    expect(offered).not.toContain('barrow-kin');
  });
});

describe('when an adventure’s member was switched off (cl-17)', () => {
  const change = (key: string, before: string | undefined, after: string) => ({
    type: 'rules.setOptions',
    seq: 1,
    targetTable: 'campaign_packs',
    targetId: 'link-1',
    before: { option_choices: before === undefined ? {} : { [key]: before } },
    after: { option_choices: { [key]: after } },
    createdAt: '2026-12-05T10:00:00Z',
  });
  // Purpose: an adventure's member switched off from nothing stored has a date; a supplement's "Allow none" over nothing has none.
  it('dates an adventure’s switch-off from nothing stored, not a supplement’s', () => {
    const key = pickKey('tide-reader');
    expect(switchedOffAt([change(key, undefined, 'off')], 'link-1', key, { kind: 'adventure', requires: ['fen-rules'] })).toEqual({ at: '2026-12-05T10:00:00Z' });
    expect(switchedOffAt([change(key, undefined, 'off')], 'link-1', key, { kind: 'setting', requires: ['fen-rules'] })).toBeNull();
  });
});
