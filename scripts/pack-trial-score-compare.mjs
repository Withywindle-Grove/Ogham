// The right packs against the built ones, field by field (spec pack-creator-test-book, TB4 steps 1 to 4; #1935).
// `compareBuilds` gives { fields, unjudged, matches, members, notes }:
//   fields     one line a field: { verdict, part, role, label, entry, steps, path, page, right, built, whole }. One
//              field is one value: a number, a word, a link, a mark, or one block of text. `verdict` is right,
//              wrong, missing or extra.
//              `entry` is the right packs' entry (null: only the build has it), and `steps` the way to the field in it.
//              `whole` is set on each field of a thing that only one side has: { label }, one object for the whole thing
//   unjudged   the answer sheet's line for each field that it does not judge
//   matches    Map: each entry of the right packs that was matched, and its entry in the built packs
//   members    Map: the same for each thing in a list inside an entry (a trap, a block of book text)
// A field this file does not know is compared as any other ("equal"), so a new field of the format always counts.
import { isIdField, isLinkField, labelOf, linksBetween } from './pack-trial-score-entries.mjs';
import { ALIKE, bestPairs, matchEntries } from './pack-trial-score-match.mjs';
import { picksOf } from './pack-trial-score-select.mjs';
import { isBlock, isEmpty, isObject, nameOf, own, sameShape, squaresOf } from './pack-trial-score-shapes.mjs';
import { evenedOut, pagesOf, readText } from './pack-trial-score-text.mjs';

/** Lists whose order says nothing. A list of links is one too. */
const ANY_ORDER = new Set(['tags', 'weaponTags', 'kinds', 'uses', 'on']);
/** Lists of things that 07 keeps in the book's order: a wrong order is one wrong field. */
const PRINTED_ORDER = new Set(['blocks', 'box', 'treasure', 'hoards', 'sections', 'entries', 'playerActions', 'encounterSequence', 'rows']);
/** What says little about which thing a member is, when its fellows say the same. */
const TELLS_LITTLE = new Set(['id', 'source', 'hoard', 'type', 'kind', 'unit', 'die']);

const isList = Array.isArray;
const shown = (value) => (typeof value === 'string' ? value : JSON.stringify(value));

/** Pairs two lists in their order (the longest run of equal members), and what stands between two pairs, one by one. */
function inOrder(keys, builts, same) {
  const longest = keys.map(() => builts.map(() => 0));
  const at = (i, j) => longest[i]?.[j] ?? 0;
  for (let i = keys.length - 1; i >= 0; i -= 1) {
    for (let j = builts.length - 1; j >= 0; j -= 1) longest[i][j] = same(keys[i], builts[j]) ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
  }
  const pairs = [];
  let [i, j, gapI, gapJ] = [0, 0, 0, 0];
  const closeGap = () => {
    for (let n = 0; gapI + n < i || gapJ + n < j; n += 1) pairs.push([gapI + n < i ? keys[gapI + n] : undefined, gapJ + n < j ? builts[gapJ + n] : undefined]);
  };
  while (i < keys.length && j < builts.length) {
    if (same(keys[i], builts[j])) {
      closeGap();
      pairs.push([keys[i], builts[j]]);
      [i, j] = [i + 1, j + 1];
      [gapI, gapJ] = [i, j];
    } else if (at(i + 1, j) >= at(i, j + 1)) i += 1;
    else j += 1;
  }
  [i, j] = [keys.length, builts.length];
  closeGap();
  return pairs;
}

/** Pairs two lists whose order says nothing: the equal members, then what is left, one by one. */
function inAnyOrder(keys, builts, same) {
  const left = [...builts];
  const pairs = [];
  const unpaired = [];
  for (const key of keys) {
    const found = left.findIndex((built) => same(key, built));
    if (found >= 0) pairs.push([key, left.splice(found, 1)[0]]);
    else unpaired.push(key);
  }
  return [...pairs, ...Array.from({ length: Math.max(unpaired.length, left.length) }, (_, n) => [unpaired[n], left[n]])];
}

/** Whether the second members of some pairs stand in the order of the first ones. */
const inStep = (pairs, keys, builts) => {
  const places = pairs.map(([key, built]) => [keys.indexOf(key), builts.indexOf(built)]).sort((a, b) => a[0] - b[0]);
  return places.every(([, place], i) => i === 0 || places[i - 1][1] < place);
};

