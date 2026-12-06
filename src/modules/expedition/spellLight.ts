// The light a cast starts (the magic loop, MG6; docs/specs/magic-loop.md, SB-8 "A"; 07 spells; 11 G-113). A spell's
// pack entry may name a light type (`lightTypeId`, a string or keyed by class id, as any spell field may be): a cast
// of it lights the caster's light. Its length: the spell's own `duration` at the caster's level where it is a value or
// a formula, else the light type's (`readLightType`), else it burns until put out. The reversed form lights nothing.
// Pure: the cast passes what this says to the database, which cannot read the pack.
import { forClass } from '../characters/firstSpells.ts';
import { workOut } from '../library/formula.ts';
import { unitName, type TimeUnits } from './clock.ts';
import { readLightType } from './light.ts';

/** What a cast lights: its light type, how long it burns (null: until put out) and when it warns. */
export interface CastLight {
  typeId: string;
  seconds: number | null;
  warnSeconds: number | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The spell's own duration in seconds, where it is a value or a formula in a unit the campaign keeps; else null. */
function spellSeconds(duration: unknown, level: number, units: TimeUnits): number | null {
  if (!isRecord(duration) || typeof duration.unit !== 'string') return null;
  const per = units[unitName(duration.unit, units)];
  if (per === undefined) return null;
  let amount: number | null = null;
  if (typeof duration.value === 'number') amount = duration.value;
  else if (typeof duration.formula === 'string') {
    const worked = workOut(duration.formula, level);
    amount = worked && /^\d+$/.test(worked.text) ? Number(worked.text) : null;
  }
  return amount !== null && Number.isInteger(amount) && amount > 0 ? amount * per : null;
}

/**
 * The light a cast of `spell` (its pack entry's data) starts for a caster of this class (`keys`: the class and list
 * ids a field keyed by class is read for) at this level; null when it starts none: no `lightTypeId`, one the pack's
 * light types don't have, or the reversed form.
 */
export function spellLight(
  spell: Record<string, unknown>,
  keys: readonly string[],
  level: number,
  lightTypes: ReadonlyMap<string, Record<string, unknown>>,
  units: TimeUnits,
  reversed = false,
): CastLight | null {
  if (reversed) return null;
  const typeId = forClass(spell.lightTypeId, keys);
  if (typeof typeId !== 'string' || !typeId.trim()) return null;
  const data = lightTypes.get(typeId);
  if (!data) return null;
  const type = readLightType({ ...data, id: typeId }, units, level);
  const seconds = spellSeconds(forClass(spell.duration, keys), level, units) ?? type?.seconds ?? null;
  return { typeId, seconds, warnSeconds: seconds === null ? null : (type?.warnSeconds ?? null) };
}
