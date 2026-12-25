// Where the destination list starts (B19, ruled 2026-10-25): the last place used for that kind of item, else the
// first place with room. Remembered per device and per action (Put it, Give), by the item's category. Storage can
// be blocked (private browsing); then it's always the first place with room.
// The kind of a line is `keptKind`.
import type { InventoryLine } from '../modules/inventory/inventory.ts';

const STORAGE_KEY = 'grimoire.lastPlace';
/** The format of what is kept: a store of another one starts empty. */
const FORMAT = '2';

type Places = Record<string, string>;

function read(): Places {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as unknown;
    if (saved && typeof saved === 'object' && (saved as Places).format === FORMAT) return saved as Places;
    localStorage.removeItem(STORAGE_KEY);
    return {};
  } catch {
    return {};
  }
}

/** The kind of a thing not yet told. */
export const UNTOLD = 'untold';

/** The kind to keep for a line: its category, or "untold" while it is unidentified or not told to be magic. */
export const keptKind = ({ category, identified, revealedFields = [] }: Pick<InventoryLine, 'category' | 'identified' | 'revealedFields'>): string =>
  (identified === false || revealedFields.includes('name')) && !revealedFields.includes('magic') ? UNTOLD : category;

const keyOf = (action: 'put' | 'give', category: string) => `${action}:${category || 'other'}`;

/** The place to start on: the last one used for this kind, if it's still offered and has room; else the first with room. */
export function startingPlace(action: 'put' | 'give', category: string, places: { id: string; blocked?: string }[]): string | null {
  const last = read()[keyOf(action, category)];
  const open = places.filter((p) => !p.blocked);
  return open.find((p) => p.id === last)?.id ?? open[0]?.id ?? null;
}

/** The last one used for this kind, if it's still among these; null for none, so the person chooses. */
export function rememberedPlace(action: 'put' | 'give', category: string, ids: readonly string[]): string | null {
  const last = read()[keyOf(action, category)];
  return last !== undefined && ids.includes(last) ? last : null;
}

export function rememberPlace(action: 'put' | 'give', category: string, placeId: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), format: FORMAT, [keyOf(action, category)]: placeId }));
  } catch {
    // Not remembered; the list starts on the first place with room next time.
  }
}
