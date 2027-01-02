// The GM's page of a town for the layout checks (#2246; docs/specs/town.md, TWN3), only with ?as=gm&townPage=…: an invented
// lake town with its map, its people, a gang, a boxed rule and its watch, two of its rows shown; the party stands there on
// an expedition. Invented names and words only (hard rule 2).
//   ?townPage=town | inn | trade | road   where the party stands: the town itself, its inn, its smithy, a road out (#2254);
//   &map=none         the town has no map: the Places tile (twn-16);
//   &offers=none      no shop and no service in the town (twn-18);
//   &read=wait|fail   the pack's places never come (loading), or can't be read;
//   &open=none        nothing of the town is shown to the players (#2842);
//   &read=entry|watch only the town's own entry, or only the watch's stat block, can't be read;
//   &refuse=1|undo    an eye is refused, or an Undo is;
//   &name=long       the town's name of 72 characters;
//   &between=1        after the expedition ended;
//   &road=1           a road of three turns leads from the town to the tower on the shore, for Relocate's question;
//   &wants=1          the inn's keeper has what only the GM reads: what she wants;
//   &clock=22         the hour of the day it is (#2276);
//   &meet=1           two creatures of the checks' tables are at the inn (#2278), with &checks;
//   &hours=own        the GM's own dawn and dusk, 07:00 and 20:00;
//   &checks=both|day|night|whole|bare|long  the setting's encounter checks of a town (#2277): one by day and one by night
//                     (the town has the day's table), one of the two, one a day, one with no table at all, or both with a
//                     long table and long names; &checksOff=1: the town's switch is off; &ended=1: the encounter of the day
//                     table's row 3 has ended; &refuse=check: a roll and the switch are refused.
// Without ?as=gm it is the page of the player whose character is there (#2248), after the expedition ended, with every row
// shown and the names of the town's places; `map`, `offers` (none is known) and `name` as above, and:
//   &open=none        nothing is shown, and no place is named: the name alone;
//   &tiles=many       nine full tiles, one with a long name;
//   &read=wait        the campaign's settings never come (loading);
//   &read=again       a read while a pop-up is open has no names of the town yet, nor who is where (#2843);
//   &trip=1           still on the expedition, the town opened to the group; with ?as=gm&viewScene=1 (the GM's view as the
//                     player), &read=fail: the place can't be read;
//   &trip=stays       the other players' characters left on a new expedition, and Wren's player stays (#2751).
// The big map's own settings: layoutTownMap.ts (#2250). Those of the shops and services: layoutTownTrade.ts (#2256).
// What stands over the card, `&rest=` and `&asks=`: layoutTownNotices.ts.
import { createAppRegistry } from '../app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { showBookRow } from '../modules/expedition/bookRowShows.ts';
import { startExpedition } from '../modules/expedition/play.ts';
import { setPlace, toPlace } from '../modules/expedition/placePlay.ts';
import { setRegionSwitch } from '../modules/expedition/placeRules.ts';
import { showTownPlace } from '../modules/expedition/townPlaces.ts';
import { moveInTown } from '../modules/expedition/townWhere.ts';
import type { FakeWorld } from './fakeDb.ts';
import { addTownPeople, morePlaces, setTownMap, TOWN_PINS } from './layoutTownMap.ts';
import { LAKE_COINS, townNotices } from './layoutTownNotices.ts';
import { holdNames, thatSell, tradeRules } from './layoutTownTrade.ts';
import { showInTown } from './showInTown.ts';
import { crabPng } from './shownPictures.ts';

const PACK = 'pack-lake';
const WATCH_BLOCK = 'lamp-bearer';
const box = (title: string, words: string, more: Record<string, unknown> = {}) => ({ title, box: [{ p: words }], ...more });

const MANY = ['The Guild of Net Menders, Bargemen and Keepers of the Seventh Lantern', 'Smoked perch', 'The toll pole', 'Wet feast', 'Bell ropes', 'The cousins’ quarrel'].map((title, i) => box(title, 'It is an old matter in the town, and everybody has an opinion on it.', { id: `many-${i}` }));

