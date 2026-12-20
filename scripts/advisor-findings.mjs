// The advisor findings of a MAIN push, read against the committed list of known ones (dungeon maps retro, finding 7:
// the push of 19 Dec reported 118 warnings where there had been 108, and nobody read the 10 new names). Its own module,
// so scripts/db-push-main.mjs stays a list of steps (review of PR 1449, nit 7). Pure but for readKnownAdvisors.
import { readFileSync } from 'node:fs';

/**
 * The committed list of advisor findings already read and accepted: [{ "name", "object" }], one entry for each finding
 * (two findings with one key need two entries). Kept under scripts/, not supabase/: a change there starts the paid
 * review (.github/workflows/review.yml), and this list is not database code (review of PR 1449, finding 2).
 */
export const KNOWN_ADVISORS = 'scripts/advisors-known.json';

/** The advisor findings, from the JSON line it prints on stdout (CLI 3.4.0: `{"results":[…],"message":"db advisors"}`), or null. */
export function advisorFindings(stdout) {
  for (const line of (stdout ?? '').split('\n').reverse()) {
    try {
      const data = JSON.parse(line);
      const list = Array.isArray(data) ? data : Array.isArray(data?.results) ? data.results : undefined;
      if (list) return list;
    } catch {
      // not the JSON line
    }
  }
  return null;
}

/** The advisor findings counted by level, or null when no JSON line is there. */
export function advisorCount(stdout) {
  const list = advisorFindings(stdout);
  if (!list) return null;
  const count = { total: list.length };
  for (const item of list) {
    const level = String(item?.level ?? 'UNKNOWN').toUpperCase();
    count[level] = (count[level] ?? 0) + 1;
  }
  return count;
}

/** One line of text: runs of white space, line breaks included, become one space. */
const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim();

/**
 * A finding's name and object, as the known list keeps them. The object is tried in order: `schema.name` from its
 * metadata, else its metadata's entity, else its detail (a finding on the project has no table).
 */
export function findingKey(item) {
  const meta = item?.metadata ?? {};
  const object = [meta.schema, meta.name].filter(Boolean).join('.') || meta.entity || item?.detail || '';
  return { name: oneLine(item?.name ?? ''), object: oneLine(object) };
}

/** A key for one name and object; a known entry's go through oneLine too, so a stray space never makes two keys. */
const keyOf = ({ name, object }) => `${oneLine(name)}\u0000${oneLine(object)}`;

/**
 * The findings to name, and the known entries to take off. Counted per key: when more findings share a key than the
 * list holds entries for it, every finding with that key is named, with both counts. A set would hide a second finding
 * on an object already known, such as a function with two signatures (review of PR 1449, finding 1). When the list
 * holds more entries for a key than are found, zero included, the surplus is named, so a spare entry never waits to
 * hide a later finding (delta review of PR 1449, finding 1).
 * Returns { fresh: [{ item, found, known }], gone: [{ name, object, found, known }] }.
 */
export function newFindings(findings, known) {
  const knownCount = new Map();
  for (const entry of known) knownCount.set(keyOf(entry), (knownCount.get(keyOf(entry)) ?? 0) + 1);
  const foundCount = new Map();
  for (const item of findings) foundCount.set(keyOf(findingKey(item)), (foundCount.get(keyOf(findingKey(item))) ?? 0) + 1);
  const fresh = findings
    .map((item) => ({ item, found: foundCount.get(keyOf(findingKey(item))), known: knownCount.get(keyOf(findingKey(item))) ?? 0 }))
    .filter(({ found, known: k }) => found > k);
  const gone = [...new Map(known.map((entry) => [keyOf(entry), entry])).values()]
    .map((entry) => ({ name: oneLine(entry.name), object: oneLine(entry.object), found: foundCount.get(keyOf(entry)) ?? 0, known: knownCount.get(keyOf(entry)) }))
    .filter(({ found, known: k }) => k > found);
  return { fresh, gone };
}

/**
 * One indented report line for a finding: its level, name and object; the counts when some of its key are known; and
 * its detail when more than one shares its key, so two findings on one object can be told apart (delta reviews of PR
 * 1449). A detail that is already the object is not repeated.
 */
const findingLine = ({ item, found, known }) => {
  const { name, object } = findingKey(item);
  const counts = known > 0 ? ` (${found} found, ${known} known)` : '';
  const detail = (known > 0 || found > 1) && item?.detail && oneLine(item.detail) !== object ? `: ${oneLine(item.detail)}` : '';
  return `    ${String(item?.level ?? 'UNKNOWN').toUpperCase()} ${name}${object ? ` ${object}` : ''}${counts}${detail}`;
};

/** Each finding with how many share its key, and none known: for a list that is empty or was not read. */
const unknownAll = (findings) => {
  const found = new Map();
  for (const item of findings) found.set(keyOf(findingKey(item)), (found.get(keyOf(findingKey(item))) ?? 0) + 1);
  return findings.map((item) => ({ item, found: found.get(keyOf(findingKey(item))), known: 0 }));
};

/** Reads the known list from `file`; throws a plain message when it is not a list of { name, object } strings. */
export function readKnownAdvisors(file = KNOWN_ADVISORS) {
  const list = JSON.parse(readFileSync(file, 'utf8'));
  if (!Array.isArray(list)) throw new Error('it is not a JSON list');
  const bad = list.findIndex((entry) => typeof entry?.name !== 'string' || typeof entry?.object !== 'string');
  if (bad >= 0) throw new Error(`entry ${bad + 1} is not { "name": "…", "object": "…" }`);
  return list;
}

/**
 * The report lines naming the advisor findings not on the known list (all of them while it is empty, or when it cannot
 * be read: a finding is never hidden on a guess), then the known entries held more often than found. The driver reads each new one,
 * then adds the accepted ones to the list.
 */
export function newFindingLines(findings, readKnown) {
  const all = unknownAll(findings);
  let known;
  try {
    known = readKnown();
  } catch (error) {
    return [`    The known list (${KNOWN_ADVISORS}) was not read (${oneLine(error.message)}): all ${findings.length} below.`, ...all.map(findingLine)];
  }
  if (known.length === 0) {
    if (findings.length === 0) return ['    No finding to read, and the known list is empty.'];
    return [`    The known list (${KNOWN_ADVISORS}) is empty: all ${findings.length} below. Add the accepted ones after reading them.`, ...all.map(findingLine)];
  }
  const { fresh, gone } = newFindings(findings, known);
  const lines = fresh.length === 0 ? ['    New since the known list: none.'] : [`    New since the known list: ${fresh.length}. Read each; add the accepted ones to ${KNOWN_ADVISORS}:`, ...fresh.map(findingLine)];
  if (gone.length > 0) {
    lines.push(`    On the known list more often than found: ${gone.length}. Take the spare entries off:`);
    for (const { name, object, found, known: k } of gone) lines.push(`    ${name}${object ? ` ${object}` : ''} (${found} found, ${k} known): take ${k - found} off`);
  }
  return lines;
}
