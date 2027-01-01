// @vitest-environment jsdom
// The encounter run (the encounter loop, EN3a: docs/specs/encounter-loop.md, "EN3. The run of sheets", Seam 3; redrawn for
// the new Scene, docs/specs/scene-build.md, SB7, #1678: page 97, frames 97-G14 to 97-G18), clicked through against the
// stand-in database. Invented setting and names only.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { EncounterStep } from '../modules/expedition/encounterSequence.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { mayUndo } from '../core/undo.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { DISTANCE_AT_ZERO } from './EncounterDistance.tsx';
import type { ReactionParty } from './EncounterReaction.tsx';
import { EncounterRun, type EncounterRunProps } from './EncounterRun.tsx';

vi.mock('./services.ts', async () => {
  const { createAppRegistry } = await import('./commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

let world: FakeWorld;
let campaign: string;
let user: CurrentUser;

beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.signInAs(gm);
  user = { id: gm, roles: { [campaign]: 'gm' } };
  world.tables.waiting_encounters.push({
    id: 'waiting-1', campaign_id: campaign, expedition_id: null, check_result_id: null, watch: null, state: 'waiting', started_at: null,
    dismissed_at: null, created_by: gm, undone: false, version: 1, created_at: '2026-12-05T10:00:00Z',
  });
});

afterEach(() => cleanup());

const SURPRISE: EncounterStep = { id: 'fen-surprise', kind: 'surprise', heading: 'Caught unawares', text: 'Each side that did not expect the other rolls a die.', source: 'Fen Rules, p. 41' };
const DISTANCE: Extract<EncounterStep, { kind: 'distance' }> = {
  id: 'fen-distance', kind: 'distance', heading: 'How far', text: 'In a hall 1d8 × 10 feet; on the open fen 1d12 × 10 yards.', source: null,
  distance: { unit: 'feet', average: 45, step: 10 }, rolls: { roll: '1d8 × 10', whenSurprised: null },
};
const INITIATIVE: EncounterStep = { id: 'fen-initiative', kind: 'initiative', heading: 'Who goes first', text: 'Each side rolls; the higher acts first.', source: 'Fen Rules, p. 42' };
const OTHER: EncounterStep = { id: 'fen-omens', kind: 'other', heading: 'Omens', text: 'Look to the reeds for a sign.', source: null };

function run(steps: EncounterStep[], otherName = 'Lurkers', party: EncounterRunProps['party'] = null) {
  const onEnd = vi.fn();
  render(
    <ToastHost>
      <EncounterRun db={world.db} user={user} campaignId={campaign} encounterId="waiting-1" run={1} steps={steps} otherName={otherName} onEnd={onEnd} party={party} />
    </ToastHost>,
  );
  return { onEnd, user: userEvent.setup() };
}

const sheet = () => screen.getByRole('dialog');
const at = (name: string) => screen.findByRole('dialog', { name });
const button = (name: string | RegExp) => within(sheet()).getByRole('button', { name });
const answers = () => world.tables.encounter_answers;
const lines = () => world.tables.events.filter((e) => String(e.type).startsWith('encounter.'));

describe('The encounter run', () => {
  // Purpose (97-G14): the first sheet is the pack's heading, its words, one answer a side (the other side "Foes") and the
  // source at the foot; no answer has the accent, and there is no step count, no Back and no rules link.
  it('shows Surprise with the words, four plain answers and the source, and no count, Back or link', () => {
    run([SURPRISE, DISTANCE, INITIATIVE]);
    expect(screen.getByRole('dialog', { name: 'Caught unawares' })).toBeTruthy();
    expect(within(sheet()).getByText('Each side that did not expect the other rolls a die.')).toBeTruthy();
    const group = within(sheet()).getByRole('group', { name: 'Who is surprised?' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Party', 'Foes', 'Both', 'Neither']);
    const source = within(sheet()).getByText('From your setting’s rules: Fen Rules, p. 41.');
    expect(group.compareDocumentPosition(source) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(sheet().querySelector('.button-primary')).toBeNull();
    expect(within(sheet()).queryByText(/stage|1 of 3/)).toBeNull();
    expect(within(sheet()).queryByRole('button', { name: /^Back/ })).toBeNull();
    expect(within(sheet()).queryByRole('link')).toBeNull();
  });

  // Purpose: a run by taps: Surprise's answer logs its line and opens the next sheet; Initiative's likewise; a step the
  // app has no sheet for (a kind it doesn't know) is its words and a plain Next that logs nothing; the last answer ends
  // the run. The button says "Foes"; the answer kept names the other side.
  it('logs Surprise and Initiative by taps, and Next on a step of words logs nothing', async () => {
    const { onEnd, user: tap } = run([SURPRISE, OTHER, INITIATIVE]);
    await tap.click(button('Foes'));
    await at('Omens');
    expect(answers().map((a) => [a.kind, a.answer, a.other_name, a.run])).toEqual([['surprise', 'others', 'Lurkers', 1]]);
    expect(lines().map((e) => e.type)).toEqual(['encounter.surprise']);
    await tap.click(button('Next'));
    await at('Who goes first');
    expect(lines()).toHaveLength(1);
    const group = within(sheet()).getByRole('group', { name: 'Who won?' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Party', 'Foes', 'Tie']);
    await tap.click(within(group).getByRole('button', { name: 'Party' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(answers().map((a) => [a.kind, a.answer])).toEqual([['surprise', 'others'], ['initiative', 'party']]);
  });

  // Purpose (SB7): ✕ on the second sheet ends the whole run, not the step, and keeps the answer given.
  it('ends the run on the X, the first answer kept', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE, OTHER]);
    await tap.click(button('Party'));
    await at('Who goes first');
    await tap.click(button('Close'));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog', { name: 'Omens' })).toBeNull();
    expect(answers().map((a) => [a.kind, a.undone])).toEqual([['surprise', false]]);
  });

  // Purpose: Escape on the second sheet ends the whole run, the first answer kept.
  it('ends the run on Escape, the first answer kept', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(button('Party'));
    await at('Who goes first');
    await tap.keyboard('{Escape}');
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers().map((a) => [a.kind, a.undone])).toEqual([['surprise', false]]);
  });

  // Purpose: a tap outside the sheet (on the dimmed page) ends the whole run, the answers so far kept.
  it('ends the run on a tap outside', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(button('Party'));
    await at('Who goes first');
    fireEvent.pointerDown(document.querySelector('.dialog__backdrop')!);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers()).toHaveLength(1);
  });

  // Purpose: a swipe down on the sheet's head ends the whole run, the answers so far kept; a short drag does nothing.
  it('ends the run on a swipe down', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(button('Party'));
    await at('Who goes first');
    const head = sheet().querySelector('.dialog__head')!;
    fireEvent.pointerDown(head, { clientY: 100, pointerId: 1 });
    fireEvent.pointerUp(head, { clientY: 130, pointerId: 1 });
    expect(onEnd).not.toHaveBeenCalled();
    fireEvent.pointerDown(head, { clientY: 100, pointerId: 1 });
    fireEvent.pointerUp(head, { clientY: 260, pointerId: 1 });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers()).toHaveLength(1);
  });

  // Purpose: a refused step brings its sheet back with the reason (here the card was dismissed meanwhile; the next sheet
  // opened at the tap, ST4b).
  it('keeps the sheet open with the reason when a step is refused', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    world.tables.waiting_encounters[0]!.state = 'dismissed';
    await tap.click(button('Party'));
    expect(await screen.findByText('That encounter was dismissed.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Caught unawares' })).toBeTruthy();
    expect(onEnd).not.toHaveBeenCalled();
    expect(answers()).toEqual([]);
  });

  // Purpose: a pack with no sequence gives the plain headings and no words: the sheet shows no source line.
  it('shows a plain step with no words and no source', () => {
    run([{ id: 'surprise', kind: 'surprise', heading: 'Surprise', text: null, source: null }]);
    expect(screen.getByRole('dialog', { name: 'Surprise' })).toBeTruthy();
    expect(within(sheet()).queryByText(/From your setting/)).toBeNull();
  });

  // Purpose (std-5; 97-G14): the step's heading is the pop-up's one title on every sheet of the run.
  it('sets the step’s heading as the pop-up’s title', async () => {
    const { user: tap } = run([SURPRISE, INITIATIVE]);
    expect(within(sheet()).getByRole('heading', { name: 'Caught unawares' }).className).toBe('dialog__title');
    await tap.click(button('Party'));
    expect((await screen.findByRole('heading', { name: 'Who goes first' })).className).toBe('dialog__title');
  });
});

