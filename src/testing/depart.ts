// A test's way to start an expedition (scene-build SB2, #1695; page 97, 97-G55): the band's "Depart" opens Start
// expedition's sheet, which holds Where (required before Start), Way of exploring for a place the pack does not mark, and
// Start. Where a test used to tap Start expedition, or the Mode row or Where? on the strip, it opens the sheet first
// (once: it stays open until Start). Shared by the screen tests so the flow lives in one place.
import { screen, within, type BoundFunctions, type queries } from '@testing-library/react';
import { typePlace } from './pickPlace.ts';

type Scope = BoundFunctions<typeof queries>;

type Clicker = { click: (element: Element) => Promise<unknown>; type: (element: Element, text: string) => Promise<unknown> };

/** The place a test's expedition starts at when the test gives none (Where is required before Start, ⚑ 4 of B7). */
export const ANY_PLACE = 'The Mustering Field';

/**
 * The sheet, open (the band's Depart is tapped if it isn't). Depart shows only while a session runs (p2p-4; B6): with
 * none, or a paused one, the band's Start or Resume is tapped first, as the GM would.
 */
export async function openDepart(user: Pick<Clicker, 'click'>): Promise<Scope> {
  const open = screen.queryByRole('dialog', { name: 'Start expedition' });
  if (open) return within(open);
  const shown = await screen.findAllByRole('button', { name: /^(Depart|Start session|Resume session)$/ });
  const session = shown.find((b) => b.textContent !== 'Depart');
  if (session && !shown.some((b) => b.textContent === 'Depart')) await user.click(session);
  await user.click(await screen.findByRole('button', { name: 'Depart' }));
  return within(await screen.findByRole('dialog', { name: 'Start expedition' }));
}

/** The sheet's Where (its name reads "Where: " and the picked place, or "Pick a Location"). */
export const WHERE = /^Where: /;

/** The sheet's Way of exploring, for a place already picked that the pack does not mark. */
export async function wayOfExploring(user: Pick<Clicker, 'click'>): Promise<Scope> {
  return within(await (await openDepart(user)).findByRole('group', { name: 'Way of exploring' }));
}

/**
 * Start expedition: the sheet's Start (opening the sheet first if it isn't open). Where nothing is picked yet, `where`
 * is typed under Other… first (`ANY_PLACE` unless given). `way` is the way of exploring tapped before Start: Dungeon
 * unless given, so a test's expedition steps by turns; null taps none (the row as the sheet has it, or a marked place).
 */
export async function startExpedition(user: Clicker, where: string = ANY_PLACE, way: 'Dungeon' | 'Wilderness' | 'Waterborne' | null = 'Dungeon'): Promise<void> {
  const sheet = await openDepart(user);
  if (sheet.queryByRole('button', { name: 'Where: Pick a Location' })) {
    await typePlace(user, where, WHERE, sheet);
    // Start says why until the campaign's rules are read (#1227); a typed place has the row once they are.
    await sheet.findByRole('group', { name: 'Way of exploring' });
  }
  if (way) await user.click((await wayOfExploring(user)).getByRole('button', { name: way }));
  await user.click(await sheet.findByRole('button', { name: 'Start' }));
}
