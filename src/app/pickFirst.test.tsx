// @vitest-environment jsdom
// New campaign's last step asks for the rules whose books prefer no choice (docs/specs/pick-before-start.md, PB2, Seam 2;
// ticket #2547), as the GM uses it: from the name to the stored choices, on the stand-in database. Invented packs only:
// the test packs pick-1 (River, three open rules) and pick-2 (Delta, its own rules on two of River's topics), and a
// setting in chapters.
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import riverFixture from '../../scripts/fixtures/pick-1-river-setting.fixture.json?raw';
import deltaFixture from '../../scripts/fixtures/pick-2-delta-zine.fixture.json?raw';
import { readPackJson } from '../modules/library/packFile.ts';
import { closeTip, tipSays } from '../testing/buttonTip.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { findCampaignTitle } from '../testing/gmBar.ts';
import { Root } from './App.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let gm: string;

beforeEach(() => {
  world = createFakeDb();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  gm = world.addPerson('priya@lantern.example', 'Priya');
  world.signInAs(gm);
});
afterEach(() => cleanup());

type Entry = { kind: string; packEntryId: string; data: Record<string, unknown> };

function addPack(id: string, name: string, meta: Record<string, unknown>, entries: readonly Entry[]) {
  world.tables.packs.push({ id, owner_user_id: gm, campaign_id: null, name, version: '0.1', kind: 'setting', format_version: 2, source: '', notes: '', extra_meta: { shortName: name, ...meta }, updated_at: '2026-12-29T12:00:00Z' });
  for (const { kind, packEntryId, data } of entries) world.tables.library_entries.push({ id: `${id}-${packEntryId}`, pack_id: id, kind, pack_entry_id: packEntryId, name: String(data.name), data });
}
function addFixture(id: string, name: string, fixture: string) {
  const read = readPackJson(fixture);
  if (!read.ok) throw new Error(read.message);
  addPack(id, name, {}, read.pack.entries as Entry[]);
}
const river = () => addFixture('river', 'River', riverFixture);
const delta = () => addFixture('delta', 'Delta', deltaFixture);
const option = (id: string, name: string, more: Record<string, unknown> = {}): Entry => ({
  kind: 'option',
  packEntryId: id,
  data: { id, name, default: 'off', choices: [{ id: 'on', name: 'On' }, { id: 'off', name: 'Off' }], ...more },
});

async function toPacks(): Promise<UserEvent> {
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: '+ Start a new campaign (as GM)' }));
  await user.type(screen.getByLabelText('Campaign name'), 'The Lantern Road');
  await user.click(screen.getByRole('button', { name: 'Next: setting rules' }));
  await screen.findByRole('heading', { name: 'Setting rules' });
  return user;
}
async function toRules(...names: string[]): Promise<UserEvent> {
  const user = await toPacks();
  for (const name of names) await user.click(screen.getByRole('checkbox', { name: `Pick ${name}` }));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'Optional rules' });
  return user;
}
const group = () => within(screen.getByRole('region', { name: 'Pick before you start' }));
const hint = () => screen.getByRole('status', { name: 'Step status' }).textContent;
const create = () => screen.getByRole('button', { name: 'Create campaign' });
const picked = () => group().queryAllByRole('button', { pressed: true }).map((b) => b.textContent);
const stored = (packId: string) => world.tables.campaign_packs.find((p) => p.pack_id === packId)?.option_choices;

/** The three open rules of River, picked: two at the value the pack gives as `default`, one not. */
async function pickAll(user: UserEvent) {
  await user.click(group().getByRole('button', { name: 'Baskets' }));
  await user.click(group().getByRole('button', { name: 'Draw lots' }));
  await user.click(group().getByRole('button', { name: 'Told' }));
}

