// Issue #771: the sandbox copy (scripts/sandbox-copy.mjs) copies one campaign's current state into a new campaign.
// A campaign is seeded with characters of two players, one the GM holds and one nobody owns, a follower, packs (a
// shared one and its homebrew), a place with a map picture, a clock, a marching order, a company, a note on a log
// entry, a request, sessions, a check and a call two players both saw; it is retired; then it is copied for a third
// account. The copy runs as the tool runs it (SQL through the Supabase CLI, files with the secret key), on the test
// project or CI's local Supabase, never the main project. Rulings: the owner's, 7 Dec 2026 (Q1 to Q5, on #771).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';
import { sqlTarget } from './sqlTarget.ts';
import { COPY_TABLES, HAND_TABLES, SCOPES, SKIP_TABLES, copyCampaign, copySql, rowsOf, runSqlFile } from '../../scripts/sandbox-copy-lib.mjs';

let world: World;
let source = '';
let copy = '';
let sharedPack = '';
let homebrew = '';
let mapAsset = '';
const ids: Record<string, string> = {};
let sourceBefore = '';
let offBefore = 0;

const run = (sql: string) => runSqlFile(sqlTarget(), sql);
const select = <Row>(sql: string): Row[] => rowsOf(run(sql)) as Row[];
const one = <Row>(result: { data: unknown; error: unknown }) => must(result) as Row;

/** How many of the app's own triggers are switched off. */
const triggersOff = () =>
  Number(
    select<{ off: number }>(
      "select count(*) as off from pg_trigger tg join pg_class c on c.oid = tg.tgrelid join pg_namespace ns on ns.oid = c.relnamespace where ns.nspname = 'public' and not tg.tgisinternal and tg.tgenabled <> 'O'",
    )[0]?.off,
  );

/** Every row a campaign holds in these tables, as text, in a fixed order: the same text means the same rows. */
function rowsText(campaign: string, tables: string[]): string {
  const list = tables.map((table) => `('${table}', '${(SCOPES[table] ?? 's.campaign_id = $1').replaceAll("'", "''")}')`).join(', ');
  return select<{ name: string; rows: string }>(
    `select t.name, query_to_xml(format('select * from public.%I s where %s order by s::text', t.name, replace(t.scope, '$1', quote_literal('${campaign}') || '::uuid')), true, false, '')::text as rows ` +
      `from (values ${list}) t(name, scope) where to_regclass('public.' || quote_ident(t.name)) is not null order by t.name`,
  )
    .map((row) => `${row.name}\n${row.rows}`)
    .join('\n');
}

/** The ids of every row the source holds (copied or left behind), and its players' accounts. */
function sourceIds(): string[] {
  const tables = [...COPY_TABLES, ...HAND_TABLES, ...SKIP_TABLES];
  const found = new Set<string>([source, world.playerA.id, world.playerB.id]);
  for (const match of rowsText(source, tables).matchAll(/<id>([0-9a-f-]{36})<\/id>/g)) found.add(match[1]!);
  return [...found];
}

const byName = async (table: string, campaign: string, name: string, columns = '*') =>
  one<Record<string, unknown>>(await world.admin.from(table).select(columns).eq('campaign_id', campaign).eq('name', name).single());

