// #2265 (docs/specs/town.md, TWN9, "On an item"; L7, L8; twn-40; the migration …_town_2265_left_items.sql): what the shared
// scenarios (townLeft, townLeftHidden, townLeftUndo) can't hold: two devices at the same moment, the campaign's signal, a
// write past the commands, and the rights. A local database only; every name is invented.
//   Purpose:
//   1. An item left and given away at the same moment goes to one of the two, whole: it is paid for only when it is left. The
//      same request twice leaves one item and pays once, and collects or gives back once. Two collects at the same moment
//      bring one item.
//   2. The GM's words alone, written, changed and undone, move no count of the campaign or of a player, and write no line that
//      a player reads; all else tells the campaign that the clock moved and nothing more, and its owner's devices read again.
//   3. A line at a service is read by nobody in its table, the GM neither, and no write to it goes through, by its player, the
//      GM, or a function of the database that takes a line; it goes with its owner, or with its campaign.
//   4. Nobody reads or writes the two tables, the inner functions are nobody's to call, and a request without its own mark
//      does nothing.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { holdWhile, tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type Person, type World } from './world.ts';

type Row = Record<string, unknown>;
type Who = 'wren' | 'ash';
let world: World;
let campaignId: string;
let packId: string;
const actors = { wren: '', ash: '' };
const purses = { wren: '', ash: '' };
const HALL = 'place:hall';
const WORDS = 'It shows the drowned road.';

const rpc = async (person: Person, command: string, name: string, args: Row, requestId: string = crypto.randomUUID()) => {
  const { data, error } = await tagged(person, command, requestId).rpc(name as 'collect_left_item', args as { item: string });
  return { data: data as string | null, error };
};
const leave = (person: Person, line: string, requestId?: string, who: Who = 'wren') =>
  rpc(person, 'service.leaveItem', 'leave_at_town_service', { campaign: campaignId, actor: actors[who], entry_key: HALL, ref: 'service:clerk:mend', line, seen_price: { heron: 3 } }, requestId);
const set = (item: string, days: number | null, answer: string, requestId?: string) => rpc(world.gm, 'service.setReady', 'set_left_item', { item, days, answer }, requestId);
const collect = (person: Person, item: string, requestId?: string) => rpc(person, 'service.collect', 'collect_left_item', { item }, requestId);
const refuse = (item: string, requestId?: string) => rpc(world.gm, 'service.notAvailable', 'refuse_left_item', { item }, requestId);
const give = (person: Person, line: string, to: Who) =>
  rpc(person, 'inventory.move', 'move_line', { line, how_many: 1, whole: true, to_actor: actors[to], to_location: null, to_container: null });
const undo = (person: Person, event: string) => rpc(person, 'event.undo', 'undo_request', { event_id: event });

const item = async (values: Row = {}) => must(await world.admin.from('inventory_lines').insert({ campaign_id: campaignId, actor_id: actors.wren, name: 'Torn map', category: 'gear', stack: 1, qty: 1, how_got: 'found', ...values }).select('id').single()).id as string;
/** An item that must be left: the row's id, and the line's. */
const left = async (values: Row = {}): Promise<[string, string]> => {
  const line = await item(values);
  const done = await leave(world.playerA, line);
  expect(done.error).toBeNull();
  return [done.data!, line];
};
const coins = async (of: Who) => must(await world.admin.from('purses').select('coins').eq('id', purses[of]).single()).coins as Row;
const pack = async (of: Who) => (must(await world.admin.from('inventory_lines').select('name, qty').eq('actor_id', actors[of])) as Row[]).map((l) => `${String(l.name)} ×${Number(l.qty)}`).sort();
const lines = async () => must(await world.admin.from('events').select('id, type, target_table, target_id, audience, owner_user_id').eq('campaign_id', campaignId).order('seq')) as Row[];

