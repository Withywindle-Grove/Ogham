// No whole read when nothing in it changed (#2336; hard rule 5; pa-1): the campaign's tick says at which tick the place
// (`place_at`) and anything else but the clock (`rest_at`) last changed, and a player's page skips the parts that did not.
// Tested on what the DATABASE sends and on its catalogue. TEST project or a local database only; invented names only.
//
// Purposes, one sentence each:
//   - Two writes of different kinds in one transaction raise one tick, and each kind sets its number to it, in either order.
//   - A table on neither short list, and an unknown kind, count as the rest, so a new table brings the whole read.
//   - No part that the page skips reads a table whose writes are called harmless for it, through any function or read rule,
//     but for those with a reason written here; and none of them reads the time.
//   - After each action of the GM, and an Undo of each, a page that follows the numbers holds what a fresh whole read gives,
//     for two players in two groups; a turn reads nothing more, a move to a new place the ways alone, an eye the whole.
//   - A move along a way, which the GM's Move on makes, reads the ways alone for every player of the party, and tells none
//     of them the way taken or what waits at the place. It reads the whole where it touches an item or an eye: a light
//     used up, and what was shown at the place before. An ask to move on, a suggestion, and what the move makes of both, add no whole read.
//   - What the GM takes back is gone from the small answer itself, and no way stands on the page before it is read anew.
//   - The numbers tell a member the kind of a change and nothing else, the same to every member, and nobody outside any.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { undoChange } from '../../src/core/undo.ts';
import { hideBookRow, showBookRow } from '../../src/modules/expedition/bookRowShows.ts';
import { chooseGroup } from '../../src/modules/expedition/groupPlay.ts';
import { giveFind } from '../../src/modules/expedition/findSend.ts';
import { hideMagicRow, showMagicRow } from '../../src/modules/expedition/magicItemRows.ts';
import { hidePiece, loadGroupPlaces, setPlace, showPiece } from '../../src/modules/expedition/placePlay.ts';
import { lightLight, type LightOption } from '../../src/modules/expedition/lightPlay.ts';
import { moveOn } from '../../src/modules/expedition/placeMove.ts';
import { startExpedition, toClock } from '../../src/modules/expedition/play.ts';
import { readSceneForPlayers } from '../../src/modules/expedition/sceneForPlayers.ts';
import { attachPack, loadCampaignEntries } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { sendRequest } from '../../src/modules/requests/requests.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

let world: World;
let campaignId = '';
let packId = '';
let tripId = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const userOf = async (person: Person) => (await loadCurrentUser(asDb(person))) as CurrentUser;
async function ok<I, T, O>(command: Command<I, T, O>, input: I): Promise<O> {
  const done = await runCommand(registry, asDb(world.gm), await userOf(world.gm), command, input);
  if (!done.ok) throw new Error(done.message);
  return done.value;
}
const sql = <T>(query: string) => JSON.parse(runSql(sqlTarget(), query)) as T[];

const HAZARD = 'Black piles and a slick deck.';
const FACE = 'A green glass dagger';
const pack = (name: string, more: object) => {
  const read = readPackJson(JSON.stringify({ format: 'tabletop-pack', formatVersion: 2, meta: { name, version: '0.1', kind: 'adventure' }, ...more }));
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};
const place = (id: string, name: string, more: object = {}) => ({ id, name, type: 'area', parentId: 'drowned-harbour', playerView: { text: `${name}, in fog.` }, hazards: [{ name: 'The way it looks', appearance: `${name} in the fog.` }], ...more });
const route = (id: string, from: string, to: string, hidden: boolean) => ({ id, from, to, type: 'river', hidden, oneWay: false, travel: [{ by: 'row', name: 'Rowing', value: 2, unit: 'turn' }] });
const harbour = () =>
  pack('The Reed Marches', {
    locations: [
      { id: 'drowned-harbour', name: 'The Drowned Harbour', type: 'site', playerView: { text: 'A silted harbour.' } },
      place('the-jetty', 'The Jetty', {
        hazards: [{ name: 'The slick deck', appearance: HAZARD }],
        gm: { text: { blocks: [{ id: 'planks', p: 'The planks are slick with weed.' }] } },
        treasure: [{ text: FACE, magicItem: { name: 'Sliver of the Slate Mere', properties: [{ id: 'sl-keen', lead: 'Keen', text: 'It never dulls.' }] } }],
      }),
      place('the-wreck', 'The Wreck'),
      place('the-tower', 'The Tower'),
      place('the-mill', 'The Mill'),
    ],
    routes: [route('jetty-to-wreck', 'the-jetty', 'the-wreck', false), route('jetty-to-tower', 'the-jetty', 'the-tower', true)],
  });

