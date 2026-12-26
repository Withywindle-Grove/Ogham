// An item's copy as a character's line holds it, taken from a library entry or made from a name. Logic only: the
// Add item screen (AddItem.tsx), the starting gear and a patron's garb read it, so it lives in a .ts file
// (cs-35, tome/no-screen-import).
import type { ItemCopy } from '../modules/inventory/inventory.ts';
import type { ResolvedEntry } from '../modules/library/stack.ts';

const whole = (value: unknown) => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);

/** A bundle's size (07, bundle), or 1. */
export const bundleOf = (entry: ResolvedEntry) => {
  const size = whole(entry.data.bundle);
  return size && size > 1 ? size : 1;
};

export const copyOf = (entry: ResolvedEntry): ItemCopy => ({
  libraryEntryId: entry.entryId ?? null,
  name: entry.name,
  category: typeof entry.data.category === 'string' ? entry.data.category : '',
  weightCoin: whole(entry.data.weightCoin),
  slots: whole(entry.data.slots),
  stack: whole(entry.data.stack) || 1,
  // One that brings modifiers (#2229) gets a line of its own: `addItem` reads them here, the database from the entry.
  ...(entry.data.modifiers !== undefined ? { details: { modifiers: entry.data.modifiers } } : {}),
});

/** A one-off by its name (rc-3: a `{ name }` gear line, a trinket): no library item, no weight or price. */
export const oneOffCopy = (name: string): ItemCopy => ({ libraryEntryId: null, name, category: '', weightCoin: null, slots: null, stack: 1 });

/** Whether a shop sells it (07, forSale): as the pack says, else everything but the magic categories. */
export function forSale(entry: { data: Record<string, unknown> }): boolean {
  if (typeof entry.data.forSale === 'boolean') return entry.data.forSale;
  const category = typeof entry.data.category === 'string' ? entry.data.category : '';
  return !/(^|-)magic(-|$)/.test(category);
}