describe('The pack’s words on a sheet (97-G14, 97-G16)', () => {
  // Purpose: the paragraph that names a die stands beside a die glyph with its dice bold, the rest after it.
  it('draws the roll beside its die, the dice bold', () => {
    run([{ ...SURPRISE, text: { blocks: [{ kind: 'p', text: 'A lit lantern surprises no one.' }, { kind: 'p', text: 'Each side rolls 1d10.' }] } }]);
    const roll = sheet().querySelector('.encounter-roll')!;
    expect(roll.textContent).toBe('Each side rolls 1d10.');
    expect(roll.querySelector('svg')).not.toBeNull();
    expect(roll.querySelector('strong')!.textContent).toBe('1d10');
    expect(within(sheet()).getByText('A lit lantern surprises no one.').closest('.encounter-roll')).toBeNull();
  });

  // Purpose (97-G16): when every other piece has a name of its own, each is a box under its name.
  it('draws named pieces in boxes', () => {
    run([{ ...INITIATIVE, text: { blocks: [{ kind: 'p', text: 'Each side rolls 1d8.' }, { kind: 'lead', lead: 'A tie.', text: 'Both act at once.' }, { kind: 'lead', lead: 'Each round.', text: 'Roll again.' }] } }]);
    const boxes = [...sheet().querySelectorAll('.encounter-run__box')];
    expect(boxes.map((b) => [b.querySelector('strong')!.textContent, b.querySelector('p')!.textContent])).toEqual([['A tie', 'Both act at once.'], ['Each round', 'Roll again.']]);
  });

  // Purpose (cef-1 to cef-11): words with sub-headings keep the book format.
  it('sets the step’s words in the book format', () => {
    run([{ ...SURPRISE, text: { blocks: [{ kind: 'h', text: 'Lights' }, { kind: 'p', text: 'A lit lantern surprises no one.' }] } }]);
    expect(within(sheet()).getByText('Lights').tagName).toBe('H4');
    expect(within(sheet()).getByText('Lights').closest('.book-faces')).not.toBeNull();
  });
});