/** Moves a group to a place of the pack, as the GM's Scene does. */
async function moveTo(group: number, id: string) {
  const found = ((await loadCampaignEntries(asDb(world.gm), campaignId)) ?? []).find((e) => e.kind === 'location' && e.packId === packId && e.packEntryId === id)!;
  await ok(setPlace, { campaignId, group, name: '', packEntry: { packId, packEntryId: id, name: found.name, data: found.data as Record<string, unknown> } });
}
const visitOf = async (group: number) => (await loadGroupPlaces(asDb(world.gm), campaignId, tripId))!.get(group)!;
/** The eye of what a hazard looks like, at the place that a group is at. */
async function eye(group: number, show: boolean) {
  const row = await visitOf(group);
  await ok(show ? showPiece : hidePiece, { campaignId, row, piece: row.pieces.find((p) => p.text === HAZARD || p.text.endsWith(' in the fog.'))! });
}
/** Undo of the GM's newest change from the log. */
async function undoLast() {
  const [line] = must(await world.admin.from('events').select('id').eq('campaign_id', campaignId).eq('actor_user_id', world.gm.id).is('reverts_event_id', null).order('seq', { ascending: false }).limit(1)) as { id: string }[];
  await ok(undoChange, { campaignId, eventId: line!.id, authorUserId: world.gm.id });
}
const told = async (person: Person) => {
  const rows = must(await person.db.from('campaign_ticks').select('tick, place_at, rest_at').eq('campaign_id', campaignId).is('user_id', null)) as { tick: number; place_at: number; rest_at: number }[];
  return rows[0] ?? null;
};
/** The numbers after some writes in one transaction, less those before: what each write's kind raised. */
async function raisedBy(statements: string) {
  const before = (await told(world.gm))!;
  // One statement for the test's reader: a block is one transaction, and its waiting triggers run at its end.
  runSql(sqlTarget(), `do $$ begin ${statements} end $$`);
  const after = (await told(world.gm))!;
  return { ticks: after.tick - before.tick, place: after.place_at === after.tick && after.place_at !== before.place_at, rest: after.rest_at === after.tick && after.rest_at !== before.rest_at };
}

type Kept = { tick: number; parts: Record<string, unknown> };
/** The members by their id: the read sends them in no fixed order until #2443, and two reads of one state can differ in it. */
const inOrder = (part: string, rows: unknown): unknown =>
  part === 'members' && Array.isArray(rows) ? [...(rows as { user_id: string }[])].sort((a, b) => a.user_id.localeCompare(b.user_id)) : rows;
