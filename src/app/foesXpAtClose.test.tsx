// @vitest-environment jsdom
// Foes' XP when an encounter card closes (the level-up loop, LU13, #1090; rulings lu-33 to lu-36; page 86, 86-A1 to
// A4): Done asks once an answer stands and a foe has XP in the pack; No XP closes the card and adds nothing; ✕ keeps it;
// Add N XP closes it and adds one line of party XP, whose toast's Undo takes the line out. Every name is invented (hard
// rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { EncounterCard, MetCard } from '../modules/expedition/encounterPlay.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { startExpedition } from '../testing/depart.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import { EncounterWaitingSource } from './EncounterWaiting.tsx';
import { foesOnCard, foesXpAskOf, FoesXpPopUp, type FoesXpAsk } from './FoesXp.tsx';
import { openTab } from '../testing/playerTabs.ts';
import { openDue, openWaiting } from '../testing/openWaiting.ts';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

const NOTE = 'Foes slain, driven off or outwitted are worth their experience. Foes the party flees from are worth nothing.';

let world: FakeWorld;

beforeEach(() => {
  world = createFakeDb();
  forgetFileLinks();
  forgetCampaignSetting();
  sessionStorage.clear();
  localStorage.removeItem('grimoire.lastPlace');
  window.history.replaceState(null, '', '/');
});

afterEach(() => {
  cleanup();
});

