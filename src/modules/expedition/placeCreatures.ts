// The creatures of a place, as an encounter meets them (#2010; docs/design/rulings/creature-hit-points-2026-12-23.md,
// chp-1 to chp-6) and which of them stand apart (#2096; Francis, 24 Dec 2026, "A"): the one reader of a place's
// `contents` lines for the danger boxes (`bookRowsOf`), the Encounter tile's Location, a creature's own sheet
// (src/app/placeMeet.ts) and the pack checker's notes on them (scripts/pack-book-marks.mjs). It says which lines are met as one, their count and their
// hit points. The place's own card keeps a row for each line (chp-7) and does not read it. Pure, and the GM's alone.
import { contentsHpOf, settingRefOf, withoutOwnPack } from './settingEntries.ts';

/** The most a count in an encounter may be, a multiplied dice count's highest roll too. */
export const MOST_MET = 999;

/** A mark's id in a place, a group's here and a row's of the book text: lower-case letters, digits and dashes (PF1). */
export const MARK_ID = /^[a-z0-9-]+$/;

/** What is met in one box: a creature, how many, and their own hit points. */
export interface CreaturesMet {
  statBlockId: string;
  /** A whole number or dice, as the pack writes it ("3", "1d4"). */
  count: string;
  /** Each creature's own hit points (`MeetPiece.hp`); left out when no line gives one. */
  hp?: (number | null)[];
}

/** One or more `contents` lines met as one. */
export interface PlaceCreatures {
  /** The stat block's id, in the place's own pack or, by a `statBlockRef`, in the one whose `meta.id` is `pack`. */
  id: string;
  pack: string | null;
  /** The lines' `statBlockId` as written, else the id by which a ref names the place's own pack's creature; null for another pack's. */
  ownId: string | null;
  /** The line's `id`: a group that stands apart, never joined to another line (#2096); null for a line with no mark. */
  group: string | null;
  /** Met only by chance, at some time or when something sets it free (#2446): an encounter reads the line as any other, but the creature is not there now. */
  ifMet: boolean;
  /** The count, or the lines' counts summed; null when the one line gives none. */
  count: string | null;
  hp?: (number | null)[];
  /** The one line's `note`, the GM's words that tell it from another group (#2693); left out with none, and for lines met as one. */
  note?: string;
  /** Where its lines stand in `contents`. */
  lines: number[];
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const words = (value: unknown): string | null => (typeof value === 'string' ? value.trim() || null : typeof value === 'number' && Number.isFinite(value) ? String(value) : null);

interface Line extends Omit<PlaceCreatures, 'lines' | 'hp' | 'note'> {
  at: number;
  hp: number | null;
  note: string | null;
}

/** How many a line adds to a sum: a whole number, or one with no count; null for dice, 0 and any other words (chp-4). */
const addsUp = (count: string | null): number | null => (count === null ? 1 : /^\d{1,9}$/.test(count) && Number(count) > 0 ? Number(count) : null);

function together(lines: readonly Line[]): PlaceCreatures {
  const [first] = lines as [Line];
  const sum = lines.reduce<number | null>((total, line) => (total === null ? null : ((n) => (n === null ? null : total + n))(addsUp(line.count))), 0);
  // A number stands once for each creature of its line (chp-2); once where that can't be said (dice, or over the most met),
  // and once for a line with none of its own (chp-3).
  const each = sum !== null && sum <= MOST_MET;
  const hp = lines.flatMap((line) => Array<number | null>(line.hp === null || !each ? 1 : addsUp(line.count)!).fill(line.hp));
  return {
    id: first.id,
    pack: first.pack,
    ownId: first.ownId,
    group: first.group,
    ifMet: first.ifMet,
    count: lines.length === 1 ? first.count : String(sum),
    ...(hp.some((n) => n !== null) ? { hp } : {}),
    ...(lines.length === 1 && first.note !== null && { note: first.note }),
    lines: lines.map((line) => line.at),
  };
}

/**
 * The creatures of a place's `contents`, in the pack's order: the lines that name one creature are met as one, with
 * their counts summed (chp-1), but for a line whose count can't be summed, which stands alone (chp-4), and one the pack
 * marks with an `id`, which is a group of its own (#2096). An `id` that is badly written, or an earlier line's, marks
 * nothing. A line marked `ifMet: true` (#2446) is met as one only with others that are marked so: a count met by chance is
 * never summed with one that is there. `own`: the id other packs name the place's pack by; a `statBlockRef` that names it is
 * the pack's own creature (#2052).
 */
export function creaturesOf(contents: unknown, own: string | null = null): PlaceCreatures[] {
  const found: Line[][] = [];
  const summed = new Map<string, Line[]>();
  const groups = new Set<string>();
  (Array.isArray(contents) ? contents : []).forEach((raw: unknown, at) => {
    const ref = withoutOwnPack(settingRefOf(raw, 'statBlock'), own);
    if (!ref || !isObject(raw)) return;
    const mark = typeof raw.id === 'string' ? raw.id.trim() : '';
    const group = MARK_ID.test(mark) && !groups.has(mark) ? mark : null;
    if (group !== null) groups.add(group);
    const line: Line = { at, id: ref.id, pack: ref.pack, ownId: words(raw.statBlockId) ?? (ref.pack === null ? ref.id : null), group, ifMet: raw.ifMet === true, count: words(raw.count), hp: contentsHpOf(raw), note: words(raw.note) };
    const key = JSON.stringify([line.pack, line.id, line.ownId, line.ifMet]);
    const joins = group === null && addsUp(line.count) !== null;
    const beside = joins ? summed.get(key) : undefined;
    if (beside) return void beside.push(line);
    const lines = [line];
    found.push(lines);
    if (joins) summed.set(key, lines);
  });
  return found.map(together);
}

/**
 * Who a `fight` meets at the place, by the names it gives, each once: a group's `id`, that group alone (#2096); else a
 * stat block's id, every line of that creature (chp-5), its groups each on their own. A creature no line names is met
 * alone. A line names it by `statBlockId`, or by `statBlockRef` when it is a required pack's (07 ZS-T9); where both have
 * the id, the adventure's own. `own` as `creaturesOf` takes it.
 */
export function creaturesNamed(contents: unknown, names: readonly string[], own: string | null = null): CreaturesMet[] {
  const here = creaturesOf(contents, own);
  const met = new Set<PlaceCreatures>();
  return [...new Set(names)].flatMap((name): CreaturesMet[] => {
    const group = here.find((c) => c.group === name);
    const lines = group ? [group] : here.filter((c) => c.id === name);
    if (lines.length === 0) return [{ statBlockId: name, count: '1' }];
    const pack = lines.some((c) => c.pack === null) ? null : lines[0]!.pack;
    return lines.flatMap((c) => {
      if (c.pack !== pack || met.has(c)) return [];
      met.add(c);
      return [{ statBlockId: c.id, count: c.count ?? '1', ...(c.hp && { hp: c.hp }) }];
    });
  });
}