function placesOf(query: URLSearchParams) {
  const none = query.get('offers') === 'none';
  const name = query.get('name') === 'long' ? 'Sallowmere-under-the-Seven-Lanterns, Where the Old Causeway Meets the Lake' : 'Sallowmere';
  const offers = (what: string | string[]) => (none ? {} : { offers: what });
  return [
    { id: 'lake-shore', name: 'The Pale Shore', type: 'region' },
    {
      id: 'lake-town',
      name,
      type: 'area',
      parentId: 'lake-shore',
      ...(query.has('checks') && query.get('checks') !== 'bare' ? { encounterCheck: { chance: { die: 'd6', on: [1] }, tableId: 'lake-day', atNight: { chance: { die: 'd6', on: [1, 2] }, tableId: 'lake-night' } } } : {}),
      settlement: {
        size: 'small town',
        population: 900,
        watch: { text: 'Lamp-bearers in waxed coats, two to a street after dusk.', leads: [{ lead: 'Arrival on the scene', text: '2d6 rounds after a cry is raised, and twice as many at night.' }, { lead: 'At the gate', text: 'They ask each stranger for a name, and write it down.' }], ...(query.get('read') === 'watch' ? { statBlockId: WATCH_BLOCK } : {}) },
      },
      gm: {
        text: {
          blocks: [
            { id: 'arrive', aloud: true, p: 'Tall houses of grey timber lean together over the water, a lantern on every landing. Bells answer one another across the lake.' },
            { id: 'folk', lead: 'Inhabitants', text: 'Net menders, bargemen and glass blowers, most of them cousins. They are kind to strangers, and count the spoons after.' },
            { id: 'ruler', lead: 'Ruler', text: 'Reeve [[npc:reeve-anselm|Anselm Pike]], who would rather be fishing.' },
            { id: 'faith', lead: 'Faith', text: 'The Seven Lanterns. Each household keeps one flame for the drowned, and never lets a guest put it out.' },
            { h: 'After dark' },
            { id: 'dark', p: 'The bridges are drawn up at the second bell. Whoever is still out must ask a bargeman, and pay what the bargeman likes.' },
            box('The Tallow Hands', 'Seven smugglers with a boathouse, a grudge and one good boat.', { id: 'gang', group: true }),
            box('Drawn bridges', 'After the second bell a crossing costs 1 herring or a song.', { id: 'bridges' }),
            box('Anselm Pike', 'He knows who owes whom, and says so at supper.', { id: 'reeve', tap: { npc: 'reeve-anselm' } }),
            ...(query.get('tiles') === 'many' ? MANY : []),
          ],
        },
      },
    },
    {
      id: 'lake-inn',
      name: 'The Drowned Bell',
      key: '3',
      type: 'location',
      parentId: 'lake-town',
      ...offers(['lodging', 'service']),
      ...(query.get('meet') === '1' ? { contents: [{ kind: 'monster', statBlockId: 'lamp-eater', count: 2 }] } : {}),
      gm: {
        text: {
          blocks: [
            { id: 'room', aloud: true, p: 'Warm light, wet cloaks and the smell of smoked perch. A cracked bell hangs over the bar.' },
            { id: 'bell', lead: 'The bell', text: 'It rings by itself on the night before a drowning. Nobody here will talk of it before the third cup.' },
            { h: 'Upstairs' },
            { id: 'loft', p: 'Four rooms and a loft. The end room is always let, and nobody has seen who sleeps there.' },
            box('Widow Tamsel', 'She keeps the house, the ledger and most secrets.', { id: 'keeper', tap: { npc: 'widow-tamsel' } }),
          ],
        },
      },
    },
    {
      id: 'lake-smithy',
      name: 'Hob Garrick’s Forge',
      key: '5',
      type: 'location',
      parentId: 'lake-town',
      ...offers('shop'),
      gm: {
        text: {
          blocks: [
            { id: 'forge', aloud: true, p: 'Sparks fall into the lake through a hole in the floor.' },
            { id: 'work', lead: 'His work', text: 'Hooks, hinges and boat nails; a blade if he likes your face.' },
            box('Hob Garrick', 'Broad, deaf in one ear, and proud of both facts.', { id: 'smith', tap: { npc: 'hob-garrick' } }),
            box('A promise in iron', 'He never breaks a promise that he made with a hammer in his hand.', { id: 'promise' }),
          ],
        },
      },
    },
    { id: 'lake-stair', name: 'The Ferry Stair', key: '7', type: 'location', parentId: 'lake-town', wayOut: true, gm: { text: { blocks: [{ id: 'stair', p: 'Nine wet steps and a rope.' }] } } },
    ...thatSell(query, morePlaces(query)),
    { id: 'lake-tower', name: 'The Leaning Light', type: 'location', parentId: 'lake-shore', gm: { text: { blocks: [{ id: 'light', p: 'A tower on the shore, one floor of it under water.' }] } } },
  ];
}

