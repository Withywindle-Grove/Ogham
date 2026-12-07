// Gear that stops a class casting (docs/07 spellcasting.blockedBy; ruled 2026-10-25, B25): it can still be worn, and
// the character gets the derived status. Moved out of equipWarnings.ts (cs-10), which re-exports it. Pure.
import type { Value } from '../library/expression.ts';
import { isMinorCaster } from '../library/minorCaster.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const strings = (value: unknown) => (Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []);

export interface CastingStop {
  /** The status the pack names ("Can't kindle"), or "Can't cast". */
  statusName: string;
  /** "Chainmail stops divine casting." plus the pack's note. */
  reason: string;
  /** The toast's words: "Chainmail stops divine casting" ("…stops your casting" when the class has no casting type). */
  short: string;
  /** The muted note on the gear's row in the Pack: "Stops divine casting". */
  note: string;
}

/**
 * Whether an item stops the character's casting (docs/07 spellcasting.blockedBy; ruled 2026-10-25, B25): armour of a
 * listed type (or "any"), a shield (true, or of that material), or an item with a listed tag. A rule limited to
 * castingTypes applies only to those. Such gear can still be worn; the character gets the derived status.
 */
export function castingStoppedBy(character: Value, item: Value): CastingStop | null {
  if (!isRecord(character) || !isRecord(character.class) || !isRecord(item)) return null;
  const casting = character.class.spellcasting;
  // A caster of minor spells only (pp-13) has no casting to stop: no casting status, whatever the pack writes.
  if (!isRecord(casting) || !isRecord(casting.blockedBy) || isMinorCaster(character.class)) return null;
  const rule = casting.blockedBy;
  const castingType = typeof casting.castingType === 'string' ? casting.castingType : '';
  const types = strings(rule.castingTypes);
  if (types.length > 0 && !types.includes(castingType)) return null;
  let stops = false;
  if (item.slot === 'armour') {
    stops = rule.armour === 'any' || (typeof item.armourType === 'string' && strings(rule.armour).includes(item.armourType));
  } else if (item.slot === 'shield') {
    stops = rule.shields === true || ((rule.shields === 'wood' || rule.shields === 'metal') && strings(item.material).includes(rule.shields));
  }
  const tags = [...strings(item.weaponTags), ...strings(item.tags)].map((t) => t.toLowerCase());
  if (!stops) stops = strings(rule.tags).some((t) => tags.includes(t.toLowerCase()));
  if (!stops) return null;
  const itemName = typeof item.name === 'string' && item.name ? item.name : 'This';
  const note = typeof rule.note === 'string' && rule.note.trim() ? ` ${rule.note.trim()}` : '';
  const what = castingType ? `${castingType} casting` : 'your casting';
  const short = `${itemName} stops ${what}`;
  return {
    statusName: typeof casting.statusName === 'string' && casting.statusName.trim() ? casting.statusName.trim() : "Can't cast",
    reason: `${short}.${note}`,
    short,
    note: `Stops ${what}`,
  };
}

/** The derived status from everything worn or held: its name and the reasons, or null when casting is free. */
export function castingStatus(character: Value, equipped: readonly Value[]): { statusName: string; reasons: string[] } | null {
  const stops = equipped.flatMap((item) => {
    const stop = castingStoppedBy(character, item);
    return stop ? [stop] : [];
  });
  return stops.length === 0 ? null : { statusName: stops[0]!.statusName, reasons: stops.map((s) => s.reason) };
}
