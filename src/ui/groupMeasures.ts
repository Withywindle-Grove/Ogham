// The button groups on the page and how each measures itself (ButtonGroup.tsx), so that code which moves a part as a
// node can have its groups measured at once (#1488).
const measures = new WeakMap<Element, () => void>();

/** Keeps a drawn group's measure; the answer takes it away again. */
export function keepMeasure(group: Element, measure: () => void): () => void {
  measures.set(group, measure);
  return () => measures.delete(group);
}

/**
 * Measures the groups inside `root` now. For a part that is moved to another place as a node (a waiting card,
 * waitingCardMoves.ts): a move is no draw, so its groups would measure a frame late and show a cut row until then.
 */
export function measureGroups(root: Element): void {
  for (const group of root.querySelectorAll('.button-group')) measures.get(group)?.();
}
