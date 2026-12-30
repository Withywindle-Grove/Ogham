// A test's way through End expedition away from a town (#2251, #2496; the drawing `near-and-tree`): ⋯'s End expedition,
// or Travel's last row at a way out, opens the pop-up that asks where the party ends up. In a town there is no pop-up: it
// ends there at once. Shared by the screen tests so the flow lives in one place.
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { timeOption } from './depart.ts';
import type { FakeWorld } from './fakeDb.ts';
import { openWaiting } from './openWaiting.ts';

type Clicker = { click: (element: Element) => Promise<unknown>; type: (element: Element, text: string) => Promise<unknown> };

/** The settlement a test's expedition ends at when the test gives none. */
export const ANY_SETTLEMENT = 'Fenwick';

/**
 * The place that a test's expedition ends at, made before as an ordinary place: the name typed at the end finds it, so the
 * party stops at no town, where the ⋯ menu and the end card still offer downtime (#2276).
 */
export function endsAtNoTown(world: Pick<FakeWorld, 'tables'>, campaignId: string, name: string = ANY_SETTLEMENT): void {
  world.tables.places.push({ id: `place-${name}`, campaign_id: campaignId, name, description: '', settlement: null, safety: null, undone: false, version: 1 });
}

/** End expedition's pop-up, open. */
export const endSheet = async () => within(await screen.findByRole('dialog', { name: 'Where does the party end up?' }));

/** The pop-up's main button: "End at …" with a place picked, "End expedition" with none, or a name too long for it. */
export const endButton = (sheet: Awaited<ReturnType<typeof endSheet>>) => sheet.getByRole('button', { name: /^End (at .+|expedition)$/ });

/** Types `where` under the open pop-up's New place, a button until it is tapped (a field from the start with nothing to pick). */
export async function typeEndPlace(user: Clicker, where: string = ANY_SETTLEMENT): Promise<void> {
  const sheet = await endSheet();
  const closed = sheet.queryByRole('button', { name: 'New place' });
  if (closed) await user.click(closed);
  await user.type(await sheet.findByRole('textbox', { name: 'New place' }), where);
}

/** The open pop-up's End expedition, with `where` typed under New place first, unless a name stands there already. */
export async function endAtSettlement(user: Clicker, where: string = ANY_SETTLEMENT): Promise<void> {
  const sheet = await endSheet();
  if (!sheet.queryByRole<HTMLInputElement>('textbox', { name: 'New place' })?.value) await typeEndPlace(user, where);
  await user.click(endButton(sheet));
}

/** The end card, open: in a town it waits in Notices (#1334); at an ordinary place (`endsAtNoTown`) it stands on the page. */
export async function openEndCard(user: UserEvent): Promise<HTMLElement> {
  await waitFor(
    async () => {
      if (!screen.queryByRole('region', { name: 'Expedition ended' })) await openWaiting(user, 'Expedition ended');
    },
    { timeout: 3000 },
  );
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
