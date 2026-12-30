// The players' Scene on a long campaign (final review of the Scene, N14). Migration
// 20261227000034_scene_n14_shown_place_reads.sql rewrites private.record_visits and private.place_shown for speed alone.
// CI's local database, or the TEST project; invented content.
//
// Purposes, one sentence each:
//   1. The two functions give, for every group at every place, the answers their earlier text gives: with towns whole,
//      undone, unsafe or not listing the place, visits and expeditions undone, and rows a split group brought along.
//   2. A player's Scene is answered in a campaign of 300 visits and 500 shown rows; before, it ran out of time.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { startExpedition } from '../../src/modules/expedition/play.ts';
import { attachPack } from '../../src/modules/library/campaignPacks.ts';
import { importPack } from '../../src/modules/library/library.ts';
import { readPackJson } from '../../src/modules/library/packFile.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const MIGRATIONS = import.meta.glob<string>(['../migrations/20261226021613_fix_1956_split_shows.sql', '../migrations/20261227000034_scene_n14_shown_place_reads.sql'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
/** One of the two functions as a migration writes it, made to stand in for the one in the database. */
function written(file: string, name: string): string {
  const text = Object.entries(MIGRATIONS).find(([path]) => path.includes(`/${file}_`))?.[1] ?? '';
  const [, body] = new RegExp(`create (?:or replace )?(function private\\.${name}\\([\\s\\S]*?\\n\\$\\$;)`).exec(text) ?? [];
  if (!body) throw new Error(`${file} does not write ${name}.`);
  return `execute $fn$create or replace ${body}$fn$;`;
}
const install = (file: string) => ['record_visits', 'place_shown'].map((name) => written(file, name)).join('\n');

const PLACES = 100;
const VISITS = 300;
const ROWS = 500;

let world: World;
let campaignId = '';
let packId = '';
let trip = '';
const registry = createAppRegistry();
const many = <T>(count: number, make: (n: number) => T) => Array.from({ length: count }, (_, n) => make(n));

const marshPack = () => {
  const read = readPackJson(
    JSON.stringify({
      format: 'tabletop-pack',
      formatVersion: 4,
      meta: { id: 'long-marsh', name: 'The Long Marsh', version: '1.0.0', kind: 'adventure' },
      locations: [
        { id: 'marsh', name: 'The Long Marsh', type: 'region' },
        ...many(10, (n) => ({ id: `sluice-${n}`, name: `Sluice ${n}`, type: 'area', parentId: 'marsh' })),
        ...many(PLACES, (n) => ({
          id: `room-${n}`,
          name: `Reed room ${n}`,
          type: 'location',
          parentId: `sluice-${n % 10}`,
          gm: { text: { blocks: many(5, (r) => ({ id: `row-${r}`, p: `Row ${r} of reed room ${n}.` })) } },
        })),
      ],
    }),
  );
  if (!read.ok) throw new Error(read.message);
  return read.pack;
};

/** Adds rows to a table with the secret key and gives back their ids, in order. */
const add = async (table: 'places' | 'group_places' | 'place_row_shows' | 'party_groups', rows: Record<string, unknown>[]) =>
  (must(await world.admin.from(table).insert(rows.map((r) => ({ campaign_id: campaignId, ...r }))).select('id')) as { id: string }[]).map((r) => r.id);
/** Rows undone, whatever the rules of an Undo say. */
const markUndone = (table: 'places' | 'group_places' | 'place_row_shows', ids: string[]) =>
  runSql(sqlTarget(), `do $$ begin set local session_replication_role = replica; update public.${table} set undone = true where id in (${ids.map((id) => `'${id}'`).join(', ')}); end $$`);
const rowShown = (placeId: string, n: number, extra: Record<string, unknown> = {}) => ({ group_number: 1, place_id: placeId, row_id: `row-${n}`, words: { blocks: [{ p: `Row ${n}.` }] }, book_order: n, stands_on: [], shown: true, ...extra });

