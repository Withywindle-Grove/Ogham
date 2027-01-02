// @vitest-environment jsdom
// What a class or a kindred gives after a character was made is asked in To finish and Notices (Francis, 1 Jan 2027: "Any
// feature we've added to a class after creation should send a notification to the existing character to make their new
// selection"). Rendered on the stand-in database with the real commands. Invented content only (hard rule 2): Sedge, a
// Marsh keeper of the Bog folk. Purposes stand over each test.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { entryOf, settingOfEntries } from '../testing/settingFixture.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { finishSteps } from './FinishCreation.tsx';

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

type Data = Record<string, unknown>;
type Entry = ReturnType<typeof entryOf>;

const KEEPER = { id: 'marsh-keeper', name: 'Marsh keeper', progression: [1, 2, 3, 4].map((level) => ({ level, hitDice: `${level}d8`, spellSlots: [1] })) };
const BOG = { id: 'bog-folk', name: 'Bog folk' };
const LAMPS = { listId: 'lamp-lore', type: 'book', firstSpells: { choose: 2 } };
const POWERS = { listId: 'moss-knacks', known: { listLevel: 1, memorise: 'all', byLevel: [{ level: 1, count: 2 }] } };

/** The pack, with what an update gives the class or the kindred. */
function pack({ klass = {}, race = {}, more = [] }: { klass?: Data; race?: Data; more?: Entry[] } = {}): Entry[] {
  return [
    entryOf('rulesSet', { id: 'fen-rules', name: 'Fen rules', abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], languages: { common: ['Common'], list: [{ id: 'eelish', name: 'Eelish' }, { id: 'heronspeech', name: 'Heronspeech' }] } }),
    entryOf('option', { id: 'deep-lore', name: 'Deep lore', choices: [{ id: 'off', name: 'Off' }, { id: 'on', name: 'On' }], default: 'off', on: 'on' }),
    entryOf('class', { ...KEEPER, ...klass }),
    entryOf('race', { ...BOG, ...race }),
    entryOf('spellList', { id: 'lamp-lore', name: 'Lamp lore', levels: [{ level: 1, spells: ['dim-lamp', 'fog-bell'] }] }),
    entryOf('spellList', { id: 'moss-knacks', name: 'Moss knacks', levels: [{ level: 1, spells: ['soft-step', 'green-sleep', 'slow-drip'] }] }),
    entryOf('spellList', { id: 'bog-knacks', name: 'Bog knacks', levels: [{ level: 1, spells: ['frog-friend'] }], levelNames: { '1': { one: 'bog knack', many: 'bog knacks' } } }),
    entryOf('table', { id: 'bog-roll', name: 'Random bog knack', gmOnly: false, die: 'd1', columns: ['d1', 'Bog knack'], rows: [{ min: 1, max: 1, result: 'Friend of frogs', spells: ['frog-friend'] }] }),
    ...[['dim-lamp', 'Dim lamp'], ['fog-bell', 'Fog bell'], ['soft-step', 'Soft step'], ['green-sleep', 'Green sleep'], ['slow-drip', 'Slow drip'], ['frog-friend', 'Friend of frogs']].map(([id, name]) => entryOf('spell', { id, name })),
    ...more,
  ];
}

const field = (key: string, more: Partial<FieldDefinition> = {}): FieldDefinition => ({ id: key, campaignId: 'c', key, label: key, type: 'text', choices: [], group: 'Notes', order: 1, showOnCard: false, hidden: false, fill: null, required: false, from: null, ...more });
const TONGUES = field('languages');

interface Who {
  level?: number;
  book?: string[];
  creation?: Data;
  fields?: Data;
  defs?: FieldDefinition[];
  approved?: boolean;
  choices?: Record<string, string>;
}

/** To finish's lines for Sedge, from this pack. */
const lines = (entries: Entry[], { level = 1, book = [], creation = {}, fields = {}, defs = [], approved = true, choices = {} }: Who = {}) =>
  finishSteps({ creation, classRef: 'marsh-keeper', raceRef: 'bog-folk', fieldDefs: defs, setting: settingOfEntries(entries, { choices }), level, weaponSkills: [], fields, spellBook: book, approved }).map((s) => s.name);

