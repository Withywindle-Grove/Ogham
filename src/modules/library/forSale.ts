/** Whether a shop sells it (07, forSale; private.for_sale in the database): as the pack says, else everything but the magic categories. */
export function forSale(entry: { data: Record<string, unknown> }): boolean {
  if (typeof entry.data.forSale === 'boolean') return entry.data.forSale;
  const category = typeof entry.data.category === 'string' ? entry.data.category : '';
  return !/(^|-)magic(-|$)/.test(category);
}
