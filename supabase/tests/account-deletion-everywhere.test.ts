// Deleting an account keeps every row it is linked to, on every table (Francis, 2026-11-24, "yes to both questions",
// #77's ⚑ 5; supabase/migrations/20261124160000_account_deletion_keeps_rows.sql). TEST project only; invented
// content. Written in a cloud session, where database tests can't run against Supabase: rehearsed in a local Postgres
// with every migration applied; CI's database job is the first real run.
//   Purpose:
//   1. Every link starts set to the account that made the row (the GM's rows, Player A's character, note, sheet change
//      and the question the GM asked them), so the deletions below have something to empty.
//   2. A link to an account that still stands can't be emptied by hand, by the GM or with the secret key.
//   3. Deleting a player who made a character, a note and a sheet change, was asked a question, and has a put-away mark
//      and Notes of their own (#1658), a picture put away (#1664) and a trap's alert (#1796), succeeds; each row stays,
//      with its link to them emptied.
//   4. After that player's deletion, the GM's Undo of an earlier change to the player's character still works (the
//      database's own lines for the emptied links are not later changes).
//   5. After that player's deletion, another player can't read or change the GM's question to them: a question with
//      no player but a character is not the party's (20261125150000_account_deletion_orphaned_requests_stay_hidden.sql).
//   6. The party's request (the GM asks everyone: no player, no character) is still read by every member, its lines
//      too, after a player's deletion.
//   7. In a retired campaign, deleting a player whose character is in it succeeds; the character stays, with no player.
//   8. Deleting the GM who created the (retired) campaign and made rows in every area succeeds; every row stays, its
//      link emptied.
//   9. In the retired campaign, every other change is still refused, even with the secret key.
// And the rows a cascade used to take (Francis, 2026-11-25, "2 a, 3 as recommended", on #84's ⚑ 1 and ⚑ 2;
// supabase/migrations/20261125090000_account_deletion_keeps_asks_and_homebrew.sql), in a world of their own:
//  10. A standing account's asker, a message's player, a recipient and a pack's owner can't be emptied by hand, even
//      with the secret key; a request a player asks can't be made without its asker.
//  11. Deleting a player who asked the GM something succeeds: the request stays with no asker, and the messages sent
//      to them (a thread message, and a message's recipient row) stay with no player; their membership goes.
//  12. After the asker's deletion, the GM's answer to their request isn't readable by another player (its lines are
//      the GM's alone once the asker is gone; 20261125150000_account_deletion_orphaned_requests_stay_hidden.sql).
//  13. Deleting the GM keeps the campaign's own homebrew pack and what hangs on it (an entry, its link to the
//      campaign), its owner emptied; the GM's membership and their personal library pack (attached or not) go.
// Not in this file (they need a pack's places, shops, weather or activities set up; rehearsed locally only):
// activity_runs, camps, camp_entries, place_moves, weather_rolls, shop_stock, knowledge_shares, place_rule_switches,
// town_piece_shows. Their guards are skipped by the same WHEN as the tables here.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
// The GM's rows: table → [row id, its link column].
const gmRows: Record<string, { id: string; link: string }> = {};
let reed = '';
let note = '';
let sheetChange = '';
let question = '';
let hpChange = '';
let partyAsk = '';

const rowOf = async (table: string, id: string, columns: string) =>
  must(await world.admin.from(table).select(columns).eq('id', id)) as unknown as Record<string, unknown>[];
const rowOfIn = async (w: World, table: string, id: string, columns: string) =>
  must(await w.admin.from(table).select(columns).eq('id', id)) as unknown as Record<string, unknown>[];
const profileGone = async (id: string) => expect(must(await world.admin.from('profiles').select('id').eq('id', id))).toEqual([]);