describe("the Foes' XP pop-up (86-A2, A4)", () => {
  const ask = (rows: FoesXpAsk['rows'], note: string | null = NOTE, source: string | null = 'Fen Almanac, p. 31'): FoesXpAsk => ({ rows, note, source });
  const lurkers = { id: 'bog-lurker', name: 'Bog lurker', each: 35, count: 2, dice: null };
  const pop = (a: FoesXpAsk, on: Partial<Parameters<typeof FoesXpPopUp>[0]> = {}) => {
    const calls = { close: vi.fn(), noXp: vi.fn(), add: vi.fn() };
    render(<FoesXpPopUp ask={a} onClose={calls.close} onNoXp={calls.noXp} onAdd={calls.add} {...on} />);
    return calls;
  };
  const dialog = () => within(screen.getByRole('dialog', { name: 'Foes’ XP' }));

  // Purpose: the card's fixed count fills How many, the row's XP and the accent's sum follow it, and the pack's words
  // stand under the table, their page and the lead line behind ⓘ (86-A2; D6 of the 17 Dec redraw, #1330; #1133
  // C-53); No XP · Add is one button
  // group, each with its icon at the left of its word (la-4; #1330).
  it('opens at a fixed count with the pack’s words, their page behind ⓘ, Add the one accent in a group', () => {
    pop(ask([lurkers]));
    expect((dialog().getByRole('textbox', { name: 'How many Bog lurker' }) as HTMLInputElement).value).toBe('2');
    expect(dialog().getByText('35 each')).toBeTruthy();
    // The lead line is behind the first ⓘ (#1133 C-53), not on the face.
    expect(dialog().queryByText('Beaten or got past? Their XP goes to party XP, given out back in safety.')).toBeNull();
    expect(dialog().getByRole('button', { name: 'Beaten or got past? Their XP goes to party XP, given out back in safety.' }).className).toBe('info-button');
    expect(dialog().getByText(NOTE).className).toContain('foes-xp__rule');
    expect(dialog().queryByText(/From your setting/)).toBeNull();
    expect(dialog().getByRole('button', { name: 'From your setting: Fen Almanac, p. 31' }).className).toBe('info-button');
    const add = dialog().getByRole('button', { name: 'Add 70 XP' });
    expect(add.className).toBe('button-primary');
    expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    const noXp = dialog().getByRole('button', { name: 'No XP' });
    expect(noXp.parentElement).toBe(add.parentElement);
    expect(add.parentElement!.className).toContain('button-group');
    for (const b of [noXp, add]) expect(b.firstElementChild!.tagName.toLowerCase()).toBe('svg');
    // No dice: no average line.
    expect(screen.queryByText(/Average of/)).toBeNull();
  });

  // Purpose: a dice count opens at its average with the quiet line (dice entry A), which goes once the GM sets it.
  it('opens a dice count at its average with the quiet line', async () => {
    pop(ask([{ ...lurkers, dice: '1d4' }]));
    expect(dialog().getByText('Average of 1d4. Set it to how many.')).toBeTruthy();
    await userEvent.setup().click(dialog().getByRole('button', { name: 'Raise How many Bog lurker' }));
    expect(screen.queryByText('Average of 1d4. Set it to how many.')).toBeNull();
    expect(dialog().getByRole('button', { name: 'Add 105 XP' })).toBeTruthy();
  });

  // Purpose: − stops at 0, stays tappable (never disabled) and says why in a pop-up of its own (hard rule 10).
  it('stops − at 0 and says why', async () => {
    const user = userEvent.setup();
    pop(ask([{ ...lurkers, count: 1 }]));
    const lower = dialog().getByRole('button', { name: 'Lower How many Bog lurker' });
    await user.click(lower);
    expect((dialog().getByRole('textbox', { name: 'How many Bog lurker' }) as HTMLInputElement).value).toBe('0');
    await user.click(lower);
    expect(lower.hasAttribute('disabled')).toBe(false);
    expect(within(screen.getByRole('dialog', { name: 'How many' })).getByText('How many can’t go below 0. At 0, no XP comes from Bog lurker.')).toBeTruthy();
    expect((screen.getAllByRole('textbox', { name: 'How many Bog lurker' })[0] as HTMLInputElement).value).toBe('0');
  });

  // Purpose: No XP closes with nothing added; ✕ keeps the card; Add hands over the sum and the foes' words (lu-35).
  it('No XP, ✕ and Add each say what they do', async () => {
    const user = userEvent.setup();
    let calls = pop(ask([lurkers, { id: 'reed-wight', name: 'Reed wight', each: 10, count: 1, dice: null }]));
    await user.click(dialog().getByRole('button', { name: 'No XP' }));
    expect(calls.noXp).toHaveBeenCalledTimes(1);
    expect(calls.add).not.toHaveBeenCalled();
    cleanup();
    calls = pop(ask([lurkers]));
    await user.click(dialog().getByRole('button', { name: 'Close' }));
    expect(calls.close).toHaveBeenCalledTimes(1);
    expect(calls.noXp).not.toHaveBeenCalled();
    cleanup();
    calls = pop(ask([lurkers, { id: 'reed-wight', name: 'Reed wight', each: 10, count: 1, dice: null }]));
    await user.click(dialog().getByRole('button', { name: 'Add 80 XP' }));
    expect(calls.add).toHaveBeenCalledWith(80, 'Bog lurker ×2, Reed wight');
  });

  // Purpose (86-A4; D6, #1330): a foe with no XP in the pack is listed, counting 0, with the line on giving it by hand
  // behind ⓘ (it names the menu item as it reads, with no "…"); a 45-letter name and 999 of a seven-digit sum read
  // whole; with no pack words, neither the words nor a source line.
  it('lists a foe with no XP, its how-to behind ⓘ, a long name and a seven-digit sum', async () => {
    const long = 'Bartholomew Reedwater-Finch of the Lower Fens';
    pop(ask([{ ...lurkers, dice: '1d4' }, { id: 'finch', name: long, each: 1250, count: 999, dice: null }, { id: 'sedge', name: 'Mother Sedge', each: null, count: 1, dice: null }], null, null));
    expect(dialog().getByText(long)).toBeTruthy();
    expect(dialog().getByText('1,250 each')).toBeTruthy();
    expect(dialog().getByText('1,248,750')).toBeTruthy();
    expect(dialog().getByText('No XP in the pack')).toBeTruthy();
    expect(dialog().queryByRole('textbox', { name: 'How many Mother Sedge' })).toBeNull();
    expect(dialog().queryByText(/counts nothing here/)).toBeNull();
    const how = 'A foe with no XP in the pack counts nothing here. Give its XP by hand from the console’s ⋯, Give XP or a level.';
    await userEvent.setup().click(dialog().getByRole('button', { name: how }));
    expect(within(screen.getByRole('dialog', { name: 'A foe with no XP' })).getByText(how)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add 1,248,820 XP' })).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /From your setting/ })).toBeNull();
  });

  // Purpose: a How many that isn't a whole number is said in the pop-up, and nothing is added.
  it('says what is missing when How many is not a number', async () => {
    const user = userEvent.setup();
    const calls = pop(ask([lurkers]));
    await user.clear(dialog().getByRole('textbox', { name: 'How many Bog lurker' }));
    await user.click(dialog().getByRole('button', { name: 'Add 0 XP' }));
    expect(dialog().getByRole('alert').textContent).toBe('Say how many of each, a whole number from 0.');
    expect(calls.add).not.toHaveBeenCalled();
  });
});

describe("Done on an encounter card (lu-34, lu-36)", () => {
  const hit = (id: string): EncounterCard['hit'] => ({
    id, campaignId: 'c', expeditionId: 'e', checkKey: `mode:${id}`, name: 'Night prowlers', source: 'mode', outcome: 'hit', atSeconds: 0, modifiers: [], note: null, tableId: null, roll: null, rowText: 'Bog lurkers', revealed: false, secret: true, version: 1,
  });
  const card: EncounterCard = { encounter: { id: 'a', campaignId: 'c', expeditionId: 'e', checkResultId: 'a', watch: null, state: 'waiting', createdAt: '2026-11-03T20:00:00Z', version: 1 }, hit: hit('a') };
  const met: MetCard = { encounter: { ...card.encounter, id: 'm', checkResultId: null }, hit: null, placeName: '2. The Sunken Mill' };
  const asked: FoesXpAsk = { rows: [{ id: 'bog-lurker', name: 'Bog lurker', each: 35, count: 2, dice: null }], note: null, source: null };
  const results = [{ step: 'Reaction', words: 'Hostile, attacks' }];

  // Purpose: on either card, Done with foes to ask about opens Foes' XP and closes nothing; No XP then closes the card.
  it.each([
    ['a hit’s card', { cards: [card], met: [] }],
    ['a card made at a place', { cards: [], met: [met] }],
  ])('%s: Done asks, then No XP closes it', async (_what, given) => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    const onAdd = vi.fn();
    render(<EncounterWaitingSource cards={given.cards} met={given.met} tables={new Map()} statBlock={() => null} onDone={onDone} onAddFoesXp={onAdd} loopFor={() => ({ results, onStart: () => undefined, onAgain: () => undefined, foes: asked })} />);
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog', { name: 'Foes’ XP' })).getByRole('button', { name: 'No XP' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Foes’ XP' })).toBeNull();
  });

  // Purpose: with nothing to ask (no answer yet, or no foe with XP), Done closes the card as built, on either card.
  it.each([
    ['a hit’s card', { cards: [card], met: [] }],
    ['a card made at a place', { cards: [], met: [met] }],
  ])('%s: Done closes at once with nothing to ask', async (_what, given) => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(<EncounterWaitingSource cards={given.cards} met={given.met} tables={new Map()} statBlock={() => null} onDone={onDone} onAddFoesXp={vi.fn()} loopFor={() => ({ results, onStart: () => undefined, onAgain: () => undefined, foes: null })} />);
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'Foes’ XP' })).toBeNull();
  });

  // Purpose: Add hands the card, the sum and the foes' words to the screen, which closes it and adds the line.
  it('Add hands over the card, the sum and the words', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<EncounterWaitingSource cards={[card]} tables={new Map()} statBlock={() => null} onDone={vi.fn()} onAddFoesXp={onAdd} loopFor={() => ({ results, onStart: () => undefined, onAgain: () => undefined, foes: asked })} />);
    await user.click(screen.getByRole('button', { name: 'Done' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Foes’ XP' })).getByRole('button', { name: 'Add 70 XP' }));
    expect(onAdd).toHaveBeenCalledWith(card, 70, 'Bog lurker ×2');
  });
});

