// @vitest-environment jsdom
// Resolve encounter (scene-build SB7, "Resolve"; #1679; page 97, 97-G20 and 97-G21; the foes' XP of LU13, #1090, rulings
// lu-33 to lu-36): the XP tab counts the foes and the GM's additional XP into one line of party XP; the Treasure tab
// gives what is left; a commit or a Skip on one opens the other, and after both the encounter ends; ✕ ends nothing. The
// clock, the turn and the lights stay as they are. Every name is invented (hard rule 2).
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetFileLinks } from '../core/files.ts';
import type { CurrentUser } from '../core/commands.ts';
import * as encounterPlay from '../modules/expedition/encounterPlay.ts';
import type { MetCard } from '../modules/expedition/encounterPlay.ts';
import { loadShownMagicRows } from '../modules/expedition/magicItemRows.ts';
import type { TreasureStack } from '../modules/expedition/treasureHere.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { startExpedition } from '../testing/depart.ts';
import { Root } from './App.tsx';
import { forgetCampaignSetting } from './campaignSetting.ts';
import type { TreasureToGive } from './EncounterPanel.tsx';
import { foesOnCard, foesXpAskOf, type FoesXpAsk } from './foesXpAsk.ts';
import { WhosePack } from './packPage/WhosePack.tsx';
import { EYES_UNREAD } from './PlaceBook.tsx';
import { ResolveEncounter, type ResolveEncounterProps } from './ResolveEncounter.tsx';
import { NOT_REOPENED, REOPEN_UNREAD } from './useEncounterTreasure.tsx';
import { ToastHost } from '../ui/ToastHost.tsx';
import { openTab } from '../testing/playerTabs.ts';
import { encounterTile, nextStep } from '../testing/nextStep.ts';
import { openDue, openWaiting } from '../testing/openWaiting.ts';
import { newToasts, toastWords } from '../testing/toasts.ts';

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

const dialog = () => within(screen.getByRole('dialog', { name: 'Resolve encounter' }));
const lurkers = { id: 'bog-lurker', name: 'Bog lurker', each: 35, count: 2, dice: null };
const wight = { id: 'reed-wight', name: 'Reed wight', each: 10, count: 1, dice: null };
const ask = (rows: FoesXpAsk['rows'], note: string | null = NOTE, source: string | null = 'Fen Almanac, p. 31'): FoesXpAsk => ({ rows, note, source });
const comb: TreasureStack = { id: 'comb', kind: 'thing', row: { kind: 'thing', entry: 0, text: 'A shell comb', itemId: null, worth: null, valuedAs: 'lot', qty: 1, magic: null, noticed: null }, name: 'a shell comb', left: 1, of: 1, units: [] } as unknown as TreasureStack;
const treasureOf = (stacks: TreasureStack[], ready = true): TreasureToGive => ({ stacks, ready, busy: false, infoOf: () => ({ icon: 'two-coins', name: 'Shell comb', line: null }) as unknown as ReturnType<TreasureToGive['infoOf']>, onOpen: vi.fn(), onGive: vi.fn(), onStash: vi.fn(async () => true) });

function open(over: Partial<ResolveEncounterProps> = {}) {
  const calls = { onAddXp: vi.fn(async () => true), onEnd: vi.fn(), onClose: vi.fn() };
  const props: ResolveEncounterProps = { ask: ask([lurkers]), added: null, treasure: null, ...calls, ...over };
  const { rerender } = render(<ResolveEncounter {...props} />);
  return { ...calls, again: (next: Partial<ResolveEncounterProps>) => rerender(<ResolveEncounter {...props} {...next} />) };
}
const tab = () => dialog().getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')!.textContent;

