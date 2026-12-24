// Which values of the built packs a line of the answer sheet speaks of (spec pack-creator-test-book, TB4 step 5; #1936).
// A line names a field of the right packs ("locations/rt-hall.hazards[Loose stair].row"). The build has its own ids and
// its own names, so the way there goes through what the comparison matched: entry by entry, member by member.
import { isObject, nameOf, own } from './pack-trial-score-shapes.mjs';

const listOf = (value) => (value === undefined || value === null ? [] : [value].flat());
/** The names a member of a list can be picked by: its id and its printed name. */
export const picksOf = (value) => [own(value, 'id'), nameOf(value)].filter((name) => typeof name === 'string');

/** Entries of the right packs by "<part>/<id>". */
export const entriesById = (packs) => new Map(packs.flatMap(({ entries }) => entries.map((entry) => [`${entry.part}/${entry.id}`, entry])).reverse());

/**
 * A way to ask a build for what a selector names. `matches` and `members`: which entry, and which member of a list, is
 * which (Maps from the right packs to the built ones, from pack-trial-score-compare.mjs). With neither, the packs are
 * the right ones themselves.
 */
export function selectFrom(keyPacks, builtPacks = keyPacks, matches = null, members = null) {
  const byId = entriesById(keyPacks);
  const turned = (map) => map && new Map([...map].map(([key, built]) => [built, key]));
  const [keyOfEntry, keyOfMember] = [turned(matches), turned(members)];
  const follow = (map, thing) => (map ? map.get(thing) : thing);

  const down = (built, key, [step, ...rest], holder = null) => {
    if (!step) return [{ value: built, holder }];
    const inside = step.member === null
      ? listOf(own(built, step.name)).map((value) => [value, isObject(value) ? (follow(keyOfMember, value) ?? own(key, step.name)) : undefined])
      : listOf(own(key, step.name)).filter((value) => picksOf(value).includes(step.member)).map((value) => [follow(members, value), value]).filter(([value]) => value !== undefined);
    return inside.flatMap(([value, right]) => down(value, right, rest, built));
  };
  /** The built entry of a right one ("locations/rt-hall"); undefined when the build has none. */
  const entryOf = (name) => follow(matches, byId.get(name));
  return {
    entryOf,
    /** The values a selector names: { entry, value, holder } each; `holder` is the object that a value stands in. */
    at: ({ part, entry, path }) => {
      const entries = entry === null ? builtPacks.flatMap((pack) => pack.entries).filter((one) => part === '*' || one.part === part) : [entryOf(`${part}/${entry}`)].filter(Boolean);
      return entries.flatMap((one) => down(one.value, follow(keyOfEntry, one)?.value, path).map((found) => ({ entry: one, ...found })));
    },
  };
}
