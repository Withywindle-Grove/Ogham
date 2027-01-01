// A connection that loses every save of a pack (`import_pack` gets no answer, status 0) until `back()`; the app's pauses
// between its own sends pass at once meanwhile. Watch the saves (watchImports.ts) after this, never before: a watch goes on top.
import { vi } from 'vitest';
import type { Db } from '../core/supabase.ts';

export function loseImports(db: Db): { back: () => void } {
  const rpc = db.rpc.bind(db) as unknown as (name: string, args: unknown) => unknown;
  let down = true;
  (db as unknown as { rpc: unknown }).rpc = (name: string, args: unknown) => {
    if (name !== 'import_pack' || !down) return rpc(name, args);
    const lost = Object.assign(Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 }), { setHeader: () => lost as unknown });
    return lost;
  };
  const wait = globalThis.setTimeout;
  const pauses = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms = 0, ...rest: unknown[]) => wait(run, [1000, 3000, 9000].includes(ms) ? 0 : ms, ...rest)) as typeof setTimeout);
  return {
    back: () => {
      down = false;
      pauses.mockRestore();
    },
  };
}