describe('the XP tab (97-G20)', () => {
  // Purpose: the steppers start at the number met; each row's XP and the accent's sum follow them; the pack's words stand
  // under the table, their page and the lead line behind ⓘ (#1330, #1133 C-53); Skip and Add share the foot, each with
  // its icon, Add the one accent.
  it('opens at the number met with the pack’s words, their page behind ⓘ, Add the one accent', () => {
    open();
    expect((dialog().getByRole('textbox', { name: 'Defeated Bog lurker' }) as HTMLInputElement).value).toBe('2');
    expect((dialog().getByRole('textbox', { name: 'Additional XP' }) as HTMLInputElement).value).toBe('0');
    expect(dialog().getByText('35 each')).toBeTruthy();
    expect(dialog().getByText(NOTE).closest('.foes-xp__rule')?.querySelector('.info-button')).toBeTruthy();
    expect(dialog().getByRole('button', { name: 'Beaten or got past? Their XP goes to party XP, given out back in safety.' }).className).toBe('info-button');
    expect(dialog().getByRole('button', { name: 'From your setting: Fen Almanac, p. 31' }).className).toBe('info-button');
    const add = dialog().getByRole('button', { name: 'Add 70 XP' });
    const skip = dialog().getByRole('button', { name: 'Skip' });
    expect(document.querySelectorAll('.button-primary')).toHaveLength(1);
    expect(add.className).toBe('button-primary');
    expect(skip.parentElement).toBe(add.parentElement);
    for (const b of [skip, add]) expect(b.firstElementChild!.tagName.toLowerCase()).toBe('svg');
    expect(screen.queryByText(/Average of/)).toBeNull();
    expect(screen.queryByText(/characters gets/)).toBeNull();
  });

  // Purpose (std-25, #2457): a dice count opens at its average and nothing on the screen says so; a screen reader hears it
  // until the GM sets the count. Additional XP has no words under it.
  it('opens a dice count at its average, said to a screen reader alone until it is set', async () => {
    open({ ask: ask([{ ...lurkers, dice: '1d4' }]) });
    const count = dialog().getByRole('textbox', { name: 'Defeated Bog lurker' });
    const said = () => document.getElementById(count.getAttribute('aria-describedby') ?? '')?.textContent;
    expect(said()).toBe('Starts at the average.');
    expect(screen.queryByText(/Average of|Set it to how many|clever play/)).toBeNull();
    await userEvent.setup().click(dialog().getByRole('button', { name: 'Raise Defeated Bog lurker' }));
    expect(said()).toBeUndefined();
    expect(dialog().getByRole('button', { name: 'Add 105 XP' })).toBeTruthy();
  });

  // Purpose: − stops at 0 on both kinds of row, stays tappable (never disabled) and says why (hard rule 10).
  it('stops − at 0 and says why', async () => {
    const user = userEvent.setup();
    open({ ask: ask([{ ...lurkers, count: 0 }]) });
    const lower = dialog().getByRole('button', { name: 'Lower Defeated Bog lurker' });
    await user.click(lower);
    expect(lower.hasAttribute('disabled')).toBe(false);
    const why = within(screen.getByRole('dialog', { name: 'Defeated' }));
    expect(why.getByText('Defeated can’t go below 0. At 0, no XP comes from Bog lurker.')).toBeTruthy();
    await user.click(why.getByRole('button', { name: 'Close' }));
    await user.click(dialog().getByRole('button', { name: 'Lower Additional XP' }));
    expect(within(screen.getByRole('dialog', { name: 'Additional XP' })).getByText('Additional XP can’t go below 0.')).toBeTruthy();
  });

  // Purpose: additional XP adds to the foes' sum and is named on the line; with no foe that has XP it is given alone.
  it('adds the additional XP to the sum and the words', async () => {
    const user = userEvent.setup();
    let calls = open({ ask: ask([lurkers, wight]) });
    await user.type(dialog().getByRole('textbox', { name: 'Additional XP' }), '25');
    await user.click(dialog().getByRole('button', { name: 'Add 105 XP' }));
    expect(calls.onEnd).toHaveBeenCalledWith({ xp: { amount: 105, what: 'Bog lurker ×2, Reed wight, additional XP' } });
    cleanup();
    calls = open({ ask: ask([], null, null) });
    await user.type(dialog().getByRole('textbox', { name: 'Additional XP' }), '5');
    await user.click(dialog().getByRole('button', { name: 'Add 5 XP' }));
    expect(calls.onEnd).toHaveBeenCalledWith({ xp: { amount: 5, what: 'Additional XP' } });
  });

  // Purpose (86-A4; #1330): a foe with no XP in the pack is listed with no stepper, counting 0, how to give it behind ⓘ;
  // a 45-letter name and 999 of a seven-digit sum read whole; with no pack words, neither the words nor a source line.
  it('lists a foe with no XP, its how-to behind ⓘ, a long name and a seven-digit sum', () => {
    const long = 'Bartholomew Reedwater-Finch of the Lower Fens';
    open({ ask: ask([lurkers, { id: 'finch', name: long, each: 1250, count: 999, dice: null }, { id: 'sedge', name: 'Mother Sedge', each: null, count: 1, dice: null }], null, null) });
    expect(dialog().getByText(long)).toBeTruthy();
    expect(dialog().getByText('1,248,750')).toBeTruthy();
    expect(dialog().getByText('No XP in the pack')).toBeTruthy();
    expect(dialog().queryByRole('textbox', { name: 'Defeated Mother Sedge' })).toBeNull();
    expect(dialog().getByRole('button', { name: 'A foe with no XP in the pack counts nothing here. Give its XP under Additional XP.' })).toBeTruthy();
    expect(dialog().getByRole('button', { name: 'Add 1,248,820 XP' })).toBeTruthy();
    expect(dialog().queryByRole('button', { name: /From your setting/ })).toBeNull();
  });

  // Purpose: a count that isn't a whole number, or a sum over what one line holds, is said here and nothing is added.
  it('says why a count can’t be added', async () => {
    const user = userEvent.setup();
    const calls = open();
    const more = dialog().getByRole('textbox', { name: 'Additional XP' });
    await user.type(more, 'x');
    await user.click(dialog().getByRole('button', { name: /^Add / }));
    expect(dialog().getByRole('alert').textContent).toBe('Give each count as a whole number from 0.');
    await user.clear(more);
    await user.type(more, '99999999');
    await user.click(dialog().getByRole('button', { name: /^Add / }));
    expect(dialog().getByRole('alert').textContent).toBe('A line of party XP is at most 10,000,000. Set fewer, or give the rest by hand.');
    expect(calls.onEnd).not.toHaveBeenCalled();
    expect(calls.onAddXp).not.toHaveBeenCalled();
  });
});

