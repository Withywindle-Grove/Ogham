// The GM's whole Scene, open and under the recorder, as the map of a step's effects takes it (#1637, SA1 of
// docs/specs/scene-advance.md). The test file mocks `services.ts` itself (a mock lives in the file that needs it).
import { render, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { Root } from '../app/App.tsx';
import type { FakeWorld } from './fakeDb.ts';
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

/** The toast's Undo. */
export const toastUndo = () => within(document.querySelector<HTMLElement>('.toast')!).getByRole('button', { name: 'Undo' });

/** Taps the band's own step by its name, and waits for its end. */
export async function tapStep({ user, record }: OpenScene, name: string): Promise<void> {
  await user.click(band().getByRole('button', { name }));
  await record.quiet();
}

/** Taps the toast's Undo and waits for its end; the record then holds the Undo alone. */
export async function undoStep({ user, record }: OpenScene): Promise<void> {
  const undo = toastUndo();
  record.lines.length = 0;
  await user.click(undo);
  await record.quiet();
}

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

/** Opens Move on from the place page and gives its list. */
export async function openMoveOn(user: UserEvent) {
  await user.click(await screen.findByRole('button', { name: 'Move on' }));
  return within(await screen.findByRole('dialog', { name: /where to\?/ }));
}
