// The Sleep step of The Reed Camp on the layout page (#2793; page 125): `&campSlept=…`, three in the camp, hurt, the fire lit, so
// that two need no roll and Bryn must roll.
//   hit      an encounter of the night check after the camp was made: frames 125-1 and, for a player, 125-4;
//   marked   the same, with the GM's marks for the two: 125-2;
//   miss     the night check brought nothing: 125-3;
//   bad      as `hit`, and Bryn's sleep is a bad rest with no roll: 125-5;
//   unread   the GM's read of the night's checks fails;
//   roll     as `hit`, and the player's own Wren must roll (csw-6 on a player's card).
// Every name is invented.
import type { FakeWorld } from './fakeDb.ts';

const HOUR = 3600;
type Mode = { camp?: { procedure?: { id: string; kind: string; onGoodRest?: unknown[] }[]; sleep?: { difficulties: unknown[] } } };

export function addCampSlept(world: FakeWorld, flag: string, { gm, rulesSets, camp }: { gm: string; rulesSets: readonly Record<string, unknown>[]; camp: { id: string; expedition: string; reed: string; moss: string } }): void {
  for (const mode of rulesSets.flatMap((r) => (r.exploration as { modes?: Mode[] } | undefined)?.modes ?? [])) {
    for (const step of mode.camp?.procedure ?? []) if (step.id === 'sleep') Object.assign(step, { kind: 'roll', note: undefined, onGoodRest: [{ heal: 1 }] });
    if (flag === 'bad') mode.camp?.sleep?.difficulties.push({ id: 'awful', name: 'Awful', result: 'bad' });
  }
  const bryn = world.addCharacter(camp.id, 'Bryn', { ownerId: gm });
  const hurt = (id: string, name: string, hp: number, max: number) => Object.assign(world.tables.actors.find((a) => a.id === id)!, { name, hp_current: hp, hp_max: max });
  hurt(camp.reed, 'Wren of the Long Sedge Causeway', 4, 9);
  hurt(camp.moss, 'Moss', 5, 6);
  hurt(bryn, 'Bryn', 3, 7);
  (world.tables.expeditions.find((e) => e.id === camp.expedition)!.who_went as string[]).push(bryn);
  world.tables.carrier_loads.push({ actor_id: bryn, campaign_id: camp.id, tier: 'Light', load: 0, version: 1 });
  const sleep = (n: number, actor: string, extra: Record<string, unknown>) =>
    world.tables.camp_entries.push({
      id: `camp-slept-${n}`, camp_id: 'camp-reed', campaign_id: camp.id, group_number: 1, kind: 'sleep', actor_id: actor, qty: 0, seconds: 0, at: 20 * HOUR, line_id: null, food_name: null, food_kind: null, from_pot: false, outcome: null, detail: [],
      created_by: gm, undone: false, version: 1, created_at: `2026-11-03T21:0${n}:00Z`, updated_at: `2026-11-03T21:0${n}:00Z`, ...extra,
    });
  sleep(1, bryn, { detail: [{ difficulty: flag === 'bad' ? 'awful' : 'hard' }] });
  if (flag === 'roll') sleep(2, camp.reed, { detail: [{ difficulty: 'hard' }] });
  if (flag === 'marked') {
    sleep(2, camp.reed, { outcome: 'bad' });
    sleep(3, camp.moss, { outcome: 'good' });
  }
  world.tables.check_results.push({
    id: 'check-reed-night', campaign_id: camp.id, expedition_id: camp.expedition, check_key: 'check:mode:fen-prowl', name: 'Prowlers', source: 'mode', outcome: flag === 'miss' ? 'miss' : 'hit', at_seconds: 20 * HOUR, modifiers: [], note: null,
    table_id: null, roll: null, row_text: null, secret: true, revealed: false, revealed_by_hand: false, created_by: gm, undone: false, version: 1, created_at: '2026-11-03T20:00:00Z',
  });
  if (flag === 'unread') {
    const from = world.db.from.bind(world.db) as (table: string) => unknown;
    const lost: Record<string, unknown> = { then: (resolve: (v: unknown) => void) => resolve({ data: null, error: { message: 'Failed to fetch' } }) };
    for (const step of ['select', 'eq', 'order', 'limit']) lost[step] = () => lost;
    Object.assign(world.db, { from: (table: string) => (table === 'check_results' ? lost : from(table)) });
  }
}
