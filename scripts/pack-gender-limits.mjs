// The pack checker's rule on gender (Francis, 2026-12-30: "Never under any circumstances unless I approve it specifically
// restrict the gender of any race or class"; 07, No gender limits):
// - a field on a class or a kindred, at any depth, that limits gender (`gender`, `sex`, `maleOnly`, `femaleOnly` and the
//   like; `male` with no `female` beside it), as written, under a choice (`byOption`) or by a patch: an error; a patch
//   that changes the `male` or the `female` half of a figure alone is a warning, since the entry may hold the other half;
// - a names table that creation offers with Male names and no Female names, or the other way round, and no partner table
//   for the same kindred under the same choices: an error;
// - a gendered word in the short line (`blurb`, or the older `summary`) of a class or a kindred: a warning, for a person
//   to read, since a book's own words may hold one.
// A limit written in words elsewhere (a class's `restrictions`) is not read.
//
// Used by scripts/check-pack.mjs through scripts/pack-ruled-fields.mjs; tested in scripts/pack-gender-limits.test.mjs.
import { forRacesOf, kindredTables, nameTablesOf } from '../src/modules/characters/kindredTables.ts';
import { entryOptionSpec, optionGate, packChoiceKey, specParts } from '../src/modules/library/optionGate.ts';
import { applyPatches, patchesInPlay, readPatches } from '../src/modules/library/patches.ts';
import { raceByOption } from '../src/modules/library/raceOptions.ts';
import { idsOfEntry } from '../src/modules/library/stack.ts';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isText = (value) => typeof value === 'string' && value.trim() !== '';
const label = (entry) => (isText(entry.id) ? entry.id.trim() : isText(entry.name) ? entry.name.trim() : '(no id)');
const PACK = [{ packId: 'this', name: 'this' }];

/** A part's entries as the app's readers take them. */
const entriesOf = (file, part, kind) =>
  (Array.isArray(file[part]) ? file[part].filter(isObject) : []).map((data) => ({ kind, packId: 'this', packEntryId: label(data), name: isText(data.name) ? data.name : label(data), data }));

/** The file's classes, kindreds, tables and patches, and the patches on a class or a kindred as written. */
function readFile(file) {
  const [classes, races, tables, patchEntries] = [['classes', 'class'], ['races', 'race'], ['tables', 'table'], ['patches', 'patch']].map(([part, kind]) => entriesOf(file, part, kind));
  const holderPatches = (Array.isArray(file.patches) ? file.patches : []).flatMap((patch, i) => {
    const kind = isObject(patch) && isObject(patch.match) && isText(patch.match.kind) ? patch.match.kind.trim() : '';
    if (!['class', 'race'].includes(kind) || !isObject(patch.change)) return [];
    return [{ at: `patches #${i + 1}`, kind, ids: (Array.isArray(patch.match.ids) ? patch.match.ids : []).filter(isText).map((id) => id.trim()), change: patch.change }];
  });
  return { classes, races, tables, patches: readPatches([...classes, ...races, ...tables, ...patchEntries], PACK), holderPatches };
}

/** The choices to read these entries under: none made, then each choice that an entry or a patch names, alone. */
function choicesOf(entries, patches = []) {
  const specs = [...entries.flatMap(({ data }) => [entryOptionSpec(data), ...(isObject(data.byOption) ? Object.keys(data.byOption) : [])]), ...patches.map((p) => p.byOption)];
  const made = new Map([['', {}]]);
  for (const { pack, option, choice } of specs.flatMap((spec) => specParts(spec))) {
    const key = pack ? packChoiceKey(pack, option) : option;
    made.set(`${key}=${choice || 'on'}`, { [key]: choice || 'on' });
  }
  return [...made].map(([said, choices]) => ({ said, choices }));
}

/** An entry's fields under these choices, its own `byOption` read as the app reads it, also while an option keeps it out. */
function fieldsUnder(entry, choices) {
  const { data } = optionGate(entry, choices);
  if (entry.kind !== 'race') return data;
  const { byOption: _read, ...fields } = raceByOption(data, choices);
  return fields;
}

// --- A field that limits gender ---