beforeAll(async () => {
  world = await buildWorld();
  source = world.campaignId;
  const { admin } = world;
  const gm = world.gm.db;
  const c = source;
  ids.wren = world.wrenId;
  ids.ash = world.ashId;

  // Characters the GM holds and nobody owns (Q2 = b: both go to the sandbox player), and Player A's mule.
  ids.moss = one<{ id: string }>(await admin.from('actors').insert({ campaign_id: c, kind: 'pc', name: 'Moss the Lantern Bearer', owner_type: 'gm', approval: 'approved' }).select('id').single()).id;
  ids.fen = one<{ id: string }>(await admin.from('actors').insert({ campaign_id: c, kind: 'pc', name: 'Fen the Unclaimed', owner_type: 'user', owner_user_id: null, approval: 'approved' }).select('id').single()).id;
  ids.burr = one<{ id: string }>(await admin.from('actors').insert({ campaign_id: c, kind: 'animal', name: 'Burr the Mule', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved' }).select('id').single()).id;
  must(await admin.from('actors').update({ fields: { alignment: 'Stillwater' }, hp_current: 6 }).eq('id', ids.wren).select('id'));
  must(await admin.from('members').update({ active_actor_id: ids.wren }).eq('campaign_id', c).eq('user_id', world.playerA.id).select('id'));
  must(await admin.from('companies').update({ founder_ids: [ids.wren, ids.ash] }).eq('id', world.companyId).select('id'));

  // A map picture with its file, tied to a place; and a sigil (its row only).
  mapAsset = crypto.randomUUID();
  must(await admin.from('assets').insert({ id: mapAsset, campaign_id: c, kind: 'map', name: 'The Sunken Mill, a sketch', visibility: 'gm' }).select('id'));
  const uploaded = await admin.storage.from(BUCKET).upload(`${c}/${mapAsset}`, new Blob(['a sketch of the sunken mill'], { type: 'image/png' }));
  if (uploaded.error) throw uploaded.error;
  ids.place = one<{ id: string }>(await gm.from('places').insert({ campaign_id: c, name: 'The Sunken Mill', map_asset_id: mapAsset }).select('id').single()).id;
  const sigil = one<{ id: string }>(await admin.from('assets').insert({ campaign_id: c, kind: 'sigil', name: 'A heron', visibility: 'all' }).select('id').single()).id;
  must(await admin.from('campaigns').update({ sigil_asset_id: sigil }).eq('id', c).select('id'));

  // Lines: a sack with a whistle in it; and an eel trap from the campaign's homebrew.
  const sack = one<{ id: string }>(await admin.from('inventory_lines').insert({ campaign_id: c, actor_id: ids.wren, name: 'Oilcloth sack', qty: 1, how_got: 'bought' }).select('id').single()).id;
  must(await admin.from('inventory_lines').insert({ campaign_id: c, actor_id: ids.wren, name: 'Reed whistle', qty: 1, how_got: 'bought', container_line_id: sack }).select('id'));
  homebrew = one<{ id: string }>(await admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: c, name: 'Reedmouth homebrew', kind: 'homebrew' }).select('id').single()).id;
  const trap = one<{ id: string }>(await admin.from('library_entries').insert({ pack_id: homebrew, kind: 'item', pack_entry_id: 'eel-trap', name: 'Eel trap' }).select('id').single()).id;
  must(await admin.from('campaign_packs').insert({ campaign_id: c, pack_id: homebrew, option_choices: {}, priority: 50 }).select('id'));
  must(await admin.from('inventory_lines').insert({ campaign_id: c, actor_id: ids.ash, name: 'Eel trap', qty: 1, how_got: 'given', library_entry_id: trap, source_pack_id: homebrew }).select('id'));

  // A shared pack (the GM's library) with a call, sent to the party; both players saw it.
  const made = await gm.rpc('import_pack', {
    meta: { name: 'The ferry weirs', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' },
    entries: [{ kind: 'adventureHook', pack_entry_id: 'ferry-toll', name: 'The ferryman owes a toll', data: { text: 'A note under the ferry bell.', pays: 'A favour', giver: { name: 'Old Marrow', role: 'ferryman', place: '3 The ferry' }, order: 0 } }],
    replace_pack_id: null,
  });
  if (made.error) throw made.error;
  sharedPack = made.data as string;
  must(await admin.from('campaign_packs').insert({ campaign_id: c, pack_id: sharedPack, option_choices: {}, priority: 1 }).select('id'));
  const sent = await gm.rpc('send_hook', { campaign: c, pack: sharedPack, hook_key: 'ferry-toll', body: 'A note under the ferry bell.', pays: '' });
  if (sent.error) throw sent.error;
  const send = one<{ id: string }>(await admin.from('hook_sends').select('id').eq('campaign_id', c).single()).id;
  for (const person of [world.playerA, world.playerB]) {
    const seen = await person.db.rpc('mark_call_seen', { send });
    if (seen.error) throw seen.error;
    // Each player's own mark on it, and their Notes (#1658): not copied.
    const away = await person.db.rpc('put_notice_away', { campaign: c, notice_kind: 'hook', notice_about: send });
    if (away.error) throw away.error;
    const wrote = await person.db.rpc('write_player_notes', { campaign: c, body: 'The ferryman lies.' });
    if (wrote.error) throw wrote.error;
  }
  // A vote with both players' ballots (#1660): not copied, for the copy's one player would read them all.
  const vote = one<{ id: string }>(await admin.from('scene_votes').insert({ campaign_id: c, called_by: world.playerA.id, ends_at: new Date(Date.now() + 180_000).toISOString() }).select('id').single()).id;
  must(await admin.from('scene_ballots').insert([world.playerA, world.playerB].map((p) => ({ vote_id: vote, campaign_id: c, player_user_id: p.id, choice: 'nay' }))).select('id'));
  // The GM's timer (#1666): not copied, for it runs at one table at one moment.
  must(await admin.from('campaign_timers').insert({ campaign_id: c, paused_seconds: 90 }).select('id'));
  // Player A's suggestion, put away by the GM (#1661): not copied.
  const suggestion = one<{ id: string }>(await admin.from('scene_suggestions').insert({ campaign_id: c, player_user_id: world.playerA.id, actor_id: ids.wren, kind: 'wait', wait_for: 'dusk' }).select('id').single()).id;
  must(await admin.from('scene_suggestions_put_away').insert({ campaign_id: c, suggestion_id: suggestion, by_user_id: world.gm.id, by_gm: true }).select('id'));
  // Where it was given (#1658): sent before any expedition, so its place is put in as a send at the mill would keep it.
  must(await admin.from('hook_send_places').insert({ send_id: send, campaign_id: c, place_id: ids.place }).select('send_id'));
  // The GM ended it (#1728).
  const ended = await gm.rpc('end_hook', { send });
  if (ended.error) throw ended.error;
  // A thing destroyed there (#1659) stays destroyed in the copy.
  must(await admin.from('place_units_gone').insert({ campaign_id: c, place_id: ids.place, row_key: '0:thing', qty: 2, name: 'Damp letter' }).select('id'));
  // Coin given there to someone outside the party (#1732) stays given in the copy.
  must(await admin.from('place_units_gone').insert({ campaign_id: c, place_id: ids.place, row_key: '1:coin', coin: 'penny', qty: 5, name: '9 pennies', given_to: 'Old Marrow' }).select('id'));
  // The sack is a magic item from there, one property shown (#1665): the copy's own sack stays known the same way.
  const magic = one<{ id: string }>(
    await admin
      .from('magic_items')
      .insert({ campaign_id: c, source: 'place', place_id: ids.place, pack_id: sharedPack, spot: 2, face: 'Oilcloth sack', name: 'Sack of the Long Rain', property_ids: ['dry'], line_ids: [sack] })
      .select('id')
      .single(),
  ).id;
  must(await admin.from('magic_row_shows').insert({ campaign_id: c, magic_item_id: magic, row_id: 'dry', words: 'It keeps its load dry.', face: 'Oilcloth sack', book_order: 1 }).select('id'));
  // A creature's picture shown to the party, its copy a file of the campaign's (#1664), and put away by Player A.
  const picture = one<{ id: string }>(await admin.from('assets').insert({ campaign_id: c, kind: 'mapView', visibility: 'gm' }).select('id').single()).id;
  const art = await admin.storage.from(BUCKET).upload(`${c}/${picture}`, new Blob(['the bog lurker'], { type: 'image/png' }));
  if (art.error) throw art.error;
  must(await admin.from('picture_shows').insert({ campaign_id: c, group_number: 1, pack_id: sharedPack, entry_kind: 'statBlock', entry_id: 'bog-lurker', entry_name: 'Bog lurker', asset_id: picture, alt: 'A pale eye.' }).select('id'));
  const closed = await world.playerA.db.rpc('put_picture_away', { campaign: c, players_copy: picture });
  if (closed.error) throw closed.error;

  // How the GM has the mill explored (#1663) comes along, and their mark indoors (#2432).
  must(await admin.from('exploration_choices').insert({ campaign_id: c, place_id: ids.place, way: 'waterborne', outdoors: false }).select('id'));

  // State: the clock, the purse, the marching order.
  must(await admin.from('campaign_clocks').update({ seconds: 3600 }).eq('campaign_id', c).select('id'));
  must(await admin.from('purses').update({ coins: { crown: 3, penny: 12 } }).eq('actor_id', ids.wren).select('id'));
  must(await admin.from('marching_orders').update({ rows: [[ids.wren], [ids.ash, ids.moss]] }).eq('campaign_id', c).eq('group_number', 1).select('id'));

  // History and the rows that point at it: a past session the expedition began in, a check its encounter came from,
  // a note on a log entry, a request.
  ids.pastSession = one<{ id: string }>(await gm.from('sessions').insert({ campaign_id: c, number: 1 }).select('id').single()).id;
  ids.expedition = one<{ id: string }>(await gm.from('expeditions').insert({ campaign_id: c, mode: 'dungeon', session_id: ids.pastSession }).select('id').single()).id;
  // Player A's request to switch characters on it (#1827): not copied.
  must(await admin.from('character_switches').insert({ campaign_id: c, player_user_id: world.playerA.id, actor_id: ids.wren, expedition_id: ids.expedition }).select('id'));
  must(await admin.from('sessions').update({ ended_at: new Date().toISOString() }).eq('id', ids.pastSession).select('id'));
  must(await gm.from('sessions').insert({ campaign_id: c, number: 2 }).select('id'));
  const check = one<{ id: string }>(await gm.from('check_results').insert({ campaign_id: c, check_key: 'eels', name: 'Eel check', outcome: 'hit' }).select('id').single()).id;
  must(await gm.from('waiting_encounters').insert({ campaign_id: c, check_result_id: check }).select('id'));
  const line = one<{ id: string }>(await admin.from('events').select('id').eq('campaign_id', c).eq('target_id', ids.wren).order('seq').limit(1).single()).id;
  must(await gm.from('notes').insert({ campaign_id: c, text: 'The mill wheel still turns.', annotates_event_id: line }).select('id'));
  must(await gm.from('requests').insert({ campaign_id: c, kind: 'askGm', direction: 'gmAsks', actor_id: ids.wren, requester_id: world.playerA.id }).select('id'));

  // The party at the mill, its marker on the mill's grid, and the GM's plan for it (#1790).
  const visit = one<{ id: string }>(await gm.from('group_places').insert({ campaign_id: c, expedition_id: ids.expedition, group_number: 1, place_id: ids.place }).select('id').single()).id;
  const grid = one<{ id: string }>(await admin.from('level_grids').insert({ campaign_id: c, place_id: ids.place, asset_id: mapAsset, width: 9, height: 7, feet: 5, pixels: 70, walls: [], doors: [] }).select('id').single()).id;
  // A level with no map file, its grid made from the pack's squares (#1862).
  const loft = one<{ id: string }>(await admin.from('places').insert({ campaign_id: c, name: 'The mill loft' }).select('id').single()).id;
  must(await admin.from('level_grids').insert({ campaign_id: c, place_id: loft, asset_id: null, width: 6, height: 4, feet: 5, pixels: 70, walls: [], doors: [] }).select('id'));
  const marker = { campaign_id: c, group_number: 1, grid_id: grid, kind: 'place', path: [[1, 1]], at_col: 1, at_row: 1, feet: 0, clock_seconds: 3600, explored: [[1, 1]] };
  must(await admin.from('grid_moves').insert(marker).select('id'));
  const drawn = await gm.rpc('set_group_plan', { campaign: c, party_group: 1, grid, path: [[2, 1], [3, 2]] });
  if (drawn.error) throw drawn.error;
  expect(visit).toBe((drawn.data as { visit_id: string }).visit_id);
  // The party's open night (#1804), broken, from the clock's time now.
  must(await admin.from('group_nights').insert({ campaign_id: c, expedition_id: ids.expedition, group_number: 1, began_at: 3600, ends_at: 36000, broken: true }).select('id'));

  // Retired last (Q3 = a: the copy starts active).
  must(await admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', c).select('id'));

  sourceBefore = rowsText(source, [...COPY_TABLES, ...HAND_TABLES, ...SKIP_TABLES]);
  offBefore = triggersOff();
  const done = await copyCampaign({ target: sqlTarget(), storage: admin.storage, source, player: world.outsider.email });
  copy = done.campaignId!;
}, 300_000);

afterAll(async () => {
  if (world) await world.admin.from('campaigns').update({ retired_at: null }).eq('id', world.campaignId);
  if (world) await world.admin.from('packs').delete().eq('id', sharedPack);
  await tearDownWorld(world);
}, 120_000);

describe('the sandbox copy (#771)', () => {
  // Purpose: the copy is a new, active campaign named after the source, and the source is left retired.
  it('is named "<name> (sandbox)" and starts active', async () => {
    const [made] = must(await world.admin.from('campaigns').select('name, retired_at').eq('id', copy));
    expect(made).toEqual({ name: 'The Reedmouth Delve (sandbox)', retired_at: null });
    expect(must(await world.admin.from('campaigns').select('retired_at').eq('id', source))[0]?.retired_at).not.toBeNull();
  });

  // Purpose: the copy has exactly two members, the source's GM as its GM and the sandbox account as its one player,
  // who plays the character a source player was playing.
  it('has the GM and the sandbox player, nobody else', async () => {
    const members = must(await world.admin.from('members').select('user_id, base_role, active_actor_id').eq('campaign_id', copy).order('base_role'));
    const wren = await byName('actors', copy, 'Wren of the Lantern Wardens', 'id');
    expect(members).toEqual([
      { user_id: world.gm.id, base_role: 'gm', active_actor_id: null },
      { user_id: world.outsider.id, base_role: 'player', active_actor_id: wren.id },
    ]);
  });

  // Purpose (Q2 = b): every player character is the sandbox player's, the two players', the GM's and the ownerless one,
  // and a player's follower goes with them; the sandbox player reads them with their own sign-in.
  it('gives every character to the sandbox player, who can read them', async () => {
    const seen = must(await world.outsider.db.from('actors').select('name, kind, owner_type, owner_user_id').eq('campaign_id', copy).order('name'));
    expect(seen).toEqual(
      ['Ash the Reed Cutter', 'Burr the Mule', 'Fen the Unclaimed', 'Moss the Lantern Bearer', 'Wren of the Lantern Wardens'].map((name) => ({
        name,
        kind: name === 'Burr the Mule' ? 'animal' : 'pc',
        owner_type: 'user',
        owner_user_id: world.outsider.id,
      })),
    );
    const wren = await byName('actors', copy, 'Wren of the Lantern Wardens', 'id');
    expect(must(await world.admin.from('character_alignments').select('alignment, owner_user_id').eq('actor_id', wren.id))).toEqual([
      { alignment: 'Stillwater', owner_user_id: world.outsider.id },
    ]);
  });

  // Purpose: each character reads the same as in the source, its automatic rows (light, purse, rest, group) included.
  it('copies the characters as they are', async () => {
    const columns = 'kind, name, status, approval, hp_current, hp_max, fields, level, classes, notes, backstory, creation';
    for (const name of ['Wren of the Lantern Wardens', 'Ash the Reed Cutter', 'Moss the Lantern Bearer']) {
      expect(await byName('actors', copy, name, columns)).toEqual(await byName('actors', source, name, columns));
    }
    const wren = await byName('actors', copy, 'Wren of the Lantern Wardens', 'id');
    expect(must(await world.admin.from('purses').select('coins').eq('actor_id', wren.id))).toEqual([{ coins: { crown: 3, penny: 12 } }]);
    for (const table of ['character_lights', 'character_rests', 'party_group_members']) {
      expect([table, must(await world.admin.from(table).select('actor_id').eq('actor_id', wren.id)).length]).toEqual([table, 1]);
    }
  });

  // Purpose: ids hidden in lists and JSON follow the copy: the marching order and the company's founders name the
  // copy's characters, and the whistle is still in the copy's sack.
  it('points every link at the copy', async () => {
    const id = async (name: string) => (await byName('actors', copy, name, 'id')).id as string;
    const [wren, ash, moss] = [await id('Wren of the Lantern Wardens'), await id('Ash the Reed Cutter'), await id('Moss the Lantern Bearer')];
    expect(must(await world.admin.from('marching_orders').select('rows').eq('campaign_id', copy).eq('group_number', 1))).toEqual([{ rows: [[wren], [ash, moss]] }]);
    expect(must(await world.admin.from('companies').select('founder_ids').eq('campaign_id', copy))).toEqual([{ founder_ids: [wren, ash] }]);
    const sack = await byName('inventory_lines', copy, 'Oilcloth sack', 'id, actor_id');
    const whistle = await byName('inventory_lines', copy, 'Reed whistle', 'container_line_id');
    expect([sack.actor_id, whistle.container_line_id]).toEqual([wren, sack.id]);
  });

  // Purpose: the shared pack stays attached as it is; the homebrew is the copy's own, and an item from it points at it.
  it('keeps the packs, with a homebrew of its own', async () => {
    const attached = must(await world.admin.from('campaign_packs').select('pack_id, priority').eq('campaign_id', copy).order('priority'));
    const own = one<{ id: string; name: string; kind: string }>(await world.admin.from('packs').select('id, name, kind').eq('campaign_id', copy).single());
    expect([own.name, own.kind, own.id === homebrew]).toEqual(['Reedmouth homebrew', 'homebrew', false]);
    expect(attached).toEqual([
      { pack_id: sharedPack, priority: 1 },
      { pack_id: own.id, priority: 50 },
    ]);
    const entry = one<{ id: string }>(await world.admin.from('library_entries').select('id').eq('pack_id', own.id).eq('pack_entry_id', 'eel-trap').single());
    expect(await byName('inventory_lines', copy, 'Eel trap', 'library_entry_id, source_pack_id')).toEqual({ library_entry_id: entry.id, source_pack_id: own.id });
  });

  // Purpose: the place's map picture is the copy's own, and its file was copied to the copy's folder.
  it('copies the map picture and its file', async () => {
    const place = await byName('places', copy, 'The Sunken Mill', 'map_asset_id');
    const asset = one<{ id: string; storage_path: string }>(await world.admin.from('assets').select('id, storage_path').eq('id', place.map_asset_id as string).single());
    expect(asset.id).not.toBe(mapAsset);
    expect(asset.storage_path).toBe(`${copy}/${asset.id}`);
    const file = await world.admin.storage.from(BUCKET).download(asset.storage_path);
    expect(await file.data?.text()).toBe('a sketch of the sunken mill');
    const sigil = one<{ sigil_asset_id: string }>(await world.admin.from('campaigns').select('sigil_asset_id').eq('id', copy).single()).sigil_asset_id;
    expect(must(await world.admin.from('assets').select('campaign_id, name').eq('id', sigil))).toEqual([{ campaign_id: copy, name: 'A heron' }]);
  });

  // Purpose: the clock and the call carry over; the call seen by two players is seen once, by the sandbox player. Where
  // the call was given names the copy's own call and place; no player's own marks or Notes come along (#1658), nor a vote
  // and its secret ballots (#1660), nor a suggestion (#1661). Who gave it and that the GM ended it are the copy's own
  // call's too, once each (#1728). What was destroyed at the mill is destroyed at the copy's mill (#1659), and what was
  // given there to someone outside the party is given at the copy's, with who has it (#1732). The copy's mill is explored
  // the way the GM chose (#1663). A creature's picture shown stays shown, on the copy's own file, and who put it away
  // doesn't come along (#1664).
  it('carries the clock, the call, the picture shown and what was destroyed or given away over', async () => {
    const send = one<{ id: string }>(await world.admin.from('hook_sends').select('id').eq('campaign_id', copy).single()).id;
    const mill = await byName('places', copy, 'The Sunken Mill', 'id');
    expect(must(await world.admin.from('hook_send_places').select('send_id, place_id').eq('campaign_id', copy))).toEqual([{ send_id: send, place_id: mill.id }]);
    expect(must(await world.admin.from('hook_send_givers').select('send_id, name, role').eq('campaign_id', copy))).toEqual([{ send_id: send, name: 'Old Marrow', role: 'ferryman' }]);
    expect(must(await world.admin.from('hook_send_ends').select('send_id, undone').eq('campaign_id', copy))).toEqual([{ send_id: send, undone: false }]);
    expect(must(await world.admin.from('place_units_gone').select('place_id, row_key, coin, qty, name, given_to, undone').eq('campaign_id', copy).order('row_key'))).toEqual([
      { place_id: mill.id, row_key: '0:thing', coin: null, qty: 2, name: 'Damp letter', given_to: null, undone: false },
      { place_id: mill.id, row_key: '1:coin', coin: 'penny', qty: 5, name: '9 pennies', given_to: 'Old Marrow', undone: false },
    ]);
    expect(must(await world.admin.from('exploration_choices').select('place_id, way, over_mark, outdoors, undone').eq('campaign_id', copy))).toEqual([{ place_id: mill.id, way: 'waterborne', over_mark: false, outdoors: false, undone: false }]);
    // The magic item names the copy's own place and sack, with what is shown of it (#1665).
    const sack = await byName('inventory_lines', copy, 'Oilcloth sack', 'id');
    const magic = one<{ id: string; place_id: string; line_ids: string[] }>(await world.admin.from('magic_items').select('id, place_id, line_ids').eq('campaign_id', copy).single());
    expect(magic).toMatchObject({ place_id: mill.id, line_ids: [sack.id] });
    expect(must(await world.admin.from('magic_row_shows').select('magic_item_id, row_id, words, shown').eq('campaign_id', copy))).toEqual([{ magic_item_id: magic.id, row_id: 'dry', words: 'It keeps its load dry.', shown: true }]);
    // The picture shown is the copy's own file, still shown there (#1664).
    const shown = one<{ asset_id: string }>(await world.admin.from('picture_shows').select('asset_id, group_number, alt, shown').eq('campaign_id', copy).single());
    expect(shown).toMatchObject({ group_number: 1, alt: 'A pale eye.', shown: true });
    expect(await (await world.admin.storage.from(BUCKET).download(`${copy}/${shown.asset_id}`)).data?.text()).toBe('the bog lurker');
    for (const table of ['player_marks', 'player_notes', 'scene_votes', 'scene_ballots', 'campaign_timers', 'scene_suggestions', 'scene_suggestions_put_away', 'picture_put_aways', 'character_switches', 'added_note_marks']) expect([table, must(await world.admin.from(table).select('id').eq('campaign_id', copy))]).toEqual([table, []]);
    expect(must(await world.admin.from('campaign_clocks').select('seconds').eq('campaign_id', copy))).toEqual([{ seconds: 3600 }]);
    expect(must(await world.admin.from('hook_sends').select('hook_key').eq('campaign_id', copy))).toEqual([{ hook_key: 'ferry-toll' }]);
    expect(must(await world.admin.from('calls_seen').select('player_user_id').eq('campaign_id', copy))).toEqual([{ player_user_id: world.outsider.id }]);
  });

  // Purpose: a level's grid with no map file (#1862) comes along, and still names no picture in the copy.
  it('carries a level with no map file over', async () => {
    expect(must(await world.admin.from('level_grids').select('asset_id, width, height').eq('campaign_id', copy).is('asset_id', null))).toEqual([{ asset_id: null, width: 6, height: 4 }]);
  });

  // Purpose: the GM's plan for the party comes along (#1790) and still stands in the copy, on the copy's own grid; the
  // sandbox player reads none of it.
  it("carries the party's plan on the map over, for the GM alone", async () => {
    const grid = one<{ id: string }>(await world.admin.from('level_grids').select('id').eq('campaign_id', copy).not('asset_id', 'is', null).single()).id;
    const read = (db: typeof world.gm.db) => db.rpc('group_plans_now', { campaign: copy });
    expect(must(await read(world.gm.db))).toEqual([{ group_number: 1, grid_id: grid, path: [[2, 1], [3, 2]], way: null }]);
    expect(must(await read(world.outsider.db))).toEqual([]);
  });

  // Purpose: the party's open night comes along (#1804) and still stands in the copy, broken as it was; the sandbox
  // player reads none of it.
  it("carries the party's open night over, for the GM alone", async () => {
    const read = (db: typeof world.gm.db) => db.rpc('group_nights_now', { campaign: copy });
    expect(must(await read(world.gm.db))).toMatchObject([{ group_number: 1, began_at: 3600, ends_at: 36000, broken: true }]);
    expect(must(await read(world.outsider.db))).toEqual([]);
  });

  // Purpose: the history is left out, and what pointed at it no longer does: no past session (the expedition's link is
  // emptied), no request (Q4 = c), and the note on a log entry stays as a plain note (Q5 = b). The one check result
  // kept is the one a waiting encounter comes from (an encounter needs its source).
  it('leaves the history out', async () => {
    expect(must(await world.admin.from('sessions').select('number').eq('campaign_id', copy))).toEqual([{ number: 2 }]);
    expect(must(await world.admin.from('expeditions').select('mode, session_id').eq('campaign_id', copy))).toEqual([{ mode: 'dungeon', session_id: null }]);
    const [waiting] = must(await world.admin.from('waiting_encounters').select('check_result_id').eq('campaign_id', copy));
    expect(must(await world.admin.from('check_results').select('id, name').eq('campaign_id', copy))).toEqual([{ id: waiting?.check_result_id, name: 'Eel check' }]);
    for (const table of ['requests', 'sheet_changes', 'rolls', 'invites']) {
      expect([table, must(await world.admin.from(table).select('id').eq('campaign_id', copy))]).toEqual([table, []]);
    }
    expect(must(await world.admin.from('notes').select('text, annotates_event_id').eq('campaign_id', copy))).toEqual([
      { text: 'The mill wheel still turns.', annotates_event_id: null },
    ]);
  });

  // Purpose (hard rules 3 and 4): the copy's log holds one line, which the GM reads, saying which campaign it copies.
  it('starts its log with one line naming the source', async () => {
    const lines = must(await world.gm.db.from('events').select('type, audience, actor_user_id, after').eq('campaign_id', copy));
    expect(lines.map((line) => [line.type, line.audience, line.actor_user_id, (line.after as Record<string, unknown>).name, (line.after as Record<string, unknown>).copied_from])).toEqual([
      ['campaign.create', 'all', world.gm.id, 'The Reedmouth Delve (sandbox)', { id: source, name: 'The Reedmouth Delve' }],
    ]);
  });

  // Purpose: nothing in the copy still holds the id of a source row or a source player's account.
  it('holds no id of the source', () => {
    const copied = rowsText(copy, [...COPY_TABLES, ...HAND_TABLES]);
    expect(sourceIds().filter((id) => copied.includes(id))).toEqual([]);
  });

  // Purpose: the source is only read: every row it holds, in every table, is as it was.
  it('leaves the source as it was', () => {
    expect(rowsText(source, [...COPY_TABLES, ...HAND_TABLES, ...SKIP_TABLES])).toBe(sourceBefore);
  });

  // Purpose (Q1 = A): every trigger is on again after the copy, and they work: a change in the copy is logged.
  it('switches every trigger back on', async () => {
    expect(triggersOff()).toBe(offBefore);
    const wren = await byName('actors', copy, 'Wren of the Lantern Wardens', 'id');
    must(await world.gm.db.from('actors').update({ hp_current: 5 }).eq('id', wren.id).select('id'));
    expect(must(await world.admin.from('events').select('type').eq('campaign_id', copy).eq('target_id', wren.id)).length).toBe(1);
  });

  // Purpose: a copy that fails inside the block keeps nothing and leaves every trigger on (here: a picture the
  // script didn't see).
  it('keeps nothing when the block fails', () => {
    const target = crypto.randomUUID();
    const sql = copySql({ source, player: world.outsider.id, preset: { [source]: target } });
    expect(() => run(sql)).toThrow(/pictures or homebrew changed/);
    expect(select(`select id from public.campaigns where id = '${target}'`)).toEqual([]);
    expect(triggersOff()).toBe(offBefore);
  });

  // Purpose: when the database part fails after the files were copied, the copied files are taken back.
  it('takes the copied files back when the copy fails', async () => {
    let target = '';
    const failing = (where: string[], sql: string) => {
      if (!sql.startsWith('do $copy$')) return runSqlFile(where, sql);
      target = /dst uuid := '([0-9a-f-]{36})'/.exec(sql)?.[1] ?? '';
      throw new Error('stopped on purpose');
    };
    await expect(copyCampaign({ target: sqlTarget(), storage: world.admin.storage, source, player: world.outsider.id, run: failing })).rejects.toThrow('stopped on purpose');
    expect(target).not.toBe('');
    expect((await world.admin.storage.from(BUCKET).list(target)).data).toEqual([]);
  });

  // Purpose: the sandbox player can't be the source's GM (the copy has one GM and one player), and nothing is made.
  it("refuses the GM's own account as the player", async () => {
    await expect(copyCampaign({ target: sqlTarget(), storage: world.admin.storage, source, player: world.gm.id })).rejects.toThrow(/can't be the campaign's GM/);
  });
});
