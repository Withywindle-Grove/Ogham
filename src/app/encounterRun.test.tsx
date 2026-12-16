// @vitest-environment jsdom
// The encounter run (the encounter loop, EN3a: docs/specs/encounter-loop.md, "EN3. The run of sheets", Seam 3; page 65,
// frames 65-3, 65-5 and 65-13 A), clicked through against the stand-in database. Invented setting and names only.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { answerSurprise } from '../modules/expedition/encounterSteps.ts';
import type { EncounterStep } from '../modules/expedition/encounterSequence.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import type { EncounterRules } from '../modules/library/encounterRules.ts';
import { DISTANCE_AT_ZERO, DISTANCE_AVERAGE_LINE, DISTANCE_SURPRISED_LINE } from './EncounterDistance.tsx';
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
const DISTANCE: EncounterStep = { id: 'fen-distance', kind: 'distance', heading: 'How far', text: 'The two sides meet some way apart.', source: null, distance: { unit: 'feet', average: 45, step: 10 } };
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
const answers = () => world.tables.encounter_answers;
const lines = () => world.tables.events.filter((e) => String(e.type).startsWith('encounter.'));

describe('The encounter run', () => {
  // Purpose: the first sheet shows the counter over the pack's heading, the pack's words and source line, the question
  // and one answer a side, the other side by its name; no answer has the accent.
  it('shows Surprise with the counter, the words, the source and four plain answers', () => {
    run([SURPRISE, DISTANCE, INITIATIVE]);
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 1 of 3: Caught unawares' })).toBeTruthy();
    expect(within(sheet()).getByText('Each side that did not expect the other rolls a die.')).toBeTruthy();
    expect(within(sheet()).getByText('From your setting’s rules: Fen Rules, p. 41.')).toBeTruthy();
    const group = within(sheet()).getByRole('group', { name: 'Who is surprised?' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Party', 'Lurkers', 'Both', 'Neither']);
    expect(sheet().querySelector('.button-primary')).toBeNull();
    expect(within(sheet()).queryByRole('button', { name: /^Back/ })).toBeNull();
  });

  // Purpose: a run by taps: Surprise's answer logs its line and opens the next sheet; Initiative's likewise; a step the
  // app has no sheet for (a kind it doesn't know) is its words and a plain Next that logs nothing; the last answer ends the run.
  it('logs Surprise and Initiative by taps, and Next on a step of words logs nothing', async () => {
    const { onEnd, user: tap } = run([SURPRISE, OTHER, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Lurkers' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 3: Omens' });
    expect(answers().map((a) => [a.kind, a.answer, a.other_name, a.run])).toEqual([['surprise', 'others', 'Lurkers', 1]]);
    expect(lines().map((e) => e.type)).toEqual(['encounter.surprise']);
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 3 of 3: Who goes first' });
    expect(lines()).toHaveLength(1);
    const group = within(sheet()).getByRole('group', { name: 'Who won?' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Party', 'Lurkers', 'Tie']);
    await tap.click(within(group).getByRole('button', { name: 'Party' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(answers().map((a) => [a.kind, a.answer])).toEqual([['surprise', 'others'], ['initiative', 'party']]);
  });

  // Purpose: the ✕ skips a step with nothing logged and opens the next sheet; on the last sheet it ends the run.
  it('skips with the X, nothing logged', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(answers()).toEqual([]);
    expect(lines()).toEqual([]);
  });

  // Purpose: Back runs the built Undo on the line of the step it returns to (a reversing event, the record undone, no
  // new command) and shows that step again, where it can be answered afresh.
  it('goes back a step and undoes its line', async () => {
    const { user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Both' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 2: Caught unawares' });
    expect(answers().map((a) => a.undone)).toEqual([true]);
    const surprise = lines().find((e) => e.type === 'encounter.surprise')!;
    expect(world.tables.events.some((e) => e.reverts_event_id === surprise.id)).toBe(true);
    await tap.click(within(sheet()).getByRole('button', { name: 'Neither' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    expect(answers().map((a) => [a.answer, a.undone])).toEqual([['both', true], ['neither', false]]);
  });

  // Purpose: Back to a step that was skipped (or a step of words) undoes nothing.
  it('goes back to a skipped step and undoes nothing', async () => {
    const { user: tap } = run([SURPRISE, OTHER, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 3: Omens' });
    await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 3 of 3: Who goes first' });
    const before = world.tables.events.length;
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Omens' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 3: Omens' });
    expect(world.tables.events.length).toBe(before);
    expect(answers().map((a) => a.undone)).toEqual([false]);
  });

  // Purpose: Escape on the second sheet ends the whole run, the first answer kept.
  it('ends the run on Escape, the first answer kept', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    await tap.keyboard('{Escape}');
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers().map((a) => [a.kind, a.undone])).toEqual([['surprise', false]]);
  });

  // Purpose: a tap outside the sheet (on the dimmed page) ends the whole run, the answers so far kept.
  it('ends the run on a tap outside', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    fireEvent.pointerDown(document.querySelector('.dialog__backdrop')!);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers()).toHaveLength(1);
  });

  // Purpose: a swipe down on the sheet's head ends the whole run, the answers so far kept; a short drag does nothing.
  it('ends the run on a swipe down', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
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
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    expect(await screen.findByText('That encounter was dismissed.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 1 of 2: Caught unawares' })).toBeTruthy();
    expect(onEnd).not.toHaveBeenCalled();
    expect(answers()).toEqual([]);
  });

  // Purpose: "The others" names the other side when it is two kinds or more (the reader's name, enc-16), on the answers
  // and on the line's record.
  it('names the other side "The others" on the answers', async () => {
    const { user: tap } = run([SURPRISE, INITIATIVE], 'The others');
    const group = within(sheet()).getByRole('group', { name: 'Who is surprised?' });
    await tap.click(within(group).getByRole('button', { name: 'The others' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    expect(answers()[0]!.other_name).toBe('The others');
  });

  // Purpose: a pack with no sequence gives the plain headings and no words: the sheet shows no source line.
  it('shows a plain step with no words and no source', () => {
    run([{ id: 'surprise', kind: 'surprise', heading: 'Surprise', text: null, source: null }]);
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 1 of 1: Surprise' })).toBeTruthy();
    expect(within(sheet()).queryByText(/From your setting/)).toBeNull();
  });
});

// The setting's encounter rules, as ES1's reader gives them (invented words).
const RULES: EncounterRules = {
  blocks: [
    { kind: 'p', text: 'An encounter begins when the party and others first notice each other.' },
    { kind: 'h', text: 'Moving off' },
    { kind: 'p', text: 'A side that is not surprised may slip away before the first round.' },
  ],
  source: 'Fen Almanac, pp. 40 to 41',
};

function runWithRules(steps: EncounterStep[], rules: EncounterRules | null = RULES) {
  const onEnd = vi.fn();
  render(
    <ToastHost>
      <EncounterRun db={world.db} user={user} campaignId={campaign} encounterId="waiting-1" run={1} steps={steps} otherName="Lurkers" onEnd={onEnd} rules={rules} />
    </ToastHost>,
  );
  return { onEnd, user: userEvent.setup() };
}

/** The run's sheet (not the rules over it). */
const runSheet = (name: RegExp = /^Encounter, stage/) => screen.getByRole('dialog', { name });

describe('The head, Back and the rules (encounter steps, ET3)', () => {
  // Purpose (es-3, 78-1): the head reads "Encounter, stage 1 of 2" alone over the heading, and "Encounter" is a link
  // named "Encounter: read the encounter rules" that says it opens a pop-up.
  it('reads the counter with "Encounter" as the rules link', () => {
    runWithRules([SURPRISE, INITIATIVE]);
    const head = runSheet().querySelector('.dialog__head')!;
    expect(head.querySelector('.dialog__over')!.textContent).toBe('Encounter, stage 1 of 2');
    const link = within(runSheet()).getByRole('link', { name: 'Encounter: read the encounter rules' });
    expect(link.textContent).toBe('Encounter');
    expect(link.getAttribute('aria-haspopup')).toBe('dialog');
    expect(head.contains(link)).toBe(true);
  });

  // Purpose (es-3, 78-5 A): with no encounter rules in the setting, "Encounter" is plain words, not a link.
  it('reads "Encounter" as plain words when the setting has no encounter rules', () => {
    runWithRules([SURPRISE, INITIATIVE], null);
    expect(runSheet().querySelector('.dialog__over')!.textContent).toBe('Encounter, stage 1 of 2');
    expect(within(runSheet()).queryByRole('link')).toBeNull();
  });

  // Purpose (es-3, 78-3): the link opens the rules over the sheet, titled "Encounters", with the words, their source
  // line and Got it; Got it brings back the same sheet, focus on the link, nothing logged.
  it('opens the rules over the sheet, and Got it returns to it with focus on the link', async () => {
    const { user: tap } = runWithRules([SURPRISE, INITIATIVE]);
    await tap.click(within(runSheet()).getByRole('link', { name: 'Encounter: read the encounter rules' }));
    const rules = await screen.findByRole('dialog', { name: 'Encounters' });
    expect(within(rules).getByRole('heading', { name: 'Moving off' })).toBeTruthy();
    expect(within(rules).getByText('From your setting’s rules: Fen Almanac, pp. 40 to 41.')).toBeTruthy();
    expect(runSheet(/^Encounter, stage 1 of 2/)).toBeTruthy();
    await tap.click(within(rules).getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Encounters' })).toBeNull());
    expect(runSheet(/^Encounter, stage 1 of 2: Caught unawares$/)).toBeTruthy();
    expect(document.activeElement).toBe(within(runSheet()).getByRole('link', { name: 'Encounter: read the encounter rules' }));
    expect(answers()).toEqual([]);
  });

  // Purpose (es-3, finding 5): ✕ and Escape on the rules close the rules only: the same sheet, its answer untouched,
  // the run not ended, focus on the link.
  it('closes the rules on the X or Escape and keeps the run where it was', async () => {
    const { onEnd, user: tap } = runWithRules([SURPRISE, INITIATIVE]);
    await tap.click(within(runSheet()).getByRole('button', { name: 'Both' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    const link = () => within(runSheet()).getByRole('link', { name: 'Encounter: read the encounter rules' });
    await tap.click(link());
    const rules = await screen.findByRole('dialog', { name: 'Encounters' });
    await tap.click(within(rules).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Encounters' })).toBeNull());
    expect(document.activeElement).toBe(link());
    await tap.click(link());
    await screen.findByRole('dialog', { name: 'Encounters' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Encounters' })).toBeNull());
    expect(runSheet(/^Encounter, stage 2 of 2: Who goes first$/)).toBeTruthy();
    expect(document.activeElement).toBe(link());
    expect(onEnd).not.toHaveBeenCalled();
    expect(answers().map((a) => [a.answer, a.undone])).toEqual([['both', false]]);
  });

  // Purpose (es-4, 78-2): the first sheet has no Back; from the second, ‹ Back sits in the sheet's foot, not its head,
  // spoken "Back to <step>", and does what Back did (it goes back a step).
  it('puts Back at the foot from the second sheet, none on the first', async () => {
    const { user: tap } = runWithRules([SURPRISE, OTHER, INITIATIVE]);
    expect(within(runSheet()).queryByRole('button', { name: /^Back/ })).toBeNull();
    await tap.click(within(runSheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 3: Omens' });
    const back = within(runSheet()).getByRole('button', { name: 'Back to Caught unawares' });
    expect(back.textContent).toBe('‹ Back');
    expect(runSheet().querySelector('.dialog__head')!.contains(back)).toBe(false);
    // Back at the foot's left, Next at its right.
    const foot = back.closest('.encounter-run__step-foot')!;
    expect([...foot.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['‹ Back', 'Next']);
    await tap.click(within(runSheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 3 of 3: Who goes first' });
    expect(within(runSheet()).getByRole('button', { name: 'Back to Omens' }).closest('.encounter-run__step-foot')).not.toBeNull();
    await tap.click(within(runSheet()).getByRole('button', { name: 'Back to Omens' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 3: Omens' });
  });

  // Purpose (es-4): on Distance, Back and Next share the foot, Back at its left, Next (the accent) at its right.
  it('puts Back and Next in the Distance sheet’s foot', async () => {
    const { user: tap } = runWithRules([SURPRISE, DISTANCE]);
    await tap.click(within(runSheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: How far' });
    const foot = within(runSheet()).getByRole('button', { name: 'Next' }).closest('.encounter-run__step-foot')!;
    expect([...foot.querySelectorAll('button')].map((b) => [b.textContent, b.classList.contains('button-primary')])).toEqual([
      ['‹ Back', false],
      ['Next', true],
    ]);
  });

  // Purpose (cef-1 to cef-11): the step's words take the book format: the book's faces and its sub-headings.
  it('sets the step’s words in the book format', () => {
    runWithRules([{ ...SURPRISE, text: { blocks: [{ kind: 'h', text: 'Lights' }, { kind: 'p', text: 'A lit lantern surprises no one.' }] } }]);
    const words = runSheet().querySelector('.encounter-run__words')!;
    expect(words.classList.contains('book-faces')).toBe(true);
    expect(within(words as HTMLElement).getByText('Lights').tagName).toBe('H4');
    expect(runSheet().querySelector('.book-source')!.textContent).toBe('From your setting’s rules: Fen Rules, p. 41.');
  });

  // Purpose (cef-2; 78-1, 78-2, sitting C fix 1): the step's heading is the book's red name, as the rules pop-up's is,
  // on every sheet of the run.
  it('sets the step’s heading as the book’s name', async () => {
    const { user: tap } = runWithRules([SURPRISE, INITIATIVE]);
    expect(within(runSheet()).getByRole('heading', { name: 'Caught unawares' }).classList.contains('book-heading')).toBe(true);
    await tap.click(within(runSheet()).getByRole('button', { name: 'Party' }));
    expect((await within(runSheet()).findByRole('heading', { name: 'Who goes first' })).classList.contains('book-heading')).toBe(true);
  });
});

const ROWS = [
  { range: '2–4', result: 'Hostile', meaning: 'Attacks, or drives the party off' },
  { range: '5–7', result: 'Wary', meaning: 'Keeps its distance; may talk' },
  { range: '8–10', result: 'Neutral', meaning: 'Waits to see what the party does' },
  { range: '11–13', result: 'Curious', meaning: 'Comes closer; will trade words' },
  { range: '14–16', result: 'Friendly', meaning: 'Offers help or company' },
];
const ACTIONS: EncounterStep = {
  id: 'fen-actions', kind: 'actions', heading: 'Actions', text: 'The side that won acts first.', source: 'Fen Rules, p. 42',
  reaction: { table: { id: 'fen-reaction', name: 'Reaction' }, rows: ROWS }, modifierColumn: 'parley',
};
const row = (charm: number) => ({ 'abilityModifiers.CHARM': { parley: charm } });
const PARTY = { characters: [{ id: 'wren', name: 'Wren', filled: row(1) }, { id: 'ash', name: 'Ash', filled: row(2) }, { id: 'moss', name: 'Moss', filled: row(2) }], caller: 'wren' };
const field = () => within(sheet()).getByRole('textbox', { name: 'Distance in feet' }) as HTMLInputElement;
const distanceAnswers = () => answers().filter((a) => a.kind === 'distance').map((a) => [a.distance, a.unit, a.undone]);

describe('Distance (EN3b)', () => {
  // Purpose (65-4 A): Distance opens at the roll's average with its quiet line; two taps on + step by the multiplier;
  // Next, the sheet's one accent, logs the number and the unit and opens the next sheet.
  it('opens at the average, steps by the multiplier and logs the number with Next', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    expect(field().value).toBe('45');
    expect(within(sheet()).getByText(DISTANCE_AVERAGE_LINE)).toBeTruthy();
    expect(within(sheet()).getByText('How far apart?')).toBeTruthy();
    expect(within(sheet()).getByText('feet')).toBeTruthy();
    expect([...sheet().querySelectorAll('.button-primary')].map((b) => b.textContent)).toEqual(['Next']);
    await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in feet' }));
    await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in feet' }));
    expect(field().value).toBe('65');
    expect(within(sheet()).queryByText(DISTANCE_AVERAGE_LINE)).toBeNull();
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    expect(distanceAnswers()).toEqual([[65, 'feet', false]]);
    expect(lines().map((e) => e.type)).toEqual(['encounter.distance']);
  });

  // Purpose: Enter in the field does what Next does: logs the number shown.
  it('logs the number on Enter', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.click(field());
    await tap.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    expect(distanceAnswers()).toEqual([[45, 'feet', false]]);
  });

  // Purpose: Next on an emptied field is the ✕: nothing logged, the next sheet.
  it('logs nothing for Next on an emptied field', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.clear(field());
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    expect(answers()).toEqual([]);
  });

  // Purpose: a distance of 0 and of 999 log as typed; the minus at 0 stays tappable and says why, the number unchanged.
  it('takes 0 and 999, and the minus at 0 says why', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.clear(field());
    await tap.type(field(), '0');
    await tap.click(within(sheet()).getByRole('button', { name: 'Lower Distance in feet' }));
    expect(within(sheet()).getByText(DISTANCE_AT_ZERO)).toBeTruthy();
    expect(field().value).toBe('0');
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to How far' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 2: How far' });
    await tap.clear(field());
    await tap.type(field(), '999');
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    expect(distanceAnswers()).toEqual([[0, 'feet', true], [999, 'feet', false]]);
  });

  // Purpose: a step below 0 from a small number stops at 0, never under it.
  it('stops the minus at 0', async () => {
    const { user: tap } = run([DISTANCE]);
    await tap.clear(field());
    await tap.type(field(), '5');
    await tap.click(within(sheet()).getByRole('button', { name: 'Lower Distance in feet' }));
    expect(field().value).toBe('0');
  });

  // Purpose: a pack with no roll the app reads opens the field empty, steps of 1, with no quiet line.
  it('opens empty with steps of 1 when the pack has no roll', async () => {
    const { user: tap } = run([{ ...DISTANCE, distance: { unit: 'yards', average: null, step: 1 } }]);
    const box = within(sheet()).getByRole('textbox', { name: 'Distance in yards' }) as HTMLInputElement;
    expect(box.value).toBe('');
    expect(within(sheet()).queryByText(DISTANCE_AVERAGE_LINE)).toBeNull();
    await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in yards' }));
    await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in yards' }));
    expect(box.value).toBe('2');
  });

  // Purpose: a number that isn't whole is refused with the command's words, and its sheet comes back (ST4b).
  it('keeps the sheet open with the reason for a number that is not whole', async () => {
    const { user: tap } = run([DISTANCE, INITIATIVE]);
    await tap.clear(field());
    await tap.type(field(), '4.5');
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('The distance is a whole number, 0 or more.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 1 of 2: How far' })).toBeTruthy();
    expect(answers()).toEqual([]);
  });
});

/** Distance with a surprised roll (es-1): 1d6 × 10 when someone is surprised, beside the mode's own roll. */
const DISTANCE_S: EncounterStep = { ...DISTANCE, distance: { unit: 'feet', average: 45, step: 10, whenSurprised: { average: 30, step: 10 } } };

describe('Distance after a surprise (ET4; es-1; 78-2)', () => {
  /** Answers Surprise with the given button and waits for the Distance sheet. */
  async function surprisedBy(tap: ReturnType<typeof userEvent.setup>, button: string, n = 2, of = 3) {
    await tap.click(within(sheet()).getByRole('button', { name: button }));
    await screen.findByRole('dialog', { name: `Encounter, stage ${n} of ${of}: How far` });
  }

  // Purpose (es-1): after "Party surprised", the other side's or Both, the field opens at the surprised roll's average,
  // steps by its multiplier, and the quiet line says it is the surprised roll's.
  it.each([['Party'], ['Lurkers'], ['Both']])('opens at the surprised roll after %s', async (button) => {
    const { user: tap } = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await surprisedBy(tap, button);
    expect(field().value).toBe('30');
    expect(within(sheet()).getByText(DISTANCE_SURPRISED_LINE)).toBeTruthy();
    expect(within(sheet()).queryByText(DISTANCE_AVERAGE_LINE)).toBeNull();
    await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in feet' }));
    expect(field().value).toBe('40');
  });

  // Purpose (es-1): with Neither, with Surprise skipped, or with Surprise after Distance, the field opens as built.
  it('opens as built after Neither, a skipped Surprise, or a Surprise still to come', async () => {
    const { user: tap } = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await surprisedBy(tap, 'Neither');
    expect(field().value).toBe('45');
    expect(within(sheet()).getByText(DISTANCE_AVERAGE_LINE)).toBeTruthy();
    cleanup();
    const skipped = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await surprisedBy(skipped.user, 'Close');
    expect(field().value).toBe('45');
    expect(within(sheet()).getByText(DISTANCE_AVERAGE_LINE)).toBeTruthy();
    cleanup();
    run([DISTANCE_S, SURPRISE]);
    expect(field().value).toBe('45');
    expect(within(sheet()).getByText(DISTANCE_AVERAGE_LINE)).toBeTruthy();
  });

  // Purpose (es-1): with no surprised roll in the pack, "Party surprised" leaves the field as built.
  it('opens as built after Party with no surprised roll', async () => {
    const { user: tap } = run([SURPRISE, DISTANCE, INITIATIVE]);
    await surprisedBy(tap, 'Party');
    expect(field().value).toBe('45');
    expect(within(sheet()).getByText(DISTANCE_AVERAGE_LINE)).toBeTruthy();
  });

  // Purpose (critique finding 2): Back to Surprise and a changed answer reopen Distance at the other roll's average.
  it('reopens at the other average when Back changes the surprise answer', async () => {
    const { user: tap } = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await surprisedBy(tap, 'Party');
    expect(field().value).toBe('30');
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 3: Caught unawares' });
    await surprisedBy(tap, 'Neither');
    expect(field().value).toBe('45');
    expect(within(sheet()).getByText(DISTANCE_AVERAGE_LINE)).toBeTruthy();
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 3: Caught unawares' });
    await surprisedBy(tap, 'Both');
    expect(field().value).toBe('30');
    expect(within(sheet()).getByText(DISTANCE_SURPRISED_LINE)).toBeTruthy();
  });

  // Purpose (critique finding 2): a number the GM typed is kept when Back changes the surprise answer, and logged.
  it('keeps a typed number when Back changes the surprise answer', async () => {
    const { user: tap } = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await surprisedBy(tap, 'Party');
    await tap.clear(field());
    await tap.type(field(), '70');
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 3: Caught unawares' });
    await surprisedBy(tap, 'Neither');
    expect(field().value).toBe('70');
    expect(within(sheet()).queryByText(DISTANCE_AVERAGE_LINE)).toBeNull();
    expect(within(sheet()).queryByText(DISTANCE_SURPRISED_LINE)).toBeNull();
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 3 of 3: Who goes first' });
    expect(distanceAnswers()).toEqual([[70, 'feet', false]]);
  });

  // Purpose (#857's departure, es-1): a number set with + or − counts as set, as a typed one does: it is kept when Back
  // changes the surprise answer, the quiet line gone, and logged.
  it('keeps a stepped number when Back changes the surprise answer', async () => {
    const { user: tap } = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await surprisedBy(tap, 'Party');
    await tap.click(within(sheet()).getByRole('button', { name: 'Raise Distance in feet' }));
    expect(field().value).toBe('40');
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 3: Caught unawares' });
    await surprisedBy(tap, 'Neither');
    expect(field().value).toBe('40');
    expect(within(sheet()).queryByText(DISTANCE_AVERAGE_LINE)).toBeNull();
    expect(within(sheet()).queryByText(DISTANCE_SURPRISED_LINE)).toBeNull();
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 3 of 3: Who goes first' });
    expect(distanceAnswers()).toEqual([[40, 'feet', false]]);
  });

  // Purpose (review fix 4): a field the GM emptied is forgotten, not kept as empty: after Back and a new Surprise
  // answer, Distance opens at that answer's average with its quiet line.
  it('forgets an emptied field: Back and a new answer reopen it at the average', async () => {
    const { user: tap } = run([SURPRISE, DISTANCE_S, INITIATIVE]);
    await surprisedBy(tap, 'Party');
    await tap.clear(field());
    expect(field().value).toBe('');
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 3: Caught unawares' });
    await surprisedBy(tap, 'Neither');
    expect(field().value).toBe('45');
    expect(within(sheet()).getByText(DISTANCE_AVERAGE_LINE)).toBeTruthy();
  });
});

describe('Actions (EN3b)', () => {
  // Purpose (65-6 A): the pack's words, "The reaction", the Modifier lines, one row a reaction with its range, result
  // and meaning, none with the accent; a row's tap logs the reaction and ends the run.
  it('shows the Modifier lines and the five rows, and a row logs the reaction', async () => {
    const { onEnd, user: tap } = run([ACTIONS], 'Lurkers', PARTY);
    expect(within(sheet()).getByText('The reaction')).toBeTruthy();
    const mods = within(sheet()).getByRole('list', { name: 'Reaction modifiers' });
    expect(within(mods).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['+1, Wren (the caller)', '+2, Ash, Moss (the party’s highest)']);
    const group = within(sheet()).getByRole('group', { name: 'The reaction' });
    expect(within(group).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([
      '2–4, Hostile, Attacks, or drives the party off', '5–7, Wary, Keeps its distance; may talk', '8–10, Neutral, Waits to see what the party does',
      '11–13, Curious, Comes closer; will trade words', '14–16, Friendly, Offers help or company',
    ]);
    expect(sheet().querySelector('.button-primary')).toBeNull();
    expect(within(sheet()).getByText('Only you see the reaction.')).toBeTruthy();
    await tap.click(within(group).getByRole('button', { name: /Neutral/ }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(answers().map((a) => [a.kind, a.answer, a.other_name])).toEqual([['reaction', 'Neutral', 'Lurkers']]);
  });

  // Purpose (SB-6): the Modifier lines are information only: neither is a button, and a tap on one logs nothing.
  it('makes the Modifier lines words only: a tap logs nothing', async () => {
    const { onEnd, user: tap } = run([ACTIONS], 'Lurkers', PARTY);
    const mods = within(sheet()).getByRole('list', { name: 'Reaction modifiers' });
    expect(within(mods).queryAllByRole('button')).toEqual([]);
    for (const li of within(mods).getAllByRole('listitem')) await tap.click(li);
    expect(world.tables.events).toEqual([]);
    expect(onEnd).not.toHaveBeenCalled();
  });

  // Purpose (65-6 B): one line when the caller is the party's highest; "— · No caller" with none.
  it('gives one line for a caller who is the highest, and No caller with none', () => {
    run([ACTIONS], 'Lurkers', { characters: PARTY.characters.slice(0, 2), caller: 'ash' });
    expect(within(sheet()).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['+2, Ash (the caller, and the party’s highest)']);
    cleanup();
    run([ACTIONS], 'Lurkers', { characters: PARTY.characters, caller: null });
    expect(within(sheet()).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['—, No caller', '+2, Ash, Moss (the party’s highest)']);
  });

  // Purpose (SB-6): with no column named by the pack, no Modifier lines; the rows and the words still show. With the
  // party not yet read, the lines wait and the rows do not.
  it('shows no Modifier lines with no column, or before the party is read, and the rows still', () => {
    run([{ ...ACTIONS, modifierColumn: null }], 'Lurkers', PARTY);
    expect(within(sheet()).queryByRole('list', { name: 'Reaction modifiers' })).toBeNull();
    expect(within(sheet()).getAllByRole('button', { name: /^\d/ })).toHaveLength(5);
    expect(within(sheet()).getByText('The side that won acts first.')).toBeTruthy();
    cleanup();
    run([ACTIONS], 'Lurkers', null);
    expect(within(sheet()).queryByRole('list', { name: 'Reaction modifiers' })).toBeNull();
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
    expect(within(sheet()).queryByText('The reaction')).toBeNull();
    const done = within(sheet()).getByRole('button', { name: 'Done' });
    expect(done.className).toBe('button-secondary');
    await tap.click(done);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(world.tables.events).toEqual([]);
  });
});

describe('The end of a run (EN3b)', () => {
  // Purpose (SB-3): after a full run one toast, the last answer's line less the brackets, with Undo; its Undo reverses
  // that answer as the log's Undo does.
  it('shows the last answer in a toast with Undo after a full run', async () => {
    const { onEnd, user: tap } = run([SURPRISE, DISTANCE, INITIATIVE, ACTIONS], 'Lurkers', PARTY);
    await tap.click(within(sheet()).getByRole('button', { name: 'Lurkers' }));
    await screen.findByRole('dialog', { name: /2 of 4/ });
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: /3 of 4/ });
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: /4 of 4/ });
    await tap.click(within(sheet()).getByRole('button', { name: /Neutral/ }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('The reaction was Neutral.')).toBeTruthy();
    expect(lines().map((e) => e.type)).toEqual(['encounter.surprise', 'encounter.distance', 'encounter.initiative', 'encounter.reaction']);
    await tap.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(answers().find((a) => a.kind === 'reaction')!.undone).toBe(true));
    expect(answers().filter((a) => a.undone)).toHaveLength(1);
  });

  // Purpose: a run that ends early (Escape) shows the toast for the last answer logged, the brackets taken off.
  it('shows the last answer on Escape', async () => {
    const { user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Lurkers' }));
    await screen.findByRole('dialog', { name: /2 of 2/ });
    await tap.keyboard('{Escape}');
    expect(await screen.findByText('The other side was surprised.')).toBeTruthy();
  });

  // Purpose (SB-3): a run of skips shows no toast.
  it('shows no toast after a run of skips', async () => {
    const { onEnd, user: tap } = run([SURPRISE, DISTANCE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await screen.findByRole('dialog', { name: /2 of 2/ });
    await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.queryByRole('status')?.textContent ?? '').toBe('');
  });
});

describe('Undo in a run names its own answer (review of #647, F4)', () => {
  /** A second card waiting, whose run's Surprise the GM answers after this run's: the newest Surprise line is its. */
  async function otherCardAnswered() {
    world.tables.waiting_encounters.push({ ...world.tables.waiting_encounters[0]!, id: 'waiting-2', created_at: '2026-12-05T10:05:00Z' });
    const other = await runCommand(registry, world.db, user, answerSurprise, { campaignId: campaign, encounterId: 'waiting-2', run: 1, otherName: 'Crabs', answer: 'party' });
    if (!other.ok) throw new Error(other.message);
  }
  const undoneOf = (card: string) => answers().filter((a) => a.encounter_id === card).map((a) => a.undone);

  // Purpose: with another card's Surprise logged after this run's, Back undoes this run's own Surprise, not the GM's
  // newest Surprise line.
  it('Back undoes its own answer, not another card’s newer one', async () => {
    const { user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Both' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' });
    await otherCardAnswered();
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 2: Caught unawares' });
    expect(undoneOf('waiting-1')).toEqual([true]);
    expect(undoneOf('waiting-2')).toEqual([false]);
  });

  // Purpose: the closing toast's Undo, tapped after another card's Surprise was logged, undoes this run's last answer.
  it('the closing toast undoes its own answer, not another card’s newer one', async () => {
    const { onEnd, user: tap } = run([SURPRISE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Both' }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    await otherCardAnswered();
    await tap.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(undoneOf('waiting-1')).toEqual([true]));
    expect(undoneOf('waiting-2')).toEqual([false]);
  });
});
