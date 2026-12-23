// Conditions for things (PKT3 of docs/specs/pack-tab.md, #1868; docs/07 "conditions" and G-52): a pack's condition with
// `appliesTo: "item"` is a state of a thing (bent, broken, made of bronze), offered for things and never for a character.
// Plain readers, no database. What is stored on a thing is PKT1's (#1869), the screens PKT6's (#1877, #1878).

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
