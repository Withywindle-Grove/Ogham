// The Freeform page (#2403; page 106, frame 106-6a; crs-10, crs-11): what it asks for, in groups. The page draws this list
// and nothing else. The groups come from the setting's printed character sheet (#2485, `sheetGroups`), and with no such
// sheet from its sheet layout.
import { layoutKeys } from '../library/optionGate.ts';
import type { PrintedBox, ShownThing } from '../library/printedSheet.ts';
import type { FieldDefinition } from './fields.ts';
import { isMovementFill } from './movement.ts';
import { holdsAbility } from './scores.ts';

/** One thing the page asks for: the character's own, or a field of the campaign. */
export type FreeformBox = { ask: 'name' | 'kindred' | 'class' | 'portrait' | 'hp' | 'level' | 'backstory' } | { ask: 'field'; field: FieldDefinition };

/** One raised tile. */
export interface FreeformGroup {
  /** The layout's group name, for a screen reader only (its heading goes, 106-6a); '' for the character's own boxes. */
  name: string;
  boxes: FreeformBox[];
  /** On a tablet it stands at the right of the group before it. */
  beside: boolean;
  /** The fields that the printed sheet has no box for: the page writes "Not on the sheet" over them. */
  offSheet?: true;
}

/** What the pack and the campaign ask for besides the fields. */
export interface FreeformAsks {
  kindred: boolean;
  class: boolean;
  hp: boolean;
}

/** A number: a box with its name under it. Everything else is a line to write on. A speed is typed as words and is a figure. */
export const isFigureBox = (box: FreeformBox): boolean => box.ask === 'hp' || box.ask === 'level' || (box.ask === 'field' && (box.field.type === 'number' || isMovementFill(box.field.fill)));

/** Two tiles of figures share a row while each has this many boxes or fewer. */
const SHORT = 3;
const isShort = (group: FreeformGroup) => group.boxes.length <= SHORT && group.boxes.every(isFigureBox);

/** A group of the character's own boxes. */
const ownGroup = (boxes: Exclude<FreeformBox['ask'], 'field'>[], beside = false): FreeformGroup => ({ name: '', boxes: boxes.map((ask) => ({ ask })), beside });

/**
 * The groups in order: who they are, the portrait beside it, then the layout's groups by their first field, with the hit
 * points and the level after the scores (first, where no field holds a score), and the backstory last. Fields with no
 * group share one tile, in the place of the first of them. With a printed sheet: as it has them (`sheetGroups`).
 */
export function freeformGroups({ fields, abilities, asks, sheet = null }: {
  /** The campaign's fields that this character has, in the GM's order. */
  fields: readonly FieldDefinition[];
  /** The setting's ability keys; none without a pack. */
  abilities: readonly string[];
  asks: FreeformAsks;
  /** The boxes of the setting's printed sheet that count in this campaign; null with no such sheet. */
  sheet?: readonly PrintedBox[] | null;
}): FreeformGroup[] {
  if (sheet) return sheetGroups(sheet, fields.filter((f) => !f.hidden), asks);
  const layout = new Map<string, FieldDefinition[]>();
  for (const field of fields) {
    if (field.hidden) continue;
    const group = layout.get(field.group);
    if (group) group.push(field);
    else layout.set(field.group, [field]);
  }
  const holdsScores = (group: readonly FieldDefinition[]) => group.some((f) => abilities.some((a) => holdsAbility(f.key, a)));
  const middle: FreeformGroup[] = [...layout].map(([name, group]) => ({ name, boxes: group.map((field) => ({ ask: 'field', field })), beside: false }));
  middle.splice([...layout.values()].findIndex(holdsScores) + 1, 0, ownGroup(asks.hp ? ['hp', 'level'] : ['level']));
  for (const [at, group] of middle.entries()) {
    const before = middle[at - 1];
    group.beside = !!before && !before.beside && isShort(before) && isShort(group);
  }
  return [ownGroup(['name', ...(asks.kindred ? (['kindred'] as const) : []), ...(asks.class ? (['class'] as const) : [])]), ownGroup(['portrait'], true), ...middle, ownGroup(['backstory'])];
}

/** One box of the sheet, with what the page asks for there; `apart`: a tile of its own beside other figures. */
interface Place {
  asks: FreeformBox[];
  at: PrintedBox;
  apart: boolean;
}

