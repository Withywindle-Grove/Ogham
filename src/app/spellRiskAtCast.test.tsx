// @vitest-environment jsdom
// A caster's spell that may fail after a bad night or a watch (#2426; docs/specs/big-test-repairs.md, BT11), in the spell's
// pop-up, clicked through against the stand-in database. Invented setting, spells and words. The tests, purpose first:
//   - The setting's words stand over Cast, from the Magic tab and from a pinned spell, for a spell with one way and for one
//     with two; the app rolls nothing and Cast works as ever.
//   - No line with no risk, for a spell only to read, or after the expedition; nothing is asked of the database where the
//     setting has no such rule.
//   - A read that fails says nothing.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { openTab } from '../testing/playerTabs.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
beforeEach(() => {
  world = createFakeDb();
  forgetCampaignSetting();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const WORDS = 'Roll 1d8 for each spell you cast. On a 1 it fizzles.';
const RULE = { after: ['badRest', 'watch'], text: WORDS };

/** Wenna, a caster, has Glimmer and the two-way Mire grip ready and pinned. `reason`: her risk; `rule`: the setting's. */
async function wenna({ reason = 'watch' as string | null, rule = RULE as object | null, over = false, unread = false } = {}) {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const me = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  const sleep = { id: 'sleep', name: 'Sleep', icon: 'rest', kind: 'note', onBadRest: [{ condition: 'weary' }], ...(rule ? { spellRisk: rule } : {}) };
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    abilities: [{ key: 'STR', short: 'Strength', name: 'Strength' }],
    exploration: { modes: [{ id: 'creep', name: 'Creeping', step: { value: 1, unit: 'turn' }, procedure: [], checks: [], camp: { procedure: [sleep] } }] },
  });
  entry('class', 'reed-reader', 'Reed-reader', {
    spellcasting: { listId: 'fen-list', type: 'book', castingType: 'arcane', recover: 'restAndStudy' },
    progression: [{ level: 1, hitDice: '1d8', thac0: 19, spellSlots: [3] }],
  });
  entry('hook', 'fill-level', 'fill-level', { kind: 'fill', when: 'levelUp', from: 'classProgression', target: ['hitDice', 'attack', 'spellSlots'] });
  entry('spell', 'glimmer', 'Glimmer', { range: '30 ft', notes: 'A small green light.' });
  entry('spell', 'mire-grip', 'Mire grip', { range: '60 ft', notes: 'The mud holds.', reversible: true, reversedName: 'Mire release' });
  entry('spellList', 'fen-list', 'Fen spells', { levels: [{ level: 1, spells: ['glimmer', 'mire-grip'] }] });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
  const actor = world.addCharacter(campaign, 'Wenna Rook', { ownerId: me });
  Object.assign(world.tables.actors.find((a) => a.id === actor)!, {
    level: 1, hp_current: 6, hp_max: 6, fields: { STR: 10 }, classes: [{ classRef: 'reed-reader', level: 1, xp: 0 }], spell_book: ['glimmer', 'mire-grip'],
  });
  world.tables.character_play.push({
    actor_id: actor, campaign_id: campaign, prepared: [{ spell: 'glimmer', level: 1 }, { spell: 'mire-grip', level: 1 }], chosen: null, spells_cast: {}, uses_spent: {}, ac_override: null,
    form_id: null, version: 1, rested_once: true, pins: [{ kind: 'spell', key: 'glimmer' }, { kind: 'spell', key: 'mire-grip' }],
  });
  const trip = 'expedition-1';
  world.tables.expeditions.push({ id: trip, campaign_id: campaign, session_id: null, mode: 'creep', started_at: 0, ended_at: over ? 600 : null, who_went: [actor], summary: null, undone: false, version: 1, created_at: '2026-10-18T12:00:00Z' });
  if (reason) world.tables.spell_risks.push({ id: 'risk-1', campaign_id: campaign, actor_id: actor, reason, expedition_id: trip });
  world.addMember(campaign, me, 'player', actor);
  world.signInAs(me);
  const from = world.db.from.bind(world.db);
  const failed = { data: null, error: { message: 'Failed to fetch' } };
  const broken: object = new Proxy({}, { get: (_, key) => (key === 'then' ? (done: (v: unknown) => void) => done(failed) : () => broken) });
  const asked = vi.spyOn(world.db, 'from').mockImplementation(((name: string) => (unread && name === 'spell_risks' ? broken : from(name as never))) as never);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  const timesAsked = () => asked.mock.calls.filter(([name]) => (name as string) === 'spell_risks').length;
  return { user, timesAsked };
}
type User = ReturnType<typeof userEvent.setup>;