/** A player's page as the store keeps it (src/core/storeFirst.ts): the last complete answer, and what each change makes it read. */
class Page {
  held!: Kept;
  ways: unknown = null;
  constructor(readonly person: Person) {}
  private async whole(): Promise<Kept> {
    const read = await readSceneForPlayers(asDb(this.person), campaignId);
    if (read === null || read === 'refused') throw new Error('no answer');
    return read.kept as Kept;
  }
  async open() {
    this.held = await this.whole();
  }
  /** Follows a change by the numbers: says what it read, and checks the page against a fresh whole read. */
  async follow(): Promise<'nothing' | 'small' | 'ways' | 'whole'> {
    const { first } = readSceneForPlayers;
    const now = await first.now(asDb(this.person), campaignId);
    if (now === null || now === 'refused') throw new Error('no answer');
    if (now.tick === this.held.tick) return 'nothing';
    const over = (moved: { sent: unknown } | null) => first.over(this.held, now.sent, moved, now.placeAt! > this.held.tick, campaignId);
    this.ways = over(null).value.ways;
    let read: 'small' | 'ways' | 'whole' = 'small';
    if (now.restAt! > this.held.tick) {
      read = 'whole';
      this.held = await this.whole();
    } else if (now.placeAt! > this.held.tick) {
      read = 'ways';
      const moved = await first.moved(asDb(this.person), campaignId);
      if (moved === null || moved === 'refused') throw new Error('no answer');
      this.held = over(moved).kept as Kept;
    } else {
      this.held = over(null).kept as Kept;
    }
    const fresh = await this.whole();
    for (const part of Object.keys(fresh.parts)) expect(inOrder(part, this.held.parts[part]), `${part}, after ${read}`).toEqual(inOrder(part, fresh.parts[part]));
    expect(this.held.tick).toBe(fresh.tick);
    return read;
  }
}

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  packId = await ok(importPack, { pack: harbour() });
  await ok(attachPack, { campaignId, packId });
  tripId = (await ok(startExpedition, { campaignId, mode: 'dungeon' })).id;
  const split = await runCommand(registry, asDb(world.playerB), await userOf(world.playerB), chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: null });
  if (!split.ok) throw new Error(split.message);
  await moveTo(1, 'the-jetty');
  await eye(1, true);
  await moveTo(2, 'the-wreck');
  await eye(2, true);
}, 300_000);
afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 60_000);

describe('the tick says the kind of a change', () => {
  const clock = () => `update public.campaign_clocks set updated_at = now() where campaign_id = '${campaignId}';`;
  const item = () => `update public.inventory_lines set notes = 'wet' where id = (select l.id from public.inventory_lines l where l.campaign_id = '${campaignId}' limit 1);`;
  const signal = () => `update public.group_place_signals set tick = tick + 1 where campaign_id = '${campaignId}';`;
  const other = () => `update public.companies set name = name || '.' where campaign_id = '${campaignId}';`;

  it('#2336:raises one tick for a transaction, and sets the number of each kind in it, whichever came first', async () => {
    must(await world.admin.from('companies').insert({ campaign_id: campaignId, name: 'The First Lantern' }).select());
    must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: world.wrenId, name: 'Rope', qty: 1, how_got: 'found' }).select());
    expect(await raisedBy(clock())).toEqual({ ticks: 1, place: false, rest: false });
    expect(await raisedBy(signal())).toEqual({ ticks: 1, place: true, rest: false });
    expect(await raisedBy(other())).toEqual({ ticks: 1, place: false, rest: true });
    expect(await raisedBy(clock() + item())).toEqual({ ticks: 1, place: false, rest: true });
    expect(await raisedBy(item() + clock())).toEqual({ ticks: 1, place: false, rest: true });
    expect(await raisedBy(clock() + signal() + other())).toEqual({ ticks: 1, place: true, rest: true });
    expect(await raisedBy(other() + signal())).toEqual({ ticks: 1, place: true, rest: true });
  });

  it('#2336:counts a line of an item, a line that takes one back, a caller that names no kind and an unknown kind as the rest', async () => {
    const line = (table: string, reverts = 'null') =>
      `insert into public.events (campaign_id, type, level, target_table, reverts_event_id, audience) values ('${campaignId}', 'time.advance', 'simple', '${table}', ${reverts}, 'gm');`;
    expect(await raisedBy(line('campaign_clocks'))).toEqual({ ticks: 1, place: false, rest: false });
    expect(await raisedBy(line('inventory_lines'))).toEqual({ ticks: 1, place: false, rest: true });
    expect(await raisedBy(line('campaign_clocks', `(select e.id from public.events e where e.campaign_id = '${campaignId}' order by e.seq desc limit 1)`))).toEqual({ ticks: 1, place: false, rest: true });
    expect(await raisedBy(`perform private.tick_campaign('${campaignId}');`)).toEqual({ ticks: 1, place: false, rest: true });
    expect(await raisedBy(`perform private.tick_campaign_as('${campaignId}', 'weather');`)).toEqual({ ticks: 1, place: false, rest: true });
  });
});

