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
 * The row a command answered it wrote (FX3-15, #849), as its toast's Undo target: the one convention for "no row" is
 * null (a refused command, or a change that wrote none), never an empty id; an Undo on null says "Nothing to undo".
 */
export function answeredRow(result: { ok: boolean; target?: ChangeTarget | null }): ChangeTarget | null {
  return result.ok ? (result.target ?? null) : null;
}

/** A toast's Undo on the row its command answered: nothing to undo when it answered none, never a search of every row. */
export function undoAnswered(undo: (on: ChangeTarget) => Promise<UndoLatest>, on: ChangeTarget | null | undefined): Promise<UndoLatest> {
  return on ? undo(on) : Promise.resolve({ kind: 'nothing' });
}

/**
 * A command's write for a screen's shared runner (`Run`, which hands back only done or not), keeping the row the command
 * answered (FX3-15, #849) for its toast's Undo: `row()` after the write, null before it or when it answered none.
 */
export function keepingRow<R extends { ok: boolean; target?: ChangeTarget | null }>(write: () => Promise<R>): { write: () => Promise<R>; row: () => ChangeTarget | null } {
  let on: ChangeTarget | null = null;
  return {
    write: async () => {
      const result = await write();
      on = answeredRow(result);
      return result;
    },
    row: () => on,
  };
}
