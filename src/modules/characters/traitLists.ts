// Trait lists at creation and on the sheet (M5b step 0b part B, ruled Now 2026-11-01;
// design/rulings/m5b-0-weapon-skills-and-traits-2026-11-01.md §4; 04 Actors: traitLists; 07 traitLists). Pure: the
// setting's trait lists read from its entries, which creation steps they make (one per list a sheet field points
// at), an entry's roll range, the step's why-line, and the words a saved value shows (the entry's name).
// On the creation step shell (M5b step 0c, slice 6; cr-17): a list gated by an option is absent when the option is
// off, a per-race list (the field's `from` as a pattern, "backgrounds-{race}") is chosen by the character's race, a
// list may leave out some races (`excludeRaces`), and an entry may grant starting gear (`entries[].items`, 07).
import type { FieldDefinition, TraitLookup } from './fields.ts';
import { abilityRollOf, type AbilityRoll } from '../library/abilityRoll.ts';
import { layoutKeys, optionSpecOn as sharedSpecOn, specText } from '../library/optionGate.ts';
import { offWhy, switchedOffOf, type SwitchedOff } from '../library/switchedOff.ts';
import { gearLines, type KitItem } from './startingGear.ts';
import { spellRollOf, type SpellRoll } from './traitSpellRoll.ts';
import { levelWord } from './levelNames.ts';
import { idsOfEntry, resolveReplaced } from '../library/stack.ts';
import { traitListLevelsOf } from '../library/levelUpRules.ts';
import { usesWords } from './traitChips.ts';
import { weaponTypeNames } from './weaponSkills.ts';

/** A gear line in words: "Rope ×2", "Arrows · 10", a one-off by its name. */
export function gearWords(line: KitItem, itemName: (itemId: string) => string | undefined): string {
  const name = line.itemId ? (itemName(line.itemId) ?? line.itemId) : (line.name ?? '');
  if (line.units !== undefined) return `${name} (${line.units})`;
  return line.qty > 1 ? `${name} ×${line.qty}` : name;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const whole = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) ? value : null);

export interface TraitEntry {
  id: string;
  name: string;
  /** The roll range when the list has a die (07: min and max). */
  min: number | null;
  max: number | null;
  blurb: string;
  notes: string;
  /** "p. 34" (07: source). */
  source: string;
  /**
   * Starting gear the entry grants (07 `entries[].items`, the starting-kit shape; `units`, cs-6; a `{ name }` line is a
   * one-off, rc-3); filled into the pack when picked.
   */
  items: KitItem[];
  /** Coins the entry adds to starting money (rc-2 `money`, a whole number in the money's coin); 0 without. */
  money?: number;
  /** The row is no result: it asks for two in its own place ("Roll for two skills"; the pack's `instruction: true`, #2571). */
  again?: true;
  /** `money` given as dice (rc-2: rolled at the table); '' without. Not read yet: see the plan's Departures. */
  moneyDice?: string;
  /** A spell rolled when the entry is picked (rc-2 `spells.roll`; bq3-18: under the pick, on this step); absent without. */
  spellRoll?: SpellRoll;
  /**
   * The powers the entry gives once picked or rolled (07 `traitLists[].entries[].abilities`, G-213, the classes'
   * shape): they join the sheet's Abilities rows. Absent without.
   */
  abilities?: TraitAbility[];
  /**
   * What the entry counts into the figures (ZS-T8, pp-14; read by bonuses.ts and saveWorking.ts in the race shape):
   * `acBonus` a whole number, `{ value, when? }` or a list of them, `saveBonus` a whole number, `{ bonus, vs?, saves? }` or a list.
   * Absent without.
   */
  acBonus?: unknown;
  saveBonus?: unknown;
  /** The experience bonus it adds, a whole percent (pp-23); absent without, or when it isn't a whole number. */
  xpBonus?: number;
  /** What it adds to retainers' loyalty, a whole number (pp-23; said in the entry's Counts line, PP8b); absent without. */
  retainerLoyaltyBonus?: number;
  /** Its bonuses, one entry a situation (07 Bonuses, #2597; read by bonusList.ts); absent without. */
  bonuses?: unknown;
  /** Its attacks of the body (07, #2601; read by bodyAttacks.ts); absent without. */
  attacks?: unknown;
  /** Its better chances at skills, in the race shape (07 `skillTargets`, #2662); absent without. */
  skillTargets?: Record<string, unknown>;
  /**
   * The bonus hit points it grants (07 Temporary HP, ZS-T11's `byLevel` included): its Counts line names them for the
   * character's level (pp-14, #627); the grant is PPhp1's and PPhp2's. Absent without.
   */
  grantsTempHp?: Record<string, unknown>;
  /** The second choice asked for each take of the entry (07 `choose`, G-207, #2107); absent without. */
  choose?: TraitChoose;
  /** May be taken again on a `distinct` list (07 `repeats`, #2675); absent without. */
  repeats?: true;
  /** The optional rule that switches it off now (07 `entries[].option`, #2817): it stays in the list and says why; absent while it may be picked. */
  off?: SwitchedOff;
}

/** A pick's second choice (07 `entries[].choose`): what it is called ("Kind of foe"), typed by the player, or picked from `options`. */
export interface TraitChoose {
  label: string;
  /** The rows to pick from, when the pack names a list for the choice (`from`); absent when the player types it. */
  options?: readonly string[];
}

type SettingEntry = { kind: string; packEntryId: string; name: string; data: Record<string, unknown>; optionOff?: string };

/**
 * An entry's `choose`: typed by the player (`free`), or picked from the list `from` names, the setting's weapon types or
 * another trait list's entries. One whose list has no rows in the setting isn't asked. A semicolon in a row's name reads
 * as a comma: it joins two picks in the field. Names alike but for capitals or outer spaces are one row.
 */
function chooseOf(raw: unknown, entries: readonly SettingEntry[], weaponTypes: () => readonly string[]): TraitChoose | null {
  if (!isRecord(raw) || !text(raw.label)) return null;
  const label = text(raw.label);
  if (raw.free === true) return { label };
  const from = text(raw.from);
  if (!from) return null;
  const list = from === 'weaponTypes' ? null : resolveReplaced(entries, 'traitList', from);
  const rows = list && !list.optionOff && Array.isArray(list.data.entries) ? list.data.entries.filter(isRecord) : [];
  const names = from === 'weaponTypes' ? weaponTypes() : rows.map((r) => text(r.name) || text(r.id)).filter(Boolean);
  const options = names.map((n) => n.replaceAll(';', ',').trim()).filter((n, i, all) => n && all.findIndex((o) => o.toLowerCase() === n.toLowerCase()) === i);
  return options.length > 0 ? { label, options } : null;
}

/** One power a trait-list entry gives (G-213): `uses` for the dots; `spellId` the spell it casts (any attached pack). */
export interface TraitAbility {
  name: string;
  note: string;
  uses?: { count: number; per: string };
  spellId?: string;
  /** The one fixed chance it offers (07 `roll`, plf-5); absent without one, or when the pack's can't be read. */
  roll?: AbilityRoll;
  /** The level it starts at (07 `fromLevel`), and its bonuses from then on (07 Bonuses, #2597); absent without. */
  fromLevel?: number;
  bonuses?: unknown;
  /** Its attacks of the body, from then on (07, #2601); absent without. */
  attacks?: unknown;
}

