// @vitest-environment jsdom
// A character in play picks a circle when its rule went on later (#2681; page 123, approved 2026-12-30; rulings pcp-1 to
// pcp-7): who is offered it, the notice, the Magic tab's tile, the page, and a rest after the pick. Rendered on the
// stand-in database with the real commands. Invented names only (hard rule 2). Purposes stand over each test.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting, loadCampaignSetting } from './campaignSetting.ts';
import { loadRestCharacters } from './NightRest.tsx';
import { restApply } from '../modules/characters/nightRest.ts';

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
  as?: 'player' | 'gm';
  /** The kind's words in the pack; none: the app's own "patron". */
  circles?: boolean;
  on?: boolean;
  creation?: Record<string, unknown>;
  alignment?: string;
  classRef?: string;
  approval?: string;
  /** Only the circle for Chaotic followers is in the pack. */
  onlyChaotic?: boolean;
  /** The kind's own word in the pack. */
  word?: string;
  /** The class's own alignment limit, a hard one. */
  limit?: string[];
}

const SPELLS = [['mire-grip', 'Mire grip'], ['reed-whisper', 'Reed whisper'], ['damp-wick', 'Damp wick']] as const;

async function table({ as = 'player', circles = true, on = true, creation = {}, alignment = 'Neutral', classRef = 'fen-warden', approval = 'approved', onlyChaotic = false, word = 'Circle', limit }: Table = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z', extra_meta: {} });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown> = {}) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], ...(circles ? { patronKinds: [{ id: 'circle', name: 'Circle', tile: word, word: 'circle', disfavour: { label: 'Disfavour' } }] } : {}) });
  entry('option', 'circles', 'Circles', { default: 'off' });
  const progression = [{ level: 1, hitDice: '1d6', spellSlots: [2] }, { level: 2, hitDice: '2d6', spellSlots: [2, 1] }];
  entry('class', 'fen-warden', 'Fen Warden', { hitDie: 'd6', spellcasting: { listId: 'reed-prayers', type: 'divine', castingType: 'divine' }, progression, ...(limit ? { alignments: limit } : {}) });
  entry('class', 'eel-catcher', 'Eel-catcher', { hitDie: 'd6', progression: [{ level: 1, hitDice: '1d6' }] });
  entry('class', 'bell-ringer', 'Bell-ringer', { hitDie: 'd6', progression: [{ level: 1, hitDice: '1d6' }] });
  entry('hook', 'fill-level', 'Fill', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'spellSlots'] });
  entry('spellList', 'reed-prayers', 'Reed prayers', { levels: [{ level: 1, spells: ['mire-grip', 'reed-whisper'] }] });
  for (const [id, name] of SPELLS) entry('spell', id, name);
  entry('item', 'dusk-hood', 'Dusk hood', { category: 'gear' });
  entry('item', 'moth-cloak', 'Moth cloak', { category: 'gear' });
  const circle = (id: string, name: string, alignments: string[], more: Record<string, unknown> = {}) =>
    entry('patron', id, name, { ...(circles ? { kind: 'circle' } : {}), option: 'circles', blurb: 'They walk at dusk.', followers: { classes: ['fen-warden', 'bell-ringer'], alignments }, ...more });
  if (!onlyChaotic) circle('ombrey', 'Circle Ombrey', ['Lawful', 'Neutral'], {
    holyGarb: [{ atSpellLevel: 0, text: 'A hood', itemIds: ['dusk-hood'] }, { atSpellLevel: 2, text: 'A cloak', itemIds: ['moth-cloak'] }],
    spells: { swap: [{ level: 1, replaces: 'mire-grip', with: 'damp-wick' }] },
  });
  circle('wrenlow', 'Circle Wrenlow', ['Chaotic']);
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: { circles: on ? 'on' : 'off' }, overrides: {}, priority: 1 });
  world.tables.field_definitions.push({ id: 'field-alignment', campaign_id: campaign, applies_to: 'pc', key: 'alignment', label: 'Alignment', type: 'list', choices: ['Lawful', 'Neutral', 'Chaotic'], field_group: '', sort_order: 1, show_on_card: false, hidden: false, fill: null, required: false, from_list: null, created_at: '2026-10-18T12:00:00Z' });
  const actor = world.addCharacter(campaign, 'Sedge', { ownerId: me });
  Object.assign(sedge(), { level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef, level: 1, xp: 0 }], creation, approval });
  (world.tables.character_alignments ??= []).push({ actor_id: actor, campaign_id: campaign, alignment });
  world.tables.character_play.push({ actor_id: actor, campaign_id: campaign, prepared: [{ spell: 'mire-grip', level: 1 }, { spell: 'reed-whisper', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null, form_id: null, version: 1, rested_once: true, pins: [] });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(as === 'gm' ? gm : me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return { user, campaign, actor };
}

const sedge = () => world.tables.actors.find((a) => a.name === 'Sedge')!;
const picked = () => (sedge().creation as { patron?: { id: string } }).patron?.id;
const held = () => world.tables.inventory_lines.filter((l) => l.actor_id === sedge().id).map((l) => l.name);
const tiles = async () => within(await screen.findByRole('group', { name: 'Magic today' }));

async function openMagic(t: Table = {}) {
  const at = await table(t);
  if (t.as === 'gm') {
    await openTab(at.user, /^Players/);
    await at.user.click(await screen.findByRole('button', { name: 'Open Sedge’s magic' }));
  } else await openTab(at.user, 'Magic');
  await tiles();
  return at;
}
const pickPage = async (name = 'Pick a circle') => within(await screen.findByRole('dialog', { name }));

describe('a circle still to pick, in play (#2681)', () => {
  // Purpose: the tile opens the page; a pick says what changes; Confirm gives the circle and the garb reached, the tile
  // becomes the circle's own, and the toast's Undo takes both back and brings the tile back.
  it('the player picks from the Magic tab, and Undo takes it back', async () => {
    const { user } = await openMagic();
    await user.click((await tiles()).getByRole('button', { name: 'Pick a circle' }));
    const page = await pickPage();
    await user.click(page.getByRole('checkbox', { name: 'Pick Circle Ombrey' }));
    expect(page.getByText('Dusk hood in your Pack, free')).toBeTruthy();
    expect(page.getByText('Damp wick in place of Mire grip')).toBeTruthy();
    await user.click(page.getByRole('button', { name: 'Confirm' }));
    await screen.findByText('You joined Circle Ombrey. Dusk hood is in your Pack.');
    expect(picked()).toBe('ombrey');
    expect(held()).toEqual(['Dusk hood']);
    await waitFor(async () => expect((await tiles()).queryByRole('button', { name: 'Pick a circle' })).toBeNull());
    expect((await tiles()).getByRole('button', { name: /^Circle/ })).toBeTruthy();
    expect(screen.getByText(/until your next rest$/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(picked()).toBeUndefined());
    expect(held()).toEqual([]);
    expect(await (await tiles()).findByRole('button', { name: 'Pick a circle' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Pick a circle' })).toBeNull();
  });

  // Purpose: Confirm with nothing picked says so and writes nothing; the ✕ leaves, and the tile stays.
  it('Confirm asks for a pick first', async () => {
    const { user } = await openMagic();
    await user.click((await tiles()).getByRole('button', { name: 'Pick a circle' }));
    const page = await pickPage();
    await user.click(page.getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Pick a circle first')).toBeTruthy();
    expect(picked()).toBeUndefined();
    await user.click(page.getByRole('button', { name: 'Close' }));
    expect((await tiles()).getByRole('button', { name: 'Pick a circle' })).toBeTruthy();
  });

  // Purpose: a circle that doesn't take the character's alignment says why and has no Pick.
  it('closes a circle to the character’s alignment', async () => {
    const { user } = await openMagic();
    await user.click((await tiles()).getByRole('button', { name: 'Pick a circle' }));
    const page = await pickPage();
    expect(page.getByText('1 more is not open to you')).toBeTruthy();
    expect(page.getByText('Not open to Neutral')).toBeTruthy();
    expect(page.queryByRole('checkbox', { name: 'Pick Circle Wrenlow' })).toBeNull();
  });

  // Purpose: the GM picks for the player, in words that name the character.
  it('the GM picks for the player', async () => {
    const { user } = await openMagic({ as: 'gm' });
    await user.click((await tiles()).getByRole('button', { name: 'Pick a circle' }));
    const page = await pickPage();
    await user.click(page.getByRole('checkbox', { name: 'Pick Circle Ombrey' }));
    await user.click(page.getByRole('button', { name: 'Confirm' }));
    await screen.findByText('Sedge joined Circle Ombrey. Dusk hood is in the Pack.');
    expect(picked()).toBe('ombrey');
  });

  // Purpose: a class with no Magic tab is told in Notices, and the notice's button opens the page; the app's own word
  // stands where the pack names no kind.
  it('the notice opens the page for a class without magic', async () => {
    const { user } = await table({ classRef: 'bell-ringer', circles: false });
    await user.click((await screen.findAllByRole('button', { name: 'Notices, 1 new' }))[0]!);
    const notices = within(await screen.findByRole('dialog', { name: 'Notices' }));
    expect(notices.getByText('You can pick a patron')).toBeTruthy();
    expect(notices.getByText('Your GM turned patrons on.')).toBeTruthy();
    await user.click(notices.getByRole('button', { name: 'Pick a patron' }));
    const page = await pickPage('Pick a patron');
    await user.click(page.getByRole('checkbox', { name: 'Pick Circle Ombrey' }));
    expect(page.queryByText(/next rest/)).toBeNull();
    await user.click(page.getByRole('button', { name: 'Confirm' }));
    await screen.findByText('You now follow Circle Ombrey. Dusk hood is in your Pack.');
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Notices, 1/ })).toBeNull());
  });

  // Purpose (review, 6): a circle that the class's own limit closes says so as creation does, with the class's alignments.
  it('says which alignments the class may have where that closes a circle', async () => {
    const { user } = await openMagic({ limit: ['Lawful', 'Neutral'] });
    await user.click((await tiles()).getByRole('button', { name: 'Pick a circle' }));
    const page = await pickPage();
    expect(page.getByText('Not open to fen warden')).toBeTruthy();
    await user.click(page.getByRole('button', { name: /^Circle Wrenlow/ }));
    expect(within(await screen.findByRole('dialog', { name: 'Circle Wrenlow' })).getByText('Chaotic followers. A fen warden may only be Lawful or Neutral.')).toBeTruthy();
  });

  // Purpose (review, 4): the notice has the right plural of the pack's own word.
  it('the notice words the plural of the pack’s word', async () => {
    const { user } = await table({ word: 'Deity' });
    await user.click((await screen.findAllByRole('button', { name: 'Notices, 1 new' }))[0]!);
    expect(within(await screen.findByRole('dialog', { name: 'Notices' })).getByText('Your GM turned deities on.')).toBeTruthy();
  });

  // Purpose: nobody is asked where nothing is to pick: the rule off, a patron named, a freeform character, an alignment
  // that no circle takes, and a class that no circle names.
  it.each<[string, Table]>([
    ['the rule is off', { on: false }],
    ['a circle is picked', { creation: { patron: { id: 'ombrey', name: 'Circle Ombrey' } } }],
    ['the character is freeform', { creation: { freeform: true } }],
    ['no circle takes the alignment', { alignment: 'Lawful', onlyChaotic: true }],
  ])('offers nothing when %s', async (_, t) => {
    await openMagic(t);
    expect((await tiles()).queryByRole('button', { name: 'Pick a circle' })).toBeNull();
  });
  it('offers nothing to a class that no circle names', async () => {
    await table({ classRef: 'eel-catcher' });
    expect((await screen.findAllByRole('button', { name: /^Notices/ }))[0]!.getAttribute('aria-label')).toBe('Notices');
  });

  // Purpose: the replaced spell is ready until the rest; the rest doesn't bring it back, nor a choice that names it, and
  // the other spells come back as ever.
  it.each([null, [{ spell: 'mire-grip', level: 1 }, { spell: 'reed-whisper', level: 1 }]])('a rest takes the replaced spell away (chosen: %j)', async (chosen) => {
    const { campaign, actor } = await openMagic({ creation: { patron: { id: 'ombrey', name: 'Circle Ombrey' } } });
    expect(screen.getByText('Mire grip')).toBeTruthy();
    world.tables.character_play[0]!.chosen = chosen;
    const resters = await loadRestCharacters(world.db, await loadCampaignSetting(world.db, String(sedge().owner_user_id), campaign), [actor]);
    const { spells } = restApply(resters!.map((r) => r.rest), {}, true);
    expect(spells[0]!.ready).toEqual([{ spell: 'reed-whisper', level: 1 }]);
  });

  // Purpose: Pray leaves the replaced spell out, offers the circle's own, and counts its place as empty.
  it('Pray offers the circle’s spell in place of the replaced one', async () => {
    const { user } = await openMagic({ creation: { patron: { id: 'ombrey', name: 'Circle Ombrey' } } });
    await user.click((await tiles()).getByRole('button', { name: 'Pray' }));
    const pray = within(await screen.findByRole('dialog', { name: /Pray/ }));
    expect(await pray.findByText('Damp wick')).toBeTruthy();
    expect(pray.queryByText('Mire grip')).toBeNull();
    await user.click(pray.getByRole('button', { name: 'More Damp wick' }));
    await waitFor(() => expect(world.tables.character_play[0]!.chosen).toEqual([{ spell: 'reed-whisper', level: 1 }, { spell: 'damp-wick', level: 1 }]));
  });
});
