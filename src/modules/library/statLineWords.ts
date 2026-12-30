// The words of a printed stat line, parted for its look (#2486; Francis, 2026-12-29, the encounter card's look, 97-G13):
// which of them are labels, and the name that begins it. Only the stat block that the line names says so: a label is a
// name of one of its fields, and a word that is none stays plain. Nothing is guessed, and no word, order or figure
// changes: the parts join back into the line exactly as it was. Pure.

/** What a line's stat block says of its words: its own name, and the names of its fields. */
export interface StatNames {
  name: string;
  labels: readonly string[];
}

export interface StatWord {
  kind: 'name' | 'label' | 'words';
  text: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

/** The names a stat block's entry gives its line. */
export function statNamesOf(entry: { name?: unknown; data?: unknown }): StatNames {
  const fields = isRecord(entry.data) && isRecord(entry.data.fields) ? entry.data.fields : {};
  return { name: typeof entry.name === 'string' ? entry.name.trim() : '', labels: Object.keys(fields).flatMap((label) => label.trim() || []) };
}

const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LETTER = '[\\p{L}\\p{N}]';

/** The line with every bracket's words blanked, so that nothing in a bracket is read as a label; the same length. */
function outsideBrackets(line: string): string {
  let depth = 0;
  return Array.from({ length: line.length }, (_, at) => {
    const char = line[at]!;
    if (char === '(' || char === '[') depth += 1;
    const inside = depth > 0;
    if ((char === ')' || char === ']') && depth > 0) depth -= 1;
    return inside ? '\0' : char;
  }).join('');
}

/** Where a label stands: first as the block writes it at a figure's start, then in any case there, then as written anywhere. */
function placeOf(label: string, open: string, taken: readonly { from: number; to: number }[]): { from: number; to: number } | null {
  const whole = `${escaped(label)}(?!${LETTER})`;
  const start = `(?<=^|[,;:.\\0]\\s*)`;
  for (const pattern of [new RegExp(start + whole, 'gu'), new RegExp(start + whole, 'giu'), new RegExp(`(?<!${LETTER})${whole}`, 'gu')]) {
    for (const found of open.matchAll(pattern)) {
      const span = { from: found.index, to: found.index + found[0].length };
      if (!taken.some((other) => span.from < other.to && other.from < span.to)) return span;
    }
  }
  return null;
}

/** The name with its colon and the space after it, where the line begins with it: "Tide crab: ", "Bog lurker (2): ". 0: it does not. */
const nameLength = (line: string, name: string): number => (name ? (new RegExp(`^${escaped(name)}(?: \\([^)]*\\))?:\\s*`, 'iu').exec(line)?.[0].length ?? 0) : 0);

/**
 * The line in its figures, each a label and its value with the comma and the space after it; `names` null: the pack names
 * no block that is there, and nothing is a label. A comma in a bracket parts nothing.
 */
export function statLineWords(line: string, names: StatNames | null): StatWord[][] {
  const lead = names ? nameLength(line, names.name) : 0;
  const open = outsideBrackets(line.slice(lead)).padStart(line.length, '\0');
  const labels: { from: number; to: number }[] = [];
  // The longest first: "Save bonus" before "Save".
  for (const label of [...(names?.labels ?? [])].sort((a, b) => b.length - a.length)) {
    const at = placeOf(label, open, labels);
    if (at) labels.push(at);
  }
  labels.sort((a, b) => a.from - b.from);

  const figures: StatWord[][] = [];
  if (lead > 0) figures.push([{ kind: 'name', text: line.slice(0, lead) }]);
  let from = lead;
  const ends = [...open.matchAll(/[,;]\s+/g)].map((m) => m.index + m[0].length);
  for (const to of [...ends, line.length]) {
    const words: StatWord[] = [];
    let at = from;
    for (const label of labels.filter((l) => l.from >= from && l.to <= to)) {
      if (label.from > at) words.push({ kind: 'words', text: line.slice(at, label.from) });
      words.push({ kind: 'label', text: line.slice(label.from, label.to) });
      at = label.to;
    }
    if (to > at) words.push({ kind: 'words', text: line.slice(at, to) });
    if (words.length > 0) figures.push(words);
    from = to;
  }
  return figures;
}
