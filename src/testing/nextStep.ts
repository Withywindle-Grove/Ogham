// The Move on tile's two and the Encounter tile on the GM's Scene page (#1669; 97-G1, 97-G25), for tests that tap through the whole Scene.
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

const named = (name: string | RegExp) => screen.queryByRole('button', { name });

/** Finds a button that may stand behind Move on, unfolding the tile's two when it does. */
async function behindMoveOn(name: string | RegExp): Promise<HTMLElement> {
  await waitFor(() => {
    if (!named(name) && !named('Move on')) throw new Error(`Neither ${name} nor Move on is on the page.`);
  });
  const moveOn = named('Move on');
  if (!named(name) && moveOn?.getAttribute('aria-expanded') === 'false') await userEvent.click(moveOn);
  return screen.findByRole('button', { name });
}

/** The step's button ("Next turn"), wherever it stands: on the band, under a town's card, or behind Move on. */
export function nextStep(name: string | RegExp = 'Next turn'): Promise<HTMLElement> {
  return behindMoveOn(name);
}

/** The Encounter tile, a check due or not: a tap opens its sheet. */
export const encounterTile = () => screen.findByRole('button', { name: /^Encounter(: a check is due)?$/ });

/** The Encounter tile's sheet (#1678), opened on its table: a row's tap answers the check due, else makes one now. */
export async function encounterSheet() {
  await userEvent.click(await encounterTile());
  return within(await screen.findByRole('dialog', { name: 'Encounter' }));
}

/** Move on, then Travel where the tile has two behind it; with Travel alone, Move on opens it at once. */
export async function travelOn(): Promise<void> {
  const moveOn = await screen.findByRole('button', { name: 'Move on' });
  if (moveOn.hasAttribute('aria-expanded')) await userEvent.click(await behindMoveOn('Travel'));
  else await userEvent.click(moveOn);
}