describe('the kinds are safe (the catalogue)', () => {
  /** The two short lists, as the function itself writes them. */
  const lists = () => {
    const [{ src }] = sql<{ src: string }>(`select prosrc as src from pg_proc where oid = 'private.tick_campaign_row()'::regprocedure`) as [{ src: string }];
    return [...src.matchAll(/tg_table_name (?:in \(([^)]*)\)|= '(\w+)')([^\n]*) then/g)].map((m) => ({ tables: m[2] ? [m[2]] : [...m[1]!.matchAll(/'(\w+)'/g)].map((t) => t[1]!), insertOnly: m[3]!.includes("tg_op = 'INSERT'") }));
  };
  /** Every table each part reads, through every function and read rule it reaches by name; and whether one reads the time. */
  const reached = (parts: readonly string[]) =>
    sql<{ name: string; is_table: boolean; reads_time: boolean }>(`with recursive src as (
        select (n.nspname || '.' || p.proname) collate "C" as name, regexp_replace(p.prosrc, '--[^\\n]*', '', 'g') as body from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
        union all select ('public.' || tablename) collate "C", coalesce(qual, '') from pg_policies where schemaname = 'public' and cmd in ('SELECT', 'ALL')
        union all select ('public.' || viewname) collate "C", definition from pg_views where schemaname = 'public'
      ), edges as (select distinct s.name as a, (m[1] || '.' || m[2]) collate "C" as b from src s, regexp_matches(s.body, '\\m(public|private)\\.([a-z_0-9]+)', 'g') m),
      reach as (select r collate "C" as name from unnest(array[${parts.map((p) => `'${p}'`).join(', ')}]) r union select e.b from reach r join edges e on e.a = r.name)
      select r.name, to_regclass(r.name) is not null as is_table, coalesce(bool_or(s.body ~* '\\m(now|clock_timestamp|statement_timestamp|random)\\s*\\(|\\mcurrent_(date|timestamp)'), false) as reads_time
      from reach r left join src s on s.name = r.name group by r.name order by r.name`);
  const ITEMS = ['private.scene_part_inventory_lines', 'private.scene_part_stashes', 'private.scene_part_item_truths', 'public.magic_rows_shown', 'private.player_tab_part_field_definitions', 'private.player_tab_part_companies'];
  const WAYS = ['public.campaign_ways_on', 'public.visited_place_names'];
  const names = (rows: { name: string }[]) => rows.map((r) => r.name.replace(/^\w+\./, ''));

  it('#2336:no skipped part reads a table whose writes are called harmless for it, but for a written reason', () => {
    const [clocks, places, places2, events] = lists() as [ReturnType<typeof lists>[number], ReturnType<typeof lists>[number], ReturnType<typeof lists>[number], ReturnType<typeof lists>[number]];
    expect(lists()).toHaveLength(4);
    expect(clocks).toMatchObject({ insertOnly: false });
    expect(clocks.tables).toEqual(expect.arrayContaining(['campaign_clocks', 'requests', 'scene_suggestions', 'scene_suggestions_put_away', 'town_shop_marks']));
    expect(places.tables).toEqual(expect.arrayContaining(['group_places', 'place_moves', 'character_settlements']));
    expect(places2).toEqual({ tables: ['places', 'place_pieces'], insertOnly: true });
    expect(events).toEqual({ tables: ['events'], insertOnly: true });
    const [items, ways] = [ITEMS, WAYS].map((parts) => new Set(names(reached(parts).filter((r) => r.is_table)))) as [Set<string>, Set<string>];
    // The walk walks: it finds what each is known to read.
    for (const table of ['inventory_lines', 'piece_shows', 'magic_row_shows', 'companies']) expect(items, table).toContain(table);
    for (const table of ['library_entries', 'group_places', 'way_reveals']) expect(ways, table).toContain(table);

    const harmless = [...clocks.tables, ...places.tables, ...places2.tables, ...events.tables];
    expect(harmless.filter((table) => items.has(table)).sort()).toEqual([
      'character_settlements', // Only through private.in_my_group, for one who stayed: an expedition changes that answer (the rest), a move in a town does not.
      'events', // public.item_truths: the lines of items and those that take one back, which count as the rest.
      'group_places', // Only by the read rule of `events`, which public.item_truths does not go through (its owner's rights).
      'place_pieces', // A new piece alone counts as the place's; it names an item only once shown (piece_shows, the rest).
      'places', // A new place alone counts as the place's; nothing of it is shown yet (piece_shows, the rest).
    ]);
    expect([...clocks.tables, ...events.tables].filter((table) => ways.has(table))).toEqual([
      'events', // Only by private.place_called (#2683): the lines of a place's new name, and that change of the place itself counts as the rest.
    ]);
  });

  it('#2336:item_truths asks the log for nothing but lines of items and those that take one back', () => {
    const [{ definer, src }] = sql<{ definer: boolean; src: string }>(`select prosecdef as definer, prosrc as src from pg_proc where oid = 'public.item_truths(uuid)'::regprocedure`) as [{ definer: boolean; src: string }];
    expect(definer).toBe(true);
    const asks = [...src.matchAll(/(?:from|join) public\.events (\w+)/g)].map((m) => m[1]!);
    expect(asks.length).toBeGreaterThan(0);
    for (const as of asks) expect(src.includes(`${as}.target_table = 'inventory_lines'`) || src.includes(`${as}.reverts_event_id = `), as).toBe(true);
  });

  it('#2336:no skipped part reads the time or a random number, so it changes with a write alone', () => {
    expect(names(reached([...ITEMS, ...WAYS]).filter((r) => r.reads_time))).toEqual([]);
  });
});

