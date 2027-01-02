// Temporary hit points from more than one source add up (#2380, Claude's reading of Francis's answer 13 of 28 Dec 2026):
// "3 by hand and 4 from an ability give 7". The character's row keeps one total and one source, the newest, whose end
// is the end of them all. That source also lists the parts: who gave how many, the newest first. A total kept with no
// list (every one from before this) is one part, its source's.

// Types, not interfaces: the row's column is JSON, and only a type can be written to it as it is.

/** What granted them: a trait's id and name (later a spell's, an item's, or "by hand"). */
export type BonusHpSource = BonusHpMarks & { id?: string; name: string };

/** What the pack says of their end (#2462), kept with what gave them, since they are no status. */
export type BonusHpMarks = {
  /** They end at a dawn, so the band says that and no count. */
  untilDawn?: true;
  /** The book says that a night ends them: the morning does not ask. */
  restEnds?: true;
  /** The book's words, for the morning's question. */
  words?: string;
};

export const marksOf = ({ untilDawn, restEnds, words }: Record<string, unknown>): BonusHpMarks => ({
  ...(untilDawn === true ? { untilDawn } : {}),
  ...(restEnds === true ? { restEnds } : {}),
  ...(typeof words === 'string' && words ? { words } : {}),
});

/** The points one source gave that are left. */
export type BonusHpPart = BonusHpSource & { amount: number };

/** The source as the row keeps it: the newest one, with the parts when it is not the only one. */
export type StoredBonusSource = BonusHpSource & { parts?: BonusHpPart[] };

/** The source kept for temporary hit points added by hand, which the database asks for; no screen shows it (#2380). */
export const BY_HAND = 'by hand';

/** Added by hand, not by something with an id that happens to have the name. */
export const isByHand = (source: BonusHpSource): boolean => source.id === undefined && source.name === BY_HAND;

/**
 * The same source: by its name. A trait's id holds its place in the pack's list, which a pack update can move, so an id
 * would make one ability two.
 */
export const sameSource = (a: BonusHpSource, b: BonusHpSource): boolean => a.name === b.name;

/**
 * The parts once `total` is left of them. THE ONE PLACE that says whose points damage takes first: the newest source's,
 * then the older ones' (ruled by Francis, 2026-12-28; no book says it; #2380). The database lowers only the total, so this is worked
 * out each time they are read. A total above the parts' sum gives what is over to the newest.
 */
export function partsLeft(parts: readonly BonusHpPart[], total: number): BonusHpPart[] {
  let change = total - parts.reduce((sum, part) => sum + part.amount, 0);
  return parts
    .map((part) => {
      const amount = Math.max(0, part.amount + change);
      change -= amount - part.amount;
      return { ...part, amount };
    })
    .filter((part) => part.amount > 0);
}

/** The parts of a total: as the source lists them, or the whole total as its own with no list the app can read. */
export function partsOf(total: number, source: StoredBonusSource): BonusHpPart[] {
  if (total <= 0) return [];
  const { parts, ...own } = source;
  return parts?.length ? partsLeft(parts, total) : [{ ...own, amount: total }];
}

/** The parts with `amount` more from a source, now the newest; its earlier points stay only when `joins`. */
export function withPart(parts: readonly BonusHpPart[], source: BonusHpSource, amount: number, joins: boolean): BonusHpPart[] {
  const own = parts.filter((part) => sameSource(part, source)).reduce((sum, part) => sum + part.amount, 0);
  return [{ ...source, amount: amount + (joins ? own : 0) }, ...parts.filter((part) => !sameSource(part, source))];
}

/** The source as the row keeps it: with its list of parts, unless they are all its own. */
export function storedSource(source: BonusHpSource, parts: readonly BonusHpPart[]): StoredBonusSource {
  const own: BonusHpSource = { ...(source.id === undefined ? {} : { id: source.id }), name: source.name, ...marksOf({ ...source }) };
  return parts.every((part) => sameSource(part, source)) ? own : { ...own, parts: [...parts] };
}

/** The source as read from the row; a list with anything the app can't read in it is left out, so the total is one part. */
export function readSource(value: unknown): StoredBonusSource {
  const source = sourceOf(value);
  const list = value && typeof value === 'object' ? (value as Record<string, unknown>).parts : undefined;
  if (!Array.isArray(list) || list.length === 0) return source;
  const parts = list.map((part) => ({ ...sourceOf(part), amount: part && typeof part === 'object' ? (part as Record<string, unknown>).amount : null }));
  return parts.every((part): part is BonusHpPart => Number.isInteger(part.amount) && (part.amount as number) > 0) ? { ...source, parts } : source;
}

function sourceOf(value: unknown): BonusHpSource {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const name = typeof raw.name === 'string' ? raw.name : '';
  return { ...(typeof raw.id === 'string' ? { id: raw.id } : {}), name, ...marksOf(raw) };
}