beforeAll(async () => {
  world = await buildWorld();
  campaignId = must(await world.admin.from('campaigns').insert({ name: 'The Moth Road', created_by: world.gm.id }).select('id').single()).id as string;
  const member = (person: Person, base_role: string) => ({ campaign_id: campaignId, user_id: person.id, base_role });
  must(await world.admin.from('members').insert([member(world.gm, 'gm'), member(world.playerA, 'player'), member(world.playerB, 'player')]).select('user_id'));
  const pc = (name: string, owner: Person) => ({ campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: owner.id, approval: 'approved', status: 'active' });
  const [wren, ash] = must(await world.admin.from('actors').insert([pc('Wren', world.playerA), pc('Ash', world.playerB)]).select('id')) as { id: string }[];
  Object.assign(actors, { wren: wren!.id, ash: ash!.id });
  for (const who of ['wren', 'ash'] as const) purses[who] = must(await world.admin.from('purses').select('id').eq('actor_id', actors[who]).single()).id as string;
  packId = must(await world.admin.from('packs').insert({ owner_user_id: world.gm.id, name: 'Moth market', version: '0.1', kind: 'setting' }).select('id').single()).id as string;
  must(await world.admin.from('campaign_packs').insert({ campaign_id: campaignId, pack_id: packId, created_by: world.gm.id, option_choices: {}, priority: 1 }).select('id'));
  const entry = (kind: string, id: string, data: object) => ({ pack_id: packId, kind, pack_entry_id: id, name: id, data: { id, name: id, ...data } });
  must(await world.admin.from('library_entries').insert([
    entry('rulesSet', 'rules', { currency: [{ key: 'heron', valueInBase: 10 }, { key: 'bit', valueInBase: 1 }] }),
    entry('location', 'market', {}),
    entry('location', 'hall', { parentId: 'market', offers: 'service' }),
    entry('shop', 'clerk', { locationId: 'hall', services: [{ id: 'mend', name: 'A page mended', price: { heron: 3 }, onItem: true }] }),
  ]).select('id'));
  const place = async (values: object) => must(await world.admin.from('places').insert({ campaign_id: campaignId, pack_id: packId, ...values }).select('id').single()).id as string;
  const townId = await place({ name: 'Moth Market', pack_entry_id: 'market', safety: 'safe', town: { [HALL]: { name: 'hall', kind: 'other', shown: true, open: true } } });
  await place({ name: 'hall', pack_entry_id: 'hall', pack_parent_id: 'market' });
  const trip = must(await world.admin.from('expeditions').insert({ campaign_id: campaignId, mode: 'dungeon' }).select('id').single()).id as string;
  must(await world.admin.from('group_places').insert({ campaign_id: campaignId, expedition_id: trip, group_number: 1, place_id: townId }).select('id'));
  must(await world.admin.from('expeditions').update({ ended_at: 0 }).eq('id', trip).select('id'));
  for (const [person, who] of [[world.playerA, 'wren'], [world.playerB, 'ash']] as const) {
    must(await tagged(person, 'town.moveTo', crypto.randomUUID()).rpc('move_in_town', { campaign: campaignId, who: [actors[who]], spot: HALL }));
  }
}, 120_000);

beforeEach(async () => {
  await world.admin.from('town_left_items').delete().eq('campaign_id', campaignId);
  await world.admin.from('inventory_lines').delete().in('actor_id', [actors.wren, actors.ash]);
  for (const who of ['wren', 'ash'] as const) must(await world.admin.from('purses').update({ coins: { heron: 6 } }).eq('id', purses[who]).select('id'));
});

afterAll(async () => {
  // The last test left an item there: it goes with its campaign.
  expect((await world.admin.from('campaigns').delete().eq('id', campaignId)).error).toBeNull();
  await world.admin.from('packs').delete().eq('id', packId);
  await tearDownWorld(world);
}, 60_000);

