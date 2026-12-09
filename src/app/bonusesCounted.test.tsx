// @vitest-environment jsdom
// Bonuses counted in the figures (pp-14 less the Counts line, pp-23; ticket #626, PP8a; frames 64-A1, A2, A4 and A5 of
// december/64, approved 2026-12-05). Seam 2: the figures read over the setting, and the full sheet rendered over them.
// Purposes, in plain words:
//   1. A picked trait-list entry's `acBonus` counts into the armour class, with its own Breakdown row named by the
//      entry, after the kindred's and the class's.
//   2. A trait's `acBonus` with a `when` the app holds at times is a row of today's words, not added in, and gives the
//      Armour class tile its at-times line ("16 in the dark").
//   3. A trait's `saveBonus` counts in the one save counting, beside the kindred's: one that always holds is a counted
//      row named by the trait; one with a condition holds at times, summed with the kindred's for the same condition.
//   4. The kindred's and a picked trait's `xpBonus` add to the Experience bonus, each with its own Breakdown row named
//      by its source; a character whose class has no prime bonus still shows the bonus.
//   5. An entry picked twice (a list rolled twice) counts once, and a typed one-off counts nothing.
//   6. The chips' labels are unchanged: a kindred trait whose kindred carries a bonus gets no word for it.
// Every name and number is invented (hard rule 2).
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../scripts/fixtures/m5b-creation.fixture.json?raw';
import { forgetFileLinks } from '../core/files.ts';
import { advancementOf } from '../modules/characters/advancement.ts';
import { traitsOf, xpBonusesOf } from '../modules/characters/bonuses.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { acAtTimesLines, saveModifierLines } from '../modules/characters/play.ts';
import { saveWorking } from '../modules/characters/saveWorking.ts';
import { chipLabel, traitGroups } from '../modules/characters/traitChips.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { characterFigures } from './fromSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const resolved = (kind: string, data: Record<string, unknown>): ResolvedEntry =>
  ({ kind, packEntryId: String(data.id), name: String(data.name ?? data.id), data, packId: 'pack-fen' }) as unknown as ResolvedEntry;

// An invented setting: ascending AC 10 unarmoured; saves rolled at or over on a d20; Stone kin always add 1 to AC and
// 10% to experience, and 2 to Doom vs rot; a Lantern Warden adds 1 in the dark. The "Hedge gifts" list, rolled twice:
// Bark hide adds 1 to AC and 1 to every save; Owl eye adds 1 in the dark, 2 to Doom vs rot and 5% to experience.
const rules = { id: 'fen-rules', attack: { unarmouredAC: 10, style: 'ascending' }, rolls: { save: { die: 'd20', pass: 'atOrOver' } } };
const stoneKin = { id: 'stone-kin', name: 'Stone kin', acBonus: 1, xpBonus: 10, saveBonus: { bonus: 2, vs: 'rot', saves: ['D'] } };
const warden = { id: 'lantern-warden', name: 'Lantern Warden', acBonus: { value: 1, when: 'in the dark' } };
const LONG = 'Kin of the Long Halls beneath the Drowned Causeway';
const hedgeGifts = {
  id: 'hedge-gifts',
  name: 'Hedge gifts',
  rolls: 2,
  entries: [
    { id: 'bark-hide', name: 'Bark hide', acBonus: 1, saveBonus: 1 },
    { id: 'owl-eye', name: 'Owl eye', acBonus: { value: 1, when: 'in the dark' }, saveBonus: { bonus: 2, vs: 'rot', saves: ['D'] }, xpBonus: 5, retainerLoyaltyBonus: 1 },
    { id: 'long-halls', name: LONG, acBonus: 2 },
  ],
};
const settingOf = (all: ResolvedEntry[] = [resolved('race', stoneKin), resolved('class', warden), resolved('traitList', hedgeGifts)]) =>
  ({ packs: [], ruleGroups: [], rulesSets: [rules], all }) as unknown as CampaignSetting;
