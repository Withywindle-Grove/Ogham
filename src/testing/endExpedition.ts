// A test's way through End expedition away from a town (#2251; page 87, 87-D1): ⋯'s End expedition, or Travel's last row
// at a way out, opens the sheet that asks where the party is. In a town there is no sheet: it ends there at once.
// Shared by the screen tests so the flow lives in one place.
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { timeOption } from './depart.ts';
import { openWaiting } from './openWaiting.ts';
import { typePlace } from './pickPlace.ts';

type Clicker = { click: (element: Element) => Promise<unknown>; type: (element: Element, text: string) => Promise<unknown> };

/** The settlement a test's expedition ends at when the test gives none. */
export const ANY_SETTLEMENT = 'Fenwick';

/** End expedition's sheet, open. */
export const endSheet = async () => within(await screen.findByRole('dialog', { name: 'End expedition' }));

/** The open sheet's End expedition, with `where` typed under Other… first when nothing is picked. */
export async function endAtSettlement(user: Clicker, where: string = ANY_SETTLEMENT): Promise<void> {
  const sheet = await endSheet();
  if (sheet.queryByRole('button', { name: 'Where: Pick a place' })) await typePlace(user, where, 'Where: Pick a place', sheet);
  await user.click((await endSheet()).getByRole('button', { name: 'End expedition' }));
}

/** The end card, open: the party is at a place now, so the card waits in Notices (#1334), as after an end in a town. */
export async function openEndCard(user: UserEvent): Promise<HTMLElement> {
  await waitFor(() => openWaiting(user, 'Expedition ended'), { timeout: 3000 });
  return screen.findByRole('region', { name: 'Expedition ended' });
}

/** End expedition in the menu that is open, away from a town, ended at `where`, and its end card opened (that tap closes End's toast). */
export async function endFromMenu(user: UserEvent, where?: string): Promise<HTMLElement> {
  await user.click(within(document.querySelector('.more-menu__panel') as HTMLElement).getByRole('button', { name: 'End expedition' }));
  await endAtSettlement(user, where);
  return openEndCard(user);
}

/** ⋯'s End expedition away from a town, ended at `where`. */
export async function endExpeditionAway(user: Clicker, where?: string): Promise<void> {
  await timeOption(user, 'End expedition');
  await endAtSettlement(user, where);
}