const PEOPLE = [
  { id: 'reeve-anselm', name: 'Anselm Pike', role: 'reeve of Sallowmere', description: 'A stooped man with ink on his cuffs and a rod by the door.' },
  { id: 'widow-tamsel', name: 'Widow Tamsel', role: 'keeper of the Drowned Bell', description: 'Small, quick, a ring of keys at her belt.' },
  { id: 'hob-garrick', name: 'Hob Garrick', role: 'smith', description: 'A broad man in a scorched apron.', imageId: 'art-smith', imageAlt: 'The smith’s sign: a crab in black iron' },
];

/** The setting's encounter checks of a town, and the tables that the town names (#2277). */
const DAY_CHECK = { id: 'day-crowd', name: 'The day crowd', parts: ['morning', 'afternoon'] };
const NIGHT_CHECK = { id: 'after-bell', name: 'After the bell', parts: ['night'] };
const CHECKS: Record<string, object[]> = { both: [DAY_CHECK, NIGHT_CHECK], long: [DAY_CHECK, NIGHT_CHECK], lost: [DAY_CHECK, NIGHT_CHECK], day: [DAY_CHECK], night: [NIGHT_CHECK], whole: [{ id: 'street', name: 'On the street' }], bare: [{ ...DAY_CHECK, chance: { die: 'd6', on: [1] } }] };
const DAY_ROWS = [
  { min: 1, max: 2, result: 'A bargeman who swears that you owe him for a [[mark:i|crossing]]' },
  { min: 3, max: 3, result: '[[mark:b|Lamp-eater]], fat with oil and too slow to hide', count: '1d2', statBlockId: 'lamp-eater' },
  { min: 4, max: 5, result: 'Children who sell the same herring twice' },
  { min: 6, max: 6, result: 'A procession for the drowned; whoever crosses it is [[mark:u|hushed]]' },
];
const NIGHT_ROWS = [
  { min: 1, max: 3, result: 'A light under the water that keeps pace' },
  { min: 4, max: 6, result: '[[mark:b|Lamp-eaters]] on the drawn bridge', count: '2d4', statBlockId: 'lamp-eater' },
];
const LONG_ROWS = Array.from({ length: 20 }, (_, i) => ({ min: i + 1, max: i + 1, result: i % 4 === 0 ? `[[mark:b|The Lamp-eaters of the Seventh Landing]] quarrel over a lantern that none of them can lift, and each wants the party to judge (${i + 1})` : `A bell rings ${i + 1} times, and the whole street counts aloud`, ...(i % 4 === 0 ? { statBlockId: 'lamp-eater', count: '1d6' } : {}) }));

const AT = { town: 'lake-town', inn: 'lake-inn', trade: 'lake-smithy', road: 'lake-stair' } as const;