/** One tile on its way: places under each other (lines), or in a run (figures). */
type Column = [Place, ...Place[]];

/** More figures than this fill a row: the six scores never share one. */
const WIDE = 4;

const askOf = (field: FieldDefinition): FreeformBox => ({ ask: 'field', field });
const isFigures = (place: Place) => place.asks.every(isFigureBox);
/** Whether two stretches lie side by side for more than half of the shorter one. */
const overlap = (from: number, length: number, otherFrom: number, otherLength: number) => Math.min(from + length, otherFrom + otherLength) - Math.max(from, otherFrom) > Math.min(length, otherLength) / 2;
const sameRow = (a: PrintedBox, b: PrintedBox) => a.page === b.page && overlap(a.top, a.height, b.top, b.height);
const sameColumn = (a: PrintedBox, b: PrintedBox) => a.page === b.page && overlap(a.left, a.width, b.left, b.width);

/** The fields a thing on the sheet shows: a score, a field by its own key, or one filled with that figure. */
function fieldsShown({ show, except }: ShownThing, fields: readonly FieldDefinition[]): FieldDefinition[] {
  const [head, key] = [show.split('.', 1)[0]!, show.slice(show.indexOf('.') + 1)];
  if (show.startsWith('scores.')) return fields.filter((f) => holdsAbility(f.key, key));
  return fields.filter((f) => {
    const fill = f.fill?.trim() ?? '';
    if (layoutKeys(show).includes(f.key) || fill === show) return true;
    if (show === 'skills') return fill.startsWith('skills.') && !except.includes(fill.slice('skills.'.length));
    if (head === 'movement') return isMovementFill(fill);
    return show === 'attack' && fill.startsWith('attack.');
  });
}

/** The places of the sheet by rows from the top, each from the left. */
function rowsOfSheet(places: readonly Place[]): Place[][] {
  const rows: Place[][] = [];
  for (const place of [...places].sort((a, b) => a.at.page - b.at.page || a.at.top - b.at.top || a.at.left - b.at.left)) {
    const row = rows.at(-1);
    if (row && row.some((other) => sameRow(other.at, place.at))) row.push(place);
    else rows.push([place]);
  }
  return rows.map((row) => row.sort((a, b) => a.at.left - b.at.left || a.at.top - b.at.top));
}

/** One row's tiles: figures that stand together are one, and lines under each other are one. */
function columnsOf(row: readonly Place[]): Column[] {
  const columns: Column[] = [];
  for (const place of row) {
    const last = columns.at(-1);
    const column = isFigures(place)
      ? last && isFigures(last[0]) && !last[0].apart && !place.apart ? last : undefined
      : columns.find(([first]) => !isFigures(first) && sameColumn(first.at, place.at));
    if (column) column.push(place);
    else columns.push([place]);
  }
  return columns;
}

/** The tiles of the sheet by rows: lines go on under the row above, and a figure left alone joins those under it. */
function tilesOfSheet(places: readonly Place[]): Column[][] {
  const rows: Column[][] = [];
  for (const row of rowsOfSheet(places)) {
    const columns = columnsOf(row);
    const above = rows.at(-1);
    const goesOn = above?.length === columns.length && columns.every(([first], i) => !isFigures(first) && !isFigures(above[i]![0]) && sameColumn(above[i]![0].at, first.at));
    if (goesOn) columns.forEach((column, i) => above[i]!.push(...column));
    else {
      const alone = above?.length === 1 && isFigures(above[0]![0]) && !above[0]![0].apart ? above[0]! : null;
      const under = alone && columns.find((column) => isFigures(column[0]) && !column[0].apart && sameColumn(alone[0].at, column[0].at) && alone.length + column.length <= SHORT);
      if (alone && under) {
        under.unshift(...alone);
        rows.pop();
      }
      rows.push(columns);
    }
  }
  return rows;
}

/**
 * The groups as the setting's printed sheet has them (#2485; crs-10): in the order of its boxes, two tiles of a row side by
 * side. Who they are stands first, with each line before the sheet's first figure, and the portrait beside it. The scores
 * are one tile, and so are the hit points with the level; a part of a save stands with the saves, and Literacy with the
 * languages. What has no box stands last, under "Not on the sheet".
 */
