// The players' two small reads of the Scene beside the whole one (#2318, #2336), for the tests of each part's own world
// (perf-723, -726, -727, -733 and -738, where each part sends real rows to at least one reader; hard rule 5).
import { expect } from 'vitest';
import { must, type Person } from './world.ts';

/** The parts that public.scene_now_for_players leaves out; public.scene_ways_for_players sends the first three. */
export const WAYS_PARTS = ['campaign_ways_on', 'visited_place_names', 'town_known'] as const;
export const LEFT_OUT = [...WAYS_PARTS, 'inventory_lines', 'stashes', 'item_truths', 'magic_rows_shown', 'field_definitions', 'companies'] as const;

export interface SceneAnswer {
  role: string;
  tick: number;
  rest_at?: number;
  place_at?: number;
  campaign?: Record<string, unknown>;
  parts: Record<string, unknown>;
}
type SceneRead = 'scene_for_players' | 'scene_now_for_players' | 'scene_ways_for_players';
export const readScene = async (person: Person, name: SceneRead, campaign: string) => must(await person.db.rpc(name, { campaign })) as unknown as SceneAnswer;

/** Each small read's parts equal the whole read's for this person, at the same tick, and leave out exactly the nine. */
export async function smallReadsAsTheWhole(person: Person, campaign: string): Promise<void> {
  const whole = await readScene(person, 'scene_for_players', campaign);
  const now = await readScene(person, 'scene_now_for_players', campaign);
  const ways = await readScene(person, 'scene_ways_for_players', campaign);
  for (const small of [now, ways]) {
    expect({ role: small.role, tick: small.tick }).toEqual({ role: whole.role, tick: whole.tick });
    for (const [part, rows] of Object.entries(small.parts)) expect(rows, part).toEqual(whole.parts[part]);
  }
  expect(now.campaign).toEqual(whole.campaign);
  expect(Object.keys(whole.parts).filter((part) => !(part in now.parts)).sort()).toEqual([...LEFT_OUT].sort());
  expect(Object.keys(now.parts).filter((part) => !(part in whole.parts))).toEqual([]);
  expect(Object.keys(ways.parts).sort()).toEqual([...WAYS_PARTS].sort());
}
