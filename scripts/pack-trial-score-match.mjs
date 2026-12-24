// Which entry of the built pack is which entry of the right pack (spec pack-creator-test-book, TB4 step 1; #1935).
// Entries match inside one pack and one part, by these rules in this order, each on what the rule before it left:
//   locations        a level by its name; then a place by its level and its map key; then by its name
//   routes           by their two ends, whichever way round
//   images           by type, page and places; then by title
//   everything else  by the printed name; an entry with no name by its words
// Two candidates: the nearer page wins, then the likelier words; the report says so. Two additions to the spec's rules:
// a level the build named another way is known by its rooms' keys, and a pack's one rules set needs no name.
import { labelOf } from './pack-trial-score-entries.mjs';
import { nameOf, own } from './pack-trial-score-shapes.mjs';
import { evenedOut } from './pack-trial-score-text.mjs';

/** Two members of a list, or two entries, are the same thing when at least half of what they say is the same. */
export const ALIKE = 0.5;
const FAR = 1e6;

/** Pairs from candidates { key, built, score: [numbers, the greatest first] }, the best first, each side used once. */
export function bestPairs(candidates) {
  const left = new Set();
  const right = new Set();
  const byScore = (a, b) => {
    for (const [i, score] of a.score.entries()) if (score !== b.score[i]) return b.score[i] - score;
    return 0;
  };
  return [...candidates].sort(byScore).filter(({ key, built }) => {
    if (left.has(key) || right.has(built)) return false;
    left.add(key);
    right.add(built);
    return true;
  });
}

const apart = (a, b) => (a.length === 0 || b.length === 0 ? FAR : Math.min(...a.flatMap((page) => b.map((other) => Math.abs(page - other)))));

/** A place's level: the nearest place above it that has a map, else the place it sits in. */
function levels(entries) {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const parentOf = (entry) => byId.get(own(entry.value, 'parentId')) ?? null;
  const levelOf = (entry) => {
    const seen = new Set([entry]);
    for (let above = parentOf(entry); above && !seen.has(above); above = parentOf(above)) {
      if (own(above.value, 'vtt')) return above;
      seen.add(above);
    }
    return parentOf(entry);
  };
  const levelByEntry = new Map(entries.map((entry) => [entry, levelOf(entry)]));
  return { levelOf: (entry) => levelByEntry.get(entry), isLevel: new Set(levelByEntry.values()) };
}

/** A room has two crops, its read-aloud box and its whole text. A swap of the two changes nothing that is judged. */
const isCrop = (entry) => own(entry.value, 'type') === 'crop';

const keyOf = (entry) => {
  const key = own(entry.value, 'key');
  return key === undefined || key === null ? '' : evenedOut(String(key));
};

/**
 * The matches of two packs of one id: { pairs: [{ key, built, turned }], missing, extra, notes }. `turned`: a way the
 * build wrote from its other end. `links` learns each match (pack-trial-score-entries.mjs); `likeness` says how much
 * two values say the same; `sheet` may give a name other right answers.
 */
