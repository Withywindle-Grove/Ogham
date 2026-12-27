// #2310: what keeps the players' read of the Scene fast. public.scene_for_players asks these functions many times in one
// call; each is written in plpgsql, so its query plan is made once (one in SQL is planned again at every call). On the
// test project the read had grown past the database's 8 s limit with six players at once. A later migration that writes
// one of them in SQL again would make the read slow with no other test failing. Reads the database's own catalogue.
// That the plans kept never give one reader the answer of another: perf-723-scene-for-players.test.ts, "#2310".
// TEST project or a local database only.
//
// Purposes, one sentence each:
//   - Each of the functions made fast here is written in plpgsql, and a name that is a column and an input stays the column.
//   - Each keeps its owner's rights mark, its stable mark, its empty search_path and its cost.
//   - A signed-in person can run those they could run before and no other, and a visitor can run none.
import { describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';

interface Fn {
  name: string;
  language: string;
  column_first: boolean;
  definer: boolean;
  volatile: string;
  config: string;
  cost: number;
  anon: boolean;
  signed_in: boolean;
}

// Name, inputs, and whether a signed-in person may run it (private.in_my_group is asked by the access rules themselves).
const PLANNED_ONCE: [string, string, boolean][] = [
  ['private.entry_in_play', 'uuid, uuid, jsonb, boolean, boolean', false],
  ['private.group_visits', 'uuid, integer, uuid', false],
  ['private.in_my_group', 'uuid, integer', true],
  ['private.part_in_play', 'uuid, uuid, text', false],
  ['private.place_shown', 'uuid, integer, uuid', false],
  ['private.visit_shown', 'uuid', false],
  ['private.way_of_place', 'uuid, uuid, uuid', false],
  ['public.campaign_ways_on', 'uuid, uuid', true],
  ['public.encounter_check_for_players', 'uuid, uuid', true],
  ['public.known_places_campaign', 'uuid, uuid', true],
  ['public.place_card_for_players', 'uuid, uuid', true],
];

const functions = () =>
  JSON.parse(
    runSql(
      sqlTarget(),
      `select f.name, l.lanname as language, p.prosrc like '%#variable_conflict use_column%' as column_first, p.prosecdef as definer, p.provolatile::text as volatile, p.proconfig::text as config, p.procost::integer as cost, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as signed_in from (values ${PLANNED_ONCE.map(([name, inputs]) => `('${name}', '${name}(${inputs})')`).join(', ')}) f(name, signature) join pg_proc p on p.oid = f.signature::regprocedure join pg_language l on l.oid = p.prolang order by f.name collate "C"`,
    ),
  ) as Fn[];

describe("the players' read of the Scene stays cheap", () => {
  it('#2310:each function made fast here is planned once (plpgsql), and a column comes before an input of the same name', () => {
    expect(functions().map(({ name, language, column_first }) => ({ name, language, column_first }))).toEqual(PLANNED_ONCE.map(([name]) => ({ name, language: 'plpgsql', column_first: true })));
  });

  it('#2310:each keeps its marks: its owner’s rights, stable, an empty search_path, its cost', () => {
    expect(functions().map(({ name, definer, volatile, config, cost }) => ({ name, definer, volatile, config, cost }))).toEqual(
      PLANNED_ONCE.map(([name]) => ({ name, definer: true, volatile: 's', config: '{"search_path=\\"\\""}', cost: name === 'private.entry_in_play' ? 1000 : 100 })),
    );
  });

  it('#2310:a signed-in person runs those they could run before and no other, and a visitor runs none', () => {
    expect(functions().map(({ name, anon, signed_in }) => ({ name, anon, signed_in }))).toEqual(PLANNED_ONCE.map(([name, , signedIn]) => ({ name, anon: false, signed_in: signedIn })));
  });
});
