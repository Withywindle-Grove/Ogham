// A test's way through End expedition's pop-up (STL4, #1142; page 87, 87-D1): where a test used to tap the menu's End
// expedition and see the expedition end, the tap now opens the pop-up, which asks where the party is. With no place
// picked yet, the name is typed under Other… (from its Where?), then the pop-up's own End expedition ends it. Shared by
// the screen tests so the flow lives in one place.
import { screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';
import { typePlace } from './pickPlace.ts';

type Clicker = { click: (element: Element) => Promise<unknown>; type: (element: Element, text: string) => Promise<unknown> };

/** The settlement a test's expedition ends at when the test gives none. */
export const ANY_SETTLEMENT = 'Fenwick';

/**
 * The Scene again after the end card's Done (STL5, 87-B2): the party is in a settlement, so the GM's tab follows it to
 * Settlement; the drawer's "View the Scene tab" opens the Scene, where a test of the Scene between expeditions goes on.
 */
export async function viewSceneTab(user: Pick<Clicker, 'click'>): Promise<void> {
  // The tab follows the party once the settlement is read.
  await waitFor(() => expect(document.querySelector('.time-strip')).toBeNull());
  await user.click(await screen.findByRole('button', { name: 'Menu' }));
  await user.click(await within(screen.getAllByRole('dialog').at(-1)!).findByRole('button', { name: 'View the Scene tab' }));
  await waitFor(() => expect(document.querySelector('.time-strip')).not.toBeNull());
}

/** End expedition's pop-up, open (its name is "<the band's heading>: End expedition", or "End expedition"). */
export async function endSheet(): Promise<ReturnType<typeof within>> {
  return within(await screen.findByRole('dialog', { name: /(^|: )End expedition$/ }));
}

/**
 * The pop-up's End expedition, after End expedition opened it. Where nothing is picked yet (its Where? reads "Pick a
 * place"), `where` is typed under Other… first (`ANY_SETTLEMENT` unless given), as a place is required.
 */
export async function endExpeditionAt(user: Clicker, where: string = ANY_SETTLEMENT): Promise<void> {
  const sheet = await endSheet();
  if (sheet.queryByRole('button', { name: 'Where?: Pick a place' })) await typePlace(user, where, 'Where?: Pick a place', sheet);
  await user.click((await endSheet()).getByRole('button', { name: 'End expedition' }));
}
