// Three faults of the new Scene's data (#1957; migration 20261226021603_fix_1957_suggestions_and_hidden_parent.sql). The
// rules people meet through the app are the shared scenarios' (sceneSuggestions, exploration and ruleHits, run on this
// database by scenarios.test.ts). Here: what only the real database can answer. A local stack; invented names.
//   Purpose:
//   1. Putting a suggestion away leaves no sign on the suggestion's own row, in the row's hidden marks too, for its writer
//      and the caller.
//   2. A taking back, or a passing on, that crosses the GM's move is refused in words, and the GM's Undo of that move
//      still gives the suggestion back as it stood.
//   3. A suggestion passed on after the GM's putting away is one the GM reads, though the passing on began before it.
//   4. A place whose parent the pack keeps for the GM is played as the places above it say, a rule of the place above can
//      catch people there, and no player's read holds the parent.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createAppRegistry } from '../../src/app/commandRegistry.ts';
import { runCommand, type Command, type CurrentUser } from '../../src/core/commands.ts';
import { loadCurrentUser } from '../../src/core/currentUser.ts';
import type { Db } from '../../src/core/supabase.ts';
import { placeParty } from '../../src/modules/expedition/dungeonMaps.ts';
import { loadGroupWays } from '../../src/modules/expedition/exploration.ts';
import { hitByRule } from '../../src/modules/expedition/ruleHits.ts';
import { loadSceneSuggestions } from '../../src/modules/expedition/sceneSuggestions.ts';
import { runSqlLater } from './sqlHold.mjs';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
let world: World;
let c = '';
let grid = '';
const registry = createAppRegistry();
const asDb = (person: Person) => person.db as unknown as Db;
const run = async <I, T, O>(person: Person, command: Command<I, T, O>, input: I) =>
  runCommand(registry, asDb(person), (await loadCurrentUser(asDb(person))) as CurrentUser, command, input);
const stored = async (table: string, match: Row = {}) => must(await world.admin.from(table).select('*').match({ campaign_id: c, ...match })) as Row[];
/** Player B, as Ash, suggests a wait to Player A, the caller. */
const sent = async () => (must(await world.playerB.db.rpc('send_scene_suggestion', { actor: world.ashId, what: { kind: 'wait', wait: 'dusk' } })) as { id: string }).id;
const readBy = async (person: Person) => ((await loadSceneSuggestions(asDb(person), c)) ?? []).map((s) => s.id);

/** Runs SQL that locks something, in another session that then sleeps; returns once it holds the lock. */
async function holding(sql: string) {
  const mark = `fix-1957 hold ${crypto.randomUUID()}`;
  const over = runSqlLater(sqlTarget(), `do $$ begin /* ${mark} */ ${sql} end $$`);
  const seen = (what: string) => (JSON.parse(runSql(sqlTarget(), `select ${what} as yes from pg_stat_activity h where h.wait_event = 'PgSleep' and h.query like '%${mark}%'`)) as { yes: boolean }[])[0];
  const until = async (what: string, words: string) => {
    for (let tries = 0; !seen(what)?.yes; tries += 1) {
      // Lets the requests already asked for go out: runSql holds this process while it asks.
      await new Promise((next) => setTimeout(next, 50));
      if (tries > 20) throw new Error(words);
    }
  };
  await until('true', 'The lock was never held.');
  /** Returns once another session waits for what this one holds. */
  const waitedFor = () => until('exists (select 1 from pg_stat_activity w where h.pid = any (pg_blocking_pids(w.pid)))', 'Nothing waited for the lock.');
  return { over, waitedFor };
}

/**
 * The GM's move and a player's act on the suggestion `id` that it ends, crossing for sure: the move is first in the line
 * for the suggestion's row, which is held, and only then does the act begin. It reads the suggestion as open and waits
 * behind the move. (Not the campaign's tick: a save waits 2 seconds at most for that, #2775.)
 */
