// @vitest-environment jsdom
// A pick a character's level gives is never lost without a word (Francis, 30 Dec 2026: his level 2 fighter had no
// talent): creation asks it whatever the sheet layout says of the field, level up asks it for a renamed class too, and
// To finish lists what is still owed. Invented content only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { finishSteps } from './FinishCreation.tsx';
import { levelUpFor } from './levelUpPickers.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

type User = ReturnType<typeof userEvent.setup>;

const TRICKS = [
  { id: 'long-wick', name: 'Long wick', blurb: 'The lamp burns on.' },
  { id: 'moth-call', name: 'Moth call', blurb: 'Moths come to you.' },
  { id: 'soot-hand', name: 'Soot hand', blurb: 'You leave no mark.' },
];

/**
 * A campaign that starts at `level`, whose pack gives a Lantern Warden a lamp trick at levels 2 and 6 and marks the
 * sheet's field for it `atCreation: false`, as an older pack does. `field`: the campaign has that field. `list`: more on the list.
 */
function lampWorld(level: number, { field = true, list = {} }: { field?: boolean; list?: Record<string, unknown> } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { startLevel: 'fixed', startLevelFixed: level } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] } });
  entry('class', 'lantern-warden', 'Lantern Warden', { progression: Array.from({ length: 9 }, (_, i) => ({ level: i + 1, hitDice: `${i + 1}d8`, saves: {} })) });
  entry('fieldTemplate', 'fen-sheet', 'fen-sheet', { appliesTo: 'pc', fields: [{ key: 'STR', label: 'Strength', type: 'number' }, { key: 'lampTricks', label: 'Tricks', type: 'list', from: 'lamp-tricks', atCreation: false }] });
  entry('traitList', 'lamp-tricks', 'Lamp tricks', { atLevels: [2, 6], forClasses: ['lantern-warden'], entries: TRICKS, ...list });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const row = { campaign_id: campaign, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' };
  world.tables.field_definitions.push({ ...row, id: 'field-STR', key: 'STR', label: 'Strength', type: 'number', field_group: 'Abilities', sort_order: 0 });
  // The key in lower case, as a campaign that took the pack's field keeps it.
  if (field) world.tables.field_definitions.push({ ...row, id: 'field-tricks', key: 'lamptricks', label: 'Tricks', type: 'list', field_group: 'Identity', sort_order: 1, from_list: 'lamp-tricks' });
  world.signInAs(me);
  return { gm, me, campaign };
}