describe('a class or a kindred gives something new: To finish asks for it', () => {
  // Purpose: before the update nothing is asked, so a line that a later test reads comes from what the pack gave.
  it('asks nothing of a class that gives no choice', () => {
    expect(lines(pack(), { level: 4, defs: [TONGUES] })).toEqual([]);
  });

  // Purpose: a class that begins to give first spells asks for them while the book holds none of its spells; one picked,
  // or a spell of another list alone, tells the two apart.
  it('first spells', () => {
    const now = pack({ klass: { spellcasting: LAMPS } });
    expect(lines(now)).toEqual(['First spells']);
    expect(lines(now, { book: ['frog-friend'] })).toEqual(['First spells']);
    expect(lines(now, { book: ['dim-lamp'] })).toEqual([]);
  });

  // Purpose: a class's powers say how many are missing once some are held.
  it('powers of the class', () => {
    const now = pack({ klass: { spellcasting: POWERS } });
    expect(lines(now)).toEqual(['Moss knacks']);
    expect(lines(now, { book: ['soft-step'] })).toEqual(['Moss knacks: 1 to pick']);
    expect(lines(now, { book: ['soft-step', 'slow-drip'] })).toEqual([]);
  });

  // Purpose: the kindred's power has its own line, and none beside First spells, which asks for it too.
  it('a power of the kindred', () => {
    const race = { firstSpells: { rollTable: 'bog-roll' } };
    expect(lines(pack({ race }))).toEqual(['Bog knack: 1 to pick']);
    expect(lines(pack({ race }), { book: ['frog-friend'] })).toEqual([]);
    // "Magic" is the step's own name where a kindred gives a power.
    expect(lines(pack({ race, klass: { spellcasting: LAMPS } }))).toEqual(['Magic']);
  });

  // Purpose: a choice of spell lists is asked first, and the spells once it is made; before approval creation asks it.
  it('a spell list', () => {
    const now = pack({ klass: { spellcasting: { ...LAMPS, listId: ['lamp-lore', 'moss-knacks'] } } });
    expect(lines(now)).toEqual(['Spell list: 1 to pick']);
    expect(lines(now, { approved: false })).toEqual([]);
    expect(lines(now, { creation: { spellList: 'moss-knacks' } })).toEqual(['First spells']);
  });

  // Purpose: only the languages of the levels reached are asked, less those picked; none without a field to keep them.
  it('languages at set levels', () => {
    const now = pack({ klass: { languagesAtLevels: { levels: [2, 4, 8] } } });
    expect(lines(now, { level: 4, defs: [TONGUES], fields: { languages: 'Common' } })).toEqual(['Languages: 2 to pick']);
    expect(lines(now, { level: 4, defs: [TONGUES], fields: { languages: 'Common, Eelish' } })).toEqual(['Languages: 1 to pick']);
    expect(lines(now, { level: 4, defs: [TONGUES], fields: { languages: 'Common, Eelish, Heronspeech' } })).toEqual([]);
    expect(lines(now, { level: 4 })).toEqual([]);
  });

  // Purpose: the languages that the score gave at creation are not the class's: a score that rose since asks for none, and
  // with fewer picked than the score gave, one picked at a level is never asked again.
  it('languages at set levels, beside those the score gave', () => {
    const now = [
      ...pack({ klass: { languagesAtLevels: { levels: [3] } } }).filter((e) => e.kind !== 'rulesSet'),
      entryOf('rulesSet', {
        id: 'fen-rules', name: 'Fen rules', abilities: [{ key: 'INT', short: 'Wits', name: 'Wits' }],
        languages: { common: ['Common'], list: ['Eelish', 'Heronspeech', 'Mudtalk', 'Reedsong'].map((name) => ({ id: name.toLowerCase(), name })) },
        abilityModifiers: { INT: [{ range: '3-12', extraLanguages: 0 }, { range: '13-15', extraLanguages: 1 }, { range: '16-18', extraLanguages: 2 }] },
      }),
    ];
    const asked = (languages: string, made: number, score = made) => lines(now, { level: 3, defs: [TONGUES], fields: { INT: score, languages }, creation: { scores: { INT: made } } });
    expect(asked('Common, Eelish', 13)).toEqual(['Languages: 1 to pick']);
    expect(asked('Common, Eelish, Heronspeech', 13)).toEqual([]);
    expect(asked('Common, Eelish, Heronspeech', 13, 16)).toEqual([]);
    expect(asked('Common', 16)).toEqual(['Languages: 1 to pick']);
    expect(asked('Common, Eelish', 16)).toEqual([]);
  });

  // Purpose: a list picked once at creation is not asked again while empty: its player may have emptied it on purpose.
  it('not a list picked once at creation', () => {
    const list = entryOf('traitList', { id: 'omens-bog-folk', name: 'Bog omens', entries: [{ id: 'mist', name: 'Mist' }] });
    const sheet = entryOf('fieldTemplate', { id: 'fen-sheet', name: 'Sheet', appliesTo: 'pc', fields: [{ key: 'omen', label: 'Omen', type: 'text', from: 'omens-{race}' }] });
    expect(lines(pack({ more: [list, sheet] }), { defs: [field('omen')] })).toEqual([]);
  });

  // Purpose: what was put off at creation keeps its one line, and a freeform character is not asked for creation's steps.
  it('no second line for a step put off, none for a freeform character', () => {
    const now = pack({ klass: { spellcasting: LAMPS }, race: { firstSpells: { rollTable: 'bog-roll' } } });
    expect(lines(now, { creation: { toFinish: ['spells'] } })).toEqual(['Magic']);
    expect(lines(now, { creation: { freeform: true } })).toEqual([]);
  });

  // Purpose: a rule that the GM switches on later makes the line appear, and off again it goes.
  it('a rule switched on later', () => {
    const now = pack({ klass: { spellcasting: { ...POWERS, known: { ...POWERS.known, option: 'deep-lore=on' } } } });
    expect(lines(now, { choices: { 'deep-lore': 'off' } })).toEqual([]);
    expect(lines(now, { choices: { 'deep-lore': 'on' } })).toEqual(['Moss knacks']);
  });
});

