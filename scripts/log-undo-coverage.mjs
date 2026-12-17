// Each logged command is undone from the log in a database test (retro of the magic loop, #670, change 1). An Undo
// has two doors, the toast and the log; a test of the toast alone missed a log Undo that left a different state.
// A text check over the test files, run inside supabase/tests/m3-health.test.ts against public.logged_commands: a
// file covers a command when it calls the log's Undo and names the command, by its quoted name or by the name its
// module exports it under. A co-occurrence in one file, not proof that the Undo is of that command: it finds the
// commands no test undoes from the log at all. The ones without such a test today wait on a list in that test.

/** The log's Undo, as a test calls it: the command, or the database function behind it (undo_request_said too). */
const LOG_UNDO = /\b(undoChange|undo_request|undo_request_said|undoActivity|undo_activity)\b/;

const DEFINED = /export\s+const\s+(\w+)\s*=\s*defineCommand\(\s*\{\s*name:\s*'([^']+)'/g;
// A factory given the command's name first: export const showPiece = pieceShowing('place.showPiece', true).
const FACTORY = /export\s+const\s+(\w+)\s*=\s*\w+\(\s*'([a-z][\w]*\.[\w.]+)'/g;

/** The export names of each command in `sources` ({ text }), as a Map from command name to a Set of names. */
export function commandIdentifiers(sources) {
  const ids = new Map();
  for (const { text } of sources) {
    for (const pattern of [DEFINED, FACTORY]) {
      for (const [, id, name] of text.matchAll(pattern)) {
        if (!ids.has(name)) ids.set(name, new Set());
        ids.get(name).add(id);
      }
    }
  }
  return ids;
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether `text` names the command: its name in quotes, or one of its export names as a whole word. An export name
 * that is a field or property (`{ recharge: 1 }`, `line.recharge`) is not the command (#1215).
 */
function names(text, name, ids) {
  if (new RegExp(`['"\`]${escape(name)}['"\`]`).test(text)) return true;
  return [...ids].some((id) => new RegExp(`(?<![.\\w])${escape(id)}\\b(?!\\s*:)`).test(text));
}

/**
 * The commands in `names` no test file covers, sorted. `identifiers` is from commandIdentifiers(); `testFiles` are
 * { path, text }.
 */
export function uncoveredCommands({ names: commandNames, identifiers, testFiles }) {
  const undoing = testFiles.filter(({ text }) => LOG_UNDO.test(text));
  return commandNames
    .filter((name) => !undoing.some(({ text }) => names(text, name, identifiers.get(name) ?? new Set())))
    .sort();
}

/** What is wrong with the waiting list (command name to reason) against the uncovered commands; empty when nothing. */
export function waitingListProblems(uncovered, waiting) {
  const missing = uncovered.filter((name) => !(name in waiting));
  const stale = Object.keys(waiting).filter((name) => !uncovered.includes(name));
  return [
    ...missing.map((name) => `${name}: no database test undoes it from the log (undoChange or undo_request). Write one, or put it on the waiting list with its reason.`),
    ...stale.map((name) => `${name}: on the waiting list, but a database test now undoes it from the log. Take it off the list.`),
  ].sort();
}