function sheetGroups(boxes: readonly PrintedBox[], fields: readonly FieldDefinition[], asks: FreeformAsks): FreeformGroup[] {
  const left = new Set(fields);
  const taken = new Set<string>();
  const scores: Place[] = [];
  const saves: Place[] = [];
  const places: Place[] = [];
  let figures: Place | null = null;
  const take = (found: readonly FieldDefinition[]) => found.filter((f) => left.delete(f));
  for (const at of boxes) {
    for (const thing of at.things) {
      const { show } = thing;
      const own = ({ name: 'name', race: 'kindred', class: 'class', hp: 'hp', hpMax: 'hp', level: 'level' } as const)[show];
      if (own) {
        if (taken.has(own) || (own !== 'name' && own !== 'level' && !asks[own])) continue;
        taken.add(own);
        if (own !== 'hp' && own !== 'level') places.push({ asks: [{ ask: own }], at, apart: false });
        // The level stands with the hit points, in their place.
        else if (own === 'hp' || !figures) figures = { asks: asks.hp ? [{ ask: 'hp' }, { ask: 'level' }] : [{ ask: 'level' }], at, apart: true };
        continue;
      }
      const shown = take(fieldsShown(thing, fields));
      if (show === 'languages') shown.push(...take(fields.filter((f) => /\.literacy$/.test(f.fill ?? ''))));
      if (shown.length === 0) continue;
      const place = { asks: shown.map(askOf), at, apart: false };
      (show.startsWith('scores.') ? scores : show.startsWith('saves.') ? saves : places).push(place);
    }
  }
  /** Places that stay together, where the first of them stands. */
  const together = (all: readonly Place[], apart: boolean) => {
    const first = rowsOfSheet(all)[0]?.[0];
    if (first) places.push({ asks: rowsOfSheet(all).flat().flatMap((p) => p.asks), at: first.at, apart });
  };
  if (saves.length > 0) saves.push(...take(fields.filter((f) => f.fill?.startsWith('saveModifiers.'))).map((f) => ({ asks: [askOf(f)], at: saves.at(-1)!.at, apart: false })));
  together(saves, false);
  together(scores, true);
  if (figures) places.push(figures);

  // Who they are: the lines before the first figure, and the name, the kindred and the class wherever they stand.
  const ordered = rowsOfSheet(places).flat();
  const firstFigure = ordered.findIndex(isFigures);
  const isWho = (box: FreeformBox) => box.ask === 'name' || box.ask === 'kindred' || box.ask === 'class';
  const top = ordered.slice(0, firstFigure < 0 ? undefined : firstFigure);
  const whoPlaces = [...top, ...ordered.slice(top.length).filter((p) => p.asks.some(isWho))];
  const who = whoPlaces.flatMap((p) => p.asks);
  // One with no box of its own on the sheet follows the one before it.
  for (const [i, ask] of (['name', 'kindred', 'class'] as const).entries()) {
    if (taken.has(ask) || (ask !== 'name' && !asks[ask])) continue;
    who.splice(i === 0 ? 0 : who.findLastIndex((box) => box.ask === 'name' || (i === 2 && box.ask === 'kindred')) + 1, 0, { ask });
  }
  const whoTile: FreeformGroup = { name: '', boxes: who, beside: false };

  const rest = tilesOfSheet(places.filter((p) => !whoPlaces.includes(p)));
  const groups = rest.flatMap((row) => {
    let open = false;
    return row.map((column): FreeformGroup => {
      const tile = column.flatMap((p) => p.asks);
      const wide = tile.length > WIDE && tile.every(isFigureBox);
      const beside = open && !wide;
      open = !wide && !beside;
      return { name: '', boxes: tile, beside };
    });
  });
  if (!figures) {
    const scoresAt = groups.findIndex((g) => g.boxes.some((box) => scores.some((p) => p.asks.includes(box))));
    groups.splice(scoresAt + 1, 0, ownGroup(asks.hp ? ['hp', 'level'] : ['level']));
  }
  const off: FreeformGroup[] = left.size > 0 ? [{ name: '', boxes: [...left].map(askOf), beside: false, offSheet: true }] : [];
  return [whoTile, ownGroup(['portrait'], true), ...groups, ...off, ownGroup(['backstory'])];
}

/**
 * Whether a character was typed on the Freeform page. With a class picked there it looks like a guided one, but no rule
 * was checked: nothing asks it for a patron, or offers it the starting shop.
 */
export const madeFreeform = (creation: unknown): boolean => typeof creation === 'object' && creation !== null && 'freeform' in creation && creation.freeform === true;
