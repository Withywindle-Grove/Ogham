// @vitest-environment jsdom
// The encounter run's steps move on at the tap (ST4b, #1238; Francis, 12 Dec; docs/specs/speed-table.md, ST4; page 71's
// states, pst-1, approved 2026-12-06). The database's answer to each step is held by hand, so each test sees what shows
// before it answers. Purposes, in plain words:
//   1. Surprise, Distance, Initiative and the reaction each open the next sheet before the database has answered; the
//      answer is saved once it does.
//   2. A refused step brings its sheet back, with the error toast in the refusal's words, and nothing is saved.
//   3. An answer tapped after one that is then refused is never sent.
//   4. The last step's closing toast, with its Undo, shows at the tap; the run ends once the answer is saved.
//   5. A refused last step turns the closing toast into the error toast and brings its sheet back; the run does not end.
//   6. The closing toast's Undo, tapped before the save is answered, undoes the answer once it is saved; the log's Undo
//      of the same answer leaves the same state.
//   7. Back to a step whose answer is still saving undoes it once it is saved.
// Invented setting and names only.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoChange } from '../core/undo.ts';
import type { EncounterStep } from '../modules/expedition/encounterSequence.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { ToastHost } from '../ui/ToastHost.tsx';
import { EncounterRun } from './EncounterRun.tsx';
import { registry } from './services.ts';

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

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const SURPRISE: EncounterStep = { id: 'fen-surprise', kind: 'surprise', heading: 'Caught unawares', text: 'Each side that did not expect the other rolls a die.', source: null };
const DISTANCE: EncounterStep = { id: 'fen-distance', kind: 'distance', heading: 'How far', text: 'The two sides meet some way apart.', source: null, distance: { unit: 'feet', average: 45, step: 10 } };
const INITIATIVE: EncounterStep = { id: 'fen-initiative', kind: 'initiative', heading: 'Who goes first', text: 'Each side rolls; the higher acts first.', source: null };
const OTHER: EncounterStep = { id: 'fen-omens', kind: 'other', heading: 'Omens', text: 'Look to the reeds for a sign.', source: null };
const ACTIONS: EncounterStep = {
  id: 'fen-actions', kind: 'actions', heading: 'Actions', text: 'The side that won acts first.', source: null,
  reaction: { table: { id: 'fen-reaction', name: 'Reaction' }, rows: [{ range: '2–6', result: 'Wary', meaning: 'Keeps its distance' }, { range: '7–12', result: 'Neutral', meaning: 'Waits' }] },
  modifierColumn: null,
};

/** A promise the test settles by hand. */
function deferred() {
  let settle: () => void = () => undefined;
  const promise = new Promise<void>((done) => (settle = done));
  return { promise, settle };
}

/**
 * Holds each call of `answer_encounter` until `release` (in order); with `refuse`, a released call answers with that
 * refusal instead of running. Every other call runs at once. `calls` counts the held calls made.
 */
function hold(refuse?: string) {
  const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
  const gates: (() => void)[] = [];
  let calls = 0;
  vi.spyOn(world.db, 'rpc').mockImplementation(((called: string, args: unknown) => {
    if (called !== 'answer_encounter') return real(called, args);
    calls += 1;
    const gate = deferred();
    gates.push(gate.settle);
    // The command's headers (its log line's type) go on to the real call, made once on release.
    const headers: [string, string][] = [];
    const answer = () => {
      if (refuse) return { data: null, error: { code: 'P0001', message: refuse } };
      let call = real(called, args) as { setHeader?: (name: string, value: string) => unknown };
      for (const [name, value] of headers) call = (call.setHeader?.(name, value) ?? call) as typeof call;
      return call;
    };
    const answered = gate.promise.then(answer);
    const held = {
      setHeader: (name: string, value: string) => {
        headers.push([name, value]);
        return held;
      },
      abortSignal: () => held,
      then: (done?: (v: unknown) => unknown, failed?: (e: unknown) => unknown) => answered.then(done, failed),
    };
    return held;
  }) as never);
  return { release: () => act(async () => gates.shift()?.()), calls: () => calls };
}

function run(steps: EncounterStep[]) {
  const onEnd = vi.fn();
  render(
    <ToastHost>
      <EncounterRun db={world.db} user={user} campaignId={campaign} encounterId="waiting-1" run={1} steps={steps} otherName="Lurkers" onEnd={onEnd} />
    </ToastHost>,
  );
  return { onEnd, user: userEvent.setup() };
}

const sheet = () => screen.getByRole('dialog');
const answers = () => world.tables.encounter_answers;