/** Adds the town and sends the party there, by the GM's own commands. */
export async function addTownPage(world: FakeWorld, { campaign, gm }: { campaign: string; gm: string }, query: URLSearchParams): Promise<void> {
  const signed = { id: gm, roles: { [campaign]: 'gm' } } as CurrentUser;
  const registry = createAppRegistry();
  const places = placesOf(query);
  world.tables.packs.push({ id: PACK, owner_user_id: gm, campaign_id: null, name: 'The Pale Shore', version: '0.1', kind: 'setting', format_version: 4, source: 'Invented for layout checks', notes: '', extra_meta: {}, updated_at: '2026-10-18T12:00:00Z' });
  world.tables.campaign_packs.push({ id: `campaign-${PACK}`, campaign_id: campaign, pack_id: PACK, option_choices: {}, overrides: {}, priority: 20 });
  const entry = (kind: string, data: Record<string, unknown> & { id: string; name: string }) => world.tables.library_entries.push({ id: `entry-${data.id}`, pack_id: PACK, kind, pack_entry_id: data.id, name: data.name, data });
  for (const place of places) entry('location', place);
  if (query.get('road') === '1') entry('route', { id: 'town-tower', name: 'town-tower', from: 'lake-town', to: 'lake-tower', travel: { value: 3, unit: 'turn' } });
  const trade = tradeRules(query);
  if (trade) entry('rulesSet', trade);
  if (query.get('asks')) entry('rulesSet', LAKE_COINS);
  const checks = CHECKS[query.get('checks') ?? ''];
  if (checks) {
    const long = query.get('checks') === 'long';
    entry('rulesSet', { id: 'lake-rules', name: 'Lake rules', betweenAdventures: { checks } });
    // `lost`: no pack has the day's table (#2280).
    if (query.get('checks') !== 'lost') entry('table', { id: 'lake-day', name: long ? 'Who Walks the Landings of Sallowmere Between the First Bell and the Lighting of the Lamps' : 'On the landings', die: long ? 'd20' : 'd6', rows: long ? LONG_ROWS : DAY_ROWS });
    entry('table', { id: 'lake-night', name: 'When the bridges are up', die: 'd6', rows: NIGHT_ROWS });
    entry('statBlock', { id: 'lamp-eater', name: 'Lamp-eater', stats: 'Wick 2, Soot 11', description: 'A pale eel with hands, and a glow in its belly.' });
  }
  const wants = query.get('wants') === '1' ? { gm: { wants: 'Her brother’s boat back, and no questions about it.' } } : {};
  for (const person of PEOPLE) entry('npc', { ...person, playerView: { description: person.description }, ...(person.id === 'widow-tamsel' ? wants : {}) });

  await world.db.storage.from('pack-files').upload(`${PACK}/art-smith`, await crabPng());

  const was = (await world.db.auth.getUser()).data.user?.id;
  world.signInAs(gm);
  Object.assign(world.tables.campaigns.find((c) => c.id === campaign)!, { mode: 'adventure' });
  townNotices(world, String(world.tables.actors.find((a) => a.campaign_id === campaign && String(a.name).startsWith('Wren'))!.id), query);
  addTownPeople(world, campaign, query);
  await world.db.rpc('start_expedition' as never, { campaign, mode_id: 'dungeon' } as never);
  // The town first, so that it is in the campaign with its map, then the place in it where the party stands.
  const at = query.get('townPage') as keyof typeof AT;
  for (const id of new Set(['lake-town', AT[at] ?? AT.town])) {
    const data = places.find((p) => p.id === id)!;
    const moved = await runCommand(registry, world.db, signed, setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: PACK, packEntryId: id, name: data.name, data } });
    if (!moved.ok) throw new Error(moved.message);
  }
  const rowOf = (id: string) => world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === id && !p.undone);
  if (query.get('map') !== 'none') {
    // The pack's map names the town, so it stands at each place of the town too.
    entry('map', { id: 'lake-map', name: 'Sallowmere', title: 'Sallowmere', file: 'lake-map.png', alt: 'A town on the shore of a lake', locationIds: ['lake-town'], pins: TOWN_PINS });
    world.tables.assets.push({ id: 'asset-lake-map', campaign_id: campaign, kind: 'map', name: 'Sallowmere', visibility: 'gm', map_entry_id: 'entry-lake-map' });
    await world.db.storage.from('campaign-files').upload(`${campaign}/asset-lake-map`, new Blob(['a map'], { type: 'image/png' }));
    rowOf('lake-town')!.map_asset_id = 'asset-lake-map';
  }
  if (query.get('as') !== 'gm' || query.get('viewScene') === '1') {
    await playersTown(world, { campaign, signed, registry, places, at }, query);
    if (was) world.signInAs(was);
    return;
  }
  if (query.get('open') !== 'none') for (const rowId of ['arrive', 'folk']) await runCommand(registry, world.db, signed, showBookRow, { campaignId: campaign, placeId: String(rowOf('lake-town')!.id), group: 1, rowId });
  if (!world.tables.sessions?.some((s) => s.campaign_id === campaign && !s.ended_at)) await world.db.rpc('start_session' as never, { campaign } as never);
  if (query.get('between') === '1') {
    const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
    await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
    await setTownMap(world, { campaign, signed, registry }, query);
  }

  const refused = query.get('refuse') === '1' ? ['show_place_row', 'show_town_place'] : query.get('refuse') === 'undo' ? ['undo_request_said'] : null;
  if (refused) {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (refused.includes(name) ? Promise.resolve({ data: null, error: { message: 'That row isn’t in this place any more.' } }) : rpc(name, args)) });
  }
  if (query.get('checksOff') === '1') await runCommand(registry, world.db, signed, setRegionSwitch, { campaignId: campaign, packId: PACK, entryId: 'lake-town', which: 'encounters', on: false });
  if (query.get('ended') === '1') {
    world.tables.check_results.push({ id: 'check-ended', campaign_id: campaign, expedition_id: null, check_key: 'place:lake-tower', name: 'The day crowd', source: 'location', outcome: 'hit', at_seconds: 0, modifiers: [], note: null, table_id: 'lake-day', roll: '3', row_text: 'Lamp-eater', revealed: false, secret: true, undone: false, version: 1 });
    world.tables.waiting_encounters.push({ id: 'met-ended', campaign_id: campaign, check_result_id: 'check-ended', state: 'started', undone: false, version: 1 });
  }
  if (query.get('refuse') === 'check') {
    const rpc = world.db.rpc.bind(world.db) as (name: string, args?: unknown) => unknown;
    Object.assign(world.db, { rpc: (name: string, args?: unknown) => (name === 'record_check' || name === 'set_place_rule_switch' ? Promise.resolve({ data: null, error: { message: 'The campaign is held for a backup.' } }) : rpc(name, args)) });
  }
  if (query.has('clock')) world.tables.campaign_clocks.find((c) => c.campaign_id === campaign)!.seconds = Number(query.get('clock')) * 3600;
  const row = world.tables.campaigns.find((c) => c.id === campaign)!;
  if (query.get('hours') === 'own') row.settings = { ...(row.settings as object), dawnAndDusk: { dawn: 7 * 3600, dusk: 20 * 3600 } };

  const held = query.get('read');
  const lost = held === 'watch' ? WATCH_BLOCK : held === 'entry' ? 'lake-town' : null;
  if (lost) {
    const from = world.db.from.bind(world.db) as (table: string) => { select: (...columns: unknown[]) => unknown };
    // Only a read of that one entry fails: its id is asked for by name.
    const failing = (read: object, mine = false): unknown =>
      new Proxy(read, {
        get: (on, key) => {
          const value = Reflect.get(on, key) as unknown;
          if (key === 'then' && mine) return (done: (answer: unknown) => unknown) => Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }).then(done);
          if (typeof value !== 'function') return value;
          return (...args: unknown[]) => {
            const next = (value as (...a: unknown[]) => unknown).apply(on, args);
            return key === 'then' ? next : failing(next as object, mine || (key === 'in' && Array.isArray(args[1]) && args[1].includes(lost)));
          };
        },
      });
    Object.assign(world.db, { from: (table: string) => (table === 'library_entries' ? failing(from(table)) : from(table)) });
  }
  holdPacks(world, held);
}

