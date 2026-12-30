// @vitest-environment jsdom
// The hit points saved on a draft stay through every walk back to Who they are (#2124). Once saved, the box is empty and
// the saved figure stands ("Now 20 hit points") until a new roll is typed and saved: neither the average nor a roll that
// was left unsaved takes its place, and each saved roll is in the log once. Invented content only.
import { cleanup, render, screen } from '@testing-library/react';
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

/** A campaign that asks for hit points, with a class of a d8 a level; `list` adds a step after Who they are ("Past"), `money` the Gear step. */
function wardenWorld(list: boolean, money: boolean) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('wren@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, me, 'player');
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { settings: { startLevel: 'propose', hpRequired: true } });
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', { abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }], abilityModifiers: { STR: [{ range: '3-18', melee: 0 }] }, ...(money ? { startingMoney: '2d6 gp', currency: [{ key: 'gp', label: 'Gold', valueInBase: 10 }] } : {}) });
  entry('hook', 'by-level', 'By level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice'] });
  const progression = Array.from({ length: 9 }, (_, i) => ({ level: i + 1, hitDice: `${i + 1}d8`, saves: {} }));
  entry('class', 'lantern-warden', 'Lantern Warden', { progression });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const field = { campaign_id: campaign, applies_to: 'pc', choices: [], show_on_card: false, hidden: false, required: false, created_at: '2026-10-18T12:00:00Z', fill: null };
  world.tables.field_definitions.push({ ...field, id: 'field-STR', key: 'STR', label: 'Strength', type: 'number', field_group: 'Abilities', sort_order: 0 });
  if (list) {
    entry('traitList', 'past', 'Past', { entries: [{ id: 'eel-catcher', name: 'Eel catcher' }] });
    world.tables.field_definitions.push({ ...field, id: 'field-past', key: 'past', label: 'Past', type: 'list', field_group: 'Identity', sort_order: 2, from_list: 'past' });
  }
  world.signInAs(me);
}

type User = ReturnType<typeof userEvent.setup>;
const reed = () => world.tables.actors.find((a) => a.name === 'Reed')!;
/** The hit points saved, and every hit point roll in the log. */
const saved = () => [reed().hp_max, world.tables.rolls.filter((r) => r.purpose === 'hp').map((r) => r.result)];
const markedAverage = () => (reed().creation as { hpAverage?: boolean }).hpAverage === true;
const press = (user: User, name: string | RegExp) => user.click(screen.getAllByRole('button', { name }).at(-1)!);
const review = () => screen.findAllByRole('button', { name: 'Send to the GM' });
const past = () => screen.findByRole('heading', { name: 'Past', level: 1 });
const gear = () => screen.findByRole('heading', { name: 'Gear', level: 1 });
const who = () => screen.findByLabelText('Name');
const box = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Hit points' });
const type = async (user: User, roll: string) => {
  await user.clear(box());
  await user.type(box(), roll);
};
const changeLevel = async (user: User, word: 'More' | 'Less', times: number) => {
  for (let i = 0; i < times; i++) await press(user, `${word} starting level`);
};
const goBack = (user: User) => press(user, /^Back( to the step before)?$/);
const back = async (user: User) => {
  await goBack(user);
  await who();
};

/** Reed at level 5 on Who they are, with this roll typed (none: the average left as it is), and Next tapped. */
async function made({ list, roll, money = false }: { list: boolean; roll: string | null; money?: boolean }): Promise<User> {
  wardenWorld(list, money);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await user.click(await screen.findByRole('button', { name: 'Create your character' }));
  await user.click(await screen.findByRole('button', { name: /^Guided/ }));
  await user.type(await screen.findByRole('textbox', { name: 'Strength' }), '12');
  await press(user, 'Next');
  await user.click(await screen.findByRole('checkbox', { name: 'Pick Lantern Warden' }));
  await press(user, 'Next');
  await user.type(await who(), 'Reed');
  await changeLevel(user, 'More', 4);
  if (roll !== null) await type(user, roll);
  await press(user, 'Next');
  await (list ? past() : money ? gear() : review());
  return user;
}

