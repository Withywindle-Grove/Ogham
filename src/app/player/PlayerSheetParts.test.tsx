// @vitest-environment jsdom
// The full sheet's parts on the Player tab (dec-13 C1; the review of #894, its Important 1). Purposes:
//   While the hosted sheet is still being read, "Opening…" stands in the figures' place, so the screen never silently
//   lacks its parts.
//   When the read fails, the error and Try again stand there, and Try again reads the sheet again.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb } from '../../testing/fakeDb.ts';
import { PlayerSheetParts } from './PlayerSheetParts.tsx';

vi.mock('../services.ts', async () => {
  const { createAppRegistry } = await import('../commandRegistry.ts');
  return { db: null, missingSettings: [], registry: createAppRegistry() };
});

afterEach(() => cleanup());

const user: CurrentUser = { id: 'person-1', roles: {} };

/** The parts as the page draws them: the sheet's own words stand where its figures will. */
function show(db: Db) {
  render(
    <PlayerSheetParts
      db={db}
      user={user}
      characterId="actor-missing"
      campaignId="campaign-1"
      refreshKey={0}
      notices={[]}
      noticesOpen={{ open: false, setOpen: () => undefined }}
      onNoticesCount={() => undefined}
      figures={(figures, status) => <section aria-label="Figures">{figures ? 'read' : status}</section>}
      right={() => null}
      level={null}
      levelTile={() => null}
    />,
  );
  return screen.getByRole('region', { name: 'Figures' });
}

/** A database whose read of the character never answers (a slow connection). */
function slowDb(db: Db): Db {
  return new Proxy(db, {
    get(target, key, receiver) {
      if (key !== 'from') return Reflect.get(target, key, receiver);
      return (table: string) => {
        if (table !== 'actors') return target.from(table as never);
        const chain: Record<string, unknown> = {};
        for (const step of ['select', 'eq', 'in', 'order']) chain[step] = () => chain;
        chain.maybeSingle = () => new Promise(() => undefined);
        return chain;
      };
    },
  }) as Db;
}

describe('the hosted sheet, before its parts arrive', () => {
  it('says Opening… in the figures’ place while the sheet is read', async () => {
    const figures = show(slowDb(createFakeDb().db));
    expect(await within(figures).findByRole('status')).toHaveProperty('textContent', 'Opening…');
  });

  it('says it could not load, with Try again, when the read fails; Try again reads again', async () => {
    const world = createFakeDb();
    const read = vi.spyOn(world.db, 'from');
    const figures = show(world.db);
    expect(await within(figures).findByText("Couldn't load this character. Check your connection and try again.")).toBeTruthy();
    const before = read.mock.calls.filter(([table]) => table === 'actors').length;
    await act(async () => {
      await userEvent.setup().click(within(figures).getByRole('button', { name: 'Try again' }));
    });
    expect(read.mock.calls.filter(([table]) => table === 'actors').length).toBeGreaterThan(before);
    expect(screen.queryAllByText('Opening…').length + screen.queryAllByText(/Couldn't load this character/).length).toBeGreaterThan(0);
  });
});
