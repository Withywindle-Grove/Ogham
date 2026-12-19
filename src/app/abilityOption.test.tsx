// @vitest-environment jsdom
// An ability an optional rule replaces (plf-11, ticket #254; docs/specs/player-feedback.md, piece D, seam 1). On the
// invented fixture pack scripts/fixtures/m5b-creation.fixture.json ("Fen sample"), given here an invented option, "Lamp
// skills", whose "on" choice turns the Lantern Warden's old lamp abilities into skills: so each of them carries
// `"option": "fen-lamp-skills=off"`. Every name is invented. Purposes:
//   With the rule on, an ability gated "=off" is on no list: the class's, the kindred's and a trait-list entry's
//   abilities as the campaign reads them, and the class's and kindred's entry pop-ups (creation's); with the rule off
//   it is back on each, its `option` kept (it still groups under "From options"). The rules browser keeps the book.
//   An ability with no `option` shows either way.
//   On the screens, with the rule on, the gated ability is on none of the full sheet's Abilities and Traits, the Player
//   tab's list and its pinned list; pinned and with a use spent beforehand, it leaves no box, and Move up and Move down
//   step over it. With the rule off again it is back, pinned in its place, the use still spent.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { traitsOf } from '../modules/characters/bonuses.ts';
import { classEntry, raceEntry } from '../modules/characters/listEntries.ts';
import { traitListsOf } from '../modules/characters/traitLists.ts';
import type { CampaignPack } from '../modules/library/campaignPacks.ts';
import { readPackJson } from '../modules/library/packFile.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { settingInPlay } from '../modules/library/settingInPlay.ts';
import { traitListCopy } from './homebrewAdds.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Row = Record<string, unknown>;
const OFF = 'fen-lamp-skills=off';
const lampSkills = {
  id: 'fen-lamp-skills',
  name: 'Lamp skills',
  default: 'off',
  changeLater: 'allow',
  choices: [
    { id: 'off', name: 'Off', notes: 'The Lantern Warden keeps the old lamp abilities.' },
    { id: 'on', name: 'On', notes: 'The old lamp abilities are skills instead.' },
  ],
  notes: 'Whether the Lantern Warden’s lamp abilities are skills (invented, for plf-11).',
};

/** The fixture pack with the option and the gated abilities: the class's, the kindred's and a trait-list entry's. */
function lampPack(): Record<string, Row[]> {
  const pack = JSON.parse(fixture) as Record<string, Row[]>;
  pack.options = [...(pack.options ?? []), lampSkills];
  const warden = pack.classes!.find((c) => c.id === 'lantern-warden')!;
  warden.abilities = [
    ...(warden.abilities as Row[]),
    { name: 'Old lamp rite', note: 'Lights a lamp with a word.', uses: { count: 2, per: 'day' }, option: OFF },
    { name: 'Lamp lore', note: 'Knows every lamp of the causeway.', option: OFF },
  ];
  const bogFolk = pack.races!.find((r) => r.id === 'bog-folk')!;
  bogFolk.abilities = [...(bogFolk.abilities as Row[]), { name: 'Reed whistle', note: 'Calls a lamp-bearer from afar.', onlyWithOption: OFF }];
  pack.traitLists = [
    {
      id: 'heron-signs',
      name: 'Heron signs',
      entries: [
        {
          id: 'grey-heron',
          name: 'Grey heron',
          abilities: [
            { name: "Heron's patience", note: 'Waits without tiring.' },
            { name: 'Heron lamp', note: 'A lamp the heron carries.', uses: { count: 1, per: 'day' }, option: OFF },
          ],
        },
      ],
    },
  ];
  return pack;
}