describe('the lines in play', () => {
  async function sedge(entries: Entry[], { level = 1, approval = 'approved' }: { level?: number; approval?: string } = {}) {
    const gm = world.addPerson('priya@lantern.example', 'Priya');
    const me = world.addPerson('sam@lantern.example', 'Sam');
    const campaign = world.addCampaign('The Ash Barrows', gm);
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
    for (const e of entries) world.tables.library_entries.push({ id: `entry-${e.kind}-${e.packEntryId}`, pack_id: 'pack-fen', kind: e.kind, pack_entry_id: e.packEntryId, name: String(e.data.name ?? e.packEntryId), data: e.data });
    world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
    world.tables.field_definitions.push({ id: 'field-languages', campaign_id: campaign, applies_to: 'pc', key: 'languages', label: 'Languages', type: 'text', field_group: 'Notes', sort_order: 0, choices: [], show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' });
    const actor = world.addCharacter(campaign, 'Sedge', { ownerId: me });
    Object.assign(world.tables.actors.find((a) => a.id === actor)!, { level, hp_current: 6, hp_max: 6, approval, race_ref: 'bog-folk', fields: { STR: 10, languages: 'Common' }, classes: [{ classRef: 'marsh-keeper', level, xp: 0 }], creation: {}, spell_book: [] });
    world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true, pins: [] });
    world.addMember(campaign, me, 'player', actor);
    world.signInAs(me);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    return user;
  }
  const now = () => world.tables.actors.find((a) => a.name === 'Sedge')!;

  // Purpose: after a pack's update the player of an approved character has a notice, picks the language there, and both
  // the old and the new language stand on the sheet; the line goes.
  it('a language from a pack update: counted in Notices, picked, and gone', async () => {
    const user = await sedge(pack({ klass: { languagesAtLevels: { levels: [2] } } }), { level: 2 });
    await user.click(await screen.findByRole('button', { name: /^Notices, 1 new/ }));
    await user.click(await screen.findByRole('button', { name: /^Languages: 1 to pick/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Languages' }));
    await user.click(sheet.getByRole('checkbox', { name: /Eelish/ }));
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect((now().fields as Data).languages).toBe('Common, Eelish'));
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Languages: 1 to pick/ })).toBeNull());
  });

  // Purpose: a character not approved yet picks the kindred's power from its notice.
  it('a power of the kindred is picked from the notice', async () => {
    const user = await sedge(pack({ race: { firstSpells: { rollTable: 'bog-roll' } } }), { approval: 'draft' });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: /^Bog knack: 1 to pick/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Bog knack' }));
    await user.click(sheet.getByRole('radio', { name: /Friend of frogs/ }));
    await user.click(sheet.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(now().spell_book).toEqual(['frog-friend']));
  });

  // Purpose: the rolls of levels already passed stand in Notices too, and a tap opens the roll of the lowest one.
  it('a growth for the levels passed', async () => {
    const growth = entryOf('table', { id: 'bog-growth', name: 'Bog growth', gmOnly: false, die: 'd2', rows: [{ min: 1, max: 1, result: 'Moss on the brow' }, { min: 2, max: 2, result: 'Webbed hands' }] });
    const user = await sedge(pack({ race: { tables: { growth: 'bog-growth' } }, more: [growth] }), { level: 2 });
    await user.click(await screen.findByRole('button', { name: /^Notices, 1 new/ }));
    await user.click(await screen.findByRole('button', { name: /: 2 to roll/ }));
    expect(await screen.findByRole('dialog', { name: /at level 1$/ })).toBeDefined();
  });
});
