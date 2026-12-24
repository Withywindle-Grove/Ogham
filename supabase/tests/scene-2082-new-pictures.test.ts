// After a pack's Update only the new version's own pictures are shown (#2082; migration
// 20261226020407_scene_2082_new_pictures_only.sql). What the GM and a player meet through the app is the shared scenarios'
// (newPictures.scenario.ts in src/testing/scenarios, run on this database by scenarios.test.ts). Here: what no import
// does, so only the real database can answer. A local stack or the TEST project; invented names.
//   Purpose:
//   1. An entry changed, or deleted and written anew, one row at a time puts its map or diagram on the list too, and so
//      does one stored in an odd shape: a file that says nothing is no picture then, and one sent as a picture is.
//   2. A file from before the migration, whose entry was gone by then, is no picture either; one that an entry has as a
//      picture stays one.
//   3. A file that says it is something else than a picture is none, whatever its entry says.
//   4. A pack deleted with its maps and diagrams goes, whoever deletes it.
//   5. The app's roles have no right on the list.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { loadPictureEye } from '../../src/modules/expedition/pictureShows.ts';
import MIGRATION from '../migrations/20261226020407_scene_2082_new_pictures_only.sql?raw';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, PACK_BUCKET, tearDownWorld, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let pack = '';
const PNG = () => new Blob(['invented picture'], { type: 'image/png' });
const picture = (id: unknown, type: string) => ({ id, type, alt: `The ${String(id)}.`, title: '' });
const place = (id: string, bookPictures: unknown, of = pack): Row => ({ pack_id: of, kind: 'location', pack_entry_id: id, name: id, data: { id, name: id, bookPictures } });
const map = (id: string, of = pack): Row => ({ pack_id: of, kind: 'map', pack_entry_id: id, name: id, data: { id, file: `maps/${id}.png` } });
const write = async (rows: Row[]) => must(await world.admin.from('library_entries').insert(rows).select('id'));
const keep = async (id: string, metadata?: Row) => must(await world.admin.storage.from(PACK_BUCKET).upload(`${pack}/${id}`, PNG(), { upsert: true, ...(metadata ? { metadata } : {}) }));
const eye = async (id: string) =>
  (await loadPictureEye(world.gm.db as unknown as Db, { campaignId: world.campaignId, group: 1, entry: { packId: pack, kind: 'image', entryId: id } }))?.picture?.path ?? null;
const newPack = async (name: string) => must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name, kind: 'adventure' }).select('id').single()).id as string;

beforeAll(async () => {
  world = await buildWorld();
  pack = await newPack('The Salt House');
  must(await world.admin.from('campaign_packs').insert({ campaign_id: world.campaignId, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe("a pack's pictures after its entries change", () => {
  it('holds back an image whose entry is changed, or deleted and written anew, until a picture is sent for it', async () => {
    await write([place('store', [picture('bins', 'crop'), null, 7, picture(7, 'crop'), picture('lamps', 'art')]), map('plan'), place('odd', 'bins')]);
    for (const id of ['bins', 'lamps', 'plan']) await keep(id);
    must(await world.admin.from('library_entries').update({ data: { id: 'store', bookPictures: [picture('bins', 'art'), picture('lamps', 'art')] } }).eq('pack_id', pack).eq('pack_entry_id', 'store').select('id'));
    must(await world.admin.from('library_entries').delete().eq('pack_id', pack).in('pack_entry_id', ['plan', 'odd']).select('id'));
    await write([place('loft', [picture('plan', 'art')])]);
    expect([await eye('bins'), await eye('plan'), await eye('lamps')]).toEqual([null, null, `${pack}/lamps`]);
    for (const id of ['bins', 'plan']) await keep(id, { imageType: 'art' });
    expect([await eye('bins'), await eye('plan')]).toEqual([`${pack}/bins`, `${pack}/plan`]);
  });

  it('puts the files on the list that no entry of a pack has as a picture when the migration runs', async () => {
    await write([place('yard', [picture('pump', 'art')]), { pack_id: pack, kind: 'statBlock', pack_entry_id: 'crab', name: 'Crab', data: { id: 'crab', imageId: 'crab-art', imageAlt: 'A crab.' } }]);
    for (const id of ['pump', 'crab-art', 'old-plan']) await keep(id);
    const start = MIGRATION.indexOf('insert into private.pack_gm_images (pack_id, image_id)\nwith pictures as (');
    const statement = MIGRATION.slice(start, MIGRATION.indexOf(';', start) + 1);
    const words = "where f.bucket_id = 'pack-files' and ";
    if (start < 0 || !statement.includes(words)) throw new Error("The migration's statement is not the one this test reads.");
    // Kept to this pack: other tests' files are not this test's to change.
    runSql(sqlTarget(), statement.replace(words, `${words}k.id = '${pack}' and `));
    await write([place('shed', [picture('old-plan', 'art')])]);
    expect([await eye('pump'), await eye('old-plan')]).toEqual([`${pack}/pump`, null]);
    const crab = await loadPictureEye(world.gm.db as unknown as Db, { campaignId: world.campaignId, group: 1, entry: { packId: pack, kind: 'statBlock', entryId: 'crab' } });
    expect(crab?.picture?.path).toBe(`${pack}/crab-art`);
  });

  it("takes the file's own word over its entry's", async () => {
    await write([place('cellar', [picture('kegs', 'art')])]);
    for (const imageType of ['map', 'crop', 'ART', '', 7, ['art']]) {
      await keep('kegs', { imageType });
      expect(await eye('kegs'), JSON.stringify(imageType)).toBeNull();
    }
    for (const metadata of [{ imageType: 'art' }, { other: 'crop' }, undefined]) {
      await keep('kegs', metadata);
      expect(await eye('kegs'), JSON.stringify(metadata)).toBe(`${pack}/kegs`);
    }
  });

  it('lets a pack with maps and diagrams be deleted', async () => {
    for (const who of [world.gm.db, world.admin]) {
      const gone = await newPack('The Lost House');
      await write([place('store', [picture('bins', 'crop')], gone), map('plan', gone)]);
      // Some of it is on the list already.
      must(await world.admin.from('library_entries').update({ name: 'The plan' }).eq('pack_id', gone).eq('pack_entry_id', 'plan').select('id'));
      expect((await who.from('packs').delete().eq('id', gone).select('id')).data).toHaveLength(1);
      expect((await world.admin.from('library_entries').select('id').eq('pack_id', gone)).data).toEqual([]);
    }
  });

  it("gives the app's roles no right on the list", () => {
    const rights = JSON.parse(
      runSql(sqlTarget(), "select r.role, has_table_privilege(r.role, 'private.pack_gm_images', 'select, insert, update, delete') as may from (values ('anon'), ('authenticated'), ('service_role')) r(role) order by 1"),
    ) as { role: string; may: boolean }[];
    expect(rights.map(({ role, may }) => [role, may])).toEqual([
      ['anon', false],
      ['authenticated', false],
      ['service_role', true],
    ]);
  });
});