beforeAll(async () => {
  world = await buildWorld();
  const c = world.campaignId;
  const gm = world.gm.db;
  const make = async (table: string, link: string, values: Record<string, unknown>) => {
    const made = must(await gm.from(table).insert({ campaign_id: c, ...values }).select('id').single()) as { id: string };
    gmRows[table] = { id: made.id, link };
    return made.id;
  };
  await make('sessions', 'started_by', { number: 1 });
  const expedition = await make('expeditions', 'started_by', { mode: 'dungeon' });
  const place = await make('places', 'created_by', { name: 'The Drowned Stair' });
  const visit = await make('group_places', 'created_by', { expedition_id: expedition, group_number: 1, place_id: place });
  const piece = await make('place_pieces', 'created_by', { place_id: place, kind: 'exit', body: 'An archway to the east' });
  await make('piece_shows', 'created_by', { group_place_id: visit, piece_id: piece, group_number: 1 });
  await make('travel_groups', 'created_by', { expedition_id: expedition, group_number: 1, day: 0, total: 8 });
  await make('group_lost', 'created_by', { expedition_id: expedition, group_number: 1, since_day: 0 });
  await make('reminders', 'created_by', { label: 'Wandering eels', every_value: 2, every_unit: 'turns' });
  const check = await make('check_results', 'created_by', { check_key: 'eels', name: 'Eel check', outcome: 'hit' });
  await make('waiting_encounters', 'created_by', { check_result_id: check });
  await make('table_pins', 'created_by', { table_id: 'bog-things' });
  await make('table_reads', 'created_by', { table_id: 'bog-things', roll: '3', row_text: 'A heron' });
  await make('expedition_places', 'created_by', { expedition_id: expedition, name: 'The Drowned Stair', mode: 'dungeon' });
  await make('gm_messages', 'created_by', { body: 'The water rises.' });
  // A row of the place's book text shown (#1657): no signed-in person may insert one, so the secret key does, as the GM's.
  const bookRow = { campaign_id: c, place_id: place, group_number: 1, row_id: 'arrive', words: { blocks: [{ p: 'Water on the stair.' }] }, book_order: 1, created_by: world.gm.id };
  gmRows.place_row_shows = { id: (must(await world.admin.from('place_row_shows').insert(bookRow).select('id').single()) as { id: string }).id, link: 'created_by' };
  // The GM's way of exploring for the place (#1663): made through its function alone, so the secret key does it here too.
  const chosen = { campaign_id: c, place_id: place, way: 'waterborne', created_by: world.gm.id };
  gmRows.exploration_choices = { id: (must(await world.admin.from('exploration_choices').insert(chosen).select('id').single()) as { id: string }).id, link: 'created_by' };
  // The party's plan on a level's map (#1790), with the marker it was drawn from: made through its functions alone too.
  const insert = async (table: string, row: Record<string, unknown>) => (must(await world.admin.from(table).insert({ campaign_id: c, ...row }).select('id').single()) as { id: string }).id;
  const plan = await insert('assets', { kind: 'map', name: 'The Drowned Stair, a plan', visibility: 'gm' });
  const grid = await insert('level_grids', { place_id: place, asset_id: plan, width: 5, height: 5, feet: 5, pixels: 70, walls: [], doors: [] });
  // A level's grid with no map file (#1862): made by the GM, through its function (the table writes its maker itself).
  const loft = await insert('places', { name: 'The Drowned Loft' });
  const drawn = must(await gm.rpc('draw_level_grid', { place: loft, width: 5, height: 5, feet: 5 })) as unknown as { id: string };
  gmRows.level_grids = { id: drawn.id, link: 'created_by' };
  const marker = await insert('grid_moves', { group_number: 1, grid_id: grid, kind: 'place', path: [[1, 1]], at_col: 1, at_row: 1, feet: 0, clock_seconds: 0, explored: [[1, 1]] });
  gmRows.group_plans = { id: await insert('group_plans', { group_number: 1, grid_id: grid, from_move_id: marker, visit_id: visit, path: [[2, 1]], created_by: world.gm.id }), link: 'created_by' };
  // The party's open night (#1804): made through its function alone too.
  gmRows.group_nights = { id: await insert('group_nights', { expedition_id: expedition, group_number: 1, began_at: 0, ends_at: 32400, created_by: world.gm.id }), link: 'created_by' };
  // Who a place's rule caught (#1911): made through its function alone too.
  gmRows.rule_hits = {
    id: await insert('rule_hits', {
      group_number: 1, place_id: place, pack_id: crypto.randomUUID(), entry_id: 'drowned-stair', rule_id: 'slick-steps', rule_name: 'Slick steps', place_name: 'The Drowned Stair',
      hits: [{ actor: world.wrenId, name: 'Wren', damage: 1 }], created_by: world.gm.id,
    }),
    link: 'created_by',
  };
  // A trap sprung on Player A's character (#1796), and the alert, which is Player A's.
  gmRows.trap_changes = {
    id: await insert('trap_changes', { place_id: place, row_id: 'low-step', state: 'sprung', trap_name: 'The low step', caught: [{ actor: world.wrenId, name: 'Wren', damage: 1, words: [] }], created_by: world.gm.id }),
    link: 'created_by',
  };
  await insert('trap_alerts', { change_id: gmRows.trap_changes.id, actor_id: world.wrenId, player_user_id: world.playerA.id, damage: 1, effects: [] });
  question = await make('requests', 'created_by',{ kind: 'askGm', direction: 'gmAsks', actor_id: world.wrenId, requester_id: world.playerA.id });
  // The party's request: the GM asks everyone, no player and no character.
  partyAsk = (must(await gm.from('requests').insert({ campaign_id: c, kind: 'escapeRoll', direction: 'gmAsks', text: 'Everyone: swim for it.' }).select('id').single()) as { id: string }).id;
  // A change to Player A's character, made by the GM before the player's account goes.
  must(await gm.from('actors').update({ hp_current: 6 }).eq('id', world.wrenId).select('id'));
  hpChange = (must(await world.admin.from('events').select('id').eq('target_id', world.wrenId).eq('type', 'actors.update').eq('actor_user_id', world.gm.id).order('seq', { ascending: false }).limit(1))[0] as { id: string }).id;
  // Player A's own rows.
  const a = world.playerA.db;
  reed = (must(await a.from('actors').insert({ campaign_id: c, kind: 'pc', name: 'Reed the Eel-Catcher', owner_type: 'user', owner_user_id: world.playerA.id }).select('id').single()) as { id: string }).id;
  note = (must(await a.from('notes').insert({ campaign_id: c, text: 'The eels follow the lantern.' }).select('id').single()) as { id: string }).id;
  const asked = await a.rpc('request_sheet_change', { actor: world.wrenId, field: 'hpMax', label: 'Max HP', to_value: 12 });
  if (asked.error) throw asked.error;
  sheetChange = (must(await world.admin.from('sheet_changes').select('id').eq('actor_id', world.wrenId))[0] as { id: string }).id;
  // Player A's own mark and Notes (#1658).
  const away = await a.rpc('put_notice_away', { campaign: c, notice_kind: 'level', notice_about: 'level-4' });
  if (away.error) throw away.error;
  const wrote = await a.rpc('write_player_notes', { campaign: c, body: 'The eels know the stair.' });
  if (wrote.error) throw wrote.error;
  // A vote Player A called and voted in, still open (#1660).
  const vote = (must(await world.admin.from('scene_votes').insert({ campaign_id: c, called_by: world.playerA.id, ends_at: new Date(Date.now() + 180_000).toISOString() }).select('id').single()) as { id: string }).id;
  must(await world.admin.from('scene_ballots').insert({ vote_id: vote, campaign_id: c, player_user_id: world.playerA.id, choice: 'nay' }).select('id'));
  // The GM's timer, paused (#1666): it is linked to no person.
  must(await world.admin.from('campaign_timers').insert({ campaign_id: c, minutes: 7, paused_seconds: 90 }).select('id'));
  // A suggestion Player A sent and passed on, and their own mark of putting it away (#1661).
  const suggestion = (must(await world.admin.from('scene_suggestions').insert({ campaign_id: c, player_user_id: world.playerA.id, actor_id: world.wrenId, kind: 'wait', wait_for: 'dusk', to_gm: true, passed_by: world.playerA.id, passed_at: new Date().toISOString() }).select('id').single()) as { id: string }).id;
  must(await world.admin.from('scene_suggestions_put_away').insert({ campaign_id: c, suggestion_id: suggestion, by_user_id: world.playerA.id, by_gm: false }).select('id'));
  // Player A's request to switch characters, which the GM refused (#1827).
  const switchAsked = { campaign_id: c, player_user_id: world.playerA.id, actor_id: world.wrenId, expedition_id: expedition, status: 'refused', answered_by: world.gm.id, answered_at: new Date().toISOString() };
  gmRows.character_switches = { id: (must(await world.admin.from('character_switches').insert(switchAsked).select('id').single()) as { id: string }).id, link: 'answered_by' };
  // A creature's picture shown to the party (#1664), put in as the GM's; Player A put it away.
  const copy = (must(await world.admin.from('assets').insert({ campaign_id: c, kind: 'mapView', visibility: 'gm' }).select('id').single()) as { id: string }).id;
  const pack = (must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, campaign_id: c, name: 'Reedmouth homebrew', kind: 'homebrew' }).select('id').single()) as { id: string }).id;
  const shown = { campaign_id: c, group_number: 1, pack_id: pack, entry_kind: 'statBlock', entry_id: 'bog-lurker', entry_name: 'Bog lurker', asset_id: copy, alt: 'A pale eye.', created_by: world.gm.id };
  gmRows.picture_shows = { id: (must(await world.admin.from('picture_shows').insert(shown).select('id').single()) as { id: string }).id, link: 'created_by' };
  const closed = await a.rpc('put_picture_away', { campaign: c, players_copy: copy });
  if (closed.error) throw closed.error;
  // The GM put away the note on what Player A added (#1825).
  must(await world.admin.from('added_note_marks').insert({ campaign_id: c, player_user_id: world.playerA.id, through_seq: 7 }).select('id'));
}, 300_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('deleting an account keeps every row it is linked to', () => {
  it('every link starts set to the account that made the row', async () => {
    for (const [table, row] of Object.entries(gmRows)) {
      expect([table, (await rowOf(table, row.id, row.link))[0]?.[row.link]]).toEqual([table, world.gm.id]);
    }
    expect(await rowOf('actors', reed, 'owner_user_id, created_by')).toEqual([{ owner_user_id: world.playerA.id, created_by: world.playerA.id }]);
    expect(await rowOf('notes', note, 'created_by')).toEqual([{ created_by: world.playerA.id }]);
    expect(await rowOf('sheet_changes', sheetChange, 'requester_id, created_by')).toEqual([{ requester_id: world.playerA.id, created_by: world.playerA.id }]);
    expect(await rowOf('requests', question, 'requester_id')).toEqual([{ requester_id: world.playerA.id }]);
  });

  it("a standing account's link can't be emptied by hand, by the GM or with the secret key", async () => {
    const place = gmRows.places!.id;
    expect((await world.gm.db.from('places').update({ created_by: null }).eq('id', place).select('id')).error).not.toBeNull();
    expect((await world.admin.from('places').update({ created_by: null }).eq('id', place).select('id')).error).not.toBeNull();
    expect((await world.admin.from('sessions').update({ started_by: null }).eq('id', gmRows.sessions!.id).select('id')).error).not.toBeNull();
    expect((await world.admin.from('requests').update({ requester_id: null }).eq('id', question).select('id')).error).not.toBeNull();
    expect(await rowOf('places', place, 'created_by')).toEqual([{ created_by: world.gm.id }]);
  });

  it('deleting a player who made a character, a note and a sheet change, and was asked a question, succeeds; each row stays', async () => {
    expect((await world.admin.auth.admin.deleteUser(world.playerA.id)).error).toBeNull();
    await profileGone(world.playerA.id);
    expect(await rowOf('actors', reed, 'name, owner_user_id, created_by')).toEqual([{ name: 'Reed the Eel-Catcher', owner_user_id: null, created_by: null }]);
    expect(await rowOf('actors', world.wrenId, 'owner_user_id')).toEqual([{ owner_user_id: null }]);
    expect(await rowOf('notes', note, 'text, created_by')).toEqual([{ text: 'The eels follow the lantern.', created_by: null }]);
    expect(await rowOf('sheet_changes', sheetChange, 'to_value, requester_id, created_by')).toEqual([{ to_value: 12, requester_id: null, created_by: null }]);
    expect(await rowOf('requests', question, 'requester_id, created_by')).toEqual([{ requester_id: null, created_by: world.gm.id }]);
    const own = async (table: string, columns: string) => must(await world.admin.from(table).select(columns).eq('campaign_id', world.campaignId)) as unknown as Record<string, unknown>[];
    expect(await own('player_marks', 'about, player_user_id')).toEqual([{ about: 'level-4', player_user_id: null }]);
    expect(await own('player_notes', 'body, player_user_id')).toEqual([{ body: 'The eels know the stair.', player_user_id: null }]);
    expect(await own('trap_alerts', 'damage, player_user_id')).toEqual([{ damage: 1, player_user_id: null }]);
    expect(await own('scene_votes', 'called_by, state')).toEqual([{ called_by: null, state: 'open' }]);
    expect(await own('scene_ballots', 'choice, player_user_id')).toEqual([{ choice: 'nay', player_user_id: null }]);
    expect(await own('campaign_timers', 'minutes, paused_seconds')).toEqual([{ minutes: 7, paused_seconds: 90 }]);
    expect(await own('scene_suggestions', 'wait_for, player_user_id, passed_by')).toEqual([{ wait_for: 'dusk', player_user_id: null, passed_by: null }]);
    expect(await own('scene_suggestions_put_away', 'by_gm, by_user_id')).toEqual([{ by_gm: false, by_user_id: null }]);
    expect(await own('picture_put_aways', 'undone, player_user_id')).toEqual([{ undone: false, player_user_id: null }]);
    expect(await own('character_switches', 'status, player_user_id, answered_by')).toEqual([{ status: 'refused', player_user_id: null, answered_by: world.gm.id }]);
    expect(await own('added_note_marks', 'through_seq, player_user_id')).toEqual([{ through_seq: 7, player_user_id: null }]);
  });

  it("after that player's deletion, the GM's Undo of an earlier change to their character still works", async () => {
    await profileGone(world.playerA.id);
    expect((await world.gm.db.rpc('undo_request', { event_id: hpChange })).error).toBeNull();
    expect(await rowOf('actors', world.wrenId, 'hp_current')).toEqual([{ hp_current: 7 }]);
  });

  it("after that player's deletion, another player can't read or change the GM's question to them", async () => {
    await profileGone(world.playerA.id);
    const b = world.playerB.db;
    expect(must(await b.from('requests').select('id').eq('id', question))).toEqual([]);
    expect(must(await b.from('requests').update({ entry: { roll: 20 } }).eq('id', question).select('id'))).toEqual([]);
    expect(await rowOf('requests', question, 'entry')).toEqual([{ entry: null }]);
  });

  it("the party's request (no player, no character) is still read by every member, its lines too, after a player's deletion", async () => {
    await profileGone(world.playerA.id);
    const b = world.playerB.db;
    expect(must(await b.from('requests').select('id, text').eq('id', partyAsk))).toEqual([{ id: partyAsk, text: 'Everyone: swim for it.' }]);
    expect(must(await b.from('events').select('id').eq('target_id', partyAsk)).length).toBeGreaterThan(0);
  });

  it('in a retired campaign, deleting a player whose character is in it succeeds; the character stays with no player', async () => {
    must(await world.admin.from('campaigns').update({ retired_at: new Date().toISOString() }).eq('id', world.campaignId).select('id'));
    expect((await world.admin.auth.admin.deleteUser(world.playerB.id)).error).toBeNull();
    await profileGone(world.playerB.id);
    expect(await rowOf('actors', world.ashId, 'name, owner_user_id')).toEqual([{ name: 'Ash the Reed Cutter', owner_user_id: null }]);
  });

  it('deleting the GM who created the retired campaign and made rows in every area succeeds; every row stays, its link emptied', async () => {
    expect((await world.admin.auth.admin.deleteUser(world.gm.id)).error).toBeNull();
    await profileGone(world.gm.id);
    expect(await rowOf('campaigns', world.campaignId, 'name, created_by')).toEqual([{ name: 'The Reedmouth Delve', created_by: null }]);
    for (const [table, row] of Object.entries(gmRows)) {
      expect([table, await rowOf(table, row.id, row.link)]).toEqual([table, [{ [row.link]: null }]]);
    }
  });

  it('in the retired campaign every other change is still refused, even with the secret key', async () => {
    expect((await world.admin.from('places').update({ name: 'Elsewhere' }).eq('id', gmRows.places!.id).select('id')).error).not.toBeNull();
    expect((await world.admin.from('campaigns').update({ name: 'Elsewhere' }).eq('id', world.campaignId).select('id')).error).not.toBeNull();
    expect((await world.admin.from('actors').update({ name: 'Elsewhere' }).eq('id', world.ashId).select('id')).error).not.toBeNull();
    expect(await rowOf('places', gmRows.places!.id, 'name')).toEqual([{ name: 'The Drowned Stair' }]);
  });
});

