// Keeping a map's picture with a pack (B14, library.addPicture). Invented pack and map only. In plain words:
//   * the pack's owner keeps the picture at <pack id>/<map id>;
//   * when the storage rules refuse the write (someone else's pack), the command says it isn't allowed, not "check
//     your connection" (the database test of every command checks a refusal comes from the access rules);
//   * when the bucket refuses the picture's type, the command says to try another type;
//   * a printed sheet's page has a name of its own, <pack id>/sheet!<image id>, which no other picture can take;
//   * a picture lost on the way is sent again after a pause; one refused is sent once (#2015).
import { createClient } from '@supabase/supabase-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPicture, type PackPicture, PICTURE_LOST } from './packPictures.ts';

const chart = () => new Blob(['a chart'], { type: 'image/png' });
/** The next turn on real time, also while the timers are fake (reading a picture's bytes runs on real time). */
const realTimeout = globalThis.setTimeout;
const nextTurn = (run: () => void) => realTimeout(run, 0);

describe("a map's picture kept with its pack", () => {
  let world: FakeWorld;
  let owner: string;
  let other: string;

  beforeEach(() => {
    world = createFakeDb();
    owner = world.addPerson('priya@lantern.example', 'Priya');
    other = world.addPerson('sam@lantern.example', 'Sam');
    world.tables.packs.push({ id: 'pack-marsh', owner_user_id: owner, campaign_id: null, name: 'The Marsh', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' });
  });

  afterEach(() => vi.useRealTimers());

  // Purpose: the owner's picture is kept at <pack id>/<map id>.
  it("the pack's owner keeps it", async () => {
    world.signInAs(owner);
    const done = await addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, picture: { kind: 'map', id: 'harbour-chart' }, image: chart() });
    expect(done.ok).toBe(true);
    expect(world.files.has('pack-files/pack-marsh/harbour-chart')).toBe(true);
  });

  // Purpose: a write the storage rules refuse is reported as not allowed, so it reads as a refusal, not a lost connection.
  it('a write the storage rules refuse is not allowed, not a connection failure', async () => {
    world.signInAs(other);
    const done = await addPackPicture.run(world.db, { id: other, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, picture: { kind: 'map', id: 'harbour-chart' }, image: chart() });
    expect(done).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(world.files.has('pack-files/pack-marsh/harbour-chart')).toBe(false);
  });

  // Purpose (#454): a picture refused for its type says so, not "check your connection".
  it('a picture of a type the bucket refuses says to try another', async () => {
    world.signInAs(owner);
    const image = new Blob(['a chart'], { type: 'image/svg+xml' });
    const done = await addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, picture: { kind: 'map', id: 'harbour-chart' }, image });
    expect(done).toMatchObject({ ok: false, message: "That type of picture can't be saved. Try a JPEG or PNG." });
  });

  // Purpose (PRS2 of spec print-sheets): a printed sheet's page is kept under a name of its own, beside a map and an art
  // picture that keep their ids as names, though all three have the same id.
  it("a sheet's page has its own name, and a map and art keep theirs", async () => {
    world.signInAs(owner);
    const keep = (kind: PackPicture['kind'], words: string) =>
      addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, picture: { kind, id: 'front' }, image: new Blob([words], { type: 'image/jpeg' }) });
    for (const kind of ['map', 'sheet'] as const) expect((await keep(kind, kind)).ok, kind).toBe(true);
    expect(await world.files.get('pack-files/pack-marsh/front')?.text()).toBe('map');
    expect(await world.files.get('pack-files/pack-marsh/sheet!front')?.text()).toBe('sheet');
    expect((await keep('art', 'art')).ok).toBe(true);
    expect(await world.files.get('pack-files/pack-marsh/front')?.text()).toBe('art');
    expect(await world.files.get('pack-files/pack-marsh/sheet!front')?.text()).toBe('sheet');
  });

  // Purpose (hard rule 5): players are to read the names that start with "sheet!" (PRS3), so no picture of any kind can be
  // kept with an id that spells one: an id no pack can hold is refused, and nothing is stored.
  it('refuses an id that could spell a sheet’s name, whatever the picture is', async () => {
    world.signInAs(owner);
    for (const kind of ['map', 'art', 'sheet'] as const) {
      for (const id of ['sheet!front', ' sheet!front', 'Sheet!front', 'front ', 'a/sheet!front', '']) {
        const done = await addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, picture: { kind, id }, image: chart() });
        expect(done.ok, `${kind} "${id}"`).toBe(false);
      }
    }
    expect(world.files.size).toBe(0);
  });

  /** The owner's save, with Storage giving `errors` in turn before it takes the picture; the pauses pass at once. */
  async function saveWhile(errors: { message: string; status?: number; statusCode?: string }[]) {
    world.signInAs(owner);
    const from = world.db.storage.from.bind(world.db.storage);
    let sends = 0;
    vi.spyOn(world.db.storage, 'from').mockImplementation((bucket) => {
      const real = from(bucket);
      const upload = real.upload.bind(real);
      return Object.assign(real, {
        upload: (...sent: Parameters<typeof upload>) => {
          const error = errors[sends++];
          return error ? Promise.resolve({ data: null, error }) : upload(...sent);
        },
      });
    });
    vi.useFakeTimers();
    const saving = addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, picture: { kind: 'map', id: 'harbour-chart' }, image: chart() });
    await vi.runAllTimersAsync();
    return { done: await saving, sends };
  }

  // Purpose (#2015): a picture lost once on the way is sent again by itself, and is kept.
  it('a picture lost once is sent again and kept', async () => {
    const { done, sends } = await saveWhile([{ message: 'Failed to fetch' }]);
    expect(done.ok).toBe(true);
    expect(sends).toBe(2);
    expect(world.files.has('pack-files/pack-marsh/harbour-chart')).toBe(true);
  });

  // Purpose (#2015): a picture lost at every try says it couldn't be saved, so the person can try later.
  it('a picture lost at every try says so', async () => {
    const { done, sends } = await saveWhile(Array.from({ length: 9 }, () => ({ message: 'SlowDown', status: 503 })));
    expect(done).toMatchObject({ ok: false, message: PICTURE_LOST });
    expect(sends).toBe(4);
  });

  // Purpose (#2015): a picture over the bucket's limit is sent once, and the words say its size is the reason.
  it('a picture that is too large is sent once and says so', async () => {
    const { done, sends } = await saveWhile([{ message: 'The object exceeded the maximum allowed size', status: 400, statusCode: '413' }]);
    expect(done).toMatchObject({ ok: false, message: 'That picture is too large to save. Choose one under 10 MB.' });
    expect(sends).toBe(1);
  });

  // Purpose (#2015, the cause found): the browser lost the connection part way through a picture and could not wind its
  // body back to send it again. The second try is a whole new request: a new body, with every byte of the picture, sent
  // through the real Storage library.
  it('the second try is a fresh request with the whole picture', async () => {
    const requests: { request: unknown; body: FormData; bytes: string }[] = [];
    const fetch = vi.fn(async (_at: unknown, init: RequestInit = {}) => {
      const body = init.body as FormData;
      const bytes = await ([...body.values()].find((part) => part instanceof Blob) as Blob).text();
      requests.push({ request: init, body, bytes });
      if (requests.length === 1) throw new TypeError('Send failed since rewinding of the data stream failed');
      return new Response(JSON.stringify({ Id: '1', Key: 'pack-files/pack-marsh/harbour-chart' }), { status: 200, headers: { 'content-type': 'application/json' } });
    });
    const real = createClient('https://storage.example', 'an-invented-key', { global: { fetch }, auth: { persistSession: false, autoRefreshToken: false } }) as unknown as Db;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const saving = addPackPicture.run(real, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, picture: { kind: 'map', id: 'harbour-chart' }, image: chart() });
    let over = false;
    void saving.finally(() => (over = true));
    while (!over) {
      await vi.advanceTimersByTimeAsync(1000);
      await new Promise<void>((done) => nextTurn(done));
    }
    expect((await saving).ok).toBe(true);
    expect(requests.map((one) => one.bytes)).toEqual(['a chart', 'a chart']);
    expect(requests[1]!.body).not.toBe(requests[0]!.body);
    expect(requests[1]!.request).not.toBe(requests[0]!.request);
  });
});
