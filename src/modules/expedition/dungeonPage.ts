// The GM's place page in a dungeon (DT6 of docs/specs/dungeon-turn.md; #952; frame 82-1 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10): what its own tiles say. Pure: the
// page (GmPlacePage.tsx, DungeonPlaceParts.tsx) draws what this returns.
//   * "From the book": the place's read-aloud words (`playerView.text`, 07), shown only where it has them.
//   * Start encounter names a room's one creature: "Start encounter: Bog lurker ×3".
export const DUNGEON_PAGE_WORDS = {
  book: 'From the book',
  readAloud: 'Read aloud.',
  meet: 'Start encounter',
} as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The place's read-aloud words (`playerView.text`), trimmed; null where it has none. */
export function readAloudOf(data: Record<string, unknown> | null | undefined): string | null {
  const view = isRecord(data?.playerView) ? data.playerView : null;
  const text = typeof view?.text === 'string' ? view.text.trim() : '';
  return text || null;
}

/** Start encounter's words: the one creature the room holds by name, else the plain words (the picker asks who). */
export function meetWords(meetables: readonly { name: string; count: string | null }[]): string {
  if (meetables.length !== 1) return DUNGEON_PAGE_WORDS.meet;
  const [one] = meetables;
  const named = !one!.count ? one!.name : /\d*d\d/i.test(one!.count) ? `${one!.name}, ${one!.count}` : `${one!.name} ×${one!.count}`;
  return `${DUNGEON_PAGE_WORDS.meet}: ${named}`;
}
