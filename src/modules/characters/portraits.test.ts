// A portrait's two files (Francis, 29 Dec 2026: "Let's size up the copy kept of the image"), when one of them can't be
// saved. Who may read and write them: supabase/tests/portraits.test.ts. Invented names only. Purposes:
//   1. A larger copy that is refused, or lost on the way, is no failure: the portrait is set, with its small file.
//   2. A replaced portrait never keeps the last picture's larger copy, also when the new one can't be saved.
//   3. When the last larger copy can't be taken away, nothing is replaced, and the person reads why.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAppRegistry } from '../../app/commandRegistry.ts';
import { runCommand } from '../../core/commands.ts';
import { FILES_BUCKET } from '../../core/files.ts';
import { createFakeDb, type FakeWorld } from '../../testing/fakeDb.ts';
import { toCharacterRef } from './commands.ts';
import { setPortrait } from './portraits.ts';

const registry = createAppRegistry();
const lost = { data: null, error: { message: 'Failed to fetch' } };
let world: FakeWorld;
let sam: string;
let campaign: string;
let wren: string;

const file = (words: string) => new Blob([words], { type: 'image/jpeg' });
const set = (image: string, large: string | null) => {
  const character = toCharacterRef(world.tables.actors.find((a) => a.id === wren) as never);
  return runCommand(registry, world.db, { id: sam, roles: { [campaign]: 'player' } }, setPortrait, { character, image: file(image), large: large === null ? null : file(large) });
};
const words = async (path: string) => (await world.files.get(path)?.text()) ?? null;
const kept = async () => {
  const path = `${campaign}/${String(world.tables.actors.find((a) => a.id === wren)!.portrait_asset_id)}`;
  return { small: await words(path), large: await words(`${path}-large`) };
};
/** Storage that loses one kind of call for a larger copy. */
function lose(call: 'upload' | 'remove') {
  const from = world.db.storage.from.bind(world.db.storage);
  vi.spyOn(world.db.storage, 'from').mockImplementation((bucket) => {
    const files = from(bucket);
    const real = files[call].bind(files) as (...args: unknown[]) => Promise<unknown>;
    const aboutLarge = (what: unknown) => [what].flat().some((path) => String(path).endsWith('-large'));
    return Object.assign(files, { [call]: async (what: unknown, ...more: unknown[]) => (bucket === FILES_BUCKET && aboutLarge(what) ? lost : real(what, ...more)) });
  });
}

beforeEach(() => {
  world = createFakeDb();
  const gm = world.addPerson('priya@lantern.example', 'Priya');
  sam = world.addPerson('sam@lantern.example', 'Sam');
  campaign = world.addCampaign('The Ash Barrows', gm);
  world.addMember(campaign, sam, 'player');
  wren = world.addCharacter(campaign, 'Wren', { ownerId: sam, approval: 'approved' });
  world.signInAs(sam);
});

describe("a portrait's two files", () => {
  // Purpose 1.
  it('sets the portrait when its larger copy is not saved', async () => {
    lose('upload');
    expect((await set('first', 'first, larger')).ok).toBe(true);
    expect(await kept()).toEqual({ small: 'first', large: null });
  });

  // Purpose 2.
  it("never keeps the last picture's larger copy beside a new picture", async () => {
    await set('first', 'first, larger');
    expect(await kept()).toEqual({ small: 'first', large: 'first, larger' });
    await set('second', 'second, larger');
    expect(await kept()).toEqual({ small: 'second', large: 'second, larger' });
    lose('upload');
    expect((await set('third', 'third, larger')).ok).toBe(true);
    expect(await kept()).toEqual({ small: 'third', large: null });
  });

  // Purpose 3.
  it('replaces nothing when the last larger copy can not be taken away', async () => {
    await set('first', 'first, larger');
    lose('remove');
    expect(await set('second', 'second, larger')).toMatchObject({ ok: false, message: "Couldn't upload the picture. Check your connection and try again." });
    expect(await kept()).toEqual({ small: 'first', large: 'first, larger' });
  });
});