const field = (key: string, extra: Partial<FieldDefinition> = {}): FieldDefinition => ({
  id: `field-${key}`,
  campaignId: 'c',
  key,
  label: key,
  type: 'number',
  choices: [],
  group: 'Combat',
  order: 0,
  showOnCard: false,
  hidden: false,
  fill: null,
  required: false,
  from: null,
  ...extra,
});
const FIELDS = [field('ac', { fill: 'ac' }), field('gift', { type: 'list', from: 'hedge-gifts', group: 'Details' })];
const bram = (gift: string | null) => ({ level: 5, fields: gift === null ? {} : { gift }, creation: { scores: {} }, classRef: 'lantern-warden', raceRef: 'stone-kin' });
const doom = (gift: string | null) => {
  const figures = characterFigures(settingOf(), bram(gift), FIELDS);
  return saveWorking('D', { filled: { 'saves.D': 12 }, rulesSets: [rules], race: figures.race, raceName: 'Stone kin', klass: figures.klass, className: 'Lantern Warden', scores: {}, label: (k) => k, traits: figures.pickedTraits })!;
};

afterEach(cleanup);

describe('a picked trait’s armour class bonus (pp-14)', () => {
  // Purpose 1: Bark hide's +1 counts, a row named by the entry after the kindred's.
  it('counts a trait’s acBonus with its own row named by the trait', () => {
    const worked = characterFigures(settingOf(), bram('bark-hide'), FIELDS).ac([]);
    expect(worked.value).toBe(12);
    expect(worked.lines).toEqual(['Unarmoured: 10', 'Stone kin: +1', 'Lantern Warden: +1 in the dark, counted at the table', 'Bark hide: +1']);
    // Without the pick, the figure is the kindred's alone.
    expect(characterFigures(settingOf(), bram(null), FIELDS).ac([]).value).toBe(11);
  });

  // Purpose 2: Owl eye's "+1 in the dark" is today's at-times row, not added in; with the class's own "in the dark" it
  // is one at-times line, both counted in (ruling 6): 11, "13 in the dark".
  it('holds a trait’s bonus with a when at times: a row not added in, and the tile’s line', () => {
    const worked = characterFigures(settingOf(), bram('owl-eye'), FIELDS).ac([]);
    expect(worked.value).toBe(11);
    expect(worked.lines).toContain('Owl eye: +1 in the dark, counted at the table');
    expect(acAtTimesLines(null, worked)).toEqual([{ number: '13', words: 'in the dark' }]);
  });

  // Purpose 5: an entry picked twice counts once; a typed one-off counts nothing.
  it('counts an entry picked twice once, and a typed one-off not at all', () => {
    expect(characterFigures(settingOf(), bram('bark-hide; bark-hide'), FIELDS).ac([]).value).toBe(12);
    expect(characterFigures(settingOf(), bram('Moss beard — grows overnight'), FIELDS).ac([]).value).toBe(11);
    // Two different entries each count: Bark hide's +1 and the long name's +2.
    const both = characterFigures(settingOf(), bram(`bark-hide; long-halls`), FIELDS).ac([]);
    expect(both.value).toBe(14);
    expect(both.lines).toContain(`${LONG}: +2`);
  });
});

