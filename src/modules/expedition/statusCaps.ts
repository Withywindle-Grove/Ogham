// A cap on effects running at once (pp-17, ticket #631; docs/specs/player-pack-loop.md; 07 a class ability's `cap`,
// ZS-F13; G-270). A class ability may carry `cap: { count | byLevel: [{ level, count }], conditions: [condition ids] }`:
// how many statuses of those conditions a character may have running at once as their caster, on anyone. The count is
// per caster (a status's `casterId`, pp-26); "oldest" is the earliest put on. At the cap, + Status asks which running
// effect ends before the new one goes on ("Which ward ends?", 64-D1, D3). Pure: the screens read the setting and the
// party, this works it out.
import { rowAtLevel } from '../library/byLevel.ts';
import type { CharacterStatus } from './statusPlay.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const wholeAtLeastOne = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1;

/** A cap as a character has it now: the ability's name, how many may run at this level, and the conditions it counts. */
export interface StatusCap {
  ability: string;
  count: number;
  conditions: string[];
}

/** One character who has a capped ability: who, and each cap at their level. */
export interface Caster {
  id: string;
  name: string;
  caps: StatusCap[];
  /** Their level, where read: the length's ask starts its "Caster's level" there once they are picked (#631 ⚑2, ruled A). */
  level?: number;
}

/** The conditions a `cap` names (ids, each once); empty when it names none it can read. */
function capConditions(cap: Record<string, unknown>): string[] {
  return Array.isArray(cap.conditions) ? [...new Set(cap.conditions.map(text).filter(Boolean))] : [];
}

/**
 * A `cap` at a level: its `count`, else the `byLevel` row at the level (the highest `level` at or below it, as the
 * skills' rows read), when that is a whole number of 1 or more. Null for a cap that can't be read, a level below its
 * first row, or no condition named: such a cap counts nothing (passed over, never guessed).
 */
export function capAtLevel(value: unknown, level: number): Omit<StatusCap, 'ability'> | null {
  if (!isRecord(value)) return null;
  const conditions = capConditions(value);
  if (conditions.length === 0) return null;
  const count = value.count !== undefined ? value.count : rowAtLevel(value.byLevel, level)?.count;
  return wholeAtLeastOne(count) ? { count, conditions } : null;
}

/** A class's caps at a level: each ability with a readable `cap` the character has reached (`fromLevel`). */
export function capsOfClass(klass: Record<string, unknown> | null | undefined, level: number): StatusCap[] {
  const abilities = klass && Array.isArray(klass.abilities) ? klass.abilities.filter(isRecord) : [];
  return abilities.flatMap((a) => {
    const ability = text(a.name);
    if (!ability || !isRecord(a.cap) || (typeof a.fromLevel === 'number' && a.fromLevel > level)) return [];
    const cap = capAtLevel(a.cap, level);
    return cap ? [{ ability, ...cap }] : [];
  });
}

/** Whether any class among these entries carries a `cap` at all (so the screens read the party only when one does). */
export function anyCaps(entries: readonly { kind: string; data: Record<string, unknown> }[] | null | undefined): boolean {
  return (entries ?? []).some((e) => e.kind === 'class' && Array.isArray(e.data.abilities) && e.data.abilities.some((a) => isRecord(a) && isRecord(a.cap)));
}

/** The cap of a caster's that counts this condition, or null. */
export function capOn(caster: Caster, conditionId: string): StatusCap | null {
  return caster.caps.find((c) => c.conditions.includes(conditionId)) ?? null;
}

/** "Whose?" (pp-17): the characters with an ability that caps this condition, in the order given. */
export function castersFor(casters: readonly Caster[] | null | undefined, conditionId: string | null | undefined): Caster[] {
  return conditionId ? (casters ?? []).filter((c) => capOn(c, conditionId) !== null) : [];
}

