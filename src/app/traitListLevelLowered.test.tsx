// @vitest-environment jsdom
// The level changed on Who they are after the picks of a trait list with set levels (07 `atLevels`, ZS-F5; #2102): the
// picks a lower level no longer gives come off, with what they granted, and the player picks again. Invented content only.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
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
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

/**
 * A campaign where the player proposes the level, with Lamp tricks at these levels. Long wick grants a flask of oil;
 * with `coins`, 20 coins too, and the setting has starting money, so a Gear step. With `hark`, the rules have that skill
 * (its default the number given, or none), Long wick makes it 3, and a field follows it.
 */
function lampWorld(atLevels: number[], { coins = false, hark }: { coins?: boolean; hark?: number | 'no default' } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { startLevel: 'propose' } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] },
    ...(coins ? { startingMoney: '2d6 gp', currency: [{ key: 'gp', label: 'Gold', valueInBase: 10 }] } : {}),
    ...(hark ? { skills: [{ id: 'hark', name: 'Hark', die: 'd6', rollMode: 'equal-or-over', ...(typeof hark === 'number' ? { default: hark } : {}) }] } : {}),
  });
  entry('class', 'lantern-warden', 'Lantern Warden', { progression: Array.from({ length: 9 }, (_, i) => ({ level: i + 1, hitDice: `${i + 1}d8`, saves: {} })) });
  entry('item', 'eel-oil', 'Eel oil', { category: 'gear', weightCoin: 5 });
  entry('fieldTemplate', 'fen-sheet', 'fen-sheet', { appliesTo: 'pc', fields: [{ key: 'STR', label: 'Strength', type: 'number' }, { key: 'tricks', label: 'Tricks', type: 'list', from: 'lamp-tricks' }] });
  entry('traitList', 'lamp-tricks', 'Lamp tricks', {
    atLevels,
    forClasses: ['lantern-warden'],
    entries: [
      { id: 'long-wick', name: 'Long wick', items: [{ itemId: 'eel-oil', qty: 1 }], ...(coins ? { money: 20 } : {}), ...(hark ? { skillTargets: { hark: 3 } } : {}) },
      { id: 'moth-call', name: 'Moth call' },
    ],
  });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const field = { campaign_id: campaign, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, fill: null, required: false, created_at: '2026-10-18T12:00:00Z' };
  world.tables.field_definitions.push({ ...field, id: 'field-STR', key: 'STR', label: 'Strength', type: 'number', field_group: 'Abilities', sort_order: 0 });
  world.tables.field_definitions.push({ ...field, id: 'field-tricks', key: 'tricks', label: 'Tricks', type: 'list', field_group: 'Identity', sort_order: 1, from_list: 'lamp-tricks' });
  if (hark) world.tables.field_definitions.push({ ...field, id: 'field-hark', key: 'hark', label: 'Hark', type: 'number', field_group: 'Skills', sort_order: 2, fill: 'skills.hark' });
  world.signInAs(me);
}

type User = ReturnType<typeof userEvent.setup>;
const reed = () => world.tables.actors.find((a) => a.name === 'Reed')!;
const creation = () => reed().creation as { toFinish?: string[]; traitMoney?: Record<string, number> };
const tricks = () => (reed().fields as { tricks?: string }).tricks ?? '';
const oil = () => world.tables.inventory_lines.filter((l) => l.name === 'Eel oil').length;
const review = () => screen.findAllByRole('button', { name: 'Send to the GM' });
const next = (user: User) => user.click(screen.getByRole('button', { name: 'Next' }));
const back = (user: User) => user.click(screen.getByRole('button', { name: 'Back to the step before' }));
const tap = (user: User, name: RegExp) => user.click(screen.getByRole('checkbox', { name }));
const step = (name: string) => screen.findByRole('heading', { name, level: 1 });
const changeLevel = async (user: User, word: 'More' | 'Less', times: number) => {
  for (let i = 0; i < times; i++) await user.click(screen.getByRole('button', { name: `${word} starting level` }));
};

/** Creation up to Who they are, named and at this level, then Next. */
async function pastWho(level: number): Promise<User> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await next(user);
  await user.click(await screen.findByRole('checkbox', { name: 'Pick Lantern Warden' }));
  await next(user);
  await user.type(await screen.findByLabelText('Name'), 'Reed');
  await changeLevel(user, 'More', level - 1);
  await next(user);
  return user;
}

/** Creation at level 5 up to the Lamp tricks step. */
async function toTricksAtFive(): Promise<User> {
  const user = await pastWho(5);
  await step('Lamp tricks');
  return user;
}

/** From the review: Who they are, two levels down (5 to 3), and Next. */
async function downToThree(user: User) {
  await user.click(screen.getByRole('button', { name: 'Change Who they are' }));
  await screen.findByLabelText('Name');
  await changeLevel(user, 'Less', 2);
  await next(user);
  await waitFor(() => expect(reed().level).toBe(3));
  await review();
}

