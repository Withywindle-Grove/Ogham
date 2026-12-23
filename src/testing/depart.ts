// A test's way to start an expedition (plan dec-9-the-whole-scene S5; page 16, T4 and T6; plan scene-point-to-point B7,
// page 24, DP1; #1670): the ⋯ menu's "Start expedition" opens its sheet, which holds Where? (first, and required before
// Start), "Exploration method" and the stacked Start. Where a test used to tap Start expedition, or the Mode row or
// Where? on the strip, it opens the sheet first (once: it stays open until Start). Shared by the screen tests so the flow
// lives in one place.
import { screen, within, type BoundFunctions, type queries } from '@testing-library/react';
import { typePlace } from './pickPlace.ts';

type Scope = BoundFunctions<typeof queries>;

type Clicker = { click: (element: Element) => Promise<unknown>; type: (element: Element, text: string) => Promise<unknown> };

/** The place a test's expedition starts at when the test gives none (Where? is required before Start, ⚑ 4 of B7). */
export const ANY_PLACE = 'The Mustering Field';

/** The sheet's name: "<the Scene's heading>: Start expedition". */
export const DEPART_SHEET = /(^|: )Start expedition$/;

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
 * The Start expedition sheet, open. The menu's row stands only while a session runs (p2p-4; B6): with none, or a paused
 * one, Start or Resume session is tapped first, as the GM would.
 */
export async function openDepart(user: Pick<Clicker, 'click'>): Promise<Scope> {
  const open = screen.queryByRole('dialog', { name: DEPART_SHEET });
  if (open) return within(open);
  await screen.findByRole('button', { name: 'Time options' });
  const session = screen.queryAllByRole('button', { name: /^(Start session|Resume session)$/ })[0];
  if (session) await user.click(session);
  await timeOption(user, 'Start expedition');
  return within(await screen.findByRole('dialog', { name: DEPART_SHEET }));
}

/** The sheet's Where? row (B7: its name reads "Where?: " and the picked place, or "Pick a Location"). */
const WHERE = /^Where\?:/;

/**
 * Start expedition: the sheet's Start (opening the sheet first if it isn't open). Where nothing is picked yet, `where`
 * is typed under Other… first (`ANY_PLACE` unless given), as Where? is required before Start.
 */
export async function startExpedition(user: Clicker, where: string = ANY_PLACE): Promise<void> {
  const sheet = await openDepart(user);
  if (sheet.queryByRole('button', { name: 'Where?: Pick a Location' })) await typePlace(user, where, WHERE, sheet);
  await user.click(await sheet.findByRole('button', { name: 'Start' }));
}

/** The sheet's "Exploration method" row (the campaign's modes and Point to point), opening the sheet first. */
export async function departModes(user: Pick<Clicker, 'click'>): Promise<Scope> {
  const sheet = await openDepart(user);
  return within(sheet.getByRole('group', { name: 'Exploration method' }));
}