const ROWS = [
  { range: '2–4', result: 'Hostile', meaning: 'Attacks, or drives the party off' },
  { range: '5–7', result: 'Wary', meaning: 'Keeps its distance; may talk' },
  { range: '8–10', result: 'Neutral', meaning: 'Waits to see what the party does' },
  { range: '11–13', result: 'Curious', meaning: 'Comes closer; will trade words' },
  { range: '14–16', result: 'Friendly', meaning: 'Offers help or company' },
];
const ACTIONS: Extract<EncounterStep, { kind: 'actions' }> = {
  id: 'fen-actions', kind: 'actions', heading: 'Reaction', text: 'The side that won acts first.', source: 'Fen Rules, p. 42',
  reaction: { table: { id: 'fen-reaction', name: 'Reaction' }, rows: ROWS }, modifierColumn: 'parley',
};
const row = (charm: number) => ({ 'abilityModifiers.CHARM': { parley: charm } });
const PARTY: ReactionParty = {
  characters: [{ id: 'wren', name: 'Wren', filled: row(1), bonuses: [] }, { id: 'ash', name: 'Ash', filled: row(2), bonuses: [] }, { id: 'moss', name: 'Moss', filled: row(2), bonuses: [] }],
  caller: 'wren',
  initiativeForEach: false,
  tables: [{ ability: 'CHARM', rows: [{ range: '3–12', words: '0' }, { range: '13–18', words: '+1' }] }],
  abilityName: (key) => (key === 'CHARM' ? 'Charm' : key),
};
const field = () => within(sheet()).getByRole('textbox', { name: 'Distance in feet' }) as HTMLInputElement;
const distanceAnswers = () => answers().filter((a) => a.kind === 'distance').map((a) => [a.distance, a.unit, a.undone]);