describe("deleting an account keeps a player's requests, the messages sent to them and the campaign's homebrew", () => {
  let second: World;
  let asked = '';
  let thread = '';
  let recipient = '';
  let homebrew = '';
  let homebrewEntry = '';
  let library = '';

  beforeAll(async () => {
    second = await buildWorld();
    const c = second.campaignId;
    const sent = await second.playerA.db.rpc('send_request', { campaign: c, actor: second.wrenId, kind: 'describe', body: 'Wade across the eel pool.' });
    if (sent.error) throw sent.error;
    asked = (must(await second.admin.from('requests').select('id').eq('campaign_id', c).eq('direction', 'playerAsks'))[0] as { id: string }).id;
    const toWren = await second.gm.db.rpc('send_messages', { campaign: c, to_characters: [second.wrenId], body: 'The eels are watching you.' });
    if (toWren.error) throw toWren.error;
    thread = (must(await second.admin.from('messages').select('id').eq('campaign_id', c).eq('actor_id', second.wrenId))[0] as { id: string }).id;
    // A message of the older kind: no function writes one any more, but its rows stay (audit row 44).
    const note = (must(await second.admin.from('gm_messages').insert({ campaign_id: c, body: 'A cold wind off the marsh.', everyone: false }).select('id').single()) as { id: string }).id;
    recipient = (must(await second.admin.from('message_recipients').insert({ message_id: note, campaign_id: c, actor_id: second.wrenId, user_id: second.playerA.id }).select('id').single()) as { id: string }).id;
    // The campaign's own homebrew pack, with an entry and its link to the campaign.
    homebrew = (must(await second.admin.from('packs').insert({ owner_user_id: second.gm.id, campaign_id: c, name: 'Homebrew', kind: 'homebrew' }).select('id').single()) as { id: string }).id;
    homebrewEntry = (must(await second.admin.from('library_entries').insert({ pack_id: homebrew, kind: 'item', pack_entry_id: 'bog-lantern', name: 'Bog lantern' }).select('id').single()) as { id: string }).id;
    must(await second.admin.from('campaign_packs').insert({ campaign_id: c, pack_id: homebrew, option_choices: {}, priority: 50 }).select('id'));
    // A pack in the GM's own library, attached to the campaign too.
    const made = await second.gm.db.rpc('import_pack', {
      meta: { name: 'Marsh lore', version: '1', kind: 'adventure', format_version: 2, source: '', notes: '' },
      entries: [{ kind: 'adventureHook', pack_entry_id: 'ew-reed-flute', name: 'The lost reed flute', data: { text: 'A flute in the reeds.', pays: 'A song', giver: null, order: 0 } }],
      replace_pack_id: null,
    });
    if (made.error) throw made.error;
    library = made.data as string;
    must(await second.admin.from('campaign_packs').insert({ campaign_id: c, pack_id: library, option_choices: {}, priority: 49 }).select('id'));
  }, 300_000);

  afterAll(async () => {
    await tearDownWorld(second);
  }, 60_000);

  it("a standing account's asker, a message's player, a recipient and a pack's owner can't be emptied by hand", async () => {
    const admin = second.admin;
    expect((await admin.from('requests').update({ requester_id: null }).eq('id', asked).select('id')).error).not.toBeNull();
    expect((await second.gm.db.from('requests').update({ requester_id: null }).eq('id', asked).select('id')).error).not.toBeNull();
    expect((await admin.from('messages').update({ player_user_id: null }).eq('id', thread).select('id')).error).not.toBeNull();
    expect((await admin.from('message_recipients').update({ user_id: null }).eq('id', recipient).select('id')).error).not.toBeNull();
    expect((await admin.from('packs').update({ owner_user_id: null }).eq('id', homebrew).select('id')).error).not.toBeNull();
    expect((await admin.from('packs').update({ owner_user_id: null }).eq('id', library).select('id')).error).not.toBeNull();
    const noAsker = await admin.from('requests').insert({ campaign_id: second.campaignId, actor_id: second.wrenId, kind: 'describe', direction: 'playerAsks', text: 'Nobody asked this.' }).select('id');
    expect(noAsker.error).not.toBeNull();
    expect(await rowOfIn(second, 'requests', asked, 'requester_id')).toEqual([{ requester_id: second.playerA.id }]);
  });

  it('deleting a player who asked the GM something succeeds; the request and the messages sent to them stay, with no player', async () => {
    expect((await second.admin.auth.admin.deleteUser(second.playerA.id)).error).toBeNull();
    expect(must(await second.admin.from('profiles').select('id').eq('id', second.playerA.id))).toEqual([]);
    expect(await rowOfIn(second, 'requests', asked, 'text, direction, requester_id')).toEqual([{ text: 'Wade across the eel pool.', direction: 'playerAsks', requester_id: null }]);
    expect(await rowOfIn(second, 'messages', thread, 'body, player_user_id, sender_user_id')).toEqual([{ body: 'The eels are watching you.', player_user_id: null, sender_user_id: second.gm.id }]);
    expect(await rowOfIn(second, 'message_recipients', recipient, 'actor_id, user_id')).toEqual([{ actor_id: second.wrenId, user_id: null }]);
    expect(must(await second.admin.from('members').select('user_id').eq('campaign_id', second.campaignId).eq('user_id', second.playerA.id))).toEqual([]);
  });

  it("after the asker's deletion, the GM's answer to their request isn't readable by another player", async () => {
    const answered = await second.gm.db.rpc('answer_request', { request: asked, answer: { kind: 'yesNo', yes: true, note: 'The pool is shallow here.' } });
    expect(answered.error).toBeNull();
    const gmLines = must(await second.gm.db.from('events').select('id, after').eq('target_id', asked)) as unknown as { after: { status?: string } | null }[];
    expect(gmLines.some((line) => line.after?.status === 'answered')).toBe(true);
    expect(must(await second.playerB.db.from('events').select('id').eq('target_id', asked))).toEqual([]);
    expect(must(await second.playerB.db.from('requests').select('id').eq('id', asked))).toEqual([]);
  });

  it("deleting the GM keeps the campaign's homebrew pack and what hangs on it; their membership and library pack go", async () => {
    expect((await second.admin.auth.admin.deleteUser(second.gm.id)).error).toBeNull();
    expect(must(await second.admin.from('profiles').select('id').eq('id', second.gm.id))).toEqual([]);
    expect(await rowOfIn(second, 'packs', homebrew, 'name, campaign_id, owner_user_id')).toEqual([{ name: 'Homebrew', campaign_id: second.campaignId, owner_user_id: null }]);
    expect(await rowOfIn(second, 'library_entries', homebrewEntry, 'name')).toEqual([{ name: 'Bog lantern' }]);
    expect(must(await second.admin.from('campaign_packs').select('pack_id').eq('campaign_id', second.campaignId))).toEqual([{ pack_id: homebrew }]);
    expect(await rowOfIn(second, 'packs', library, 'id')).toEqual([]);
    expect(must(await second.admin.from('library_entries').select('id').eq('pack_id', library))).toEqual([]);
    expect(must(await second.admin.from('members').select('user_id').eq('campaign_id', second.campaignId).eq('user_id', second.gm.id))).toEqual([]);
    expect(await rowOfIn(second, 'messages', thread, 'sender_user_id')).toEqual([{ sender_user_id: null }]);
  });
});