describe('a page that follows the numbers holds what a whole read gives', () => {
  // Each action, what Wren's player reads for it (group 1), and whether its Undo is tried after it.
  type Step = [what: string, act: () => Promise<unknown>, reads: 'small' | 'ways' | 'whole', undo: boolean];
  const magic = (rowId: string) => ({ campaignId, placeId: jetty, itemKey: '0:thing', rowId });
  let jetty = '';
  const way = (shown: boolean) => async () => void must(await world.gm.db.rpc('reveal_way', { campaign: campaignId, pack: packId, route: 'jetty-to-tower', shown, label: 'The Tower' }));
  const STEPS: Step[] = [
    ['a turn', async () => void must(await world.gm.db.rpc('advance_clock', { campaign: campaignId, by_seconds: 600 })), 'small', true],
    // The first eye makes the way's row, and what makes a row has no Undo from the log.
    ['a hidden way shown', way(true), 'ways', false],
    ['the way hidden again', way(false), 'ways', true],
    ['the eye closed', () => eye(1, false), 'whole', true],
    ['the eye closed again', () => eye(1, false), 'whole', false],
    ['the eye opened', () => eye(1, true), 'whole', false],
    ['a row of the book shown', () => ok(showBookRow, { campaignId, placeId: jetty, group: 1, rowId: 'planks' }), 'whole', false],
    ['the row hidden', () => ok(hideBookRow, { campaignId, placeId: jetty, group: 1, rowId: 'planks' }), 'whole', true],
    ['an item given', () => ok(giveFind, { campaignId, to: world.wrenId, placeId: jetty, things: [{ name: FACE, qty: 1 }], coins: {}, rows: ['0:thing'] }), 'whole', false],
    ['its name shown', () => ok(showMagicRow, magic('')), 'whole', false],
    ['its name hidden', () => ok(hideMagicRow, magic('')), 'whole', true],
    ['a property shown', () => ok(showMagicRow, magic('sl-keen')), 'whole', true],
    ['an item renamed', async () => void must(await world.admin.from('inventory_lines').update({ name: 'A green glass knife' }).eq('campaign_id', campaignId).eq('name', FACE).select()), 'whole', false],
    ['a move to a new place', () => moveTo(1, 'the-tower'), 'ways', true],
    ['the move again', () => moveTo(1, 'the-tower'), 'ways', false],
    // A return carries over what was shown there before (#2019), so its eyes are written again: the whole read.
    ['a move back', () => moveTo(1, 'the-jetty'), 'whole', true],
    ['a character sent back', async () => void must(await world.admin.from('actors').update({ approval: 'draft' }).eq('id', world.ashId).select()), 'whole', false],
    ['the character approved', async () => void must(await world.admin.from('actors').update({ approval: 'approved' }).eq('id', world.ashId).select()), 'whole', false],
    ['a pack linked', async () => ok(attachPack, { campaignId, packId: await ok(importPack, { pack: pack('The Fen Paths', { locations: [{ id: 'reed-bank', name: 'The Reed Bank', type: 'site' }] }) }) }), 'whole', false],
    ['Ash in Wren’s group', () => ok(chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group: 1 }), 'whole', true],
  ];

  it('#2336:after each action and an Undo of each, for two players in two groups', async () => {
    jetty = (await visitOf(1)).place!.id;
    const [wren, ash] = [new Page(world.playerA), new Page(world.playerB)];
    await wren.open();
    await ash.open();
    for (const [what, act, reads, undo] of STEPS) {
      await act();
      expect(await wren.follow(), what).toBe(reads);
      await ash.follow();
      if (!undo) continue;
      await undoLast().catch((error: Error) => expect.fail(`the Undo of ${what}: ${error.message}`));
      expect(await wren.follow(), `the Undo of ${what}`).toBe('whole');
      await ash.follow();
    }
  }, 300_000);
});

