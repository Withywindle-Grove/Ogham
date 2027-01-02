// A test's way to start an expedition (scene-build SB2, #1670, #1695; page 97, 97-G55): the ⋯ menu's "Start expedition"
// opens its sheet, which holds Where (required before Start), Way of exploring for a place the pack does not mark, and
// Start. Where a test used to tap Start expedition, or the Mode row or Where? on the strip, it opens the sheet first
// (once: it stays open until Start). Shared by the screen tests so the flow lives in one place.
import { screen, within, type BoundFunctions, type queries } from '@testing-library/react';
import { typePlace } from './pickPlace.ts';

type Scope = BoundFunctions<typeof queries>;

type Clicker = { click: (element: Element) => Promise<unknown>; type: (element: Element, text: string) => Promise<unknown> };

/** The place a test's expedition starts at when the test gives none (Where is required before Start, ⚑ 4 of B7). */
export const ANY_PLACE = 'The Mustering Field';

/** The Scene's ⋯ menu, open (tapped if it isn't). */
export async function openTimeOptions(user: Pick<Clicker, 'click'>): Promise<void> {
  const menu = await screen.findByRole('button', { name: 'Time options' });
  if (menu.getAttribute('aria-expanded') !== 'true') await user.click(menu);
}

/** Taps a row of the Scene's ⋯ menu, once it is there. */
export async function timeOption(user: Pick<Clicker, 'click'>, row: string | RegExp): Promise<void> {
  await openTimeOptions(user);
  await user.click(await screen.findByRole('button', { name: row }));
}

/**
 * The sheet, open. The menu's row stands only while a session runs (p2p-4; B6): with none, or a paused one, Start or
 * Resume session is tapped first, as the GM would.
 */
export async function openDepart(user: Pick<Clicker, 'click'>): Promise<Scope> {
  const open = screen.queryByRole('dialog', { name: 'Start expedition' });
  if (open) return within(open);
  await screen.findByRole('button', { name: 'Time options' });
  const session = screen.queryAllByRole('button', { name: /^(Start session|Resume session)$/ })[0];
  if (session) await user.click(session);
  await timeOption(user, 'Start expedition');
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
 * is typed under New place first (`ANY_PLACE` unless given). `way` is the way of exploring tapped before Start: Dungeon
 * unless given, so a test's expedition steps by turns; null taps none (the row as the sheet has it, or a marked place).
 */
export async function startExpedition(user: Clicker, where: string = ANY_PLACE, way: 'Dungeon' | 'Wilderness' | 'Waterborne' | null = 'Dungeon'): Promise<void> {
  const sheet = await openDepart(user);
  if (sheet.queryByRole('button', { name: 'Where: Pick a Location' })) {
    await typePlace(user, where, WHERE, sheet);
    // Start says why until the campaign's rules are read (#1227); a typed place has the row once they are.
    await sheet.findByRole('group', { name: 'Way of exploring' });
  } else if (!sheet.queryByRole('button', { name: WHERE }) && !sheet.queryByRole('group', { name: 'Way of exploring' })) {
    // From a town (#2254) the places are in the sheet itself: the name is typed under New place.
    await user.click(await sheet.findByRole('button', { name: 'New place' }));
    await user.type(sheet.getByRole('textbox', { name: 'New place' }), where);
    await sheet.findByRole('group', { name: 'Way of exploring' });
  }
  if (way) await user.click((await wayOfExploring(user)).getByRole('button', { name: way }));
  await user.click(await sheet.findByRole('button', { name: 'Start' }));
}
