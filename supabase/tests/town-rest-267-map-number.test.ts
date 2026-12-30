// The town, the rest: piece A, the map number in the players' town list (ticket #267; docs/specs/town-rest.md,
// "Piece A", Testing Decisions seam 2; tsn-1, tsn-3, tsn-6, pn-1; migration
// 20261130100000_town_rest_a_scene_town_map_number.sql). Tests on what the database sends, never on a screen. TEST
// project or CI's local database; invented names.
//
// The world: the party (Wren, Player A) in the town of Reedmouth, made from an attached pack and marked Safe, its
// description shown. One level under it, in the town's list: the Lantern Chapel (a row of its own, its GM name
// "…of Saint Gloam", its players' name "A small chapel", map number 1); the Reed Market (no row yet: its pack location
// gives number 3 and its players' name); the Net Loft (a row with no key); a cellar (a row with key 7, hidden); the
// Far Mill (listed here, but its location sits under another town). A setting's shop and a lodging. Another town
// made by hand.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { townPlaceName } from '../../src/modules/expedition/town.ts';
import { loadSceneTowns } from '../../src/modules/expedition/townPlaces.ts';
import { attachPack, detachPack } from '../../src/modules/library/campaignPacks.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
async function as<I, T, O>(person: Person, command: Parameters<typeof runCommand<I, T, O>>[3], input: I) {
  return runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
}
type Row = Record<string, unknown>;
const read = async (person: Person, campaign = world.campaignId) => {
  const { data, error } = await person.db.rpc('scene_town', { campaign });
  if (error) throw error;
  return (data ?? []) as Row[];
};

const GM_NAME = 'The Lantern Chapel of Saint Gloam';
let packId = '';

/** One fresh scenario: an expedition under way, the party (group 1) in a town of the attached pack, its description shown. */
async function scene(options: { townShown?: boolean } = {}) {
  const tag = crypto.randomUUID().slice(0, 8);
  const ids = { town: `reedmouth-${tag}`, chapel: `lantern-chapel-${tag}`, market: `reed-market-${tag}`, loft: `net-loft-${tag}`, cellar: `cellar-${tag}`, mill: `far-mill-${tag}` };
  const campaign = world.campaignId;
  must(await world.admin.from('library_entries').insert([
    // The chapel's own entry, which holds its number for everyone: a number with no entry behind it is not told (#2042).
    { pack_id: packId, kind: 'location', pack_entry_id: ids.chapel, name: GM_NAME, data: { parentId: ids.town, key: '1' } },
    { pack_id: packId, kind: 'location', pack_entry_id: ids.market, name: 'Reed market', data: { parentId: ids.town, key: '3', playerView: { name: 'The Reed Market' } } },
    { pack_id: packId, kind: 'location', pack_entry_id: ids.mill, name: 'Far mill', data: { parentId: `saltford-${tag}`, key: '9' } },
  ]).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0, summary: { seconds: 0 } }).eq('campaign_id', campaign).is('ended_at', null).eq('undone', false).select());
  const expedition = must(await world.admin.from('expeditions').insert({ campaign_id: campaign, mode: 'dungeon' }).select('id').single()).id as string;
  const entry = (name: string, kind = 'shop', shown = true) => ({ name, kind, shown, open: true });
  const place = async (row: Row) => must(await world.admin.from('places').insert({ campaign_id: campaign, ...row }).select('id').single()).id as string;
  const town = await place({
    name: `Reedmouth ${tag}`,
    pack_id: packId,
    pack_entry_id: ids.town,
    safety: 'safe',
    town: {
      [`place:${ids.chapel}`]: entry(GM_NAME, 'other'),
      [`place:${ids.market}`]: entry('Reed market (GM)'),
      [`place:${ids.loft}`]: entry('The Net Loft'),
      [`place:${ids.cellar}`]: entry('A cellar', 'other', false),
      [`place:${ids.mill}`]: entry('The Far Mill'),
      'service:buy-gear': entry('The Chandler'),
      'lodging:the eel': entry('The Eel', 'lodging'),
    },
  });
  const chapel = await place({ name: `${GM_NAME} ${tag}`, players_name: 'A small chapel', pack_id: packId, pack_entry_id: ids.chapel, pack_parent_id: ids.town, pack_key: '1' });
  await place({ name: `The Net Loft ${tag}`, pack_id: packId, pack_entry_id: ids.loft, pack_parent_id: ids.town });
  await place({ name: `A cellar ${tag}`, pack_id: packId, pack_entry_id: ids.cellar, pack_parent_id: ids.town, pack_key: '7' });
  const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: campaign, place_id: town, kind: 'description', body: 'Stalls by the quay.' }).select('id').single()).id as string;
  const visit = must(await world.admin.from('group_places').insert({ campaign_id: campaign, expedition_id: expedition, group_number: 1, place_id: town }).select('id').single()).id as string;
  if (options.townShown !== false) must(await world.admin.from('piece_shows').insert({ campaign_id: campaign, group_place_id: visit, piece_id: piece, group_number: 1 }).select());
  return { tag, ids, town, chapel };
}

