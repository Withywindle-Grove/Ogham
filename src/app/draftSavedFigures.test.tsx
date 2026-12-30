// @vitest-environment jsdom
// A draft's saved figures, told apart by the draft's own marks (#2102). A filled figure with no mark is one the rules gave,
// also when the pack has changed since the draft was saved: it is never marked as typed, and it follows the level; a
// marked one stays. And a level tapped while the step saves changes nothing. The draft's level itself:
// draftLevelTruth.test.tsx. Invented content only.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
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
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

/** Levels 1 to 9 of a class whose attack is its level and this many more. */
const progression = (more: number) => Array.from({ length: 9 }, (_, i) => ({ level: i + 1, hitDice: `${i + 1}d8`, attack: i + 1 + more, saves: {} }));

/** A campaign where the player proposes the level. The Lantern Warden's attack is its level, the Reed Smith's its level and 10. */
function wardenWorld() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { startLevel: 'propose' } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] } });
  entry('hook', 'by-level', 'By level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['attack'] });
  entry('class', 'lantern-warden', 'Lantern Warden', { progression: progression(0) });
  entry('class', 'reed-smith', 'Reed Smith', { progression: progression(10) });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const field = { campaign_id: campaign, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, required: false, created_at: '2026-10-18T12:00:00Z', type: 'number' };
  world.tables.field_definitions.push({ ...field, id: 'field-STR', key: 'STR', label: 'Strength', fill: null, field_group: 'Abilities', sort_order: 0 });
  world.tables.field_definitions.push({ ...field, id: 'field-attack', key: 'attack', label: 'Attack', fill: 'attack', field_group: 'Combat', sort_order: 1 });
  world.signInAs(me);
}

type User = ReturnType<typeof userEvent.setup>;
const reed = () => world.tables.actors.find((a) => a.name === 'Reed')!;
/** The level, the attack and the marks of figures typed by hand, as saved. */
const saved = () => [reed().level, Number((reed().fields as { attack?: unknown }).attack), reed().edited_fields ?? []];
const review = () => screen.findAllByRole('button', { name: 'Send to the GM' });
const press = (user: User, name: string | RegExp) => user.click(screen.getAllByRole('button', { name }).at(-1)!);
const changeLevel = async (user: User, word: 'More' | 'Less', times: number) => {
  for (let i = 0; i < times; i++) await press(user, `${word} starting level`);
};

/** A Lantern Warden, Reed, at level 5 on Who they are, not saved yet. */
async function toWho(): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await press(user, 'Next');
  await user.click(await screen.findByRole('checkbox', { name: 'Pick Lantern Warden' }));
  await press(user, 'Next');
  await user.type(await screen.findByLabelText('Name'), 'Reed');
  await changeLevel(user, 'More', 4);
  return user;
}

/** Reed saved, with this attack and these marks; then the pack gives the Lantern Warden one more at each level, and the draft is opened again. */
async function openedAfterThePackChanged(attack: number, marks: string[]): Promise<User> {
  wardenWorld();
  const user = await toWho();
  await press(user, 'Next');
  await review();
  await press(user, 'Save and leave');
  Object.assign(reed(), { fields: { ...(reed().fields as object), attack }, edited_fields: marks });
  const warden = world.tables.library_entries.find((e) => e.pack_entry_id === 'lantern-warden')!;
  Object.assign(warden, { data: { ...(warden.data as object), progression: progression(1) } });
  world.tables.packs[0]!.updated_at = '2026-10-19T12:00:00Z';
  forgetCampaignSetting();
  await user.click(await screen.findByRole('button', { name: 'Open Reed' }));
  await review();
  return user;
}

const changeWho = async (user: User) => {
  await press(user, 'Change Who they are');
  await screen.findByLabelText('Name');
};

describe('a draft saved before the pack changed', () => {
  // Purpose: Who they are saved again with nothing changed marks no figure as typed, though the rules now give another.
  it('marks no figure the player did not type', async () => {
    const user = await openedAfterThePackChanged(5, []);
    await changeWho(user);
    await press(user, 'Next');
    await review();
    expect(saved()).toEqual([5, 5, []]);
  });

  // Purpose: a figure of the rules, old as it is, follows a change of level: level 6 gives 7 now.
  it('moves a figure of the rules with the level', async () => {
    const user = await openedAfterThePackChanged(5, []);
    await changeWho(user);
    await changeLevel(user, 'More', 1);
    await press(user, 'Next');
    await review();
    expect(saved()).toEqual([6, 7, []]);
  });

  // Purpose: the figure the player typed, marked on the draft, stays through a change of level, with its mark.
  it('keeps a figure the player typed', async () => {
    const user = await openedAfterThePackChanged(9, ['attack']);
    await changeWho(user);
    await changeLevel(user, 'More', 1);
    await press(user, 'Next');
    await review();
    expect(saved()).toEqual([6, 9, ['attack']]);
  });

  // Purpose: a change of class reads the draft the same way: the old class's figure goes, and the new class's comes.
  it("takes the new class's figure on a change of class", async () => {
    const user = await openedAfterThePackChanged(5, []);
    await press(user, 'Change Race and class');
    await user.click(await screen.findByRole('checkbox', { name: 'Pick Reed Smith' }));
    await press(user, 'Next');
    await waitFor(() => expect(saved()).toEqual([5, 15, []]));
  });
});

describe('Who they are, while it saves', () => {
  // Purpose: a level tapped while the step saves changes nothing: walked back to from the next step (a trait list, added
  // here) and saved again, no figure is marked.
  it('takes no level while it saves', async () => {
    wardenWorld();
    const campaign = world.tables.campaigns.find((c) => c.name === 'The Ash Barrows')!;
    world.tables.library_entries.push({ id: 'entry-past', pack_id: 'pack-fen', kind: 'traitList', pack_entry_id: 'past', name: 'Past', data: { id: 'past', name: 'Past', entries: [{ id: 'eel-catcher', name: 'Eel catcher' }] } });
    world.tables.field_definitions.push({ campaign_id: campaign.id, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, required: false, created_at: '2026-10-18T12:00:00Z', id: 'field-past', key: 'past', label: 'Past', type: 'list', fill: null, field_group: 'Identity', sort_order: 2, from_list: 'past' });
    const user = await toWho();
    const [next, less] = [screen.getByRole('button', { name: 'Next' }), screen.getByRole('button', { name: 'Less starting level' })];
    fireEvent.click(next);
    fireEvent.click(less);
    await screen.findByRole('heading', { name: 'Past', level: 1 });
    await press(user, 'Back to the step before');
    await screen.findByLabelText('Name');
    await press(user, 'Next');
    await screen.findByRole('heading', { name: 'Past', level: 1 });
    expect(saved()).toEqual([5, 5, []]);
  });
});
