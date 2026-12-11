// The encounter sequence of a campaign (spec encounter-loop, EN1; rulings enc-13 to enc-16, enc-23 and SB-6 of
// `docs/design/rulings/encounter-loop-a-2026-12-05.md`; 07, Encounters and fights; 11 G-291 to G-293). One reader: given
// the campaign's rules sets, the mode in play and the campaign's tables, it returns the steps to show, in order, each
// with its kind, heading, words and source; for `actions` the reaction rows and the modifier column; for `distance`
// the unit, the opening number and the size of a step, and the surprised roll's (es-1; `distanceAfter` picks by the
// run's surprise answer). The sheets read this and nothing else. The free-form `surprise`, `encounter` and
// `encounters` sections stay reference text (the GM reference screen; the run's rules pop-up, encounterRules.ts);
// `wildEncounters` is untouched. And one function for the other side's name. Nothing is written and nothing is
// rolled. Pure.
import { readRuleText, type RuleText } from '../library/ruleText.ts';
import { ofKindByRef } from '../library/stack.ts';
import { methodOfArea, type AreaFields } from './areas.ts';
import { isPartOfDay } from './clock.ts';
import { isPointToPoint, modeById, type Mode } from './modes.ts';
import { readRow, rowLabel } from './tables.ts';

/** The step kinds the app has a sheet for (enc-13). */
export const ENCOUNTER_KINDS = ['surprise', 'distance', 'initiative', 'actions'] as const;
export type EncounterKind = (typeof ENCOUNTER_KINDS)[number];

/** The app's plain headings, used only where no pack gives a step's name: plain names, never a rule (enc-13). */
const PLAIN_HEADINGS: Record<EncounterKind, string> = { surprise: 'Surprise', distance: 'Distance', initiative: 'Initiative', actions: 'Reaction' };

/** The table use that marks a reaction table (07, the table uses registry). */
export const REACTION_USE = 'encounters.reaction';

/** "The others": the other side when it is two or more kinds, or none the packs name (enc-16). */
export const THE_OTHERS = 'The others';

/** A table in play, as the reader takes it: the campaign's tables, top pack first. */
export interface EncounterTable {
  packEntryId: string;
  name: string;
  data: Record<string, unknown>;
}

/** One reaction button: its range, its `result` and its `meaning` under it. A row's `next` and the table's `note` are not read (enc-14). */
export interface ReactionRow {
  range: string;
  result: string;
  meaning: string | null;
}

/** What the distance field opens with: the unit after it, the roll's average (null: the field opens empty) and the size of a step. */
export interface DistanceNumbers {
  unit: string;
  average: number | null;
  step: number;
  /** The mode's `distanceRollSurprised`, read (es-1): its average and step, used when anyone is surprised; absent with none readable. */
  whenSurprised?: { average: number; step: number };
}

/** The numbers the field opens with in this run (`distanceAfter`), and whether they came from the surprised roll (its quiet line). */
export interface DistanceOpening {
  unit: string;
  average: number | null;
  step: number;
  surprisedRoll: boolean;
}

interface StepBase {
  id: string;
  /** The book's heading; for a known kind with none, the app's plain heading. */
  heading: string;
  /** The book's words (plain words or pf-18's blocks); null with none. */
  text: RuleText | null;
  source: string | null;
}

export type EncounterStep =
  | (StepBase & { kind: 'surprise' | 'initiative' })
  | (StepBase & { kind: 'distance'; distance: DistanceNumbers })
  | (StepBase & {
      kind: 'actions';
      /** The reaction table, its rows one button each; null with no table (the sheet shows its words and one plain Done). */
      reaction: { table: { id: string; name: string }; rows: ReactionRow[] } | null;
      /** The rules set's `abilityModifiers` column the step names (SB-6), read to be shown and for nothing else; null with none. */
      modifierColumn: string | null;
    })
  /** A kind the app doesn't know: a step of words with one plain Next, in its place (enc-13). */
  | (StepBase & { kind: 'other' });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);
const isKnown = (kind: string | null): kind is EncounterKind => kind !== null && (ENCOUNTER_KINDS as readonly string[]).includes(kind);

/**
 * The merged `encounterSequence` of the rules sets (lowest first, in the campaign's pack order): by `id`, a higher
 * set's step replacing a lower one's in its place, a new id appended (ov-1). Null when no set carries a step.
 */