export function compareBuilds(keyPacks, builtPacks, sheet) {
  const links = linksBetween(keyPacks, builtPacks);
  let fields = [];
  let unjudged = [];
  const members = new Map();

  /** What a thing says, as words: its ids left out, a link as the thing it names. */
  const wordsOf = (value, field, at, side) => {
    if (TELLS_LITTLE.has(field) || isEmpty(value)) return [];
    if (isList(value)) return value.flatMap((member) => wordsOf(member, field, at, side));
    if (isObject(value)) return Object.entries(value).flatMap(([name, inner]) => wordsOf(inner, name, at, side));
    if (typeof value !== 'string') return [`${field}=${value}`];
    if (isLinkField(field)) return [`${field}=${side === 'key' ? value.split(':').at(-1) : links.keyIdFor(field, value, at)}`];
    return readText(value).words.split(' ');
  };
  /** How much two things say the same, from 0 to 1. */
  const likeness = (key, built, at) => {
    const [a, b] = [wordsOf(key, '', at, 'key'), wordsOf(built, '', at, 'built')];
    if (a.length + b.length === 0) return 1;
    const counts = new Map();
    for (const word of a) counts.set(word, (counts.get(word) ?? 0) + 1);
    let common = 0;
    for (const word of b) {
      if ((counts.get(word) ?? 0) === 0) continue;
      counts.set(word, counts.get(word) - 1);
      common += 1;
    }
    return (2 * common) / (a.length + b.length);
  };

  const sameText = (key, built, at) => {
    const [a, b] = [readText(key), readText(built)];
    return a.words === b.words && a.links.length === b.links.length && a.links.every((link, i) => links.sameTextLink(link, b.links[i], at));
  };
  const sameWord = (field, key, built, at) => {
    // 07 leaves a figure of a creature free: 12 and "12" say the same. Everywhere else a number is not a text.
    if (at.path[0]?.name === 'fields' && (at.key ?? at.built).part === 'statBlocks') return sameText(String(key), String(built), at);
    if (typeof key !== 'string' || typeof built !== 'string') return key === built;
    if (isLinkField(field)) return links.sameLink(field, key, built, at);
    return sameText(key, built, at) || links.sameThing(key, built, at);
  };

  /** `at` is where a value stands: { key, built } (its entries), path, page, whole. */
  const tell = (verdict, at, right, built) => {
    const owner = at.key ?? at.built;
    fields.push({
      verdict,
      part: owner.part,
      role: sheet.roleOf(owner.part, at.key?.id ?? null, at.path),
      label: labelOf(owner),
      entry: at.key,
      steps: at.path,
      path: at.path.map(({ name }) => name).join('.'),
      page: at.page,
      right,
      built,
      whole: at.whole ?? null,
    });
  };
  /** One field, judged by `same`; `right` and `built` as the report shows them. */
  const one = (at, key, built, same, show = shown) => {
    if (isEmpty(key) && isEmpty(built)) return;
    const verdict = isEmpty(key) ? 'extra' : isEmpty(built) ? 'missing' : same ? 'right' : 'wrong';
    // A number and the same number as a text look alike, so the report names the kind.
    const alike = verdict === 'wrong' && typeof key !== typeof built && show(key, 'key') === show(built, 'built');
    const showed = (value, side) => (isEmpty(value) ? null : `${show(value, side)}${alike ? ` (a ${typeof value === 'string' ? 'text' : typeof value})` : ''}`);
    tell(verdict, at, showed(key, 'key'), showed(built, 'built'));
  };

  /** The pairs of two lists of things: the same name or the likest words; a block of book text by its words alone. */
  const pairThings = (keys, builts, at) => {
    const candidates = keys.flatMap((key, i) =>
      builts.map((built, j) => {
        const alike = likeness(key, built, at);
        const name = isBlock(key) || isBlock(built) ? null : nameOf(key);
        const named = name !== null && nameOf(built) !== null && evenedOut(name) === evenedOut(nameOf(built));
        return { key, built, score: [alike + (named ? 1 : 0), -Math.abs(i - j)] };
      }),
    );
    const pairs = bestPairs(candidates.filter(({ score }) => score[0] >= ALIKE)).map(({ key, built }) => [key, built]);
    const [used, usedBuilt] = [new Set(pairs.map(([key]) => key)), new Set(pairs.map(([, built]) => built))];
    return { pairs, missing: keys.filter((key) => !used.has(key)), extra: builts.filter((built) => !usedBuilt.has(built)) };
  };

  const walkThings = (keys, builts, field, at, anyOrder) => {
    const { pairs, missing, extra } = pairThings(keys, builts, at);
    for (const [key, built] of pairs) {
      links.match(key, built);
      members.set(key, built);
    }
    const partOf = new Map(pairs);
    for (const key of keys) walk(key, partOf.get(key), field, at, true);
    for (const built of extra) walk(undefined, built, field, at, true);
    if (missing.length < keys.length && PRINTED_ORDER.has(field) && !anyOrder && !inStep(pairs, keys, builts)) {
      const names = (list, side) => list.filter((member) => pairs.some((pair) => pair[side] === member)).map((member) => (nameOf(member) ?? wordsOf(member, '', at, side === 0 ? 'key' : 'built').slice(0, 4).join(' ')) || 'one with no words').join(' | ');
      tell('wrong', at, `in the order ${names(keys, 0)}`, `in the order ${names(builts, 1)}`);
    }
  };

  const walkList = (keys, builts, field, at, judge) => {
    const anyOrder = judge === 'any order';
    if ([...keys, ...builts].some((member) => typeof member === 'object' && member !== null)) return walkThings(keys, builts, field, at, anyOrder);
    const same = (key, built) => sameWord(field, key, built, at);
    const pairs = anyOrder || isLinkField(field) || ANY_ORDER.has(field) ? inAnyOrder(keys, builts, same) : inOrder(keys, builts, same);
    for (const [key, built] of pairs) one(at, key, built, !isEmpty(key) && !isEmpty(built) && same(key, built), showWord(field, at));
    return undefined;
  };

  const showWord = (field, at) => (value, side) => (isLinkField(field) && typeof value === 'string' ? links.shownId(side, field, value, at[side]) : shown(value));

  /** Whether two values are right together, by the plain comparison. */
  const isRight = (key, built, field, at) => {
    const kept = [fields, unjudged];
    [fields, unjudged] = [[], []];
    judged(key, built, field, at, 'equal');
    const right = fields.every(({ verdict }) => verdict === 'right');
    [fields, unjudged] = kept;
    return right;
  };

  /** Compares two values of one field; either may be left out. `member`: they are members of the list `before` stands at. */
  function walk(key, built, field, before, member = false) {
    // A member goes by the right pack's id and name, which the answer sheet may pick it by.
    const step = { name: field, members: picksOf(key) };
    const at = { ...before, path: [...(member ? before.path.slice(0, -1) : before.path), step] };
    const line = sheet.ruleFor((at.key ?? at.built).part, at.key?.id ?? null, at.path, member);
    const [noKey, noBuilt] = [isEmpty(key), isEmpty(built)];
    // A thing that is not there at all has every field missing, also one that it might have left out.
    if (line?.judge === 'left out means' && !at.whole) return judged(noKey ? line.value : key, noBuilt ? line.value : built, field, at, 'equal');
    if (noKey && noBuilt) return undefined;
    if (line?.judge === 'not judged') return unjudged.push(line);
    if (line?.judge === 'own words') return one(at, key, built, true);
    if (line?.judge === 'one of' && !at.whole) return oneOf([...(noKey ? [] : [key]), ...line.values], key, built, field, at);
    return judged(key, built, field, at, line?.judge ?? null);
  }

  /** A field with more than one right answer; null among them: leaving it out is right too. */
  function oneOf(answers, key, built, field, at) {
    const given = answers.filter((answer) => !isEmpty(answer));
    if (isEmpty(built) ? answers.includes(null) : given.some((answer) => isRight(answer, built, field, at))) tell('right', at, shown(given[0]), shown(built ?? null));
    else tell(isEmpty(built) ? 'missing' : isEmpty(key) ? 'extra' : 'wrong', at, given.map(shown).join(', or '), isEmpty(built) ? null : shown(built));
  }

  function judged(keyGiven, builtGiven, field, before, judge) {
    const [key, built] = sameShape(keyGiven, builtGiven);
    const oneSided = isEmpty(key) || isEmpty(built);
    const value = isEmpty(key) ? built : key;
    const page = pagesOf(own(value, 'source'))[0] ?? before.page;
    const at = { ...before, page };
    const path = at.path.map(({ name }) => name).join('.');
    if (isIdField(field, [(at.key ?? at.built).part, ...at.path.slice(0, -1).map(({ name }) => name)].join('.'))) return one(at, key, built, judge !== 'equal' || key === built);
    if (field === 'source') {
      const [a, b] = [pagesOf(key), pagesOf(built)];
      if (oneSided || a.length > 0) return one(at, key, built, String(a) === String(b));
    }
    if (path.endsWith('vtt.corridors') || path.endsWith('vtt.rooms.squares')) {
      const [a, b] = [squaresOf(key), squaresOf(built)];
      if (a && b) {
        const lone = (some, others) => [...some].filter((square) => !others.has(square)).map((square) => `(${square})`).join(' ');
        const show = (_, side) => (side === 'key' ? `${a.size} squares${lone(a, b) && b.size > 0 ? `, with ${lone(a, b)}` : ''}` : `${b.size} squares${lone(b, a) && a.size > 0 ? `, with ${lone(b, a)}` : ''}`);
        return one(at, key, built, lone(a, b) === '' && lone(b, a) === '', show);
      }
    }
    if (typeof value !== 'object') {
      if (!oneSided && typeof built === 'object') return bothWays(key, built, field, at);
      return one(at, key, built, !oneSided && sameWord(field, key, built, at), showWord(field, at));
    }
    if (!oneSided && (typeof built !== 'object' || isList(key) !== isList(built))) return bothWays(key, built, field, at);
    const inside = oneSided && !at.whole ? { ...at, whole: { path, name: nameOf(value) } } : at;
    if (isList(value)) return walkList(isEmpty(key) ? [] : key, isEmpty(built) ? [] : built, field, inside, judge);
    return walkObject(isEmpty(key) ? {} : key, isEmpty(built) ? {} : built, inside);
  }

  /** Two values of no common shape: all of the right one is missing, and all of the built one extra. */
  function bothWays(key, built, field, at) {
    judged(key, undefined, field, at, null);
    judged(undefined, built, field, at, null);
  }

  function walkObject(key, built, at) {
    const names = Object.keys(key);
    const builtNames = new Map();
    for (const name of Object.keys(built)) {
      const stands = links.fieldFor(names, name, at);
      builtNames.set(builtNames.has(stands) ? name : stands, name);
    }
    for (const name of new Set([...names, ...builtNames.keys()])) {
      if (at.path.length === 0 && name === 'id') continue;
      walk(own(key, name), builtNames.has(name) ? own(built, builtNames.get(name)) : undefined, name, at);
    }
  }

  const matched = keyPacks.map((pack, i) => matchEntries(pack, builtPacks[i], { links, likeness, sheet }));
  const turnedRound = (way) => ({ ...way, from: way.to, to: way.from, fromSquare: own(way, 'toSquare'), toSquare: own(way, 'fromSquare') });
  const compareAll = () => {
    for (const { pairs, missing, extra } of matched) {
      const page = (entry) => entry.pages[0] ?? null;
      const inPrint = [...pairs, ...missing.map((key) => ({ key })), ...extra.map((built) => ({ built }))];
      for (const { key, built, turned } of inPrint) {
        const whole = key && built ? null : { path: '', name: null };
        const turn = turned && own(key.value, 'oneWay') !== true && own(built.value, 'oneWay') !== true;
        walkObject(key?.value ?? {}, turn ? turnedRound(built.value) : (built?.value ?? {}), { key: key ?? null, built: built ?? null, path: [], page: page(key ?? built), whole });
      }
      orderOf(pairs, 'levels', ({ value }) => (own(value, 'vtt') ? 'levels' : null), 'locations');
      orderOf(pairs, 'people of one place', ({ value }) => own(value, 'locationId') ?? null, 'npcs');
    }
  };
  /** The entries whose order in their list says something: a dungeon's levels, lowest first, and the people of a place. */
  const orderOf = (pairs, what, groupOf, part) => {
    const groups = Map.groupBy(pairs.filter(({ key }) => key.part === part && groupOf(key) !== null), ({ key }) => groupOf(key));
    for (const group of groups.values()) {
      const byKey = [...group].sort((a, b) => a.key.index - b.key.index);
      const byBuilt = [...group].sort((a, b) => a.built.index - b.built.index);
      if (byKey.every((pair, i) => pair === byBuilt[i])) continue;
      const at = { key: byKey[0].key, built: byKey[0].built, path: [{ name: `the order of the ${what}`, members: [] }], page: byKey[0].key.pages[0] ?? null };
      tell('wrong', at, byKey.map(({ key }) => key.name).join(' | '), byBuilt.map(({ built }) => built.name).join(' | '));
    }
  };

  // Twice: the first round learns which inner things (a place's rules, a setting's coins) are the same, so that the
  // second one can follow a link to a thing that stands after it.
  compareAll();
  [fields, unjudged] = [[], []];
  compareAll();
  return { fields, unjudged, matches: new Map(matched.flatMap(({ pairs }) => pairs.map(({ key, built }) => [key, built]))), members, notes: matched.flatMap(({ notes }) => notes) };
}