describe('Distance (97-G15)', () => {
  // Purpose: the roll for the way the party explores now, and none of the pack's words for the other ways; the field opens
  // at the roll's average; two taps on + step by the multiplier; Set distance, the sheet's one accent, logs the number and
  // the unit and opens the next sheet.
  it('shows only this way’s roll, steps by the multiplier and logs the number with Set distance', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    expect(sheet().querySelector('.encounter-roll')!.textContent).toBe('Roll 1d8 × 10 feet');
    expect(within(sheet()).queryByText(/open fen/)).toBeNull();
    expect(within(sheet()).queryByText('If surprised')).toBeNull();
    expect(field().value).toBe('45');
    expect([...sheet().querySelectorAll('.button-primary')].map((b) => b.textContent)).toEqual(['Set distance']);
    await tap.click(button('Raise Distance in feet'));
    await tap.click(button('Raise Distance in feet'));
    expect(field().value).toBe('65');
    await tap.click(button('Set distance'));
    await at('Who goes first');
    expect(distanceAnswers()).toEqual([[65, 'feet', false]]);
    expect(lines().map((e) => e.type)).toEqual(['encounter.distance']);
  });

  // Purpose: Enter in the field does what Set distance does: logs the number shown.
  it('logs the number on Enter', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.click(field());
    await tap.keyboard('{Enter}');
    await at('Who goes first');
    expect(distanceAnswers()).toEqual([[45, 'feet', false]]);
  });

  // Purpose: Set distance on an emptied field logs nothing and opens the next sheet.
  it('logs nothing for an emptied field', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.clear(field());
    await tap.click(button('Set distance'));
    await at('Who goes first');
    expect(answers()).toEqual([]);
  });

  // Purpose: a distance of 0 and of 999 log as typed; the minus at 0 stays tappable and says why, the number unchanged.
  it.each([['0', 0], ['999', 999]])('logs %s as typed', async (typed, kept) => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.clear(field());
    await tap.type(field(), typed);
    if (kept === 0) {
      await tap.click(button('Lower Distance in feet'));
      expect(within(sheet()).getByText(DISTANCE_AT_ZERO)).toBeTruthy();
      expect(field().value).toBe('0');
    }
    await tap.click(button('Set distance'));
    await at('Who goes first');
    expect(distanceAnswers()).toEqual([[kept, 'feet', false]]);
  });

  // Purpose: where the pack has no roll the app reads, the field is empty: − says why at the first tap, and a screen
  // reader does not hear of an average (#2457).
  it('says why at the first − of an empty field, and names no average', async () => {
    const { user: tap } = run([{ ...DISTANCE, distance: { ...DISTANCE.distance, average: null }, rolls: { roll: null, whenSurprised: null } }, INITIATIVE]);
    const box = within(sheet()).getByRole('textbox', { name: /^Distance in/ }) as HTMLInputElement;
    expect(box.value).toBe('');
    expect(within(sheet()).queryByText('Starts at the average.')).toBeNull();
    await tap.click(button(/^Lower Distance in/));
    expect(within(sheet()).getByText(DISTANCE_AT_ZERO)).toBeTruthy();
  });

  // Purpose: a step below 0 from a small number stops at 0, never under it.
  it('stops the minus at 0', async () => {
    const { user: tap } = run([DISTANCE]);
    await tap.clear(field());
    await tap.type(field(), '5');
    await tap.click(button('Lower Distance in feet'));
    expect(field().value).toBe('0');
  });

  // Purpose: a pack with no roll the app reads shows its own words, and opens the field empty, steps of 1, with the unit.
  it('shows the pack’s words and an empty field when it has no roll', async () => {
    const { user: tap } = run([{ ...DISTANCE, text: 'As far as the light carries.', distance: { unit: 'yards', average: null, step: 1 }, rolls: { roll: null, whenSurprised: null } }]);
    const box = within(sheet()).getByRole('textbox', { name: 'Distance in yards' }) as HTMLInputElement;
    expect(within(sheet()).getByText('As far as the light carries.')).toBeTruthy();
    expect(within(sheet()).getByText('yards')).toBeTruthy();
    expect(box.value).toBe('');
    await tap.click(button('Raise Distance in yards'));
    await tap.click(button('Raise Distance in yards'));
    expect(box.value).toBe('2');
  });

  // Purpose: a number that isn't whole is refused with the command's words, and its sheet comes back (ST4b).
  it('keeps the sheet open with the reason for a number that is not whole', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.clear(field());
    await tap.type(field(), '4.5');
    await tap.click(button('Set distance'));
    expect(await screen.findByText('The distance is a whole number, 0 or more.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'How far' })).toBeTruthy();
    expect(answers()).toEqual([]);
  });
});