describe('the two tabs (97-G20, 97-G21)', () => {
  // Purpose: with treasure left, Add puts the XP in and opens Treasure, and nothing ends; Skip there then ends it.
  it('Add opens Treasure, and Skip there ends the encounter', async () => {
    const user = userEvent.setup();
    const calls = open({ treasure: treasureOf([comb]) });
    expect(tab()).toBe('XP');
    await user.click(dialog().getByRole('button', { name: 'Add 70 XP' }));
    expect(calls.onAddXp).toHaveBeenCalledWith({ amount: 70, what: 'Bog lurker ×2' });
    await waitFor(() => expect(tab()).toBe('Treasure'));
    expect(calls.onEnd).not.toHaveBeenCalled();
    calls.again({ treasure: treasureOf([comb]), added: 70 });
    await user.click(dialog().getByRole('button', { name: 'Skip' }));
    expect(calls.onEnd).toHaveBeenCalledWith({});
  });

  // Purpose: XP that could not be added leaves the XP tab open with its counts, and nothing ends.
  it('keeps the XP tab when the XP can’t be added', async () => {
    const calls = open({ treasure: treasureOf([comb]), onAddXp: vi.fn(async () => false) });
    await userEvent.setup().click(dialog().getByRole('button', { name: 'Add 70 XP' }));
    expect(tab()).toBe('XP');
    expect(calls.onEnd).not.toHaveBeenCalled();
  });

  // Purpose: Treasure first, then XP: a Skip on Treasure opens XP with the counts the GM set, and Add there ends it with
  // that XP.
  it('Skip on Treasure opens XP with its counts kept, and Add ends the encounter', async () => {
    const user = userEvent.setup();
    const calls = open({ treasure: treasureOf([comb]) });
    await user.click(dialog().getByRole('button', { name: 'Raise Defeated Bog lurker' }));
    await user.click(dialog().getByRole('button', { name: 'Treasure' }));
    await user.click(dialog().getByRole('button', { name: 'Skip' }));
    expect(tab()).toBe('XP');
    await user.click(dialog().getByRole('button', { name: 'Add 105 XP' }));
    expect(calls.onAddXp).not.toHaveBeenCalled();
    expect(calls.onEnd).toHaveBeenCalledWith({ xp: { amount: 105, what: 'Bog lurker ×3' } });
  });

  // Purpose: the last treasure given is Treasure's commit: with the XP done it ends the encounter; else it opens XP.
  it('ends with the last treasure given once the XP is done, else opens XP', () => {
    let calls = open({ treasure: treasureOf([comb]), added: 70 });
    expect(tab()).toBe('Treasure');
    calls.again({ treasure: treasureOf([]), added: 70 });
    expect(calls.onEnd).toHaveBeenCalledWith({ said: true });
    cleanup();
    calls = open({ treasure: treasureOf([comb]) });
    calls.again({ treasure: treasureOf([]) });
    expect(calls.onEnd).not.toHaveBeenCalled();
    expect(tab()).toBe('XP');
  });

  // Purpose: the last thing destroyed ends nothing, though the XP is done: Undo then shows it here again, and Skip ends
  // the encounter. The same thing given after that Undo ends it as ever.
  it('stays open when the last treasure is destroyed, and Skip ends it', async () => {
    const calls = open({ treasure: treasureOf([comb]), added: 70 });
    const after = { ...treasureOf([]), destroyed: true };
    calls.again({ treasure: after, added: 70 });
    expect(calls.onEnd).not.toHaveBeenCalled();
    expect(tab()).toBe('Treasure');
    expect(dialog().getByText('No treasure left to give.')).toBeTruthy();
    await userEvent.setup().click(dialog().getByRole('button', { name: 'Skip' }));
    expect(calls.onEnd).toHaveBeenCalledWith({});
    calls.onEnd.mockClear();
    calls.again({ treasure: { ...treasureOf([comb]), destroyed: true }, added: 70 });
    calls.again({ treasure: treasureOf([]), added: 70 });
    expect(calls.onEnd).toHaveBeenCalledWith({ said: true });
  });

  // Purpose (#2191): the last thing given, taken back and given again ends the encounter by itself, as the first time did:
  // the end asked for before may have been refused, or never asked because of the Undo.
  it('ends again when the last treasure is taken back and given again', () => {
    const calls = open({ treasure: treasureOf([comb]), added: 70 });
    calls.again({ treasure: treasureOf([]), added: 70 });
    expect(calls.onEnd).toHaveBeenCalledTimes(1);
    calls.again({ treasure: treasureOf([comb]), added: 70 });
    expect(calls.onEnd).toHaveBeenCalledTimes(1);
    calls.again({ treasure: treasureOf([]), added: 70 });
    expect(calls.onEnd).toHaveBeenCalledTimes(2);
    expect(calls.onEnd).toHaveBeenLastCalledWith({ said: true });
  });

  // Purpose: treasure not yet read never counts as nothing left, so an Add before the read does not end the encounter.
  it('does not end while the treasure is still being read', async () => {
    const calls = open({ treasure: treasureOf([], false) });
    await userEvent.setup().click(dialog().getByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(calls.onAddXp).toHaveBeenCalledTimes(1));
    expect(calls.onEnd).not.toHaveBeenCalled();
    expect(dialog().getByText('Still reading what is left.')).toBeTruthy();
  });

  // Purpose: opened again after its XP went in, it offers no second Add; ✕ ends nothing; Skip with nothing left ends it
  // with no XP.
  it('never adds XP twice, and ✕ ends nothing', async () => {
    const user = userEvent.setup();
    let calls = open({ added: 70 });
    await user.click(dialog().getByRole('button', { name: 'XP' }));
    expect(dialog().getByText('70 XP added to party XP.')).toBeTruthy();
    expect(dialog().queryByRole('button', { name: /^Add / })).toBeNull();
    await user.click(dialog().getByRole('button', { name: 'Close' }));
    expect(calls.onClose).toHaveBeenCalledTimes(1);
    expect(calls.onEnd).not.toHaveBeenCalled();
    cleanup();
    calls = open();
    await user.click(dialog().getByRole('button', { name: 'Skip' }));
    expect(calls.onEnd).toHaveBeenCalledWith({});
  });

  // Purpose: when the XP already given can't be read, Resolve says so and offers no Add, as that could give it twice; a
  // Skip still ends the encounter.
  it('offers no Add while the XP already given can’t be read, and Skip still ends it', async () => {
    const calls = open({ added: 'unread' });
    expect(dialog().getByText(/^Couldn't load the XP this encounter gave\./)).toBeTruthy();
    expect(dialog().queryByRole('button', { name: /^Add / })).toBeNull();
    await userEvent.setup().click(dialog().getByRole('button', { name: 'Skip' }));
    expect(calls.onEnd).toHaveBeenCalledWith({});
  });
});

describe('what the XP tab asks of a card (foesXpAskOf)', () => {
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
    const asked = foesXpAskOf(card, new Map(), s);
    expect(asked.rows).toEqual([{ id: 'bog-lurker', name: 'Bog lurker', each: 35, count: 2, dice: '1d4' }]);
    expect(asked.note).toBe(NOTE);
    expect(asked.source).toBe('Fen Almanac, p. 31');
  });

  // Purpose (#2126): an adventure and its setting may each have a creature with one id. A card that names its pack
  // ("fen-rules:bank-heron") gives that pack's XP; one whose pack is not attached gives no row.
  it('reads the XP of the pack a card names, where two packs share an id', () => {
    const heron = (packId: string, name: string, xp: number) => ({ kind: 'statBlock', packId, packEntryId: 'bank-heron', name, data: { xp } });
    const own = heron('pack-reed', 'Bank heron', 5);
    const s = { packs: [{ packId: 'pack-reed', refId: 'reed-road' }, { packId: 'pack-fen', refId: 'fen-rules' }], rulesSets: [], all: [own], ownEntries: [own, heron('pack-fen', 'Giant heron', 80)] } as unknown as CampaignSetting;
    const rows = foesXpAskOf(met([{ statBlockId: 'bank-heron', count: 1 }, { statBlockId: 'fen-rules:bank-heron', count: 2 }, { statBlockId: 'hill-rules:bank-heron', count: 3 }]), new Map(), s).rows;
    expect(rows.map((r) => [r.name, r.each, r.count])).toEqual([['Bank heron', 5, 1], ['Giant heron', 80, 2]]);
  });

  // Purpose: people alone, or a foe with no XP in the pack, still give a tab to work with: Additional XP.
  it('has no foes’ rows for people, and a row at no XP for a foe without any', () => {
    const s = setting({}, [{ id: 'sedge', name: 'Mother Sedge', data: {} }]);
    expect(foesXpAskOf(met([{ npcId: 'ferryman' }]), new Map(), s)).toEqual({ rows: [], note: null, source: null });
    expect(foesXpAskOf(met([{ statBlockId: 'sedge', count: 2 }]), new Map(), s).rows).toEqual([{ id: 'sedge', name: 'Mother Sedge', each: null, count: 2, dice: null }]);
  });
});