async function crossing(id: string, act: () => PromiseLike<{ error: { message: string } | null }>) {
  const held = await holding(`perform 1 from public.scene_suggestions where id = '${id}' for update; perform pg_sleep(8);`);
  const move = run(world.gm, placeParty, { campaignId: c, group: 1, gridId: grid, at: [1, 1] });
  await held.waitedFor();
  const acted = await act();
  await held.over;
  const moved = await move;
  if (!moved.ok) throw new Error(moved.message);
  const [line] = await stored('events', { target_table: 'grid_moves', target_id: moved.value.id });
  return { answer: acted.error?.message ?? 'taken', undo: async () => (await world.gm.db.rpc('undo_request', { event_id: line!.id })).error?.message ?? 'undone' };
}

beforeAll(async () => {
  world = await buildWorld();
  c = world.campaignId;
  must(await world.admin.from('campaigns').update({ settings: { caller: world.wrenId } }).eq('id', c).select('id'));
  const asset = must(await world.admin.from('assets').insert({ campaign_id: c, kind: 'map', name: 'The cellar plan', visibility: 'gm' }).select('id').single()).id as string;
  const place = must(await world.admin.from('places').insert({ campaign_id: c, name: 'The Lamp Cellar', map_asset_id: asset }).select('id').single()).id as string;
  grid = (must(await world.gm.db.rpc('add_level_grid', { place, asset, width: 10, height: 8, feet: 5, pixels: 70 })) as { id: string }).id;
}, 120_000);

beforeEach(async () => {
  must(await world.admin.from('scene_suggestions').delete().eq('campaign_id', c).select('id'));
});

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

describe('a suggestion put away', () => {
  // Purpose: neither its writer nor the caller can tell from the suggestion's row that the GM put it away, nor its writer
  // that the caller did: not from its columns, and not from the row's hidden marks of who last wrote or locked it.
  it('leaves no sign on its own row', async () => {
    const id = await sent();
    const columns = async (person: Person) => must(await person.db.from('scene_suggestions').select('*').eq('id', id)) as Row[];
    // A mark that may not be asked for at all answers the same before and after.
    const marks = async (person: Person) =>
      Promise.all(['xmin', 'xmax', 'cmin', 'cmax', 'ctid'].map(async (mark) => {
        const { data, error } = await person.db.from('scene_suggestions').select(mark).eq('id', id);
        return [mark, data, error?.code ?? null];
      }));
    const seen = async (person: Person) => ({ columns: await columns(person), marks: await marks(person) });
    const before = { writer: await seen(world.playerB), caller: await seen(world.playerA) };
    expect([before.writer.columns, before.caller.columns]).toMatchObject([[{ id }], [{ id }]]);

    must(await world.gm.db.rpc('put_away_scene_suggestion', { suggestion: id }));
    expect(await stored('scene_suggestions_put_away')).toMatchObject([{ suggestion_id: id, by_gm: true }]);
    expect({ writer: await seen(world.playerB), caller: await seen(world.playerA) }).toEqual(before);

    must(await world.playerA.db.rpc('put_away_scene_suggestion', { suggestion: id }));
    expect(await stored('scene_suggestions_put_away')).toHaveLength(2);
    expect(await seen(world.playerB)).toEqual(before.writer);
  });

  // Purpose: the later word counts: what the caller passes on after the GM put it away is with the GM again, though the
  // caller's request began first and waited its turn.
  it('is read by the GM again once the caller passes it on, though that request began before the putting away', async () => {
    const id = await sent();
    const held = await holding(
      `perform private.lock_scene_suggestions('${c}'); perform pg_sleep(5);
       insert into public.scene_suggestions_put_away (campaign_id, suggestion_id, by_user_id, by_gm, created_at) values ('${c}', '${id}', '${world.gm.id}', true, clock_timestamp());`,
    );
    const passing = world.playerA.db.rpc('pass_on_scene_suggestion', { suggestion: id }).then((r) => r.error);
    await held.waitedFor();
    await held.over;
    expect(await passing).toBeNull();
    expect(await readBy(world.gm)).toEqual([id]);
  }, 60_000);
});

