// The pack checker's rules for `bonuses` (docs/07, "Bonuses"; #2597), on a class, a race, a trait-list entry and their
// abilities, read as the app reads them (src/modules/characters/bonusList.ts).
//   errors    `scores` with no `when`, which the app shows nowhere (#2600); an entry the app passes over whole (a part it doesn't know, a `when` with no words, a number of the wrong
//             shape), and one number in the older form and the new one on the same owner, which would count twice
//   notes     a score, a save or a weapon that `bonuses` names and the pack doesn't have; an older `saveBonus` with a
//             `when`, which the app reads as "vs" (#2586)
//
// Used by scripts/check-pack.mjs (errors) and scripts/pack-format.mjs (notes); tested in scripts/pack-bonuses.test.mjs.
import { bonusProblems } from '../src/modules/characters/bonusList.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry, i) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : `#${i + 1}`);
const listOf = (file, key) => (isObject(file) && Array.isArray(file[key]) ? file[key].filter(isObject) : []);
const quoted = (ids) => ids.map((id) => `"${id}"`).join(', ');

/** Each owner of bonuses (a class, a race, a trait-list entry), with every place on it that holds the field (`attacks` too, #2601). */
export function ownersOf(file, field = 'bonuses') {
  const abilitiesOf = (where, holder) => listOf(holder, 'abilities').map((a, i) => ({ where: `${where}: abilities ${isText(a.name) ? `"${a.name.trim()}"` : `#${i + 1}`}`, part: a }));
  const owner = (where, entry) => ({
    where,
    entry,
    // A race's optional abilities are its own once their option is on (raceOptions.ts).
    parts: [{ where, part: entry }, ...abilitiesOf(where, entry), ...abilitiesOf(`${where}: optionalAbilities`, entry.optionalAbilities)].filter(({ part }) => part[field] !== undefined),
  });
  return [
    ...listOf(file, 'classes').map((c, i) => owner(`classes: "${label(c, i)}"`, c)),
    ...listOf(file, 'races').map((r, i) => owner(`races: "${label(r, i)}"`, r)),
    ...listOf(file, 'traitLists').flatMap((list, i) => listOf(list, 'entries').map((entry, j) => owner(`traitLists: "${label(list, i)}", "${label(entry, j)}"`, entry))),
  ];
}

/** The older field, and the part of `bonuses` that says the same number. */
const OLDER = [['saveBonus', 'saves'], ['retainerLoyaltyBonus', 'loyalty']];

/** Lines for what is wrong with a pack's `bonuses`; each names the entry, and the ability it sits on. */
export function bonusErrors(file) {
  return ownersOf(file).flatMap(({ where, entry, parts }) => {
    const bonuses = parts.flatMap(({ part }) => listOf(part, 'bonuses'));
    return [
      ...parts.flatMap(({ where: at, part }) =>
        Array.isArray(part.bonuses) ? part.bonuses.flatMap((bonus, i) => bonusProblems(bonus).map((problem) => `${at}: bonuses #${i + 1}: ${problem}. The app passes this bonus over.`)) : [`${at}: bonuses should be a list; the app doesn't read it.`],
      ),
      ...parts.flatMap(({ where: at, part }) =>
        listOf(part, 'bonuses').flatMap((bonus, i) => (bonus.scores !== undefined && bonus.when === undefined ? [`${at}: bonuses #${i + 1}: scores with no when; the app shows it nowhere. Give it a when, or write a change that always holds in the race's abilityModifiers.`] : [])),
      ),
      // The app reads a trait's abilities by their names (traitLists.ts), so one with none is lost with its bonuses.
      ...(where.startsWith('traitLists') ? parts.filter(({ part }) => part !== entry && !isText(part.name)).map(({ where: at }) => `${at}: has bonuses and no name; the app reads no such ability.`) : []),
      ...OLDER.filter(([older, part]) => entry[older] !== undefined && bonuses.some((b) => b[part] !== undefined)).map(([older, part]) => `${where}: has ${older} and a bonuses entry with ${part}: one number in two forms, which would count twice. Write it in one of the two.`),
    ];
  });
}

/** Notes on an older `saveBonus` with a `when`: the app reads it as what the save is against, "Vs while the ward burns" (#2586). */
const olderWhenNotes = (file) =>
  ownersOf(file).flatMap(({ where, entry }) =>
    [entry.saveBonus].flat().some((b) => isObject(b) && isText(b.when) && !/^vs\b/i.test(b.when.trim())) ? [`${where}: saveBonus has a when, which the app reads as "vs". Write the situation in bonuses: { "when": "…", "saves": 2 }.`] : [],
  );

/** Notes on bonuses: the older form of a situation, and names that the pack has nowhere. */
export const bonusNotes = (file) => [...olderWhenNotes(file), ...bonusNameNotes(file)];

/** Notes on names in `bonuses` that the pack has nowhere; none in a pack that needs another, whose names they may be. */
export function bonusNameNotes(file) {
  if (isObject(file) && isObject(file.meta) && Array.isArray(file.meta.requires) && file.meta.requires.length > 0) return [];
  const rules = listOf(file, 'rulesSets');
  const scores = rules.flatMap((r) => listOf(r, 'abilities').map((a) => a.key)).filter(isText);
  const saves = rules.flatMap((r) => (isObject(r.saveCategories) ? Object.keys(r.saveCategories) : listOf(r, 'saveCategories').map((c) => c.key ?? c.id))).filter(isText);
  // A bonus may be for an attack of the body (#2601), by its id.
  const attacks = ownersOf(file, 'attacks').flatMap(({ parts }) => parts.flatMap(({ part }) => listOf(part, 'attacks')));
  const items = [...listOf(file, 'items'), ...attacks].map((i) => i.id).filter(isText);
  const keysOf = (value) => (isObject(value) && !Object.hasOwn(value, 'byLevel') ? Object.keys(value) : []);
  return ownersOf(file).flatMap(({ parts }) =>
    parts.flatMap(({ where, part }) =>
      listOf(part, 'bonuses').flatMap((bonus, i) => {
        const unknown = (name, keys, known, what) => {
          const missing = known.length > 0 ? keys.filter((k) => !known.includes(String(k).trim())) : [];
          return missing.length > 0 ? [`${where}: bonuses #${i + 1}: ${name} names ${quoted(missing)}, not among ${what}.`] : [];
        };
        return [
          ...unknown('scores', keysOf(bonus.scores), scores, "the rules sets' abilities"),
          ...unknown('columnSteps', keysOf(bonus.columnSteps), scores, "the rules sets' abilities"),
          ...unknown('saves', keysOf(bonus.saves), saves, "the rules sets' saveCategories"),
          ...unknown('with', Array.isArray(bonus.with) ? bonus.with : [], items, "the pack's items"),
        ];
      }),
    ),
  );
}

/** How many entries carry bonuses, for the checker's summary. */
export const bonusOwners = (file) => ownersOf(file).filter(({ parts }) => parts.length > 0).length;