const MALE = new Set(['male', 'males', 'man', 'men', 'masculine', 'boy', 'boys']);
const FEMALE = new Set(['female', 'females', 'woman', 'women', 'feminine', 'girl', 'girls']);
const GENDER = new Set(['gender', 'genders', 'sex', 'sexes']);
/** Beside a gender's word, these make a limit ("maleOnly", "allowMen", "noWomen"). */
const LIMITS = new Set(['only', 'no', 'not', 'allow', 'allowed', 'require', 'required', 'requires', 'must', 'restricted', 'restrict', 'limit', 'limited', 'lock', 'locked', 'exclude', 'excluded', 'forbid', 'forbidden', 'ban', 'banned', 'bar', 'barred', 'never', 'cannot', 'is', 'for']);
/** The same written as one word ("maleonly", "onlymales", "genderlock"). */
const ONE_WORD = /^(?:(?:fe)?males?only|(?:wo)?m[ae]nonly|only(?:(?:fe)?males?|(?:wo)?men)|gender(?:lock|locked|limit|only))$/;

/** Which gender a word names: 'male', 'female', or '' for none. */
const sideOf = (word) => (MALE.has(word) ? 'male' : FEMALE.has(word) ? 'female' : '');
/** A key's words: "maleOnly", "women_only", "Male only", "requirements[id=oath].gender" (a patch's path, its member left out). */
const keyWords = (key) => key.replace(/\[[^\]]*\]/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

/** A value that sets no limit: nothing, or every gender ("any", both of them in a list). */
function setsNone(value) {
  if (value === undefined || value === null || value === false) return true;
  if (typeof value === 'string') return ['', 'any', 'all', 'both', 'either', 'none'].includes(value.trim().toLowerCase());
  if (!Array.isArray(value)) return false;
  if (value.some((v) => typeof v === 'string' && setsNone(v))) return true;
  const sides = new Set(value.map((v) => (typeof v === 'string' ? sideOf(v.trim().toLowerCase()) : '')));
  return value.length === 0 || (sides.has('male') && sides.has('female'));
}

/** What a key says among its filled siblings: 'limit', 'half' (one gender alone, the other not beside it), or ''. */
function reading(key, siblings) {
  const words = keyWords(key);
  const last = keyWords(key.split('.').at(-1) ?? '');
  const spaced = /[\s-]/.test(key.trim());
  // A name of several words ("Change sex", "change-sex") is a thing's, not a field: only a plain "Male only" counts there.
  if (!spaced && words.some((w) => GENDER.has(w))) return 'limit';
  if (words.some((w) => ONE_WORD.test(w))) return 'limit';
  if (last.length <= 3 && last.some((w) => (spaced ? w === 'only' : LIMITS.has(w))) && last.some((w) => sideOf(w))) return 'limit';
  if (last.length !== 1 || !/^(?:fe)?males?$/.test(last[0])) return '';
  const partner = (other) => {
    const its = keyWords(other.split('.').at(-1) ?? '');
    return its.length === 1 && /^(?:fe)?males?$/.test(its[0]) && sideOf(its[0]) !== sideOf(last[0]);
  };
  return siblings.some(partner) ? '' : 'half';
}

/** Every limiting field of a value, `{ path, half }`. A `byOption` key is a choice's name, never read as a field. */
function limitsIn(value, path = '', names = false) {
  if (Array.isArray(value)) return value.flatMap((member) => limitsIn(member, path));
  if (!isObject(value)) return [];
  const filled = Object.keys(value).filter((key) => !setsNone(value[key]));
  return filled.flatMap((key) => {
    const at = path ? `${path}.${key}` : key;
    const says = names ? '' : reading(key, filled);
    return says ? [{ path: at, half: says === 'half' }] : limitsIn(value[key], at, key === 'byOption');
  });
}

const RULE = 'no class or kindred has a gender limit unless Francis approves that one case (07, No gender limits)';