/** An entry's `abilities` as the pack gives them; ones without a name are left out. */
function traitAbilitiesOf(raw: unknown): TraitAbility[] {
  return (Array.isArray(raw) ? raw.filter(isRecord) : []).flatMap((a) => {
    const name = text(a.name);
    if (!name) return [];
    const uses = isRecord(a.uses) ? a.uses : null;
    const count = uses ? whole(uses.count) : null;
    const spellId = text(a.spellId);
    const roll = abilityRollOf(a.roll);
    const fromLevel = whole(a.fromLevel);
    return [{ name, note: text(a.note) || text(a.notes), ...(count !== null && count > 0 ? { uses: { count, per: text(uses!.per) } } : {}), ...(spellId ? { spellId } : {}), ...(roll ? { roll } : {}), ...(fromLevel !== null ? { fromLevel } : {}), ...(Array.isArray(a.bonuses) ? { bonuses: a.bonuses } : {}), ...(Array.isArray(a.attacks) ? { attacks: a.attacks } : {}) }];
  });
}

export interface TraitList {
  id: string;
  name: string;
  /** "d6", "d100"…: rolled at the table, then tapped. '' when the list is picked, not rolled. */
  die: string;
  notes: string;
  /** The list's own Help me choose words (07 `traitLists[].help`, ruled 2026-11-02); '' when it has none. */
  help: string;
  /** The option that must be on for the list to be offered ("<option id>[:<choice id>]"); '' when always. */
  option: string;
  /** Races that don't take this list (their ids). */
  excludeRaces: string[];
  /** The ids the list had before (07 entry `replaces`; #315): a field's `from` naming one finds the list (`listById`). */
  replaces?: string[];
  source: string;
  /**
   * How many times a character rolls or picks on the list at creation (07 `rolls`, pf-16, ruled 2026-11-13); 1 when
   * the pack leaves it out or gives anything but a whole number of 1 or more.
   */
  rolls: number;
  /** No result twice (07 `distinct`, pf-16), but for an entry that `repeats`: a second take is refused, also of one an earlier level gave (#2675). */
  distinct: boolean;
  /** What the character has already (#2569, the languages at a level): Other… refuses these names, and a comma. */
  yours?: readonly string[];
  /** Picks at set levels, for the classes named (07 `atLevels` with `forClasses`, ZS-F5); absent without. */
  levels?: { atLevels: number[]; forClasses: string[] };
  entries: TraitEntry[];
}

/** A list's `rolls` (pf-16): a whole number of 1 or more, else 1. */
const rollsOf = (value: unknown): number => {
  const n = whole(value);
  return n !== null && n >= 1 ? n : 1;
};

/** A list's set levels, spread into it: nothing for a list without them. */
const levelsOf = (data: Record<string, unknown>): Pick<TraitList, 'levels'> => {
  const levels = traitListLevelsOf(data);
  return levels ? { levels } : {};
};

/**
 * The list an id names now (spec supplement-import, #315): the list with that id, else the one list whose `replaces`
 * names it, read by `resolveReplaced` (an old id two lists claim finds neither; review of supplement-import, nit 8).
 * Read side only: what is stored keeps its id.
 */
export function listById(lists: readonly TraitList[], id: string): TraitList | undefined {
  if (!id) return undefined;
  const asEntries = lists.map((list) => ({ list, kind: 'traitList', packEntryId: list.id, data: { replaces: list.replaces ?? [] } }));
  return resolveReplaced(asEntries, 'traitList', id)?.list;
}

/** A character's kindred as the lists read it: its id, or every id it goes by (`idsOfRef`, a renamed kindred's old ones). */
type RaceIds = string | readonly string[] | null | undefined;
const raceIdsOf = (race: RaceIds): readonly string[] => (typeof race === 'string' ? (race ? [race] : []) : (race ?? []));

/** The list a field's `from` names, a `{race}` in it read with each id the kindred goes by in turn. */
function listFor(lists: readonly TraitList[], from: string, race: RaceIds): TraitList | undefined {
  if (!from.includes('{race}')) return listById(lists, from);
  for (const id of raceIdsOf(race)) {
    const found = listById(lists, from.replace('{race}', id));
    if (found) return found;
  }
  return undefined;
}

const leavesOut = (list: TraitList, race: RaceIds) => raceIdsOf(race).some((id) => list.excludeRaces.includes(id));

/**
 * The setting's trait lists (kind traitList), in the order given; lists without usable entries are left out. Give it the
 * whole setting, not its trait lists alone: a second choice may be one of the setting's weapon types (#2107).
 */
export function traitListsOf(entries: readonly SettingEntry[]): TraitList[] {
  // Read once, and only when an entry asks: this runs as screens draw.
  let weapons: string[] | null = null;
  const weaponTypes = () => (weapons ??= weaponTypeNames(entries.filter((e) => e.kind === 'item')));
  return entries
    .filter((e) => e.kind === 'traitList')
    .map((e) => ({
      id: e.packEntryId,
      name: e.name,
      die: text(e.data.die),
      notes: text(e.data.notes),
      help: text(e.data.help),
      option: specText(e.data.option),
      excludeRaces: (Array.isArray(e.data.excludeRaces) ? e.data.excludeRaces : []).map(text).filter(Boolean),
      replaces: idsOfEntry(e).slice(1),
      source: text(e.data.source),
      rolls: rollsOf(e.data.rolls),
      distinct: e.data.distinct === true,
      ...levelsOf(e.data),
      entries: (Array.isArray(e.data.entries) ? e.data.entries : []).filter(isRecord).flatMap((raw, index) => {
        const id = text(raw.id) || `entry-${index + 1}`;
        const name = text(raw.name) || id;
        const items = gearLines(Array.isArray(raw.items) ? raw.items.filter(isRecord) : []);
        const money = whole(raw.money) !== null && whole(raw.money)! > 0 ? whole(raw.money)! : 0;
        const spellRoll = spellRollOf(raw.spells);
        const abilities = traitAbilitiesOf(raw.abilities);
        const xpBonus = whole(raw.xpBonus);
        const loyalty = whole(raw.retainerLoyaltyBonus);
        const choose = chooseOf(raw.choose, entries, weaponTypes);
        const off = switchedOffOf(raw.switchedOff);
        return [
          {
            id,
            name,
            min: whole(raw.min),
            max: whole(raw.max),
            blurb: text(raw.blurb) || text(raw.summary),
            notes: text(raw.notes),
            source: text(raw.source),
            items,
            ...(money > 0 ? { money } : {}),
            ...(raw.instruction === true ? { again: true as const } : {}),
            ...(off ? { off } : {}),
            ...(typeof raw.money === 'string' && text(raw.money) ? { moneyDice: text(raw.money) } : {}),
            ...(spellRoll ? { spellRoll } : {}),
            ...(abilities.length > 0 ? { abilities } : {}),
            // What it counts into the figures (ZS-T8, pp-14, pp-23).
            ...(raw.acBonus !== undefined && raw.acBonus !== null ? { acBonus: raw.acBonus } : {}),
            ...(raw.saveBonus !== undefined && raw.saveBonus !== null ? { saveBonus: raw.saveBonus } : {}),
            ...(xpBonus !== null && xpBonus !== 0 ? { xpBonus } : {}),
            ...(loyalty !== null && loyalty !== 0 ? { retainerLoyaltyBonus: loyalty } : {}),
            ...(Array.isArray(raw.bonuses) ? { bonuses: raw.bonuses } : {}),
            ...(Array.isArray(raw.attacks) ? { attacks: raw.attacks } : {}),
            ...(isRecord(raw.skillTargets) ? { skillTargets: raw.skillTargets } : {}),
            ...(isRecord(raw.grantsTempHp) ? { grantsTempHp: raw.grantsTempHp } : {}),
            ...(choose ? { choose } : {}),
            ...(raw.repeats === true ? { repeats: true as const } : {}),
          },
        ];
      }),
    }))
    .filter((list) => list.entries.length > 0);
}

