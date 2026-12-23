// Three small faults of the new Scene's data (#2018; migration …_fix_2018_suggestion_readers_and_times.sql). A local stack;
// invented names.
//   Purpose:
//   1. The log's line of a suggestion whose writer has no character in play any more is its writer's and the GM's: the
//      caller of another group is told nothing of it.
//   2. The later word of the caller is the one the GM reads, though the request that sent it began before the other.
//   3. Players read the rules of the place above through a link with blanks around it, as the GM's device follows it, and
//      still nothing through one the pack keeps for the GM.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { loadPlayersRules } from '../../src/modules/expedition/placeRules.ts';
import { loadSceneSuggestions } from '../../src/modules/expedition/sceneSuggestions.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let c = '';
const asDb = (person: Person) => person.db as unknown as Db;
/** A player suggests a wait; answers the suggestion's id. */
const send = async (person: Person, actor: string, wait: string) => (must(await person.db.rpc('send_scene_suggestion', { actor, what: { kind: 'wait', wait } })) as { id: string }).id;
const linesOf = async (person: Person, id: string) => must(await person.db.from('events').select('type').eq('target_table', 'scene_suggestions').eq('target_id', id)).length;

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
  must(await world.admin.from('campaigns').update({ settings: { caller: world.wrenId } }).eq('id', c).select('id'));
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a suggestion whose writer has no character in play any more', () => {
  // Purpose: taking it back is told to its writer and the GM, never to the caller of a group it was not in.
  it.fails('is in the log of its writer and the GM alone', async () => {
    const inPlay = async (status: string) => must(await world.admin.from('actors').update({ status }).eq('id', world.ashId).select('id').single());
    // Ash goes to a group of their own.
    must(await world.playerB.db.rpc('choose_party_group', { actor: world.ashId }));
    const id = await send(world.playerB, world.ashId, 'dusk');
    await inPlay('archived');
    try {
      must(await world.playerB.db.rpc('put_away_scene_suggestion', { suggestion: id }));
      expect({ writer: await linesOf(world.playerB, id), gm: await linesOf(world.gm, id), otherCaller: await linesOf(world.playerA, id) }).toEqual({ writer: 2, gm: 2, otherCaller: 0 });
    } finally {
      await inPlay('active');
      must(await world.playerB.db.rpc('choose_party_group', { actor: world.ashId, to_group: 1 }));
    }
  });
});

describe("the caller's own suggestion that waited behind their passing on of another's", () => {
  // Purpose: the GM reads the caller's last word, which is the one written last.
  it.fails('is the one the GM reads', async () => {
    must(await world.admin.from('scene_suggestions').delete().eq('campaign_id', c).select('id'));
    const ashs = await send(world.playerB, world.ashId, 'dusk');
    const mark = `fix-2018 hold ${crypto.randomUUID()}`;
    // Another session holds the suggestions' lock, and passes Ash's on just before it lets go.
    const over = runSqlLater(
      sqlTarget(),
      `do $$ begin /* ${mark} */ perform private.lock_scene_suggestions('${c}'); perform pg_sleep(5);
       update public.scene_suggestions set to_gm = true, passed_by = '${world.playerA.id}', passed_at = clock_timestamp() where id = '${ashs}'; end $$`,
    );
    const until = async (what: string, words: string) => {
      const seen = () => (JSON.parse(runSql(sqlTarget(), `select ${what} as yes from pg_stat_activity h where h.wait_event = 'PgSleep' and h.query like '%${mark}%'`)) as { yes: boolean }[])[0]?.yes;
      for (let tries = 0; !seen(); tries += 1) {
        // Lets the request already asked for go out: runSql holds this process while it asks.
        await new Promise((next) => setTimeout(next, 50));
        if (tries > 20) throw new Error(words);
      }
    };
    await until('true', 'The lock was never held.');
    const sending = world.playerA.db.rpc('send_scene_suggestion', { actor: world.wrenId, what: { kind: 'wait', wait: 'dawn' } }).then((r) => r);
    await until('exists (select 1 from pg_stat_activity w where h.pid = any (pg_blocking_pids(w.pid)))', 'Nothing waited for the lock.');
    await over;
    const own = (must(await sending) as { id: string }).id;
    expect(((await loadSceneSuggestions(asDb(world.gm), c)) ?? []).map((s) => s.id)).toEqual([own]);
  }, 60_000);
});

describe('a place whose link to its parent has blanks around it', () => {
  // Purpose: players read the open rules of the place above it; through a link the pack keeps for the GM, still none.
  it.fails('gives players the rules of the place above, and none through a hidden link', async () => {
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Eel Weirs', kind: 'adventure', format_version: 4 }).select('id').single()).id as string;
    must(await world.admin.from('campaign_packs').insert({ campaign_id: c, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
    const entry = (id: string, name: string, data: Row) => ({ pack_id: pack, kind: 'location', pack_entry_id: id, name, data: { id, name, ...data } });
    must(await world.admin.from('library_entries').insert([
      entry('drowned-mill', 'The Drowned Mill', { type: 'area', rules: [{ id: 'slick-ledge', name: 'The slick ledge', text: 'Save or slip.' }] }),
      entry('sluice', 'The Old Sluice', { type: 'location', parentId: ' drowned-mill ' }),
      entry('culvert', 'The Culvert', { type: 'location', parentId: ' drowned-mill ', gmOnly: ['parentId'] }),
    ] as never).select('id'));
    const trip = must(await world.admin.from('expeditions').insert({ campaign_id: c, mode: 'dungeon' }).select('id').single()).id as string;
    const rulesAt = async (packEntry: string, name: string, at: string) => {
      const place = must(await world.admin.from('places').insert({ campaign_id: c, name, pack_id: pack, pack_entry_id: packEntry }).select('id').single()).id as string;
      const visit = must(await world.admin.from('group_places').insert({ campaign_id: c, expedition_id: trip, group_number: 1, place_id: place, created_at: at }).select('id').single()).id as string;
      const piece = must(await world.admin.from('place_pieces').insert({ campaign_id: c, place_id: place, kind: 'description', body: 'Black water.' }).select('id').single()).id as string;
      must(await world.admin.from('piece_shows').insert({ campaign_id: c, group_place_id: visit, piece_id: piece, group_number: 1 }).select('id'));
      return (await loadPlayersRules(asDb(world.playerA), c))?.map((r) => r.name);
    };
    expect(await rulesAt('culvert', 'The Culvert', '2026-12-23T10:00:00Z')).toEqual([]);
    expect(await rulesAt('sluice', 'The Old Sluice', '2026-12-23T11:00:00Z')).toEqual(['The slick ledge']);
  });
});
