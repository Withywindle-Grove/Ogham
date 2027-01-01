// A read that fails, or that never ends, while one of the Magic tab's pop-ups stands (review of PR 2182, findings 9 and
// 10), for the layout checks, with &unread=… beside the pop-up's own world: `party`, "Who it goes on" cannot read the
// party; `lines`, "Copy a spell" cannot read what the character carries, and `linesSlow`, it waits for it (both only in
// the GM's view: a player's device has the lines already); `standing`, the patron's standing cannot be read, on every
// screen, and `standingLight`, so too, with "Ward of the fen" a spell that makes light (the light ring's pop-up). The
// app's other reads of the same table answer. Also (#2324) `sell`, Sell cannot read the pack, and `library`, a new campaign cannot read
// the library. And (#2515) `giveXp` and `shareXp`: Give to and Who shares cannot read who takes part.
// `&refusable=1` (#2280): the tables and calls that `window.__refused` names get no answer from then on, so a page can open
// first and fail later; `&refused=<name>,<name>` names them from the start.
import type { FakeWorld } from './fakeDb.ts';

declare global {
  interface Window {
    __refused?: string[];
  }
}

const FAILED = 'Failed to fetch';
const READS: Record<string, { table: keyof FakeWorld['tables']; popUp: string; slow?: true }> = {
  party: { table: 'character_statuses', popUp: '.who-goes-on' },
  lines: { table: 'inventory_lines', popUp: '.spell-books--copy' },
  linesSlow: { table: 'inventory_lines', popUp: '.spell-books--copy', slow: true },
  sell: { table: 'inventory_lines', popUp: '.dialog[aria-label="Sell…"]' },
  giveXp: { table: 'sessions', popUp: '.give-xp' },
  shareXp: { table: 'sessions', popUp: '.share-xp' },
  library: { table: 'packs', popUp: '.new-campaign' },
};

/** A request that fails, whatever is asked of it before it is awaited. */
function noAnswer(): unknown {
  const answer = Promise.resolve({ data: null, error: { message: FAILED }, status: 400 });
  const chain: unknown = new Proxy(() => undefined, { get: (_, key) => (key === 'then' ? answer.then.bind(answer) : () => chain), apply: () => chain });
  return chain;
}
export function refuseNamed(world: FakeWorld, query: URLSearchParams) {
  window.__refused = query.get('refused')?.split(',') ?? [];
  const from = world.db.from.bind(world.db) as (table: string) => unknown;
  const rpc = world.db.rpc.bind(world.db) as (name: string, ...rest: unknown[]) => unknown;
  const refused = (name: string) => window.__refused?.includes(name) === true;
  Object.assign(world.db, {
    from: (table: string) => (refused(table) ? noAnswer() : from(table)),
    rpc: (name: string, ...rest: unknown[]) => (refused(name) ? noAnswer() : rpc(name, ...rest)),
  });
}

export function addUnread(world: FakeWorld, flag: string) {
  // `invites` (#2461): the GM's Players page cannot read its invites.
  if (flag === 'invites') return world.failTable('invites', FAILED);
  // `clock`, `fields` (#2509): the GM's Rules page cannot read the clock, or the character fields.
  if (flag === 'clock') return world.failTable('campaign_clocks', FAILED);
  if (flag === 'fields') return world.failTable('field_definitions', FAILED);
  if (flag === 'standing' || flag === 'standingLight') {
    const ward = world.tables.library_entries.find((e) => e.kind === 'spell' && e.name === 'Ward of the fen');
    if (flag === 'standingLight' && ward) ward.data = { ...(ward.data as object), lightTypeId: 'fen-glow' };
    return world.failTable('patron_standings', FAILED);
  }
  const read = READS[flag];
  if (!read) return;
  const real = world.db.from.bind(world.db) as unknown as (table: string) => object;
  (world.db as unknown as { from: unknown }).from = (table: string) => {
    if (table !== read.table || !document.querySelector(read.popUp)) return real(table);
    if (read.slow) return Object.assign(real(table), { then: () => new Promise(() => undefined) });
    world.failTable(read.table, FAILED);
    const failing = real(table);
    world.failTable(read.table, null);
    return failing;
  };
}