function mergedSteps(rulesSets: readonly Record<string, unknown>[]): Record<string, unknown>[] | null {
  const merged: Record<string, unknown>[] = [];
  const at = new Map<string, number>();
  for (const rules of rulesSets) {
    if (!Array.isArray(rules.encounterSequence)) continue;
    for (const step of rules.encounterSequence.filter(isRecord)) {
      const id = text(step.id);
      const known = id === null ? undefined : at.get(id);
      if (known !== undefined) merged[known] = step;
      else {
        if (id !== null) at.set(id, merged.length);
        merged.push(step);
      }
    }
  }
  return merged.length > 0 ? merged : null;
}

/** A table's uses: `uses` (a list, or one string), or the older `use` (07). */
const usesOf = (data: Record<string, unknown>): string[] => {
  const uses = data.uses ?? data.use;
  return (typeof uses === 'string' ? [uses] : Array.isArray(uses) ? uses : []).flatMap((u) => text(u) ?? []);
};

/** A table's rows as reaction buttons: each with a range and a `result`; others are left out. */
function reactionRows(data: Record<string, unknown>): ReactionRow[] {
  return (Array.isArray(data.rows) ? data.rows : []).filter(isRecord).flatMap((raw) => {
    const row = readRow(raw);
    const range = row ? rowLabel(row) : '';
    return row?.result && range ? [{ range, result: row.result, meaning: text(raw.meaning) }] : [];
  });
}

/**
 * The reaction table (enc-14): the step's `tableId`; else (no `tableId`, or one naming no table in play) the first
 * table whose uses include `encounters.reaction`, top pack first. Null with none that has a readable row.
 */
function reactionOf(tableId: string | null, tables: readonly EncounterTable[]): { table: { id: string; name: string }; rows: ReactionRow[] } | null {
  const named = ofKindByRef(tables, 'table', tableId);
  const table = named ?? tables.find((t) => usesOf(t.data).includes(REACTION_USE));
  const rows = table ? reactionRows(table.data) : [];
  return table && rows.length > 0 ? { table: { id: table.packEntryId, name: table.name }, rows } : null;
}

/** A distance roll the app reads: `<n>d<sides>` or `<n>d<sides> * <multiplier>`, all whole and above 0. */
export interface DistanceRoll {
  count: number;
  sides: number;
  multiplier: number;
  /** n × (sides + 1) ÷ 2 × multiplier, rounded down (hard rule 8). */
  average: number;
}

/** The mode's `distanceRoll`, read; null for any other form (the field then opens empty, steps of 1). The app rolls nothing with it. */
export function readDistanceRoll(value: unknown): DistanceRoll | null {
  if (typeof value !== 'string') return null;
  const found = /^\s*(\d+)\s*d\s*(\d+)\s*(?:\*\s*(\d+)\s*)?$/i.exec(value);
  if (!found) return null;
  const [count, sides, multiplier] = [Number(found[1]), Number(found[2]), found[3] === undefined ? 1 : Number(found[3])];
  if (count < 1 || sides < 1 || multiplier < 1) return null;
  return { count, sides, multiplier, average: Math.floor((count * (sides + 1) * multiplier) / 2) };
}

/**
 * The distance's unit and numbers for the mode in play (enc-15, enc-23). The unit: the mode's `distanceUnit` as
 * written; else feet where the mode's step is a turn or shorter, yards where it is longer; the app's point to point
 * feet (in an Area, `distanceModeOf` hands this the Area's mode, EB3). The opening number is the roll's average and a
 * step its multiplier; no readable roll, empty and 1.
 */
export function distanceOf(mode: Mode): DistanceNumbers {
  const unit = mode.distanceUnit ?? (isPointToPoint(mode) || mode.pace === 'turn' ? 'feet' : 'yards');
  const roll = readDistanceRoll(mode.distanceRoll);
  const surprised = readDistanceRoll(mode.distanceRollSurprised);
  return { unit, average: roll?.average ?? null, step: roll?.multiplier ?? 1, ...(surprised ? { whenSurprised: { average: surprised.average, step: surprised.multiplier } } : {}) };
}

/**
 * The distance field's numbers given this run's surprise answer (es-1; spec encounter-steps, ES1): with the party, the
 * other side or both surprised and a readable surprised roll, its average and step, flagged; else (Neither, no answer
 * in this run, no surprised roll) the numbers as built. The answer is the run's own as logged (any other words read as
 * no one surprised), never one read from elsewhere.
 */
