// private.place_chain in a new migration (retro of the Scene build, #2235). The function walks up a place's chain by what
// players may read, so it stops at a place whose parent the pack keeps for the GM. A rule that must know the whole chain
// (the way of exploring, whether a rule belongs to the group's place) is then wrong at such a place, and nothing says so:
// this fault came back within two days. private.place_chain_whole walks the whole chain.
// It refuses, in a new migration, a call of private.place_chain outside comments. `-- place-chain-ok: <reason>` at the end
// of the call's line, or on the comment lines just above it, allows that one call: the reason says why the chain players
// may read is right there (what players are sent, for one). The function's own definition and grants are no call. Not
// covered: a call with no schema before it, quoted names, and SQL put together at run time. A call written inside quoted
// text is read too, and so is the second function of one grant: mark it, or give it a grant of its own.
// "New", and how the marker reaches, are as in scripts/migration-btrim.mjs. Part of `npm run check` (so of the pre-commit
// hook) and `npm run check:quick`. It fetches nothing itself. Without origin/main it passes with a note.
import { pathToFileURL } from 'node:url';
import { lineOf, markedProblems, withoutComments } from './migration-btrim.mjs';
import { newMigrations } from './migration-realtime-writes.mjs';
import { MIGRATIONS } from './migrations-pending.mjs';

const MARKER = /--\s*place-chain-ok:(.*?)\r?$/;
const CALL = /(?<!\bfunction\s+(?:if\s+exists\s+)?)\bprivate\s*\.\s*place_chain\s*\(/gi;

/** The calls of private.place_chain in a migration's text: their line numbers, in order. */
export function placeChainCalls(text) {
  const live = withoutComments(text);
  return [...live.matchAll(CALL)].map((match) => lineOf(live, match.index));
}

/** The calls of one new migration that no marker allows, one plain line each. */
export const fileProblems = (file, text) =>
  markedProblems(file, text, {
    calls: placeChainCalls,
    marker: MARKER,
    markerName: 'place-chain-ok:',
    words:
      'private.place_chain() follows only the parents that players may read, so it misses a chain the pack keeps for the ' +
      'GM. Use private.place_chain_whole() for the whole chain, or add "-- place-chain-ok: <why the chain players may ' +
      'read is right>" on the line above the call or at the end of its line.',
  });

/** Runs the check; returns the exit code. */
export function run({ cwd = process.cwd(), log = console.log, error = console.error, exceptions } = {}) {
  const found = newMigrations({ cwd, exceptions });
  if (found === null) {
    log('private.place_chain in new migrations: no origin/main here (run git fetch origin), so nothing to compare with.');
    return 0;
  }
  const problems = found.fresh.flatMap((file) => fileProblems(`${MIGRATIONS}${file}`, found.texts.get(file)));
  for (const problem of problems) error(problem);
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = run();
}