describe('hit points on the walk back', () => {
  // Purpose: the second walk back shows and saves the roll of 20, never the average of 5d8 (22).
  it('keeps the roll on a second walk back', async () => {
    const user = await made({ list: true, roll: '20' });
    await back(user);
    await press(user, 'Next');
    await past();
    await back(user);
    expect(screen.getByText(/Now 20 hit points/)).toBeTruthy();
    await press(user, 'Next');
    await past();
    expect(saved()).toEqual([20, [20]]);
  });

  // Purpose: a draft opened again keeps its roll on its first walk back from the review.
  it('keeps the roll when the draft is opened again', async () => {
    const user = await made({ list: true, roll: '20' });
    await user.click(screen.getByRole('checkbox', { name: 'Pick Eel catcher' }));
    await press(user, 'Next');
    await review();
    await press(user, 'Save and leave');
    await user.click(await screen.findByRole('button', { name: 'Open Reed' }));
    await review();
    await goBack(user);
    await past();
    await back(user);
    expect(screen.getByText(/Now 20 hit points/)).toBeTruthy();
    await press(user, 'Next');
    await past();
    expect(saved()).toEqual([20, [20]]);
  });

  // Purpose: a new roll typed on the walk back is saved and logged once, however often the step is walked again.
  it('logs a changed roll once', async () => {
    const user = await made({ list: true, roll: '20' });
    await back(user);
    await type(user, '31');
    await press(user, 'Next');
    await past();
    await back(user);
    expect(box().value).toBe('');
    await press(user, 'Next');
    await past();
    expect(saved()).toEqual([31, [20, 31]]);
  });

  // Purpose: a roll changed from the review is logged once, though the step is opened from there and saved again.
  it('logs a roll changed from the review once', async () => {
    const user = await made({ list: false, roll: '20' });
    await press(user, 'Change Who they are');
    await who();
    await type(user, '31');
    await press(user, 'Next');
    await review();
    await press(user, 'Change Who they are');
    await who();
    await press(user, 'Next');
    await review();
    expect(saved()).toEqual([31, [20, 31]]);
  });

  // Purpose: the average left as it was stays the average, with its mark and no roll in the log.
  it('keeps the average and its mark', async () => {
    const user = await made({ list: true, roll: null });
    await back(user);
    await press(user, 'Next');
    await past();
    await back(user);
    await press(user, 'Next');
    await past();
    expect([...saved(), markedAverage()]).toEqual([22, [], true]);
  });
});

describe('a roll typed and not saved', () => {
  /** On Who they are from the review: level 3 and a 9 typed, then back to the review without saving. */
  async function leftUnsaved(list = false): Promise<User> {
    const user = await made({ list, roll: '20' });
    if (list) {
      await user.click(screen.getByRole('checkbox', { name: 'Pick Eel catcher' }));
      await press(user, 'Next');
      await review();
    }
    await press(user, 'Change Who they are');
    await who();
    await changeLevel(user, 'Less', 2);
    await type(user, '9');
    await press(user, 'Back to review');
    await review();
    return user;
  }

  // Purpose: the review's own Back opens Who they are with the saved 20, and Next saves no 9.
  it("is gone on the review's Back", async () => {
    const user = await leftUnsaved();
    await back(user);
    expect(screen.getByText(/Now 20 hit points/)).toBeTruthy();
    await press(user, 'Next');
    await review();
    expect(saved()).toEqual([20, [20]]);
  });

  // Purpose: the same with a step after Who they are, which the review's Back opens first: the saved 20 stands there too.
  it("is gone on the review's Back through a later step", async () => {
    const user = await leftUnsaved(true);
    await goBack(user);
    await past();
    await back(user);
    expect(screen.getByText(/Now 20 hit points/)).toBeTruthy();
    await press(user, 'Next');
    await past();
    expect(saved()).toEqual([20, [20]]);
  });

  // Purpose: a 9 typed on a walked-back Who they are, then Back to the steps before it: forward again, the saved 20 stands.
  it('is gone on the Back to the steps before Who they are', async () => {
    const user = await made({ list: true, roll: '20' });
    await back(user);
    await type(user, '9');
    await goBack(user);
    await screen.findByRole('checkbox', { name: /Lantern Warden/ });
    await press(user, 'Next');
    await who();
    expect(screen.getByText(/Now 20 hit points/)).toBeTruthy();
    await press(user, 'Next');
    await past();
    expect(saved()).toEqual([20, [20]]);
  });

  // Purpose: the review's Change opens the step with an empty box, and Next saves and logs no 9.
  it("is gone on the review's Change", async () => {
    const user = await leftUnsaved();
    await press(user, 'Change Who they are');
    await who();
    expect(box().value).toBe('');
    await press(user, 'Next');
    await review();
    expect(saved()).toEqual([20, [20]]);
  });
});

describe('the average mark, with a Gear step next', () => {
  // Purpose: a roll typed over the saved average takes the mark off, and the Gear step, which writes the whole record,
  // does not put it back.
  it('stays off after Gear is saved', async () => {
    const user = await made({ list: false, roll: null, money: true });
    expect(markedAverage()).toBe(true);
    await back(user);
    await type(user, '20');
    await press(user, 'Next');
    await gear();
    expect(markedAverage()).toBe(false);
    await press(user, 'Next');
    await review();
    expect([...saved(), markedAverage()]).toEqual([20, [20], false]);
  });
});