/** An entry's roll range as words ("3–5", or "4" when min and max agree); '' without one. */
export function traitRange(entry: TraitEntry): string {
  if (entry.min === null && entry.max === null) return '';
  const min = entry.min ?? entry.max!;
  const max = entry.max ?? entry.min!;
  return min === max ? String(min) : `${min}–${max}`;
}

/** The row's name: the range first when the list has a die ("3–5 · Reed cutter"). */
export function traitRowName(list: TraitList, entry: TraitEntry): string {
  const range = list.die ? traitRange(entry) : '';
  return range ? `${range}: ${entry.name}` : entry.name;
}

export interface TraitStep {
  /** The step's id in the flow and on the To finish card: the list's id (the ruling). */
  id: string;
  list: TraitList;
  /** The sheet field that keeps the pick (a list field holds the entry's id; a text field, its name). */
  field: FieldDefinition;
  /** What the field keeps: the entry's id (a list field fed by the list) or its name (a text field, a per-race list). */
  keeps: 'id' | 'name';
}

/** What a sheet layout says about a field beyond what the campaign's field keeps (its `from` pattern, its option). */
export interface LayoutHint {
  from: string;
  option: string;
}

/**
 * The layout's word on each field, by key (both forms, optionGate.ts `layoutKeys`), from the setting's sheet layouts (kind fieldTemplate): its `from` (a
 * pattern like "backgrounds-{race}" isn't kept on the campaign's field) and its `option` ("secondary-skills=on").
 */
export function layoutHints(entries: readonly { kind: string; data: Record<string, unknown> }[]): Map<string, LayoutHint> {
  const out = new Map<string, LayoutHint>();
  for (const e of entries.filter((x) => x.kind === 'fieldTemplate')) {
    for (const f of (Array.isArray(e.data.fields) ? e.data.fields : []).filter(isRecord)) {
      const key = text(f.key);
      if (key && (text(f.from) || specText(f.option))) for (const k of layoutKeys(key)) out.set(k, { from: text(f.from), option: specText(f.option) });
    }
  }
  return out;
}

/**
 * What each field is for, by key, from the setting's sheet layouts: the layout field's `help` (ct3-3, "The faction
 * your character works with…"), shown behind the field's ⓘ on the sheet. Fields without one are left out.
 */
export function layoutHelp(entries: readonly { kind: string; data: Record<string, unknown> }[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const e of entries.filter((x) => x.kind === 'fieldTemplate')) {
    for (const f of (Array.isArray(e.data.fields) ? e.data.fields : []).filter(isRecord)) {
      if (text(f.key) && text(f.help) && !out.has(text(f.key))) out.set(text(f.key), text(f.help));
    }
  }
  return out;
}

/**
 * The fields creation never asks (ct3-3, ruled B 2026-11-03): the keys of the sheet layouts' fields that carry
 * `atCreation: false` (07, fieldTemplates), such as an affiliation that comes from play. Not on Who they are, not as a
 * step; they stay on the sheet with their ⓘ. The app keeps no list of its own. One exception: a list field whose list
 * has set levels (07 `atLevels`; `lists` given) is asked all the same, since the levels say when, and a character made at
 * a later level would lose its picks without a word (#2608).
 */
export function notAskedAtCreation(entries: readonly { kind: string; data: Record<string, unknown> }[], lists: readonly TraitList[] = []): Set<string> {
  const out = new Set<string>();
  for (const e of entries.filter((x) => x.kind === 'fieldTemplate')) {
    for (const f of (Array.isArray(e.data.fields) ? e.data.fields : []).filter(isRecord)) {
      // Both forms of the key (layoutKeys): a campaign's "Use this sheet layout" field holds it in lower case.
      if (text(f.key) && f.atCreation === false && !(text(f.type).toLowerCase() === 'list' && listById(lists, text(f.from))?.levels)) for (const k of layoutKeys(text(f.key))) out.add(k);
    }
  }
  return out;
}

/**
 * Whether Who they are leaves a field out because a trait list owns it (ct3-4b): a list field fed by one of the
 * setting's lists, or one whose layout `from` is a per-race pattern. Its step asks it when the character takes the
 * list; a character the list leaves out (`excludeRaces`, an option off) is never asked it at all.
 */
export function ownedByTraitList(field: FieldDefinition, lists: readonly TraitList[], layout: ReadonlyMap<string, LayoutHint>): boolean {
  const pattern = layout.get(field.key)?.from ?? '';
  if (pattern.includes('{race}')) {
    const [before, after] = pattern.split('{race}', 2) as [string, string];
    return lists.some((l) => l.id.length > before.length + after.length && l.id.startsWith(before) && l.id.endsWith(after));
  }
  return field.type === 'list' && !!field.from && !!listById(lists, field.from);
}

/**
 * The sheet fields a trait list owns that this character never takes (sr-6, ct3-4b): the list leaves out their race
 * (`excludeRaces`), or the list's or the field's option is off. A per-race field (`from` "fen-omens-{race}") whose
 * race has no list is left out too, unless something was written in it. Their values stay saved, as of-9's do.
 */
export function fieldsListLeavesOut(
  fieldDefs: readonly FieldDefinition[],
  lists: readonly TraitList[],
  layout: ReadonlyMap<string, LayoutHint>,
  who: { raceRef: RaceIds; values: Readonly<Record<string, unknown>> },
  choices: Readonly<Record<string, string>>,
): Set<string> {
  const out = new Set<string>();
  for (const field of fieldDefs) {
    if (!ownedByTraitList(field, lists, layout)) continue;
    const hint = layout.get(field.key);
    const pattern = hint?.from.includes('{race}') ? hint.from : '';
    if (pattern && raceIdsOf(who.raceRef).length === 0) continue;
    const list = listFor(lists, pattern || (field.from ?? ''), who.raceRef);
    const value = who.values[field.key];
    const empty = value === undefined || value === null || value === '';
    if (!list) {
      if (pattern && empty) out.add(field.key);
      continue;
    }
    const optionOff = !optionSpecOn(hint?.option ?? '', choices) || !optionSpecOn(list.option, choices);
    if (optionOff || leavesOut(list, who.raceRef)) out.add(field.key);
  }
  return out;
}

/** "secondary-skills=on", "moon-signs:on", "moon-signs": on when the campaign chose that choice (no choice: `on`). */
export function optionSpecOn(spec: string, choices: Readonly<Record<string, string>>): boolean {
  return sharedSpecOn(spec, choices);
}

/** Who picks from a list with set levels (07 `atLevels`): every id the class goes by (`idsOfRef`), and the level. */
export interface TraitTaker {
  classIds: readonly string[];
  level: number;
}

/** A list with set levels as this character takes it: a pick for each level reached; undefined with none to make. */
function forTaker(list: TraitList, taker: TraitTaker): TraitList | undefined {
  if (!list.levels) return list;
  const { atLevels, forClasses } = list.levels;
  if (forClasses.length > 0 && !forClasses.some((id) => taker.classIds.includes(id))) return undefined;
  const picks = atLevels.filter((level) => level <= taker.level).length;
  return picks > 0 ? { ...list, rolls: picks } : undefined;
}