describe('a level lowered after the picks of a list with set levels', () => {
  // Purpose: the level gives no pick any more, so the pick, the gear it granted and the review's card all go.
  it('takes the pick and its gear off when the level gives none', async () => {
    lampWorld([4, 8]);
    const user = await toTricksAtFive();
    await tap(user, /^Pick Long wick/);
    await next(user);
    await review();
    expect([tricks(), oil()]).toEqual(['long-wick', 1]);
    await downToThree(user);
    await waitFor(() => expect([tricks(), oil()]).toEqual(['', 0]));
    expect(await screen.findByText('Level changed: the Lamp tricks picks are cleared.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Change Lamp tricks' })).toBeNull();
  });

  // Purpose: a field that followed the pick's better chance at a skill (#2662) goes back with the pick: to the rules'
  // number, or to nothing where only the pick gave one; and it is never marked as the player's own.
  it.each([
    [5, '5'],
    ['no default', ''],
  ] as const)('puts the field of a skill back when its pick goes (default: %s)', async (rulesNumber, after) => {
    lampWorld([4, 8], { hark: rulesNumber });
    const harkSaved = () => [String((reed().fields as { hark?: unknown }).hark ?? ''), reed().edited_fields ?? []];
    const user = await toTricksAtFive();
    expect(harkSaved()).toEqual([after, []]);
    await tap(user, /^Pick Long wick/);
    await next(user);
    await review();
    expect(harkSaved()).toEqual(['3', []]);
    await downToThree(user);
    await waitFor(() => expect(tricks()).toBe(''));
    expect(harkSaved()).toEqual([after, []]);
  });

  // Purpose: the level still gives a pick, but fewer: they are picked again, from none.
  it('asks again when the level gives fewer', async () => {
    lampWorld([1, 4, 8]);
    const user = await toTricksAtFive();
    await tap(user, /^Pick Long wick/);
    await tap(user, /^Pick Moth call/);
    await next(user);
    await review();
    expect(tricks()).toBe('long-wick; moth-call');
    await downToThree(user);
    await waitFor(() => expect([tricks(), oil()]).toEqual(['', 0]));
    await user.click(screen.getByRole('button', { name: 'Change Lamp tricks' }));
    await step('Lamp tricks');
    expect(screen.getByRole('checkbox', { name: /^Pick Long wick/ }).getAttribute('aria-checked')).toBe('false');
    await tap(user, /^Pick Moth call/);
    await next(user);
    await waitFor(() => expect(tricks()).toBe('moth-call'));
  });

  // Purpose: put off, then no pick left to make: the review's To finish box does not name the list, nor does the record
  // the GM's card reads.
  it('does not leave a list put off to finish when the level gives none', async () => {
    lampWorld([4, 8]);
    const user = await toTricksAtFive();
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    expect(await screen.findByRole('button', { name: 'Lamp tricks, Do it now' })).toBeTruthy();
    await downToThree(user);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Lamp tricks, Do it now' })).toBeNull());
    expect(creation().toFinish ?? []).toEqual([]);
  });

  // Purpose: put off with one of two picks made, then lowered to a level that gives one: it is made, so nothing is left
  // to finish, on the box, the list's card or the record.
  it('does not leave a list put off to finish when the picks made are all the level gives', async () => {
    lampWorld([1, 4, 8]);
    const user = await toTricksAtFive();
    await tap(user, /^Pick Long wick/);
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    expect(await screen.findByRole('button', { name: 'Lamp tricks, Do it now' })).toBeTruthy();
    await downToThree(user);
    await waitFor(() => expect(creation().toFinish ?? []).toEqual([]));
    await waitFor(() => expect(screen.queryByText(/to finish/i)).toBeNull());
    expect([tricks(), oil()]).toEqual(['long-wick', 1]);
  });

  // Purpose: a level that still gives as many keeps the picks and their gear.
  it('keeps the picks when the level still gives as many', async () => {
    lampWorld([1, 2, 8]);
    const user = await toTricksAtFive();
    await tap(user, /^Pick Long wick/);
    await tap(user, /^Pick Moth call/);
    await next(user);
    await review();
    await downToThree(user);
    expect([tricks(), oil()]).toEqual(['long-wick; moth-call', 1]);
  });

  // Purpose: the level is not saved until Next, so Back to review leaves the level, the picks and the review as saved.
  it('changes nothing when the player goes back to the review', async () => {
    lampWorld([4, 8]);
    const user = await toTricksAtFive();
    await tap(user, /^Pick Long wick/);
    await next(user);
    await review();
    await user.click(screen.getByRole('button', { name: 'Change Who they are' }));
    await screen.findByLabelText('Name');
    await changeLevel(user, 'Less', 2);
    await user.click(screen.getByRole('button', { name: 'Back to review' }));
    await review();
    expect(screen.getByRole('button', { name: 'Change Lamp tricks' })).toBeTruthy();
    expect([reed().level, tricks(), oil()]).toEqual([5, 'long-wick', 1]);
  });

  // Purpose: the gear can't be taken back (a lost connection): nothing is changed and the step says so, so the next Next
  // does all of it. The pick is never left off with its gear still in the pack.
  it('stops with the picks still there when their gear cannot be taken back, and Next tries again', async () => {
    lampWorld([4, 8]);
    const user = await toTricksAtFive();
    await tap(user, /^Pick Long wick/);
    await next(user);
    await review();
    await user.click(screen.getByRole('button', { name: 'Change Who they are' }));
    await screen.findByLabelText('Name');
    await changeLevel(user, 'Less', 2);
    world.failTable('inventory_lines', 'The connection dropped.');
    await next(user);
    expect(await screen.findByText(/Couldn't take the old gear back/)).toBeTruthy();
    expect([reed().level, tricks(), oil()]).toEqual([5, 'long-wick', 1]);
    world.failTable('inventory_lines', null);
    await next(user);
    await waitFor(() => expect([reed().level, tricks(), oil()]).toEqual([3, '', 0]));
  });
});

describe('a level changed on another device', () => {
  // Purpose: the review goes by the draft as it reads it now: at level 3 the list gives no pick, so its card goes; back
  // at level 5 it is asked for again, though this device never changed the level.
  it('shows the lists the saved level gives, read again each time the review opens', async () => {
    lampWorld([4, 8]);
    const user = await toTricksAtFive();
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    expect(await screen.findByRole('button', { name: 'Lamp tricks, Do it now' })).toBeTruthy();
    const thereAndBack = async () => {
      await user.click(screen.getByRole('button', { name: 'Change Who they are' }));
      await screen.findByLabelText('Name');
      await user.click(screen.getByRole('button', { name: 'Back to review' }));
      await review();
    };
    reed().level = 3;
    await thereAndBack();
    expect(screen.queryByRole('button', { name: 'Lamp tricks, Do it now' })).toBeNull();
    reed().level = 5;
    await thereAndBack();
    expect(screen.getByRole('button', { name: 'Lamp tricks, Do it now' })).toBeTruthy();
  });
});

describe('a level changed on the walk back to Who they are', () => {
  // Purpose: two ticked and not saved, then a level that gives one: the step opens with none ticked, so never two saved.
  it('drops the picks ticked and not saved when they are more than the level gives', async () => {
    lampWorld([1, 4, 8]);
    const user = await toTricksAtFive();
    await tap(user, /^Pick Long wick/);
    await tap(user, /^Pick Moth call/);
    await back(user);
    await screen.findByLabelText('Name');
    await changeLevel(user, 'Less', 2);
    await next(user);
    await step('Lamp tricks');
    expect(screen.getAllByRole('checkbox', { name: /^Pick / }).map((box) => box.getAttribute('aria-checked'))).toEqual(['false', 'false']);
    await tap(user, /^Pick Moth call/);
    await next(user);
    await waitFor(() => expect(tricks()).toBe('moth-call'));
  });

  // Purpose: the coins a cleared pick granted stay off when Gear, walked after it, saves the whole creation record; and
  // the list's step is not walked, as the level gives no pick.
  it('does not put the coins of a cleared pick back at the Gear step', async () => {
    lampWorld([4, 8], { coins: true });
    const user = await pastWho(5);
    await step('Gear');
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    await step('Lamp tricks');
    await tap(user, /^Pick Long wick/);
    await next(user);
    await review();
    expect(creation().traitMoney).toEqual({ 'lamp-tricks': 20 });
    // The review's own Back walks the steps: Lamp tricks, Gear, Who they are.
    await user.click(screen.getAllByRole('button', { name: 'Back' }).at(-1)!);
    await step('Lamp tricks');
    await back(user);
    await step('Gear');
    await back(user);
    await screen.findByLabelText('Name');
    await changeLevel(user, 'Less', 2);
    await next(user);
    await step('Gear');
    expect(creation().traitMoney).toBeUndefined();
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    await review();
    expect(creation().traitMoney).toBeUndefined();
    expect([tricks(), oil()]).toEqual(['', 0]);
  });

  // Purpose: the level lowered and never saved does not decide the review, reached by Back through the guided steps: the
  // draft is still at level 5, so its pick is still asked for.
  it('asks for the pick of the saved level when the player walks back to the review', async () => {
    lampWorld([4, 8]);
    const user = await toTricksAtFive();
    await back(user);
    await screen.findByLabelText('Name');
    await changeLevel(user, 'Less', 2);
    for (let i = 0; i < 6 && !screen.queryByRole('button', { name: 'Send to the GM' }); i++) {
      const at = screen.getByRole('heading', { level: 1 }).textContent;
      await user.click(screen.getAllByRole('button', { name: /^Back( to the step before)?$/ }).at(-1)!);
      await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).not.toBe(at));
    }
    await review();
    expect(reed().level).toBe(5);
    expect(screen.getByRole('button', { name: 'Change Lamp tricks' })).toBeTruthy();
  });

  // Purpose: a level raised to the list's first level brings its step in, though the walk was set without it.
  it("walks a list's step the raised level gives", async () => {
    lampWorld([4, 8], { coins: true });
    const user = await pastWho(3);
    await step('Gear');
    await back(user);
    await screen.findByLabelText('Name');
    await changeLevel(user, 'More', 1);
    await next(user);
    await step('Gear');
    await user.click(screen.getByRole('button', { name: 'Decide later' }));
    await step('Lamp tricks');
  });
});
