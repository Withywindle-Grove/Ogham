// A supplement part is keyed by its pack and id (ticket #340; docs/specs/supplement-switches.md, "The campaign's
// allowed state"; review R8, ruled at sitting C 2026-12-01). A part's id is unique only within its own pack: two packs
// attached to one campaign can each have a part "adventure", and turning one off must leave the other on. Through the
// real import, attach and setOptions commands on the fake database and the campaign's loaded setting. Invented
// content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from '../../app/campaignSetting.ts';
import { choicesInPlay, type CampaignSetting } from './settingInPlay.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { partKey, switchedOffAt, withPartAllowed } from './campaignAllowed.ts';
import { attachPack, loadCampaignPacks, setPackOptions, type CampaignPack } from './campaignPacks.ts';
import { importPack } from './library.ts';
import { entriesInPlay } from './optionGate.ts';
import { readPackJson } from './packFile.ts';

/** An invented supplement with one adventure part, "adventure", holding a creature and its own rule; the ids differ per pack, the part's does not. */
const supplement = (id: string, name: string, creature: string, rule: string) =>
  JSON.stringify({
    format: 'tabletop-pack',
    formatVersion: 2,
    meta: { name, version: '1', kind: 'setting', id },
    parts: [{ id: 'adventure', name: `${name} adventure`, kind: 'adventure' }],
    statBlocks: [{ id: creature, name: creature, part: 'adventure' }],
    options: [{ id: rule, name: rule, part: 'adventure', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] }],
  });

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);
const links: Record<'reed' | 'salt', string> = { reed: '', salt: '' };

const attach = async (json: string, which: 'reed' | 'salt') => {
  const read = readPackJson(json);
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
  await attach(supplement('reed-zine', 'Reed Zine', 'reed-wisp', 'reed-tide'), 'reed');
  await attach(supplement('salt-zine', 'Salt Zine', 'salt-crab', 'salt-tide'), 'salt');
});

const loaded = async (): Promise<CampaignSetting> => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  if (!setting) throw new Error('the setting did not load');
  return setting;
};
const link = async (which: 'reed' | 'salt'): Promise<CampaignPack> => (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === links[which])!;
/** The creatures in play, by id. */
const foes = (setting: CampaignSetting) => entriesInPlay(setting.all).filter((e) => e.kind === 'statBlock').map((e) => e.packEntryId).sort();
/** One pack's "adventure" allowed or not, saved as the Rules tab does (one rules.setOptions on that pack's link). */
const allow = async (which: 'reed' | 'salt', allowed: boolean) => {
  const pack = await link(which);
  const part = pack.parts!.find((p) => p.id === 'adventure')!;
  const entries = world.tables.library_entries.filter((e) => e.pack_id === pack.packId).map((e) => ({ kind: String(e.kind), packEntryId: String(e.pack_entry_id), data: e.data as Record<string, unknown> }));
  const saved = await run(setPackOptions, { campaignId, campaignPackId: links[which], optionChoices: withPartAllowed(pack.optionChoices, part, allowed, entries) });
  if (!saved.ok) throw new Error(saved.message);
};

describe('two packs with a part of the same id (R8)', () => {
  // Purpose: attached fresh, neither pack's "adventure" is allowed (sp-3), whatever the other's id says.
  it('allows neither until one is switched on', async () => {
    expect(foes(await loaded())).toEqual([]);
  });

  // Purpose: allowing one pack's "adventure" brings in only its own creature and its own rule, not the other pack's.
  it('allows one pack’s adventure and leaves the other’s out', async () => {
    await allow('reed', true);
    const setting = await loaded();
    expect(foes(setting)).toEqual(['reed-wisp']);
    expect(setting.all.find((e) => e.packEntryId === 'salt-crab')).toMatchObject({ optionOff: partKey('adventure'), packId: (await link('salt')).packId });
    expect(choicesInPlay({ all: setting.all, packs: setting.packs })).toMatchObject({ 'reed-tide': 'on', 'salt-tide': 'off' });
  });

  // Purpose: with both allowed, turning one off takes out only its own creature and puts its own rule back to its default; the other stays on.
  it('turns one off and leaves the other on', async () => {
    await allow('reed', true);
    await allow('salt', true);
    expect(foes(await loaded())).toEqual(['reed-wisp', 'salt-crab']);
    await allow('reed', false);
    const setting = await loaded();
    expect(foes(setting)).toEqual(['salt-crab']);
    expect(choicesInPlay({ all: setting.all, packs: setting.packs })).toMatchObject({ 'reed-tide': 'off', 'salt-tide': 'on' });
  });

  // Purpose: the stored state sits on each pack's own link, so one link's "adventure" key never reads as the other's.
  it('stores each pack’s state on its own link', async () => {
    await allow('reed', true);
    expect((await link('reed')).optionChoices[partKey('adventure')]).toBe('on');
    expect((await link('salt')).optionChoices[partKey('adventure')]).toBeUndefined();
  });

  // Purpose: "switched off on …" reads one pack's own logged line; the other pack's switch-off of the same part id is not mistaken for it.
  it('reads a switch-off from its own pack’s link only', async () => {
    await allow('reed', true);
    await allow('salt', true);
    await allow('salt', false);
    const log = world.tables.events.map((e) => ({
      type: String(e.type),
      seq: Number(e.seq),
      targetTable: String(e.target_table),
      targetId: (e.target_id as string | null) ?? null,
      before: (e.before as Record<string, unknown> | null) ?? null,
      after: (e.after as Record<string, unknown> | null) ?? null,
      createdAt: String(e.created_at),
    }));
    expect(switchedOffAt(log, links.reed, partKey('adventure'), await link('reed'))).toBeNull();
    expect(switchedOffAt(log, links.salt, partKey('adventure'), await link('salt'))).not.toBeNull();
  });
});