/** Distance with a surprised roll (es-1): 1d6 × 10 when someone is surprised, beside the mode's own roll. */
const DISTANCE_S: EncounterStep = { ...DISTANCE, distance: { unit: 'feet', average: 45, step: 10, whenSurprised: { average: 30, step: 10 } }, rolls: { roll: '1d8 × 10', whenSurprised: '1d6 × 10' } };

describe('Distance after a surprise (es-1; 97-G15)', () => {
  // Purpose: the surprised roll stands in its own box, "If surprised", beside the way's roll.
  it('shows the surprised roll in its box', () => {
    run([DISTANCE_S]);
    const box = within(sheet()).getByText('If surprised').parentElement!;
    expect(box.textContent).toBe('If surprisedRoll 1d6 × 10 feet instead.');
  });

  // Purpose (es-1): after "Party surprised", the other side's or Both, the field opens at the surprised roll's average and
  // steps by its multiplier; after Neither, at the way's own.
  it.each([['Party', '30'], ['Foes', '30'], ['Both', '30'], ['Neither', '45']])('after %s opens at %s', async (name, average) => {
    const { user: tap } = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await tap.click(button(name));
    await at('How far');
    expect(field().value).toBe(average);
    await tap.click(button('Raise Distance in feet'));
    expect(field().value).toBe(String(Number(average) + 10));
  });

  // Purpose (es-1): with Surprise still to come, or no surprised roll in the pack, the field opens at the way's own roll.
  it('opens at the way’s own roll with Surprise to come, or with no surprised roll', async () => {
    run([DISTANCE_S, SURPRISE]);
    expect(field().value).toBe('45');
    cleanup();
    const { user: tap } = run([SURPRISE, DISTANCE, INITIATIVE]);
    await tap.click(button('Party'));
    await at('How far');
    expect(field().value).toBe('45');
  });
});

describe('Modifier (Kindred or class) (#2599)', () => {
  const from = { source: 'Bog folk', from: 'kindred', with: null } as const;
  const WITH: ReactionParty = {
    ...PARTY,
    characters: [
      { ...PARTY.characters[0]!, bonuses: [{ ...from, when: 'with herons', reaction: 1 }, { ...from, when: null, initiative: 'winsTies' }, { ...from, when: null, surprisedOn: 1 }] },
      ...PARTY.characters.slice(1),
    ],
  };
  const box = () => within(sheet()).queryByText('Modifier (Kindred or class)')?.parentElement ?? null;

  // Purpose: each sheet has the box over its answers, with who, how much, when and from what; nothing in it can be tapped,
  // and the answers stay as they are.
  it('stands over the answers of Surprise, Initiative and Reaction', () => {
    const said = (step: EncounterStep, answer: string) => {
      run([step], 'Lurkers', WITH);
      const shown = box()!;
      const group = within(sheet()).getByRole('group', { name: answer });
      expect(shown.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(shown).queryByRole('button')).toBeNull();
      const words = shown.textContent;
      cleanup();
      return words;
    };
    expect(said(SURPRISE, 'Who is surprised?')).toBe('Modifier (Kindred or class)WWren: Surprised on a 1 only, from Bog folk');
    expect(said(INITIATIVE, 'Who won?')).toBe('Modifier (Kindred or class)WWren: Acts first on a tie, from Bog folk');
    expect(said(ACTIONS, 'The reaction')).toBe('Modifier (Kindred or class)WWren: +1 with herons, from Bog folk');
  });

  // Purpose: a pack whose reaction names no score column, or has no table, still has the box, and the step's words stay on
  // the sheet.
  it('stands on a Reaction sheet with no column, and with no table, too', () => {
    for (const without of [{ modifierColumn: null }, { reaction: null }]) {
      run([{ ...ACTIONS, ...without }], 'Lurkers', WITH);
      expect(box()).not.toBeNull();
      expect(within(sheet()).getByText('The side that won acts first.')).toBeTruthy();
      cleanup();
    }
  });

  // Purpose (cs-55): characters that can't be read are said, on a sheet that would show their modifiers alone; the
  // answers stay, so the run goes on.
  it('says when the characters can’t be read, and the answers stay', async () => {
    const { user: tap } = run([SURPRISE, OTHER], 'Lurkers', 'unread');
    expect(within(sheet()).getByRole('alert').textContent).toBe("Couldn't read the characters. Check your connection and try again.");
    expect(button('Try again')).toBeTruthy();
    await tap.click(button('Party'));
    await at('Omens');
    expect(within(sheet()).queryByRole('alert')).toBeNull();
  });

  // Purpose: with no such bonus in the group there is no box, nor on a step that no bonus is for.
  it('is not there with no bonus, nor on Distance or a step of words', () => {
    for (const [step, party] of [[SURPRISE, PARTY], [INITIATIVE, PARTY], [ACTIONS, PARTY], [DISTANCE, WITH], [OTHER, WITH], [SURPRISE, null]] as const) {
      run([step], 'Lurkers', party);
      expect(box(), step.kind).toBeNull();
      cleanup();
    }
  });
});