export function distanceAfter(numbers: DistanceNumbers, surprise: string | null): DistanceOpening {
  const { unit, average, step, whenSurprised } = numbers;
  const anyone = surprise === 'party' || surprise === 'others' || surprise === 'both';
  return anyone && whenSurprised ? { unit, ...whenSurprised, surprisedRoll: true } : { unit, average, step, surprisedRoll: false };
}

/**
 * The mode whose unit and roll the distance reads (EB3; spec encounter-loop-b, "The distance's unit"; elb-5, 69-7).
 * Where the party plays the app's Point to point and stands in an Area, the Area decides: the mode the Area is played by
 * (`methodOfArea`, EB1) where that is one of the setting's; else a `dungeon` Area keeps point to point's (the setting
 * has no turn-by-turn way), and any other Area takes the setting's longer way: its first mode stepped by more than a
 * turn, never a town's part of the day. With no such mode, or no Area, or a setting's own mode in play: `mode`, as built.
 * `modes` are the campaign's (`readExploration`). Pure.
 */
export function distanceModeOf(mode: Mode, area: Pick<AreaFields, 'mode'> | null, modes: readonly Mode[]): Mode {
  if (!isPointToPoint(mode) || !area) return mode;
  const method = methodOfArea(area.mode, modes);
  if (!isPointToPoint(method)) return modeById(modes, method) ?? mode;
  if (area.mode === 'dungeon') return mode;
  return modes.find((m) => !isPointToPoint(m) && m.pace === 'day' && !isPartOfDay(m.step.unit)) ?? mode;
}

/** One step as the sheets read it; null when it has nothing to show. */
function readStep(raw: Record<string, unknown>, i: number, mode: Mode, tables: readonly EncounterTable[]): EncounterStep | null {
  const kind = text(raw.kind);
  const words = readRuleText(raw.text).value;
  const base = { id: text(raw.id) ?? `step-${i + 1}`, text: words, source: text(raw.source) };
  if (!isKnown(kind)) {
    const heading = text(raw.name);
    return heading || words ? { ...base, heading: heading ?? '', kind: 'other' } : null;
  }
  const heading = text(raw.name) ?? PLAIN_HEADINGS[kind];
  if (kind === 'distance') return { ...base, heading, kind, distance: distanceOf(mode) };
  if (kind === 'actions') {
    const reaction = reactionOf(text(raw.tableId), tables);
    // With neither words nor a table, the step is left out (enc-14).
    if (!reaction && !words) return null;
    const modifierColumn = isRecord(raw.modifier) ? text(raw.modifier.column) : null;
    return { ...base, heading, kind, reaction, modifierColumn };
  }
  return { ...base, heading, kind };
}

/**
 * The steps of an encounter to show, in order (enc-13): the merged `encounterSequence` of the campaign's rules sets
 * (lowest first, as `setting.rulesSets`), each step read; with none in the stack, the four plain steps with no rule
 * words. A step the list leaves out is not shown. `tables` are the campaign's tables in play, top pack first.
 */
export function encounterSequence(input: { rulesSets: readonly Record<string, unknown>[]; mode: Mode; tables: readonly EncounterTable[] }): EncounterStep[] {
  const said = mergedSteps(input.rulesSets) ?? ENCOUNTER_KINDS.map((kind) => ({ id: kind, kind }));
  return said.flatMap((raw, i) => readStep(raw, i, input.mode, input.tables) ?? []);
}

/** A piece of an encounter (a card's Detail row): a stat block or a person, with its entry's name and data when the packs have it. */
export interface EncounterPiece {
  kind: string;
  id: string;
  name: string | null;
  data?: Record<string, unknown> | null;
}

/** An entry's `shortName` (a stat block's or a person's, G-293), the pack's own word; null with none. */
export const shortNameOf = (data: Record<string, unknown> | null | undefined): string | null => (data ? text(data.shortName) : null);

/**
 * The other side's name (enc-16), read by the buttons, the card's results and the log: one kind, its `shortName`, else
 * its name as written; two or more kinds, or none the packs name, "The others". The app never cuts or pluralises a name.
 */
export function otherSideName(pieces: readonly EncounterPiece[]): string {
  const kinds = new Map(pieces.map((p) => [`${p.kind}:${p.id}`, p]));
  if (kinds.size !== 1) return THE_OTHERS;
  const [only] = kinds.values();
  return shortNameOf(only!.data) ?? text(only!.name) ?? THE_OTHERS;
}