export function matchEntries(keyPack, builtPack, { links, likeness, sheet }) {
  const pairs = [];
  const notes = [];
  const keyLeft = new Set(keyPack.entries);
  const builtLeft = new Set(builtPack.entries);

  const take = (key, built, turned = false) => {
    pairs.push({ key, built, turned });
    keyLeft.delete(key);
    builtLeft.delete(built);
    links.match(key.value, built.value);
  };
  /** One rule: pairs what is left of a part where `same(key, built)`, the nearer page first. */
  const rule = (part, same, turned = () => false) => {
    const keys = [...keyLeft].filter((entry) => entry.part === part);
    const builts = [...builtLeft].filter((entry) => entry.part === part);
    const candidates = keys.flatMap((key) => builts.filter((built) => same(key, built)).map((built) => ({ key, built })));
    const rivals = (side, entry) => candidates.filter((candidate) => candidate[side] === entry);
    const scored = candidates.map(({ key, built }) => {
      const alone = rivals('key', key).length === 1 && rivals('built', built).length === 1;
      return { key, built, score: alone ? [0, 0, 0] : [-apart(key.pages, built.pages), likeness(key.value, built.value, { key, built }), -Math.abs(key.index - built.index)] };
    });
    for (const { key, built } of bestPairs(scored)) {
      const others = [...rivals('key', key).filter((other) => other.built !== built).map((other) => other.built), ...rivals('built', built).filter((other) => other.key !== key).map((other) => other.key)];
      if (others.length > 0 && !isCrop(key)) {
        const nearer = others.every((other) => apart(key.pages, built.pages) < apart(builts.includes(other) ? key.pages : built.pages, other.pages));
        notes.push(`Two candidates: ${labelOf(key)} was matched with the built "${built.name ?? built.id}"${built.pages.length > 0 ? ` of page ${built.pages[0]}` : ''}. ${nearer ? 'The nearer page won.' : 'The pages did not decide; the likelier words did.'}`);
      }
      take(key, built, turned(key, built));
    }
  };

  const namesOf = (key) => {
    const field = ['name', 'title'].find((name) => own(key.value, name) !== undefined);
    const line = field ? sheet.ruleFor(key.part, key.id, [{ name: field, members: [] }]) : null;
    return [key.name, ...(line?.judge === 'one of' ? line.values : [])].filter((name) => typeof name === 'string').map(evenedOut);
  };
  const sameName = (key, built) => built.name !== null && namesOf(key).includes(evenedOut(built.name));

  const matchPlaces = () => {
    const right = levels(keyPack.entries.filter((entry) => entry.part === 'locations'));
    const made = levels(builtPack.entries.filter((entry) => entry.part === 'locations'));
    const levelOfBuilt = () => new Map(pairs.map(({ key, built }) => [key, built]));
    rule('locations', (key, built) => right.isLevel.has(key) && made.isLevel.has(built) && sameName(key, built));
    const roomKeys = (side, level) => [...(side === right ? keyLeft : builtLeft)].filter((entry) => side.levelOf(entry) === level && keyOf(entry) !== '').map(keyOf);
    rule('locations', (key, built) => {
      if (!right.isLevel.has(key) || !made.isLevel.has(built)) return false;
      const [keys, builts] = [roomKeys(right, key), roomKeys(made, built)];
      return keys.length > 0 && keys.filter((room) => builts.includes(room)).length > Math.max(keys.length, builts.length) / 2;
    });
    const builtLevel = levelOfBuilt();
    rule('locations', (key, built) => {
      if (keyOf(key) === '' || keyOf(key) !== keyOf(built)) return false;
      const [level, itsLevel] = [right.levelOf(key), made.levelOf(built)];
      return level ? builtLevel.get(level) === itsLevel : !itsLevel;
    });
    rule('locations', sameName);
  };

  const end = (key, built, from, to) => typeof own(key.value, from) === 'string' && typeof own(built.value, to) === 'string' && links.sameLink(from, key.value[from], built.value[to], { key, built });
  const straight = (key, built) => end(key, built, 'from', 'from') && end(key, built, 'to', 'to');
  const across = (key, built) => end(key, built, 'from', 'to') && end(key, built, 'to', 'from');

  const samePicture = (key, built) => {
    const places = (entry) => [own(entry.value, 'locationIds') ?? []].flat();
    const [here, there] = [places(key), places(built)];
    return (
      own(key.value, 'type') === own(built.value, 'type') &&
      key.pages.some((page) => built.pages.includes(page)) &&
      (here.length === 0 ? there.length === 0 : here.some((id) => there.some((other) => links.sameLink('locationIds', id, other, { key, built }))))
    );
  };

  matchPlaces();
  const parts = [...new Set(keyPack.entries.map((entry) => entry.part))].filter((part) => part !== 'locations');
  // The ways and the pictures lean on the places, which are matched by now; nothing leans on the order of the others.
  for (const part of parts) {
    if (part === 'routes') rule(part, (key, built) => straight(key, built) || across(key, built), (key, built) => !straight(key, built));
    if (part === 'images') rule(part, samePicture);
    rule(part, sameName);
    rule(part, (key, built) => nameOf(key.value) === null && built.name === null && part !== 'routes' && likeness(key.value, built.value, { key, built }) >= ALIKE);
    const one = (pack) => pack.entries.filter((entry) => entry.part === part).length === 1;
    if (part === 'rulesSets' && one(keyPack) && one(builtPack)) rule(part, () => true);
  }
  return { pairs, missing: [...keyLeft], extra: [...builtLeft], notes };
}