describe('what Done asks on a card (foesXpAskOf)', () => {
  const setting = (rules: Record<string, unknown>, blocks: { id: string; name: string; data: Record<string, unknown> }[]) =>
    ({
      all: blocks.map((b) => ({ kind: 'statBlock', packEntryId: b.id, packId: 'pack-fen', name: b.name, data: b.data })),
      rulesSets: [rules],
      rulesSetsByPack: [{ packId: 'pack-fen', rules }],
      packs: [{ packId: 'pack-fen', shortName: 'Fen Almanac' }],
    }) as unknown as CampaignSetting;
  const met = (pieces: MetCard['encounter']['pieces']): MetCard => ({ encounter: { id: 'm', campaignId: 'c', expeditionId: 'e', checkResultId: null, watch: null, state: 'waiting', createdAt: '', version: 1, pieces }, hit: null, placeName: null });

  // Purpose: a card made at a place names its stat blocks at their counts, people left out; the pack's foes note and
  // the place gate's page make the words and the source line.
  it('reads a place’s card: its stat blocks, counts, the pack’s words and page', () => {
    const rules = { xp: { sources: [{ id: 'foes', note: NOTE }] }, levelUp: { gates: [{ kind: 'place', note: 'Back in safety.', source: 'p. 31' }] } };
    const s = setting(rules, [{ id: 'bog-lurker', name: 'Bog lurker', data: { xp: 35 } }]);
    const card = met([{ statBlockId: 'bog-lurker', count: '1d4' }, { npcId: 'ferryman', count: 1 }, { statBlockId: 'not-in-packs', count: 2 }]);
    expect(foesOnCard(card, new Map(), s)).toEqual([{ id: 'bog-lurker', name: 'Bog lurker', count: '1d4', data: { xp: 35 } }]);
    const asked = foesXpAskOf(card, true, new Map(), s);
    expect(asked?.rows).toEqual([{ id: 'bog-lurker', name: 'Bog lurker', each: 35, count: 2, dice: '1d4' }]);
    expect(asked?.note).toBe(NOTE);
    expect(asked?.source).toBe('Fen Almanac, p. 31');
  });

  // Purpose: nothing is asked with no answer standing, or with no foe whose XP the pack gives (lu-36).
  it('asks nothing without an answer or a foe with XP', () => {
    const s = setting({}, [{ id: 'bog-lurker', name: 'Bog lurker', data: { xp: 35 } }, { id: 'sedge', name: 'Mother Sedge', data: {} }]);
    expect(foesXpAskOf(met([{ statBlockId: 'bog-lurker', count: 2 }]), false, new Map(), s)).toBeNull();
    expect(foesXpAskOf(met([{ statBlockId: 'sedge', count: 2 }]), true, new Map(), s)).toBeNull();
    expect(foesXpAskOf(met([{ statBlockId: 'bog-lurker', count: 2 }]), true, new Map(), s)?.note).toBeNull();
  });
});