/**
 * The trait-list steps: one per list a visible sheet field points at (`from`), in the fields' order (the layout's,
 * which is the pack's). A field whose list the setting doesn't have makes no step (it's free text, as before).
 * With `context` (creation, m5b-0c slice 6, cr-17): a `{race}` in the field's `from` is the character's race; a list
 * or field whose option is off makes no step; nor does a list that leaves out the character's race.
 * With `taker` (creation and its To finish card, #2102): a list with set levels (07 `atLevels`, ZS-F5) asks for one pick
 * for each listed level the character has reached; it makes no step below its first level, or for a class it does not
 * name. Left out (the sheet's readings of what was picked), such a list reads as any other.
 */
export function traitSteps(
  fieldDefs: readonly FieldDefinition[],
  lists: readonly TraitList[],
  context: { layout?: ReadonlyMap<string, LayoutHint>; raceId?: RaceIds; choices?: Readonly<Record<string, string>>; taker?: TraitTaker } = {},
): TraitStep[] {
  const steps: TraitStep[] = [];
  const choices = context.choices ?? null;
  for (const field of fieldDefs) {
    if (field.hidden) continue;
    const hint = context.layout?.get(field.key);
    const pattern = hint?.from.includes('{race}') ? hint.from : '';
    const wanted = pattern || (field.type === 'list' ? (field.from ?? '') : '');
    if (!wanted) continue;
    // A per-race list's field is kept as text by the campaign (the pattern isn't a list id): it keeps the name.
    if (pattern && field.type !== 'list' && field.type !== 'text' && field.type !== 'longtext') continue;
    const found = listFor(lists, wanted, context.raceId);
    const list = found && context.taker ? forTaker(found, context.taker) : found;
    if (!list || steps.some((s) => s.id === list.id)) continue;
    if (choices && (!optionSpecOn(hint?.option ?? '', choices) || !optionSpecOn(list.option, choices))) continue;
    if (leavesOut(list, context.raceId)) continue;
    steps.push({ id: list.id, list, field, keeps: field.type === 'list' && listById(lists, field.from ?? '') === found ? 'id' : 'name' });
  }
  return steps;
}

/** The die as the table says it: "d12" is "1d12"; "2d6" stays. */
export function dieWords(die: string): string {
  return /^d\d+$/i.test(die.trim()) ? `1${die.trim().toLowerCase()}` : die.trim();
}

/** Whether words already name the die ("Roll 1d12 …", "a d12"): then the app adds no roll line of its own. */
function namesDie(words: string, die: string): boolean {
  const sides = /d(\d+)$/i.exec(die.trim())?.[1];
  return !!sides && new RegExp(`(^|[^a-z0-9])[0-9]*d${sides}(?![0-9])`, 'i').test(words);
}

/**
 * cr-17, ct-9; Design on #570 (2026-11-09): "Roll 1d12 at the table, then tap the row, or pick one." with the list's own
 * die; null for a list that is picked.
 */
export function traitPickLine(list: TraitList): string | null {
  return list.die ? `Roll ${dieWords(list.die)} at the table, then tap the row, or pick one.` : null;
}

/**
 * The step's line and its Roll row (ct-9; retest 4 S1: every roll in its Roll row with the die's glyph, never in the
 * line; Design on #570: a list's line is its own, never another list's or the step's). The line is the list's notes;
 * with a die the Roll row names it: the notes when they name the die themselves (then no line besides), else the
 * app's roll line. A list with no notes has no line of its own beyond its Roll row; one with no die and no notes reads
 * "Pick one.".
 */
export function traitLines(list: TraitList): { why: string; roll: string | null } {
  if (!list.die) return { why: list.notes || 'Pick one.', roll: null };
  if (list.notes && namesDie(list.notes, list.die)) return { why: '', roll: list.notes };
  return { why: list.notes, roll: traitPickLine(list) };
}

/**
 * Help me choose on a trait-list step, keyed by the step and its list (retest 4 T5, 2026-11-09; ct3-8): the list's own
 * help (07 `traitLists[].help`), else the app's generic trait-list help naming the list. The step's
 * `creationGuide.traits.help` no longer stands in: it spoke of one list (a base setting's secondary skills) and showed
 * on every other list's step (an overlay's bloodline).
 */
export function traitHelp(list: TraitList): string {
  return list.help.trim() || genericTraitHelp(list);
}

/** The app's own words for a trait list without help: about this list, so no two steps share them. */
export function genericTraitHelp(list: TraitList): string {
  const name = list.name.trim() || 'This list';
  const how = list.die ? `roll ${dieWords(list.die)} at the table and tap what you rolled, or pick one if your group agrees` : 'pick the one that fits your character';
  const unsure = list.die ? 'roll and take what comes' : 'pick the one you would most like to play';
  return `${name}: ${how}. Tap a name to read what it gives before you choose. If you're unsure, ${unsure}, or ask your GM.`;
}

/**
 * One power of an entry's Powers list (mg-12; finding 6 of creation-entry-format sitting A, 2026-12-06): its name, the
 * list item's bold lead-in; its uses in words closed by a full stop (the sheet's `usesWords`, "1 use a day.", ruled
 * 2026-12-06 on MG4), '' without uses; the spell it casts, by id, for the step's link.
 */
export interface TraitPowerLine {
  name: string;
  effect: string;
  spellId?: string;
}

/** A heading of a trait entry's pop-up; the Powers heading is a list, its powers in `bullets` (its `text` is empty). */
export interface TraitHeading {
  label: string;
  text: string;
  bullets?: TraitPowerLine[];
}

/** The powers an entry grants (07 `entries[].abilities`, G-213), one list item each, in the pack's order (mg-12). */
const powerLines = (entry: TraitEntry): TraitPowerLine[] =>
  (entry.abilities ?? []).map((a) => {
    const uses = a.uses ? usesWords(a.uses.count, a.uses.per) : '';
    return { name: a.name, effect: uses ? `${uses}.` : '', ...(a.spellId ? { spellId: a.spellId } : {}) };
  });

/**
 * The entry pop-up's headings: the roll range, the full notes, the powers it grants as one list (mg-12: listed even
 * where the notes say them, for their uses and the spell they cast; finding 6: in the Advantages' style), the gear it
 * grants (by the setting's item names), and the spell it rolls, in `spellWord` (the roll's own word for one spell,
 * lv-1: "glimmer"), else the fallback words. No "In short" (cef-4): the blurb is the row's line, and the entry gives only
 * what the row does not.
 */
export function traitHeadings(list: TraitList, entry: TraitEntry, itemName: (itemId: string) => string | undefined, spellWord?: string): TraitHeading[] {
  const range = list.die ? traitRange(entry) : '';
  const gear = entry.items.map((i) => gearWords(i, itemName)).join(', ');
  const powers = powerLines(entry);
  return [
    ...(range ? [{ label: 'Roll', text: `${range} on ${list.die}` }] : []),
    ...(entry.notes ? [{ label: 'Rules', text: entry.notes }] : []),
    ...(powers.length > 0 ? [{ label: 'Powers', text: '', bullets: powers }] : []),
    ...(gear ? [{ label: 'Starts with', text: `${gear}, added to your pack when picked` }] : []),
    ...((entry.money ?? 0) > 0 ? [{ label: 'Money', text: `Adds ${entry.money} to your starting money` }] : entry.moneyDice ? [{ label: 'Money', text: `Roll ${entry.moneyDice} at the table: your GM adds it to your starting money` }] : []),
    ...(entry.spellRoll ? [{ label: 'Spell', text: `One ${spellWord ?? levelWord(null, entry.spellRoll.level, 'aSpell')}, rolled at the table when you pick it` }] : []),
  ];
}

/** A pick on a trait-list step: an entry of the list, with its second choice (G-207), or a typed Other… with its note. */
export type TraitPick = { entryId: string; choice?: string } | { other: string; note: string };