describe('The encounter run moves on at the tap (ST4b)', () => {
  // Purpose 1: each of the four steps opens the next sheet before the database has answered, and saves once it does.
  it.each([
    ['Surprise', [SURPRISE, OTHER], () => within(sheet()).getByRole('button', { name: 'Lurkers' }), 'surprise'],
    ['Distance', [DISTANCE, OTHER], () => within(sheet()).getByRole('button', { name: 'Next' }), 'distance'],
    ['Initiative', [INITIATIVE, OTHER], () => within(sheet()).getByRole('button', { name: 'Party' }), 'initiative'],
    ['the reaction', [ACTIONS, OTHER], () => within(sheet()).getByRole('button', { name: /Neutral/ }), 'reaction'],
  ] as const)('%s opens the next sheet before the database answers', async (_name, steps, button, kind) => {
    const held = hold();
    const { user: tap } = run([...steps]);
    await tap.click(button());
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 2 of 2: Omens' })).toBeTruthy();
    expect(answers()).toEqual([]);
    await held.release();
    await waitFor(() => expect(answers().map((a) => [a.kind, a.undone])).toEqual([[kind, false]]));
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 2 of 2: Omens' })).toBeTruthy();
  });

  // Purpose 2: a refused step brings its sheet back with the error toast in the refusal's words; nothing is saved.
  it('brings a refused step’s sheet back with the error toast', async () => {
    const held = hold('That encounter was dismissed.');
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' })).toBeTruthy();
    await held.release();
    expect(await screen.findByText('That encounter was dismissed.')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 1 of 2: Caught unawares' })).toBeTruthy();
    // The error toast: its words read as a problem, and no Undo.
    expect(screen.getByText('That encounter was dismissed.').parentElement?.textContent).toContain('Problem:');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(onEnd).not.toHaveBeenCalled();
    expect(answers()).toEqual([]);
  });

  // Purpose 3: an answer tapped after one that is then refused is never sent; the refused step's sheet comes back.
  it('does not send an answer tapped after one that is refused', async () => {
    const held = hold('That encounter was dismissed.');
    const { user: tap } = run([SURPRISE, INITIATIVE, OTHER]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Both' }));
    await tap.click(within(screen.getByRole('dialog', { name: /stage 2 of 3/ })).getByRole('button', { name: 'Tie' }));
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 3 of 3: Omens' })).toBeTruthy();
    await held.release();
    expect(await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 3: Caught unawares' })).toBeTruthy();
    await act(async () => undefined);
    expect(held.calls()).toBe(1);
    expect(answers()).toEqual([]);
  });

  // Purpose 4: the last step's closing toast and its Undo show at the tap, the sheet gone; the run ends once saved.
  it('shows the closing toast at the last step’s tap and ends once saved', async () => {
    const held = hold();
    const { onEnd, user: tap } = run([INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Party' }));
    expect(screen.getByText('The party won initiative.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onEnd).not.toHaveBeenCalled();
    await held.release();
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    expect(answers().map((a) => [a.kind, a.answer])).toEqual([['initiative', 'party']]);
  });

  // Purpose 5: a refused last step turns the closing toast into the error toast and brings its sheet back.
  it('turns the closing toast into the error toast when the last step is refused', async () => {
    const held = hold('That encounter was dismissed.');
    const { onEnd, user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Close' }));
    await tap.click(within(screen.getByRole('dialog', { name: /stage 2 of 2/ })).getByRole('button', { name: 'Lurkers' }));
    expect(screen.getByText('The other side won initiative.')).toBeTruthy();
    await held.release();
    expect(await screen.findByText('That encounter was dismissed.')).toBeTruthy();
    expect(screen.getByText('That encounter was dismissed.').parentElement?.textContent).toContain('Problem:');
    expect(screen.queryByText('The other side won initiative.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Encounter, stage 2 of 2: Who goes first' })).toBeTruthy();
    await act(async () => undefined);
    expect(onEnd).not.toHaveBeenCalled();
    expect(answers()).toEqual([]);
  });

  // Purpose 7: Back to a step whose answer is still saving undoes that answer once it is saved.
  it('Back to a step still saving undoes it once saved', async () => {
    const held = hold();
    const { user: tap } = run([SURPRISE, INITIATIVE]);
    await tap.click(within(sheet()).getByRole('button', { name: 'Both' }));
    await tap.click(within(sheet()).getByRole('button', { name: 'Back to Caught unawares' }));
    await held.release();
    await screen.findByRole('dialog', { name: 'Encounter, stage 1 of 2: Caught unawares' });
    await waitFor(() => expect(answers().map((a) => [a.answer, a.undone])).toEqual([['both', true]]));
  });
});

describe('The closing toast’s Undo at the tap has the log’s effect (ST4b)', () => {
  /** What an undone reaction leaves: the answer undone, and one reversing event pointing at its line. */
  const undoneState = () => {
    const line = world.tables.events.find((e) => e.type === 'encounter.reaction')!;
    return { answers: answers().map((a) => [a.kind, a.answer, a.undone]), reverted: world.tables.events.filter((e) => e.reverts_event_id === line.id).length };
  };
  const EXPECTED = { answers: [['reaction', 'Wary', true]], reverted: 1 };

  // Purpose 6, the toast's door: Undo tapped before the save is answered undoes the answer once it is saved.
  it('undoes the answer from the toast tapped before the save', async () => {
    const held = hold();
    const { onEnd, user: tap } = run([ACTIONS]);
    await tap.click(within(sheet()).getByRole('button', { name: /Wary/ }));
    await tap.click(screen.getByRole('button', { name: 'Undo' }));
    expect(answers()).toEqual([]);
    await held.release();
    await waitFor(() => expect(undoneState()).toEqual(EXPECTED));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  // Purpose 6, the log's door: the log's Undo of the same answer leaves the same state.
  it('leaves the same state from the log’s Undo', async () => {
    const { onEnd, user: tap } = run([ACTIONS]);
    await tap.click(within(sheet()).getByRole('button', { name: /Wary/ }));
    await waitFor(() => expect(onEnd).toHaveBeenCalledTimes(1));
    const line = world.tables.events.find((e) => e.type === 'encounter.reaction')!;
    await act(async () => void (await runCommand(registry, world.db, user, undoChange, { campaignId: campaign, eventId: String(line.id), authorUserId: user.id })));
    await waitFor(() => expect(undoneState()).toEqual(EXPECTED));
  });
});