/** The spell's pop-up, from the Magic tab's row or from the Player tab's pin. */
async function open(user: User, spell: string, from: 'magic' | 'pin' = 'magic') {
  if (from === 'magic') await openTab(user, 'Magic');
  const place = await screen.findByRole('region', { name: from === 'magic' ? 'Spells' : 'Pinned' });
  await user.click(await within(place).findByRole('button', { name: new RegExp(`^${spell}`) }));
  return within(await screen.findByRole('dialog', { name: new RegExp(`^${spell}`) }));
}
const casts = () => world.tables.character_play[0]!.spells_cast;

describe('the words over Cast', () => {
  // Purpose: both reasons are named by their label, with the setting's own words, from both doors to a spell that is
  // ready, in a pop-up with one Cast and in one with two.
  it.each([
    ['watch', 'After a watch', 'Glimmer', 'magic', ['Cast Glimmer']],
    ['badRest', 'After a bad night', 'Mire grip', 'magic', ['Cast Mire release', 'Cast Mire grip']],
    ['watch', 'After a watch', 'Mire grip', 'pin', ['Cast Mire release', 'Cast Mire grip']],
    ['badRest', 'After a bad night', 'Glimmer', 'pin', ['Cast Glimmer']],
  ] as const)('%s: "%s" in %s, from the %s', async (reason, label, spell, from, buttons) => {
    const { user } = await wenna({ reason });
    const sheet = await open(user, spell, from);
    const line = (await sheet.findByText(label)).closest('p')!;
    expect(line.textContent).toBe(`${label} ${WORDS}`);
    const found = buttons.map((name) => sheet.getByRole('button', { name }));
    for (const button of found) expect(line.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING, 'the line stands before Cast').toBeTruthy();
  });

  // Purpose: the table rolls: Cast spends the spell at once, asks nothing and keeps the risk.
  it('Cast works as ever, and the risk stays', async () => {
    const { user } = await wenna();
    const sheet = await open(user, 'Glimmer');
    await sheet.findByText('After a watch');
    await user.click(sheet.getByRole('button', { name: 'Cast Glimmer' }));
    await waitFor(() => expect(casts()).toEqual({ '1:glimmer': 1 }));
    expect(world.tables.spell_risks).toMatchObject([{ reason: 'watch' }]);
  });
});

describe('no words over Cast', () => {
  // Purpose: a setting without the rule asks the database nothing, though a risk is kept from before the pack changed.
  it('where the setting has no such rule, and nothing is read', async () => {
    const { user, timesAsked } = await wenna({ rule: null });
    const sheet = await open(user, 'Glimmer');
    expect(sheet.queryByText(/^After a/)).toBeNull();
    expect(timesAsked()).toBe(0);
  });

  // Purpose: nothing to say with no risk, once the expedition is over, for a risk the pack now has no words for, and when
  // the read fails.
  it.each([
    ['with no risk', { reason: null }],
    ['after the expedition', { over: true }],
    ['for a risk the pack has no words for', { reason: 'badRest', rule: { after: ['watch'], text: WORDS } }],
    ['when it can’t be read', { unread: true }],
  ])('%s', async (_, given) => {
    const { user, timesAsked } = await wenna(given);
    const sheet = await open(user, 'Glimmer');
    await waitFor(() => expect(timesAsked()).toBeGreaterThan(0));
    await waitFor(() => expect(sheet.getByRole('button', { name: 'Cast Glimmer' })).toBeTruthy());
    expect(sheet.queryByText(/^After a/)).toBeNull();
  });

  // Purpose: a spell opened only to read, from the spell list, has no Cast and so no such line.
  it('in a spell only to read', async () => {
    const { user } = await wenna();
    await openTab(user, 'Magic');
    await user.click(await screen.findByRole('button', { name: 'Grimoire' }));
    const book = within(await screen.findByRole('dialog'));
    await user.click((await book.findAllByRole('button', { name: /^Glimmer/ }))[0]!);
    const sheet = within(await screen.findByRole('dialog', { name: 'Glimmer' }));
    expect(sheet.queryByRole('button', { name: /^Cast/ })).toBeNull();
    expect(sheet.queryByText(/^After a/)).toBeNull();
  });
});