/** The running statuses a cap counts for one caster, on anyone, oldest first (the statuses come oldest first). */
export function runningUnder(statuses: readonly CharacterStatus[], casterId: string, cap: StatusCap): CharacterStatus[] {
  return statuses.filter((s) => s.casterId === casterId && s.conditionId !== null && cap.conditions.includes(s.conditionId));
}

/** What "Which ward ends?" needs: the cap, and the running effects it counts, oldest first. */
export interface CapAsk {
  caster: Caster;
  cap: StatusCap;
  running: CharacterStatus[];
}

/**
 * Whether putting this condition on this wearer for this caster asks first (pp-17): only when the add makes a new
 * status (the wearer has none of this condition on: an add onto one already there stacks or steps it, and ends
 * nothing), and the caster's running effects under the cap are at the cap or past it. Null: it goes on at once.
 */
export function capAsk(
  statuses: readonly CharacterStatus[],
  casters: readonly Caster[] | null | undefined,
  input: { casterId: string | null | undefined; conditionId: string | null | undefined; wearerId: string },
): CapAsk | null {
  const { casterId, conditionId, wearerId } = input;
  if (!casterId || !conditionId) return null;
  const caster = (casters ?? []).find((c) => c.id === casterId);
  const cap = caster ? capOn(caster, conditionId) : null;
  if (!caster || !cap) return null;
  if (statuses.some((s) => s.actorId === wearerId && s.conditionId === conditionId)) return null;
  const running = runningUnder(statuses, casterId, cap);
  return running.length >= cap.count ? { caster, cap, running } : null;
}

/**
 * The pop-up's title, from the ability (64-D1): its last word made one ("Lantern wards" → "Which ward ends?"); an
 * ability whose name is not a plural ends in "effect" ("Which effect ends?").
 */
export function capAskTitle(ability: string): string {
  const last = ability.trim().split(/\s+/).at(-1) ?? '';
  const one = /^[a-z][a-z'-]*[^s]s$/i.test(last) && last.length > 3 ? last.slice(0, -1).toLowerCase() : 'effect';
  return `Which ${one} ends?`;
}

/** "2 of 2 running": how many of a cap's effects a caster has on now. */
export const runningWords = (running: number, count: number) => `${running} of ${count} running`;

/**
 * The status sheet's line on a capped effect (64-D2): "Yours: 2 of 2 running (on Ada Fenwright, on Cole Ashgrove)."
 * on the caster's own sheet, the caster's name in its place on another's. Null for a status with no caster, or whose
 * caster has no cap that counts it.
 */
export function capLine(status: CharacterStatus, statuses: readonly CharacterStatus[], casters: readonly Caster[] | null | undefined, names: ReadonlyMap<string, string> | null | undefined, sheetCharacterId: string): string | null {
  const ruled = capOfStatus(status, casters);
  if (!ruled) return null;
  const running = runningUnder(statuses, ruled.caster.id, ruled.cap);
  const whose = ruled.caster.id === sheetCharacterId ? 'Yours' : `${ruled.caster.name}'s`;
  const on = running.map((s) => `on ${names?.get(s.actorId) ?? 'someone'}`).join(', ');
  return `${whose}: ${runningWords(running.length, ruled.cap.count)}${on ? ` (${on})` : ''}.`;
}

/** The caster and cap a status counts toward, or null. */
export function capOfStatus(status: CharacterStatus, casters: readonly Caster[] | null | undefined): { caster: Caster; cap: StatusCap } | null {
  if (!status.casterId || !status.conditionId) return null;
  const caster = (casters ?? []).find((c) => c.id === status.casterId);
  const cap = caster ? capOn(caster, status.conditionId) : null;
  return caster && cap ? { caster, cap } : null;
}

/** The status sheet's Source for a capped effect (64-D2): "Ada Fenwright's Lantern wards"; null otherwise. */
export function capSource(status: CharacterStatus, casters: readonly Caster[] | null | undefined): string | null {
  const ruled = capOfStatus(status, casters);
  return ruled ? `${ruled.caster.name}'s ${ruled.cap.ability}` : null;
}
