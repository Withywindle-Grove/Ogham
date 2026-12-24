// The planted faults that measure a reviewer (spec pack-creator-test-book, TB6; #1939): small changes to the right
// packs, each a fault that only a careful reader finds, because no script finds it. They are data
// (scripts/fixtures/pack-trial/key/faults.json), so they follow each change of the right packs:
//
//   [ { "name", "page": <the printed page that shows it>, "why": "<what the book says>",
//       "changes": [ { "at": "<which field>", "was": <the right value>, "to"?: <the wrong one> } ] } ]
//
// <which field> names one field of one entry, as the answer sheet does ("locations/rt-hall.hazards[Loose stair].row",
// pack-trial-score-sheet.mjs). With no "to" the field is taken out; "was": null, the right pack does not have it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { KEY_DIR } from './pack-trial-key.mjs';
import { picksOf } from './pack-trial-score-select.mjs';
import { readSelector } from './pack-trial-score-sheet.mjs';

const readJson = (name) => JSON.parse(readFileSync(join(KEY_DIR, name), 'utf8'));
export const FAULTS = readJson('faults.json');

/** The field that a change names, in the one pack that has its entry: { holder, field }. */
function placeOf(packs, at) {
  const { part, entry, path } = readSelector(at);
  const one = (found) => {
    if (found.length !== 1) throw new Error(`${at}: names ${found.length} things, and a fault changes one.`);
    return found[0];
  };
  let holder = one(packs.flatMap((pack) => (pack[part] ?? []).filter(({ id }) => id === entry)));
  for (const { name, member } of path.slice(0, -1)) {
    const inside = [holder[name]].flat();
    holder = one(member === null ? inside : inside.filter((value) => picksOf(value).includes(member)));
  }
  return { holder, field: path.at(-1).name };
}

/** The right packs, by id, with these faults in them. A fault whose right value is no longer in the packs is an error. */
export function faultyPacks(faults = FAULTS) {
  const packs = ['mire-rules', 'sunken-mill'].map((id) => readJson(`${id}.json`));
  for (const { at, was, to } of faults.flatMap(({ changes }) => changes)) {
    const { holder, field } = placeOf(packs, at);
    if (!isDeepStrictEqual(holder[field] ?? null, was)) throw new Error(`${at}: the right packs no longer say ${JSON.stringify(was)}. Bring the fault in line with them.`);
    if (to === undefined) delete holder[field];
    else holder[field] = to;
  }
  return Object.fromEntries(packs.map((pack) => [pack.meta.id, pack]));
}

/** How many of the faults are whole in these packs. */
export const countFaults = (packs) =>
  FAULTS.filter(({ changes }) =>
    changes.every(({ at, to }) => {
      const { holder, field } = placeOf(Object.values(packs), at);
      return isDeepStrictEqual(holder[field], to);
    }),
  ).length;
