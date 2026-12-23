// Players read the empty pages of a setting's printed sheet, and no other picture of a pack (spec print-sheets, PRS3;
// prs-7, Francis, 2026-12-23; supabase/migrations/20261226010135_print_1977_players_read_sheet_pages.sql; hard rule 5).
// A local or the TEST project only; invented people, places and pictures. The same rule as the app's reads see it, on
// both databases: src/testing/scenarios/packPictures.scenario.ts. What a player still never reads of a pack's map, before
// and after its eye: b14-pack-files.test.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PACK_FILES_BUCKET } from '../../src/core/files.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

const MIGRATION = Object.values(import.meta.glob<string>('../migrations/*_print_1977_players_read_sheet_pages.sql', { query: '?raw', import: 'default', eager: true }))[0]!;

let world: World;
beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const bucket = (person: Person) => person.db.storage.from(PACK_FILES_BUCKET);
const picture = (words: string) => new Blob([words], { type: 'image/png' });

/** A character layout that prints on these images, as the import keeps it. */
const layout = (pages: string[], more: Record<string, unknown> = {}, id = 'marsh-sheet') => ({
  kind: 'fieldTemplate',
  pack_entry_id: id,
  name: 'Marsh sheet',
  data: { appliesTo: 'pc', fields: [], printed: { pages: pages.map((imageId) => ({ imageId, file: `sheet/${imageId}.png` })), boxes: [] }, ...more },
});
const chart = (id: string) => ({ kind: 'map', pack_entry_id: id, name: 'The weir', data: { file: `maps/${id}.png`, title: 'The weir', alt: 'A weir and two locks.', locationIds: [], source: '' } });

/** A pack in this person's library with these entries (or a newer version of `replace`); its id. */
async function importEntries(owner: Person, entries: object[], replace: string | null = null): Promise<string> {
  const made = await owner.db.rpc('import_pack', { meta: { name: 'Low Marsh', version: replace ? '2' : '1', kind: 'setting', format_version: 4, source: '', notes: '' }, entries: entries as never, replace_pack_id: replace as never });
  if (made.error) throw made.error;
  return made.data as string;
}

/** Puts files with the pack, by hand, as its owner: the names are the test's, never the app's. */
async function store(owner: Person, packId: string, names: string[]) {
  for (const name of names) {
    const { error } = await bucket(owner).upload(`${packId}/${name}`, picture(name), { upsert: true, contentType: 'image/png' });
    if (error) throw new Error(`${name}: ${error.message}`);
  }
}

/** A fresh campaign of this GM's, with these players, that uses these packs. */
async function campaignWith(gm: Person, players: Person[], packIds: string[]): Promise<string> {
  const campaign = must(await world.admin.from('campaigns').insert({ name: 'The Reed Marches', created_by: gm.id }).select().single());
  const campaignId = campaign.id as string;
  must(await world.admin.from('members').insert([{ campaign_id: campaignId, user_id: gm.id, base_role: 'gm' }, ...players.map((p) => ({ campaign_id: campaignId, user_id: p.id, base_role: 'player' }))]).select());
  for (const [index, packId] of packIds.entries()) must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, option_choices: {}, priority: index + 1 }).select());
  return campaignId;
}

/** Of these files, the ones this person reads, asked in each of the three ways: the list, the bytes, a link. */
async function reads(person: Person, packId: string, names: string[]) {
  const listed = ((await bucket(person).list(packId, { limit: 1000 })).data ?? []).map((file) => file.name).sort();
  const bytes: string[] = [];
  const links: string[] = [];
  for (const name of names) {
    // A fresh address each time: the storage may keep an answer for the old one.
    const file = await bucket(person).download(`${packId}/${name}`, { cacheNonce: crypto.randomUUID() });
    if (file.data) bytes.push(await file.data.text());
    if ((await bucket(person).createSignedUrl(`${packId}/${name}`, 60)).data?.signedUrl) links.push(name);
  }
  return { listed, bytes: bytes.sort(), links: links.sort() };
}
const all = (names: string[]) => ({ listed: [...names].sort(), bytes: [...names].sort(), links: [...names].sort() });
const PAGES = ['sheet!marsh-front', 'sheet!marsh-back'];
/** What stands beside the pages: a map with a page's own id, a map, a person's picture, and names that look like a page's.
 *  None ends in a space: the storage cuts that off itself, so it is the page's own name. */
