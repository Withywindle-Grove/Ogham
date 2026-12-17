// An item category's word for one thing of it (k22-3, ⚑ 4; fxl-5, ⚑ 11 A; as the database's private.category_singular):
// what an emptied "Appears as" reads, and what an item's details read beside "Category". One function, read by the
// Player screen's Pack and by the details reader's callers (fixes loop FX3, #657). Pure.

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** A stored category word tidied: a capital first letter, its dashes (and underscores) as spaces ("magic-misc" → "Magic misc"); '' for none. */
export function tidiedCategory(category: string): string {
  const tidy = category.replace(/[-_]+/g, ' ').trim();
  return tidy ? `${tidy.charAt(0).toUpperCase()}${tidy.slice(1)}` : '';
}

/**
 * A category's word: the highest rules set that names it gives its `singular`, else its `name`; else the stored word
 * tidied; "Item" when there is no word at all. `rulesSets` are lowest in the stack first (the campaign's setting, or the
 * one browsed pack's own rules sets, SB-5).
 */
export function categoryWord(category: string, rulesSets: readonly Record<string, unknown>[] = []): string {
  for (const rules of [...rulesSets].reverse()) {
    const cats: unknown[] = Array.isArray(rules.itemCategories) ? rules.itemCategories : [];
    const cat = cats.find((c): c is Record<string, unknown> => isRecord(c) && c.id === category);
    const said = [cat?.singular, cat?.name].find((w): w is string => typeof w === 'string' && w.trim() !== '');
    if (said) return said.trim();
  }
  return tidiedCategory(category) || 'Item';
}

/**
 * A category's own name (`itemCategories[].name`, "Adventuring gear"), the highest rules set that names it winning;
 * undefined where no set names it, or names it blank. The Pack tab's item sheet reads it for its Type (ruling 8 of
 * sitting C on PR 1053; 85-B1), keeping its kind word where there is none.
 */
export function categoryName(category: string, rulesSets: readonly Record<string, unknown>[] = []): string | undefined {
  for (const rules of [...rulesSets].reverse()) {
    const cats: unknown[] = Array.isArray(rules.itemCategories) ? rules.itemCategories : [];
    const cat = cats.find((c): c is Record<string, unknown> => isRecord(c) && c.id === category);
    if (typeof cat?.name === 'string' && cat.name.trim() !== '') return cat.name.trim();
  }
  return undefined;
}

/**
 * A stack's rules sets as `categoryWord` reads them, lowest first, from its packs (top of the stack first, as the
 * campaign's packs are loaded) and their entries: every `rulesSet` entry of each pack, the lowest pack's first.
 */
export function rulesSetsLowestFirst(
  packs: readonly { packId: string }[],
  entries: readonly { packId: string; kind: string; data: Record<string, unknown> }[],
): Record<string, unknown>[] {
  return [...packs].reverse().flatMap((pack) => entries.filter((e) => e.packId === pack.packId && e.kind === 'rulesSet').map((e) => e.data));
}
