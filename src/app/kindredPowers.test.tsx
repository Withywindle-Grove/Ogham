// @vitest-environment jsdom
// The powers a kindred gives, on the Magic tab and from To finish (#2577; pictures approved by Francis 2026-12-30).
// Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): Sedge, a Marsh keeper with
// no magic of the class, of the Bog folk, who have a bog knack each. Purposes stand over each test.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openSections, openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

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

interface Table {
  book?: string[];
  as?: 'player' | 'gm';
  /** First spells were put off at creation. */
  later?: boolean;
  /** The class has powers of its own, the moss knacks. */
  powers?: boolean;
  pins?: string[];
  /** The class casts from a spell book, two first spells of three, and has the kindred's own power on its list too. */
  caster?: boolean;
  /** The class stands in for its kindred's traits (cs-4). */
  replaces?: boolean;
  /** The pack's own name for creation's spells step. */
  stepName?: string;
  /** The caster's class offers two spell lists: Lamp lore picked at creation, or none picked yet. */
  lists?: 'picked' | 'open';
  /** Spells that a level's roll put in the book, each by its record. */
  rolled?: { table: 'level_ups' | 'earlier_rolls'; added: string; undone?: boolean }[];
}

async function sedge({ book = ['frog-friend'], as = 'player', later = false, powers = false, pins = [], replaces = false, caster = false, stepName, lists, rolled = [] }: Table = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], ...(stepName ? { creationGuide: { spells: { title: stepName } } } : {}) });
  entry('class', 'marsh-keeper', 'Marsh keeper', {
    ...(powers ? { spellcasting: { listId: 'moss-knacks', known: { listLevel: 1, memorise: 'all', byLevel: [{ level: 1, count: 1 }] } } } : {}),
    ...(caster ? { spellcasting: { listId: lists ? ['lamp-lore', 'moss-knacks'] : 'lamp-lore', type: 'book', firstSpells: { choose: 2 } } } : {}),
    ...(replaces ? { race: 'bog-folk', replacesRaceTraits: true } : {}),
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: caster ? [1] : [] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spellList', 'lamp-lore', 'Lamp lore', { levels: [{ level: 1, spells: ['dim-lamp', 'fog-bell', 'marsh-light', 'warm-stones'] }] });
  for (const [id, name] of [['dim-lamp', 'Dim lamp'], ['fog-bell', 'Fog bell'], ['marsh-light', 'Marsh light']] as const) entry('spell', id, name, { notes: 'The lamp answers.' });
  entry('race', 'bog-folk', 'Bog folk', { firstSpells: { rollTable: 'bog-roll' } });
  entry('table', 'bog-roll', 'Random bog knack', { gmOnly: false, die: 'd2', columns: ['d2', 'Bog knack'], rows: [{ min: 1, max: 1, result: 'Friend of frogs', spells: ['frog-friend'] }, { min: 2, max: 2, result: 'Warm stones', spells: ['warm-stones'] }] });
  entry('spellList', 'bog-knacks', 'Bog knacks', { levels: [{ level: 1, spells: ['frog-friend', 'warm-stones'] }], levelNames: { '1': { one: 'bog knack', many: 'bog knacks' } } });
  entry('spellList', 'moss-knacks', 'Moss knacks', { levels: [{ level: 1, spells: ['read-the-mud'] }], levelNames: { '1': { one: 'moss knack', many: 'moss knacks' } } });
  entry('spell', 'frog-friend', 'Friend of frogs', { notes: 'Level 1: frogs tell you what passed. Level 3: a pond of them sings.' });
  entry('spell', 'warm-stones', 'Warm stones', { usage: { text: 'Once a day.' }, notes: 'A stone stays warm.' });
  entry('spell', 'read-the-mud', 'Read the mud', { notes: 'You know who walked here.' });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Sedge', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    race_ref: 'bog-folk',
    fields: { STR: 10 },
    classes: [{ classRef: 'marsh-keeper', level: 1, xp: 0 }],
    creation: { ...(later ? { toFinish: ['spells'] } : {}), ...(lists === 'picked' ? { spellList: 'lamp-lore' } : {}) },
    spell_book: book,
  });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: false, pins: pins.map((key) => ({ kind: 'spell', key })) });
  for (const { table, added, undone = false } of rolled)
    world.tables[table].push({ id: `${table}-${added}`, campaign_id: campaign, actor_id: actor, kind: 'roll', class_index: 0, level: 2, picks: { roll: { steps: [{ table: 'lamp-roll', row: '1' }], added: [added] }, spells: [added] }, undone, version: 1, created_by: me, created_at: '2026-10-18T12:00:00Z' });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(as === 'gm' ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

async function magicTab(table: Table = {}) {
  const user = await sedge(table);
  if (table.as === 'gm') {
    await openTab(user, /^Players/);
    await user.click(await screen.findByRole('button', { name: 'Open Sedge’s magic' }));
  } else await openTab(user, 'Magic');
  await screen.findByRole('group', { name: 'Magic today' });
  return user;
}

const list = () => within(screen.getByRole('region', { name: 'Spells' }));
const rowNames = () => [...document.querySelectorAll('.prepared-spells .prepared-spell__open')].map((b) => b.getAttribute('aria-label'));
const sedgeRow = () => world.tables.actors.find((a) => a.name === 'Sedge')!;
const pickRow = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
  const sheet = within(await screen.findByRole('dialog'));
  await user.click(sheet.getByRole('radio', { name }));
  await user.click(sheet.getByRole('button', { name: 'Done' }));
};

