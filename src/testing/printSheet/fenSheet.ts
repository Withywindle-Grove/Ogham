// The invented sheet of page 101 (low-marsh.json) as the fixture pack's layout (scripts/fixtures/m5b-creation.fixture.json)
// would carry it: the same places, with the layout's own keys for the scores, the leaning and the company.
import lowMarsh from './low-marsh.json';

const KEYS: Record<string, string> = { 'scores.GRI': 'scores.GRT', 'scores.LOR': 'scores.LORE', 'scores.CHA': 'scores.CHARM', outlook: 'alignment', company: 'affiliation' };

/** `printed` for the layout "fen-sheet" (07, `printed`). */
export const fenPrinted = {
  ...lowMarsh.printed,
  boxes: (lowMarsh.printed.boxes as Record<string, unknown>[]).map((box) => (typeof box.show === 'string' && KEYS[box.show] ? { ...box, show: KEYS[box.show] } : box)),
};
