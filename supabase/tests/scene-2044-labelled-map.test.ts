// A map with the names of its rooms on it stays the GM's (#2044; sfm-3, reading 5; hard rule 5;
// supabase/migrations/20261226021636_scene_2044_labelled_map_stays_gm.sql), in the database: the eye of a place's map is
// refused there, whatever the app sends. Invented pack, places and words only. In plain words:
//   * a place's own map that is a level's picture for the GM can't be shown, by its id, by its file written another way,
//     or where the level stands in the entry's hidden part;
//   * the copy of a level's map file can't be shown where the level gives players another picture or none;
//   * a blank map, a level with only a map file, a pack that names no level picture and a place made by hand are as before;
//   * one that players see already can be hidden, and then not shown again, by an Undo either;
//   * a player reads nothing of a refused one.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { shareMap } from '../../src/modules/expedition/placeMap.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let pack = '';
const registry = createAppRegistry();
const db = () => world.gm.db as unknown as Db;
const user = async () => (await loadCurrentUser(db())) as CurrentUser;
const eye = async (assetId: string, shown: boolean) => runCommand(registry, db(), await user(), shareMap, { campaignId: world.campaignId, assetId, shown });
const visibility = async (assetId: string) => must(await world.admin.from('assets').select('visibility').eq('id', assetId).single()).visibility as string;
const playerReads = async (assetId: string) => must(await world.playerA.db.from('assets').select('id').eq('id', assetId)).length;

const LABELLED = 'This map has the names of its rooms on it, so it stays the GM’s.';
const FILES_OWN = 'Players don’t get this level’s map file: the pack keeps it for the GM.';
/** A message with straight or curly apostrophes, the same words. */
const plain = (words: string) => words.replaceAll('’', "'");

/** A place of the pack (or one made by hand) with a copy of a map tied to it, the GM's alone. */
async function tied(entryId: string | null, visible = 'gm'): Promise<string> {
  const id = must(await world.admin.from('assets').insert({ campaign_id: world.campaignId, kind: 'map', name: 'A map', visibility: visible }).select('id').single()).id as string;
  must(await world.admin.from('places').insert({ campaign_id: world.campaignId, name: entryId ?? 'By hand', description: '', map_asset_id: id, ...(entryId ? { pack_id: pack, pack_entry_id: entryId } : {}) }).select('id'));
  return id;
}

beforeAll(async () => {
  world = await buildWorld();
  pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Salt House', kind: 'adventure' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
  const entry = (kind: string, id: string, data: Record<string, unknown>) => ({ pack_id: pack, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  const level = (id: string, vtt: Record<string, unknown>) => entry('location', id, { type: 'floor', vtt });
  const map = (id: string, file: string, ...locationIds: string[]) => entry('map', id, { file, alt: id, locationIds });
  const labels = { image: 'labels', grid: [0, 0, 100, 100] };
  const blank = { image: 'blank', grid: [0, 0, 100, 100] };
  must(
    await world.admin
      .from('library_entries')
      .insert([
        level('both', { file: 'both.uvtt', gmPicture: labels, playersPicture: blank }),
        entry('location', 'both-hall', { type: 'room', parentId: 'both' }),
        level('labels-only', { file: 'l.uvtt', gmPicture: labels }),
        level('drawn', { file: 'd.uvtt', draw: true }),
        level('file-only', { file: 'f.uvtt' }),
        level('odd', { file: 'o.uvtt', gmPicture: 'labels' }),
        level('kept-secret', {}),
        // As an update leaves a renamed place: the old entry stays, marked as removed.
        entry('location', 'new-gate', { type: 'site', replaces: ['old-gate'] }),
        entry('location', 'old-gate', { type: 'site' }),
        ...['yard', 'porch', 'cellar', 'garden', 'loft', 'shed'].map((id) => entry('location', id, { type: 'site' })),
        map('labels', 'maps/Labels.png', 'yard', 'porch', 'new-gate'),
        map('labels-again', './Maps\\labels.PNG', 'cellar'),
        map('blank', 'maps/blank.png', 'garden'),
        map('hidden-labels', 'maps/hidden.png', 'loft'),
      ])
      .select('id'),
  );
  must(await world.admin.from('library_entries').update({ removed: true }).eq('pack_id', pack).eq('pack_entry_id', 'old-gate').select('id'));
  // The importer keeps what a pack marks for the GM in the entry's hidden part.
  const secret = must(await world.admin.from('library_entries').select('id').eq('pack_id', pack).eq('pack_entry_id', 'kept-secret').single()).id as string;
  must(await world.admin.from('library_entry_secrets').upsert({ id: secret, pack_id: pack, data: { vtt: { gmPicture: { image: 'hidden-labels', grid: [0, 0, 100, 100] } } } }).select('id'));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('the eye of a labelled map, in the database', () => {
  // Purpose: rule 1, each way the labelled picture can be the place's own map; and rule 2, each level whose players don't
  // get the map file's picture, also from a room of it, and with a GM's picture that can't be read.
  it.each([
    ['the picture itself', 'yard', LABELLED],
    ['its file, written another way', 'cellar', LABELLED],
    ['a level in the hidden part', 'loft', LABELLED],
    ['the picture of a place that an update renamed', 'old-gate', LABELLED],
    ['the map file of a level with both pictures', 'both', FILES_OWN],
    ['a room of that level', 'both-hall', FILES_OWN],
    ['the map file of a level with labels only', 'labels-only', FILES_OWN],
    ['the map file of a level the app draws', 'drawn', FILES_OWN],
    ['the map file beside a picture that can’t be read', 'odd', FILES_OWN],
  ])('refuses %s', async (_, entryId, words) => {
    const asset = await tied(entryId);
    const shown = await eye(asset, true);
    expect(shown.ok).toBe(false);
    expect(plain(shown.ok ? '' : shown.message)).toContain(plain(words));
    // Straight at the table too, whatever the value.
    for (const value of ['all', 'users']) expect((await world.gm.db.from('assets').update({ visibility: value }).eq('id', asset).select('id')).error).not.toBeNull();
    expect(await visibility(asset)).toBe('gm');
    expect(await playerReads(asset)).toBe(0);
  });

  // Purpose: what players may have is shown and hidden as before.
  it.each([
    ['a blank map', 'garden'],
    ['the map file of a level with nothing else', 'file-only'],
    ['a place on no level', 'shed'],
    ['a place made by hand', null],
  ])('shows and hides %s', async (_, entryId) => {
    const asset = await tied(entryId);
    expect((await eye(asset, true)).ok).toBe(true);
    expect(await playerReads(asset)).toBe(1);
    expect((await eye(asset, false)).ok).toBe(true);
    expect(await playerReads(asset)).toBe(0);
  });

  // Purpose: the update itself changes no row, so a labelled map players see stays until the GM hides it. That always
  // works, and its Undo is refused.
  it('hides one that players see already, and an Undo doesn’t bring it back', async () => {
    const asset = await tied('porch', 'all');
    must(await world.gm.db.from('assets').update({ name: 'Another name' }).eq('id', asset).select('id'));
    expect(await visibility(asset)).toBe('all');
    expect((await eye(asset, false)).ok).toBe(true);
    const line = must(await world.admin.from('events').select('id').eq('type', 'place.shareMap').eq('target_id', asset).order('seq', { ascending: false }).limit(1).single()).id as string;
    const undone = await runCommand(registry, db(), await user(), undoChange, { campaignId: world.campaignId, eventId: line, authorUserId: world.gm.id });
    expect(undone.ok).toBe(false);
    expect(await visibility(asset)).toBe('gm');
    expect(await playerReads(asset)).toBe(0);
  });
});
