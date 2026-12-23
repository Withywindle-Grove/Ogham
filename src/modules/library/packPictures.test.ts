// Keeping a map's picture with a pack (B14, library.addPicture). Invented pack and map only. In plain words:
//   * the pack's owner keeps the picture at <pack id>/<map id>;
//   * when the storage rules refuse the write (someone else's pack), the command says it isn't allowed, not "check
//     your connection" (the database test of every command checks a refusal comes from the access rules);
//   * when the bucket refuses the picture's type, the command says to try another type;
//   * a picture lost on the way is sent again after a pause; one refused is sent once (#2015).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPicture, PICTURE_LOST } from './packPictures.ts';

const chart = () => new Blob(['a chart'], { type: 'image/png' });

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
    const done = await addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, mapId: 'harbour-chart', image: chart() });
    expect(done.ok).toBe(true);
    expect(world.files.has('pack-files/pack-marsh/harbour-chart')).toBe(true);
  });

  // Purpose: a write the storage rules refuse is reported as not allowed, so it reads as a refusal, not a lost connection.
  it('a write the storage rules refuse is not allowed, not a connection failure', async () => {
    world.signInAs(other);
    const done = await addPackPicture.run(world.db, { id: other, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, mapId: 'harbour-chart', image: chart() });
    expect(done).toMatchObject({ ok: false, reason: 'not-allowed' });
    expect(world.files.has('pack-files/pack-marsh/harbour-chart')).toBe(false);
  });

  // Purpose (#454): a picture refused for its type says so, not "check your connection".
  it('a picture of a type the bucket refuses says to try another', async () => {
    world.signInAs(owner);
    const image = new Blob(['a chart'], { type: 'image/svg+xml' });
    const done = await addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, mapId: 'harbour-chart', image });
    expect(done).toMatchObject({ ok: false, message: "That type of picture can't be saved. Try a JPEG or PNG." });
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
    const saving = addPackPicture.run(world.db, { id: owner, roles: {} } as CurrentUser, { packId: 'pack-marsh', ownerUserId: owner, mapId: 'harbour-chart', image: chart() });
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
});
