// The player's Quest on the layout page and in the screen tests (scene-build SB17; #1691; page 97, 97-P10, 97-P11,
// 97-Q7), on the P1-like character's own campaign with its notices (layoutPlayersNotices.ts puts the party's call there):
//   &quest=1     what the pictures hold: a second open call, for the character; two archived and one the GM ended; and
//                fourteen rumours: two in the newest area, at two of its places; nine at a place with no area above it;
//                and one each at a place whose area the pack keeps for the GM, at a place the party was shown nothing of,
//                nor of its area, and at one it was shown nothing of in an area it knows;
//   &quest=many  the same, with a call, a name, a giver, a place and an area as long as they come;
//   &quest=unread the same as 1, the ends' read failing.
// The rows are the ones the commands leave, put there at once. Every name and word is invented (hard rule 2).
import type { FakeWorld } from './fakeDb.ts';

const LONG = 'Whoever finds the ferryman’s ledger is asked to bring it to the seventh sluice before the spring tide, unread and unopened, for what it says of the drowned toll-house, the lantern tax and the names of those who never paid it is nobody’s business but the reeve’s.';

export interface QuestSends {
  /** The ids of the sends put there. */
  own: string;
  archived: string;
  ended: string;
}

export function addPlayersQuest(world: FakeWorld, { gm, player, campaign, character, flag }: { gm: string; player: string; campaign: string; character: string; flag: '1' | 'many' }): QuestSends {
  const { tables } = world;
  const many = flag === 'many';
  // All before the call the notices sent: that one is the newest.
  const newest = Math.min(Date.now(), ...tables.hook_sends.map((s) => Date.parse(String(s.created_at))));
  let count = 0;
  // The pack's own page of a place, in its area; `keptArea`: that it is there is for the GM.
  const entry = (id: string, called: string, type: string, area: string | null, keptArea = false) => {
    tables.library_entries.push({ id: `entry-${id}`, pack_id: 'pack-saltwick', kind: 'location', pack_entry_id: id, name: called, data: { type, ...(area && !keptArea && { parentId: area }) } });
    if (area && keptArea) tables.library_entry_secrets.push({ id: `entry-${id}`, pack_id: 'pack-saltwick', data: { gmOnly: ['parentId'], parentId: area } });
  };
  const place = (id: string, called: string, { known = true, area = null, keptArea = false }: { known?: boolean; area?: string | null; keptArea?: boolean } = {}) => {
    entry(id, called, 'room', area, keptArea);
    tables.places.push({ ...structuredClone(tables.places[0] ?? {}), id, campaign_id: campaign, name: called, players_name: '', pack_id: 'pack-saltwick', pack_entry_id: id, pack_parent_id: null, undone: false });
    // The party was there and moved on; a place it was shown has its one piece shown, as the notices' own place has.
    tables.group_places.push({ ...structuredClone(tables.group_places[0] ?? {}), id: `visit-${id}`, campaign_id: campaign, group_number: 1, place_id: id, moved_on: true, undone: false, created_at: new Date(newest - 86_400_000).toISOString() });
    if (known) {
      tables.place_pieces.push({ ...structuredClone(tables.place_pieces[0] ?? {}), id: `piece-${id}`, campaign_id: campaign, place_id: id });
      tables.piece_shows.push({ ...structuredClone(tables.piece_shows[0] ?? {}), id: `show-${id}`, campaign_id: campaign, group_place_id: `visit-${id}`, piece_id: `piece-${id}` });
    }
    return id;
  };
  const send = (kind: 'hook' | 'rumour', body: string, { own = false, at, day = 1, pays = '', giver }: { own?: boolean; at?: string; day?: number; pays?: string; giver?: [name: string, role: string] }) => {
    count += 1;
    const row = {
      id: `quest-send-${count}`, campaign_id: campaign, pack_id: 'pack-saltwick', hook_key: `quest-${count}`, kind, name: '', body, pays, clock_seconds: (day - 1) * 86_400,
      actor_id: own ? character : null, player_user_id: own ? player : null, undone: false, version: 1, created_by: gm, created_at: new Date(newest - count * 60_000).toISOString(),
    };
    tables.hook_sends.push(row);
    if (at) tables.hook_send_places.push({ send_id: row.id, campaign_id: campaign, place_id: at, created_at: row.created_at });
    if (giver) tables.hook_send_givers.push({ send_id: row.id, campaign_id: campaign, name: giver[0], role: giver[1], created_at: row.created_at });
    return row.id;
  };
  entry('quest-saltwick', many ? 'Saltwick below the seventh sluice, with the drowned toll-house' : 'Saltwick', 'area', null);
  entry('quest-fens', 'The Reed Fens', 'area', null);
  entry('quest-estate', 'The Eel Reeve’s estate', 'area', null);
  entry('quest-quarter', 'The Sunken Quarter', 'area', null);
  const jetty = place('quest-jetty', many ? 'The jetty of the drowned toll-house below the seventh sluice' : 'The jetty', { area: 'quest-saltwick' });
  const island = place('quest-island', 'Saltwick Island');
  const own = send('hook', many ? LONG : 'Old Sedge the net mender asks after his brother, last seen rowing for the wreck. He offers his brother’s boat to whoever brings him home.', {
    own: true, at: jetty, giver: many ? ['Sedgewick Underhill-Vane of the Lantern Wardens', 'net mender and keeper of the drowned ledger'] : ['Old Sedge', 'net mender'],
  });
  const archived = send('hook', 'The chandler pays for tallow, no questions asked.', { at: island, pays: 'Two silver a tub' });
  const ended = send('hook', 'The reeve wants the bell buoy silenced before the fair.', { at: island, giver: ['Hob Tansy', 'reeve'] });
  const second = send('hook', 'A ferry hand looks for a cook who can swim.', { own: true, at: jetty });
  for (const about of [archived, second]) {
    tables.player_marks.push({ id: `quest-mark-${about}`, campaign_id: campaign, player_user_id: player, mark: 'archived', kind: 'hook', about, undone: false, version: 1, created_at: new Date(newest).toISOString() });
  }
  tables.hook_send_ends.push({ id: 'quest-end', campaign_id: campaign, send_id: ended, undone: false, version: 1, created_by: gm, created_at: new Date(newest).toISOString() });

  send('rumour', 'The customs men were paid to look away the night the cog went on the bar.', { at: place('quest-door', 'The Tarred Door', { area: 'quest-saltwick' }), day: 4 });
  send('rumour', 'Old Sedge’s brother owes money at the Tarred Door.', { own: true, at: jetty, day: 3 });
  for (let n = 1; n <= 9; n += 1) send('rumour', `The eels run early: that is storm number ${n} this year.`, { at: island, day: 2 });
  send('rumour', 'The mill wheel turns at night with nobody at it.', { at: place('quest-mill', 'The tide mill', { area: 'quest-estate', keptArea: true }) });
  send('rumour', 'A lamp was seen under the ice.', { at: place('quest-hidden', 'The Lamplighter’s drowned stair', { known: false, area: 'quest-quarter' }) });
  // The party knows the fens by their chapel.
  place('quest-chapel', 'The chapel of reeds', { area: 'quest-fens' });
  send('rumour', 'The priest buys candles by the crate.', { at: place('quest-crypt', 'The candle crypt', { known: false, area: 'quest-fens' }) });
  return { own, archived, ended };
}
