// A pack's shops (dec-3, town row W9; the lead's rulings sh-1, sh-2, 2026-11-15). The importer keeps each shop as the pack
// wrote it (a `shop` entry); this is the ONE place a stock line's item is read as an item id. A line names an item of its
// own pack by `itemId`, and one of another pack as `<pack>:<item id>` (its `itemRef`; 07 §6); the app keys things by the
// bare item id (the library entry's `pack_entry_id`, as public.shop_stock and shop_stock_in do), so the prefix is dropped
// here and nowhere else. Each line's own price and availability are passed through as written.

/** One line of a shop's stock, its item as the bare id. */
export interface ShopStockLine {
  itemId: string;
  price: unknown;
  availability: unknown;
}

/** The bare item id of a stock line's `itemRef`: everything after the first ':', or the whole ref when it has none. */
export function stockItemId(ref: string): string {
  const at = ref.indexOf(':');
  return (at < 0 ? ref : ref.slice(at + 1)).trim();
}

/** The item a stock line names: the field that names it, its bare id, and the pack its `itemRef` names (none: its own). */
export interface StockItem {
  field: 'itemRef' | 'itemId';
  id: string;
  pack?: string;
}

/** A stock line's item: its `itemRef`, else its `itemId` (#2063); null when neither names one. */
export function stockItemOf(line: unknown): StockItem | null {
  if (!line || typeof line !== 'object') return null;
  const { itemRef, itemId } = line as Record<string, unknown>;
  const ref = typeof itemRef === 'string' ? itemRef.trim() : '';
  const named = stockItemId(ref);
  if (named) return { field: 'itemRef', id: named, ...(ref.includes(':') ? { pack: ref.slice(0, ref.indexOf(':')).trim() } : {}) };
  const own = typeof itemId === 'string' ? itemId.trim() : '';
  return own ? { field: 'itemId', id: own } : null;
}

/** A shop entry's stock, in the pack's order; a line that names no item is left out. */
export function shopStockLines(data: Record<string, unknown>): ShopStockLine[] {
  const stock = Array.isArray(data.stock) ? data.stock : [];
  return stock.flatMap((line) => {
    const item = stockItemOf(line);
    return item ? [{ itemId: item.id, price: line.price, availability: line.availability }] : [];
  });
}