/** Words with a pick's second choice after them in brackets, "Bane (bog lurkers)"; as they are without one. */
const withChoice = (words: string, choice: string | undefined): string => (choice?.trim() ? `${words} (${choice.trim()})` : words);

/**
 * What a pick keeps in the field: the entry's id (a list field) or its name, each with its second choice in brackets
 * after it ("bane (bog lurkers)", #2107); a typed Other… keeps "Name — note".
 */
export function traitValue(step: TraitStep, pick: TraitPick): string {
  if ('entryId' in pick) return withChoice(step.keeps === 'id' ? pick.entryId : (step.list.entries.find((e) => e.id === pick.entryId)?.name ?? pick.entryId), pick.choice);
  return pick.note ? `${pick.other} — ${pick.note}` : pick.other;
}

/**
 * The entry a saved value names with its second choice in brackets after it ("bane (bog lurkers)", #2107), or null. By
 * the entry's id, also when the pack no longer asks the choice; by its name only when it does, so a typed Other…
 * "Heron (grey)" stays one. The longest name wins, and a choice holds no semicolon: that joins two picks.
 */
function entryWithChoice(list: TraitList, value: string): { entry: TraitEntry; choice: string } | null {
  if (!value.endsWith(')')) return null;
  const starts = (words: string) => value.toLowerCase().startsWith(`${words.toLowerCase()} (`);
  const found = list.entries
    .flatMap((entry) => (value.startsWith(`${entry.id} (`) ? [{ entry, at: entry.id.length }] : entry.choose && starts(entry.name) ? [{ entry, at: entry.name.length }] : []))
    .sort((a, b) => b.at - a.at)[0];
  const choice = found ? value.slice(found.at + 2, -1).trim() : '';
  return found && choice && !choice.includes(';') ? { entry: found.entry, choice } : null;
}

/** The list's entry that words name, by its id or its name, with its second choice; null for any other words. */
function entryPickOf(list: TraitList, value: string): { entryId: string; choice?: string } | null {
  const entry = list.entries.find((e) => e.id === value || e.name.toLowerCase() === value.toLowerCase());
  if (entry) return { entryId: entry.id };
  const chosen = entryWithChoice(list, value);
  return chosen && { entryId: chosen.entry.id, choice: chosen.choice };
}

/** The pick a saved value holds (Back, the To finish card): an entry by id or by name, else a typed Other…. */
export function traitPickOf(step: TraitStep, saved: unknown): TraitPick | null {
  if (typeof saved !== 'string' || !saved.trim()) return null;
  const value = saved.trim();
  const entry = entryPickOf(step.list, value);
  if (entry) return entry;
  const [other, ...note] = value.split(' — ');
  return { other: other!.trim(), note: note.join(' — ').trim() };
}

/**
 * How a list rolled more than once keeps its picks in the field (pf-16): each pick's words (as `traitValue`), joined
 * by "; ". The field stays text, so nothing about its type changes and a pick saved before reads as one.
 */
export const TRAIT_PICKS_JOIN = '; ';

/** What N picks keep in the field: each pick's words, joined (one pick: as before). */
export function traitValues(step: TraitStep, picks: readonly TraitPick[]): string {
  return picks.map((p) => traitValue(step, p)).join(TRAIT_PICKS_JOIN);
}

/**
 * Whether the field may hold more than one pick: a list rolled more than once, one with set levels, whose count grows,
 * or one with a row that asks for two (#2571).
 */
export const holdsSeveral = (list: TraitList): boolean => list.rolls > 1 || !!list.levels || list.entries.some((e) => e.again);

/**
 * The picks a saved value holds (pf-16): one pick, or several joined by "; " (a list rolled more often, or a list rolled
 * once with a later level's pick after it, #1352). A value that is one entry as a whole (an id, or a name with "; " in
 * it) is one pick, so a single pick saved before still reads as one. On a list rolled once a typed Other… may hold "; "
 * (it is kept as typed), so there the value is split only when one of its parts is an entry of the list.
 */
export function traitPicksOf(step: TraitStep, saved: unknown): TraitPick[] {
  const whole = traitPickOf(step, saved);
  if (!whole) return [];
  if ('entryId' in whole) return [whole];
  const parts = (saved as string).split(TRAIT_PICKS_JOIN).flatMap((part) => {
    const pick = traitPickOf(step, part);
    return pick ? [pick] : [];
  });
  return holdsSeveral(step.list) || parts.some((p) => 'entryId' in p) ? parts : [whole];
}

/**
 * Whether a list put off has nothing left to pick, so To finish leaves it out (#2102). Only for a list with set levels:
 * it gives this character no pick (no step), or every pick is made (a level-up makes one too) and none of those picked
 * rolls a spell or lacks its second choice (#2107), which the card would still ask for.
 */
export function nothingLeftToPick(id: string, lists: readonly TraitList[], steps: readonly TraitStep[], values: Readonly<Record<string, unknown>>): boolean {
  const step = steps.find((s) => s.id === id);
  const picks = step ? traitPicksOf(step, values[step.field.key]) : [];
  // A list with no set levels asks for its picks all the same, but for one whose talents are all switched off (sot-8).
  if (!lists.some((l) => l.id === id && l.levels) && !(step && leftToTake(step.list, picks) === 0)) return false;
  if (!step) return true;
  const { list, made } = rolledAgain(step.list, picks);
  return picksOwed(list, made) === 0 && !picks.some((p) => choiceMissing(step.list, p)) && !picks.some((p) => 'entryId' in p && step.list.entries.some((e) => e.id === p.entryId && e.spellRoll));
}

/**
 * The lists with set levels the character still owes a pick, however it came to its level (made there, raised by hand,
 * its field new to the campaign): `count` picks to make; 0 when all are made and one lacks its second choice (07
 * `choose`). `steps` read with the character as taker (`traitSteps`).
 */
export function traitPicksDue(steps: readonly TraitStep[], values: Readonly<Record<string, unknown>>): { id: string; name: string; count: number }[] {
  return steps.flatMap((step) => {
    const { id, list, field } = step;
    if (!list.levels) return [];
    const picks = traitPicksOf(step, values[field.key]);
    // A row that asks for two rolls (#2571) counts as those two while they are put off.
    const asked = rolledAgain(list, picks);
    const count = picksOwed(asked.list, asked.made);
    return count > 0 || picks.some((p) => choiceMissing(list, p)) ? [{ id, name: list.name, count }] : [];
  });
}

/**
 * The lists with set levels that give this character a pick, whose field a sheet layout has and the campaign lacks: the
 * GM deleted it, or the campaign did not take it yet. `fields` are all the campaign's, hidden ones too: one the GM hid
 * is no missing field. `off`: the keys of the fields the setting leaves out for the character. A list no layout keeps is
 * the pack's fault, which nobody at the table can mend: `pack:check` says it.
 */
export function listsWithoutField(
  fields: readonly FieldDefinition[],
  lists: readonly TraitList[],
  context: { layout: ReadonlyMap<string, LayoutHint>; off?: ReadonlySet<string> | undefined; raceId?: RaceIds; choices: Readonly<Record<string, string>>; taker: TraitTaker },
): TraitList[] {
  const listOf = (from: string) => listFor(lists, from, context.raceId);
  const kept = new Set(fields.map((f) => listOf(context.layout.get(f.key)?.from || (f.from ?? ''))));
  const inLayout = new Set([...context.layout].flatMap(([key, hint]) => (context.off?.has(key) ? [] : [listOf(hint.from)])));
  return [...inLayout].filter((list) => list !== undefined && !kept.has(list) && !!list.levels && !!forTaker(list, context.taker) && optionSpecOn(list.option, context.choices) && !leavesOut(list, context.raceId)) as TraitList[];
}