describe('1. at the same moment', () => {
  /** Runs all while another session holds these rows, until each waits. */
  const together = async <T>(held: string, all: (() => Promise<T>)[]) => {
    const names = ['leave_at_town_service', 'move_line', 'collect_left_item', 'refuse_left_item', 'undo_request'];
    const { ended } = await holdWhile(held, `count(*) filter (where s.wait_event_type = 'Lock' and (${names.map((n) => `s.query ilike '%${n}%'`).join(' or ')})) >= ${all.length}`);
    const answers = await Promise.all(all.map((one) => one()));
    await ended;
    return answers;
  };

  it('an item left and given away: one of the two has it, and it is paid for only when it was left', async () => {
    const line = await item();
    const [leaving, giving] = await together(`perform 1 from public.inventory_lines where id = '${line}' for update;`, [() => leave(world.playerA, line), () => give(world.playerA, line, 'ash')]);
    const there = must(await world.admin.from('inventory_lines').select('actor_id, left_item_id').eq('id', line).single()) as Row;
    if (leaving!.error === null) {
      expect([there, await coins('wren'), giving!.error === null && (giving!.data as unknown as unknown[]).length > 0]).toEqual([{ actor_id: null, left_item_id: leaving!.data }, { heron: 3 }, false]);
    } else {
      expect(leaving!.error.message).toBe("That item isn't there any more. You paid nothing.");
      expect([there, await coins('wren'), giving!.error]).toEqual([{ actor_id: actors.ash, left_item_id: null }, { heron: 6 }, null]);
    }
  }, 60_000);

  it('the same request twice leaves one item of a stack, and pays, once; and once more later', async () => {
    const line = await item({ name: 'Loose page', qty: 3, stack: 10 });
    const requestId = crypto.randomUUID();
    const both = await together(`perform 1 from public.purses where id = '${purses.wren}' for update;`, [() => leave(world.playerA, line, requestId)].concat(() => leave(world.playerA, line, requestId)));
    const again = await leave(world.playerA, line, requestId);
    expect([both[0]!.error, both[1]!.error, both[1]!.data, again.data]).toEqual([null, null, both[0]!.data, both[0]!.data]);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 3 }, ['Loose page ×2']]);
  }, 60_000);

  it.each([['collected', () => collect, { heron: 3 }], ['not available', () => (_who: Person, id: string, request?: string) => refuse(id, request), { heron: 6 }]] as const)('the same request twice, %s: the item is back once', async (_what, run, held) => {
    const [id] = await left();
    const requestId = crypto.randomUUID();
    const both = await together(`perform 1 from public.town_left_items where id = '${id}' for update;`, [0, 1].map(() => () => run()(world.gm, id, requestId)));
    expect([both.map((a) => a.error), both[1]!.data === both[0]!.data]).toEqual([[null, null], true]);
    expect((await run()(world.gm, id, requestId)).data).toBe(both[0]!.data);
    expect([await coins('wren'), await pack('wren')]).toEqual([held, ['Torn map ×1']]);
  }, 60_000);

  it('collected by its player and not available by the GM: one of the two, whole', async () => {
    const [id] = await left();
    await set(id, 0, '');
    const [mine, theirs] = await together(`perform 1 from public.town_left_items where id = '${id}' for update;`, [() => collect(world.playerA, id), () => refuse(id)]);
    expect([mine!.error, theirs!.error].filter((e) => e === null)).toHaveLength(1);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: mine!.error === null ? 3 : 6 }, ['Torn map ×1']]);
  }, 60_000);
});