describe('what is taken back, and what the numbers tell', () => {
  it('#2336:a hidden row is gone from the small answer itself, and a way taken back from the page, before anything else is read', async () => {
    const ashs = new Page(world.playerB);
    await ashs.open();
    expect(JSON.stringify(ashs.held.parts)).toContain('The Wreck in the fog.');
    await eye(2, false);
    const now = await readSceneForPlayers.first.now(asDb(world.playerB), campaignId);
    expect(JSON.stringify(now)).toContain('The Wreck');
    expect(JSON.stringify(now)).not.toContain('in the fog.');
    expect(await ashs.follow()).toBe('whole');

    const page = new Page(world.playerA);
    await page.open();
    expect((page.held.parts.campaign_ways_on as unknown[]).length).toBeGreaterThan(0);
    // Refused when the test above left it shown; either way it is shown now.
    await world.gm.db.rpc('reveal_way', { campaign: campaignId, pack: packId, route: 'jetty-to-tower', shown: true, label: 'The Tower' });
    await page.follow();
    const shown = (page.held.parts.campaign_ways_on as unknown[]).length;
    must(await world.gm.db.rpc('reveal_way', { campaign: campaignId, pack: packId, route: 'jetty-to-tower', shown: false }));
    expect(await page.follow()).toBe('ways');
    expect(page.ways).toBeNull();
    expect((page.held.parts.campaign_ways_on as unknown[]).length).toBe(shown - 1);
  });

  it('#2336:a member hears the kind of a change alone, the same as every member, and somebody outside hears nothing', async () => {
    const tower = must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', 'the-tower').limit(1))[0]!.id as string;
    // A secret of the GM: a piece added to a place where nobody is, shown to nobody.
    must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: tower, kind: 'clue', body: 'A ledger under the stair.' }).select());
    const [a, b, gm] = [await told(world.playerA), await told(world.playerB), await told(world.gm)];
    expect(a).toEqual(gm);
    expect(b).toEqual(gm);
    expect(await told(world.outsider)).toBeNull();
    for (const name of ['scene_now_for_players', 'scene_ways_for_players'] as const) {
      const answer = must(await world.playerA.db.rpc(name, { campaign: campaignId })) as Record<string, unknown>;
      expect({ tick: answer.tick, place_at: answer.place_at, rest_at: answer.rest_at }).toEqual(gm);
      expect(JSON.stringify(answer)).not.toContain('ledger');
      expect(Object.keys(answer).sort()).toEqual([...(name === 'scene_now_for_players' ? ['campaign'] : []), 'parts', 'place_at', 'rest_at', 'role', 'tick']);
    }
  });
});