describe('Pick before you start', () => {
  // Purpose: the open rules stand at the top with nothing picked, said aloud, and the line above the buttons counts them.
  it('asks each open rule with nothing picked, and counts what is left', async () => {
    river();
    const user = await toRules('River');
    expect(group().getAllByRole('group', { name: /, nothing picked yet$/ }).map((g) => g.getAttribute('aria-label'))).toEqual([
      'Who boards first, nothing picked yet',
      'What fits in the hold, nothing picked yet',
      'Losing the current, nothing picked yet',
    ]);
    expect(picked()).toEqual([]);
    expect(hint()).toBe('3 still to pick');
    // Only the rule with a default is in the pack's own group.
    expect(screen.getByRole('button', { name: 'River, 1 rule, none changed' })).toBeTruthy();
    await user.click(group().getByRole('button', { name: 'Baskets' }));
    expect(picked()).toEqual(['Baskets']);
    expect(group().getByRole('group', { name: 'What fits in the hold' })).toBeTruthy();
    expect(hint()).toBe('2 still to pick');
  });

  // Purpose: Create campaign makes nothing while a rule is left; its pop-up counts and names them and has the focus.
  it('makes no campaign while a rule is left, and names the rules', async () => {
    river();
    const user = await toRules('River');
    await user.click(group().getByRole('button', { name: 'Stones' }));
    await user.click(create());
    const tip = (await tipSays('Pick 2 more rules')).parentElement!;
    expect(tip.textContent).toContain('Who boards first, Losing the current');
    expect(document.activeElement).toBe(tip.closest('.button-tip'));
    await closeTip(user);
    expect(document.activeElement).toBe(create());
    await user.click(group().getByRole('button', { name: 'Told' }));
    await user.click(create());
    expect((await tipSays('Pick one more rule')).parentElement!.textContent).toContain('Who boards first');
    expect(world.tables.campaigns).toHaveLength(0);
  });

  // Purpose: with all picked the campaign is made and each pick is stored, also one that equals the pack's `default`.
  it('stores every pick, also one equal to the default', async () => {
    river();
    const user = await toRules('River');
    await pickAll(user);
    // A pick of an open rule is not a rule changed.
    expect(hint()).toBe('No rules changed');
    await user.click(create());
    expect(await findCampaignTitle('The Lantern Road')).toBeTruthy();
    expect(stored('river')).toMatchObject({ 'hold-room': 'baskets', 'ferry-order': 'lots', 'lost-current': 'told', 'reed-songs': 'off' });
  });

  // Purpose: "Create campaign now" never picks for the GM: with a rule left it opens the last step, on step 2 and on step 1.
  it('opens the last step from Create campaign now while a rule is left', async () => {
    river();
    const user = await toPacks();
    await user.click(screen.getByRole('checkbox', { name: 'Pick River' }));
    await user.click(screen.getByRole('button', { name: 'Create campaign now' }));
    expect(await screen.findByRole('heading', { name: 'Optional rules' })).toBeTruthy();
    expect(hint()).toBe('3 still to pick');
    await user.click(screen.getAllByRole('button', { name: 'Back' })[0]!);
    await user.click(screen.getAllByRole('button', { name: 'Back' })[0]!);
    await user.click(screen.getByRole('button', { name: 'Create campaign now' }));
    expect(await screen.findByRole('heading', { name: 'Optional rules' })).toBeTruthy();
    expect(world.tables.campaigns).toHaveLength(0);
    // With all picked, the short way makes the campaign.
    await pickAll(user);
    await user.click(screen.getAllByRole('button', { name: 'Back' })[0]!);
    await user.click(screen.getByRole('button', { name: 'Create campaign now' }));
    expect(await findCampaignTitle('The Lantern Road')).toBeTruthy();
    expect(stored('river')).toMatchObject({ 'ferry-order': 'lots' });
  });

  // Purpose: picks stay when the GM goes back and comes again; a pack taken out is not asked, and Create then works.
  it('keeps the picks on the way back, and asks nothing for a pack taken out', async () => {
    river();
    const user = await toRules('River');
    await user.click(group().getByRole('button', { name: 'Draw lots' }));
    await user.click(screen.getAllByRole('button', { name: 'Back' })[0]!);
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(picked()).toEqual(['Draw lots']);
    await user.click(screen.getAllByRole('button', { name: 'Back' })[0]!);
    await user.click(screen.getByRole('checkbox', { name: 'Pick River' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.queryByRole('region', { name: 'Pick before you start' })).toBeNull();
    await user.click(create());
    expect(await findCampaignTitle('The Lantern Road')).toBeTruthy();
  });

  // Purpose: Reset clears these picks when nothing else was changed, and Undo puts them back; with none made it says so.
  it('clears the picks on Reset, with Undo', async () => {
    river();
    const user = await toRules('River');
    const reset = () => screen.getByRole('button', { name: "Reset to the books' defaults" });
    await user.click(reset());
    expect(await tipSays("Every rule is already at the books' defaults.")).toBeTruthy();
    await closeTip(user);
    await user.click(group().getByRole('button', { name: 'Baskets' }));
    await user.click(reset());
    expect(picked()).toEqual([]);
    expect(hint()).toBe('3 still to pick');
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(picked()).toEqual(['Baskets']);
  });

  // Purpose: a topic two packs share is asked on its card alone: no tick, counted as left and named as the card names it.
  it('asks a shared topic on its card, with no tick', async () => {
    river();
    delta();
    const user = await toRules('Delta', 'River');
    expect(group().getAllByRole('group', { name: /, nothing picked yet$/ })).toHaveLength(1);
    const card = within(screen.getByRole('group', { name: 'Choice for hold' }));
    expect(card.queryAllByRole('button', { pressed: true })).toEqual([]);
    expect(screen.getByRole('button', { name: 'Hold, nothing picked yet' })).toBeTruthy();
    expect(hint()).toBe('3 still to pick');
    await user.click(create());
    expect((await tipSays('Pick 3 more rules')).parentElement!.textContent).toContain('Boarding, Hold, Losing the current');
    await closeTip(user);
    // River wins the topics, so its own rows stand in its fold: they show nothing picked too, not the pack's `default`.
    await user.click(screen.getByRole('button', { name: 'River, 3 rules, none changed' }));
    const own = within(screen.getByRole('group', { name: 'What fits in the hold, nothing picked yet' }));
    expect(own.getAllByRole('button', { pressed: false }).length).toBeGreaterThan(1);
    expect(own.queryAllByRole('button', { pressed: true })).toEqual([]);
    // River's own `default` and Delta's choice both answer the topic.
    await user.click(card.getByRole('button', { name: 'River, Count the baskets' }));
    expect(card.getAllByRole('button', { pressed: true })).toHaveLength(1);
    expect(within(screen.getByRole('group', { name: 'What fits in the hold' })).getAllByRole('button', { pressed: true })).toHaveLength(1);
    await user.click(within(screen.getByRole('group', { name: 'Choice for boarding' })).getByRole('button', { name: 'Delta, All together' }));
    expect(hint()).toBe('1 still to pick');
  });

  // Purpose: a book with a default for every rule gives the step as before: no group, the usual line and help.
  it('draws no group when every rule has a default', async () => {
    delta();
    const user = await toRules('Delta');
    expect(screen.queryByRole('region', { name: 'Pick before you start' })).toBeNull();
    expect(hint()).toBe('No rules changed');
    expect(screen.getByText(/^Each pack's switches, with its own default on\./)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Help me choose' }));
    expect(screen.getByText(/^Each pack's switches start at the book's default/)).toBeTruthy();
  });

  // Purpose: while a book leaves rules open, no line on the step says that every switch starts at the book's default.
  it('changes the help where a rule has no default', async () => {
    river();
    const user = await toRules('River');
    expect(screen.queryByText(/with its own default on/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Help me choose' }));
    expect(screen.getByText(/^A rule with nothing picked has no default in its book/)).toBeTruthy();
  });

  // Purpose: the same words when the only open rule is one that two packs share, so there is no group at the top.
  it('changes the help where only a shared topic has no default', async () => {
    addPack('ash', 'Ash', {}, [option('ash-tie', 'Ties', { ruleKey: 'ties', noDefault: true })]);
    addPack('elm', 'Elm', {}, [option('elm-tie', 'Ties', { ruleKey: 'ties', noDefault: true })]);
    const user = await toRules('Ash', 'Elm');
    expect(screen.queryByRole('region', { name: 'Pick before you start' })).toBeNull();
    expect(hint()).toBe('1 still to pick');
    await user.click(screen.getByRole('button', { name: 'Help me choose' }));
    expect(screen.getByText(/^A rule with nothing picked has no default in its book/)).toBeTruthy();
  });

  // Purpose: an open rule that sets how load is counted keeps the app's own Encumbrance row away, also with nothing picked.
  it('keeps the app Encumbrance row away while an open rule sets the load', async () => {
    addPack('bramble', 'Bramble Rules', {}, [
      option('carrying', 'Carrying', { noDefault: true, default: 'none', choices: [{ id: 'none', name: 'Not tracked' }, { id: 'coin', name: 'By coin' }] }),
      { kind: 'rulesSet', packEntryId: 'bramble', data: { id: 'bramble', name: 'Bramble', encumbrance: { mode: 'none', coin: { maxLoadCoin: 700 } }, byOption: { 'carrying=coin': { encumbrance: { mode: 'coin' } } } } },
    ]);
    const user = await toRules('Bramble Rules');
    expect(screen.queryByRole('group', { name: 'Encumbrance' })).toBeNull();
    await user.click(group().getByRole('button', { name: 'By coin' }));
    await user.click(create());
    expect(await findCampaignTitle('The Lantern Road')).toBeTruthy();
    expect((world.tables.campaigns[0]?.settings as { encumbrance?: unknown }).encumbrance).toEqual({ mode: 'coin' });
  });

  // Purpose: in a setting in chapters the open rules leave their chapters and the counts; a rule that is On or Off is asked
  // with two buttons, for a toggle would show Off as if picked. Its follow-up is asked only once it is on offer.
  it('takes the open rules out of their chapters and counts', async () => {
    addPack('fen', 'Fen Rules', { $groups: [{ id: 'gear', name: 'Equipment' }], $parts: [{ id: 'packs', name: 'Packs', kind: 'rules', group: 'gear' }] }, [
      option('count-packs', 'Count what is carried', { part: 'packs', noDefault: true }),
      option('weigh-packs', 'Weigh every pack', { part: 'packs', noDefault: true, requires: { 'count-packs': 'on' } }),
      option('spare-rope', 'Spare rope', { part: 'packs' }),
    ]);
    const user = await toRules('Fen Rules');
    const setting = within(screen.getByRole('region', { name: 'Fen Rules' }));
    expect(setting.getByRole('button', { name: 'Equipment, 1 choice, none on' })).toBeTruthy();
    expect(setting.queryByText('Count what is carried')).toBeNull();
    expect(group().queryByRole('switch')).toBeNull();
    expect(hint()).toBe('1 still to pick');
    await user.click(group().getByRole('button', { name: 'On' }));
    expect(group().getByRole('group', { name: 'Weigh every pack, nothing picked yet' })).toBeTruthy();
    expect(hint()).toBe('1 still to pick');
  });

  // Purpose: a setting whose every rule is asked at the top does not say that it has no optional rules.
  it('draws only the heading of a setting with no other choice', async () => {
    addPack('fen', 'Fen Rules', { $groups: [{ id: 'gear', name: 'Equipment' }], $parts: [{ id: 'packs', name: 'Packs', kind: 'rules', group: 'gear' }] }, [
      option('count-packs', 'Count what is carried', { part: 'packs', noDefault: true }),
    ]);
    await toRules('Fen Rules');
    const setting = screen.getByRole('region', { name: 'Fen Rules' });
    expect(setting.textContent).toBe('Fen RulesThe setting. No other choices.');
  });

  // Purpose: a pack imported on step 2 is asked in the same way as one from the library.
  it('asks the open rules of a pack imported on step 2', async () => {
    const user = await toPacks();
    await user.upload(screen.getByLabelText('Import a file'), new File([riverFixture], 'river.json', { type: 'application/json' }));
    await user.click(await screen.findByRole('button', { name: 'Save to your library' }));
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /^Pick Invented open river rules/ }).getAttribute('aria-checked')).toBe('true'));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    expect(hint()).toBe('3 still to pick');
  });
});
