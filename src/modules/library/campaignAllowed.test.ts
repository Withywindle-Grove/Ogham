// A campaign keeps what it allows of a supplement, and the gates read it (ticket #322; docs/specs/supplement-switches.md,
// "The campaign's allowed state"; C-1 A, sp-3, sp-4, sp-11, sp-12): the allowed parts and pick-many members sit in the
// pack link's option choices under reserved keys, saved, logged and undone by `rules.setOptions` as built. Through the
// real import, attach and setOptions commands on the fake database and the campaign's loaded setting. Invented content
// only (hard rule 2).
import { beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { forgetCampaignSetting, loadCampaignSetting } from '../../app/campaignSetting.ts';
import { choicesInPlay, settingInPlay, type CampaignSetting } from './settingInPlay.ts';
import { runCommand, type Command, type CurrentUser } from '../../core/commands.ts';
import { loadCommandLog } from '../../core/events.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import {
  allowedParts,
  allowedPicks,
  gateOf,
  isAllowedKey,
  listOf,
  partKey,
  pickAllowed,
  pickKey,
  switchedOffAt,
  withPartAllowed,
  withMoved,
  withoutKept,
  withPicks,
  withRulesAtDefaults,
} from './campaignAllowed.ts';
import { attachPack, loadCampaignPacks, setPackOptions, type CampaignEntry, type CampaignPack } from './campaignPacks.ts';
import { importPack } from './library.ts';
import { updateWithUndo } from './library.ts';
import { entriesInPlay, optionGate } from './optionGate.ts';
import { readOptions } from './options.ts';
import { readPackJson } from './packFile.ts';
import { changesWith } from './ruleGroups.ts';
import type { SupplementPart } from './supplementParts.ts';

const KIN_CLASSES = ['ash-kin-warden', 'reed-kin-singer', 'moss-kin-tracker', 'salt-kin-diver'];

/** An invented zine: a toolkit article (a creature and an item), an adventure with its own rule, a pick-many list of four kin-classes. */
const ZINE = JSON.stringify({
  format: 'tabletop-pack',
  formatVersion: 2,
  meta: { name: 'Reed Zine', version: '1', kind: 'setting', id: 'reed-zine', requires: ['fen-rules'] },
  parts: [
    { id: 'zine-rules', name: 'Zine rules', kind: 'rules' },
    { id: 'mire-beasts', name: 'Beasts of the mire', kind: 'toolkit', group: 'zine-toolkit' },
    { id: 'drowned-chapel', name: 'The drowned chapel', kind: 'adventure' },
  ],
  groups: [
    { id: 'zine-toolkit', name: 'Mire toolkit' },
    { id: 'new-kin-classes', name: 'New kin-classes', mode: 'pickMany', of: 'classes' },
  ],
  statBlocks: [{ id: 'bog-lurker', name: 'Bog lurker', part: 'mire-beasts' }],
  items: [{ id: 'lurker-musk', name: 'Lurker musk', category: 'gear', part: 'mire-beasts' }],
  classes: KIN_CLASSES.map((id) => ({ id, name: id, part: 'zine-rules', group: 'new-kin-classes' })),
  options: [
    { id: 'chapel-tide', name: 'Chapel tide', part: 'drowned-chapel', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
    { id: 'reed-dice', name: 'Reed dice', part: 'zine-rules', default: 'off', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }] },
  ],
});

let world: FakeWorld;
let gm: string;
let campaignId: string;
let user: CurrentUser;
let linkId: string;
let zinePackId: string;
const registry = createAppRegistry();
const run = <I, T, O>(command: Command<I, T, O>, input: I) => runCommand(registry, world.db, user, command, input);

