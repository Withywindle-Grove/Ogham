// @vitest-environment jsdom
// A spell memorised its reversed way, cast from its pinned row and offered by the light ring (loop 9b, review of PR 1320,
// finding 1; spec magic-tab-memorise-and-pray, story 11: "Cast casts the way memorised"; 07: a reversed form lights
// nothing). Rendered on the stand-in database with the real commands. Invented names only (hard rule 2): the Fen
// Rules, Wenna Rook a Reed-reader (arcane, `reverseAt: "memorise"`), Unmake fear (reversed: Make fear). Purposes:
//   1. A pinned spell whose only casting is memorised reversed reads "Make fear" on its row, and its Cast spends that
//      reversed casting.
//   2. The spell sheet of a row memorised reversed is titled by the reversed name, and its Cast says that name.
//   3. The light ring lists no row memorised reversed: a reversed form lights nothing.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { openTab } from '../../testing/playerTabs.ts';
import { Root } from '../App.tsx';
import { forgetCampaignSetting } from '../campaignSetting.ts';
import { lightSpellsOf } from './LightCasts.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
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

/** Wenna Rook, level 1, 1 spell a day, Unmake fear memorised reversed (as Make fear) and pinned. */
async function wenna() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (k: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind: k, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }] });
  entry('class', 'reed-reader', 'Reed-reader', {
    spellcasting: { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy', reverseAt: 'memorise' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [1] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spell', 'unmake-fear', 'Unmake fear', { range: '60 ft', notes: 'Courage returns.', reversible: true, reversedName: 'Make fear' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['unmake-fear'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Wenna Rook', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1,
    hp_current: 6,
    hp_max: 6,
    fields: { STR: 10 },
    classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }],
    spell_book: ['unmake-fear'],
  });
  world.tables.character_play.push({
    actor_id: actor,
    campaign_id: campaign,
    prepared: [{ spell: 'unmake-fear', level: 1, reversed: true }],
    chosen: null,
    spells_cast: {},
    uses_spent: {},
    ac_override: null,
    form_id: null,
    version: 1,
    rested_once: true,
    pins: [{ kind: 'spell', key: 'unmake-fear' }],
  });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  return user;
}

const cast = () => world.tables.character_play[0]!.spells_cast as Record<string, number>;

describe('a spell memorised reversed (review of PR 1320, finding 1)', () => {
  it('1. the pinned row reads the reversed name, and Cast spends the reversed casting', async () => {
    const user = await wenna();
    const pinned = await screen.findByRole('region', { name: 'Pinned' });
    const button = await within(pinned).findByRole('button', { name: 'Cast Make fear' });
    expect(pinned.querySelector('.hand-row__name')!.textContent).toMatch(/^Make fear/);
    await user.click(button);
    await waitFor(() => expect(cast()['~1:unmake-fear']).toBe(1));
    expect(cast()['1:unmake-fear']).toBeUndefined();
  });

  it('2. the spell sheet of a row memorised reversed is titled by the reversed name, its Cast saying it', async () => {
    const user = await wenna();
    await openTab(user, 'Magic');
    const level = await screen.findByRole('region', { name: 'Spells' });
    await user.click(within(level).getByRole('button', { name: /^Unmake fear/ }));
    const sheet = await screen.findByRole('dialog', { name: 'Make fear, 1 of 1 left today' });
    expect(within(sheet).getByRole('button', { name: 'Cast Make fear' })).toBeTruthy();
  });

  it('3. the light ring lists no row memorised reversed', () => {
    const facts = { packSpells: new Set(['unmake-fear']), lightOf: () => ({ light: 'a lamp' }), choiceOf: (spell: string) => ({ name: spell }) } as never;
    const play = { prepared: [{ spell: 'unmake-fear', level: 1, reversed: true }], spellsCast: {}, chosen: null, pins: [] } as never;
    const character = { spellBook: [], level: 1, creation: {}, classRef: null } as never;
    expect(lightSpellsOf({ setting: { all: [] } as never, figures: { klass: null } as never, character, play, lightUnits: { turn: 10 } as never, served: { withheld: new Set() } as never }, facts)).toEqual([]);
  });
});