beforeAll(async () => {
  world = await buildWorld();
  campaignId = world.campaignId;
  const gm = world.gm.db as unknown as Db;
  const user = (await loadCurrentUser(gm)) as CurrentUser;
  const run = async <I, T, O>(command: Parameters<typeof runCommand<I, T, O>>[3], input: I) => {
    const done = await runCommand(registry, gm, user, command, input);
    if (!done.ok) throw new Error(done.message);
    return done.value;
  };
  packId = await run(importPack, { pack: marshPack() });
  await run(attachPack, { campaignId, packId });
  trip = (await run(startExpedition, { campaignId, mode: 'dungeon' })).id;
}, 300_000);

afterAll(async () => {
  await world.admin.from('packs').delete().eq('owner_user_id', world.gm.id).is('campaign_id', null);
  await tearDownWorld(world);
}, 300_000);

describe('the two functions of a place shown (N14)', () => {
  it('give the answers they gave before, for every group at every place', async () => {
    await add('party_groups', [{ number: 2 }, { number: 3 }]);
    // An expedition undone, written past the rules of a new one.
    const undoneTrip = crypto.randomUUID();
    runSql(sqlTarget(), `do $$ begin
      set local session_replication_role = replica;
      insert into public.expeditions select (jsonb_populate_record(x, jsonb_build_object('id', '${undoneTrip}', 'undone', true))).* from public.expeditions x where x.id = '${trip}';
    end $$`);
    const townPack = crypto.randomUUID();
    const listing = (...ids: string[]) => Object.fromEntries(ids.map((id) => [`place:${id}`, { name: 'A shop', kind: 'other', shown: true, open: true }]));
    const town = (id: string, extra: Record<string, unknown> = {}) => ({ name: `Fen town ${id}`, pack_id: townPack, pack_entry_id: id, pack_parent_id: null, safety: 'safe', town: listing(`${id}-shop`), undone: false, ...extra });
    const inside = (parent: string, id: string, extra: Record<string, unknown> = {}) => ({ name: `Fen shop ${id}`, pack_id: townPack, pack_entry_id: id, pack_parent_id: parent, safety: null, town: {}, undone: false, ...extra });
    // Undone, with a town of the same entry made since; then one that is no town, one in a pack of its own, one in itself.
    const old = await add('places', [town('again')]);
    markUndone('places', old);
    const others = await add('places', [
      town('whole', { town: listing('whole-shop', 'whole-gone') }), inside('whole', 'whole-shop'), inside('whole', 'whole-cellar'), inside('whole', 'whole-gone'),
      town('again', { name: 'Fen town made again' }), inside('again', 'again-shop'),
      town('lost'), inside('lost', 'lost-shop'),
      town('kept', { safety: null, settlement: { size: 'village' } }), inside('kept', 'kept-shop'),
      town('wild', { safety: null }), inside('wild', 'wild-shop'),
      town('far', { pack_id: crypto.randomUUID() }), inside('far', 'far-shop'),
      town('ring', { pack_parent_id: 'ring', town: listing('ring') }),
      { name: 'A place of no pack', pack_id: null, pack_entry_id: null, pack_parent_id: null, safety: null, town: {} },
    ]);
    // A place undone in a town that stands, and a town undone round a place that stands.
    markUndone('places', [others[3]!, others[6]!]);
    const places = [...old, ...others];
    // The town of a settlement alone: opened on the group's visit, with no row of its own shown.
    const opened = others[8];
    const visits = await add('group_places', places.flatMap((place_id) => [
      { place_id, group_number: 1, expedition_id: trip, moved_on: true, town_shown_at: place_id === opened ? new Date(0).toISOString() : null },
      { place_id, group_number: 1, expedition_id: trip, moved_on: true },
      { place_id, group_number: 2, expedition_id: undoneTrip, moved_on: true },
    ]));
    markUndone('group_places', places.map((_, n) => visits[n * 3 + 1]!));
    const rows = await add('place_row_shows', places.flatMap((place_id, n) => {
      const [own, undone, lost] = visits.slice(n * 3, n * 3 + 3);
      return [
        rowShown(place_id, 0, { shown: place_id !== opened }),
        rowShown(place_id, 0, { group_number: 2 }),
        // Group 3 has no visit: a row stands on visits of this place, or on the visit of the place listed before it (its town).
        rowShown(place_id, 0, { group_number: 3, stands_on: n % 2 ? [own, undone, lost] : [visits[(n || 1) * 3 - 3]] }),
        rowShown(place_id, 1, { group_number: 3, stands_on: [visits[((n + 1) % places.length) * 3]] }),
      ];
    }));
    markUndone('place_row_shows', places.map((_, n) => rows[n * 4 + 3]!));

    // Both texts on the same rows, in one transaction that is taken back at the end by the error that says what was found.
    const answers = `select jsonb_agg(jsonb_build_array(p.name, g.n,
        (select coalesce(jsonb_agg(v.id order by v.id), '[]') from private.record_visits('${campaignId}', g.n, p.id) v),
        private.place_shown('${campaignId}', g.n, p.id)) order by p.name, p.id, g.n)
      from public.places p cross join generate_series(1, 4) g(n) where p.campaign_id = '${campaignId}'`;
    const block = `do $do$ declare was jsonb; now_is jsonb; begin
      ${install('20261226021613')}
      ${answers.replace('select jsonb_agg', 'select into was jsonb_agg')};
      ${install('20261227000034')}
      ${answers.replace('select jsonb_agg', 'select into now_is jsonb_agg')};
      raise exception 'FOUND %', jsonb_build_object('was', was, 'now', now_is);
    end $do$`;
    let said = '';
    try {
      runSql(sqlTarget(), block);
    } catch (error) {
      said = String(error);
    }
    const line = said.split('FOUND ')[1]?.split('\n')[0];
    if (!line) throw new Error(`The block didn't say what it found: ${said}`);
    type Answer = [name: string, group: number, visits: string[], shown: boolean];
    const { was, now } = JSON.parse(line.slice(0, line.lastIndexOf('}') + 1)) as { was: Answer[]; now: Answer[] };
    expect(now).toEqual(was);
    // The rows reach both answers: a shop read by its town's visit too, a place by its own alone, and none for group 4.
    const counted = (name: string, group: number) => was.filter(([n, g]) => n === name && g === group).map(([, , ids, shown]) => [ids.length, shown]);
    expect(counted('Fen shop whole-shop', 1)).toEqual([[2, true]]);
    expect(counted('Fen shop whole-cellar', 1)).toEqual([[1, true]]);
    expect(counted('Fen shop whole-shop', 3)).toEqual([[1, false]]);
    expect(counted('Fen shop whole-shop', 2)).toEqual([[0, false]]);
    expect(counted('Fen town ring', 1)).toEqual([[1, true]]);
    expect(counted('Fen town kept', 1)).toEqual([[1, true]]);
    expect(counted('Fen shop kept-shop', 1)).toEqual([[2, true]]);
    expect(counted('Fen shop whole-shop', 4)).toEqual([[0, false]]);
  }, 60_000);

  it("answer a player's Scene in a campaign of 300 visits and 500 shown rows", async () => {
    const rooms = await add('places', many(PLACES, (n) => ({ name: `Reed room ${n}`, pack_id: packId, pack_entry_id: `room-${n}`, pack_parent_id: `sluice-${n % 10}` })));
    await add('group_places', many(VISITS, (n) => ({ expedition_id: trip, group_number: 1, place_id: rooms[n % PLACES], moved_on: true, created_at: new Date(Date.now() - 1e6 + n * 1000).toISOString() })));
    await add('place_row_shows', many(ROWS, (n) => rowShown(rooms[n % PLACES]!, Math.floor(n / PLACES))));
    // The database counts its rows by itself within a minute of a large change; here they came in one second.
    runSql(sqlTarget(), 'analyze');
    const started = performance.now();
    const { data, error } = await world.playerA.db.rpc('scene_for_players', { campaign: campaignId });
    const took = Math.round(performance.now() - started);
    console.log(`scene_for_players, ${VISITS} visits and ${ROWS} shown rows: ${took} ms`);
    expect(error).toBeNull();
    // On a local database only: over the internet the time is not the database's alone.
    if (import.meta.env.VITE_SUPABASE_URL?.startsWith('http://')) expect(took, 'about 500 ms on 25 Dec 2026, and more than 7,500 ms before').toBeLessThan(4000);
    const { parts } = data as unknown as { parts: { scene_place_rows: { place_id: string }[] } };
    expect(parts.scene_place_rows.filter((r) => rooms.includes(r.place_id))).toHaveLength(ROWS);
  }, 60_000);
});