const OTHERS = ['marsh-front', 'marsh-map', 'osk-portrait', 'sheet!marsh-old', 'sheet!marsh-map', 'Sheet!marsh-front', ' sheet!marsh-front','sheet!Marsh-Front', 'sheet!marsh-front.png', 'x-sheet!marsh-front'];

describe("the pages of a pack's printed sheet", () => {
  // Purpose: the storage takes a name with `!` in it, which the whole rule stands on, and gives the same file back.
  it('the storage keeps a file named "sheet!…" and gives it back', async () => {
    const packId = await importEntries(world.gm, [layout(['marsh-front'])]);
    await store(world.gm, packId, ['sheet!marsh-front']);
    expect(await reads(world.gm, packId, ['sheet!marsh-front'])).toEqual(all(['sheet!marsh-front']));
  }, 120_000);

  // Purpose (hard rule 5): a player of a campaign that uses the pack reads the sheet's pages, and nothing else kept with
  // it: no map, not one with a page's id, no person's picture, no page the sheet doesn't name, no name that is only like a
  // page's (capitals, spaces, more letters). The owner still reads every file, and so does a GM who uses the pack.
  it('a player reads the pages and nothing else of the pack', async () => {
    const packId = await importEntries(world.gm, [layout(['marsh-front', 'marsh-back']), chart('marsh-front'), chart('marsh-map')]);
    await store(world.gm, packId, [...PAGES, ...OTHERS]);
    await campaignWith(world.gm, [world.playerA], [packId]);
    await campaignWith(world.outsider, [], [packId]);
    expect(await reads(world.playerA, packId, [...PAGES, ...OTHERS])).toEqual(all(PAGES));
    for (const reader of [world.gm, world.outsider]) expect(await reads(reader, packId, [...PAGES, ...OTHERS])).toEqual(all([...PAGES, ...OTHERS]));
  }, 180_000);

  // Purpose: only the pack's owner writes: a player can neither replace a page nor add one, and the page stays as it was.
  it('a player writes no page', async () => {
    const packId = await importEntries(world.gm, [layout(['marsh-front', 'marsh-back'])]);
    await store(world.gm, packId, ['sheet!marsh-front']);
    await campaignWith(world.gm, [world.playerA], [packId]);
    for (const name of PAGES) {
      expect((await bucket(world.playerA).upload(`${packId}/${name}`, picture('mine'), { upsert: true, contentType: 'image/png' })).error, name).not.toBeNull();
      expect((await bucket(world.playerA).update(`${packId}/${name}`, picture('mine'), { contentType: 'image/png' })).error, name).not.toBeNull();
    }
    await bucket(world.playerA).remove([`${packId}/sheet!marsh-front`]);
    expect(await reads(world.gm, packId, PAGES)).toEqual(all(['sheet!marsh-front']));
  }, 120_000);

  // Purpose: a page opens only through a campaign the reader is in now, that uses this pack now: not to a person of no
  // such campaign, not after they left, not once the campaign has put the pack away.
  it('a page is closed to an outsider, to a person who left, and once the campaign no longer uses the pack', async () => {
    const packId = await importEntries(world.gm, [layout(['marsh-front', 'marsh-back'])]);
    await store(world.gm, packId, PAGES);
    const campaignId = await campaignWith(world.gm, [world.playerA, world.playerB], [packId]);
    const other = await campaignWith(world.gm, [world.newcomer], []);
    for (const reader of [world.playerA, world.playerB]) expect(await reads(reader, packId, PAGES)).toEqual(all(PAGES));
    for (const reader of [world.outsider, world.newcomer]) expect(await reads(reader, packId, PAGES)).toEqual(all([]));
    must(await world.admin.from('members').delete().eq('campaign_id', campaignId).eq('user_id', world.playerB.id).select());
    expect(await reads(world.playerB, packId, PAGES)).toEqual(all([]));
    expect(await reads(world.playerA, packId, PAGES)).toEqual(all(PAGES));
    must(await world.admin.from('campaign_packs').delete().eq('campaign_id', campaignId).select());
    expect(await reads(world.playerA, packId, PAGES)).toEqual(all([]));
    // The pack in the newcomer's own campaign opens it to them.
    must(await world.admin.from('campaign_packs').insert({ campaign_id: other, pack_id: packId, option_choices: {}, priority: 1 }).select());
    expect(await reads(world.newcomer, packId, PAGES)).toEqual(all(PAGES));
  }, 180_000);

  // Purpose: one pack's sheet opens nothing of another's: a pack the campaign doesn't use stays closed though its page
  // has the same name, and so does a pack it does use, whose own layouts name no such page.
  it("a page of another pack stays closed, whatever this pack's sheet names", async () => {
    const mine = await importEntries(world.gm, [layout(['marsh-front', 'marsh-back'])]);
    const unused = await importEntries(world.gm, [layout(['marsh-front', 'marsh-back'])]);
    const beside = await importEntries(world.gm, [chart('marsh-map')]);
    for (const packId of [mine, unused, beside]) await store(world.gm, packId, PAGES);
    await campaignWith(world.gm, [world.playerA], [mine, beside]);
    expect(await reads(world.playerA, mine, PAGES)).toEqual(all(PAGES));
    expect(await reads(world.playerA, unused, PAGES)).toEqual(all([]));
    expect(await reads(world.playerA, beside, PAGES)).toEqual(all([]));
  }, 180_000);

  // Purpose: the pack as it stands now decides. An Update that takes a page out of the sheet closes it; one that makes a
  // map into a page never opens the map's own old file; a layout kept only as removed opens nothing.
  it('an Update that drops a page closes it, and a map turned into a page stays closed as a map', async () => {
    const packId = await importEntries(world.gm, [layout(['marsh-front', 'marsh-back']), chart('marsh-map')]);
    await store(world.gm, packId, [...PAGES, 'marsh-map']);
    await campaignWith(world.gm, [world.playerA], [packId]);
    const names = [...PAGES, 'marsh-map', 'sheet!marsh-map'];
    expect(await reads(world.playerA, packId, names)).toEqual(all(PAGES));
    await importEntries(world.gm, [layout(['marsh-front', 'marsh-map'])], packId);
    expect(await reads(world.playerA, packId, names)).toEqual(all(['sheet!marsh-front']));
    must(await world.admin.from('library_entries').update({ removed: true }).eq('pack_id', packId).eq('kind', 'fieldTemplate').select());
    expect(await reads(world.playerA, packId, names)).toEqual(all([]));
  }, 180_000);

  // Purpose: a `printed` in odd shapes opens nothing and breaks no read: the pages of a sound layout beside it stay open.
  it('a sheet in an odd shape opens nothing, and stops no read', async () => {
    const odd = [null, 'marsh-map', [], { pages: 'marsh-map' }, { pages: { imageId: 'marsh-map' } }, { pages: ['marsh-map', null, 7, {}, { imageId: null }, { imageId: 7 },{ imageId: ['marsh-map'] }] }];
    const packId = await importEntries(world.gm, [...odd.map((printed, i) => layout([], { printed }, `odd-${i + 1}`)), layout(['marsh-front'])]);
    const names = ['sheet!marsh-front', 'marsh-map', 'sheet!marsh-map', 'sheet!', 'sheet!7', 'sheet!null'];
    await store(world.gm, packId, names);
    await campaignWith(world.gm, [world.playerA], [packId]);
    expect(await reads(world.playerA, packId, names)).toEqual(all(['sheet!marsh-front']));
  }, 120_000);

  // Purpose: the migration opens nothing while a file already has a page's name, which nobody may have looked at: its
  // first block, read out of its file, stops and says in which pack the file is.
  it('the migration stops when a stored file already has such a name', async () => {
    const block = MIGRATION.slice(MIGRATION.indexOf('do $$'), MIGRATION.indexOf('$$;') + 3);
    expect(block).toContain('storage.objects');
    const packId = await importEntries(world.gm, [chart('marsh-map')]);
    await store(world.gm, packId, ['sheet!marsh-front']);
    let said = '';
    try {
      runSql(sqlTarget(), block);
    } catch (error) {
      said = String(error);
    }
    expect(said).toContain('already holds a file whose name starts with');
    expect(said).toContain(packId);
  }, 120_000);

  // Purpose: a layout whose sheet the pack keeps for the GM (`gmOnly`) opens no page: the database files it away from
  // players, and the rule reads only what they may read.
  it('a sheet the pack keeps for the GM opens nothing to a player', async () => {
    const packId = await importEntries(world.gm, [layout(['marsh-front'], { gmOnly: ['printed'] })]);
    await store(world.gm, packId, ['sheet!marsh-front']);
    await campaignWith(world.gm, [world.playerA], [packId]);
    expect(await reads(world.playerA, packId, ['sheet!marsh-front'])).toEqual(all([]));
    expect(await reads(world.gm, packId, ['sheet!marsh-front'])).toEqual(all(['sheet!marsh-front']));
  }, 120_000);
});
