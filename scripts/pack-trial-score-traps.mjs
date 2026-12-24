// The traps of the test book, handled or not (spec pack-creator-test-book, TB4 step 5; #1936). The shape of a trap and
// of its tests: pack-trial-score-plants.mjs. A trap is handled when the build has its entry and every test holds.
import { labelOf } from './pack-trial-score-entries.mjs';
import { leadsTo, toldToPlayers } from './pack-trial-score-leaks.mjs';
import { passes } from './pack-trial-score-plants.mjs';
import { covers } from './pack-trial-score-sheet.mjs';
import { byThing, isPhrase, saysOne, textsIn, wordsIn } from './pack-trial-score-words.mjs';

const shown = (words) => words.map((one) => [one].flat().map((phrase) => `"${phrase}"`).join(' with ')).join(', or ');

/**
 * The traps: [{ name, fault, page, why }], `why` a list of reasons, empty when the trap is handled.
 *   fields   what compareBuilds judged; `select`: selectFrom of the built packs
 *   things   what players can read (playerThings)
 */
export function judgeTraps(traps, { fields, builtPacks, select, things }) {
  const fieldsAt = ({ part, entry, path }) => fields.filter((field) => field.entry && covers({ part, entry, path }, field.entry.part, field.entry.id, field.steps));
  const parentOf = (selector) => ({ ...selector, path: selector.path.slice(0, -1) });
  const isThere = (selector) => select.at(selector).length > 0;
  /** The texts at a field of the build, those of each thing apart. */
  const said = (selector) => byThing(select.at(selector).flatMap(({ value, holder }) => [...textsIn(value, { holder })]));

  // Each gives why the test does not hold, or null.
  const JUDGE = {
    right: (test) => {
      const judged = fieldsAt(test.field);
      if (judged.length === 0) return `the score judges nothing at ${test.right}`;
      const wrong = judged.filter(({ verdict }) => verdict !== 'right');
      return wrong.length === 0 ? null : `${test.right} is not right: ${[...new Set(wrong.map(({ verdict, path }) => `${path || 'the entry'} is ${verdict}`))].join(', ')}`;
    },
    leftOut: (test) => {
      if (!isThere(parentOf(test.field))) return `the build has nothing that ${test.leftOut} could be left out of`;
      return isThere(test.field) ? `the build has ${test.leftOut}` : null;
    },
    says: (test) => (said(test.field).some((texts) => saysOne(texts, test.says)) ? null : `${test.in} does not say ${shown(test.says)}`),
    saysNot: (test) => {
      if (test.field.path.length > 0 && !isThere(parentOf(test.field))) return `the build has nothing at ${test.in}`;
      return said(test.field).some((texts) => saysOne(texts, test.saysNot)) ? `${test.in} says ${shown(test.saysNot)}` : null;
    },
    notForPlayers: (test) => {
      const places = toldToPlayers(things, test.notForPlayers);
      return places.length === 0 ? null : `players read ${shown(test.notForPlayers)} in ${places.map(({ entry, path }) => `${labelOf(entry)}: ${path}`).join('; ')}`;
    },
    none: (test) => {
      const target = test.to === undefined ? null : select.entryOf(test.to);
      if (test.to !== undefined && !target) return `the build has no ${test.to}`;
      const isNamed = ({ name }) => test.named === undefined || (isPhrase(name) && saysOne([{ words: wordsIn(name) }], test.named));
      const found = builtPacks
        .flatMap(({ entries }) => entries)
        .filter((entry) => entry.part === test.none && passes(entry.value, { unless: test.unless }) && isNamed(entry) && (!target || [...textsIn(entry.value)].some((text) => leadsTo(text, entry, target, builtPacks))));
      return found.length === 0 ? null : `the build has ${found.map(labelOf).join('; ')}`;
    },
  };
  return traps.map((trap) => {
    const why = select.entryOf(trap.entry)
      ? trap.tests.map((test) => JUDGE[test.kind](test)).filter((reason) => reason !== null)
      : [`the build has no ${trap.entry}`];
    return { name: trap.name, fault: trap.fault ?? null, page: trap.page, why };
  });
}
