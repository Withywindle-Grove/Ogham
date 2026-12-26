// Conditions for things (PKT3 of docs/specs/pack-tab.md, #1868; docs/07 "conditions" and G-52): a pack's condition with
// `appliesTo: "item"` is a state of a thing (bent, broken, made of bronze), offered for things and never for a character.
// Plain readers, no database. The commands that put one on a thing and take it off are markCondition.ts's (KM1, #1869),
// the screens PKT6's (#1877, #1878).

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const textOrNull = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const wholeOr = <T>(value: unknown, otherwise: T) => (typeof value === 'number' && Number.isInteger(value) ? value : otherwise);

/** What a condition does to its thing's figures. `halfDamage` rounds up; no damage goes under `minDamage`. */
export interface ThingEffects {
  attack: number;
  damage: number;
  ac: number;
  halfDamage: boolean;
  minDamage: number | null;
}

export interface ThingCondition {
  id: string;
  name: string;
  /** The rule's words (`notes`), when they are plain words. */
  note: string | null;
  /** The words of the button that takes it away; null: the app says "Repaired". */
  endsWith: string | null;
  /** The id of the condition that takes its place when it is marked again. */
  next: string | null;
  /** Null when it changes no figure. */
  effects: ThingEffects | null;
  /** The thing does not work while it is on: its sign is red. */
  stopsWorking: boolean;
  /** Its option is switched off: not offered, but a thing that has it keeps it. */
  off: boolean;
}

/** One condition's effects on a thing that has it, with the name a figure's lines give it. */
export interface NamedEffects extends ThingEffects {
  name: string;
}

/** Whether a condition's data says it is for things. Without `appliesTo` it is a character's, as before. */
export const isForThings = (data: Record<string, unknown>): boolean => data.appliesTo === 'item';

function effectsOf(value: unknown): ThingEffects | null {
  if (!isRecord(value)) return null;
  const minDamage = wholeOr(value.minDamage, null);
  const effects: ThingEffects = {
    attack: wholeOr(value.attack, 0),
    damage: wholeOr(value.damage, 0),
    ac: wholeOr(value.ac, 0),
    halfDamage: value.halfDamage === true,
    minDamage: minDamage !== null && minDamage >= 0 ? minDamage : null,
  };
  return effects.attack || effects.damage || effects.ac || effects.halfDamage || effects.minDamage !== null ? effects : null;
}

/** The setting's conditions for things, by name; one whose option is off is kept, marked `off`. One with no name is left out. */
export function thingConditionsOf(entries: readonly { kind: string; packEntryId: string; data: Record<string, unknown>; optionOff?: string }[]): ThingCondition[] {
  return entries
    .filter((e) => e.kind === 'condition' && isForThings(e.data))
    .flatMap(({ packEntryId, data, optionOff }): ThingCondition[] => {
      const name = textOrNull(data.name);
      if (!name) return [];
      return [
        {
          id: packEntryId,
          name,
          note: textOrNull(data.notes) ?? textOrNull(data.note),
          endsWith: textOrNull(data.endsWith),
          next: textOrNull(data.next),
          effects: effectsOf(data.effects),
          stopsWorking: data.stopsWorking === true,
          off: Boolean(optionOff),
        },
      ];
    })
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/**
 * What the list may offer (KM1, #1869): the conditions switched on, less any whose pack keeps part of it for the GM
 * (`gmOnly`), since whoever reads the thing reads its conditions. The database refuses the same ones
 * (private.thing_condition); a player's device never gets one (playerFacingEntry), so this leaves it out of the GM's list.
 */
export const offeredThingConditions = (entries: Parameters<typeof thingConditionsOf>[0]): ThingCondition[] =>
  thingConditionsOf(entries.filter(({ data: { gmOnly } }) => !gmOnly || (Array.isArray(gmOnly) && gmOnly.length === 0))).filter((c) => !c.off);

/**
 * A condition on a thing, as it is stored: one of the setting rules, by its id and the name it had then, or one a person
 * wrote. `id` is what ends it.
 */
export type ThingMark = { kind: 'pack'; id: string; name: string } | { kind: 'custom'; id: string; name: string; words: string };

/** The conditions stored on a line (`inventory_lines.conditions`); anything of another shape is left out. */
export function readThingMarks(value: unknown): ThingMark[] {
  return (Array.isArray(value) ? value : []).flatMap((mark: unknown): ThingMark[] => {
    if (!isRecord(mark) || typeof mark.id !== 'string' || typeof mark.name !== 'string') return [];
    const { id, name } = mark;
    return [mark.custom === true ? { kind: 'custom', id, name, words: typeof mark.words === 'string' ? mark.words : '' } : { kind: 'pack', id, name }];
  });
}

/**
 * What a thing's conditions do to its figures (PKT6, #1878), in the order they were put on. One switched off still counts
 * while it is on the thing. A person's own, one that changes no figure, and one whose pack was taken off do nothing.
 */
export const effectsOnThing = (marks: readonly ThingMark[] | undefined, conditions: readonly ThingCondition[]): NamedEffects[] =>
  (marks ?? []).flatMap((mark) => {
    const found = mark.kind === 'pack' ? conditions.find((c) => c.id === mark.id) : undefined;
    return found?.effects ? [{ name: found.name, ...found.effects }] : [];
  });
