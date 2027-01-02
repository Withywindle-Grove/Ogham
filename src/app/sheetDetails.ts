// What a character's Edit changes at once, a row a thing, for both of its screens: today's form (SheetEdit) and the new
// Player tab's open book (playerPage/EditBook, #1845). Each row says the part of the book that holds it, the figure the
// sheet shows now, and the change (character.edit) a new value makes. The scores and Max HP are not here (sheetScores.ts).
import { ALIGNMENT_KEY } from '../core/alignments.ts';
import type { SheetCharacter } from '../core/characterSheet.ts';
import type { CharacterChanges } from '../modules/characters/commands.ts';
import { fieldInputsFrom, readFieldInput, shortLabel, type FieldDefinition } from '../modules/characters/fields.ts';
import { detailLines, detailsOf, growthsTyped, PHYSICAL, type CharacterDetails, type KindredTables, type PhysicalKey } from '../modules/characters/kindredTables.ts';
import { handEditMarks, movementOf } from '../modules/characters/movement.ts';
import { acShown, combatFieldKeys, combatFields, everySkill, savesOf, skillsOf, type WornGear } from '../modules/characters/play.ts';
import { attackFigures } from '../modules/characters/sheetCombat.ts';
import { targetFigure } from '../modules/characters/skillOdds.ts';
import { isTypedOverFill, type TypedFigures } from '../modules/characters/typedFigures.ts';
import { traitListsOf, traitLookup } from '../modules/characters/traitLists.ts';
import { showFilled } from '../modules/library/fills.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { acStyleOf, attackStyleOption, characterFigures, titleOf, type CharacterFigures } from './fromSetting.ts';
import { savedFigure, saveReaders, settingSaveFigure } from './saveFigures.ts';
import { scoresOf } from './sheetScores.ts';

/** The parts of the open book that these rows fill. */
export type DetailPart = 'Figures' | 'Name' | 'Looks' | 'Outlook' | 'Languages' | 'Background' | 'Backstory';

export type DetailRow = {
  key: string;
  label: string;
  part: DetailPart;
  /** What the sheet shows for it now ('' for nothing). */
  value: string;
  /** What its box holds: the value typed, never one worked out. */
  typed: string | boolean;
  kind: 'name' | 'detail' | 'physical' | 'growth' | 'field' | 'backstory';
  id: string;
  field?: FieldDefinition;
  /** A number field's figure by the setting's rules alone; null with none. */
  given?: number | null;
  /** That figure, or one typed over it, in the sheet's words ("2-in-6"). */
  words?: (figure: number) => string;
  /** A skill's figure without its die ("5+"), for the narrow place between − and +. */
  brief?: (figure: number) => string;
};

/** What the sheet has read beside the character, for the figures it works out (#1046, #1050). */
export type DetailReads = {
  character: SheetCharacter;
  fieldDefs: FieldDefinition[];
  setting: CampaignSetting | null;
  /** What the character wears, the AC set by hand and whether hidden bonuses count: the AC field shows the sheet's AC (#1046). */
  worn: readonly WornGear[] | null;
  acOverride: number | null;
  seesHidden: boolean;
  /** The speed the load leaves (loadSpeed): the movement fields show the sheet's Movement figures (#1050). */
  speedLoad: Parameters<typeof movementOf>[0]['load'];
};

/** The kindred as this character plays it, with its tables (`kindredOfCharacter`); null with none. */
type Played = { kindred: { name: string }; tables: KindredTables; physical: Parameters<typeof detailLines>[2] } | null;

const isPlainRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A field's saved value as words on its row. */
function shownField(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

/** A whole number as the sheet writes it ("12", "+2", "−1"), or null. */
export function wholeFigure(shown: string | null): number | null {
  const text = shown?.trim().replace('−', '-') ?? '';
  return /^[+-]?\d+$/.test(text) ? Number(text) : null;
}

/** The part that holds one of the setting's fields: what the rules fill and every number, the outlook, the languages, the rest. */
function partOf(field: FieldDefinition, combat: ReadonlySet<string>): DetailPart {
  if (field.key === ALIGNMENT_KEY) return 'Outlook';
  if (field.key.toLowerCase() === 'languages') return 'Languages';
  if (field.fill?.trim() || field.type === 'number' || combat.has(field.key)) return 'Figures';
  return 'Background';
}

/** The saves, the skills and the title as the sheet shows them: typed by hand where marked, else the setting's at this level (#1846). */
function markedFigures(setting: CampaignSetting | null, character: Pick<SheetCharacter, 'level' | 'fields' | 'creation'>, figures: CharacterFigures) {
  const skillFor = (code: string, filled = figures.filled, typed: TypedFigures = {}) => {
    const skills = setting ? skillsOf(filled, figures.klass, figures.skillTargets, setting.rulesSets, { race: figures.race, raceRef: figures.chanceRaceRef, bests: figures.bests, typed, traits: figures.skillTraits }) : [];
    // A class skill folded into another's row (Skill.hides) shows its own figure, not that row's.
    return everySkill(skills).find((s) => s.code === code);
  };
  const skillShown = (...of: Parameters<typeof skillFor>) => {
    const skill = skillFor(...of);
    return skill ? (targetFigure(skill.shown, skill.chance?.sides)?.words ?? skill.shown) : '';
  };
  const saves = setting ? savesOf(figures.filled, setting.rulesSets, figures.notes, figures.typed) : [];
  const readers = setting ? saveReaders(setting, character, figures) : null;
  const saveOf = (fill: string) => saves.find((s) => fill === `saves.${s.key}`);
  /** A save, a skill or the title as the sheet shows it, typed or not. */
  const overShown = (fill: string): string => {
    if (fill === 'title') return titleOf(figures);
    if (fill.startsWith('skills.')) return skillShown(fill.slice('skills.'.length), figures.filled, figures.typed);
    const save = saveOf(fill);
    return save ? savedFigure(save, readers?.working) : '';
  };
  return { skillFor, skillShown, saveOf, readers, overShown };
}

/** What a card's figures read of a character; its list and its sheet both have it. */
type CardCharacter = Pick<SheetCharacter, 'level' | 'fields' | 'creation' | 'classRef' | 'raceRef' | 'expertise' | 'editedFields'>;

/**
 * The fields' values for the character's card on Your characters, each as the sheet shows it: a save, a skill and the
 * title (#2801), and the figures of the class that creation saved (#2629), follow the level; what a person typed stays.
 */
export function cardValues(setting: CampaignSetting | null, character: CardCharacter, fieldDefs: readonly FieldDefinition[]): Record<string, unknown> {
  const figures = characterFigures(setting, character, fieldDefs);
  const values: Record<string, unknown> = { ...(isPlainRecord(character.fields) ? character.fields : {}) };
  for (const key of figures.byRules) values[key] = figures.values[key];
  const marked = fieldDefs.filter((f) => f.showOnCard && !f.hidden && isTypedOverFill(f.fill));
  if (marked.length === 0) return values;
  const { overShown } = markedFigures(setting, character, figures);
  for (const f of marked) {
    const shown = overShown(f.fill!.trim());
    if (shown) values[f.key] = shown;
  }
  return values;
}

/** The rows, in today's form's order: the name, the kindred's details, the setting's fields that aren't scores, the backstory. */
export function sheetDetailRows({ character, fieldDefs, setting, worn, acOverride, seesHidden, speedLoad }: DetailReads, played: Played, withHidden = false): DetailRow[] {
  const figures = characterFigures(setting, character, fieldDefs);
  const saved = isPlainRecord(character.fields) ? character.fields : {};
  const inputs = fieldInputsFrom(fieldDefs, character.fields);
  const scores = scoresOf(setting, fieldDefs, character.fields);
  const scoreFields = new Set(scores.shown.map((k) => scores.fieldOf(k)!.key));
  // A field fed by a trait list keeps the entry's id; its row says the entry's name.
  const lookup = traitLookup(traitListsOf(setting?.all ?? []));

  // The attack field's figure, worked out as the sheet's Attack tile works it out (#1050): typed, else the class's.
  const { ac: acField, attack: attackField } = combatFields(fieldDefs);
  const attackWith = (typed: unknown) =>
    setting
      ? attackFigures({
          filled: figures.filled,
          direction: figures.acDirectionStated,
          rulesSets: setting.rulesSets,
          chosenStyle: acStyleOf(setting),
          fieldLabel: attackField ? shortLabel(attackField.label) : null,
          typed: typeof typed === 'string' || typeof typed === 'number' ? String(typed) : null,
          shortName: (k) => figures.abilityName(k).short,
          klassName: figures.className,
          level: character.level,
          styleOption: attackStyleOption(setting),
        }).value
      : null;
  // The Movement and Skills sections' figures, read as the sheet reads them (#1050).
  const movementFields = fieldDefs.filter((f) => !f.hidden && /^movement(\.|$)/.test(f.fill?.trim() ?? ''));
  const movement = setting
    ? movementOf({
        rulesSets: setting.rulesSets,
        race: figures.race,
        raceName: figures.raceName,
        filled: figures.filled,
        load: speedLoad,
        fields: movementFields,
        typed: saved,
        edited: character.editedFields ?? [],
      })
    : null;
  // A movement row is shown only on the field it was built from (movementOf: the first shown field of each fill); any
  // other movement field (a second speed field, a hidden one) shows its own typed value.
  const rowKey = (fill: string) => (fill === 'movement' || fill === 'movement.speed' ? 'movement.speed' : fill);
  const movementShown = (fill: string, key: string) => {
    const builtFrom = movementFields.find((g) => rowKey(g.fill?.trim() ?? '') === rowKey(fill));
    const row = builtFrom?.key === key ? movement?.rows.find((r) => r.key === rowKey(fill)) : undefined;
    return row && row.value !== '—' ? row.value : shownField(saved[key]);
  };
  const { skillFor, skillShown, saveOf, readers, overShown } = markedFigures(setting, character, figures);
  // Creation stores what the rules filled for a save, a skill or the title: with no mark it is nobody's typing, and the
  // setting's figure stands (#1846), and so does the literacy of a class with one of its own (#2594), the attack and the hit dice (#2629). A hidden field's value is the GM's own.
  const followsRules = (f: FieldDefinition) => {
    const fill = f.fill?.trim() ?? '';
    if (figures.byRules.has(f.key)) return true;
    return !f.hidden && isTypedOverFill(fill) && figures.filled[fill] !== undefined && !(character.editedFields ?? []).includes(f.key);
  };
  const isAc = (f: FieldDefinition) => f.fill?.trim() === 'ac' || f.key === acField?.key;

  // A worked-out field's row shows the figure the sheet shows (#1046, #1050): the AC field (by key, label or fill, as
  // the sheet finds it) as the AC tile: set by hand, else the field's value, else worked out from what is worn. The
  // attack field as the Attack tile; a movement field as its Movement row (typed by hand only when marked, mv-2); a
  // save, a skill and the title as their tile, row and words (typed by hand only when marked, #1846). Any other field:
  // typed, else its filled figure.
  const shownOf = (f: FieldDefinition): string => {
    const fill = f.fill?.trim() ?? '';
    if (isAc(f)) return acShown(shownField(figures.values[f.key]) || null, figures.ac(worn, seesHidden), acOverride) ?? '';
    if (/^movement(\.|$)/.test(fill)) return movementShown(fill, f.key);
    const over = !f.hidden && isTypedOverFill(fill) ? overShown(fill) : '';
    if (over) return over;
    if (followsRules(f)) return f.key === attackField?.key ? (attackWith(null) ?? '') : shownField(figures.values[f.key]);
    const typed = (typeof saved[f.key] === 'string' ? lookup(f, saved[f.key] as string) : null) ?? shownField(saved[f.key]);
    if (typed) return typed;
    if (f.key === attackField?.key) return attackWith(saved[f.key]) ?? '';
    return shownField(figures.values[f.key]);
  };
  /** A number field's figure with nothing typed in it, and its words. */
  const givenOf = (f: FieldDefinition): Pick<DetailRow, 'given' | 'words' | 'brief'> => {
    const fill = f.fill?.trim() ?? '';
    if (f.type !== 'number' || /^movement(\.|$)/.test(fill)) return {};
    const raw = fill ? figures.filled[fill] : undefined;
    // A save's with its bonuses counted, as the sheet's small line says it (99-P35).
    const save = f.hidden || raw === undefined ? undefined : saveOf(fill);
    const filled = save ? settingSaveFigure(save, readers?.working) : raw === undefined || raw === null ? null : showFilled(raw);
    const shown = isAc(f) ? acShown(filled, figures.ac(worn, seesHidden)) : f.key === attackField?.key ? attackWith(null) : filled;
    const signed = shown?.trim().startsWith('+') ?? false;
    const code = fill.startsWith('skills.') ? fill.slice('skills.'.length) : null;
    return {
      given: wholeFigure(shown),
      words: (figure) => (code !== null ? skillShown(code, { ...figures.filled, [fill]: figure }) : '') || `${signed && figure >= 0 ? '+' : ''}${showFilled(figure)}`,
      ...(code !== null && !f.hidden ? { brief: (figure) => skillFor(code, { ...figures.filled, [fill]: figure })?.shown ?? showFilled(figure) } : {}),
    };
  };

  const details = detailsOf(character.fields);
  const growthId = played?.tables.growth?.id;
  const combat = combatFieldKeys(fieldDefs);
  return [
    { key: 'name', label: 'Name', part: 'Name', value: character.name, typed: character.name, kind: 'name', id: 'name' },
    ...(played
      ? detailLines(details, played.tables, played.physical, played.kindred.name, { keepAveraged: true }).map((l): DetailRow => {
          const kind = PHYSICAL.some((p) => p.key === l.key) ? 'physical' : l.key === growthId ? 'growth' : 'detail';
          const value = kind === 'physical' ? (details[l.key as PhysicalKey] ?? '') : l.value;
          return { key: `detail:${l.key}`, label: l.label, part: 'Looks', value, typed: value, kind, id: l.key };
        })
      : []),
    ...fieldDefs
      .filter((f) => !scoreFields.has(f.key) && (!f.hidden || withHidden))
      .map((f): DetailRow => ({ key: `field:${f.key}`, label: f.label, part: partOf(f, combat), value: shownOf(f), typed: followsRules(f) ? '' : (inputs[f.key] ?? ''), kind: 'field', id: f.key, field: f, ...givenOf(f) })),
    { key: 'backstory', label: 'Backstory', part: 'Backstory', value: character.backstory, typed: character.backstory, kind: 'backstory', id: 'backstory' },
  ];
}

/** Why a new value can't be saved, or null. */
export function detailRefusal(row: DetailRow, value: string | boolean): string | null {
  if (row.kind === 'name') return typeof value === 'string' && value.trim() ? null : 'Give your character a name.';
  const read = row.field ? readFieldInput(row.field, value) : {};
  return 'error' in read ? read.error : null;
}

/** One setting field's new value, the others left as they are (review on #567, B: a figure the GM changed meanwhile is never sent back). */
export function fieldChange(character: SheetCharacter, row: DetailRow, value: string | boolean): CharacterChanges {
  // A speed, a save, a skill, the title, the attack or the hit dice typed here is marked as typed by hand (mv-2, #1846, #2629). Saved unchanged, it keeps its mark as it was (an unmarked one
  // stays the rules' figure; review of PR 1052).
  const { save } = value === row.typed ? {} : handEditMarks(row.field?.fill, (character.editedFields ?? []).includes(row.id));
  return { field: { key: row.id, value, ...(save === undefined ? {} : { mark: save }) } };
}

/** The other rows' new values as one change: the name, the backstory and the kindred's details. */
export function wordsChange(character: SheetCharacter, edits: readonly { row: DetailRow; value: string }[]): CharacterChanges {
  const changes: CharacterChanges = {};
  const saved = detailsOf(character.fields);
  let details: CharacterDetails | null = null;
  for (const { row, value } of edits) {
    const text = value.trim();
    if (row.kind === 'name') changes.name = text;
    else if (row.kind === 'backstory') changes.backstory = text;
    else {
      details ??= { ...saved, tables: { ...saved.tables } };
      if (row.kind === 'detail') details.tables[row.id] = text;
      // The sheet reads the growths, in one line, from their own list.
      else if (row.kind === 'growth') details.growth = growthsTyped(text, saved.growth ?? []);
      else {
        details[row.id as PhysicalKey] = text;
        // Typed, it is no longer the average, which the sheet leaves out (FB-2).
        if (value !== row.typed) details.averaged = (details.averaged ?? []).filter((k) => k !== row.id);
      }
    }
  }
  return details ? { ...changes, details } : changes;
}