beforeEach(async () => {
  world = createFakeDb();
  gm = world.addPerson('priya@lantern.example', 'Priya');
  campaignId = world.addCampaign('The Lantern Road', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaignId]: 'gm' } };
  forgetCampaignSetting(campaignId);
  // The setting the zine sits on: its own class and its own creature, never gated.
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: {}, updated_at: '2026-10-20T12:00:00Z' });
  for (const [kind, id, name] of [['class', 'bog-mage', 'Bog Mage'], ['statBlock', 'marsh-hound', 'Marsh hound']] as const) {
    world.tables.library_entries.push({ id: `pack-fen-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name } });
  }
  const read = readPackJson(ZINE);
  if (!read.ok) throw new Error(read.message);
  const zine = await run(importPack, { pack: read.pack });
  if (!zine.ok) throw new Error(zine.message);
  zinePackId = zine.value;
  await run(attachPack, { campaignId, packId: 'pack-fen' });
  const attached = await run(attachPack, { campaignId, packId: zine.value });
  if (!attached.ok) throw new Error(attached.message);
  linkId = attached.value.id;
});

const loaded = async (): Promise<CampaignSetting> => {
  forgetCampaignSetting(campaignId);
  const setting = await loadCampaignSetting(world.db, gm, campaignId);
  if (!setting) throw new Error('the setting did not load');
  return setting;
};
const zineLink = async (): Promise<CampaignPack> => (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === linkId)!;
const zineEntries = () => world.tables.library_entries.filter((e) => e.pack_id !== 'pack-fen').map((e) => ({ kind: String(e.kind), packEntryId: String(e.pack_entry_id), data: e.data as Record<string, unknown> }));
const part = async (id: string): Promise<SupplementPart> => (await zineLink()).parts!.find((p) => p.id === id)!;
/** Saves the zine link's choices as the Rules tab does (one rules.setOptions), and gives back what it had before. */
const save = async (next: Record<string, string>) => {
  const before = (await zineLink()).optionChoices;
  const saved = await run(setPackOptions, { campaignId, campaignPackId: linkId, optionChoices: next });
  if (!saved.ok) throw new Error(saved.message);
  return before;
};

/** What each reader offers, as it reads the setting: Add foe the creatures, Add item and the shop the items, creation the classes. */
const offered = (setting: CampaignSetting) => ({
  foes: entriesInPlay(setting.all).filter((e) => e.kind === 'statBlock').map((e) => e.packEntryId),
  items: entriesInPlay(setting.items).map((e) => e.packEntryId),
  classes: entriesInPlay(setting.all).filter((e) => e.kind === 'class').map((e) => e.packEntryId).sort(),
});

describe('the allowed state, stored', () => {
  // Purpose: the reserved keys never meet an option's id, and each piece's state reads back as stored.
  it('keeps parts and picks under keys no option can have', () => {
    expect([partKey('mire-beasts'), pickKey('ash-kin-warden')]).toEqual(['$part:mire-beasts', '$pick:ash-kin-warden']);
    expect(isAllowedKey('$part:mire-beasts') && isAllowedKey('$pick:x') && !isAllowedKey('chapel-tide')).toBe(true);
    const choices = { 'reed-dice': 'on', '$part:mire-beasts': 'on', '$part:drowned-chapel': 'off', '$pick:ash-kin-warden': 'on' };
    expect(allowedParts({ kind: 'setting', optionChoices: choices })).toEqual(['mire-beasts']);
    expect(allowedPicks(choices)).toEqual(['ash-kin-warden']);
  });

  // Purpose: a change replayed on choices saved since moves only its own keys, and its Undo puts back only those,
  // so a change made in between (another switch, a rule) is kept either way.
  it('moves only the keys a change moved, there and back', () => {
    const before = { 'reed-dice': 'on', '$part:mire-beasts': 'off' };
    const after = { 'reed-dice': 'on', '$part:mire-beasts': 'on', 'chapel-tide': 'on' };
    const since = { 'reed-dice': 'off', '$part:mire-beasts': 'off', '$pick:ash-kin-warden': 'on' };
    const done = withMoved(since, before, after);
    expect(done).toEqual({ 'reed-dice': 'off', '$part:mire-beasts': 'on', 'chapel-tide': 'on', '$pick:ash-kin-warden': 'on' });
    expect(withMoved(done, after, before)).toEqual(since);
  });

  // Purpose: setting some rules forgets what was kept for those only; every other key stays.
  it('forgets what was kept for the rules named', () => {
    expect(withoutKept({ chorus: 'off', '$kept:chorus': 'on', '$kept:echo': 'on', '$part:chorus': 'on' }, ['chorus'])).toEqual({ chorus: 'off', '$kept:echo': 'on', '$part:chorus': 'on' });
  });

  // Purpose: a pack with no parts and no groups gets no gate, so it reads as before; one with parts and nothing stored allows none.
  it('gives no gate to a pack without parts, and an empty one to a supplement with nothing stored', () => {
    expect(gateOf({ kind: 'homebrew', optionChoices: {} })).toBeUndefined();
    expect(gateOf({ kind: 'homebrew', optionChoices: {}, parts: [{ id: 'mire-beasts', name: 'Beasts', kind: 'toolkit' }] })).toEqual({ parts: [{ id: 'mire-beasts', name: 'Beasts', kind: 'toolkit' }], allowed: [] });
  });

  // Purpose: the setting itself starts its own lists with every member allowed and keeps out only a member switched
  // off (62-3), while an add-on's and a supplement's members stay off until allowed (sp-3); a switch-off from nothing
  // stored still has its date, as a toolkit's on from the start has (56-4).
  it("starts the setting's own lists allowed", () => {
    const groups = [{ id: 'allowed-classes', name: 'Allowed classes', mode: 'pickMany' as const, of: 'classes' as const }];
    const warden = { kind: 'class', packEntryId: 'lantern-warden', data: { id: 'lantern-warden', group: 'allowed-classes' } };
    const witch = { ...warden, packEntryId: 'reed-witch', data: { id: 'reed-witch', group: 'allowed-classes' } };
    const setting = { kind: 'setting' as const, optionChoices: { '$pick:reed-witch': 'off' }, groups };
    expect([warden, witch].map((e) => optionGate(e, {}, gateOf(setting)).inPlay)).toEqual([true, false]);
    expect(optionGate(warden, {}, gateOf({ ...setting, requires: ['fen-rules'] })).inPlay).toBe(false);
    expect(optionGate(warden, {}, gateOf({ ...setting, prefers: 'fen-rules' })).inPlay).toBe(false);
    expect(optionGate(warden, {}, gateOf({ ...setting, kind: 'homebrew' })).inPlay).toBe(false);
    expect([pickAllowed(setting)('lantern-warden'), pickAllowed(setting)('reed-witch')]).toEqual([true, false]);
    const line = { type: 'rules.setOptions', seq: 1, targetTable: 'campaign_packs', targetId: 'link', before: { option_choices: {} }, after: { option_choices: { '$pick:reed-witch': 'off' } }, createdAt: '2026-12-04T09:00:00Z' };
    expect(switchedOffAt([line], 'link', pickKey('reed-witch'), setting)).toEqual({ at: '2026-12-04T09:00:00Z' });
  });

  // Purpose: "Allow none" on a list that starts off (a supplement's, an add-on's, or one named for its setting by
  // `prefers`) writes "off" over nothing for members never on; none of them has a switch-off date, while the setting's
  // own list and a toolkit on from the start do (56-4; review finding 3 of #459).
  it('dates a switch-off from nothing only where the piece started allowed', () => {
    const line = (key: string) => ({ type: 'rules.setOptions', seq: 1, targetTable: 'campaign_packs', targetId: 'link', before: { option_choices: {} }, after: { option_choices: { [key]: 'off' } }, createdAt: '2026-12-04T09:00:00Z' });
    const at = { at: '2026-12-04T09:00:00Z' };
    const witch = pickKey('reed-witch');
    const setting = { kind: 'setting' as const };
    expect(switchedOffAt([line(witch)], 'link', witch, setting)).toEqual(at);
    expect(switchedOffAt([line(witch)], 'link', witch, { kind: 'homebrew' })).toBeNull();
    expect(switchedOffAt([line(witch)], 'link', witch, { ...setting, requires: ['fen-rules'] })).toBeNull();
    expect(switchedOffAt([line(witch)], 'link', witch, { ...setting, prefers: 'Fen Rules' })).toBeNull();
    expect(switchedOffAt([line(witch)], 'link', witch, {})).toBeNull();
    const parts = [{ id: 'advice', name: 'Advice', kind: 'toolkit' as const, startsOn: true as const }, { id: 'beasts', name: 'Beasts', kind: 'toolkit' as const }];
    expect(switchedOffAt([line(partKey('advice'))], 'link', partKey('advice'), { ...setting, parts })).toEqual(at);
    expect(switchedOffAt([line(partKey('beasts'))], 'link', partKey('beasts'), { ...setting, parts })).toBeNull();
    expect(switchedOffAt([line(partKey('advice'))], 'link', partKey('advice'), { kind: 'homebrew', parts })).toBeNull();
  });

  // Purpose: the stored parts and groups come back on the pack link as the import wrote them.
  it('reads the zine link with its parts and groups', async () => {
    const link = await zineLink();
    expect(link.parts?.map((p) => [p.id, p.kind])).toEqual([['zine-rules', 'rules'], ['mire-beasts', 'toolkit'], ['drowned-chapel', 'adventure']]);
    expect(link.groups?.map((g) => g.id)).toEqual(['zine-toolkit', 'new-kin-classes']);
  });
});

describe('a freshly attached supplement allows nothing (sp-3)', () => {
  // Purpose: attaching stores no allowed key; creation offers none of the zine's kin-classes and Add foe none of its creatures.
  it('offers only the setting’s own until the GM allows something', async () => {
    expect(Object.keys((await zineLink()).optionChoices).filter(isAllowedKey)).toEqual([]);
    expect(offered(await loaded())).toEqual({ foes: ['marsh-hound'], items: [], classes: ['bog-mage'] });
  });

  // Purpose: what is not allowed stays in the setting, marked off with its reserved key, so a character who has it still reads it.
  it('keeps the entries, marked', async () => {
    const setting = await loaded();
    expect(setting.all.find((e) => e.packEntryId === 'bog-lurker')).toMatchObject({ optionOff: '$part:mire-beasts' });
    expect(setting.all.find((e) => e.packEntryId === 'ash-kin-warden')).toMatchObject({ optionOff: '$pick:ash-kin-warden' });
    // No "Off: …" words: a carried line keeps reading as it did (the screens' words are C05's and C07's).
    expect(setting.all.find((e) => e.packEntryId === 'bog-lurker')?.offLabel).toBeUndefined();
  });
});

describe('allowing a toolkit part (sp-12)', () => {
  // Purpose: allowing the article brings its creature to Add foe and its item to Add item and the shop; Undo takes them away.
  it('brings its things in, and Undo takes them out', async () => {
    const before = await save(withPartAllowed((await zineLink()).optionChoices, await part('mire-beasts'), true, zineEntries()));
    expect(offered(await loaded())).toMatchObject({ foes: ['bog-lurker', 'marsh-hound'].sort(), items: ['lurker-musk'] });
    await save(before);
    expect(offered(await loaded())).toMatchObject({ foes: ['marsh-hound'], items: [] });
  });

  // Purpose: switching it off writes "off", so "switched off" reads apart from "never stored".
  it('stores off as off', async () => {
    const on = withPartAllowed({}, { id: 'mire-beasts', name: 'Beasts', kind: 'toolkit' }, true, []);
    expect(withPartAllowed(on, { id: 'mire-beasts', name: 'Beasts', kind: 'toolkit' }, false, [])).toEqual({ '$part:mire-beasts': 'off' });
  });
});

describe('allowing an adventure (sp-4)', () => {
  // Purpose: allowing the adventure turns its own rule on in the same change; switching it off keeps the stored choice
  // and the campaign reads the rule at its default while the adventure is off.
  it('turns its own rules on with it, and off keeps their choices, not in force', async () => {
    const chapel = await part('drowned-chapel');
    const allowed = withPartAllowed((await zineLink()).optionChoices, chapel, true, zineEntries());
    expect(allowed).toMatchObject({ '$part:drowned-chapel': 'on', 'chapel-tide': 'on', 'reed-dice': 'off' });
    await save(allowed);
    expect(choicesInPlay(await loaded())['chapel-tide']).toBe('on');

    await save(withPartAllowed((await zineLink()).optionChoices, chapel, false, zineEntries()));
    expect((await zineLink()).optionChoices).toMatchObject({ '$part:drowned-chapel': 'off', 'chapel-tide': 'on' });
    expect(choicesInPlay(await loaded())['chapel-tide']).toBe('off');
  });

  // Purpose: an adventure allowed again brings back what the GM chose before (#446; 60-4): the rule the GM switched off
  // stays off, and the one left on is on again; allowed for the first time, with the book's defaults stored by the attach
  // step, all its rules are on.
  it('brings back the GM’s earlier choices when it is allowed again', async () => {
    const chapel = await part('drowned-chapel');
    const tide = zineEntries().find((e) => e.packEntryId === 'chapel-tide')!;
    const entries = [...zineEntries(), { ...tide, packEntryId: 'chapel-bells', data: { ...tide.data, id: 'chapel-bells' } }];
    const first = withPartAllowed({ 'chapel-tide': 'off', 'chapel-bells': 'off' }, chapel, true, entries);
    expect(first).toMatchObject({ 'chapel-tide': 'on', 'chapel-bells': 'on' });
    const off = withPartAllowed({ ...first, 'chapel-tide': 'off' }, chapel, false, entries);
    expect(withPartAllowed(off, chapel, true, entries)).toEqual({ '$part:drowned-chapel': 'on', 'chapel-tide': 'off', 'chapel-bells': 'on' });
  });

  // Purpose: a rule that an update of the pack added while the adventure was off has no earlier choice, so it starts on; one
  // the update renamed keeps the choice stored under its old id; a stored choice the rule no longer has does not count.
  it('starts a rule with no earlier choice on, and reads a renamed one', async () => {
    const chapel = await part('drowned-chapel');
    const tide = zineEntries().find((e) => e.packEntryId === 'chapel-tide')!;
    const off = { '$part:drowned-chapel': 'off' };
    expect(withPartAllowed(off, chapel, true, [tide])).toMatchObject({ 'chapel-tide': 'on' });
    expect(withPartAllowed({ ...off, 'chapel-tide': 'half' }, chapel, true, [tide])).toMatchObject({ 'chapel-tide': 'on' });
    const renamed = { ...tide, packEntryId: 'rising-tide', data: { ...tide.data, id: 'rising-tide', replaces: ['chapel-tide'] } };
    expect(withPartAllowed({ ...off, 'chapel-tide': 'off' }, chapel, true, [renamed])).toEqual({ '$part:drowned-chapel': 'on', 'chapel-tide': 'off' });
  });
});

describe('two packs with one entry, neither allowed (sp-8; #452)', () => {
  // Purpose: with the same creature in an article of two supplements, neither allowed, the campaign has it nowhere, and the
  // one copy kept is the pack's on top, marked with its own article; allowing the article of the pack below brings in that
  // pack's copy, not the one on top.
  it('offers neither, and keeps the copy of the pack on top', () => {
    const pack = (packId: string, priority: number, optionChoices: Record<string, string>) =>
      ({ id: `link-${packId}`, packId, name: packId, shortName: packId, kind: 'homebrew', optionChoices, overrides: {}, priority, parts: [{ id: `${packId}-beasts`, name: 'Beasts', kind: 'toolkit' }] }) as unknown as CampaignPack;
    const lurker = (packId: string) => ({ kind: 'statBlock', packEntryId: 'bog-lurker', name: `Bog lurker of ${packId}`, packId, data: { id: 'bog-lurker', part: `${packId}-beasts` } }) as unknown as CampaignEntry;
    const entries = [lurker('reed'), lurker('moss')];
    const neither = settingInPlay([pack('reed', 1, {}), pack('moss', 2, {})], entries, null);
    const kept = neither.all.filter((e) => e.packEntryId === 'bog-lurker');
    expect(kept.map((e) => [e.packId, e.optionOff, e.alsoIn])).toEqual([['moss', '$part:moss-beasts', ['reed']]]);
    expect(entriesInPlay(neither.all)).toEqual([]);

    const below = settingInPlay([pack('reed', 1, { '$part:reed-beasts': 'on' }), pack('moss', 2, {})], entries, null);
    expect(entriesInPlay(below.all).map((e) => e.packId)).toEqual(['reed']);
  });
});

describe('a pick-many list (sp-11)', () => {
  // Purpose: allowing three kin-classes offers exactly those three in creation, beside the setting's own class.
  it('offers exactly the allowed members', async () => {
    await save(withPicks((await zineLink()).optionChoices, ['ash-kin-warden', 'reed-kin-singer', 'moss-kin-tracker'], true));
    expect(offered(await loaded()).classes).toEqual(['ash-kin-warden', 'bog-mage', 'moss-kin-tracker', 'reed-kin-singer']);
    await save(withPicks((await zineLink()).optionChoices, KIN_CLASSES, false));
    expect(offered(await loaded()).classes).toEqual(['bog-mage']);
  });
});

describe('a switch-off, read from its logged event (56-4)', () => {
  // Purpose: the date a piece was switched off, and its list, come from the rules.setOptions line that switched it off.
  it('reads the date and the list', async () => {
    await save(withPicks((await zineLink()).optionChoices, ['ash-kin-warden'], true));
    await save(withPicks((await zineLink()).optionChoices, ['ash-kin-warden'], false));
    const log = (await loadCommandLog(world.db, campaignId, 'rules.setOptions'))!;
    const off = log.filter((e) => e.targetId === linkId).at(-1)!;
    expect(switchedOffAt(log, linkId, pickKey('ash-kin-warden'), await zineLink())).toEqual({ at: off.createdAt });
    const link = await zineLink();
    expect(listOf(pickKey('ash-kin-warden'), link, zineEntries())).toBe('New kin-classes');
    expect(listOf(partKey('mire-beasts'), link, zineEntries())).toBe('Mire toolkit');
    expect(listOf(partKey('drowned-chapel'), link, zineEntries())).toBeNull();
  });

  // Purpose: a piece switched back on, or never switched off, has no switch-off date.
  it('says none while the piece is on, or never was', async () => {
    await save(withPicks((await zineLink()).optionChoices, ['ash-kin-warden'], true));
    await save(withPicks((await zineLink()).optionChoices, ['ash-kin-warden'], false));
    await save(withPicks((await zineLink()).optionChoices, ['ash-kin-warden'], true));
    const log = (await loadCommandLog(world.db, campaignId, 'rules.setOptions'))!;
    expect(switchedOffAt(log, linkId, pickKey('ash-kin-warden'), await zineLink())).toBeNull();
    expect(switchedOffAt(log, linkId, pickKey('salt-kin-diver'), await zineLink())).toBeNull();
  });
});

describe('the allowed state survives a rule change', () => {
  // Purpose: changing an ordinary rule through the built plan (changesWith, as the Rules tab and Reset do) keeps the
  // reserved keys in the choices it saves, so a rule change never switches a part or a member off.
  it('keeps $part and $pick keys through changesWith', async () => {
    const stored = withPicks(withPartAllowed((await zineLink()).optionChoices, await part('mire-beasts'), true, zineEntries()), ['ash-kin-warden'], true);
    const source = { packId: zinePackId, name: 'Reed Zine', shortName: 'Reed Zine', kind: 'setting' as const, rules: readOptions(zineEntries().filter((e) => e.kind === 'option').map((e) => ({ ...e, kind: 'option' as const, name: e.packEntryId }))), choices: stored };
    const [change] = changesWith([source], { [zinePackId]: { ...stored, 'reed-dice': 'on' } });
    expect(change?.next).toMatchObject({ 'reed-dice': 'on', '$part:mire-beasts': 'on', '$pick:ash-kin-warden': 'on' });
  });
});

describe('a patch in a part not allowed (sp-8)', () => {
  // Purpose: a patch the toolkit article holds applies nowhere until the article is allowed, whatever its choice.
  it('applies only once its part is allowed', async () => {
    world.tables.library_entries.push({
      id: 'zine-hound-gone',
      pack_id: zinePackId,
      kind: 'patch',
      pack_entry_id: 'hound-gone',
      name: 'Hounds leave the mire',
      data: { id: 'hound-gone', part: 'mire-beasts', byOption: 'reed-dice=off', match: { kind: 'statBlock', ids: ['marsh-hound'] }, option: null },
    });
    expect(offered(await loaded()).foes).toEqual(['marsh-hound']);
    await save(withPartAllowed((await zineLink()).optionChoices, await part('mire-beasts'), true, zineEntries()));
    expect(offered(await loaded()).foes).toEqual(['bog-lurker']);
  });
});

describe('a supplement’s copy kept out never wins the stack (sp-8)', () => {
  // Purpose: when an unallowed part holds an entry another attached pack has too, the other pack's copy is the one in play.
  it('lets the other pack’s copy win while the part is off', async () => {
    world.tables.library_entries.push({ id: 'pack-fen-lurker', pack_id: 'pack-fen', kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Bog lurker (Fen)', data: { id: 'bog-lurker', name: 'Bog lurker (Fen)' } });
    const lurker = (await loaded()).all.find((e) => e.kind === 'statBlock' && e.packEntryId === 'bog-lurker')!;
    expect(lurker.packId).toBe('pack-fen');
    expect(lurker.optionOff).toBeUndefined();
  });
});

describe('a part new in an Update (#574; lb-12)', () => {
  // Purpose: after an Update adds "Bog bestiary", a setting's toolkit marked startsOn, the campaign already using the
  // pack reads it as allowed, as at set-up (lb-12); a new toolkit with no startsOn arrives off (sp-3); and the creature
  // in the new part is offered at once (story 37).
  it('allows a new startsOn toolkit and leaves a new plain one off', async () => {
    // Version 2 brings the two parts and a creature in each.
    const moor = (version: string, added: Record<string, unknown>[], creatures: Record<string, unknown>[]) =>
      readPackJson(JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Moor Rules', version, kind: 'setting', id: 'moor-rules' },
        parts: [{ id: 'moor-rules', name: 'Moor rules', kind: 'rules' }, { id: 'moor-advice', name: 'Moor advice', kind: 'toolkit', startsOn: true }, ...added],
        statBlocks: [{ id: 'moor-hound', name: 'Moor hound', part: 'moor-advice' }, ...creatures],
      }));
    const v1 = moor('1', [], []);
    const v2 = moor(
      '2',
      [{ id: 'bog-bestiary', name: 'Bog bestiary', kind: 'toolkit', startsOn: true }, { id: 'moor-quarrels', name: 'Moor quarrels', kind: 'toolkit' }],
      [{ id: 'peat-lurker', name: 'Peat lurker', part: 'bog-bestiary' }, { id: 'feud-ghost', name: 'Feud ghost', part: 'moor-quarrels' }],
    );
    if (!v1.ok || !v2.ok) throw new Error('the Moor packs did not read');
    const imported = await run(importPack, { pack: v1.pack });
    if (!imported.ok) throw new Error(imported.message);
    const attached = await run(attachPack, { campaignId, packId: imported.value });
    if (!attached.ok) throw new Error(attached.message);

    const updated = await updateWithUndo(registry, world.db, user, { id: imported.value, ownerUserId: gm }, v2.pack);
    expect(updated.ok).toBe(true);
    const link = (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === attached.value.id)!;
    expect(link.parts?.map((p) => p.id)).toEqual(['moor-rules', 'moor-advice', 'bog-bestiary', 'moor-quarrels']);
    expect(allowedParts(link).sort()).toEqual(['bog-bestiary', 'moor-advice']);
    const foes = offered(await loaded()).foes;
    expect(foes).toContain('peat-lurker');
    expect(foes).not.toContain('feud-ghost');
  });

  // Purpose: a part the GM switched off before the Update stays off after it, beside a new startsOn part that is
  // allowed; nothing stored on the link moves.
  it('keeps a part stored "off" off', async () => {
    const moor = (version: string, added: Record<string, unknown>[]) =>
      readPackJson(JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Moor Rules', version, kind: 'setting', id: 'moor-rules' },
        parts: [{ id: 'moor-rules', name: 'Moor rules', kind: 'rules' }, { id: 'moor-advice', name: 'Moor advice', kind: 'toolkit', startsOn: true }, ...added],
        statBlocks: [{ id: 'moor-hound', name: 'Moor hound', part: 'moor-advice' }],
      }));
    const v1 = moor('1', []);
    const v2 = moor('2', [{ id: 'bog-bestiary', name: 'Bog bestiary', kind: 'toolkit', startsOn: true }]);
    if (!v1.ok || !v2.ok) throw new Error('the Moor packs did not read');
    const imported = await run(importPack, { pack: v1.pack });
    if (!imported.ok) throw new Error(imported.message);
    const attached = await run(attachPack, { campaignId, packId: imported.value });
    if (!attached.ok) throw new Error(attached.message);
    const stored = { [partKey('moor-advice')]: 'off' };
    const saved = await run(setPackOptions, { campaignId, campaignPackId: attached.value.id, optionChoices: stored });
    if (!saved.ok) throw new Error(saved.message);

    const updated = await updateWithUndo(registry, world.db, user, { id: imported.value, ownerUserId: gm }, v2.pack);
    expect(updated.ok).toBe(true);
    const link = (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === attached.value.id)!;
    expect(allowedParts(link)).toEqual(['bog-bestiary']);
    expect(link.optionChoices).toEqual(stored);
  });

  // Purpose: Undo of the Update leaves each part's state as it was: the new part is gone, and the part switched off
  // before is still off.
  it('Undo of the Update leaves each part as it was', async () => {
    const moor = (version: string, added: Record<string, unknown>[]) =>
      readPackJson(JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Moor Rules', version, kind: 'setting', id: 'moor-rules' },
        parts: [{ id: 'moor-rules', name: 'Moor rules', kind: 'rules' }, { id: 'moor-advice', name: 'Moor advice', kind: 'toolkit', startsOn: true }, { id: 'moor-lore', name: 'Moor lore', kind: 'toolkit', startsOn: true }, ...added],
        statBlocks: [{ id: 'moor-hound', name: 'Moor hound', part: 'moor-advice' }],
      }));
    const v1 = moor('1', []);
    const v2 = moor('2', [{ id: 'bog-bestiary', name: 'Bog bestiary', kind: 'toolkit', startsOn: true }]);
    if (!v1.ok || !v2.ok) throw new Error('the Moor packs did not read');
    const imported = await run(importPack, { pack: v1.pack });
    if (!imported.ok) throw new Error(imported.message);
    const attached = await run(attachPack, { campaignId, packId: imported.value });
    if (!attached.ok) throw new Error(attached.message);
    const saved = await run(setPackOptions, { campaignId, campaignPackId: attached.value.id, optionChoices: { [partKey('moor-advice')]: 'off' } });
    if (!saved.ok) throw new Error(saved.message);
    const read = async () => (await loadCampaignPacks(world.db, campaignId))!.find((p) => p.id === attached.value.id)!;
    const before = await read();

    const updated = await updateWithUndo(registry, world.db, user, { id: imported.value, ownerUserId: gm }, v2.pack);
    if (!updated.ok) throw new Error(updated.message);
    expect(allowedParts(await read()).sort()).toEqual(['bog-bestiary', 'moor-lore']);
    let undone: { ok: boolean } | null = null;
    await updated.value({ isBusy: () => false, setBusy: () => undefined, onDone: (result) => (undone = result) });
    expect(undone).toEqual(expect.objectContaining({ ok: true }));
    const after = await read();
    expect(after.parts?.map((p) => p.id)).toEqual(['moor-rules', 'moor-advice', 'moor-lore']);
    expect(allowedParts(after)).toEqual(['moor-lore']);
    expect(after.optionChoices).toEqual(before.optionChoices);
  });

  // Purpose: a campaign opened before an Update made from the Rules library reads the new part when the GM comes back
  // to it: the setting rules kept for the campaign on this device are read again, so "Bog bestiary" is allowed and its
  // creature offered at once (the fault filed in #574); after the Update's Undo they are read again too.
  it("a campaign's kept setting rules read the new part after an Update made from the library", async () => {
    // Version 2 brings the two parts and a creature in each.
    const moor = (version: string, added: Record<string, unknown>[], creatures: Record<string, unknown>[]) =>
      readPackJson(JSON.stringify({
        format: 'tabletop-pack',
        formatVersion: 2,
        meta: { name: 'Moor Rules', version, kind: 'setting', id: 'moor-rules' },
        parts: [{ id: 'moor-rules', name: 'Moor rules', kind: 'rules' }, { id: 'moor-advice', name: 'Moor advice', kind: 'toolkit', startsOn: true }, ...added],
        statBlocks: [{ id: 'moor-hound', name: 'Moor hound', part: 'moor-advice' }, ...creatures],
      }));
    const v1 = moor('1', [], []);
    const v2 = moor(
      '2',
      [{ id: 'bog-bestiary', name: 'Bog bestiary', kind: 'toolkit', startsOn: true }, { id: 'moor-quarrels', name: 'Moor quarrels', kind: 'toolkit' }],
      [{ id: 'peat-lurker', name: 'Peat lurker', part: 'bog-bestiary' }, { id: 'feud-ghost', name: 'Feud ghost', part: 'moor-quarrels' }],
    );
    if (!v1.ok || !v2.ok) throw new Error('the Moor packs did not read');
    const imported = await run(importPack, { pack: v1.pack });
    if (!imported.ok) throw new Error(imported.message);
    const attached = await run(attachPack, { campaignId, packId: imported.value });
    if (!attached.ok) throw new Error(attached.message);
    // The campaign was open before: its setting rules are kept on this device.
    const opened = await loaded();
    expect(offered(opened).foes).not.toContain('peat-lurker');

    // The Update, from the Rules library; the campaign's screens then read the setting rules as they do on return.
    const updated = await updateWithUndo(registry, world.db, user, { id: imported.value, ownerUserId: gm }, v2.pack);
    if (!updated.ok) throw new Error(updated.message);
    const back = (await loadCampaignSetting(world.db, gm, campaignId))!;
    const link = back.packs.find((p) => p.packId === imported.value)!;
    expect(allowedParts(link).sort()).toEqual(['bog-bestiary', 'moor-advice']);
    expect(offered(back).foes).toContain('peat-lurker');
    expect(offered(back).foes).not.toContain('feud-ghost');

    let undone: { ok: boolean } | null = null;
    await updated.value({ isBusy: () => false, setBusy: () => undefined, onDone: (result) => (undone = result) });
    expect(undone).toEqual(expect.objectContaining({ ok: true }));
    const afterUndo = (await loadCampaignSetting(world.db, gm, campaignId))!;
    expect(afterUndo.packs.find((p) => p.packId === imported.value)!.parts?.map((p) => p.id)).toEqual(['moor-rules', 'moor-advice']);
    expect(offered(afterUndo).foes).not.toContain('peat-lurker');
  });
});

describe("set-up's Reset to the books' defaults (sitting C of #459)", () => {
  // Purpose: Reset on set-up puts every rule back at its default and leaves every toolkit, article and pick list as the
  // GM set it, as the Rules tab's Reset does; a choice kept for a hidden follow-up goes with the rules.
  it('touches rules only', () => {
    const now = { 'long-road': 'on', carrying: 'detailed', [partKey('advice')]: 'off', [partKey('barrow-article')]: 'on', [pickKey('ash-kin')]: 'on', '$kept:human-knack': 'on' };
    expect(withRulesAtDefaults(now, { 'long-road': 'off', carrying: 'light', 'human-knack': 'off' })).toEqual({
      'long-road': 'off',
      carrying: 'light',
      'human-knack': 'off',
      [partKey('advice')]: 'off',
      [partKey('barrow-article')]: 'on',
      [pickKey('ash-kin')]: 'on',
    });
  });
});