/** Creation up to the first step after Who they are. */
async function pastWho(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(await screen.findByRole('checkbox', { name: 'Pick Lantern Warden' }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Who they are' });
  // The trick has its own step, or none: it is never a plain field here.
  expect(screen.queryByLabelText('Tricks')).toBeNull();
  await user.type(screen.getByLabelText('Name'), 'Reed');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  return user;
}

const reed = () => world.tables.actors.find((a) => a.name === 'Reed')!;
const tricks = () => (reed().fields as { lamptricks?: string }).lamptricks;

describe('creation asks a pick the level gives, whatever the layout says of its field', () => {
  // Purpose: the field's `atCreation: false` no longer hides the step of a list with set levels: a character made at
  // level 2 picks one entry, and the sheet keeps it.
  it.fails('at level 2, one pick, kept on the sheet', async () => {
    lampWorld(2);
    const user = await pastWho();
    await screen.findByRole('heading', { name: 'Lamp tricks' });
    await user.click(screen.getByRole('checkbox', { name: /^Pick Long wick/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(tricks()).toBe('long-wick'));
  });

  // Purpose: a character made at level 6 picks for level 2 and for level 6.
  it.fails('at level 6, two picks, kept on the sheet', async () => {
    lampWorld(6);
    const user = await pastWho();
    await screen.findByRole('heading', { name: 'Lamp tricks' });
    expect(screen.getByText('0 of 2 picked')).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: /^Pick Long wick/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Pick Moth call/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(tricks()).toBe('long-wick; moth-call'));
  });

  // Purpose: below the first level, with the rule off, or with no field to keep the pick, creation goes straight on.
  it.each([
    ['at level 1', 1, {}],
    ['with its rule off', 6, { list: { option: 'tricks-rule=on' } }],
    ['with no field on the sheet', 6, { field: false }],
  ] as const)('%s, no step', async (_, level, more) => {
    lampWorld(level, more);
    await pastWho();
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(screen.queryByText('Lamp tricks')).toBeNull();
  });
});

describe('To finish lists the picks a character is owed', () => {
  /** Opens the full sheet of Reed, a Lantern Warden of level 2 whose record put nothing off. */
  async function openReed({ me, campaign }: { me: string; campaign: string }): Promise<User> {
    const id = world.addCharacter(campaign, 'Reed', { ownerId: me });
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { level: 2, classes: [{ classRef: 'lantern-warden', level: 2, xp: 0 }], fields: {}, creation: {} });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click(await screen.findByRole('button', { name: 'Open Reed' }));
    await openFullSheetFromMenu(user);
    return user;
  }

  // Purpose: a character that exists already without its pick gets the line, picks from it, and the line goes.
  it.fails('a missed pick is made from the line, and the line goes', async () => {
    const user = await openReed(lampWorld(2));
    const card = within(await screen.findByRole('region', { name: 'To finish' }));
    await user.click(card.getByRole('button', { name: /Lamp tricks: 1 to pick/ }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Lamp tricks' }));
    await user.click(dialog.getByRole('checkbox', { name: /^Pick Soot hand/ }));
    await user.click(dialog.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(tricks()).toBe('soot-hand'));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'To finish' })).toBeNull());
  });

  // Purpose: with no field to keep the pick, the line says so, and a tap says who can help.
  it.fails('with no field on the sheet, the line says so and a tap says why', async () => {
    const user = await openReed(lampWorld(2, { field: false }));
    const card = within(await screen.findByRole('region', { name: 'To finish' }));
    await user.click(card.getByRole('button', { name: /Lamp tricks: no field on the sheet/ }));
    expect(await screen.findByText('The character sheet has no field for Lamp tricks. Ask your GM.', { selector: '.button-tip strong' })).toBeTruthy();
  });

  const field: FieldDefinition = { id: 'tricks', campaignId: 'c1', key: 'tricks', label: 'Tricks', type: 'list', choices: [], group: '', order: 0, showOnCard: false, hidden: false, fill: null, required: false, from: 'lamp-tricks' };
  /** The card's lines at `level`; `sheet`: the fields the character's sheet has, `campaign`: all the campaign's. */
  const owed = (level: number, { list = {}, kept = {}, sheet = [field], campaign = sheet, template = {}, classRef = 'lantern-warden' }: { list?: Record<string, unknown>; kept?: Record<string, unknown>; sheet?: FieldDefinition[]; campaign?: FieldDefinition[]; template?: Record<string, unknown>; classRef?: string | null } = {}) => {
    const input = {
      creation: {},
      classRef,
      raceRef: null,
      fieldDefs: sheet,
      campaignFields: campaign,
      setting: settingOfEntries([
        entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden', progression: [{ level: 1 }] }),
        entryOf('class', { id: 'reed-smith', name: 'Reed Smith', progression: [{ level: 1 }] }),
        entryOf('traitList', { id: 'lamp-tricks', name: 'Lamp tricks', atLevels: [2, 6], forClasses: ['lantern-warden'], entries: TRICKS, ...list }),
        entryOf('fieldTemplate', { id: 'fen-sheet', appliesTo: 'pc', fields: [{ key: 'tricks', label: 'Tricks', type: 'list', from: 'lamp-tricks', ...template }] }),
      ]),
      level,
      weaponSkills: [],
      fields: kept,
    };
    return finishSteps(input).map((s) => s.name);
  };

  // Purpose: the line counts what is owed: a pick for each level reached, less those made.
  it.fails('counts the picks owed', () => {
    expect(owed(2)).toEqual(['Lamp tricks: 1 to pick']);
    expect(owed(6)).toEqual(['Lamp tricks: 2 to pick']);
    expect(owed(6, { kept: { tricks: 'long-wick' } })).toEqual(['Lamp tricks: 1 to pick']);
  });

  // Purpose: a pick made by hand in Edit has no second choice; the line stays, without a count, until it is made.
  it.fails('lists a pick that lacks its second choice', () => {
    const list = { entries: [{ id: 'bane', name: 'Bane', choose: { label: 'Kind of foe', free: true } }] };
    expect(owed(2, { list, kept: { tricks: 'bane (toads)' } })).toEqual([]);
    expect(owed(2, { list, kept: { tricks: 'bane' } })).toEqual(['Lamp tricks']);
  });

  // Purpose: nothing owed, no line: below the first level, for another class or none, or with every pick made.
  it('says nothing when nothing is owed', () => {
    expect(owed(1)).toEqual([]);
    expect(owed(2, { kept: { tricks: 'long-wick' } })).toEqual([]);
    expect(owed(6, { classRef: 'reed-smith' })).toEqual([]);
    expect(owed(6, { classRef: null })).toEqual([]);
    expect(owed(1, { sheet: [] })).toEqual([]);
    expect(owed(2, { sheet: [], classRef: 'reed-smith' })).toEqual([]);
  });

  // Purpose: a rule that is off, a field the GM hid and a field for another class are choices, not a missing field.
  it('says nothing for a rule that is off, a hidden field, or a field for another class', () => {
    expect(owed(2, { list: { option: 'tricks-rule=on' } })).toEqual([]);
    expect(owed(2, { sheet: [], list: { option: 'tricks-rule=on' } })).toEqual([]);
    expect(owed(2, { sheet: [{ ...field, hidden: true }] })).toEqual([]);
    expect(owed(2, { sheet: [], campaign: [field] })).toEqual([]);
    expect(owed(2, { sheet: [], template: { forClasses: ['reed-smith'] } })).toEqual([]);
  });
});

describe('level up asks the pick of a level', () => {
  const choicesAt = (to: number, klass: Record<string, unknown> = {}) => {
    const setting = settingOfEntries([
      entryOf('class', { id: 'lantern-warden', name: 'Lantern Warden', progression: [{ level: 1 }, { level: 2 }, { level: 3 }], ...klass }),
      entryOf('traitList', { id: 'lamp-tricks', name: 'Lamp tricks', atLevels: [2, 6], forClasses: ['lantern-warden'], entries: TRICKS }),
    ]);
    const character = { name: 'Reed', level: to - 1, hpMax: 5, fields: {}, creation: {}, classRef: String(klass.id ?? 'lantern-warden'), raceRef: null, spellBook: [] };
    return levelUpFor(setting, character, to).preview.choices.map((c) => c.name);
  };

  // Purpose: from level 1 to 2 the pick is asked; from 2 to 3 it is not.
  it('at level 2, not at level 3', () => {
    expect(choicesAt(2)).toEqual(['Lamp tricks']);
    expect(choicesAt(3)).toEqual([]);
  });

  // Purpose: a pack's update renamed the class and the list still names the old one: creation asks, and so does level up.
  it.fails('for a class the pack renamed', () => {
    expect(choicesAt(2, { id: 'lamp-warden', replaces: ['lantern-warden'] })).toEqual(['Lamp tricks']);
  });
});