describe('Reaction (97-G17, 97-G18)', () => {
  const boxes = () => [...sheet().querySelectorAll('.encounter-run__boxes > *')].map((b) => b.textContent);

  // Purpose: the pack's words, the caller's modifier and the party's highest with who and which ability, one row a reaction
  // with its range, result and meaning, none with the accent; a row's tap logs the reaction and ends the run.
  it('shows the two modifiers and the five rows, and a row logs the reaction', async () => {
    const { onEnd, user: tap } = run([ACTIONS], 'Lurkers', PARTY);
    expect(boxes()).toEqual(['Modifier (Caller)WWren: +1 from Charm', 'Modifier (Highest)AMAsh, Moss: +2 from Charm']);
    const group = within(sheet()).getByRole('group', { name: 'The reaction' });
    expect(within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      '2–4, Hostile, Attacks, or drives the party off', '5–7, Wary, Keeps its distance; may talk', '8–10, Neutral, Waits to see what the party does',
      '11–13, Curious, Comes closer; will trade words', '14–16, Friendly, Offers help or company',
    ]);
    expect(sheet().querySelector('.button-primary')).toBeNull();
    await tap.click(within(group).getByRole('button', { name: /Neutral/ }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(answers().map((a) => [a.kind, a.answer, a.other_name])).toEqual([['reaction', 'Neutral', 'Lurkers']]);
  });

  // Purpose (97-G18): the caller's box opens "Reaction modifiers" over the sheet with the ability's table and its source;
  // its ✕ and Escape close it alone: the run stands where it was, nothing logged.
  it('opens the modifiers’ table from the caller’s box, and closes it alone', async () => {
    const { onEnd, user: tap } = run([ACTIONS], 'Lurkers', PARTY);
    const open = () => tap.click(screen.getByRole('button', { name: /^Modifier \(Caller\)/ }));
    await open();
    const over = await at('Reaction modifiers');
    expect(within(over).getAllByRole('row').map((r) => [...r.children].map((c) => c.textContent))).toEqual([['Charm', 'Modifier'], ['3–12', '0'], ['13–18', '+1']]);
    expect(within(over).getByText('From your setting’s rules: Fen Rules, p. 42.')).toBeTruthy();
    await tap.click(within(over).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reaction modifiers' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Reaction' })).toBeTruthy();
    await open();
    await at('Reaction modifiers');
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Reaction modifiers' })).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Reaction' })).toBeTruthy();
    expect(onEnd).not.toHaveBeenCalled();
    expect(world.tables.events).toEqual([]);
  });

  // Purpose (97-G17, 97-G18): the sheet keeps the roll alone; the step's other words stand in the modifiers' pop-up, the
  // plain ones first and a named one in its box.
  it('keeps the roll on the sheet and the other words in the pop-up', async () => {
    const text = { blocks: [{ kind: 'p' as const, text: 'Roll 2d8.' }, { kind: 'p' as const, text: 'The best speaker speaks.' }, { kind: 'lead' as const, lead: 'Other.', text: 'A gift offered: +1.' }] };
    const { user: tap } = run([{ ...ACTIONS, text }], 'Lurkers', PARTY);
    expect(sheet().querySelector('.encounter-roll')?.textContent).toBe('Roll 2d8.');
    expect(within(sheet()).queryByText('The best speaker speaks.')).toBeNull();
    await tap.click(screen.getByRole('button', { name: /^Modifier \(Caller\)/ }));
    const over = await at('Reaction modifiers');
    expect(within(over).getByText('The best speaker speaks.')).toBeTruthy();
    expect(over.querySelector('.encounter-run__box')?.textContent).toBe('OtherA gift offered: +1.');
    expect(within(over).queryByText('Roll 2d8.')).toBeNull();
  });

  // Purpose: with no caller the caller's box says so; a caller who is also the highest stands in both boxes.
  it('says No caller, and names a caller who is the highest in both boxes', () => {
    run([ACTIONS], 'Lurkers', { ...PARTY, caller: null });
    expect(boxes()[0]).toBe('Modifier (Caller)No caller');
    cleanup();
    run([ACTIONS], 'Lurkers', { ...PARTY, characters: PARTY.characters.slice(0, 2), caller: 'ash' });
    expect(boxes()).toEqual(['Modifier (Caller)AAsh: +2 from Charm', 'Modifier (Highest)AAsh: +2 from Charm']);
  });

  // Purpose (SB-6): with no column named by the pack, no modifiers; the rows and the words still show. With the party not
  // yet read, the modifiers wait and the rows do not.
  it('shows no modifiers with no column, or before the party is read, and the rows still', () => {
    run([{ ...ACTIONS, modifierColumn: null }], 'Lurkers', PARTY);
    expect(boxes()).toEqual([]);
    expect(within(sheet()).getAllByRole('button', { name: /^\d/ })).toHaveLength(5);
    expect(within(sheet()).getByText('The side that won acts first.')).toBeTruthy();
    cleanup();
    run([ACTIONS], 'Lurkers', null);
    expect(boxes()).toEqual([]);
    expect(within(sheet()).getAllByRole('button', { name: /^\d/ })).toHaveLength(5);
  });

  // Purpose: a three-row table gives three rows.
  it('gives as many rows as the table has', () => {
    run([{ ...ACTIONS, reaction: { table: { id: 't', name: 'Reaction' }, rows: ROWS.filter((_, i) => i % 2 === 0) } }]);
    expect(within(within(sheet()).getByRole('group', { name: 'The reaction' })).getAllByRole('button')).toHaveLength(3);
  });

  // Purpose: with no table, the step's words and one plain Done, which logs nothing.
  it('shows the words and Done with no table', async () => {
    const { onEnd, user: tap } = run([{ ...ACTIONS, reaction: null }]);
    expect(within(sheet()).getByText('The side that won acts first.')).toBeTruthy();
    expect(within(sheet()).queryByRole('group', { name: 'The reaction' })).toBeNull();
    expect(button('Done').classList.contains('button-secondary')).toBe(true);
    await tap.click(button('Done'));
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(world.tables.events).toEqual([]);
  });
});