/**
 * The lists with set levels that hold more picks than the character may have (#2102): the level was lowered after they
 * were made; a row that asks for two (#2571) may have given one more. `every` the steps read without a taker, `now` those for the character as it is.
 */
export function overPicked(every: readonly TraitStep[], now: readonly TraitStep[], values: Readonly<Record<string, unknown>>): TraitStep[] {
  const may = (list: TraitList | undefined) => (list ? list.rolls + (list.entries.some((e) => e.again) ? 1 : 0) : 0);
  return every.filter((s) => s.list.levels && traitPicksOf(s, values[s.field.key]).length > may(now.find((n) => n.id === s.id)?.list));
}

/** A creation record without what these lists' picks granted: gear, coins and the spell rolled (traitGear.ts keeps them; #2102). */
export function withoutTraitGrants(creation: Readonly<Record<string, unknown>>, ids: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...creation };
  for (const key of ['traitGear', 'traitMoney', 'traitSpells']) {
    const all = out[key];
    if (!isRecord(all)) continue;
    const left = Object.fromEntries(Object.entries(all).filter(([id]) => !ids.includes(id)));
    if (Object.keys(left).length > 0) out[key] = left;
    else delete out[key];
  }
  return out;
}

/**
 * The steps still to walk after a level changed on Who they are (#2102): `steps` as set before it, with the trait-list
 * steps ("trait:<id>") of `now`, the steps the level gives: one it no longer gives goes, a new one comes in at its place.
 * Any other step stays, also one with nothing left to ask (it says why, clo-17).
 */
export function withTraitStepsOf(now: readonly string[], steps: readonly string[]): string[] {
  const isTrait = (step: string) => step.startsWith('trait:');
  const out = steps.filter((s) => !isTrait(s) || now.includes(s));
  now.forEach((step, at) => {
    if (!isTrait(step) || out.includes(step)) return;
    const next = now.slice(at + 1).find((s) => out.includes(s));
    out.splice(next === undefined ? out.length : out.indexOf(next), 0, step);
  });
  return out;
}

/** How many times each entry is picked (a list without `distinct` may take one twice). */
export const takesOf = (picks: readonly TraitPick[], entryId: string): number => picks.filter((p) => 'entryId' in p && p.entryId === entryId).length;

/**
 * The takes mark (the lead's rulings of 2026-11-13): an entry taken more than once on a list without `distinct` shows
 * one tick for each take on its Pick button, "Picked ✓✓", "Picked ✓✓✓"…, the shape of Weapon skills' "Specialised ✓✓";
 * no cap, never a number, and the name carries no count.
 */
export const takesLabel = (takes: number): string => `Picked ${takesTicks(takes)}`;

/** The ticks for `takes` takes, one a take and at least one: "✓", "✓✓", "✓✓✓"… (the button and the foot line). */
export const takesTicks = (takes: number): string => '✓'.repeat(Math.max(1, Math.floor(takes)));

/** What a screen reader hears after the name: "picked" (one take or fewer), "picked twice", "picked 3 times"… */
export const takesSpoken = (takes: number): string => (takes > 2 ? `picked ${takes} times` : takes === 2 ? 'picked twice' : 'picked');

/** The picks less one take of the entry (its last). */
export function withoutTake(picks: readonly TraitPick[], entryId: string): TraitPick[] {
  const at = picks.map((p) => ('entryId' in p ? p.entryId : '')).lastIndexOf(entryId);
  return at < 0 ? [...picks] : [...picks.slice(0, at), ...picks.slice(at + 1)];
}

/** "1 of 2 picked" (the app's group count words, firstSpells `groupCount`). */
const countWords = (picked: number, of: number) => `${picked} of ${of} picked`;

/** Whether a `distinct` list refuses the entry once it is taken: one marked `repeats` may be taken again (#2675). */
export const onceOnly = (list: TraitList, entryId: string): boolean => list.distinct && !list.entries.find((e) => e.id === entryId)?.repeats;

/**
 * How many more results the list can still give a character who has these picks: no limit, but where an optional rule
 * switches an entry off (#2817); then the entries still on, each once on a `distinct` list.
 */
export function leftToTake(list: TraitList, has: readonly TraitPick[]): number {
  if (!list.entries.some((e) => e.off)) return Infinity;
  const on = list.entries.filter((e) => !e.off && !e.again);
  return on.some((e) => !onceOnly(list, e.id)) ? Infinity : on.filter((e) => takesOf(has, e.id) === 0).length;
}

/** The picks still to make: those the list asks for, never more than it can still give (sot-8). `held`: an earlier level's. */
export const picksOwed = (list: TraitList, made: readonly TraitPick[], held: readonly TraitPick[] = []): number =>
  Math.max(0, Math.min(list.rolls - made.length, leftToTake(list, [...held, ...made])));

/** The picks less those an optional rule has switched off since (sot-6): creation asks for others in their place. */
export const picksStillOn = (list: TraitList, picks: readonly TraitPick[]): TraitPick[] => picks.filter((p) => !('entryId' in p && list.entries.find((e) => e.id === p.entryId)?.off));

/**
 * What holds a character not yet approved whose pick was switched off since (sot-6), as a patron no longer open does:
 * why, and what to do: for the player, or the GM's own `todo`. Null when every pick may still be made.
 */
export function offPickProblem(list: TraitList, picks: readonly TraitPick[], todo?: string): string | null {
  const still = picksStillOn(list, picks);
  const gone = picks.find((p) => !still.includes(p));
  const entry = gone && 'entryId' in gone ? list.entries.find((e) => e.id === gone.entryId) : undefined;
  return entry?.off ? `${offWhy(entry.off, entry.name)} ${todo ?? (picksOwed(list, still) > 0 ? 'Pick another.' : 'Take it off.')}` : null;
}

/**
 * A tap on an entry's ✓ (pf-16). Rolled once: picks it, or unpicks it (as before). Rolled N times: an entry not yet
 * picked is added while there's room ("2 of 2 picked: take one off to pick another." when not); one already picked is taken again
 * while there's room, unless the list is `distinct` ("Already yours: roll again." on a list with a die, "pick another."
 * without; the entry's pop-up unpicks it), and with no room left, the tap takes one take of it off. An entry `held` from
 * an earlier level counts as taken (#2675). One an optional rule switches off is refused, and a tap takes one off (#2817).
 */
export function tapTraitPick(list: TraitList, picks: readonly TraitPick[], entryId: string, held: readonly TraitPick[] = []): { picks: TraitPick[] } | { problem: string } {
  const taken = takesOf(picks, entryId);
  const entry = list.entries.find((e) => e.id === entryId);
  if (entry?.off) return taken > 0 ? { picks: withoutTake(picks, entryId) } : { problem: offWhy(entry.off, entry.name) };
  const again = { problem: `Already yours: ${list.die ? 'roll again' : 'pick another'}.` };
  if (taken === 0 && takesOf(held, entryId) > 0 && onceOnly(list, entryId)) return again;
  if (list.rolls <= 1) return { picks: taken > 0 ? [] : [{ entryId }] };
  const full = picks.length >= list.rolls;
  if (taken > 0 && full) return { picks: withoutTake(picks, entryId) };
  if (full) return { problem: `${countWords(picks.length, list.rolls)}: take one off to pick another.` };
  if (taken > 0 && onceOnly(list, entryId)) return again;
  return { picks: [...picks, { entryId }] };
}

