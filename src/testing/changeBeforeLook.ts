// A test stand-in for "someone made another change of the same kind between a write and its look-up" (retro of #651,
// item 3): the first read of the log for changes of `type` waits while `meanwhile` runs, then goes on. A toast that
// keeps its write's event by looking up "the newest change of this kind" would then find the other change.
import { vi } from 'vitest';
import type { Db } from '../core/supabase.ts';

export function changeBeforeLook(db: Db, type: string, meanwhile: () => Promise<unknown>): void {
  const from = db.from.bind(db);
  let armed = true;
  const wrap = (query: object, typed: boolean): object =>
    new Proxy(query, {
      get(target, key) {
        const value: unknown = Reflect.get(target, key);
        if (typeof value !== 'function') return value;
        if (key === 'then' && armed && typed) {
          armed = false;
          return (done: (r: unknown) => unknown, failed?: (e: unknown) => unknown) => meanwhile().then(() => (value as (a: unknown, b: unknown) => unknown).call(target, done, failed));
        }
        // A promise's own methods are not chained further.
        if (key === 'then' || key === 'catch' || key === 'finally') return (value as () => unknown).bind(target);
        return (...args: unknown[]) => {
          const next: unknown = (value as (...a: unknown[]) => unknown).apply(target, args);
          const isType = typed || (key === 'eq' && args[0] === 'type' && args[1] === type);
          return next && typeof next === 'object' ? wrap(next, isType) : next;
        };
      },
    });
  // `from` is typed by the database's table names; this stand-in wraps the log's reads and passes every other one on.
  vi.spyOn(db, 'from').mockImplementation(((table: string) => (table === 'events' ? wrap(from(table as never), false) : from(table as never))) as typeof db.from);
}