beforeAll(async () => {
  world = await buildWorld();
  // The latecomer plays in the other campaign only.
  must(await world.admin.from('members').insert({ campaign_id: world.otherCampaignId, user_id: world.latecomer.id, base_role: 'player' }).select());
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Reedmouth (invented)', kind: 'adventure', format_version: 2 }).select('id').single()).id as string;
  const attached = await as(world.gm, attachPack, { campaignId: world.campaignId, packId });
  if (!attached.ok) throw new Error(attached.message);
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 120_000);

describe("the players' town list sends a shown pack place's map number (tsn-1, tsn-6)", () => {
  // Purpose: each shown entry comes with exactly the old columns plus map_number: a pack place's number from its own
  // row, or from its pack location while it has no row; none for a setting's shop, a lodging, a place with no key or a
  // place whose location sits under another town; a hidden place is not sent at all.
  it('sends the number of a shown pack place, and none elsewhere', async () => {
    const t = await scene();
    const rows = await read(world.playerA);
    expect(Object.keys(rows[0]!).sort()).toEqual(['entry_key', 'group_number', 'kind', 'map_number', 'name', 'open', 'place_name']);
    expect(rows.map((r) => [r.entry_key, r.name, r.map_number])).toEqual([
      [`place:${t.ids.chapel}`, 'A small chapel', '1'],
      ['service:buy-gear', 'The Chandler', null],
      ['lodging:the eel', 'The Eel', null],
      [`place:${t.ids.mill}`, 'The Far Mill', null],
      [`place:${t.ids.loft}`, `The Net Loft ${t.tag}`, null],
      [`place:${t.ids.market}`, 'The Reed Market', '3'],
    ]);
    // The hidden cellar sends nothing: not its key, its name or its number.
    expect(JSON.stringify(rows)).not.toContain(t.ids.cellar);
    expect(rows.map((r) => r.map_number)).not.toContain('7');
  });

  // Purpose (pn-1): a place's own name is never sent where it has a players' name: not the row's GM name, not the name
  // the town's list keeps for the GM.
  it("never sends a place's own name where it has a players' name", async () => {
    await scene();
    const sent = JSON.stringify(await read(world.playerA));
    expect(sent).not.toContain('Saint Gloam');
    expect(sent).not.toContain('Reed market (GM)');
  });

  // Purpose: the device names what the database sends: "1. A small chapel", "3. The Reed Market", a plain name with none.
  it('the device names it through townPlaceName', async () => {
    await scene();
    const places = (await loadSceneTowns(asDb(world.playerA), world.campaignId))?.get(1)?.places ?? [];
    expect(places.map(townPlaceName)).toEqual(expect.arrayContaining(['1. A small chapel', '3. The Reed Market', 'The Chandler']));
  });

  // Purpose: with the town not shown to the group, nothing is sent, number included (hard rule 5).
  it('a town not shown sends nothing', async () => {
    await scene({ townShown: false });
    expect(await read(world.playerA)).toEqual([]);
  });

  // Purpose: an outsider and another campaign's member read nothing, in either form.
  it('an outsider and another campaign’s member read nothing', async () => {
    await scene();
    expect(await read(world.outsider)).toEqual([]);
    expect(await read(world.latecomer)).toEqual([]);
    const named = await world.outsider.db.rpc('scene_town', { campaign: world.campaignId, as_player: world.playerA.id });
    expect(named.data ?? []).toEqual([]);
  });

  // Purpose: once the pack is detached, a place with no row sends no number and the list's own name, as before; a
  // place with its own row keeps its number.
  it('a detached pack gives no number to a place with no row', async () => {
    const t = await scene();
    const link = must(await world.admin.from('campaign_packs').select('id').eq('campaign_id', world.campaignId).eq('pack_id', packId).single());
    const detached = await as(world.gm, detachPack, { campaignId: world.campaignId, campaignPackId: link.id as string });
    if (!detached.ok) throw new Error(detached.message);
    // The last test of the file: the pack stays detached.
    const rows = await read(world.playerA);
    expect(rows.find((r) => r.entry_key === `place:${t.ids.market}`)).toMatchObject({ map_number: null });
    expect(rows.find((r) => r.entry_key === `place:${t.ids.chapel}`)).toMatchObject({ map_number: '1', name: 'A small chapel' });
  });
});
