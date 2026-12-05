// @vitest-environment jsdom
// The encounter run (the encounter loop, EN3a: docs/specs/encounter-loop.md, "EN3. The run of sheets", Seam 3; page 65,
// frames 65-3, 65-5 and 65-13 A), clicked through against the stand-in database. Invented setting and names only.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { EncounterStep } from '../modules/expedition/encounterSequence.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { EncounterRun } from './EncounterRun.tsx';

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

function run(steps: EncounterStep[], otherName = 'Lurkers') {
  const onEnd = vi.fn();
  render(
    <ToastHost>
      <EncounterRun db={world.db} user={user} campaignId={campaign} encounterId="waiting-1" run={1} steps={steps} otherName={otherName} onEnd={onEnd} />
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
    expect(screen.getByRole('dialog', { name: 'An encounter, 1 of 3: Caught unawares' })).toBeTruthy();
    expect(within(sheet()).getByText('Each side that did not expect the other rolls a die.')).toBeTruthy();
    expect(within(sheet()).getByText('From your setting: Fen Rules, p. 41')).toBeTruthy();
    const group = within(sheet()).getByRole('group', { name: 'Who is surprised?' });
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['Party', 'Lurkers', 'Both', 'Neither']);
    expect(sheet().querySelector('.button-primary')).toBeNull();
    expect(within(sheet()).queryByRole('button', { name: /^Back/ })).toBeNull();
  });

  // Purpose: a run by taps: Surprise's answer logs its line and opens the next sheet; Initiative's likewise; a step the
  // app has no sheet for yet (Distance until EN3b) is its words and a plain Next that logs nothing; the last answer ends the run.
  it('logs Surprise and Initiative by taps, and Next on a step of words logs nothing', async () => {
    const { onEnd, user: tap } = run([SURPRISE, DISTANCE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Lurkers' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 3: How far' });
    expect(answers().map((a) => [a.kind, a.answer, a.other_name, a.run])).toEqual([['surprise', 'others', 'Lurkers', 1]]);
    expect(lines().map((e) => e.type)).toEqual(['encounter.surprise']);
    await tap.click(within(sheet()).getByRole('button', { name: 'Next' }));
    await screen.findByRole('dialog', { name: 'An encounter, 3 of 3: Who goes first' });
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
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 2: Who goes first' });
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
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 2: Who goes first' });
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await screen.findByRole('dialog', { name: 'An encounter, 1 of 2: Caught unawares' });
    expect(answers().map((a) => a.undone)).toEqual([true]);
    const surprise = lines().find((e) => e.type === 'encounter.surprise')!;
    expect(world.tables.events.some((e) => e.reverts_event_id === surprise.id)).toBe(true);
    await tap.click(within(sheet()).getByRole('button', { name: 'Neither' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 2: Who goes first' });
    expect(answers().map((a) => [a.answer, a.undone])).toEqual([['both', true], ['neither', false]]);
  });

  // Purpose: Back to a step that was skipped (or a step of words) undoes nothing.
  it('goes back to a skipped step and undoes nothing', async () => {
    const { user: tap } = run([SURPRISE, OTHER, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 3: Omens' });
    await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await screen.findByRole('dialog', { name: 'An encounter, 3 of 3: Who goes first' });
    const before = world.tables.events.length;
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Omens' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 3: Omens' });
    expect(world.tables.events.length).toBe(before);
    expect(answers().map((a) => a.undone)).toEqual([false]);
  });

  // Purpose: Escape on the second sheet ends the whole run, the first answer kept.
  it('ends the run on Escape, the first answer kept', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 2: Who goes first' });
    await tap.keyboard('{Escape}');
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers().map((a) => [a.kind, a.undone])).toEqual([['surprise', false]]);
  });

  // Purpose: a tap outside the sheet (on the dimmed page) ends the whole run, the answers so far kept.
  it('ends the run on a tap outside', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 2: Who goes first' });
    fireEvent.pointerDown(document.querySelector('.dialog__backdrop')!);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers()).toHaveLength(1);
  });

  // Purpose: a swipe down on the sheet's head ends the whole run, the answers so far kept; a short drag does nothing.
  it('ends the run on a swipe down', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 2: Who goes first' });
    const head = sheet().querySelector('.dialog__head')!;
    fireEvent.pointerDown(head, { clientY: 100, pointerId: 1 });
    fireEvent.pointerUp(head, { clientY: 130, pointerId: 1 });
    expect(onEnd).not.toHaveBeenCalled();
    fireEvent.pointerDown(head, { clientY: 100, pointerId: 1 });
    fireEvent.pointerUp(head, { clientY: 260, pointerId: 1 });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(answers()).toHaveLength(1);
  });

  // Purpose: a refused step leaves its sheet open with the reason (here the card was dismissed meanwhile).
  it('keeps the sheet open with the reason when a step is refused', async () => {
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    world.tables.waiting_encounters[0]!.state = 'dismissed';
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    expect(await screen.findByText('That encounter was dismissed.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'An encounter, 1 of 2: Caught unawares' })).toBeTruthy();
    expect(onEnd).not.toHaveBeenCalled();
    expect(answers()).toEqual([]);
  });

  // Purpose: "The others" names the other side when it is two kinds or more (the reader's name, enc-16), on the answers
  // and on the line's record.
  it('names the other side "The others" on the answers', async () => {
    const { user: tap } = run([SURPRISE, INITIATIVE], 'The others');
    const group = within(sheet()).getByRole('group', { name: 'Who is surprised?' });
    await tap.click(within(group).getByRole('button', { name: 'The others' }));
    await screen.findByRole('dialog', { name: 'An encounter, 2 of 2: Who goes first' });
    expect(answers()[0]!.other_name).toBe('The others');
  });

  // Purpose: a pack with no sequence gives the plain headings and no words: the sheet shows no source line.
  it('shows a plain step with no words and no source', () => {
    run([{ id: 'surprise', kind: 'surprise', heading: 'Surprise', text: null, source: null }]);
    expect(screen.getByRole('dialog', { name: 'An encounter, 1 of 1: Surprise' })).toBeTruthy();
    expect(within(sheet()).queryByText(/From your setting/)).toBeNull();
  });
});
