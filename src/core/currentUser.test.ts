import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadCurrentUser } from './currentUser.ts';
import { watchSession } from './auth.ts';
import { createFakeDb } from '../testing/fakeDb.ts';

type GetUser = Awaited<ReturnType<ReturnType<typeof createFakeDb>['db']['auth']['getUser']>>;

/** A world with one GM signed in, and a server check of the session that answers only when the test says. */
function world() {
  const w = createFakeDb();
  const gm = w.addPerson('wren@lantern.example', 'Wren');
  const campaign = w.addCampaign('Bog lurker hunt', gm);
  w.signInAs(gm);
  const tables: string[] = [];
  const from = w.db.from.bind(w.db);
  vi.spyOn(w.db, 'from').mockImplementation(((table: string) => {
    tables.push(table);
    return from(table as never);
  }) as unknown as typeof w.db.from);
  let answer: (value: GetUser) => void = () => {};
  vi.spyOn(w.db.auth, 'getUser').mockImplementation(() => new Promise<GetUser>((resolve) => (answer = resolve)));
  return { w, gm, campaign, tables, answer: (value: GetUser) => answer(value) };
}

afterEach(() => vi.restoreAllMocks());

// SB-7 (docs/specs/speed-batch.md): start-up no longer waits for the server's check before its first read.
describe('loading the signed-in person', () => {
  it('starts the members read before the server has checked the session, and gives the roles once it agrees', async () => {
    const { w, gm, campaign, tables, answer } = world();
    let done = false;
    const loading = loadCurrentUser(w.db).then((user) => {
      done = true;
      return user;
    });
    await vi.waitFor(() => expect(tables).toEqual(['members']));
    expect(done).toBe(false);
    answer({ data: { user: { id: gm } }, error: null } as GetUser);
    expect(await loading).toEqual({ id: gm, roles: { [campaign]: 'gm' }, retired: [] });
  });

  it('gives no one when the server says the session has ended, and the app is signed out', async () => {
    const { w, tables, answer } = world();
    const seen: Array<string | null> = [];
    const stop = watchSession(w.db, (userId) => seen.push(userId));
    const loading = loadCurrentUser(w.db);
    await vi.waitFor(() => expect(tables).toEqual(['members']));
    // As Supabase does when the server no longer knows the session: it removes the kept session and says SIGNED_OUT.
    w.loseStoredSession();
    w.emitAuthEvent('SIGNED_OUT', null);
    answer({ data: { user: null }, error: { name: 'AuthSessionMissingError', message: 'Auth session missing!' } } as unknown as GetUser);
    expect(await loading).toBeNull();
    await vi.waitFor(() => expect(seen.at(-1)).toBeNull());
    stop();
  });

  it('gives no one, and reads nothing, when the device keeps no session', async () => {
    const { w, tables } = world();
    w.loseStoredSession();
    expect(await loadCurrentUser(w.db)).toBeNull();
    expect(tables).toEqual([]);
  });
});
