// Notes already ruled stay quiet (spec setting-format A-D15, ruling A-F8; ⚑ A-6 ruled at sitting B, 2026-12-01).
// A side file beside a pack, `checker-accepts.json`, lists notes the Pack Creator and Francis have ruled on:
//   [{ "note": "<the start of the note's words as the checker prints them>", "entry": "<the entry id it names>",
//      "ruling": "<the ruling or 09 line that accepted it>" }]
// `npm run pack:check` reads it when present: a note or warning whose printed words start with a line's `note` is not
// printed, and the run ends "<n> notes accepted (checker-accepts.json)". A line that matches nothing is itself a note.
// An error is never accepted (A-6: an error means the app would read the pack wrongly), so error lines pass through
// untouched. The app never reads the file (src/modules/library/packBundle.ts leaves it out of a bundle). Notes never
// change the exit code.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKER_ACCEPTS_FILE } from '../src/modules/library/packBundle.ts';

/** A printed line that is an error ("Error: …" among the format notes), which no side file accepts. */
const isError = (line) => /^Error\b/.test(line);
const text = (value) => typeof value === 'string' && value.trim() !== '';

/** The side files in these folders (each once), read: their lines, and a note for each one that can't be used. */
export function readAccepts(folders) {
  const lines = [];
  const notes = [];
  for (const folder of [...new Set(folders)]) {
    const path = join(folder, CHECKER_ACCEPTS_FILE);
    if (!existsSync(path)) continue;
    let list;
    try {
      list = JSON.parse(readFileSync(path, 'utf8'));
    } catch (problem) {
      notes.push(`${path} can't be read (${problem.message}), so it accepts nothing.`);
      continue;
    }
    if (!Array.isArray(list)) {
      notes.push(`${path} is not a list of { note, entry, ruling }, so it accepts nothing.`);
      continue;
    }
    list.forEach((line, index) => {
      if (text(line?.note) && text(line?.entry) && text(line?.ruling)) lines.push({ note: line.note, entry: line.entry, ruling: line.ruling });
      else notes.push(`${path}, line ${index + 1}: needs its note, entry and ruling, so it accepts nothing.`);
    });
  }
  return { lines, notes };
}

/**
 * What one run accepts. `fold` takes a list of notes or warnings as the checker is about to print them and gives back
 * those still to print; `errors` takes a list of errors, returns it unchanged and only remembers a line that names one;
 * `ending` gives the last lines of the run (nothing when no side file is there, so the run is as it was).
 */
export function accepter({ lines, notes }) {
  const used = new Set();
  const onError = new Set();
  let folded = 0;
  const match = (printed) => lines.findIndex((line) => printed.startsWith(line.note));
  const errors = (list) => {
    for (const printed of list) {
      const at = match(printed);
      if (at >= 0) onError.add(at);
    }
    return list;
  };
  return {
    fold(list) {
      if (lines.length === 0) return list;
      return list.filter((printed) => {
        if (isError(printed)) {
          errors([printed]);
          return true;
        }
        const at = match(printed);
        if (at < 0) return true;
        used.add(at);
        folded++;
        return false;
      });
    },
    errors,
    ending() {
      if (lines.length === 0 && notes.length === 0) return [];
      const stale = lines.flatMap((line, at) => {
        if (used.has(at)) return [];
        const which = `"${line.note}" (${line.entry}, ${line.ruling})`;
        return onError.has(at) ? [`accepted note matches only an error, which is never accepted: ${which}`] : [`accepted note no longer appears: ${which}`];
      });
      const all = [...notes, ...stale];
      return [
        ...(all.length > 0 ? ['', `${CHECKER_ACCEPTS_FILE} notes (${all.length}):`, ...all.map((n) => `  - ${n}`)] : []),
        '',
        `${folded} ${folded === 1 ? 'note' : 'notes'} accepted (${CHECKER_ACCEPTS_FILE})`,
      ];
    },
  };
}
