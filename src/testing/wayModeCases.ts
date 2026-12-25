// The one case table of a way's `mode` (#1661; pf G-308; cs-36): what a pack writes, and what is read of it. The app's two
// readers run it (src/modules/library/routes.test.ts: `routeWays` and `readWaysOn`), and so does
// src/testing/scenarios/sceneSuggestions.scenario.ts on the stand-in and on the real database (private.route_ways).
import type { RouteWay } from '../modules/library/routes.ts';

const CASES: { what: string; written?: unknown; read?: RouteWay['mode'] }[] = [
  { what: 'on foot', written: 'dungeon', read: 'dungeon' },
  { what: 'across the fen', written: 'wilderness', read: 'wilderness' },
  { what: 'by raft', written: 'waterborne', read: 'waterborne' },
  { what: 'none named' },
  { what: 'another word', written: 'swamp' },
  { what: 'another spelling', written: 'Dungeon' },
  { what: 'spaces round it', written: ' dungeon ' },
  { what: 'an empty word', written: '' },
  { what: 'a number', written: 3 },
  { what: 'nothing', written: null },
  { what: 'a list', written: ['dungeon'] },
];

const way = (what: string, i: number) => ({ by: `way-${i}`, name: what, value: 1, unit: 'turn' });

/** A route's `travel` with every case as a way of moving, as a pack writes it. */
export const MODES_WRITTEN = CASES.map((c, i) => ({ ...way(c.what, i), ...('written' in c ? { mode: c.written } : {}) }));
/** The same as every reader has it. */
export const MODES_READ: RouteWay[] = CASES.map((c, i) => ({ ...way(c.what, i), ...(c.read ? { mode: c.read } : {}) }));
