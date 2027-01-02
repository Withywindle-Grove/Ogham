// The pack checker's rules for `attacks` (docs/07, "Attacks of the body"; #2601), on a class, a race, a trait-list entry
// and their abilities, read as the app reads them (src/modules/characters/bodyAttacks.ts). Errors: an entry the app passes
// over, one id given twice on one owner, and a trait's ability with no name, which the app does not read.
//
// Used by scripts/pack-format-errors.mjs (errors) and scripts/pack-format.mjs (the summary); tested in
// scripts/pack-body-attacks.test.mjs.
import { bodyAttackProblems } from '../src/modules/characters/bodyAttacks.ts';
import { ownersOf } from './pack-bonuses.mjs';

const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** Lines for what is wrong with a pack's `attacks`; each names the entry, and the ability it sits on. */
export function bodyAttackErrors(file) {
  return ownersOf(file, 'attacks').flatMap(({ where, entry, parts }) => {
    const ids = parts.flatMap(({ part }) => (Array.isArray(part.attacks) ? part.attacks.map((a) => a?.id) : [])).filter(isText).map((id) => id.trim());
    return [
      ...parts.flatMap(({ where: at, part }) =>
        Array.isArray(part.attacks) ? part.attacks.flatMap((attack, i) => bodyAttackProblems(attack).map((problem) => `${at}: attacks #${i + 1}: ${problem}. The app passes this attack over.`)) : [`${at}: attacks should be a list; the app doesn't read it.`],
      ),
      ...(where.startsWith('traitLists') ? parts.filter(({ part }) => part !== entry && !isText(part.name)).map(({ where: at }) => `${at}: has attacks and no name; the app reads no such ability.`) : []),
      ...[...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))].map((id) => `${where}: attacks has "${id}" more than once; the app shows the last one alone.`),
    ];
  });
}

/** How many entries carry attacks of the body, for the checker's summary. */
export const bodyAttackOwners = (file) => ownersOf(file, 'attacks').filter(({ parts }) => parts.length > 0).length;