describe('a picked trait’s save bonus, in the one counting (pp-14)', () => {
  // Purpose 3: Bark hide's +1 always holds: a counted row named by the trait, after the kindred's, the figure moved.
  it('counts a trait’s saveBonus that always holds, named by the trait', () => {
    const worked = doom('bark-hide');
    expect(worked.counted).toEqual([{ bonus: 1, from: 'Bark hide', kind: 'trait', more: false, number: 11, held: null }]);
    expect(worked.figure).toBe(11);
    expect(worked.atTimes).toEqual([{ condition: 'rot', short: null, parts: [{ bonus: 2, from: 'Stone kin', kind: 'kindred', more: false }], bonus: 2, number: 9, held: null }]);
  });

  // Purpose 3: Owl eye's "+2 vs rot" joins the kindred's for the same condition: one at-times row, both summed.
  it('sums a trait’s at-times bonus with the kindred’s for the same condition', () => {
    const worked = doom('owl-eye');
    expect(worked.figure).toBe(12);
    expect(worked.atTimes).toHaveLength(1);
    expect(worked.atTimes[0]).toMatchObject({ condition: 'rot', bonus: 4, number: 8 });
    expect(worked.atTimes[0]!.parts.map((p) => [p.from, p.kind])).toEqual([
      ['Stone kin', 'kindred'],
      ['Owl eye', 'trait'],
    ]);
  });

  // Purpose 3: the save's sheet names the trait among its Modifiers, beside the kindred's.
  it('names the trait in the save’s Modifiers words', () => {
    const figures = characterFigures(settingOf(), bram('bark-hide'), FIELDS);
    const lines = saveModifierLines('D', { filled: { 'saves.D': 12 }, rulesSets: [rules], race: figures.race, raceName: 'Stone kin', klass: figures.klass, className: 'Lantern Warden', scores: {}, label: (k) => k, traits: figures.pickedTraits });
    expect(lines).toEqual(['Vs rot: +2 from Stone kin.', 'To the roll: +1 from Bark hide.']);
  });
});

describe('the Experience bonus (pp-23, ⚑ B-3 ruled A)', () => {
  const xpTable = { levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }] };
  const base = { xp: 0, level: 1, xpTable, rulesSets: [], scores: {}, shortName: (k: string) => k, title: '' };

  // Purpose 4: the kindred's and a trait's bonus are added, each a part named by its source; no prime bonus needed.
  it('adds the kindred’s and a trait’s xpBonus, each named by its source', () => {
    const figures = characterFigures(settingOf(), bram('owl-eye'), FIELDS);
    expect(figures.xpBonuses).toEqual([
      { source: 'Stone kin', value: 10 },
      { source: 'Owl eye', value: 5 },
    ]);
    const adv = advancementOf({ ...base, klass: figures.klass, xpBonuses: figures.xpBonuses });
    expect(adv.bonus).toBeNull();
    expect(adv.experience).toEqual({ value: '+15%', parts: [{ source: 'Stone kin', value: '+10%' }, { source: 'Owl eye', value: '+5%' }] });
  });

  // Purpose 4: with neither a prime bonus nor an xpBonus there is no Experience bonus; one of 0 gives no part.
  it('has none without a bonus, and none for a 0', () => {
    expect(advancementOf({ ...base, klass: { name: 'Mudlark' } }).experience).toBeNull();
    expect(xpBonusesOf({ name: 'Moss kin', xpBonus: 0 })).toEqual([]);
    expect(xpBonusesOf({ name: 'Moss kin', xpBonus: 2.5 })).toEqual([]);
  });
});

describe('the chips (pp-14)', () => {
  // Purpose 6: a kindred whose bonus counts adds no word to its traits' chips.
  it('keeps the chip’s label as built', () => {
    const race = { ...stoneKin, abilities: [{ name: 'Stone-sure', note: 'Stands firm.' }] };
    const groups = traitGroups(traitsOf(race, warden), { level: 5, race, klass: warden, raceTitle: 'Kindred', classTitle: 'Class' } as Parameters<typeof traitGroups>[1]);
    expect(groups.flatMap((g) => g.chips.map((c) => chipLabel(c)))).toEqual(['Stone-sure']);
  });
});

// The full sheet: a Stone kin Lantern Warden who picked Owl eye from Hedge gifts; his Experience bonus row reads the
// whole bonus, and its Breakdown names each source; the AC Breakdown names the trait.
let world: FakeWorld;
const pack = JSON.parse(fixture) as Record<string, Record<string, unknown>[]>;
type LayoutField = { key: string; label: string; type: string; group?: string; fill?: string; choices?: string[]; required?: boolean; from?: string };

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => vi.restoreAllMocks());

function fenWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen sample', version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: { shortName: 'Fen sample' } });
  const entry = (kind: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${kind}-${String(data.id)}`, pack_id: 'pack-fen', kind, pack_entry_id: String(data.id), name: String(data.name ?? data.id), data });
  for (const r of pack.rulesSets!) entry('rulesSet', r);
  for (const r of pack.races!) entry('race', r.id === 'bog-folk' ? { ...r, xpBonus: 10 } : r);
  for (const c of pack.classes!) entry('class', c);
  for (const h of pack.hooks!) entry('hook', h);
  for (const t of pack.fieldTemplates!) entry('fieldTemplate', t);
  entry('traitList', hedgeGifts);
  entry('xpTable', { id: 'warden-xp', name: 'Warden XP', levels: [{ level: 1, xp: 0 }, { level: 2, xp: 1500 }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen sample', option_choices: {}, overrides: {}, priority: 1 });
  const fields = (pack.fieldTemplates![0]!.fields as LayoutField[]).filter((f) => f.key !== 'hp' && !f.from);
  fields.forEach((f, order) => {
    const type = f.type === 'list' && !f.choices?.length ? 'text' : f.type;
    world.tables.field_definitions.push({ id: `field-${f.key}`, campaign_id: campaign, applies_to: 'pc', key: f.key, label: f.label, type, choices: f.choices ?? [], field_group: f.group ?? '', sort_order: order, show_on_card: false, hidden: false, fill: f.fill ?? null, required: !!f.required, from_list: null, created_at: '2026-10-18T12:00:00Z' });
  });
  world.tables.field_definitions.push({ id: 'field-gift', campaign_id: campaign, applies_to: 'pc', key: 'gift', label: 'Hedge gift', type: 'list', choices: [], field_group: 'Details', sort_order: fields.length, show_on_card: false, hidden: false, fill: null, required: false, from_list: 'hedge-gifts', created_at: '2026-10-18T12:00:00Z' });
  const reed = world.addCharacter(campaign, 'Reed', { ownerId: me, approval: 'approved' });
  Object.assign(world.tables.actors.find((a) => a.id === reed)!, { level: 1, hp_current: 6, hp_max: 6, race_ref: 'bog-folk', fields: { MUS: 10, NIM: 10, gift: 'bark-hide; owl-eye' }, classes: [{ classRef: 'lantern-warden', level: 1, xp: 0 }] });
  world.addMember(campaign, me, 'player', reed);
  world.signInAs(me);
}

describe('the full sheet (pp-14, pp-23)', () => {
  // Purpose 4 and 1, rendered: the Experience bonus row reads the whole bonus and its Breakdown has a row each for the
  // kindred's and the trait's; the Armour class Breakdown names the trait.
  it('shows the whole Experience bonus with a row a source, and the trait in AC’s Breakdown', async () => {
    fenWorld();
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openFullSheetFromMenu(user);
    const abilities = within(await screen.findByRole('region', { name: 'Abilities' }));
    await user.click(abilities.getByRole('button', { name: /^Experience bonus \+15%/ }));
    const why = within(await screen.findByRole('dialog', { name: 'Experience bonus' }));
    expect(why.getByText(/prime requisite MUS 10 gives \+0%/)).toBeTruthy();
    expect(why.getByText('Bog folk: +10%')).toBeTruthy();
    expect(why.getByText('Owl eye: +5%')).toBeTruthy();
    await user.click(why.getByRole('button', { name: 'Got it' }));
    await user.click(screen.getByRole('button', { name: /^Armour class .*: how it's worked out$/ }));
    const ac = within(await screen.findByRole('dialog', { name: 'Armour class' }));
    expect(ac.getByText('Bark hide: +1')).toBeTruthy();
    expect(ac.getByText('Owl eye: +1 in the dark, counted at the table')).toBeTruthy();
  });
});
