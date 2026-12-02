// A figure that depends on the situation, and pursuit written in parts (spec setting-format, A-D5, A-D6; rulings lb-23
// C-F4, C-F6; 11 G-127, G-134). Pure readers: they read what a pack wrote and never change it.
//
// A stat block field may hold a figure that depends on the situation (A-5, ruled at sitting B, 2026-12-01): the everyday
// value first, then the others with their conditions, in the pack's order:
//   { "value": 7, "when": [{ "value": 10, "when": "in its lair" }, { "value": 12, "when": "at night" }] }
// `firstFigure` gives the number for any reader that wants one (7); `situationalWords` gives the words for every place
// that shows a stat block's field ("7, 10 in its lair, 12 at night"), so the object never reaches a screen as
// "[object Object]". A plain value gives itself in both.
//
// A rules set's `pursuit.parts: [{ heading, text }]` holds the book's several pursuit procedures, read in order beside
// the built `note`, `evade` and `drop`. No screen shows the parts yet (⚑ A-2, ruled A: their screens come with a later page).

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** Whether a field's value is a figure that depends on the situation: `{ value, when: [ { value, when } ] }`. */
export function isSituational(field: unknown): field is { value: unknown; when: unknown[] } {
  return isRecord(field) && 'value' in field && Array.isArray(field.when);
}

/** A value of one situation as written: a number, or words. Anything else is not shown. */
const plain = (value: unknown): string | null => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value === 'string') return value.trim() || null;
  return null;
};

/** The first whole number written at the start of words ("8", "60 ft", "7 (12 in lair)"); never a die's count ("2d8", "2D8"). */
const LEADING_NUMBER = /^\s*([+-]?\d+)(?![\d./d])/i;

/**
 * The number a reader that wants one takes from a stat block field: a number gives itself; words give the whole number
 * they start with ("8", "60 ft" give 8 and 60); a figure that depends on the situation gives its first value's. Null when
 * there is none (words with no number first, a die, an empty value).
 */
export function firstFigure(field: unknown): number | null {
  if (typeof field === 'number') return Number.isFinite(field) ? field : null;
  if (typeof field === 'string') {
    const match = LEADING_NUMBER.exec(field);
    return match ? Number(match[1]) : null;
  }
  if (isSituational(field)) return firstFigure(field.value);
  return null;
}

/**
 * A stat block field in words, for every place that shows one. A figure that depends on the situation reads as its
 * values and conditions in the pack's order, as written: "7, 10 in its lair, 12 at night". A number or words give
 * themselves. Null for anything else (a list, another shape): the place shows it as it already does.
 */
export function situationalWords(field: unknown): string | null {
  if (!isSituational(field)) return plain(field);
  const words = [plain(field.value), ...situationsOf(field.when)].filter((part): part is string => part !== null).join(', ');
  return words || null;
}

/** The conditions of a figure, each "<value> <when>", in the pack's order; a row with neither is passed over. */
const situationsOf = (when: unknown[]): string[] =>
  when.flatMap((row) => {
    if (!isRecord(row)) return [];
    const said = [plain(row.value), plain(row.when)].filter((part): part is string => part !== null).join(' ');
    return said ? [said] : [];
  });

/**
 * Any stat block field in words, for the editor's Stat line, so no shape reaches it as "[object Object]" (review of spec
 * setting-format, finding 3). A figure as 07 writes it, a number or words read as `situationalWords`; a figure written
 * another way reads as its value and its conditions (`{ when: [...] }` with no value, or `{ value: 7, when: "in its
 * lair" }`: "7 in its lair"); a list reads as its items; any other object as written, in JSON.
 */
export function fieldWords(field: unknown): string {
  const said = situationalWords(field);
  if (said !== null) return said;
  if (Array.isArray(field)) return field.map(fieldWords).filter((word) => word !== '').join(', ');
  if (!isRecord(field)) return '';
  const listed = Array.isArray(field.when);
  const when = Array.isArray(field.when) ? situationsOf(field.when).join(', ') : plain(field.when);
  const words = [plain(field.value), when].filter((part): part is string => !!part).join(listed ? ', ' : ' ');
  return words || JSON.stringify(field);
}

/** One part of a rules set's pursuit: its heading and its words. */
export interface PursuitPart {
  heading: string;
  text: string;
}

/**
 * A rules set's `pursuit.parts`, in the pack's order. A part with no words is left out (the checker names it); a part
 * with no heading keeps its words under an empty heading. A pursuit without parts gives none, and its `note`, `evade`
 * and `drop` read as built.
 */
export function pursuitParts(pursuit: unknown): PursuitPart[] {
  if (!isRecord(pursuit) || !Array.isArray(pursuit.parts)) return [];
  return pursuit.parts.flatMap((part) => {
    if (!isRecord(part)) return [];
    const text = typeof part.text === 'string' ? part.text.trim() : '';
    if (!text) return [];
    return [{ heading: typeof part.heading === 'string' ? part.heading.trim() : '', text }];
  });
}

/**
 * A rules set's pursuit as the screens show it: without its `parts`, which no screen shows yet (⚑ A-2, ruled A; their
 * place on the GM reference and in We run's ⓘ waits for a later page). Anything else is given back as it is.
 */
export function pursuitWithoutParts(pursuit: unknown): unknown {
  return isRecord(pursuit) && 'parts' in pursuit ? Object.fromEntries(Object.entries(pursuit).filter(([key]) => key !== 'parts')) : pursuit;
}
