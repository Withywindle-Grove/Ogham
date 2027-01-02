// A test's way through the place picker (M8b slice 0, pull request 2; the tree of places, #2503): where a test used to type
// a name into Where?, Where now? or Move…'s Place (optional), it opens the picker from that button, takes New place, types
// the name and taps Set place. Shared by the screen tests so the flow lives in one place.
import { screen, within } from '@testing-library/react';

/** What a test's user needs here (a user-event instance, or the module itself). */
type Clicker = { click: (element: Element) => Promise<unknown>; type: (element: Element, text: string) => Promise<unknown> };

/** A row of the tree by its place's name alone, whatever its map number (no small letter in it, but "4a") and its type word. */
export const rowNamed = (name: string): RegExp => new RegExp(`^([A-Z]*\\d*[a-z]? )?${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`);

/**
 * Opens the picker from `opener` (a button's accessible name, found in `scope` or the whole screen), types `name`
 * under New place and taps Set place. The picker closes; what happens next is the caller's (Start expedition, or the
 * move itself on the place card).
 */
export async function typePlace(user: Clicker, name: string, opener: string | RegExp, scope?: ReturnType<typeof within>): Promise<void> {
  const where = scope ?? screen;
  await user.click(await where.findByRole('button', { name: opener }));
  await user.click(await screen.findByRole('button', { name: 'New place' }));
  const field = await screen.findByRole('textbox', { name: "A place that isn't listed" });
  await user.type(field, name);
  // The picker's own Set place (the page may have the empty place card's Set place too).
  const sheet = within((field.closest('[role="dialog"]') as HTMLElement | null) ?? document.body);
  await user.click(sheet.getByRole('button', { name: 'Set place' }));
}

/** In the open picker, goes from World into each place named, and picks the last. */
export async function pickInTree(user: Clicker, ...names: string[]): Promise<void> {
  const world = await screen.findByRole('region', { name: 'World' }).catch(() => null);
  if (!world) await user.click(screen.getByRole('button', { name: 'World' }));
  let level = 'World';
  for (const name of names) {
    await user.click(within(await screen.findByRole('region', { name: level })).getByRole('button', { name: rowNamed(name) }));
    level = name;
  }
}

/** Opens the picker from `opener` and picks a place of a pack by the names of the places that hold it, then its own. */
export async function pickListedPlace(user: Clicker, names: readonly string[], opener: string | RegExp, scope?: ReturnType<typeof within>): Promise<void> {
  const where = scope ?? screen;
  await user.click(await where.findByRole('button', { name: opener }));
  await pickInTree(user, ...names);
}

/**
 * The GM's place page, where the place has no ways of its own (no pack's place): Move on (Set place with no place yet)
 * opens the picker itself, and the name is typed under New place, as typePlace does.
 */
export async function moveToTyped(user: Clicker, name: string): Promise<void> {
  // A town keeps today's card (until 5t), whose Change place opens the picker itself.
  if (screen.queryByRole('button', { name: 'Change place' })) return typePlace(user, name, 'Change place');
  await typePlace(user, name, /^(Move on|Set place)$/);
}
