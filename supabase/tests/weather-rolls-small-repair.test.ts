// The weather rolls stored before the small repair (hard rule 5; 20270102001550_weather_rolls_older_rows.sql). New rolls:
// src/testing/scenarios/weatherTables.scenario.ts. It turns the triggers of two tables off for a moment, to store rows as
// they were before the repair (as fix-1594-clean-stored-text.test.ts does). Every name is invented.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { tagged } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const [clean = ''] = Object.values(import.meta.glob<string>('../migrations/*_weather_rolls_older_rows.sql', { query: '?raw', import: 'default', eager: true }));

let world: World;
let pack = '';
beforeAll(async () => {
  world = await buildWorld();
}, 120_000);
afterAll(async () => {
  if (pack) await world.admin.from('packs').delete().eq('id', pack);
  await tearDownWorld(world);
}, 60_000);

const sql = (text: string) => runSql(sqlTarget(), text);

// Purpose: the second step gives every older roll and both sides of its log lines '-' for a table that players' rules do not
// name, a gone pack's too, and changes nothing else; the devices read again; a second run changes nothing; the guards of
// both tables are on again after it.
it("older rolls and their log lines lose the id of a table that players can't read, and nothing else moves", async () => {
  const { admin, gm, playerA } = world;
  const campaign = must(await admin.from('campaigns').insert({ name: 'The Barrow Road', created_by: gm.id }).select('id').single()).id as string;
  must(await admin.from('members').insert([{ campaign_id: campaign, user_id: gm.id, base_role: 'gm' }, { campaign_id: campaign, user_id: playerA.id, base_role: 'player' }]).select('user_id'));
  pack = must(await admin.from('packs').insert({ owner_user_id: gm.id, name: 'Barrow skies' }).select('id').single()).id as string;
  must(await admin.from('campaign_packs').insert({ campaign_id: campaign, pack_id: pack, option_choices: {}, priority: 1 }).select('id'));
  const table = (id: string) => ({ pack_id: pack, kind: 'table', pack_entry_id: id, name: id, data: { id, name: id, die: 'd12', rows: [{ min: 1, max: 12, result: 'Black rain' }] } });
  must(
    await admin
      .from('library_entries')
      .insert([
        { pack_id: pack, kind: 'rulesSet', pack_entry_id: 'reed-rules', name: 'Reed rules', data: { id: 'reed-rules', name: 'Reed rules', weather: { tables: { any: 'reed-sky' } } } },
        { pack_id: pack, kind: 'rulesSet', pack_entry_id: 'barrow-rules', name: 'Barrow rules', data: { id: 'barrow-rules', name: 'Barrow rules', gmOnly: ['weather'], weather: { tables: { winter: 'barrow-sky' } } } },
        table('reed-sky'),
        table('barrow-sky'),
      ])
      .select('id'),
  );
  const trip = must(await admin.from('expeditions').insert({ campaign_id: campaign, mode: 'wilderness' }).select('id').single()).id as string;
  const enter = async (period: number, tableId: string) =>
    must(await tagged(gm, 'weather.enter', crypto.randomUUID()).rpc('enter_weather', { campaign, expedition: trip, period, starts_at: period * 86400, table_id: tableId, roll: '3' })) as unknown as { id: string; table_id: string };
  const made = [await enter(0, 'barrow-sky'), await enter(1, 'reed-sky'), await enter(2, 'reed-sky')];
  expect(made.map((w) => w.table_id)).toEqual(['-', 'reed-sky', 'reed-sky']);
  const [kept, gone] = made.map((w) => w.id);
  sql(`do $old$ begin
    alter table public.weather_rolls disable trigger user;
    alter table public.events disable trigger user;
    update public.weather_rolls set table_id = case id when '${kept}' then 'barrow-sky' else 'gone-sky' end where id in ('${kept}', '${gone}');
    update public.events set after = after || '{"table_id": "barrow-sky"}' where target_id = '${kept}';
    update public.events set after = after || '{"table_id": "gone-sky"}', before = '{"table_id": "reed-sky"}' where target_id = '${gone}';
    set constraints all immediate;
    alter table public.events enable trigger user;
    alter table public.weather_rolls enable trigger user;
  end $old$`);
  const stored = async () => ({
    rolls: must(await admin.from('weather_rolls').select('*').eq('campaign_id', campaign).order('period')) as { table_id: string }[],
    lines: must(await admin.from('events').select('*').eq('campaign_id', campaign).order('seq')) as { target_id: string; before: unknown }[],
  });
  const tick = async () => must(await admin.from('campaign_ticks').select('tick').eq('campaign_id', campaign).is('user_id', null).single()).tick as number;
  const before = await stored();
  const ticked = await tick();
  expect(JSON.stringify(before.lines)).toMatch(/barrow-sky.*gone-sky/);

  sql(clean);
  const after = await stored();
  expect(after.rolls.map((w) => w.table_id)).toEqual(['-', '-', 'reed-sky']);
  expect(after.lines.find((e) => e.target_id === gone)!.before).toEqual({ table_id: 'reed-sky' });
  expect(JSON.stringify(after)).toBe(JSON.stringify(before).replace(/barrow-sky|gone-sky/g, '-'));
  expect(await tick()).toBe(ticked + 1);

  sql(clean);
  expect(await stored()).toEqual(after);
  expect(await tick()).toBe(ticked + 1);
  expect((await enter(3, 'barrow-sky')).table_id).toBe('-');
  expect((await stored()).lines).toHaveLength(after.lines.length + 1);
}, 120_000);
