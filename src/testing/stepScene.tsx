// The GM's whole Scene, open and under the recorder, as the map of a step's effects takes it (#1637, SA1 of
// docs/specs/scene-advance.md). The test file mocks `services.ts` itself (a mock lives in the file that needs it).
import { render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { Root } from '../app/App.tsx';
import type { FakeWorld } from './fakeDb.ts';
import { nextStep, travelOn } from './nextStep.ts';
import { closePopUp, waitingTitles } from './openWaiting.ts';
import { recordStep, type StepRecorder } from './stepRecorder.ts';
import type { StepTable } from './stepWorlds.ts';

export interface OpenScene {
  user: UserEvent;
  record: StepRecorder;
}

/** The campaign opened on its Scene as the GM; the record starts once the screen's first reads have ended. */
export async function openScene(world: FakeWorld, table: StepTable): Promise<OpenScene> {
  world.signInAs(table.gm);
  const user = userEvent.setup();
  render(<Root db={world.db} />);
  const record = recordStep(world);
  await user.click(await screen.findByRole('button', { name: /The Ash Barrows/ }));
  await screen.findByRole('region', { name: 'Time' });
  await record.quiet();
  record.lines.length = 0;
  return { user, record };
}

/** The band (the time strip), whole or compact. */
export const band = () => within(screen.getByRole('region', { name: 'Time' }));

/** Advance by 1 day, from Time options: a step whose toast keeps its Undo. The record holds the step alone. */
export async function advanceADay({ user, record }: OpenScene): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Time options' }));
  await user.click(screen.getByRole('button', { name: 'Advance by' }));
  const by = within(screen.getByRole('dialog', { name: 'Advance by…' }));
  await user.type(by.getByLabelText('How much'), '1');
  await user.click(by.getByRole('button', { name: 'days' }));
  record.lines.length = 0;
  await user.click(by.getByRole('button', { name: 'Advance 1 day' }));
  await record.quiet();
}

/** The toast's Undo. */
export const toastUndo = () => within(document.querySelector<HTMLElement>('.toast')!).getByRole('button', { name: 'Undo' });

/** Taps the clock's step by its name, where the page has it, and waits for its end. */
export async function tapStep({ user, record }: OpenScene, name: string): Promise<void> {
  await user.click(await nextStep(name));
  await record.quiet();
}

/** Taps the toast's Undo and waits for its end; the record then holds the Undo alone. */
export async function undoStep({ user, record }: OpenScene): Promise<void> {
  const undo = toastUndo();
  record.lines.length = 0;
  await user.click(undo);
  await record.quiet();
}

/**
 * Undoes the newest step of the clock as the GM does where it has no toast (Next turn, Next day; pts-14): the Menu, the
 * Log, Verbose, the step's line, its Undo; then the Log is closed. `said` is what the Log answers (a refusal's words);
 * `ready` runs just before the Undo is tapped.
 */
export async function undoClockInLog(user: UserEvent, said = 'Undone.', ready: () => Promise<void> = async () => undefined): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Menu' }));
  await user.click(await screen.findByRole('button', { name: 'Log' }));
  const log = within(await screen.findByRole('dialog', { name: 'Log' }));
  await user.click(log.getByRole('checkbox', { name: /^Verbose/ }));
  await user.click((await log.findAllByRole('button', { name: /^You moved the clock on/ }))[0]!);
  const undo = await log.findByRole('button', { name: /^Undo: You moved the clock on/ });
  await ready();
  await user.click(undo);
  await screen.findByText(said);
  await user.click(log.getByRole('button', { name: /^Close/ }));
}

/** `undoClockInLog` under the recorder: the record then holds the Undo's part alone. */
export async function undoInLog({ user, record }: OpenScene): Promise<void> {
  await undoClockInLog(user, 'Undone.', async () => {
    await record.quiet();
    record.lines.length = 0;
  });
  await record.quiet();
}

/** What the record shows, the Log's own toast left out: what the Undo changed on the Scene, and what was sent. */
export const shownButLog = ({ record }: OpenScene): string[] => record.shown().filter((l) => !l.startsWith('toast '));

/** The card's lines now, by title, as they wait behind the GM's two doors (Urgent, then Notices). */
export async function cardLines(user: UserEvent): Promise<string[]> {
  const titles: string[] = [];
  for (const name of [/^Urgent, \d+ waiting$/, /^Notices, \d+ waiting$/]) {
    const door = screen.queryByRole('button', { name });
    if (!door) continue;
    await user.click(door);
    titles.push(...waitingTitles());
    await closePopUp(user);
  }
  return titles;
}

/** Opens Travel's list, behind the page's Move on tile. */
export async function openMoveOn() {
  await travelOn();
  return within(await screen.findByRole('dialog', { name: 'Travel' }));
}