// ---- The whole path on the GM's Scene: a hit's panel, its run answered, Resolve encounter, and the Undo ----

function table() {
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  const sam = world.addPerson('sam@lantern.example', 'Sam');
  const campaign = world.addCampaign('The Ash Barrows', gm);
  const wren = world.addCharacter(campaign, 'Wren', { ownerId: sam });
  world.addMember(campaign, sam, 'player', wren);
  return { gm, campaign };
}

/** Invented setting rules: a creeping mode whose wandering check rolls one table naming a stat block with XP. */
function withSetting(campaign: string, gm: string, treasure?: Record<string, unknown>[]) {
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
  entry('table', 'shallows', 'Shallow things', { die: 'd6', rows: [{ min: 1, max: 6, result: 'Bog lurkers', count: '1d4', statBlockId: 'bog-lurker', ...(treasure ? { treasure } : {}) }] });
  entry('statBlock', 'bog-lurker', 'Bog lurker', { description: 'A slow grey thing.', xp: 35, fields: { Armour: '7' } });
  entry('item', 'tide-comb', 'Shell comb', { category: 'gear', weightCoin: 1 });
  world.tables.campaign_packs.push({ id: 'link-fen', campaign_id: campaign, pack_id: 'pack-fen', pack_name: 'Fen Rules', option_choices: {}, overrides: {}, priority: 1 });
}