describe('an ability gated by its option, as the campaign reads it (plf-11)', () => {
  const read = readPackJson(JSON.stringify(lampPack()));
  if (!read.ok) throw new Error(read.message);
  const entries = read.pack.entries.map((e) => ({ ...e, packId: 'fen' }));
  const link = (choice: 'on' | 'off'): CampaignPack => ({ id: 'link-1', campaignId: 'c-1', packId: 'fen', name: 'Fen sample', shortName: 'Fen', version: '0.1', kind: 'setting', optionChoices: { 'fen-lamp-skills': choice }, priority: 1, overrides: {}, campaignHomebrew: false });
  const names = (data: Row | undefined) => ((data?.abilities ?? []) as Row[]).map((a) => a.name);
  const lists = (choice: 'on' | 'off') => {
    const setting = settingInPlay([link(choice)], entries, {});
    const of = (kind: string, id: string) => setting.all.find((e) => e.kind === kind && e.packEntryId === id);
    const ctx = { all: setting.all, rulesSets: setting.rulesSets, packName: () => 'Fen', scores: {}, label: (key: string) => key, raceRef: 'bog-folk', classRef: 'lantern-warden' };
    const popUp = (entry: { headings: readonly unknown[] } | null) => JSON.stringify(entry?.headings ?? []);
    return {
      klass: names(of('class', 'lantern-warden')?.data),
      race: names(of('race', 'bog-folk')?.data),
      powers: (traitListsOf(setting.all)[0]?.entries[0]?.abilities ?? []).map((a) => a.name),
      classPopUp: popUp(classEntry(ctx, 'lantern-warden')),
      racePopUp: popUp(raceEntry(ctx, 'bog-folk')),
      sheetTraits: traitsOf(of('race', 'bog-folk')!.data, of('class', 'lantern-warden')!.data),
    };
  };

  // Purpose: with the rule on, an ability gated "=off" is on none of the lists the campaign reads; one with no option stays.
  it('leaves the gated ability off every list while the rule is on', () => {
    const on = lists('on');
    expect(on.klass).toEqual(['Steady flame', 'Oath of light']);
    expect(on.race).toEqual(['Second wind', 'Small']);
    expect(on.powers).toEqual(["Heron's patience"]);
    for (const words of [on.classPopUp, on.racePopUp]) for (const name of ['Old lamp rite', 'Lamp lore', 'Reed whistle']) expect(words).not.toContain(name);
    expect(on.classPopUp).toContain('Steady flame');
    expect(on.sheetTraits.map((t) => t.name)).toEqual(['Second wind', 'Small', 'Steady flame', 'Oath of light']);
  });

  // Purpose: with the rule off, every gated ability is back on each list, in its place, and still groups under "From options".
  it('brings it back, in its place, with the rule off', () => {
    const off = lists('off');
    expect(off.klass).toEqual(['Steady flame', 'Oath of light', 'Old lamp rite', 'Lamp lore']);
    expect(off.race).toEqual(['Second wind', 'Small', 'Reed whistle']);
    expect(off.powers).toEqual(["Heron's patience", 'Heron lamp']);
    expect(off.classPopUp).toContain('Old lamp rite');
    expect(off.racePopUp).toContain('Reed whistle');
    expect(off.sheetTraits.filter((t) => t.fromOption).map((t) => t.name)).toEqual(['Reed whistle', 'Old lamp rite', 'Lamp lore']);
  });
});

describe('a typed trait added to homebrew while a power is hidden (plf-11; hard rule 4)', () => {
  // Purpose: with the rule on, so the trait list's "Heron lamp" is hidden, the GM adds a player's typed trait to that
  // list's homebrew copy; with the rule turned off again, the power is back on the list, beside the typed trait.
  it('keeps the hidden power in the homebrew copy of its list', () => {
    const read = readPackJson(JSON.stringify(lampPack()));
    if (!read.ok) throw new Error(read.message);
    const entries = read.pack.entries.map((e) => ({ ...e, packId: 'fen' }));
    const fen = (choice: 'on' | 'off'): CampaignPack => ({ id: 'link-1', campaignId: 'c-1', packId: 'fen', name: 'Fen sample', shortName: 'Fen', version: '0.1', kind: 'setting', optionChoices: { 'fen-lamp-skills': choice }, priority: 1, overrides: {}, campaignHomebrew: false });
    const homebrew: CampaignPack = { id: 'link-hb', campaignId: 'c-1', packId: 'hb', name: 'The Ash Barrows homebrew', shortName: 'Homebrew', version: '1', kind: 'homebrew', optionChoices: {}, priority: 2, overrides: {}, campaignHomebrew: true };
    const copy = traitListCopy(settingInPlay([fen('on')], entries, {}), { listId: 'heron-signs', name: 'Marsh heron', note: '' });
    if (!copy) throw new Error('No copy of the list.');
    const after = settingInPlay([homebrew, fen('off')], [...entries, { kind: 'traitList', packEntryId: 'heron-signs', name: 'Heron signs', data: copy, packId: 'hb' }], {});
    const [list] = traitListsOf(after.all);
    expect(list?.entries.map((e) => e.name)).toEqual(['Grey heron', 'Marsh heron']);
    expect(list?.entries[0]?.abilities?.map((a) => a.name)).toEqual(["Heron's patience", 'Heron lamp']);
  });
});