// ---- The whole path on the GM's Scene: a hit's card, its run answered, Done, Add, and the toast's Undo ----

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  return { gm, campaign };
}

/** Invented setting rules: a creeping mode whose wandering check rolls one table naming a stat block with XP. */
function withSetting(campaign: string, gm: string) {
  world.tables.packs.push({ id: 'pack-fen', owner_user_id: gm, campaign_id: null, name: 'Fen Rules', version: '1', kind: 'setting', format_version: 2, source: '', notes: '', updated_at: '2026-10-18T12:00:00Z' });
  const entry = (kind: string, id: string, name: string, data: Record<string, unknown>) =>
    world.tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-fen', kind, pack_entry_id: id, name, data: { id, name, ...data } });
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    xp: { sources: [{ id: 'foes', note: NOTE }] },
    exploration: {
      modes: [
        {
          id: 'creep',
          name: 'Creeping',
          step: { value: 1, unit: 'turn' },
          procedure: [{ id: 'wander', name: 'Wandering things', icon: 'monster', kind: 'check', checkId: 'wander' }],
          checks: [{ id: 'wander', name: 'Wandering things', every: { value: 1, unit: 'turn' }, chance: { die: 'd6', on: [1] }, onHit: { tableId: 'shallows' } }],
        },
      ],
    },
  });
  entry('table', 'shallows', 'Shallow things', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Bog lurkers', count: '1d4', statBlockId: 'bog-lurker' }] });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A slow grey thing.', xp: 35, fields: { Armour: '7' } });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