function fieldFindings({ classes, races, holderPatches }) {
  const found = [...classes, ...races].flatMap((entry) => {
    const at = `${entry.kind === 'class' ? 'classes' : 'races'}: "${entry.packEntryId}"`;
    const seen = new Set();
    return choicesOf([entry]).flatMap(({ said, choices }) =>
      limitsIn(fieldsUnder(entry, choices)).flatMap(({ path }) => {
        if (seen.has(path)) return [];
        seen.add(path);
        return [{ level: 'error', text: `${at}: "${path}"${said ? ` (with ${said})` : ''} limits gender; leave it out: ${RULE}.` }];
      }),
    );
  });
  const patched = holderPatches.flatMap(({ at, change }) =>
    limitsIn(change).map(({ path, half }) =>
      half
        ? { level: 'warning', text: `${at}: "${path}" changes one gender alone; read it: ${RULE}.` }
        : { level: 'error', text: `${at}: "${path}" limits gender; leave it out: ${RULE}.` },
    ),
  );
  return [...found, ...patched];
}

// --- A names table with one gender's names only ---

/** The words by which a longer text says a gender: never "men", which may be a people ("the Marsh Men"). */
const PLAIN = /^(?:(?:fe)?males?|masculine|feminine)$/;
/** The genders a column's heading names: "men" or "girls" only as the whole heading; "M" and "F" only as a pair, or alone among words. */
function columnSides(heading, headings) {
  const words = heading.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  if (words.length !== 1) return new Set(words.filter((w) => PLAIN.test(w)).map(sideOf));
  const [word] = words;
  const letters = headings.map((h) => h.trim().toLowerCase()).filter((h) => /^[a-z]$/.test(h));
  const short = letters.every((h) => h === 'm' || h === 'f') ? { m: 'male', f: 'female' }[word] : undefined;
  return new Set([short ?? sideOf(word)].filter(Boolean));
}
/** The genders a table's name says. */
const nameSides = (name) => new Set(name.toLowerCase().split(/[^a-z]+/).filter((w) => PLAIN.test(w)).map(sideOf));

/** The genders a table gives names for: its filled columns', else (no column is by gender) those its name says. */
function sidesOf(table) {
  const columns = table.columns.map((column, i) => ({ sides: columnSides(column, table.columns), filled: table.rows.some((row) => isText(row.cells[i])) }));
  if (!columns.some((c) => c.sides.size > 0)) return nameSides(table.name);
  return new Set(columns.filter((c) => c.filled).flatMap((c) => [...c.sides]));
}

/** The kindreds of the file, those of other packs that a patch here changes, and those a table here is bound to. */
function kindredsOf({ races, tables, holderPatches }) {
  const mine = new Set(races.flatMap(idsOfEntry));
  const other = [...holderPatches.filter((p) => p.kind === 'race').flatMap((p) => (p.ids.length > 0 ? p.ids : races.length > 0 ? [] : [p.at])), ...tables.flatMap((t) => [forRacesOf(t.data), ...(isObject(t.data.byOption) ? Object.values(t.data.byOption).filter(isObject).map(forRacesOf) : [])].flat())];
  return [...races, ...[...new Set(other)].filter((id) => !mine.has(id)).map((id) => ({ kind: 'race', packId: 'this', packEntryId: id, name: id, data: {} }))];
}

function nameTableFindings(pack) {
  /** Each faulty table by id: the gender it has, the kindreds it is offered to, and the first choice it is seen under. */
  const faults = new Map();
  const kindreds = kindredsOf(pack);
  for (const { said, choices } of choicesOf([...pack.tables, ...pack.races], pack.patches)) {
    const patches = patchesInPlay(pack.patches, choices);
    const inPlay = (entry) => {
      if (!optionGate(entry, choices).inPlay) return [];
      const patched = applyPatches({ ...entry, data: fieldsUnder(entry, choices) }, patches);
      return !patched.removedBy ? [{ ...entry, data: patched.data }] : [];
    };
    const tables = pack.tables.flatMap(inPlay);
    const read = (offered, whom) => {
      const sided = offered.map((table) => ({ id: table.id, sides: sidesOf(table) })).filter((t) => t.sides.size === 1);
      for (const { id, sides } of sided) {
        const [side] = sides;
        if (sided.some((other) => !other.sides.has(side))) continue;
        if (!faults.has(id)) faults.set(id, { side, said, to: new Set() });
        if (whom) faults.get(id).to.add(whom);
      }
    };
    const everyone = nameTablesOf(kindredTables({ data: {} }, tables, PACK));
    const forAll = new Set(everyone.map((t) => t.id));
    read(everyone, '');
    for (const kindred of kindreds.flatMap(inPlay)) {
      const offered = nameTablesOf(kindredTables(kindred, tables, PACK));
      // A kindred with no names of its own gets the tables for every kindred, read above.
      if (offered.length === forAll.size && offered.every((t) => forAll.has(t.id))) continue;
      read(offered, kindred.packEntryId);
    }
  }
  return [...faults].map(([id, { side, said, to }]) => {
    const [has, lacks] = side === 'male' ? ['Male', 'Female'] : ['Female', 'Male'];
    const whom = to.size > 0 ? ` to ${[...to].map((k) => `"${k}"`).join(', ')}` : '';
    return { level: 'error', text: `tables: "${id}": creation offers it${whom}${said ? ` (with ${said})` : ''} with ${has} names and no ${lacks} names; give both, or a list with no gender (07, No gender limits).` };
  });
}

