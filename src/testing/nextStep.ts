// The step's tile, Move on and the Encounter tile on the GM's Scene page (#1669, #2357), for tests that tap through the whole Scene.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/** The step's button ("Next turn"), wherever it stands: a tile beside Move on, on the band, or under a town's card. */
export function nextStep(name: string | RegExp = 'Next turn'): Promise<HTMLElement> {
  return screen.findByRole('button', { name });
}

/** The Encounter tile, a check due or not: a tap opens its sheet. */
export const encounterTile = () => screen.findByRole('button', { name: /^Encounter(: a check is due)?$/ });

/** The Encounter tile's sheet (#1678), opened on its table: a row's tap answers the check due, else makes one now. */
export async function encounterSheet() {
  await userEvent.click(await encounterTile());
  return within(await screen.findByRole('dialog', { name: 'Encounter' }));
}

/** Taps Move on, which opens the ways on at once. */
export async function travelOn(): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: 'Move on' }));
}