/**
 * Other…: a typed entry joins the picks (rolled once: replaces the pick), unless the count is full or, on a `distinct`
 * list, it's already there or `held` from an earlier level. On a list rolled more than once a semicolon is refused in the
 * name or note: the field joins the picks with "; ", so one would read back as two picks. A list that knows what the character has (`yours`)
 * refuses those names, and a comma, which would read back as two.
 */
export function addTraitOther(list: TraitList, picks: readonly TraitPick[], other: string, note: string, held: readonly TraitPick[] = []): { picks: TraitPick[] } | { problem: string } {
  if (holdsSeveral(list) && `${other}${note}`.includes(';')) return { problem: "A name or note can't hold a semicolon on this list. Use a comma instead." };
  if (list.yours?.some((name) => name.trim().toLowerCase() === other.trim().toLowerCase())) return { problem: `${other.trim()} is already yours.` };
  if (list.yours && other.includes(',')) return { problem: "Add one at a time: a name can't hold a comma." };
  // Rolled once, a new pick replaces the one made: only what an earlier level gave counts.
  const mine = list.rolls <= 1 ? held : [...held, ...picks];
  // Read as the field will read it back: an entry's id, or its name with a choice, is that entry.
  const named = entryPickOf(list, other.trim());
  const closed = list.entries.find((e) => e.id === named?.entryId);
  if (closed?.off) return { problem: offWhy(closed.off, closed.name) };
  const same = (p: TraitPick) =>
    'other' in p ? list.distinct && p.other.toLowerCase() === other.toLowerCase() : p.entryId === named?.entryId && (onceOnly(list, p.entryId) || (!!named.choice && isChoice(p, named.choice)));
  if (mine.some(same)) return { problem: `${other} is already yours.` };
  if (list.rolls <= 1) return { picks: [{ other, note }] };
  if (picks.length >= list.rolls) return { problem: `${countWords(picks.length, list.rolls)}: take one off to pick another.` };
  return { picks: [...picks, { other, note }] };
}

const asksAgain = (list: TraitList, pick: TraitPick): boolean => 'entryId' in pick && !!list.entries.find((e) => e.id === pick.entryId)?.again;

/**
 * A list as the picks stand (#2571). A row that says to roll again ("Roll for two skills") is no result: tapped, it stays
 * among the picks while its rolls are made, and the list asks for two in its place. `made` are the results alone,
 * `asked` the rows. A list that holds more results than it asks for (two saved that way) asks for as many as it holds; a
 * `distinct` one never asks for more than it has.
 */
export function rolledAgain(list: TraitList, picks: readonly TraitPick[]): { list: TraitList; made: TraitPick[]; asked: TraitPick[] } {
  const asked = picks.filter((p) => asksAgain(list, p));
  const made = picks.filter((p) => !asksAgain(list, p));
  const results = list.entries.filter((e) => !e.again);
  if (results.length === list.entries.length) return { list, made, asked };
  const wanted = list.rolls + asked.length;
  const rolls = Math.max(list.distinct ? Math.min(wanted, Math.max(list.rolls, results.length)) : wanted, made.length);
  return { list: rolls === list.rolls ? list : { ...list, rolls }, made, asked };
}

/**
 * The picks as the step opens on them (#2571): two results made by the row that asks for two are saved without it, so it
 * is put back beside them; without it, one taken off would leave a list that asks for one.
 */
export function picksToOpen(list: TraitList, saved: readonly TraitPick[]): TraitPick[] {
  const row = list.entries.find((e) => e.again);
  return row && saved.length > list.rolls && !saved.some((p) => asksAgain(list, p)) ? [{ entryId: row.id }, ...saved] : [...saved];
}

/** What is saved of the picks: the results alone once all are made; until then the row that asks for them too. */
export function picksToKeep(list: TraitList, picks: readonly TraitPick[]): TraitPick[] {
  const { list: now, made } = rolledAgain(list, picks);
  return made.length >= now.rolls ? made : [...picks];
}

/**
 * A tap on a row that says to roll again: it asks for its rolls, or, tapped again, no longer does (the first results
 * stay). It takes the place of the one result of a list rolled once; on a list rolled more often it stands for one of
 * the rolls, so it needs room as any pick does.
 */
export function tapRollAgain(list: TraitList, picks: readonly TraitPick[], entryId: string): { picks: TraitPick[] } | { problem: string } {
  if (takesOf(picks, entryId) > 0) return { picks: withoutTake(picks, entryId).slice(0, list.rolls) };
  if (list.rolls <= 1) return { picks: [{ entryId }] };
  if (picks.length >= list.rolls) return { problem: `${countWords(picks.length, list.rolls)}: take one off to pick another.` };
  return { picks: [{ entryId }, ...picks] };
}

/** The group's count line (pf-16): "1 of 2 picked" on a list rolled more than once; null on one rolled once. */
export function traitCountLine(list: TraitList, picks: readonly TraitPick[]): string | null {
  return list.rolls > 1 ? countWords(picks.length, list.rolls) : null;
}

/** Next's check: what's still to pick ("Pick 1 more, or Decide later."), or null when it may go on. `held`: an earlier level's picks. */
export function traitPicksProblem(list: TraitList, picks: readonly TraitPick[], later: boolean, held: readonly TraitPick[] = []): string | null {
  const left = picksOwed(list, picks, held);
  if (left === 0) return null;
  if (list.rolls <= 1) return later ? 'Pick one, or Decide later.' : 'Pick one to go on.';
  return `Pick ${left} more${later ? ', or Decide later' : ' to go on'}.`;
}

/** A pick's name as the step shows it. */
export const traitPickName = (list: TraitList, pick: TraitPick): string => ('entryId' in pick ? (list.entries.find((e) => e.id === pick.entryId)?.name ?? pick.entryId) : pick.other);

/** A pick's name with its second choice, as the review and the sheet say it: "Bane (bog lurkers)" (#2107). */
export const traitPickWords = (list: TraitList, pick: TraitPick): string => withChoice(traitPickName(list, pick), 'entryId' in pick ? pick.choice : undefined);

/** The second choice a pick's entry asks, or undefined. */
const askedOf = (list: TraitList, pick: TraitPick): TraitChoose | undefined => ('entryId' in pick ? list.entries.find((e) => e.id === pick.entryId)?.choose : undefined);

/** Whether a pick's second choice is asked and not made yet (#2107). */
export const choiceMissing = (list: TraitList, pick: TraitPick): boolean => !!askedOf(list, pick) && !('entryId' in pick && pick.choice?.trim());

/** Whether Decide later keeps the picks made so far: several to make (pf-16), or one with a second choice (#2107). */
export const laterKeepsPicks = (list: TraitList, picks: readonly TraitPick[]): boolean => picks.length > 0 && (list.rolls > 1 || picks.some((p) => !!askedOf(list, p) || asksAgain(list, p)));

/** What a second choice is called inside a sentence: "kind of foe"; a label that starts with capitals stays ("NPC ally"). */
export const chooseWord = ({ label }: TraitChoose): string => (/^\p{Lu}\p{Lu}/u.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1));

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth', 'Ninth', 'Tenth'];

/** The label of one take's box: "Kind of foe", or "Second kind of foe" when the entry is taken more than once. */
export function chooseLabel(choose: TraitChoose, at: number, takes: number): string {
  if (takes < 2) return choose.label;
  return ORDINALS[at] ? `${ORDINALS[at]} ${chooseWord(choose)}` : `${choose.label} ${at + 1}`;
}

