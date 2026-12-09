// A setting's GM toolkit is on from the start (ticket #377; docs/specs/setting-switches.md, "The Core GM Toolkit on from
// the start"; lb-3, lb-12): a toolkit part marked `startsOn` counts as allowed until the campaign's stored state says
// off. Through the real import, attach and setOptions commands on the fake database and the campaign's loaded setting.
// Invented content only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from '../../app/campaignSetting.ts';
import type { CampaignSetting } from './settingInPlay.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { loadCommandLog } from '../../core/events.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { isAllowedKey, partKey, switchedOffAt, withMoved, withPartAllowed } from './campaignAllowed.ts';
import { attachPack, loadCampaignPacks, setPackOptions, type CampaignPack } from './campaignPacks.ts';
import { importPack } from './library.ts';
import { entriesInPlay } from './optionGate.ts';
import { readPackJson } from './packFile.ts';
import { offPiecesInUse } from './switchedOffFlags.ts';

/** "Fen Rules": a chapter in two parts, its core rule and the core rule's GM toolkit (lb-14); a second toolkit part that starts off. */
const FEN = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 3,
  meta: { name: 'Fen Rules', version: '1', kind: 'setting', id: 'fen-rules' },
  groups: [{ id: 'fen-life', name: 'Fen life' }],
  parts: [
    { id: 'carrying', name: 'Carrying', kind: 'rules', group: 'fen-life' },
    { id: 'fen-toolkit', name: 'Fen creatures and gear', kind: 'toolkit', group: 'fen-life', startsOn: true },
    { id: 'old-toolkit', name: 'Old fen tables', kind: 'toolkit', group: 'fen-life' },
  ],
  statBlocks: [{ id: 'marsh-hound', name: 'Marsh hound', part: 'carrying' }, { id: 'bog-lurker', name: 'Bog lurker', part: 'fen-toolkit' }, { id: 'old-eel', name: 'Old eel', part: 'old-toolkit' }],
  items: [{ id: 'reed-rope', name: 'Reed rope', category: 'gear', part: 'carrying' }, { id: 'lurker-musk', name: 'Lurker musk', category: 'gear', part: 'fen-toolkit' }],
  classes: [{ id: 'bog-mage', name: 'Bog mage', part: 'carrying' }, { id: 'lantern-warden', name: 'Lantern Warden', part: 'fen-toolkit' }],
});

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
let linkId: string;
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaignId = world.addCampaign('The Lantern Road', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaignId]: 'gm' } };
  forgetCampaignSetting(campaignId);
  const read = readPackJson(FEN);
  if (!read.ok) throw new Error(read.message);
  const imported = await run(importPack, { pack: read.pack });
  if (!imported.ok) throw new Error(imported.message);
  const attached = await run(attachPack, { campaignId, packId: imported.value });
  if (!attached.ok) throw new Error(attached.message);
  linkId = attached.value.id;
});

const loaded = async (): Promise<CampaignSetting> => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  if (!setting) throw new Error('the setting did not load');
  return setting;
};
const link = async (): Promise<CampaignPack> => (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === linkId)!;
/** Saves the link's choices as the Rules tab does, and gives back what moved, for its Undo. */
const save = async (next: Record<string, string>) => {
  const before = (await link()).optionChoices;
  const saved = await run(setPackOptions, { campaignId, campaignPackId: linkId, optionChoices: next });
  if (!saved.ok) throw new Error(saved.message);
  return { before, after: next };
};
const switchToolkit = async (allowed: boolean) => {
  const now = await link();
  return save(withPartAllowed(now.optionChoices, now.parts!.find((p) => p.id === 'fen-toolkit')!, allowed, []));
};

/** What each reader offers: Add foe the creatures, Add item and the shop the items, creation the classes. */
const offered = (setting: CampaignSetting) => ({
  foes: entriesInPlay(setting.all).filter((e) => e.kind === 'statBlock').map((e) => e.packEntryId).sort(),
  items: entriesInPlay(setting.items).map((e) => e.packEntryId).sort(),
  classes: entriesInPlay(setting.all).filter((e) => e.kind === 'class').map((e) => e.packEntryId).sort(),
});
const WHOLE = { foes: ['bog-lurker', 'marsh-hound'], items: ['lurker-musk', 'reed-rope'], classes: ['bog-mage', 'lantern-warden'] };
const CORE_ONLY = { foes: ['marsh-hound'], items: ['reed-rope'], classes: ['bog-mage'] };

describe("a setting's GM toolkit", () => {
  // Purpose: a GM who attaches the setting has its toolkit at once, with nothing stored for it; a toolkit part without
  // startsOn still starts off.
  it('is on from the start, and attaching stores nothing for it', async () => {
    expect(Object.keys((await link()).optionChoices).filter(isAllowedKey)).toEqual([]);
    expect(offered(await loaded())).toEqual(WHOLE);
  });

  // Purpose: switched off, its things leave Add foe, Add item, the shop and creation while the core rule's stay; Undo,
  // which takes out the key the switch wrote, brings them back.
  it('switched off, takes only its own things out of every offer, and Undo brings them back', async () => {
    const saved = await switchToolkit(false);
    expect(offered(await loaded())).toEqual(CORE_ONLY);
    await save(withMoved((await link()).optionChoices, saved.after, saved.before));
    expect(Object.keys((await link()).optionChoices).filter(isAllowedKey)).toEqual([]);
    expect(offered(await loaded())).toEqual(WHOLE);
  });

  // Purpose: a character holding one of the toolkit's things is flagged to the GM only once the toolkit is switched off,
  // and the flag knows the day, though nothing was stored before the switch.
  it('flags who uses it only while it is off, with the day it went off', async () => {
    const wren = {
      id: 'wren', campaignId, name: 'Wren', classes: [], raceRef: null, spellBook: [], play: null, creation: {}, fields: {},
      items: [{ sourcePackId: (await link()).packId, sourceEntryId: 'lurker-musk' }],
    };
    const uses = { campaigns: [{ id: campaignId, name: '', fieldDefinitions: [], packs: [], places: [] }], characters: [wren] };
    const flagged = async () => {
      const setting = await loaded();
      return offPiecesInUse(setting.packs, setting.all, uses).map((p) => [p.key, p.users.map((u) => u.name)]);
    };
    expect(await flagged()).toEqual([]);

    await switchToolkit(false);
    expect(await flagged()).toEqual([[partKey('fen-toolkit'), ['Wren']]]);
    const log = (await loadCommandLog(world.db, campaignId, 'rules.setOptions'))!;
    expect(switchedOffAt(log, linkId, partKey('fen-toolkit'), await link())).toEqual({ at: log.at(-1)!.createdAt });

    await switchToolkit(true);
    expect(await flagged()).toEqual([]);
  });
});