describe('2. what others learn', () => {
  const ticks = async () => must(await world.admin.from('campaign_ticks').select('user_id, tick, place_at, rest_at').eq('campaign_id', campaignId).order('user_id')) as { user_id: string | null; tick: number; place_at: number; rest_at: number }[];
  const own = (rows: Awaited<ReturnType<typeof ticks>>, person: Person | null) => rows.find((r) => r.user_id === (person?.id ?? null))?.tick ?? 0;
  const newest = async (type: string, table: string) => String((await lines()).filter((l) => l.type === type && l.target_table === table).at(-1)!.id);
  const readsOf = async (person: Person, wrote: Row[]) => (must(await person.db.from('events').select('id').in('id', wrote.map((l) => String(l.id)))) as Row[]).length;

  it('the words alone: no count but the GM’s moves, and no line but the GM’s is written', async () => {
    const [id] = await left();
    await set(id, 3, '');
    const known = (await lines()).length;
    for (const act of [() => set(id, 3, WORDS), () => set(id, 3, 'Another road.'), async () => undo(world.gm, await newest('service.setReady', 'town_left_answers')), () => set(id, 3, '')]) {
      const before = await ticks();
      expect((await act()).error).toBeNull();
      const after = await ticks();
      expect(after.filter((r) => r.user_id !== world.gm.id)).toEqual(before.filter((r) => r.user_id !== world.gm.id));
      expect(own(after, world.gm)).toBeGreaterThan(own(before, world.gm));
    }
    const wrote = (await lines()).slice(known);
    expect([wrote.length, new Set(wrote.map((l) => `${String(l.target_table)}, ${String(l.audience)}`))]).toEqual([4, new Set(['town_left_answers, gm'])]);
    expect([await readsOf(world.playerA, wrote), await readsOf(world.playerB, wrote), await readsOf(world.gm, wrote)]).toEqual([0, 0, 4]);
  }, 30_000);

  it.each(['the player', 'the GM'] as const)('all else, by %s, and each Undo: the campaign hears of the clock alone, its owner’s devices read again, and every line is the owner’s', async (who) => {
    const person = who === 'the GM' ? world.gm : world.playerA;
    const line = await item({ name: 'Loose page', qty: 2, stack: 10 });
    const known = (await lines()).length;
    let id = '';
    const steps: (() => Promise<{ error: unknown }>)[] = [
      async () => {
        const done = await leave(person, line);
        id = done.data ?? '';
        return done;
      },
      () => set(id, 0, ''),
      () => collect(person, id),
      async () => undo(person, await newest('service.collect', 'town_left_items')),
      () => refuse(id),
      async () => undo(world.gm, await newest('service.notAvailable', 'town_left_items')),
      async () => undo(world.gm, await newest('service.setReady', 'town_left_items')),
      async () => undo(person, await newest('service.leaveItem', 'town_left_items')),
    ];
    for (const [at, step] of steps.entries()) {
      const before = await ticks();
      expect((await step()).error, `step ${at}`).toBeNull();
      const after = await ticks();
      const whole = (rows: typeof before) => rows.filter((r) => r.user_id === null).map((r) => [r.place_at, r.rest_at]);
      expect([whole(after), own(after, world.playerB)], `step ${at}`).toEqual([whole(before), own(before, world.playerB)]);
      expect(own(after, world.playerA), `step ${at}`).toBeGreaterThan(own(before, world.playerA));
    }
    const wrote = (await lines()).slice(known);
    expect(wrote.filter((l) => l.audience !== 'owner' || l.owner_user_id !== world.playerA.id)).toEqual([]);
    expect([await readsOf(world.playerA, wrote), await readsOf(world.gm, wrote), await readsOf(world.playerB, wrote)]).toEqual([wrote.length, wrote.length, 0]);
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 6 }, ['Loose page ×2']]);
  }, 60_000);
});

