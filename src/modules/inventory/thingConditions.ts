// Conditions for things (PKT3 of docs/specs/pack-tab.md, #1868; docs/07 "conditions" and G-52): a pack's condition with
// `appliesTo: "item"` is a state of a thing (bent, broken, made of bronze), offered for things and never for a character.
// Plain readers, no database. The commands that put one on a thing and take it off are markCondition.ts's (KM1, #1869),
// the screens PKT6's (#1877, #1878).

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const textOrNull = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const wholeOr = <T>(value: unknown, otherwise: T) => (typeof value === 'number' && Number.isInteger(value) ? value : otherwise);

export const CONDITION_NAME_MAX = 60;
export const CONDITION_WORDS_MAX = 500;
/** The most conditions one thing has. */
export const CONDITIONS_MAX = 20;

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
 * What a modifier that a person wrote does (#2229): whole numbers added to the rolls, the armour class (a plus is better
 * for the wearer, whatever way the setting counts) and the weight (in the mode's unit, for as many as the weight is for),
 * and `value`, how many times the value.
 */
export interface OwnEffects {
  attack: number;
  damage: number;
  ac: number;
  weight: number;
  value: number;
}

export const NO_OWN_EFFECTS: OwnEffects = { attack: 0, damage: 0, ac: 0, weight: 0, value: 1 };

/** The least and the most of each (the database holds the same: private.own_effects). */
export const OWN_EFFECT_LIMITS: Record<keyof OwnEffects, { min: number; max: number }> = {
  attack: { min: -99, max: 99 },
  damage: { min: -99, max: 99 },
  ac: { min: -99, max: 99 },
  weight: { min: -9999, max: 9999 },
  value: { min: 1, max: 100 },
};
export const OWN_EFFECT_KEYS = ['attack', 'damage', 'ac', 'weight', 'value'] as const;

/** The effects as stored: only those that change something; null for none. */
export function storedEffects(effects: OwnEffects): Partial<OwnEffects> | null {
  const kept = OWN_EFFECT_KEYS.filter((key) => effects[key] !== NO_OWN_EFFECTS[key]).map((key) => [key, effects[key]] as const);
  return kept.length > 0 ? Object.fromEntries(kept) : null;
}

/** The effects of a stored modifier; one that is no whole number within its limits does nothing. */
export function readOwnEffects(value: unknown): OwnEffects | null {
  if (!isRecord(value)) return null;
  const effects = { ...NO_OWN_EFFECTS };
  for (const key of OWN_EFFECT_KEYS) {
    const read = wholeOr(value[key], NO_OWN_EFFECTS[key]);
    if (read >= OWN_EFFECT_LIMITS[key].min && read <= OWN_EFFECT_LIMITS[key].max) effects[key] = read;
  }
  return storedEffects(effects) ? effects : null;
}

/**
 * A condition on a thing, as it is stored: one of the setting rules, by its id and the name it had then, or one a person
 * wrote, with what it does where that person gave it effects (#2229). `id` is what ends it.
 */
export type ThingMark = { kind: 'pack'; id: string; name: string } | { kind: 'custom'; id: string; name: string; words: string; effects?: OwnEffects };

/** The conditions stored on a line (`inventory_lines.conditions`); anything of another shape is left out. */
export function readThingMarks(value: unknown): ThingMark[] {
  return (Array.isArray(value) ? value : []).flatMap((mark: unknown): ThingMark[] => {
    if (!isRecord(mark) || typeof mark.id !== 'string' || typeof mark.name !== 'string') return [];
    const { id, name } = mark;
    if (mark.custom !== true) return [{ kind: 'pack', id, name }];
    const effects = readOwnEffects(mark.effects);
    return [{ kind: 'custom', id, name, words: typeof mark.words === 'string' ? mark.words : '', ...(effects ? { effects } : {}) }];
  });
}

/**
 * The modifiers an item's data brings to a new line (#2229), read as the conditions the line will have: for what is counted
 * before the line is there. A line itself never holds `modifiers`: the database moves them (private.guard_conditions).
 */
export const arrivingMarks = (data: Record<string, unknown>): ThingMark[] =>
  readThingMarks((Array.isArray(data.modifiers) ? data.modifiers : []).map((m: unknown) => (isRecord(m) ? { id: '', ...m } : m)));

/**
 * What a thing's conditions do to its rolls and its armour class (PKT6, #1878), in the order they were put on. One switched
 * off still counts while it is on the thing. A person's own counts by the effects it was given (#2229). One that changes no
 * figure, and one whose pack was taken off, do nothing. What they do to the weight and the value: `weighed`, `valueFactor`.
 */
export const effectsOnThing = (marks: readonly ThingMark[] | undefined, conditions: readonly ThingCondition[]): NamedEffects[] =>
  (marks ?? []).flatMap((mark): NamedEffects[] => {
    if (mark.kind === 'custom') {
      const { attack = 0, damage = 0, ac = 0 } = mark.effects ?? {};
      return attack || damage || ac ? [{ name: mark.name, attack, damage, ac, halfDamage: false, minDamage: null }] : [];
    }
    const found = conditions.find((c) => c.id === mark.id);
    return found?.effects ? [{ name: found.name, ...found.effects }] : [];
  });

const ownEffects = (marks: readonly ThingMark[] | undefined) => (marks ?? []).flatMap((m) => (m.kind === 'custom' && m.effects ? [{ name: m.name, ...m.effects }] : []));

/**
 * A thing's weight and slots with its modifiers' weight added, never under 0 (#2229; the database's load adds the same,
 * private.load_lines_by_fill). A thing with no weight of its own keeps none unless a modifier makes it heavier. The line
 * itself keeps its own weight: the GM's Edit and the homebrew read that.
 */
export function weighed<T extends { weightCoin: number | null; slots: number | null; conditions?: readonly ThingMark[] | undefined }>(line: T): Pick<T, 'weightCoin' | 'slots'> {
  const adds = ownEffects(line.conditions).reduce((sum, e) => sum + e.weight, 0);
  const of = (own: number | null) => (adds === 0 || (own === null && adds < 0) ? own : Math.max(0, (own ?? 0) + adds));
  return { weightCoin: of(line.weightCoin), slots: of(line.slots) };
}

/** How many times its value a thing is worth: its modifiers' factors together (#2229); 1 for none. */
export const valueFactor = (marks: readonly ThingMark[] | undefined): number => ownEffects(marks).reduce((times, e) => times * e.value, 1);

/** The lines of a weight or a value: each modifier that changes it, by its name ("Tide-forged", "+2" or "×2"; #2229). */
export const effectLines = (marks: readonly ThingMark[] | undefined, figure: 'weight' | 'value'): { label: string; value: string }[] =>
  ownEffects(marks).flatMap((e) =>
    figure === 'weight' ? (e.weight === 0 ? [] : [{ label: e.name, value: e.weight < 0 ? `−${-e.weight}` : `+${e.weight}` }]) : e.value === 1 ? [] : [{ label: e.name, value: `×${e.value}` }],
  );
