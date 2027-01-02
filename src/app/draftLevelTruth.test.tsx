// @vitest-environment jsdom
// A draft's level is the one saved on it (#2102). A level changed on Who they are and never saved leaves nothing behind,
// whatever way the player leaves the step; and a draft opened again keeps its own level, not the campaign's starting one.
// Each way out is checked twice: the review shows the figures of the saved level, and the next change of level moves
// the figures the rules fill, which would stay behind if the app took them for figures the player typed. Invented content.
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

/** Holds back the campaign's new-character rules until it is let go; null lets them through at once. */
const late = vi.hoisted(() => ({ rules: null as Promise<void> | null }));

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

vi.mock('../core/campaignCommands.ts', async (original) => {
  const real = await original<typeof import('../core/campaignCommands.ts')>();
  return {
    ...real,
    loadNewCharacterRules: async (...args: Parameters<typeof real.loadNewCharacterRules>) => {
      const found = await real.loadNewCharacterRules(...args);
      await late.rules;
      return found;
    },
  };
});

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  late.rules = null;
  forgetFileLinks();
  forgetCampaignSetting();
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
  sessionStorage.clear();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

afterEach(cleanup);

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
  const progression = (more: number) => Array.from({ length: 9 }, (_, i) => ({ level: i + 1, hitDice: `${i + 1}d8`, attack: i + 1 + more, saves: {} }));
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
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const changeLevel = async (user: User, word: 'More' | 'Less', times: number) => {
  for (let i = 0; i < times; i++) await press(user, `${word} starting level`);
};
/** The attack the review's Derived values show. */
const attackShown = () => screen.getByRole('button', { name: /^Attack -?\d+: how it's worked out$/ }).getAttribute('aria-label') ?? '';

/** A Lantern Warden, Reed, made at level 5, up to the review. */
async function toReview(): Promise<User> {
  wardenWorld();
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
  await press(user, 'Next');
  await review();
  expect(saved()).toEqual([5, 5, []]);
  return user;
}

/** Who they are, from the review's Change, two levels down (5 to 3) and not saved. */
async function lowered(user: User) {
  await press(user, 'Change Who they are');
  await screen.findByLabelText('Name');
  await changeLevel(user, 'Less', 2);
}

/** The review's own Back: Who they are, walked back to; two levels down, not saved; then Back into the guided steps. */
async function walkedBack(user: User) {
  await press(user, 'Back');
  await screen.findByLabelText('Name');
  await changeLevel(user, 'Less', 2);
  await press(user, /^Back( to the step before)?$/);
  await waitFor(() => expect(screen.queryByLabelText('Name')).toBeNull());
}

/** This button, step after step, until the review is on screen. */
async function onwards(user: User, button: string | RegExp) {
  for (let i = 0; i < 6 && !screen.queryByRole('button', { name: 'Send to the GM' }); i++) {
    const at = heading();
    await press(user, button);
    await waitFor(() => expect(heading()).not.toBe(at));
  }
}

/** Reed opened again from Your characters. */
async function openAgain(user: User) {
  await user.click(await screen.findByRole('button', { name: 'Open Reed' }));
  await review();
}

/** Each way back to the review that does not save the level changed on Who they are. */
const WAYS: { way: string; go: (user: User) => Promise<void> }[] = [
  {
    way: 'Back to review',
    go: async (user) => {
      await lowered(user);
      await press(user, 'Back to review');
    },
  },
  {
    way: 'Back through the guided steps to the review',
    go: async (user) => {
      await walkedBack(user);
      await onwards(user, /^Back( to (the step before|review))?$/);
    },
  },
  {
    // The Undo goes at the next tap, so no level can be changed before it: here it is the class's figures that must go.
    way: 'the Undo of a class change',
    go: async (user) => {
      await press(user, 'Change Race and class');
      await user.click(await screen.findByRole('checkbox', { name: 'Pick Reed Smith' }));
      await press(user, 'Next');
      await waitFor(() => expect(saved()).toEqual([5, 15, []]));
      await user.click(await screen.findByRole('button', { name: 'Undo' }));
      await waitFor(() => expect(saved()).toEqual([5, 5, []]));
    },
  },
  {
    way: 'leaving, then opening the draft again',
    go: async (user) => {
      await lowered(user);
      await press(user, 'More');
      await press(user, /^Save and leave/);
      await openAgain(user);
    },
  },
];

/**
 * After this way out the draft is as saved, the review shows the attack of level 5, and a level changed and saved next
 * moves the attack with it, with no mark that the player typed it.
 */
async function leavesNothing(go: (user: User) => Promise<void>) {
  const user = await toReview();
  await go(user);
  await review();
  expect(saved()).toEqual([5, 5, []]);
  expect(attackShown()).toContain('Attack 5:');
  await press(user, 'Change Who they are');
  await screen.findByLabelText('Name');
  await changeLevel(user, 'Less', 1);
  await press(user, 'Next');
  await waitFor(() => expect(saved()).toEqual([4, 4, []]));
  await review();
  expect(attackShown()).toContain('Attack 4:');
}

describe("a level changed on Who they are and not saved: the draft's own level stays", () => {
  // Purpose: each way back to the review leaves nothing of the level that was not saved (`leavesNothing`).
  it.each(WAYS)('$way', async ({ go }) => leavesNothing(go));

  // Purpose: the same for the walk back into the guided steps and forward again, which ends by saving the draft's choices.
  it('Back into the guided steps, then forward to the review', async () =>
    leavesNothing(async (user) => {
      await walkedBack(user);
      await onwards(user, 'Next');
    }));
});

describe("the class's highest level", () => {
  // Purpose: the guided steps never raise a proposed level above the class's highest (#2635); a draft saved above it
  // stands as saved on the review, and Who they are opens it at the highest and saves that.
  it('stops More, and brings down a draft saved above it', async () => {
    const user = await toReview();
    (world.tables.library_entries.find((e) => e.pack_entry_id === 'lantern-warden')!.data as Record<string, unknown>).maxLevel = 4;
    await press(user, 'Save and leave');
    forgetCampaignSetting();
    await openAgain(user);
    expect(attackShown()).toContain('Attack 5:');
    await press(user, 'Change Who they are');
    await screen.findByLabelText('Name');
    await changeLevel(user, 'More', 1);
    expect(await screen.findByText('Level 4 is the highest for a Lantern Warden.')).toBeTruthy();
    await press(user, 'Next');
    await waitFor(() => expect(saved()).toEqual([4, 4, []]));
  });
});

describe('a draft opened again', () => {
  // Purpose: the campaign's starting level (1) read after the draft does not take the place of the draft's own (5): the
  // review shows the attack of level 5, and Who they are opens at 5.
  it("keeps its own level when the campaign's starting level is read last", async () => {
    const user = await toReview();
    await press(user, 'Save and leave');
    let letGo = () => {};
    late.rules = new Promise((resolve) => (letGo = resolve));
    await openAgain(user);
    letGo();
    // Nothing on the review says that the rules are in: a turn of the clock lets the screen draw them.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(attackShown()).toContain('Attack 5:');
    await press(user, 'Change Who they are');
    await screen.findByLabelText('Name');
    await changeLevel(user, 'More', 1);
    await press(user, 'Next');
    await waitFor(() => expect(saved()).toEqual([6, 6, []]));
  });
});