/** What the player does for a second choice: "Type the kind of foe", or "Pick the weapon type" from rows. */
export const chooseAsk = (choose: TraitChoose): string => `${choose.options ? 'Pick' : 'Type'} the ${chooseWord(choose)}`;

/** Whether a take's second choice is this row. */
export const isChoice = (pick: TraitPick, option: string): boolean => 'entryId' in pick && pick.choice?.trim().toLowerCase() === option.toLowerCase();

/**
 * A tap on a row of the second choice's list (#2107): picks it for the entry's one take, in place of an earlier one, or
 * for the first take without one of the rows (a choice the pack no longer lists has none); a tap on a picked row takes it off. Every take made: refused, saying why.
 */
export function tapChoice(picks: readonly TraitPick[], entryId: string, choose: TraitChoose, option: string): { picks: TraitPick[] } | { problem: string } {
  const takes = picks.flatMap((p, at) => ('entryId' in p && p.entryId === entryId ? [at] : []));
  const picked = takes.find((at) => isChoice(picks[at]!, option));
  if (picked !== undefined) return { picks: withChoiceAt(picks, picked, '') };
  const at = takes.length === 1 ? takes[0] : takes.find((t) => !choose.options?.some((o) => isChoice(picks[t]!, o)));
  return at === undefined ? { problem: `${countWords(takes.length, takes.length)}: take one off to pick another.` } : { picks: withChoiceAt(picks, at, option) };
}

/** The picks with the second choice of the pick at `at` typed anew. */
export const withChoiceAt = (picks: readonly TraitPick[], at: number, choice: string): TraitPick[] => picks.map((p, i) => (i === at && 'entryId' in p ? { entryId: p.entryId, ...(choice ? { choice } : {}) } : p));

/**
 * What is wrong with the picks' second choices (#2107), or null: a semicolon (it joins the picks in the field), one
 * the same entry has already, here or among those `held` from earlier levels; and, unless `later`, one still to type.
 */
export function traitChoicesProblem(list: TraitList, picks: readonly TraitPick[], { later = false, held = [] }: { later?: boolean; held?: readonly TraitPick[] } = {}): string | null {
  const key = (p: TraitPick) => ('entryId' in p && p.choice?.trim() ? `${p.entryId} ${p.choice.trim().toLowerCase()}` : '');
  const seen = new Set(held.map(key));
  for (const pick of picks) {
    const choose = askedOf(list, pick);
    if (!choose || !('entryId' in pick)) continue;
    const choice = pick.choice?.trim() ?? '';
    if (choice.includes(';')) return `${choose.label} can't hold a semicolon. Use a comma instead.`;
    if (choice && seen.has(key(pick))) return `You have ${choice} already.`;
    seen.add(key(pick));
  }
  const missing = later ? undefined : picks.find((p) => choiceMissing(list, p));
  return missing ? `${chooseAsk(askedOf(list, missing)!)} for ${traitPickName(list, missing)}.` : null;
}

/**
 * The step's foot line (the lead's ruling of 2026-11-13): each picked entry once, in the order first picked, with how
 * many times it was taken, so the line can show its ticks as its row does ("Heron ✓✓, Frog in frost picked"). A typed
 * entry is its own; the review and the sheet keep one line per pick.
 */
export function traitPicksOnce(list: TraitList, picks: readonly TraitPick[]): { name: string; takes: number }[] {
  const out: { key: string; name: string; takes: number }[] = [];
  picks.forEach((p, at) => {
    const key = 'entryId' in p ? `entry:${p.entryId}` : `other:${at}`;
    const seen = out.find((o) => o.key === key);
    if (seen) seen.takes += 1;
    else out.push({ key, name: traitPickName(list, p), takes: 1 });
  });
  return out.map(({ name, takes }) => ({ name, takes }));
}

/**
 * The gear and coins N picks grant together (pf-16): the picked entries' `items` and `money` in one, so the existing
 * grant fills them as one pick's; null when no entry is picked. One pick: its entry as it is.
 */
export function pickedGearEntry(list: TraitList, picks: readonly TraitPick[]): TraitEntry | null {
  const entries = picks.flatMap((p) => ('entryId' in p ? list.entries.filter((e) => e.id === p.entryId) : []));
  if (entries.length <= 1) return entries[0] ?? null;
  const money = entries.reduce((sum, e) => sum + (e.money ?? 0), 0);
  return { ...entries[0]!, items: entries.flatMap((e) => e.items), ...(money > 0 ? { money } : {}) };
}

/** Whether the pack requires this step: `creation.require` naming "traits" (all of them) or the list's id. */
export function traitRequired(required: ReadonlySet<string>, listId: string): boolean {
  return required.has('traits') || required.has(listId);
}

/** The words for a saved trait value (the entry's name, with its second choice); null when the setting has no such entry (shown as saved). */
export function traitLookup(lists: readonly TraitList[]): TraitLookup {
  return (field, value) => {
    const list = lists.find((l) => l.id === field.from);
    const nameOf = (part: string) => {
      const exact = list?.entries.find((e) => e.id === part)?.name;
      const chosen = exact || !list ? null : entryWithChoice(list, part);
      return chosen ? withChoice(chosen.entry.name, chosen.choice) : exact;
    };
    const one = nameOf(value);
    if (one || !list || !value.includes(TRAIT_PICKS_JOIN)) return one ?? null;
    // N picks (pf-16; a later level's pick after the first, #1352): each by its name, "Eel catcher, Reed cutter". On a
    // list rolled once, only when a part is an entry (a typed Other… there may hold "; ", `traitPicksOf`).
    const parts = value.split(TRAIT_PICKS_JOIN).map((part) => ({ part, name: nameOf(part) }));
    if (!holdsSeveral(list) && !parts.some((p) => p.name)) return null;
    return parts.map((p) => p.name ?? p.part).join(', ');
  };
}

/** A picked entry's power (G-213), with where it comes from: the list and the entry. */
export interface PickedTraitAbility extends TraitAbility {
  list: TraitList;
  entry: TraitEntry;
}

/** A picked trait-list entry, with its list (pp-14). */
export interface PickedTraitEntry {
  list: TraitList;
  entry: TraitEntry;
}

/**
 * The trait-list entries the character picked or rolled (pp-14), in the steps' order, each entry once even when a
 * list rolled more than once took it twice (as its powers are read, `pickedTraitAbilities`); a typed one-off ("other")
 * is no entry and counts nothing.
 */
export function pickedTraitEntries(steps: readonly TraitStep[], values: Readonly<Record<string, unknown>>): PickedTraitEntry[] {
  return steps.flatMap((step) => {
    const ids = [...new Set(traitPicksOf(step, values[step.field.key]).flatMap((p) => ('entryId' in p ? [p.entryId] : [])))];
    return ids.flatMap((id) => {
      const entry = step.list.entries.find((e) => e.id === id && !e.again);
      return entry ? [{ list: step.list, entry }] : [];
    });
  });
}

/**
 * The powers of the trait-list entries the character picked or rolled (G-213; retest 4 T9), in the steps' order: each
 * step's field holds the entry's id or name. A power with uses whose name a class or race power with uses already has
 * stays with the class or race (`taken`, their names), so it never shows twice.
 */
export function pickedTraitAbilities(steps: readonly TraitStep[], values: Readonly<Record<string, unknown>>, taken: ReadonlySet<string> = new Set()): PickedTraitAbility[] {
  // Every pick's powers (pf-16), each entry once.
  return pickedTraitEntries(steps, values).flatMap(({ list, entry }) => (entry.abilities ?? []).filter((a) => !(a.uses && taken.has(a.name))).map((a) => ({ ...a, list, entry })));
}