/** The GM's Scene with an answered encounter's panel open in the Urgent pop-up. */
async function answered(treasure?: Record<string, unknown>[]) {
  const { gm, campaign } = table();
  withSetting(campaign, gm, treasure);
  world.signInAs(gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await openTab(user, 'Scene');
  await screen.findByRole('heading', { name: /^(No session yet|Downtime)$/ });
  const start = screen.queryByRole('button', { name: 'Start session' });
  if (start) await user.click(start);
  await screen.findByText('Session 1');
  await startExpedition(user);
  await screen.findByRole('heading', { name: /, turn 1$/ });
  await user.click(await nextStep());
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
  // The encounter the hit queued is urgent: behind the "!" (92-3b).
  await openWaiting(user, /^Bog lurkers/);
  const panel = () => within(screen.getByRole('region', { name: /^Encounter waiting, / }));
  await panel().findByText('Hostile, attacks');
  const resolve = async () => {
    await user.click(await within(await screen.findByRole('region', { name: /^Encounter waiting, / })).findByRole('button', { name: 'Resolve encounter' }));
    await screen.findByRole('dialog', { name: 'Resolve encounter' });
    await dialog().findByRole('button', { name: 'Skip' });
  };
  return { gm, campaign, user, encounter, panel, resolve };
}
const undoOf = (text: string) => async () => within((await screen.findByText(text)).closest('.toast') as HTMLElement).getByRole('button', { name: 'Undo' });

describe("Resolve encounter on the GM's Scene", () => {
  // Purpose: with no treasure, Add ends the encounter as Done does and adds one line of party XP, source foes, "Bog
  // lurker ×2" at the dice count's average; the toast says so and its Undo takes the line out while the encounter stays
  // ended (its own log line brings it back); the expedition's clock has not moved.
  it('Add ends the encounter, adds one line, and the toast’s Undo takes the line out', async () => {
    const { user, encounter, resolve } = await answered();
    const clock = structuredClone(world.tables.expeditions);
    await resolve();
    expect(await dialog().findByText('Starts at the average.')).toBeTruthy();
    await user.click(dialog().getByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(world.tables.party_xp_lines).toHaveLength(1));
    expect(world.tables.party_xp_lines[0]).toMatchObject({ source: 'foes', amount: 70, what: 'Bog lurker ×2', from_kind: 'encounter', from_ref: encounter.id, undone: false });
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
    expect(world.tables.expeditions).toEqual(clock);
    expect(screen.queryByRole('dialog', { name: 'Resolve encounter' })).toBeNull();
    await user.click(await undoOf('Added 70 XP to party XP.')());
    await waitFor(() => expect(world.tables.party_xp_lines[0]).toMatchObject({ undone: true }));
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
  });

  // Purpose (#2368): while an encounter runs, its reaction already answered, its card is still `waiting` and its table's
  // row reads as any other; Resolve encounter alone makes the card `started`, and only then is the row marked resolved.
  it('marks the table’s row resolved once the encounter ends, not while it runs', async () => {
    const { user, resolve } = await answered();
    const theRow = async () => {
      await user.click(await encounterTile());
      return within(await screen.findByRole('dialog', { name: 'Encounter' })).findByRole('radio', { name: /Bog lurkers/ });
    };
    const close = async () => user.click(within(screen.getByRole('dialog', { name: 'Encounter' })).getByRole('button', { name: 'Close' }));
    const loads = vi.spyOn(encounterPlay, 'loadResolvedRows');
    await user.click(within(screen.getByRole('dialog', { name: 'Urgent' })).getByRole('button', { name: 'Close' }));
    const running = await theRow();
    expect(await loads.mock.results.at(-1)!.value).toEqual([]);
    expect(running.getAttribute('aria-label') ?? running.textContent).not.toMatch(/resolved/);
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    await close();

    await openWaiting(user, /^Bog lurkers/);
    await resolve();
    await user.click(dialog().getByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
    await theRow();
    expect(await screen.findByRole('radio', { name: /Bog lurkers.*, resolved$/ })).toBeTruthy();
    loads.mockRestore();
  });

  // Purpose (spec SB7: the end adds no turn): ending the encounter writes only its state, its XP line and the log, so the
  // clock, the lights and the plan stay as they are; the next tap on Next turn then moves one turn, no more.
  it('changes nothing else, and one Next turn after it moves one turn', async () => {
    const { user, resolve } = await answered();
    await screen.findByRole('heading', { name: /, turn 2$/, hidden: true });
    await resolve();
    const others = () => Object.entries(structuredClone(world.tables)).filter(([name]) => !['waiting_encounters', 'party_xp_lines', 'events'].includes(name));
    const before = others();
    await user.click(dialog().getByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(world.tables.party_xp_lines).toHaveLength(1));
    expect(others()).toEqual(before);
    await user.click(await nextStep());
    expect(await screen.findByRole('heading', { name: /, turn 3$/ })).toBeTruthy();
  });

  // Purpose: with Resolve open on two devices, the second Add gives nothing: it says what the encounter already gave.
  it('adds nothing when another device added the XP first', async () => {
    const { campaign, user, encounter, resolve } = await answered();
    await resolve();
    const add = await dialog().findByRole('button', { name: 'Add 70 XP' });
    const other = await world.db.rpc('add_party_xp', { campaign, source: 'foes', amount: 35, what: 'Bog lurker', from_kind: 'encounter', from_ref: encounter.id } as never);
    expect(other.error).toBeNull();
    await user.click(add);
    expect(await screen.findByText('This encounter already gave 35 XP to party XP. Nothing was added.')).toBeTruthy();
    expect(world.tables.party_xp_lines).toHaveLength(1);
  });

  // Purpose: a read of the XP already given that fails is said, never taken for "none given".
  it('says so when the XP already given can’t be read', async () => {
    const { user, panel } = await answered();
    world.failTable('party_xp_lines', 'Failed to fetch');
    await user.click(panel().getByRole('button', { name: 'Resolve encounter' }));
    expect(await dialog().findByText(/^Couldn't load the XP this encounter gave\./)).toBeTruthy();
  });

  // Purpose: when Add can't read what was given already, it adds nothing and says so, for another device may have added
  // it; "Encounter closed." has its Undo, and says that no XP went in.
  it('adds nothing when the XP already given can’t be read at Add', async () => {
    const { user, resolve } = await answered();
    await resolve();
    const add = await dialog().findByRole('button', { name: 'Add 70 XP' });
    world.failTable('party_xp_lines', 'Failed to fetch');
    await user.click(add);
    expect(await undoOf('Encounter closed.')()).toBeTruthy();
    expect(screen.getByText('No XP was added.')).toBeTruthy();
    expect(world.tables.party_xp_lines).toHaveLength(0);
  });

  // Purpose (review of #1049, nit 2): when Add's line can't be written after the encounter has ended, "Encounter
  // closed." still comes, with the Undo that brings the panel back.
  it('says Encounter closed, with Undo, when the XP line can’t be added', async () => {
    const { user, resolve } = await answered();
    const stand = world.db as unknown as { rpc: (name: string, args: unknown) => unknown };
    const real = stand.rpc.bind(world.db);
    stand.rpc = (name: string, args: unknown) => (name === 'add_party_xp' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : real(name, args));
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Add 70 XP' }));
    const undo = await undoOf('Encounter closed.')();
    expect(screen.getByText('No XP was added.')).toBeTruthy();
    expect(world.tables.party_xp_lines).toHaveLength(0);
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' });
    await user.click(undo);
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
  });

  // Purpose (97-G21): with treasure on the row, the XP goes in while the encounter waits; ✕ then ends nothing; opened
  // again it is on Treasure and gives no second XP; Send to party stash gives what is left and ends the encounter.
  it('gives the XP, then the treasure, and ends once both are done', async () => {
    const { user, resolve } = await answered([{ text: 'A pearl button', qty: 3 }, { text: 'A shell comb' }]);
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(world.tables.party_xp_lines).toHaveLength(1));
    await waitFor(() => expect(tab()).toBe('Treasure'));
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    await user.click(dialog().getByRole('button', { name: 'Close' }));
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    await resolve();
    await waitFor(() => expect(tab()).toBe('Treasure'));
    await user.click(await dialog().findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
    expect(world.tables.inventory_lines.filter((l) => l.how_got === 'found').map((l) => [l.name, l.qty, l.actor_id])).toEqual([['A pearl button', 3, null], ['A shell comb', 1, null]]);
    expect(world.tables.party_xp_lines).toHaveLength(1);
    expect(screen.queryByRole('dialog', { name: 'Resolve encounter' })).toBeNull();
  });

  // Purpose (#1879, #1870): the encounter's treasure is offered to no dead character.
  it('offers the encounter’s treasure to no dead character', async () => {
    const { user, resolve } = await answered([{ text: 'A shell comb' }]);
    const osk = world.addCharacter(String(world.tables.waiting_encounters[0]!.campaign_id), 'Osk', {});
    Object.assign(world.tables.actors.find((a) => a.id === osk)!, { status: 'dead' });
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(tab()).toBe('Treasure'));
    await user.click(await dialog().findByRole('button', { name: 'Give a shell comb' }));
    const give = within(await screen.findByRole('dialog', { name: 'Give a shell comb' }));
    expect(give.getByRole('radio', { name: 'Wren' })).toBeTruthy();
    expect(give.queryByRole('radio', { name: 'Osk' })).toBeNull();
  });

  // Purpose (final review of the Scene, N8): the last thing given ends the encounter, and only a waiting encounter shows its
  // treasure, so the give's Undo brings both back: the comb is offered in Resolve again, whoever it went to, and the
  // XP that went in stays in.
  it.each(['the party stash', 'Wren', 'someone outside the party'])('Undo of the last give, to %s, brings the encounter back with the thing', async (whom) => {
    const { user, resolve } = await answered([{ text: 'A shell comb' }]);
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(tab()).toBe('Treasure'));
    await user.click(await dialog().findByRole('button', { name: 'Give a shell comb' }));
    const give = within(await screen.findByRole('dialog', { name: 'Give a shell comb' }));
    if (whom === 'the party stash') await user.click(give.getByRole('button', { name: 'Send to party stash' }));
    else {
      await user.click(give.getByRole('radio', { name: whom === 'Wren' ? 'Wren' : 'Someone else' }));
      if (whom !== 'Wren') await user.type(give.getByRole('textbox', { name: 'Who or what gets it' }), 'the ferryman');
      await user.click(give.getByRole('button', { name: 'Give' }));
    }
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
    expect(screen.queryByRole('region', { name: /^Encounter waiting, / })).toBeNull();
    await user.click(await undoOf(whom === 'the party stash' ? 'Put in the party stash: a shell comb.' : whom === 'Wren' ? 'Sent to Wren: a shell comb.' : 'Gave a shell comb away to the ferryman.')());
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
    await openWaiting(user, /^Bog lurkers/);
    await resolve();
    expect(await dialog().findByRole('button', { name: 'Give a shell comb' })).toBeTruthy();
    expect(world.tables.inventory_lines.filter((l) => l.how_got === 'found')).toEqual([]);
    expect(world.tables.party_xp_lines).toHaveLength(1);
  });

  // Purpose (final review of the Scene, C3 nit 5): an end the database refuses keeps the encounter, and Resolve is back with the
  // count the GM set, so the same tap can be made again; while the answer is out Resolve is gone, as before.
  it('comes back with its counts when the end is refused', async () => {
    const { user, resolve } = await answered();
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Raise Defeated Bog lurker' }));
    const real = world.db.rpc.bind(world.db);
    let refuse = () => undefined as void;
    const refused = new Promise<unknown>((done) => (refuse = () => done({ data: null, error: { message: 'No connection.' } })));
    const rpc = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => (name === 'start_encounter' ? Object.assign(refused, { setHeader: () => refused }) : real(name as never, args))) as never);
    await user.click(dialog().getByRole('button', { name: 'Add 105 XP' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Resolve encounter' })).toBeNull());
    refuse();
    expect(await screen.findByRole('dialog', { name: 'Resolve encounter' })).toBeTruthy();
    expect((dialog().getByRole('textbox', { name: 'Defeated Bog lurker' }) as HTMLInputElement).value).toBe('3');
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    rpc.mockRestore();
    await user.click(dialog().getByRole('button', { name: 'Add 105 XP' }));
    await waitFor(() => expect(world.tables.party_xp_lines).toHaveLength(1));
    expect(screen.queryByRole('dialog', { name: 'Resolve encounter' })).toBeNull();
  });

  // Purpose (final review of the Scene, G4's open point): the encounter's end takes back what players were shown of its row;
  // the Undo that brings the encounter back shows it to them again, as the Undo of "Encounter closed." does.
  it('shows players the row again when the Undo of the last give brings the encounter back', async () => {
    const { campaign, user, encounter, resolve } = await answered([{ text: 'A shell comb' }]);
    const shown = () => world.tables.check_reveals.filter((r) => !r.taken_back).map((r) => r.words);
    const told = await world.db.rpc('show_check_words' as never, { campaign, result: encounter.check_result_id, words: 'Grey shapes in the reeds' } as never);
    expect(told.error).toBeNull();
    expect(shown()).toEqual(['Grey shapes in the reeds']);
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Skip' }));
    await user.click(await dialog().findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
    await waitFor(() => expect(shown()).toEqual([]));
    await user.click(await undoOf('Put in the party stash: a shell comb.')());
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
    await waitFor(() => expect(shown()).toEqual(['Grey shapes in the reeds']));
  });

  // Purpose (final review of the Scene, the joined look's nit 2): a tap on Next turn while the encounter comes back does not
  // cost the players the row: it is shown to them again once that save is done, and the turn is moved as well. The same
  // while the give's own Undo is still on its way, before the encounter's (#2191).
  it.each(['the give', 'the encounter’s end'])('shows players the row again when another save runs as the Undo of %s is on its way', async (which) => {
    const { campaign, user, encounter, resolve } = await answered([{ text: 'A shell comb' }]);
    const shown = () => world.tables.check_reveals.filter((r) => !r.taken_back).map((r) => r.words);
    const told = await world.db.rpc('show_check_words' as never, { campaign, result: encounter.check_result_id, words: 'Grey shapes in the reeds' } as never);
    expect(told.error).toBeNull();
    await screen.findByRole('heading', { name: /, turn 2$/, hidden: true });
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Skip' }));
    await user.click(await dialog().findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
    await waitFor(() => expect(shown()).toEqual([]));
    // That Undo is held on its way, so the tap on Next turn is saving when it lands.
    const endId = world.tables.events.find((e) => e.type === 'encounter.start')!.id;
    const real = world.db.rpc.bind(world.db);
    let land = () => undefined as void;
    const held = new Promise<void>((done) => (land = done));
    let onItsWay = false;
    const rpc = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
      const call = real(name as never, args);
      if (which === 'the give' ? name !== 'undo_find' : name !== 'undo_request_said' || (args as { event_id: string }).event_id !== endId) return call;
      onItsWay = true;
      const send = call.then.bind(call);
      call.then = ((onDone: never, onFail: never) => held.then(() => send(onDone, onFail))) as never;
      return call;
    }) as never);
    await user.click(await undoOf('Put in the party stash: a shell comb.')());
    await waitFor(() => expect(onItsWay).toBe(true));
    // End expedition waits for it: words shown after the end would stay with the players.
    await user.click(screen.getByRole('button', { name: 'Time options' }));
    await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
    await screen.findByText('Still saving…');
    await user.keyboard('{Escape}');
    await user.click(await nextStep());
    land();
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
    expect(await screen.findByRole('heading', { name: /, turn 3$/, hidden: true })).toBeTruthy();
    await waitFor(() => expect(shown()).toEqual(['Grey shapes in the reeds']));
    rpc.mockRestore();
  });

  // Purpose (N8): Undo of a give that ended nothing leaves the encounter waiting, and says nothing went wrong.
  it('Undo of a give that was not the last leaves the encounter as it is', async () => {
    const { user, resolve } = await answered([{ text: 'A shell comb' }, { text: 'Pearl buttons', qty: 3 }]);
    await resolve();
    await user.click(dialog().getByRole('button', { name: 'Treasure' }));
    await user.click(await dialog().findByRole('button', { name: 'Give a shell comb' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Give a shell comb' })).getByRole('button', { name: 'Send to party stash' }));
    const undo = await undoOf('Put in the party stash: a shell comb.')();
    // An earlier step's toast may still stand (std-49).
    const before = toastWords();
    await user.click(undo);
    expect(await dialog().findByRole('button', { name: 'Give a shell comb' })).toBeTruthy();
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    expect(newToasts(before)).toEqual([]);
    expect(screen.queryByText('Put in the party stash: a shell comb.')).toBeNull();
  });

  // Purpose (N8): an Undo tapped while the encounter's end is still on its way waits for it, then brings the encounter back.
  it('waits for an end still on its way before it brings the encounter back', async () => {
    const { user, resolve } = await answered([{ text: 'A shell comb' }]);
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Skip' }));
    const real = world.db.rpc.bind(world.db);
    let land = () => undefined as void;
    const held = new Promise<void>((done) => (land = done));
    const rpc = vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: never) => {
      const call = real(name as never, args);
      const send = call.then.bind(call);
      if (name === 'start_encounter') call.then = ((onDone: never, onFail: never) => held.then(() => send(onDone, onFail))) as never;
      return call;
    }) as never);
    await user.click(await dialog().findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(rpc.mock.calls.map(([name]) => name as string)).toContain('start_encounter'));
    await user.click(await undoOf('Put in the party stash: a shell comb.')());
    const ended = () => world.tables.events.filter((e) => e.type === 'encounter.start').length;
    expect(ended()).toBe(0);
    land();
    await waitFor(() => expect(ended()).toBe(1));
    await waitFor(() => expect(world.tables.inventory_lines.filter((l) => l.how_got === 'found')).toEqual([]));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' }));
  });

  // Purpose (N8): when the encounter's end can't be undone, the toast says that the treasure is back and what to do; when
  // the encounter can't be read, it says that instead.
  it.each([
    ['can’t come back', NOT_REOPENED],
    ['can’t be read', REOPEN_UNREAD],
  ])('says so when the last give is undone but the encounter %s', async (how, words) => {
    const { user, resolve } = await answered([{ text: 'A shell comb' }]);
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Skip' }));
    await user.click(await dialog().findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'started' }));
    const undo = await undoOf('Put in the party stash: a shell comb.')();
    if (words === REOPEN_UNREAD) world.failTable('waiting_encounters', 'Failed to fetch');
    else world.tables.events.splice(0, Infinity, ...world.tables.events.filter((e) => e.type !== 'encounter.start'));
    await user.click(undo);
    expect(await screen.findByText(words), how).toBeTruthy();
  });

  // Purpose (#1674's Destroy on an encounter's treasure):the item's own sheet destroys all that is left of it: it
  // leaves the list, no one gets it, the other item stays, and Undo puts it back.
  it('destroys a thing of the encounter, with Undo', async () => {
    const { user, resolve } = await answered([{ text: 'Pearl buttons', qty: 3 }, { text: 'A shell comb' }]);
    await resolve();
    await user.click(dialog().getByRole('button', { name: 'Treasure' }));
    await user.click(await dialog().findByRole('button', { name: /^(?!Give).*pearl button/i }));
    await user.click(within(await screen.findByRole('dialog', { name: /pearl button/i })).getByRole('button', { name: 'Destroy 3' }));
    const undo = await undoOf('Destroyed 3 pearl buttons.')();
    await waitFor(() => expect(dialog().queryByText(/pearl button/i)).toBeNull());
    expect(dialog().getByText(/shell comb/i)).toBeTruthy();
    expect(world.tables.place_units_gone).toHaveLength(1);
    expect(world.tables.inventory_lines.filter((l) => l.how_got === 'found')).toEqual([]);
    await user.click(undo);
    expect(await dialog().findByText(/pearl button/i)).toBeTruthy();
  });

  // Purpose (#2384): how many is picked on the item's own sheet here too: one destroyed leaves the sheet open on the other
  // two, and Give opens the Give sheet at the number picked.
  it('destroys and gives the number picked on its sheet', async () => {
    const { user, resolve } = await answered([{ text: 'Pearl buttons', qty: 3 }]);
    await resolve();
    await user.click(dialog().getByRole('button', { name: 'Treasure' }));
    await user.click(await dialog().findByRole('button', { name: /^(?!Give).*pearl button/i }));
    const first = within(await screen.findByRole('dialog', { name: '3 pearl buttons' }));
    await user.click(first.getByRole('button', { name: 'Lower How many' }));
    await user.click(first.getByRole('button', { name: 'Lower How many' }));
    await user.click(first.getByRole('button', { name: 'Destroy 1' }));
    expect(await screen.findByText('Destroyed 1 pearl buttons.')).toBeTruthy();
    const rest = within(await screen.findByRole('dialog', { name: '2 pearl buttons' }));
    expect(rest.getByLabelText<HTMLInputElement>('How many').value).toBe('2');
    await user.click(rest.getByRole('button', { name: 'Lower How many' }));
    await user.click(rest.getByRole('button', { name: 'Give 1' }));
    const give = within(await screen.findByRole('dialog', { name: 'Give 1 pearl buttons' }));
    expect(give.getByLabelText<HTMLInputElement>('How many').value).toBe('1');
    expect(world.tables.place_units_gone.map((u) => u.qty)).toEqual([1]);
  });

  // Purpose (97-G31, #2090): a magic item of the encounter has its rows on its sheet, each with its eye: one shown here is
  // shown on the line the item becomes once given, and the name stays hidden until its own eye is open.
  it('shows a magic item row by row, and what is shown goes with it', async () => {
    const comb = { text: 'A shell comb', magicItem: { name: 'Comb of the Tides', noticed: 'It smells of rain.', properties: [{ id: 'calm', lead: 'Calm', text: 'It calms one wave.' }] } };
    const { user, resolve } = await answered([comb, { text: 'Pearl buttons', qty: 3 }]);
    await resolve();
    await user.click(dialog().getByRole('button', { name: 'Treasure' }));
    await user.click(await dialog().findByRole('button', { name: /^(?!Give).*shell comb/i }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Comb of the Tides' }));
    expect(sheet.getByText('It smells of rain.')).toBeTruthy();
    const eye = (name: string) => sheet.findByRole('switch', { name: `Show players: ${name}` });
    expect((await eye('Name')).getAttribute('aria-checked')).toBe('false');
    await user.click(await eye('Calm'));
    await waitFor(() => expect(world.tables.magic_row_shows).toHaveLength(1));
    expect((await eye('Calm')).getAttribute('aria-checked')).toBe('true');
    expect((await eye('Name')).getAttribute('aria-checked')).toBe('false');
    await user.click(sheet.getByRole('button', { name: 'Close' }));
    await user.click(await dialog().findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(world.tables.inventory_lines.filter((l) => l.how_got === 'found')).toHaveLength(2));
    const line = world.tables.inventory_lines.find((l) => l.name === 'A shell comb')!;
    expect(world.tables.magic_items.map((i) => [i.name, i.line_ids])).toEqual([['Comb of the Tides', [line.id]]]);
  });

  // Purpose (#2090, its second review; hard rule 5): the database reads other words at that row than the sheet has (here a
  // pack changed since; or a table two packs have), or no magic item: the rows stand with no eye, for a tap would show the
  // other words, and the sheet says that the eyes can't be read (#2191).
  it.each(['another item', 'no magic item'])('gives no eyes, and says so, when the database reads %s at that row', async (what) => {
    const item = (text: string) => ({ text: 'A shell comb', magicItem: { name: 'Comb of the Tides', properties: [{ id: 'calm', lead: 'Calm', text }] } });
    const { user, resolve } = await answered([item('It calms one wave.')]);
    await resolve();
    const table = world.tables.library_entries.find((e) => e.id === 'entry-shallows')!;
    const { rows, ...rest } = table.data as { rows: Record<string, unknown>[] };
    table.data = { ...rest, rows: [{ ...rows[0], treasure: [what === 'another item' ? item('It drowns its holder.') : { text: 'A shell comb' }] }] };
    await user.click(dialog().getByRole('button', { name: 'Treasure' }));
    await user.click(await dialog().findByRole('button', { name: /^(?!Give).*shell comb/i }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Comb of the Tides' }));
    expect(await sheet.findByText(EYES_UNREAD)).toBeTruthy();
    expect(sheet.getByText('It calms one wave.', { exact: false })).toBeTruthy();
    expect(sheet.queryAllByRole('switch')).toEqual([]);
  });

  // Purpose (#2090, its review): a magic item that is one of the setting's items, given before anything of it was shown,
  // has its eyes on its sheet in the party stash, under the book's plain name (#2075), and a row shown there is shown for
  // that line.
  it('gives a magic item handed out first its eyes in the party stash', async () => {
    const comb = { text: 'A shell comb', itemId: 'tide-comb', magicItem: { name: 'Comb of the Tides', properties: [{ id: 'calm', lead: 'Calm', text: 'It calms one wave.' }] } };
    const { gm, campaign, user, resolve } = await answered([comb, { text: 'Pearl buttons', qty: 3 }]);
    await resolve();
    await user.click(dialog().getByRole('button', { name: 'Treasure' }));
    await user.click(await dialog().findByRole('button', { name: 'Send to party stash' }));
    await waitFor(() => expect(world.tables.inventory_lines.map((l) => l.source_entry_id)).toContain('tide-comb'));
    const line = world.tables.inventory_lines.find((l) => l.source_entry_id === 'tide-comb')!;
    // The panel says where it read the row, so the send writes down which magic item it was (#2113).
    const written = world.tables.events.find((e) => e.type === 'find.give' && e.target_table === 'places')!.after;
    expect(written).toMatchObject({ items: [{ line: line.id, name: 'Comb of the Tides', properties: ['calm'] }] });
    cleanup();
    render(
      <ToastHost>
        <WhosePack db={world.db} user={{ id: gm, roles: { [campaign]: 'gm' } } as CurrentUser} campaign={{ id: campaign, name: 'The Ash Barrows', role: 'gm', line: null }} onChanged={() => undefined} onPlayer={() => undefined} />
      </ToastHost>,
    );
    await user.click(within(await screen.findByRole('group', { name: 'Whose pack' })).getByRole('button', { name: 'Party Stash' }));
    await user.click(await screen.findByRole('button', { name: /^A shell comb/ }));
    const sheet = within(await screen.findByRole('dialog', { name: 'A shell comb' }));
    await user.click(await sheet.findByRole('switch', { name: 'Show players: Calm' }));
    await waitFor(async () => expect((await loadShownMagicRows(world.db, campaign))?.get(String(line.id))).toEqual({ name: null, properties: [{ lead: 'Calm', text: 'It calms one wave.' }] }));
  });

  // Purpose: with the XP in and one thing left, Destroy leaves the encounter waiting, and Undo shows the thing again.
  it('keeps the encounter waiting when its last thing is destroyed', async () => {
    const { user, resolve } = await answered([{ text: 'A shell comb' }]);
    await resolve();
    await user.click(await dialog().findByRole('button', { name: 'Add 70 XP' }));
    await waitFor(() => expect(tab()).toBe('Treasure'));
    await user.click(await dialog().findByRole('button', { name: /^(?!Give).*shell comb/i }));
    await user.click(within(await screen.findByRole('dialog', { name: /shell comb/i })).getByRole('button', { name: 'Destroy' }));
    const undo = await undoOf('Destroyed a shell comb.')();
    expect(await dialog().findByText('No treasure left to give.')).toBeTruthy();
    expect(world.tables.waiting_encounters[0]).toMatchObject({ state: 'waiting' });
    await user.click(undo);
    expect(await dialog().findByText(/shell comb/i)).toBeTruthy();
  });
});
