// A toast's Undo, in words (the review of the undo module, nit 3; cs-6). The Undo module in core answers one of three
// endings and shows nothing (src/core/undo.ts; arch1-1, arch1-4); each screen keeps its own toast and its own refresh,
// and takes the words from here, so they are written once. A read that failed says what "nothing to undo" says until
// its own words are ruled (arch1-2; the ⚑ in docs/10-open-questions.md).
import type { CommandResult } from '../core/commands.ts';
import type { CameBack, ChangeTarget, UndoLatest } from '../core/undo.ts';

/**
 * Why a toast's Undo undid nothing, as its error toast says it: "Nothing to undo." when no change was found or the read
 * failed, the command's own words when the undo was refused; null when it was undone.
 */
export function whyNotUndone(undone: UndoLatest): string | null {
  if (undone.kind !== 'undone') return 'Nothing to undo.';
  return undone.result.ok ? null : undone.result.message;
}

/**
 * What a toast's Undo hands an item's shared undo runner (`Run`, which shows a failure itself): the command's own result
 * (with what came back from a partly used give), or a failure that says "There was nothing to undo.".
 */
export function undoRunResult(undone: UndoLatest): CommandResult<CameBack | null> | { ok: false; message: string } {
  return undone.kind === 'undone' ? undone.result : { ok: false, message: 'There was nothing to undo.' };
}

/**
 * The row a command's answer names, as a toast's Undo target (#711): the row (or the first of the rows) it gives back,
 * by its `id`, in `table`. An answer with no id names no row: its id is empty and the Undo finds nothing to undo.
 */
export function rowOf(table: string, value: unknown): ChangeTarget {
  const row: unknown = Array.isArray(value) ? value[0] : value;
  const id = row && typeof row === 'object' && typeof (row as { id?: unknown }).id === 'string' ? (row as { id: string }).id : '';
  return { table, id };
}
