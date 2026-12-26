// A caster of minor spells only (pp-13, ticket #625; docs/specs/player-pack-loop.md; 07 `spellcasting.known.listId`):
// a class whose `spellcasting` holds `known` and no `listId`, with no spell slots in its progression (a patch adds
// `known` to a class that lacks `spellcasting`, ZS-T1's third form). Such a class picks its minor spells from the
// list `known.listId` names, and has no slots, no spell book and no casting status. Pure: read by the first spells
// plan, the sheet's Magic section, the casting status and the class's entry at creation.
import { ofKindByRef } from './stack.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** The list a class's `known` picks come from: `known.listId`, else `spellcasting.listId` (one id); '' with neither. */
export function knownListId(casting: unknown): string {
  if (!isRecord(casting)) return '';
  return (isRecord(casting.known) ? text(casting.known.listId) : '') || text(casting.listId);
}

/** For a class with `known` and no spell slots at any level: whether it has a spell list of its own; null for any other. */
function slotlessKnown(klass: unknown): { ownList: boolean } | null {
  if (!isRecord(klass) || !isRecord(klass.spellcasting)) return null;
  const casting = klass.spellcasting;
  if (!isRecord(casting.known)) return null;
  const slots = (Array.isArray(klass.progression) ? klass.progression : []).some(
    (row) => isRecord(row) && Array.isArray(row.spellSlots) && row.spellSlots.some((n) => typeof n === 'number' && n > 0),
  );
  return slots ? null : { ownList: Array.isArray(casting.listId) ? casting.listId.some((id) => text(id)) : !!text(casting.listId) };
}

/** Whether a class (its data) casts minor spells only: `known`, no list of its own and no spell slots at any level. */
export const isMinorCaster = (klass: unknown): boolean => slotlessKnown(klass)?.ownList === false;

/** Whether a class (its data) has powers and no spell slots (#1998): `known` from a list of its own, no slots at any level. */
export const isPowersClass = (klass: unknown): boolean => slotlessKnown(klass)?.ownList === true;

/**
 * A minor-only class's casting type: its own `castingType` when the pack writes one, else the `castingType` of the
 * list its picks come from, else `arcane` (pp-13). '' for any other class: its casting type is what it writes.
 */
export function castingTypeOf(klass: unknown, lists: readonly { packEntryId: string; data: Record<string, unknown> }[]): string {
  if (!isRecord(klass) || !isRecord(klass.spellcasting)) return '';
  const own = text(klass.spellcasting.castingType);
  if (own || !isMinorCaster(klass)) return own;
  const listId = knownListId(klass.spellcasting);
  return text(ofKindByRef(lists, 'spellList', listId)?.data.castingType) || 'arcane';
}
