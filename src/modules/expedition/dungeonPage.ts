// The GM's place page in a dungeon (DT6 of docs/specs/dungeon-turn.md; #952; frame 82-1 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10): what its own tiles say. Pure: the
// page (GmPlacePage.tsx, DungeonPlaceParts.tsx) draws what this returns.
//   * "From the book": the place's read-aloud words (`playerView.text`, 07), shown only where it has them.
export const DUNGEON_PAGE_WORDS = {
  book: 'From the book',
  readAloud: 'Read aloud.',
} as const;

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The place's read-aloud words (`playerView.text`), trimmed; null where it has none. */
export function readAloudOf(data: Record<string, unknown> | null | undefined): string | null {
  const view = isRecord(data?.playerView) ? data.playerView : null;
  const text = typeof view?.text === 'string' ? view.text.trim() : '';
  return text || null;
}