describe("Foes' XP on the GM's Scene (lu-35)", () => {
  // Purpose: once the run has an answer, Done asks; Add closes the card as Done does and adds one line of party XP,
  // source foes, "Bog lurker ×2" at the dice count's average; the toast says so and its Undo takes the line out while
  // the card stays closed (its own log line brings it back).
  it('Add closes the card, adds one line, and the toast’s Undo takes the line out', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    const start = screen.queryByRole('button', { name: 'Start session' });
    if (start) await user.click(start);
    await screen.findByText('Session 1.');
    await startExpedition(user);
    await screen.findByRole('heading', { name: /, turn 1$/ });
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    // The due check is in Notices (notices-for-the-gm: the place page has no Waiting for you).
    await user.click((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    // The run's answer, as the Reaction sheet records it (the run itself is EncounterRun's, tested there).
    const encounter = world.tables.waiting_encounters[0]!;
    world.tables.encounter_answers.push({ id: 'answer-1', campaign_id: campaign, encounter_id: encounter.id, run: 1, kind: 'reaction', answer: 'Hostile, attacks', other_name: 'Bog lurker', distance: null, unit: null, undone: false, created_at: '2026-12-11T10:00:00Z', version: 1 });
    const which = within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' }));
    await user.click(which.getByRole('button', { name: /^Shallow things/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Shallow things' })).getByRole('radio', { name: /Bog lurkers/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Shallow things' })).getByRole('button', { name: 'Back' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' })).getByRole('button', { name: 'Close' }));
    // The card the hit queued is urgent: behind the "!" (92-3b).
    await openWaiting(user, /^Bog lurkers/);

    const card = within(await screen.findByRole('region', { name: /^Encounter waiting, / }));
    await card.findByText('Hostile, attacks');
    await user.click(card.getByRole('button', { name: 'Done' }));
    const pop = within(await screen.findByRole('dialog', { name: 'Foes’ XP' }));
    expect(pop.getByText('Average of 1d4. Set it to how many.')).toBeTruthy();
    await user.click(pop.getByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(world.tables.party_xp_lines).toHaveLength(1));
    expect(world.tables.party_xp_lines[0]).toMatchObject({ source: 'foes', amount: 70, what: 'Bog lurker ×2', from_kind: 'encounter', from_ref: encounter.id, undone: false });
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
    const toast = (await screen.findByText('Added 70 XP to party XP.')).closest('.toast') as HTMLElement;
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.party_xp_lines[0]).toMatchObject({ undone: true }));
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
  });

  // Purpose (review of #1049, nit 2): when Add's line can't be written after the card has closed, the card's own
  // "Encounter closed." toast still comes, with the Undo that brings the card back.
  it('says Encounter closed, with Undo, when the XP line can’t be added', async () => {
    const { gm, campaign } = table();
    withSetting(campaign, gm);
    const stand = world.db as unknown as { rpc: (name: string, args: unknown) => unknown };
    const real = stand.rpc.bind(world.db);
    stand.rpc = (name: string, args: unknown) => (name === 'add_party_xp' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name, args));
    world.signInAs(gm);
    const user = userEvent.setup();
    render(<Root db={world.db} />);
    await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
    await openTab(user, 'Scene');
    await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
    const start = screen.queryByRole('button', { name: 'Start session' });
    if (start) await user.click(start);
    await screen.findByText('Session 1.');
    await startExpedition(user);
    await screen.findByRole('heading', { name: /, turn 1$/ });
    await user.click(screen.getByRole('button', { name: 'Next turn' }));
    await user.click((await openDue(user, 'Wandering things')).getByRole('button', { name: 'Hit, Wandering things' }));
    await waitFor(() => expect(world.tables.waiting_encounters).toHaveLength(1));
    const encounter = world.tables.waiting_encounters[0]!;
    world.tables.encounter_answers.push({ id: 'answer-1', campaign_id: campaign, encounter_id: encounter.id, run: 1, kind: 'reaction', answer: 'Hostile, attacks', other_name: 'Bog lurker', distance: null, unit: null, undone: false, created_at: '2026-12-11T10:00:00Z', version: 1 });
    const which = within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' }));
    await user.click(which.getByRole('button', { name: /^Shallow things/ }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Shallow things' })).getByRole('radio', { name: /Bog lurkers/ }));
    await user.click(within(screen.getByRole('dialog', { name: 'Shallow things' })).getByRole('button', { name: 'Back' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Wandering things, Hit' })).getByRole('button', { name: 'Close' }));
    await openWaiting(user, /^Bog lurkers/);

    const card = within(await screen.findByRole('region', { name: /^Encounter waiting, / }));
    await card.findByText('Hostile, attacks');
    await user.click(card.getByRole('button', { name: 'Done' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Foes’ XP' })).getByRole('button', { name: 'Add 70 XP' }));
    const toast = (await screen.findByText('Encounter closed.')).closest('.toast') as HTMLElement;
    expect(world.tables.party_xp_lines).toHaveLength(0);
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
    await user.click(within(toast).getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
  });
});