describe('3. the line at a service', () => {
  it('nobody reads it in its table, and no write reaches it', async () => {
    const [id, line] = await left({ charges_left: 2, item_data: { charges: '2' } });
    const stands = async () => JSON.stringify((must(await world.admin.from('inventory_lines').select('*').eq('id', line).single())) as Row);
    const before = await stands();
    for (const person of [world.playerA, world.playerB, world.gm]) {
      expect((await person.db.from('inventory_lines').select('id').eq('id', line)).data).toEqual([]);
      const db = tagged(person, 'inventory.setQty', crypto.randomUUID());
      for (const change of [{ qty: 4 }, { actor_id: actors.ash }, { left_item_id: null, actor_id: actors.wren }, { name: 'Words' }, { equipped: true }]) await db.from('inventory_lines').update(change).eq('id', line).select('id');
      await db.from('inventory_lines').delete().eq('id', line);
      expect((await db.from('inventory_lines').insert({ campaign_id: campaignId, left_item_id: id, name: 'Loose page', category: 'gear', stack: 1, qty: 1 }).select('id')).error).not.toBeNull();
    }
    // The secret key itself is past every access rule: what stands then is the guard.
    for (const change of [{ qty: 4 }, { left_item_id: null, actor_id: actors.wren }, { name: 'Words' }, { charges_left: 1 }]) expect((await world.admin.from('inventory_lines').update(change).eq('id', line).select('id')).error?.message, JSON.stringify(change)).toBe("That item isn't there any more.");
    expect((await world.admin.from('inventory_lines').delete().eq('id', line)).error?.message).toBe("That item isn't there any more.");
    expect(await stands()).toBe(before);
  });

  it('each function of the database that takes a line of a pack refuses it, or does nothing', async () => {
    const [, line] = await left({ category: 'trinket' });
    const stands = async () => JSON.stringify((must(await world.admin.from('inventory_lines').select('*').eq('id', line).single())) as Row);
    const before = await stands();
    const all = (await lines()).length;
    const actor = actors.wren;
    const calls: [string, Row][] = [
      ['move_line', { line, how_many: 1, whole: true, to_actor: actors.ash, to_location: null, to_container: null }],
      ['move_into_stack', { line, how_many: 1, to_actor: actors.ash, to_location: null, to_container: null }],
      ['split_inventory_line', { line, how_many: 1 }],
      ['mark_condition', { line, how_many: 1, custom_name: 'Damp', custom_words: '' }],
      ['end_condition', { line, condition_id: 'damp' }],
      ['tell_item', { line, facts: ['name'] }],
      ['untell_item', { line, facts: ['name'] }],
      ['edit_item_look', { line, appears_as: 'Old skin', noticed: '' }],
      ['decline_item', { line }],
      ['light_light', { actor, line, light_type: 'reed', light_name: 'Reed', burn_seconds: 600, warn_seconds: 60, consumed: false, fuel_item: '' }],
      ['refill_and_light', { actor, line, light_type: 'reed', light_name: 'Reed', burn_seconds: 600, warn_seconds: 60, fuel_item: 'oil' }],
      ['add_camp_fuel', { actor, camp: crypto.randomUUID(), line, qty: 1, seconds_each: 60 }],
      ['eat_at_camp', { actor, camp: crypto.randomUUID(), from_pot: false, line }],
      ['copy_spell', { actor, book: crypto.randomUUID(), line, spell: 'hush', copied: true }],
      ['name_item_truth', { piece: crypto.randomUUID(), lines: [line] }],
      ['show_item_truth', { piece: crypto.randomUUID(), lines: [line], visit: crypto.randomUUID() }],
      ['show_magic_row', { campaign: campaignId, magic_row: 'row', show_it: true, the_line: line }],
      ['item_table', { the_line: line }],
    ];
    for (const [name, args] of calls) {
      for (const person of [world.playerA, world.gm]) {
        const { data, error } = await rpc(person, 'inventory.move', name, args);
        if (error === null) expect([null, []], `${name} did something`).toContainEqual(data);
      }
    }
    expect([await stands(), (await lines()).length]).toEqual([before, all]);
  }, 30_000);

  it('it goes with its owner (and with its campaign: afterAll)',async () => {
    const pc = { campaign_id: campaignId, kind: 'pc', name: 'Moss', owner_type: 'user', owner_user_id: world.playerA.id, approval: 'approved', status: 'active' };
    const moss = must(await world.admin.from('actors').insert(pc).select('id').single()).id as string;
    const settled = must(await world.admin.from('character_settlements').select('place_id, expedition_id').eq('actor_id', actors.wren).limit(1).single()) as Row;
    must(await world.admin.from('character_settlements').insert({ campaign_id: campaignId, actor_id: moss, ...settled, spot: HALL, arrived_seconds: 0 }).select('id'));
    must(await world.admin.from('purses').update({ coins: { heron: 6 } }).eq('actor_id', moss).select('id'));
    const line = await item({ actor_id: moss });
    const done = await rpc(world.playerA, 'service.leaveItem', 'leave_at_town_service', { campaign: campaignId, actor: moss, entry_key: HALL, ref: 'service:clerk:mend', line, seen_price: { heron: 3 } });
    expect(done.error).toBeNull();
    expect((await world.admin.from('actors').delete().eq('id', moss)).error).toBeNull();
    expect((await world.admin.from('inventory_lines').select('id').eq('id', line)).data).toEqual([]);
    expect((await world.admin.from('town_left_items').select('id').eq('id', done.data!)).data).toEqual([]);
  });
});