// --- A gendered word in a short line ---

const TRADES = 'boat bow clans crafts ferry fisher gentle herds horse hunts law marks noble oars plough spear states swords tribes watch woods'.split(' ');
/** Words that go together: with both in one line, neither gender is presumed. */
const PAIRS = [
  ...'he/she him/her his/her his/hers himself/herself man/woman men/women male/female males/females boy/girl boys/girls brother/sister brothers/sisters brethren/sisters monk/nun monks/nuns son/daughter sons/daughters father/mother fathers/mothers priest/priestess priests/priestesses'.split(' ').map((pair) => pair.split('/')),
  ...TRADES.flatMap((trade) => [
    [`${trade}man`, `${trade}woman`],
    [`${trade}men`, `${trade}women`],
  ]),
];
/** "priest" alone is a word for anybody. */
const NEUTRAL = new Set(['priest', 'priests']);
const GENDERED = new Set(PAIRS.flat().filter((word) => !NEUTRAL.has(word)));

const wordsOf = (text) => text.split(/[^\p{L}]+/u).filter(Boolean);
/** A word without its plural "s", so that "Monks" is the Reed Monk's own word. */
const single = (word) => word.toLowerCase().replace(/s$/, '');

function genderedWords(line, names) {
  const words = wordsOf(line);
  const there = new Set(words.map((w) => w.toLowerCase()));
  const own = new Set(names.flatMap(wordsOf).map(single));
  const paired = (word) => PAIRS.some((pair) => pair.includes(word) && pair.every((w) => there.has(w)));
  return [...new Set(words.filter((w) => GENDERED.has(w.toLowerCase()) && !own.has(single(w)) && !paired(w.toLowerCase())))];
}

function shortLineFindings({ classes, races, holderPatches }) {
  const said = (at, field, line, names) => {
    const found = isText(line) ? genderedWords(line, names) : [];
    return found.length === 0 ? [] : [{ level: 'warning', text: `${at}: ${field} says ${found.map((w) => `"${w}"`).join(', ')}; read the line: it may not presume a gender (07, No gender limits).` }];
  };
  const holders = [...classes, ...races];
  const own = holders.flatMap((entry) => {
    const at = `${entry.kind === 'class' ? 'classes' : 'races'}: "${entry.packEntryId}"`;
    const lines = new Map();
    for (const { choices } of choicesOf([entry])) {
      const data = fieldsUnder(entry, choices);
      const field = isText(data.blurb) ? 'blurb' : 'summary';
      if (isText(data[field])) lines.set(data[field], field);
    }
    return [...lines].flatMap(([line, field]) => said(at, field, line, [entry.name]));
  });
  const patched = holderPatches.flatMap(({ at, kind, ids, change }) => {
    // The names of the entries it changes; an entry of another pack is known by its id alone.
    const names = [...ids, ...holders.filter((h) => h.kind === kind && idsOfEntry(h).some((id) => ids.includes(id))).map((h) => h.name)];
    return ['blurb', 'summary'].flatMap((field) => said(at, field, change[field], names));
  });
  return [...own, ...patched];
}

/** Every finding on gender in one file, `{ level: 'error' | 'warning', text }`. Never throws. */
export function genderFindings(file) {
  if (!isObject(file)) return [];
  const pack = readFile(file);
  return [...fieldFindings(pack), ...nameTableFindings(pack), ...shortLineFindings(pack)];
}
