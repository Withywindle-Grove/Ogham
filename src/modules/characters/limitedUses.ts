// A character's limited-use powers (ruled 2026-10-26), read from the class's, the kindred's and an item's abilities and
// from the picked trait-list entries: the name, the uses at this level, when they come back, the words and the roll.
// Read from the pack only; which uses are spent is the play state's (`playState.ts`, which hands these on). Pure.
import { abilityRollOf, type AbilityRoll } from '../library/abilityRoll.ts';
import { readTraitNote, type RuleTextBlocks } from '../library/ruleText.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** A limited-use power: from the class or the race (pack `abilities[].uses`, proposed), with its uses at this level. */
export interface LimitedAbility {
  name: string;
  uses: number;
  /** When the dots come back, in the pack's words ("rest", "day", "adventure"). */
  refill: string;
  note: string;
  /** The note when the pack writes it in pf-18's blocks (tfb-5): its pop-up sets them out (72-B2). Absent for plain words. */
  noteBlocks?: RuleTextBlocks;
  /** The page the pack names ("p. 22"), the ability's own, else its class's or kindred's; absent without one. */
  page?: string;
  /** 'trait': a trait-list entry's power (07 entries[].abilities, G-213); 'item': an item's (RC-10, itemPowers.ts). */
  from: 'class' | 'race' | 'trait' | 'item';
  /** The one fixed chance it offers (07 `roll`, plf-5); absent without one, or when the pack's can't be read. */
  roll?: AbilityRoll;
}

/**
 * A turning allowed once a turn: the app counts no such use, so it is no limited power anywhere (#2536; `countedUses` in
 * `turning.ts` says why).
 */
const isTurningEachTurn = (ability: Record<string, unknown>, refill: string) => (isRecord(ability.turning) || text(ability.turningTableId) !== '') && refill.toLowerCase() === 'turn';

export function limited(entries: unknown, level: number, from: 'class' | 'race' | 'item', ownerPage = ''): LimitedAbility[] {
  return (Array.isArray(entries) ? entries.filter(isRecord) : []).flatMap((a) => {
    const name = text(a.name);
    if (!name || (typeof a.fromLevel === 'number' && a.fromLevel > level)) return [];
    const usesField = a.uses;
    const byLevel = isRecord(usesField) && Array.isArray(usesField.byLevel) ? usesField.byLevel.filter(isRecord) : [];
    const row = byLevel.filter((r) => typeof r.level === 'number' && r.level <= level).sort((x, y) => (y.level as number) - (x.level as number))[0];
    const uses = typeof usesField === 'number' ? usesField : isRecord(usesField) && typeof usesField.count === 'number' ? usesField.count : typeof row?.count === 'number' ? row.count : 0;
    if (!Number.isInteger(uses) || uses < 1) return [];
    const refill = isRecord(usesField) ? text(usesField.per) || text(usesField.refill) : text(a.refill);
    if (isTurningEachTurn(a, refill)) return [];
    // A note in pf-18's blocks reads as its words on the trait's row (tfb-5); its pop-up sets the blocks out (72-B2).
    const note = readTraitNote(a.note);
    const roll = abilityRollOf(a.roll);
    const page = text(a.source) || ownerPage;
    return [
      {
        name,
        uses,
        refill,
        note: note.words || text(a.notes),
        ...(note.blocks && note.words ? { noteBlocks: note.blocks } : {}),
        ...(page ? { page } : {}),
        from,
        ...(roll ? { roll } : {}),
      },
    ];
  });
}

/** The character's limited-use powers: the class's, then the race's. */
export function limitedAbilities(klass: Record<string, unknown> | null, race: Record<string, unknown> | null, level: number): LimitedAbility[] {
  return [...limited(klass?.abilities, level, 'class', text(klass?.source)), ...limited(race?.abilities, level, 'race', text(race?.source))];
}

/**
 * The picked trait-list entries' powers with uses (07 entries[].abilities, G-213; retest 4 T9), as the Traits rows read
 * them. Pure.
 */
export function powersWithUses(picked: readonly { name: string; note: string; uses?: { count: number; per: string }; roll?: AbilityRoll }[]): LimitedAbility[] {
  return picked.flatMap((p) => (p.uses ? [{ name: p.name, uses: p.uses.count, refill: p.uses.per, note: p.note, from: 'trait' as const, ...(p.roll ? { roll: p.roll } : {}) }] : []));
}

/**
 * Every trait with uses, each a row with Use in the Player screen's Traits section (or At hand, pinned): the class's
 * and the race's, then the picked entries' powers (`more`). The one list the Traits rows are drawn from. Pure.
 */
export function traitsWithUsesOf(klass: Record<string, unknown> | null, race: Record<string, unknown> | null, level: number, more: readonly LimitedAbility[] = []): LimitedAbility[] {
  return [...limitedAbilities(klass, race, level), ...more];
}
