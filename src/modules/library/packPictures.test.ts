// Keeping a map's picture with a pack (B14, library.addPicture). Invented pack and map only. In plain words:
//   * the pack's owner keeps the picture at <pack id>/<map id>;
//   * when the storage rules refuse the write (someone else's pack), the command says it isn't allowed, not "check
//     your connection" (the database test of every command checks a refusal comes from the access rules);
//   * when the bucket refuses the picture's type, the command says to try another type;
//   * a printed sheet's page has a name of its own, <pack id>/sheet!<image id>, which no other picture can take.
import { beforeEach, describe, expect, it } from 'vitest';
import type { CurrentUser } from '../../core/commands.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { addPackPicture, type PackPicture } from './packPictures.ts';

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
});
