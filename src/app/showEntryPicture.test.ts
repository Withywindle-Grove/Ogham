// The GM's eye on a creature's picture (M3 of the Scene build, #1664): the copy is made on the GM's device, then shown;
// a step that fails part-way shows nothing. Invented pack and names only. In plain words:
//   * one tap makes one copy and shows it, and the toast's Undo takes it back;
//   * a picture shown already makes no second copy;
//   * a download that fails, an upload that fails and a connection lost between the upload and the show each show
//     nothing and say so in plain words; the next tap works, and leaves one live show;
//   * a show whose answer was lost is not made twice.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { undoLatest } from '../core/undo.ts';
import { hidePicture, loadShownPictures } from '../modules/expedition/pictureShows.ts';
import { createFakeDb, type FakeWorld } from '../testing/fakeDb.ts';
import { createAppRegistry } from './commandRegistry.ts';
import { PACK_PICTURE_UNREAD_WORDS } from './packMapTie.ts';
import { showEntryPicture } from './showEntryPicture.ts';

const registry = createAppRegistry();
const LOST = { data: null, error: { message: 'Failed to fetch' } };

describe("a creature's picture shown to a group", () => {
  let world: FakeWorld;
  let gm: CurrentUser;
  let player: string;
  let campaign: string;

  beforeEach(() => {
    world = createFakeDb();
    const gmId = world.addPerson('priya@lantern.example', 'Priya');
    player = world.addPerson('sam@lantern.example', 'Sam');
    campaign = world.addCampaign('The Reed Marches', gmId);
    world.addMember(campaign, player, 'player');
    world.addCharacter(campaign, 'Wren', { ownerId: player });
    world.tables.packs.push({ id: 'pack-fen', owner_user_id: gmId, campaign_id: null, name: 'The Black Fen', version: '1', kind: 'adventure', format_version: 4, source: '', notes: '' });
    world.tables.campaign_packs.push({ id: 'cp-fen', campaign_id: campaign, pack_id: 'pack-fen', option_choices: {}, priority: 1 });
    world.tables.library_entries.push({ id: 'entry-lurker', pack_id: 'pack-fen', kind: 'statBlock', pack_entry_id: 'bog-lurker', name: 'Bog lurker', data: { id: 'bog-lurker', name: 'Bog lurker', imageId: 'fen-art', imageAlt: 'A pale eye.' } });
    world.files.set('pack-files/pack-fen/fen-art', new Blob(['the lurker'], { type: 'image/png' }));
    world.signInAs(gmId);
    gm = { id: gmId, roles: { [campaign]: 'gm' } };
  });

  const input = () => ({ campaignId: campaign, group: 1, entry: { packId: 'pack-fen', kind: 'statBlock' as const, entryId: 'bog-lurker' } });
  const tap = () => showEntryPicture(registry, world.db, gm, input());
  const live = () => world.tables.picture_shows.filter((s) => s.shown === true && !s.undone && !s.replaced);
  const seen = async () => {
    world.signInAs(player);
    const shown = await loadShownPictures(world.db, campaign);
    world.signInAs(gm.id);
    return [...(shown ?? new Map<number, { alt: string }[]>()).values()].flat().map((p) => p.alt);
  };
  /** The storage with one of its calls failing, once, for one bucket. */
  const failStorage = (call: 'download' | 'upload', bucket: string) => {
    const real = world.db.storage.from.bind(world.db.storage);
    let left = 1;
    vi.spyOn(world.db.storage, 'from').mockImplementation(((name: string) => {
      const files = real(name);
      if (name === bucket && left > 0) {
        const works = files[call].bind(files) as (...args: unknown[]) => unknown;
        files[call] = ((...args: unknown[]) => (left-- > 0 ? Promise.resolve(LOST) : works(...args))) as never;
      }
      return files;
    }) as typeof world.db.storage.from);
  };

  // Purpose: one tap gives the group's player the picture's words, from the pack's own picture, copied whole; the show it
  // answers is the one the toast's Undo takes back; a second tap makes no second copy.
  it('makes one copy, shows it, and Undo takes it back', async () => {
    const done = await tap();
    expect(done.ok).toBe(true);
    expect(await seen()).toEqual(['A pale eye.']);
    expect(await world.files.get(`${campaign}/${String(live()[0]!.asset_id)}`)?.text()).toBe('the lurker');
    expect(await tap()).toEqual({ ok: true, value: null });
    expect(world.tables.assets).toHaveLength(1);
    await undoLatest(registry, world.db, gm, campaign, 'picture.show', { table: 'picture_shows', id: String(done.ok && done.value) });
    expect(await seen()).toEqual([]);
  });

  // Purpose: a picture that can't be fetched from the pack, or a copy that can't be uploaded, shows nothing, says so and
  // leaves no half-made copy; the next tap shows it.
  it.each([
    ['download', 'pack-files', PACK_PICTURE_UNREAD_WORDS],
    ['upload', 'campaign-files', "Couldn't show the picture. Check your connection and try again."],
  ] as const)('a failed %s shows nothing, and the next tap works', async (call, bucket, words) => {
    failStorage(call, bucket);
    expect(await tap()).toMatchObject({ ok: false, message: words });
    expect(await seen()).toEqual([]);
    expect(world.tables.assets).toEqual([]);
    expect((await tap()).ok).toBe(true);
    expect(await seen()).toEqual(['A pale eye.']);
  });

  // Purpose: the connection lost after the upload shows nothing, and the copy left behind is read by no player; the next
  // tap makes its own copy and one live show. A show whose answer alone was lost stands, and the next tap finds it shown.
  it.each([
    ['before it reached the database', false],
    ['after it reached the database', true],
  ])('a show lost %s leaves one live show after the next tap', async (_when, arrived) => {
    const real = world.db.rpc.bind(world.db) as (name: string, args: unknown) => PromiseLike<unknown>;
    let left = 1;
    vi.spyOn(world.db, 'rpc').mockImplementation(((name: string, args: unknown) => {
      if (name !== 'show_picture' || left-- <= 0) return real(name, args);
      return arrived ? real(name, args).then(() => LOST) : Promise.resolve(LOST);
    }) as unknown as typeof world.db.rpc);
    expect((await tap()).ok).toBe(false);
    expect(await seen()).toEqual(arrived ? ['A pale eye.'] : []);
    expect((await tap()).ok).toBe(true);
    expect(live()).toHaveLength(1);
    expect(await seen()).toEqual(['A pale eye.']);
    const strays = world.tables.assets.filter((a) => a.id !== live()[0]!.asset_id);
    expect(strays).toHaveLength(arrived ? 0 : 1);
    world.signInAs(player);
    for (const stray of strays) {
      const links = await world.db.storage.from('campaign-files').createSignedUrls([`${campaign}/${String(stray.id)}`], 60);
      expect(links.data?.[0]?.signedUrl).toBe('');
    }
  });

  // Purpose: a picture hidden and tapped open again is one record on a new copy.
  it('a hidden picture shown again gets a new copy', async () => {
    await tap();
    const first = live()[0]!.asset_id;
    expect((await runCommand(registry, world.db, gm, hidePicture, input())).ok).toBe(true);
    expect(await seen()).toEqual([]);
    await tap();
    expect(world.tables.picture_shows).toHaveLength(1);
    expect(live()[0]!.asset_id).not.toBe(first);
  });
});
