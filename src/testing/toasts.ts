// What the toasts say, for a test that asks whether an action has a toast of its own. Up to three stand at once and a tap
// elsewhere closes none (std-49), so an earlier action's toast may still be there.

/** The words of every toast standing, newest first. */
export const toastWords = () => [...document.querySelectorAll('.toast .toast__text')].map((t) => t.textContent ?? '');

/** The Undo of the newest toast, the one in front; the older ones behind it have their own. */
export function newestUndo(): HTMLElement {
  const undo = [...(document.querySelector('.toast')?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'Undo');
  if (!undo) throw new Error(`No Undo on the newest toast. The toasts say: ${JSON.stringify(toastWords())}`);
  return undo;
}

/** The words of the toasts that came since `before`, a `toastWords()` of then. One of the same words twice counts twice. */
export function newToasts(before: string[]): string[] {
  const left = [...before];
  return toastWords().filter((words) => {
    const at = left.indexOf(words);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  });
}
