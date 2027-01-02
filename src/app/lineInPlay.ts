// A carried line as the campaign's choices make it now (of-13, bq3-17): the patches in play applied to the line's own
// copy of its item, and whether the entry is off. Read from the setting in play (src/modules/library/settingInPlay.ts);
// moved here from src/app/campaignSetting.ts, which keeps only the loading, the device's copy and the cache (SP7, #845).
import { withTheStart } from '../core/nameWords.ts';
import { cameFromEntry, withEntryBlocks } from '../modules/inventory/lineItem.ts';
import { applyPatches, deltaAt } from '../modules/library/patches.ts';
import { choiceWords, entryByRef, type CampaignSetting } from '../modules/library/settingInPlay.ts';
import { removedOffLabel } from '../modules/library/stack.ts';

/** What a carried line's item is now (bq3-17): its details with the patches in play applied, and why it's off. */
export interface LineInPlay {
  /** The line's copy of its item with the patches in play applied (the copy itself is never changed). */
  details: Record<string, unknown>;
  /** Each figure a patch changed ("Damage −1 · Bone, Mire zine"); empty when none did. */
  lines: string[];
  /** "Off · Bronze" when the campaign's choices remove the item (an option, or a patch); null while it's in play. */
  off: string | null;
  /**
   * The patches' deltas on `weapon.damage`, summed (0 for none): a rules set's every-weapon die (of-8) replaces the
   * line's die first, then takes these ("d6" with Bone −1 → "d6−1"; weaponFigures).
   */
  damageDelta?: number;
  /**
   * The line's `armour` block before the patches, for the AC breakdown's first figure: the copy's own, less a magic bonus
   * an old copy had in its figure (#2207), so the breakdown's rows add up to its total.
   */
  armourBefore: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The copy's own armour block, each figure the merge changed (`now` for `patched`) changed by as much (#2207). */
function armourBeforePatches(own: unknown, patched: unknown, now: unknown): unknown {
  if (!isRecord(own) || !isRecord(patched) || !isRecord(now)) return own;
  const less = Object.entries(own).flatMap(([key, value]) => {
    const [was, is] = [patched[key], now[key]];
    return typeof value === 'number' && typeof was === 'number' && typeof is === 'number' && is !== was ? [[key, value + is - was] as const] : [];
  });
  return less.length > 0 ? { ...own, ...Object.fromEntries(less) } : own;
}

/**
 * A carried line as the campaign's choices make it (of-13, bq3-17 (5)–(7)): the patches in play applied to the
 * line's own copy of its item (matched by its category and the entry id it came from, so the winning copy's
 * patches reach it), and whether the entry is off now (an option's choice, or a patch's `option: null`): the row
 * says "Off · <choice>", and it can't be put on or used. A one-off (no entry) is left as it is.
 *
 * Then the entry's play blocks as the pack has them now (F27, lineItem.ts withEntryBlocks): for a line whose own
 * pack's entry is found, `weapon` and `armour` keys the line's copy hasn't (a mode a pack update added) come from
 * the entry, under the line's own; and the weapon's modes, range, magic bonus and bonus against a foe always come
 * from the entry when it has them (fp-1); a figure of an old copy that holds the entry's magic bonus already is read
 * without it (#2207). The patches are applied to the line's copy first: the entry in `all` is patched
 * already, so its keys aren't patched twice, and their patch lines join the line's.
 */
export function lineInPlay(
  setting: Pick<CampaignSetting, 'patches' | 'all'> | null,
  line: { category: string; details: Record<string, unknown>; sourceEntryId: string | null; sourcePackId?: string | null; revealedFields?: readonly string[] },
): LineInPlay {
  if (!setting || !line.sourceEntryId) return { details: line.details, lines: [], off: null, armourBefore: line.details.armour };
  const entry = entryByRef(setting.all, 'item', line.sourceEntryId);
  // By the id its item has now: an Update may have renamed it since, and a patch names the new one (#461).
  const asEntry = { kind: 'item', packEntryId: entry?.packEntryId ?? line.sourceEntryId, data: { ...line.details, category: line.category } };
  const patched = applyPatches(asEntry, setting.patches, (spec) => choiceWords(setting.all, spec));
  const off = entry?.offLabel ?? (patched.removedBy ? `Off: ${choiceWords(setting.all, patched.removedBy)}` : null);
  // The line's own pack's entry (the one it was copied from), when the campaign still has it.
  const own = line.sourcePackId && entry?.packId === line.sourcePackId ? entry : null;
  const copy: Record<string, unknown> = patched.lines.length > 0 ? patched.data : line.details;
  const current = withEntryBlocks(copy, own?.data);
  const entryLines = (own?.patched ?? []).filter((l) => cameFromEntry(l.path, current.fromEntry)).map((l) => l.text);
  // A key the entry replaced (fp-1) shows the entry's patch line, not the line's copy's as well.
  const lineLines = patched.lines.filter((l) => !cameFromEntry(l.path, current.fromEntry)).map((l) => l.text);
  return { details: withToldBonus(current.details, line), lines: [...lineLines, ...entryLines], off, damageDelta: deltaAt(asEntry, setting.patches, 'weapon.damage'), armourBefore: armourBeforePatches(line.details.armour, copy.armour, current.details.armour) };
}

/** How a kept, removed entry's mark starts, whatever its pack ("Off: no longer in "). */
const REMOVED = removedOffLabel('');

/**
 * Why a line that is off now (`lineInPlay`'s `off`, "Off: <choice>") can't be used: the words a blocked tap says. An item
 * its pack no longer holds says so, and what can still be done with it (#466; page 61, frame 61-2, ⚑ 3 A).
 */
export function offReasonOf(name: string, off: string | null): string | null {
  if (off?.startsWith(REMOVED)) return `${withTheStart(name)} is no longer in ${off.slice(REMOVED.length)}, so it is off. It can't be worn, held or used. You can still drop it or give it away.`;
  return off ? `${name} is off under ${off.replace(/^Off: /, '')}: it can't be worn, held or used.` : null;
}

/**
 * K22a: a bonus the GM told on this line stays the line's own. A player's copy of an unidentified entry is its face,
 * with no magic bonus in its blocks, so fp-1's "read from the current entry" would drop the told one; it comes back
 * from the line. Untold, nothing changes: the face has none to bring back, and the GM's entry brings back the truth.
 */
function withToldBonus(details: Record<string, unknown>, line: { details: Record<string, unknown>; revealedFields?: readonly string[] }): Record<string, unknown> {
  if (!line.revealedFields?.includes('bonus')) return details;
  let out = details;
  for (const block of ['weapon', 'armour'] as const) {
    const told = line.details[block];
    if (!told || typeof told !== 'object' || Array.isArray(told)) continue;
    const keep = Object.fromEntries(Object.entries(told).filter(([key]) => key === 'magicBonus' || key === 'bonusVs'));
    const now = out[block];
    if (Object.keys(keep).length === 0 || !now || typeof now !== 'object' || Array.isArray(now)) continue;
    out = { ...out, [block]: { ...now, ...keep } };
  }
  return out;
}