interface Made {
  campaign: string;
  signed: CurrentUser;
  registry: ReturnType<typeof createAppRegistry>;
  places: ReturnType<typeof placesOf>;
  at: keyof typeof AT;
}

/** The player's page (#2248): what the GM opened, the expedition ended in the town, and the players' characters at `at`. */
async function playersTown(world: FakeWorld, { campaign, signed, registry, places, at }: Made, query: URLSearchParams): Promise<void> {
  const run = async (command: Parameters<typeof runCommand>[3], input: unknown) => {
    const done = await runCommand(registry, world.db, signed, command, input as never);
    if (!done.ok) throw new Error(done.message);
  };
  const rowOf = (id: string) => world.tables.places.find((p) => p.campaign_id === campaign && p.pack_entry_id === id && !p.undone)!;
  for (const asset of world.tables.assets.filter((a) => a.id === 'asset-lake-map')) asset.visibility = query.get('open') === 'none' ? 'gm' : 'all';
  if (!world.tables.sessions?.some((s) => s.campaign_id === campaign && !s.ended_at)) await world.db.rpc('start_session' as never, { campaign } as never);
  const here = AT[at] ?? AT.town;
  if (query.get('open') !== 'none') {
    const blocks = (places.find((p) => p.id === here)!.gm as { text: { blocks: { id?: string }[] } }).text.blocks;
    // The town is shown too, or its map is not the players' to see.
    if (here !== AT.town) await run(showBookRow, { campaignId: campaign, placeId: String(rowOf('lake-town').id), group: 1, rowId: 'arrive' });
    for (const { id } of blocks) if (id) await run(showBookRow, { campaignId: campaign, placeId: String(rowOf(here).id), group: 1, rowId: id });
    if (query.get('offers') !== 'none') {
      for (const id of ['lake-inn', 'lake-smithy', ...(query.get('trade') === 'many' ? morePlaces(query).map((p) => p.id) : [])]) await run(showTownPlace, { campaignId: campaign, place: toPlace(rowOf('lake-town'), null), entry: { key: `place:${id}`, name: places.find((p) => p.id === id)!.name, group: 'other' }, shown: true });
    }
  }
  if (here !== AT.town) await run(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: PACK, packEntryId: AT.town, name: places[1]!.name, data: places[1] } });
  // &trip=here (#2280): the party goes on to the place of the town, on the expedition.
  const stays = query.get('trip') === 'here';
  if (query.get('trip') === '1' || stays) {
    const at = stays ? here : AT.inn;
    await showInTown(world, signed.id, campaign, [{ key: `place:${at}`, name: places.find((p) => p.id === at)!.name, group: 'other' }]);
    const data = places.find((p) => p.id === here)!;
    if (stays) await run(setPlace, { campaignId: campaign, group: 1, name: '', packEntry: { packId: PACK, packEntryId: here, name: data.name, data } });
    holdNames(world, query);
    if (query.get('read') === 'fail') {
      const rpc = world.db.rpc.bind(world.db) as (name: string, args: unknown) => unknown;
      Object.assign(world.db, { rpc: (name: string, args: unknown) => (name === 'place_card_for_players' ? Promise.resolve({ data: null, error: { message: 'Failed to fetch' } }) : rpc(name, args)) });
    }
    return;
  }
  const trip = world.tables.expeditions.find((e) => e.campaign_id === campaign && !e.ended_at && !e.undone)!;
  await world.db.rpc('end_expedition' as never, { expedition: String(trip.id), seen_version: Number(trip.version) } as never);
  if (here !== AT.town) {
    const who = world.tables.actors.filter((a) => a.campaign_id === campaign && a.owner_user_id && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active');
    await run(moveInTown, { campaignId: campaign, who: who.map((a) => ({ id: String(a.id), campaignId: campaign, ownerUserId: String(a.owner_user_id) })), to: `place:${here}` });
  }
  await setTownMap(world, { campaign, signed, registry }, query);
  if (query.get('read') === 'again') {
    const rpc = world.db.rpc.bind(world.db) as unknown as (name: string, args: unknown) => PromiseLike<{ data: { parts?: Record<string, unknown> } | null }>;
    Object.assign(world.db, {
      rpc: async (name: string, args: unknown) => {
        const answer = await rpc(name, args);
        const known = answer.data?.parts?.town_known;
        return known && document.querySelector('[role="dialog"]') ? { ...answer, data: { ...answer.data, parts: { ...answer.data!.parts, town_known: { ...known, where: null, names: null } } } } : answer;
      },
    });
  }
  if (query.get('trip') === 'stays') {
    // Wren's player stays with all of theirs; the others leave for a place of their own.
    const cast = world.tables.actors.filter((a) => a.campaign_id === campaign && (a.kind ?? 'pc') === 'pc' && (a.approval ?? 'approved') === 'approved' && (a.status ?? 'active') === 'active');
    const player = cast.find((a) => String(a.name).startsWith('Wren of the Lantern'))!.owner_user_id;
    await run(startExpedition, { campaignId: campaign, mode: 'wilderness', place: 'The Salt Road', who: cast.filter((a) => a.owner_user_id !== player).map((a) => String(a.id)) });
  }
  if (query.get('read') === 'wait') {
    // The campaign's settings, which the page reads beside the Scene's own answer.
    const from = world.db.from.bind(world.db) as unknown as (table: string) => { select: (columns: string) => unknown };
    const never: unknown = new Proxy(() => undefined, { get: (_, key) => (key === 'then' ? () => undefined : () => never), apply: () => never });
    Object.assign(world.db, { from: (table: string) => (table === 'campaigns' ? { select: (columns: string) => (columns === 'settings' ? never : from(table).select(columns)) } : from(table)) });
  }
}

/** The packs' entries never come (`wait`), or can't be read (`fail`). */
function holdPacks(world: FakeWorld, held: string | null) {
  if (held === 'wait'|| held === 'fail') {
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    const answer = held === 'wait' ? new Promise<never>(() => undefined) : Promise.resolve({ data: null, error: { message: 'Failed to fetch' } });
    const chain: unknown = new Proxy(() => undefined, { get: (_, key) => (key === 'then' ? answer.then.bind(answer) : () => chain), apply: () => chain });
    Object.assign(world.db, { from: (table: string) => (table === 'library_entries' ? chain : from(table)) });
  }
}
