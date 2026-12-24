// @vitest-environment jsdom
// A trait list with set levels at creation (07 `atLevels` with `forClasses`, ZS-F5): a character of a named class picks
// one entry for each listed level at or below the starting level; a list whose first level is not reached, or that is
// for other classes, is not asked. The To finish card asks for the same count. Invented content only (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openFullSheetFromMenu } from '../testing/openFullSheet.ts';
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
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

type User = ReturnType<typeof userEvent.setup>;

/** A campaign that starts at `level`, with the list Lamp tricks (three entries) and the sheet field that keeps it. */
function lampWorld(level: number, list: Record<string, unknown> = { atLevels: [1, 4, 8], forClasses: ['lantern-warden'] }) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { startLevel: 'fixed', startLevelFixed: level } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] } });
  const progression = Array.from({ length: 9 }, (_, i) => ({ level: i + 1, hitDice: `${i + 1}d8`, saves: {} }));
  entry('class', 'lantern-warden', 'Lantern Warden', { progression });
  entry('class', 'reed-smith', 'Reed Smith', { progression });
  entry('fieldTemplate', 'fen-sheet', 'fen-sheet', { appliesTo: 'pc', fields: [{ key: 'STR', label: 'Strength', type: 'number' }, { key: 'tricks', label: 'Tricks', type: 'list', from: 'lamp-tricks' }] });
  entry('traitList', 'lamp-tricks', 'Lamp tricks', {
    notes: 'What the lamp has taught you.',
    ...list,
    entries: [
      { id: 'long-wick', name: 'Long wick', blurb: 'The lamp burns on.' },
      { id: 'moth-call', name: 'Moth call', blurb: 'Moths come to you.' },
      { id: 'soot-hand', name: 'Soot hand', blurb: 'You leave no mark.' },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const field = { campaign_id: campaign, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' };
  world.tables.field_definitions.push({ ...field, id: 'field-STR', key: 'STR', label: 'Strength', type: 'number', field_group: 'Abilities', sort_order: 0 });
  world.tables.field_definitions.push({ ...field, id: 'field-tricks', key: 'tricks', label: 'Tricks', type: 'list', field_group: 'Identity', sort_order: 1, from_list: 'lamp-tricks' });
  world.signInAs(me);
  return { me, campaign };
}

/** Creation up to the first step after Who they are, for a character of the class. */
async function pastWho(klass: string): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(await screen.findByRole('checkbox', { name: `Pick ${klass}` }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Who they are' });
  await user.type(screen.getByLabelText('Name'), 'Reed');
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
  return user;
}

const reed = () => world.tables.actors.find((a) => a.name === 'Reed')!;
const tricks = () => (reed().fields as { tricks?: string }).tricks;

describe('a trait list with set levels, at creation', () => {
  // Purpose: at level 5, a list with levels 1, 4 and 8 asks for two picks (levels 1 and 4), Next waits for both, and the
  // sheet field keeps both.
  it.fails('a character made at level 5 picks one entry for each listed level reached', async () => {
    lampWorld(5);
    const user = await pastWho('Lantern Warden');
    await screen.findByRole('heading', { name: 'Lamp tricks' });
    expect(screen.getByText('0 of 2 picked')).toBeTruthy();
    await user.click(screen.getByRole('checkbox', { name: /^Pick Long wick/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Pick Moth call/ }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(tricks()).toBe('long-wick; moth-call'));
  });

  // Purpose: the list is for the classes it names; a character of another class is not asked, at any level.
  it.fails('a character of a class the list does not name is not asked', async () => {
    lampWorld(5);
    await pastWho('Reed Smith');
    // The review comes straight after Who they are.
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(screen.queryByText('Lamp tricks')).toBeNull();
  });

  // Purpose: a character made below the first listed level has no pick yet; level-up asks when the level comes.
  it.fails('a character made below the first listed level is not asked', async () => {
    lampWorld(1, { atLevels: [4, 8], forClasses: ['lantern-warden'] });
    await pastWho('Lantern Warden');
    // The review comes straight after Who they are.
    await screen.findAllByRole('button', { name: 'Send to the GM' });
    expect(screen.queryByText('Lamp tricks')).toBeNull();
  });

  // Purpose: put off at creation, the To finish card asks for the same count, and keeps the pick a later level made.
  it.fails('the To finish card asks for a pick for each listed level reached', async () => {
    const { me, campaign } = lampWorld(5);
    const id = world.addCharacter(campaign, 'Reed', { ownerId: me });
    Object.assign(world.tables.actors.find((a) => a.id === id)!, { level: 5, classes: [{ classRef: 'lantern-warden', level: 5, xp: 0 }], fields: { tricks: 'soot-hand' }, creation: { toFinish: ['lamp-tricks'] } });
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await user.click(await screen.findByRole('button', { name: 'Open Reed' }));
    await openFullSheetFromMenu(user);
    await user.click(within(await screen.findByRole('region', { name: 'To finish' })).getByRole('button', { name: /Lamp tricks/ }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Lamp tricks' }));
    expect(dialog.getByText('1 of 2 picked')).toBeTruthy();
    await user.click(dialog.getByRole('checkbox', { name: /^Pick Long wick/ }));
    await user.click(dialog.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(tricks()).toBe('soot-hand; long-wick'));
  });
});