describe('The end of a run (EN3b)', () => {
  // Purpose (notices-for-the-gm, "An encounter run"; 92-3b): a full run ends with no toast; each answer keeps its log
  // line, and the log offers Undo for the last one (its command among the undoable makings, as the log reads it).
  it('ends a full run with no toast, the last answer’s Undo in the log', async () => {
    const { onEnd, user: tap } = run([SURPRISE, DISTANCE, INITIATIVE, ACTIONS], 'Lurkers', PARTY);
    await tap.click(button('Foes'));
    await at('How far');
    await tap.click(button('Set distance'));
    await at('Who goes first');
    await tap.click(button('Party'));
    await at('Reaction');
    await tap.click(button(/Neutral/));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(lines().map((e) => e.type)).toEqual(['encounter.surprise', 'encounter.distance', 'encounter.initiative', 'encounter.reaction']);
    expect(screen.queryByText('The reaction was Neutral.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    const last = lines().at(-1)!;
    expect(mayUndo(String(last.type), [{ before: last.before, after: last.after, targetId: last.target_id as string | null }], registry.undoKinds())).toBe(true);
  });

  // Purpose (92-3b): a run that ends early (✕) shows no toast either; the answer logged is kept.
  it('shows no toast on the X, the answer kept', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(button('Foes'));
    await at('Who goes first');
    await tap.click(button('Close'));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('The other side was surprised.')).toBeNull();
    expect(screen.queryByRole('status')?.textContent ?? '').toBe('');
    expect(lines().map((e) => e.type)).toEqual(['encounter.surprise']);
  });
});