// Last: it joins the party up, which the tests above need split.
describe('a move along a way', () => {
  const TURN = 600;
  // The GM's own name for the way taken: no player may read it.
  const WAY = 'The smugglers’ tunnel';
  const clockOf = async () => toClock(must(await world.admin.from('campaign_clocks').select('*').eq('campaign_id', campaignId).single()));
  const placeOf = async (id: string) => must(await world.admin.from('places').select('id').eq('campaign_id', campaignId).eq('pack_entry_id', id).eq('undone', false).limit(1))[0]!.id as string;
  const inGroup = (group: number) => ok(chooseGroup, { character: { id: world.ashId, campaignId, ownerUserId: world.playerB.id }, group });
  /** Moves the party on along a way, as the GM's Move on does: the place, the move's record and the clock in one request. */
  const along = async (id: string, ask: string | null = null) => ok(moveOn, { campaignId, placeId: await placeOf(id), turns: 1, seconds: TURN, clock: await clockOf(), way: { by: 'row', name: WAY }, ask });
  const visits = async () => must(await world.admin.from('place_moves').select('id').eq('campaign_id', campaignId)).length;
  let pages: Page[] = [];
  /** What each of the two players' pages read for the last change; each is checked against a fresh whole read. */
  const follow = async () => {
    const read = [];
    for (const page of pages) read.push(await page.follow());
    return read;
  };

  beforeAll(async () => {
    // The whole party in one group (Move on takes no split one), and a place with a clue on it that nobody was shown.
    await inGroup(1);
    await moveTo(1, 'the-mill');
    must(await world.admin.from('place_pieces').insert({ campaign_id: campaignId, place_id: await placeOf('the-mill'), kind: 'clue', body: 'A miller under the floor.' }).select());
    await moveTo(1, 'the-jetty');
    pages = [new Page(world.playerA), new Page(world.playerB)];
    for (const page of pages) await page.open();
  }, 60_000);

  it('#2336:reads the ways alone, for both players, and tells neither the way taken nor what waits there', async () => {
    const [before, moves] = [(await told(world.gm))!, await visits()];
    await along('the-mill');
    expect(await visits()).toBe(moves + 1);
    const after = (await told(world.playerA))!;
    expect(after).toEqual({ tick: after.tick, place_at: after.tick, rest_at: before.rest_at });
    expect(await told(world.playerB)).toEqual(after);
    expect(await told(world.outsider)).toBeNull();
    for (const person of [world.playerA, world.playerB]) {
      for (const read of [readSceneForPlayers.first.now, readSceneForPlayers.first.moved]) {
        const answer = JSON.stringify(await read(asDb(person), campaignId));
        expect(answer).toContain('The Mill');
        for (const secret of ['smugglers', 'miller', 'place_moves']) expect(answer, secret).not.toContain(secret);
      }
    }
    expect(await follow()).toEqual(['ways', 'ways']);
    // Before the ways were read, none of the old place's stood on the page.
    for (const page of pages) expect(page.ways).toBeNull();
    await undoLast();
    expect(await follow()).toEqual(['whole', 'whole']);
  });

  it('#2336:brings back at a return what was shown there, and not what was hidden again', async () => {
    const LOOK = 'The Mill in the fog.';
    const holds = () => pages.map((page) => JSON.stringify(page.held.parts).includes(LOOK));
    await along('the-mill');
    await eye(1, true);
    await follow();
    expect(holds()).toEqual([true, true]);
    await eye(1, false);
    await follow();
    await along('the-tower');
    expect(await follow()).toEqual(['ways', 'ways']);
    await along('the-mill');
    for (const page of pages) expect(JSON.stringify(await readSceneForPlayers.first.now(asDb(page.person), campaignId))).not.toContain(LOOK);
    expect(await follow()).toEqual(['ways', 'ways']);
    expect(holds()).toEqual([false, false]);
    await eye(1, true);
    await follow();
    await along('the-tower');
    expect(await follow()).toEqual(['ways', 'ways']);
    await along('the-mill');
    expect(await follow()).toEqual(['whole', 'whole']);
    expect(holds()).toEqual([true, true]);
  });

  it('#2336:reads the whole when the move uses up a light', async () => {
    const line = must(
      await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: world.wrenId, name: 'Rushlight', category: 'light', weight_coin: 1, stack: 1, qty: 1, how_got: 'found', item_data: { lightTypeId: 'rushlight' } }).select('id, name, qty, version').single(),
    ) as { id: string; name: string; qty: number; version: number };
    const option: LightOption = { line, type: { id: 'rushlight', name: 'Rushlight', seconds: TURN, warnSeconds: TURN, consumed: true, fuel: null }, unit: { name: 'turn', seconds: TURN }, radius: null };
    const lit = await runCommand(registry, asDb(world.playerA), await userOf(world.playerA), lightLight, { character: { id: world.wrenId, campaignId, ownerUserId: world.playerA.id }, light: null, option });
    if (!lit.ok) throw new Error(lit.message);
    await follow();
    expect(JSON.stringify(pages[0]!.held.parts.inventory_lines)).toContain('Rushlight');
    await along('the-tower');
    expect(await follow()).toEqual(['whole', 'whole']);
    expect(JSON.stringify(pages[0]!.held.parts.inventory_lines)).not.toContain('Rushlight');
  });

  it('#2336:reads nothing more for an ask to move on and for a suggestion, and the ways alone for the move that answers both', async () => {
    const { settings } = must(await world.admin.from('campaigns').select('settings').eq('id', campaignId).single()) as { settings: Record<string, unknown> };
    must(await world.admin.from('campaigns').update({ settings: { ...settings, caller: world.wrenId } }).eq('id', campaignId).select());
    await follow();
    const character = { id: world.wrenId, campaignId, ownerUserId: world.playerA.id };
    const asked = await runCommand(registry, asDb(world.playerA), await userOf(world.playerA), sendRequest, { character, kind: 'moveOn', text: 'The Wreck', prompt: { place: 'The Wreck' }, callerId: world.wrenId });
    if (!asked.ok) throw new Error(asked.message);
    expect(await follow()).toEqual(['small', 'small']);
    must(await world.playerB.db.rpc('send_scene_suggestion', { actor: world.ashId, what: { kind: 'rest', rest: 'due' } }));
    expect(await follow()).toEqual(['small', 'small']);
    // Nothing is shown at the wreck any more, so nothing comes back there.
    const [{ id: ask }] = must(await world.admin.from('requests').select('id').eq('campaign_id', campaignId).eq('kind', 'moveOn')) as [{ id: string }];
    await along('the-wreck', ask);
    expect(must(await world.admin.from('requests').select('status, answer').eq('id', ask))).toMatchObject([{ status: 'answered', answer: { yes: true } }]);
    expect(must(await world.admin.from('scene_suggestions').select('ended_by').eq('campaign_id', campaignId))).toEqual([{ ended_by: 'moved' }]);
    expect(await follow()).toEqual(['ways', 'ways']);
  });
});