describe("an act on a suggestion that crosses the GM's move", () => {
  // Purpose: the move ended it first, so its writer's taking back is refused in words, and the GM's Undo of the move works
  // and gives the suggestion back.
  it("refuses the taking back, and the move's Undo still works", async () => {
    const id = await sent();
    const crossed = await crossing(id, () => world.playerB.db.rpc('put_away_scene_suggestion', { suggestion: id }));
    const [ended] = await stored('scene_suggestions');
    expect([crossed.answer, ended!.ended_by, await crossed.undo()]).toEqual(['That suggestion is over.', 'moved', 'undone']);
    expect(await stored('scene_suggestions')).toMatchObject([{ id, ended_by: null, ended_at: null }]);
  }, 90_000);

  // Purpose: the same for the caller's passing on: an ended suggestion is not marked as passed, and the Undo gives it back
  // still with the caller.
  it("refuses the passing on, and the move's Undo gives it back with the caller", async () => {
    const id = await sent();
    const crossed = await crossing(id, () => world.playerA.db.rpc('pass_on_scene_suggestion', { suggestion: id }));
    expect(crossed.answer).toBe('That suggestion is over.');
    expect(await stored('scene_suggestions')).toMatchObject([{ id, ended_by: 'moved', to_gm: false, passed_by: null, passed_at: null }]);
    expect(await crossed.undo()).toBe('undone');
    expect(await stored('scene_suggestions')).toMatchObject([{ id, ended_by: null, to_gm: false }]);
  }, 90_000);
});

describe('a place whose parent the pack keeps for the GM', () => {
  // Purpose: the database walks up from such a place as the GM's device does (its parent's id read from the whole entry,
  // blanks around it dropped): the group's way is the Area's, a rule of the Area catches people there, and a player's
  // reads hold the way and nothing of the parent.
  it('is played as the places above it say, and tells players nothing of them', async () => {
    const pack = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'The Eel Weirs', kind: 'adventure', format_version: 4 }).select('id').single()).id as string;
    must(await world.admin.from('campaign_packs').insert({ campaign_id: c, pack_id: pack, option_choices: {}, priority: 50 }).select('id'));
    const entry = (id: string, name: string, data: Row) => ({ pack_id: pack, kind: 'location', pack_entry_id: id, name, data: { id, name, ...data } });
    must(await world.admin.from('library_entries').insert([
      entry('drowned-mill', 'The Drowned Mill', { type: 'area', mode: 'dungeon', rules: [{ id: 'slick-ledge', name: 'The slick ledge', text: 'Save or slip.' }] }),
      entry('sluice', 'The Old Sluice', { type: 'location', gmOnly: ['parentId'], parentId: ' drowned-mill ' }),
    ] as never).select('id'));
    // The link is in the entry's hidden part, where the database put it.
    expect(must(await world.admin.from('library_entry_secrets').select('data').eq('pack_id', pack))).toMatchObject([{ data: { parentId: ' drowned-mill ' } }]);
    const place = must(await world.admin.from('places').insert({ campaign_id: c, name: 'The Old Sluice', pack_id: pack, pack_entry_id: 'sluice' }).select('id').single()).id as string;
    const trip = must(await world.admin.from('expeditions').insert({ campaign_id: c, mode: 'dungeon' }).select('id').single()).id as string;
    must(await world.admin.from('group_places').insert({ campaign_id: c, expedition_id: trip, group_number: 1, place_id: place }).select('id'));

    expect([...(await loadGroupWays(asDb(world.playerA), c))!]).toEqual([[1, 'dungeon']]);
    const hit = await run(world.gm, hitByRule, { campaignId: c, group: 1, placeId: place, entryId: 'drowned-mill', ruleId: 'slick-ledge', people: [{ characterId: world.ashId, damage: 0 }], condition: null });
    expect(hit.ok || hit.message).toBe(true);
    expect(await stored('rule_hits')).toMatchObject([{ entry_id: 'drowned-mill', rule_id: 'slick-ledge', place_name: 'The Drowned Mill' }]);

    const read = async (person: Person) => JSON.stringify([
      must(await person.db.rpc('scene_for_players', { campaign: c })),
      must(await person.db.from('events').select('*').eq('campaign_id', c)),
      must(await person.db.from('rule_hits').select('*')),
      must(await person.db.from('library_entry_secrets').select('*')),
      (await person.db.rpc('place_chain_whole', { pack, entry_id: 'sluice' })).data,
    ]);
    // The GM's own events name the parent, so an empty read would be seen.
    expect(await read(world.gm)).toContain('drowned-mill');
    for (const player of [world.playerA, world.playerB]) expect(await read(player)).not.toMatch(/drowned.mill|slick.ledge/i);
  });
});
