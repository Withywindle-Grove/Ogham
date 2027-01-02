// A kindred's, a class's or a trait's own bonuses to saves, read once for every place that says or counts them (#2586,
// #2600; docs/07, "Bonuses"): the older `saveBonus`, then the `saves` of its `bonuses` and of its abilities' that the
// level has reached. `saveBonusByCon` is not here: it depends on a score (fills.ts). Pure; every word and number is the pack's.
import { capitalised } from '../../core/chargeUnit.ts';
import { ownBonuses } from './bonusList.ts';
import { isOtherwise, saveBonusesOf, type SaveBonus } from './bonuses.ts';
import { signed } from './explain.ts';

/** A save bonus with its situation: `against` is what the save is against, `when` a situation in its own words; both null for one that always holds. */
export interface OwnSaveBonus extends SaveBonus {
  when: string | null;
}

/** What an entry may carry that this reads: a kindred, a class, or a picked trait. */
type Owner = { saveBonus?: unknown; bonuses?: unknown; abilities?: unknown };

function ownSaveBonuses(entry: Owner | null, level: number): OwnSaveBonus[] {
  if (!entry) return [];
  return [
    ...saveBonusesOf(entry.saveBonus).map((b) => ({ ...b, when: null })),
    ...ownBonuses(entry, level).flatMap(({ when, saves }): OwnSaveBonus[] => {
      if (!saves) return [];
      const { bonus, vs: against } = saves;
      return typeof bonus === 'number' ? [{ bonus, against, when, saves: null }] : Object.entries(bonus).map(([key, one]) => ({ bonus: one, against, when, saves: [key] }));
    }),
  ];
}

/** The bonuses that reach one save: each that names it, or names none (then every save). */
export const saveBonusesOn = (entry: Owner | null, saveKey: string, level: number): OwnSaveBonus[] => ownSaveBonuses(entry, level).filter((b) => !b.saves || b.saves.includes(saveKey));

const bare = (against: string) => against.replace(/^vs\.? /i, '');

/** "+4 to the roll vs fungal spores", "+2 to the roll while the ward burns", "+2 to the roll" (always), "+2 to the roll otherwise" ("vs all other"). */
function saveWords(b: OwnSaveBonus): string {
  const against = b.against === null ? '' : isOtherwise(b.against) ? ' otherwise' : ` vs ${bare(b.against)}`;
  return `${signed(b.bonus)} to the roll${against}${b.when ? `${against ? ',' : ''} ${b.when}` : ''}`;
}

/**
 * What an entry says beside each save (cs-7), by fill name ("saves.D" → "+4 to the roll vs poison; +2 to the roll
 * otherwise"): every save in `saveKeys` unless the bonus names its saves.
 */
export function saveBonusNotes(entry: Owner | null, saveKeys: readonly string[], level: number): Record<string, string> {
  const notes: Record<string, string> = {};
  for (const b of ownSaveBonuses(entry, level)) {
    for (const key of b.saves ?? saveKeys) {
      const name = `saves.${key}`;
      notes[name] = notes[name] ? `${notes[name]}; ${saveWords(b)}` : saveWords(b);
    }
  }
  return notes;
}

/** When a save bonus holds, as a line begins: "Vs poison", "While the ward burns", "While the ward burns, vs poison", "Otherwise", "To the roll" (always). */
export function saveBonusLead(against: string | null, when: string | null = null): string {
  const vs = against === null ? '' : isOtherwise(against) ? 'otherwise' : `vs ${bare(against)}`;
  return capitalised([when, vs].filter(Boolean).join(', ') || 'to the roll');
}