describe('4. rights', () => {
  it('nobody reads or writes the tables, only the signed in call the commands and the reads, and a request without its own mark does nothing', async () => {
    const [id] = await left();
    await set(id, 2, WORDS);
    for (const person of [world.playerA, world.gm]) {
      for (const table of ['town_left_items', 'town_left_answers'] as const) {
        const { data, error } = await person.db.from(table).select('*');
        expect([data, error?.code], table).toEqual([null, '42501']);
        expect((await person.db.from(table).delete().eq('id', id)).error?.code, table).toBe('42501');
      }
    }
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, r.role from pg_proc p cross join (values ('anon'), ('authenticated')) r(role)
         where p.proname in ('guard_left_line', 'left_ready_at', 'left_item_told', 'left_item_for', 'left_item_said', 'write_left_answer', 'give_left_item_back', 'at_left_item', 'leave_at_town_service', 'set_left_item',
           'refuse_left_item', 'collect_left_item', 'left_items_for_players', 'left_items_for_gm', 'left_item_answers', 'is_left_item_line', 'undo_left_item', 'log_audience_town_left_items',
           'log_audience_town_left_answers', 'service_row_for') and has_function_privilege(r.role, p.oid, 'execute') order by 1, 2`,
      ),
    ) as Row[];
    // The two that public.undo_request itself calls, as the one who asks: each checks who that is.
    expect(may.map((f) => `${String(f.name)}, ${String(f.role)}`)).toEqual(['collect_left_item', 'is_left_item_line', 'leave_at_town_service', 'left_item_answers', 'left_items_for_gm', 'left_items_for_players', 'refuse_left_item', 'set_left_item', 'undo_left_item'].map((name) => `${name}, authenticated`));
    const line = await item();
    expect((await world.playerA.db.rpc('leave_at_town_service', { campaign: campaignId, actor: actors.wren, entry_key: HALL, ref: 'service:clerk:mend', line, seen_price: { heron: 3 } })).error).not.toBeNull();
    for (const run of [() => world.gm.db.rpc('set_left_item', { item: id, days: 5, answer: '' }), () => world.gm.db.rpc('refuse_left_item', { item: id }), () => world.gm.db.rpc('collect_left_item', { item: id })]) expect((await run()).error).not.toBeNull();
    expect([await coins('wren'), await pack('wren')]).toEqual([{ heron: 3 }, ['Torn map ×1']]);
    expect(must(await world.admin.from('town_left_items').select('ready_days, ended_by').eq('id', id).single())).toEqual({ ready_days: 2, ended_by: null });
    for (const person of [world.playerB, world.outsider]) {
      expect((await person.db.rpc('left_items_for_players', { campaign: campaignId, who: actors.wren })).data).toBeNull();
      expect((await person.db.rpc('left_items_for_gm', { campaign: campaignId })).data).toBeNull();
      expect((await person.db.rpc('left_item_answers', { campaign: campaignId })).data).toEqual([]);
    }
  });
});