describe('a kindred’s power on the Magic tab (#2577)', () => {
  // Purpose: a character whose class has no magic has the tab for its kindred's power: a row with the list's word, no
  // Use and never "at will", and a tap opens the whole text.
  it('is a row to read', async () => {
    const user = await magicTab();
    expect(rowNames()).toEqual(['Friend of frogs, Bog knack']);
    expect(list().queryByRole('button', { name: /^(Use|Cast|Pick)/ })).toBeNull();
    await user.click(list().getByRole('button', { name: 'Friend of frogs, Bog knack' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Friend of frogs' }));
    expect(sheet.getByText(/a pond of them sings/)).toBeTruthy();
    expect(sheet.queryByRole('button', { name: /^Use/ })).toBeNull();
  });

  // Purpose: the kindred's power stands after the class's own, each with its own list's word, and with the book's limit.
  it('stands after the class’s powers', async () => {
    await magicTab({ powers: true, book: ['warm-stones', 'read-the-mud'] });
    expect(rowNames()).toEqual(['Read the mud, Moss knack, at will', 'Warm stones, Bog knack, Once a day']);
  });

  // Purpose: a class that stands in for its kindred's traits takes nothing from the kindred: no tab.
  it('a class in place of its kindred gets nothing from it', async () => {
    const user = await sedge({ replaces: true });
    const sections = await openSections(user);
    expect(await sections.findByRole('button', { name: /^Player/ })).toBeTruthy();
    expect(sections.queryByRole('button', { name: /^Magic/ })).toBeNull();
  });

  // Purpose: the GM's list offers the tab of such a character, and the GM picks the missing power there; it joins what
  // the book holds already.
  it('the GM picks a missing one', async () => {
    const user = await magicTab({ as: 'gm', book: ['read-the-mud'] });
    expect(list().getByText('No bog knack yet')).toBeTruthy();
    await user.click(list().getByRole('button', { name: 'Pick bog knack' }));
    await pickRow(user, /Warm stones/);
    await waitFor(() => expect(sedgeRow().spell_book).toEqual(['read-the-mud', 'warm-stones']));
    await waitFor(() => expect(rowNames()).toEqual(['Warm stones, Bog knack, Once a day']));
  });

  // Purpose: the player of an approved character picks the missing power too (Francis, 1 Jan 2027: "The player picks"); it
  // joins the book, and the row that asked goes.
  it('an approved character’s player picks a missing one', async () => {
    const user = await magicTab({ book: ['read-the-mud'] });
    await user.click(list().getByRole('button', { name: 'Pick bog knack' }));
    await pickRow(user, /Warm stones/);
    await waitFor(() => expect(sedgeRow().spell_book).toEqual(['read-the-mud', 'warm-stones']));
    await waitFor(() => expect(list().queryByText('No bog knack yet')).toBeNull());
    expect(world.tables.events.map((e) => e.type)).toEqual(['character.pickOwed', 'spell_books.follow']);
  });

  // Purpose: with the step put off at creation the player picks it here, and the step leaves To finish.
  it('a player picks one put off, and the step is done', async () => {
    const user = await magicTab({ book: [], later: true });
    await user.click(list().getByRole('button', { name: 'Pick bog knack' }));
    await pickRow(user, /Friend of frogs/);
    await waitFor(() => expect(sedgeRow().spell_book).toEqual(['frog-friend']));
    await waitFor(() => expect((sedgeRow().creation as { toFinish?: string[] }).toFinish ?? []).toEqual([]));
  });

  // Purpose: a caster whose class list holds the kindred's power too reads it as the kindred's, though not prepared.
  it('is there for a caster with the same spell on its list', async () => {
    await magicTab({ caster: true, book: ['dim-lamp', 'warm-stones'] });
    expect(rowNames()).toEqual(['Warm stones, Bog knack, Once a day']);
  });

  // Purpose: a caster with nothing ready and a power still to pick is told both; the pick leaves the step on To finish
  // while its class's first spells are still to choose.
  it('a caster keeps "Nothing ready", and the class’s part stays to finish', async () => {
    const user = await magicTab({ caster: true, book: [], later: true });
    expect(list().getByText('Nothing ready')).toBeTruthy();
    await user.click(list().getByRole('button', { name: 'Pick bog knack' }));
    await pickRow(user, /Friend of frogs/);
    await waitFor(() => expect(sedgeRow().spell_book).toEqual(['frog-friend']));
    await waitFor(() => expect(rowNames()).toEqual(['Friend of frogs, Bog knack']));
    expect(sedgeRow().creation).toEqual({ toFinish: ['spells'] });
  });

  // Purpose: a pinned power of the kindred stands on the Player tab with its limit and no Cast.
  it('can be pinned', async () => {
    await sedge({ book: ['warm-stones'], pins: ['warm-stones'] });
    expect(await screen.findByText('Warm stones')).toBeTruthy();
    expect(screen.getByText('Once a day')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Cast/ })).toBeNull();
  });
});

describe('First spells put off, from To finish (#2577)', () => {
  // Purpose: the card's line has the name of the character's creation step, as its pop-up has; it opens creation's
  // groups, Done writes the book, keeps a spell the step does not offer, and takes the line off.
  it('opens under the step’s own name, and finishes', async () => {
    const user = await sedge({ book: ['read-the-mud'], later: true });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(within(await screen.findByRole('region', { name: 'To finish' })).getByRole('button', { name: 'Magic' }));
    expect(await screen.findByRole('dialog', { name: 'Magic' })).toBeTruthy();
    await user.click(await screen.findByRole('radio', { name: /Friend of frogs/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(sedgeRow().spell_book).toEqual(['frog-friend', 'read-the-mud']));
    await waitFor(() => expect((sedgeRow().creation as { toFinish?: string[] }).toFinish ?? []).toEqual([]));
  });

  // Purpose: a step that the pack names in its own words has that name on the line and on the pop-up.
  it('has the pack’s own name for the step', async () => {
    const user = await sedge({ caster: true, replaces: true, book: [], later: true, stepName: 'Lamps you know' });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'Lamps you know' }));
    expect(await screen.findByRole('dialog', { name: 'Lamps you know' })).toBeTruthy();
  });

  // Purpose: a spell that stood ticked and is unticked leaves the book, and the one picked in its place comes in.
  it('changes a spell that stood ticked for another', async () => {
    const user = await sedge({ caster: true, replaces: true, book: ['dim-lamp', 'fog-bell'], later: true });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'First spells' }));
    await user.click(await screen.findByRole('checkbox', { name: /Fog bell/ }));
    await user.click(screen.getByRole('checkbox', { name: /Marsh light/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect([...(sedgeRow().spell_book as string[])].sort()).toEqual(['dim-lamp', 'marsh-light']));
  });

  // Purpose: a spell that a level's roll put in the book is no first spell: the step does not count or offer it, still
  // asks for both picks, and Done keeps it. The result of an undone roll is a spell to pick as any other.
  it('does not take a spell from a level’s roll as a first spell', async () => {
    const user = await sedge({ caster: true, replaces: true, book: ['dim-lamp', 'marsh-light'], later: true, rolled: [{ table: 'level_ups', added: 'marsh-light' }, { table: 'earlier_rolls', added: 'fog-bell', undone: true }] });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'First spells' }));
    expect(await screen.findByRole('checkbox', { name: /Dim lamp/, checked: true })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: /Marsh light/ })).toBeNull();
    expect(screen.getByText(/1 of 2 picked/)).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: /Fog bell/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect([...(sedgeRow().spell_book as string[])].sort()).toEqual(['dim-lamp', 'fog-bell', 'marsh-light']));
  });

  // Purpose: the Magic tab's pick of a kindred's power leaves First spells to finish while a spell in the book is there by
  // a level's roll and not by a pick.
  it('stays to finish on the Magic tab while a rolled spell fills the book', async () => {
    const user = await magicTab({ caster: true, book: ['dim-lamp', 'marsh-light'], later: true, rolled: [{ table: 'earlier_rolls', added: 'marsh-light' }] });
    await user.click(list().getByRole('button', { name: 'Pick bog knack' }));
    await pickRow(user, /Friend of frogs/);
    await waitFor(() => expect(sedgeRow().spell_book).toEqual(['dim-lamp', 'marsh-light', 'frog-friend']));
    await waitFor(() => expect(rowNames()).toContain('Friend of frogs, Bog knack'));
    expect(sedgeRow().creation).toEqual({ toFinish: ['spells'] });
  });

  // Purpose: when the rolls can't be read the step says so and closes; it never opens on a guess.
  it('says when the rolls can’t be read', async () => {
    const user = await sedge({ caster: true, replaces: true, book: ['dim-lamp'], later: true });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    world.failTable('earlier_rolls', 'offline');
    await user.click(await screen.findByRole('button', { name: 'First spells' }));
    expect(await screen.findByText("Couldn't read your spells. Check your connection, then open this again.")).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'First spells' })).toBeNull();
  });

  // Purpose: Done with nothing changed writes no book (the log would say that it changed), and still takes the line off.
  it('takes the line off without writing a book that did not change', async () => {
    const user = await sedge({ caster: true, replaces: true, book: ['dim-lamp', 'fog-bell'], later: true });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'First spells' }));
    await user.click(await screen.findByRole('button', { name: 'Done' }));
    await waitFor(() => expect((sedgeRow().creation as { toFinish?: string[] }).toFinish ?? []).toEqual([]));
    expect(world.tables.events.filter((e) => e.type === 'creation.spellBook.set')).toEqual([]);
  });

  // Purpose: with a spell list picked at creation its spells are offered, and no list to change: the list is the GM's.
  it('offers no spell list to change', async () => {
    const user = await sedge({ caster: true, replaces: true, book: [], later: true, lists: 'picked' });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'First spells' }));
    expect(await screen.findByRole('checkbox', { name: /Dim lamp/ })).toBeTruthy();
    expect(screen.queryByText('Your spell list')).toBeNull();
    expect(screen.queryByRole('checkbox', { name: /Moss knacks/ })).toBeNull();
  });

  // Purpose: with no spell list picked yet the step can't be finished here, and the line says so.
  it('sends a caster with no spell list picked to the GM', async () => {
    const user = await sedge({ caster: true, replaces: true, book: [], later: true, lists: 'open' });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'First spells' }));
    expect(await screen.findByText(/First spells can't be finished on this screen yet\. Ask your GM\./)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'First spells' })).toBeNull();
  });

  // Purpose: a caster whose book holds more of the class's spells than the step asks for loses none of them.
  it('keeps every spell the book gained since', async () => {
    const user = await sedge({ caster: true, book: ['dim-lamp', 'fog-bell', 'marsh-light'], later: true });
    await user.click(await screen.findByRole('button', { name: /^Notices/ }));
    await user.click(await screen.findByRole('button', { name: 'Magic' }));
    await user.click(await screen.findByRole('radio', { name: /Friend of frogs/ }));
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect([...(sedgeRow().spell_book as string[])].sort()).toEqual(['dim-lamp', 'fog-bell', 'frog-friend', 'marsh-light']));
  });
});