/** The fixture on a campaign with the rule as given; Wren, a bog folk Lantern Warden with a heron sign, for Sam. */
function lampWorld(choice: 'on' | 'off') {
  const pack = lampPack();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Row) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  const lists: [string, string][] = [['rulesSets', 'rulesSet'], ['options', 'option'], ['races', 'race'], ['classes', 'class'], ['hooks', 'hook'], ['items', 'item'], ['traitLists', 'traitList'], ['fieldTemplates', 'fieldTemplate']];
  for (const [list, kind] of lists) for (const data of pack[list] ?? []) entry(kind, data);
  entry('xpTable', { id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: { 'fen-lamp-skills': choice }, overrides: {}, priority: 1 });
  type Field = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; from?: string };
  const layout = (pack.fieldTemplates![0]!.fields as Field[]).filter((f) => f.key !== 'omen' && f.key !== 'hp' && !f.from);
  const field = (f: Field, order: number) =>
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type: f.type === 'list' && !f.choices?.length && !f.from ? 'text' : f.type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: false, from_list: f.from ?? null, created_at: '2026-10-18T12:00:00Z' });
  layout.forEach(field);
  field({ key: 'sign', label: 'Heron sign', type: 'list', group: 'Identity', from: 'heron-signs' }, layout.length);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === wren)!, {
    level: 1,
    hp_current: 6,
    hp_max: 9,
    race_ref: 'bog-folk',
    fields: { MUS: 13, NIM: 12, GRT: 11, WIT: 14, LORE: 9, CHARM: 10, sign: 'grey-heron' },
    classes: [{ classRef: 'lantern-warden', level: 1, xp: 120 }],
  });
  // Pinned and used before the rule came on: Old lamp rite first, then Steady flame and Lamp lore; one use of the rite spent.
  world.tables.character_play.push({
    actor_id: wren,
    campaign_id: campaign,
    prepared: [],
    pins: [
      { kind: 'trait', key: 'Old lamp rite' },
      { kind: 'trait', key: 'Steady flame' },
      { kind: 'trait', key: 'Lamp lore' },
      { kind: 'trait', key: 'Heron lamp' },
    ],
    uses_spent: { 'Old lamp rite': 1, 'Heron lamp': 1 },
    ac_override: null,
    form_id: null,
    version: 1,
  });
  world.addMember(campaign, sam, 'player', wren);
  world.signInAs(sam);
  return { wren };
}

async function openPlayerTab() {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('region', { name: 'Vitals' });
  return user;
}

const GATED = ['Old lamp rite', 'Lamp lore', 'Reed whistle', 'Heron lamp'];
/** The names in the Player tab's pinned list, one per box, in order. */
// The name alone: the title also holds ", pinned" and, after the embers, the uses heard ("…, 1 of 1 left"; lsc-6).
const boxNames = () => [...document.querySelectorAll('.pinned-box')].map((b) => b.querySelector('.list-row__title')?.textContent?.replace(/, pinned[\s\S]*$/, ''));

describe('an ability gated by its option, on the screens (plf-11)', () => {
  // Purpose: with the rule on, the gated abilities are on none of the Player tab's list, its pinned list, and the full
  // sheet's Abilities and Traits; the pinned one leaves no box, and Move up and Move down step over it.
  it('is on no list with the rule on, and its pin leaves no box', async () => {
    lampWorld('on');
    const user = await openPlayerTab();
    const list = await screen.findByRole('region', { name: 'Abilities and traits' });
    await waitFor(() => expect(boxNames()).toEqual(['Steady flame']));
    for (const name of GATED) expect(within(list).queryByText(name)).toBeNull();
    // Steady flame is the only pinned one shown: its pop-up has no Move up or Move down (no hidden one to step to).
    await user.click(within(list).getByRole('button', { name: /^Steady flame/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Steady flame' }));
    expect(sheet.queryByRole('group', { name: 'Order in At hand' })).toBeNull();
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await openFullSheetFromMenu(user);
    const abilities = await screen.findByRole('region', { name: 'Abilities' });
    expect(within(abilities).getByText("Heron's patience")).toBeTruthy();
    const traits = screen.queryByRole('region', { name: 'Traits' });
    for (const name of GATED) {
      expect(within(abilities).queryByText(name)).toBeNull();
      if (traits) expect(within(traits).queryByText(name)).toBeNull();
    }
  });

  // Purpose: with the rule off again, each is back, pinned in its place, the use spent before still spent.
  it('is back in its place, the use still spent, with the rule off again', async () => {
    const { wren } = lampWorld('on');
    world.tables.campaign_packs[0]!.option_choices = { 'fen-lamp-skills': 'off' };
    forgetCampaignSetting();
    await openPlayerTab();
    await screen.findByRole('region', { name: 'Abilities and traits' });
    await waitFor(() => expect(boxNames()).toEqual(['Old lamp rite', 'Steady flame', 'Lamp lore', 'Heron lamp']));
    // The uses are embers on screen and words in the row's name (lsc-6).
    const box = (n: number) => document.querySelectorAll('.pinned-box')[n]!.querySelector('.list-row__body')!.getAttribute('aria-label');
    expect(box(0)).toContain('1 of 2 left');
    expect(box(3)).toContain('None of 1 left');
    const play = world.tables.character_play.find((p) => p.actor_id === wren)!;
    expect(play.uses_spent).toEqual({ 'Old lamp rite': 1, 'Heron lamp': 1 });
  });
});
