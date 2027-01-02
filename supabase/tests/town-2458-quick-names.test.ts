// The names of a large town, read faster (#2458; migration 20270102001760_town_2458_quick_names.sql). The function that names
// one place was written again, and what it answers did not change. Which names a player may read, and when, is in the
// shared scenarios (townNames.scenario.ts, townNamesRules.scenario.ts, townRead.scenario.ts). TEST project or a local
// database only. Every name is invented.
//
// Purposes, one sentence each:
//   1. On the same rows the function of before and the one of now give the same names and numbers, to the GM and to each
//      player, for every kind of place: named, shut, renamed, with a replaced id, in doubt, typed, and with no name for players.
//   2. In one database session, a name that the GM shut, or changed, does not come back from a plan that the session kept.
//   3. Whether an option is in play (private.spec_in_play) has the answer of before, for every way to write and to settle it.
//   4. The two functions keep their plans (plpgsql) and their marks, and nobody signed in can run them.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../../src/core/supabase.ts';
import { updatePack } from '../../src/modules/library/library.ts';
import type { Who } from '../../src/testing/permissionCases.ts';
import { heron, heronPack } from '../../src/testing/scenarios/heron.ts';
import { sceneBuilder, type Row, type SceneWriter } from '../../src/testing/scenarios/sceneBuilder.ts';
import { scenarioContext, type ScenarioContext } from '../../src/testing/scenarios/scenario.ts';
import { CELLAR, CHAPEL, DEN, HEALER, inMarket, inTheMarket, LOFT, type Market, NUMBERS, SERVICES, SMITHY, TOWN } from '../../src/testing/scenarios/stiltMarket.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { BUCKET, buildWorld, must, tearDownWorld, type World } from './world.ts';

let world: World;
let ctx: ScenarioContext;
const person = (who: Who) => ({ gm: world.gm, playerA: world.playerA, playerB: world.playerB, outsider: world.outsider, newcomer: world.newcomer })[who];

beforeAll(async () => {
  world = await buildWorld();
  const userId = (who: Who) => person(who).id;
  const writer: SceneWriter = {
    insert: async (table, rows) => must(await world.admin.from(table).insert(rows).select()) as Row[],
    storeFile: async (path, bytes) => void must(await world.admin.storage.from(BUCKET).upload(path, bytes)),
  };
  ctx = scenarioContext({
    side: 'database',
    userId,
    signIn: (who) => person(who).db as unknown as Db,
    stored: async (table, match) => must(await world.admin.from(table).select('*').match(match)) as Row[],
    build: sceneBuilder(writer, userId),
  });
}, 120_000);

afterAll(async () => {
  await tearDownWorld(world);
}, 60_000);

const MADE_IN = Object.values(import.meta.glob<string>(['../migrations/20270102001710_town_2243_names.sql', '../migrations/20261226021631_ways_2086_switched_off.sql'], { query: '?raw', import: 'default', eager: true }));
/** A function of before, word for word: its text in the migration that made it, which nobody edits any more. */
const before = (name: string): string => {
  const text = MADE_IN.find((t) => t.includes(`create function private.${name}(`))!;
  const from = text.indexOf(`create function private.${name}(`);
  return text.slice(from, text.indexOf('\n$$;', from) + 4).replace('create function', 'create or replace function');
};
const BEFORE = before('town_place_name');
const SPEC_BEFORE = before('spec_in_play');

/** Runs statements in one database session and gives back what they put in `said`. All they did is undone: it comes back in an error's words. */
function inOneSession<T>(statements: string): T {
  try {
    runSql(sqlTarget(), `do $outer$ declare said jsonb := '{}'; begin ${statements} raise exception 'SAID%SAID', encode(convert_to(said::text, 'UTF8'), 'hex'); end $outer$`);
  } catch (error) {
    const hex = /SAID([0-9a-f]+)SAID/.exec(String(error))?.[1];
    if (!hex) throw error;
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(hex.match(/../g)!, (byte) => parseInt(byte, 16)))) as T;
  }
  throw new Error('The session said nothing.');
}

const as = (who: Who) => `perform set_config('request.jwt.claims', '${JSON.stringify({ sub: person(who).id, role: 'authenticated' })}', true), set_config('request.jwt.claim.sub', '${person(who).id}', true);`;
const RENAMED = 'The Tarred Rope Walk';
const PLAYERS_NAME = 'The house with jars';

/** A town with each kind of place, after an Update of its pack that replaced some ids. */
async function everyKind(): Promise<Market> {
  const extra: Row[] = [
    { id: 'rope-walk', name: 'The Rope Walk', key: '781' },
    { id: 'salt-stair', name: 'The Salt Stair', key: '782' },
    { id: 'eel-pond', name: 'The Eel Pond', key: '783' },
  ].map((l) => ({ ...l, type: 'location', parentId: 'market' }));
  const locations = [...inMarket().map((l) => (l.id === 'lamp-chapel' ? { ...l, playerView: { name: 'A chapel with a lamp' } } : l)), ...extra];
  const shown = (name: string, kind = 'other', open = true) => ({ name, kind, shown: open, open: true });
  const row = {
    key_shown: true,
    town: {
      [SMITHY.key]: shown(SMITHY.name, 'shop'), [HEALER.key]: shown(HEALER.name), [CHAPEL.key]: shown(CHAPEL.name), [DEN.key]: shown(DEN.name),
      [LOFT.key]: shown(LOFT.name, 'shop', false), [CELLAR.key]: shown(CELLAR.name, 'shop', false),
      'place:rope-walk': shown('The Rope Walk'), 'place:salt-stair': shown('The Salt Stair'), 'place:east-pond': shown('The East Pond'),
      'place:no-such': shown('Nowhere'), 'own:tide-bell': shown('The Tide Bell', 'shop'),
    },
  };
  const m = await inTheMarket(ctx, { locations, services: SERVICES, row });
  const inTown = (id: string, name: string, values: Row = {}) => m.h.place('hut', { name, pack_entry_id: id, pack_parent_id: 'market', pack_key: '799', ...values });
  await inTown('leech-house', HEALER.name, { pack_key: NUMBERS.healer, players_name: PLAYERS_NAME });
  await inTown('reed-smithy', SMITHY.name, { pack_key: NUMBERS.smithy, players_name: ' ' });
  // One place of the pack with two rows: the one outside the town, under the older id, has the name for players.
  await inTown('rope-walk', 'The Rope Walk', { pack_parent_id: 'gate', players_name: RENAMED });
  await inTown('eel-pond', 'The Eel Pond', { players_name: 'The pond nobody fishes' });
  const then = locations.flatMap((l): Row[] => {
    if (l.id === 'rope-walk') return [{ ...l, id: 'tar-walk', replaces: ['rope-walk'] }];
    if (l.id === 'salt-stair') return [{ ...l, id: 'salt-steps', replaces: ['salt-stair'], gmOnly: ['replaces'] }];
    if (l.id === 'eel-pond') return [{ ...l, id: 'east-pond', name: 'The East Pond', replaces: ['eel-pond'] }, { ...l, id: 'west-pond', name: 'The West Pond', replaces: ['eel-pond'] }];
    return [l];
  });
  const town = { id: 'stilt-town', name: TOWN, type: 'location', settlement: { size: 'Village' }, replaces: ['market'] };
  const pack = heronPack([...heron(), town, ...then.map((l) => ({ ...l, parentId: l.id === 'salt-steps' ? 'market' : 'stilt-town' }))], {
    rulesSets: [{ id: 'fen-rules', name: 'Fen rules', settlement: { services: SERVICES } }],
  });
  await ctx.as('gm', updatePack, { packId: m.h.packId, ownerUserId: ctx.who('gm').userId, pack });
  await inTown('tar-walk', 'The Rope Walk', { pack_parent_id: 'stilt-town' });
  return m;
}

const ENTRIES = ['reed-smithy', 'leech-house', 'lamp-chapel', 'tar-cellar', 'owl-den', 'net-loft', 'rope-walk', 'tar-walk', 'salt-stair', 'salt-steps', 'eel-pond', 'east-pond', 'west-pond', 'market', 'stilt-town', 'gate', 'hut', 'no-such'];

type Named = { entry_key: string; name: string; map_number: string | null };
interface Answers {
  readers: Record<string, Named[]>;
  each: { town: string; entry: string; listed: string | null; name: string; map_number: string | null }[];
}

describe('the names of a town, faster (#2458)', () => {
  // Purpose 1. `each` asks for every place of the pack, with the town under its older id, its present id, and with no pack.
  it('the function of before and the one of now give the same answers on the same rows, for the GM and each player', async () => {
    const m = await everyKind();
    const campaign = m.h.campaign.id;
    const answers = (key: string) => `
      said := jsonb_set(said, '{${key}}', '{"readers": {}}');
      ${(['playerA', 'playerB', 'outsider', 'gm'] as Who[]).map((who) => `${as(who)} said := jsonb_set(said, '{${key},readers,${who}}', coalesce((select jsonb_agg(to_jsonb(n) order by to_jsonb(n)::text) from public.town_names_for_players('${campaign}'${who === 'gm' ? `, '${person('playerA').id}'` : ''}) n), '[]'));`).join('\n')}
      said := jsonb_set(said, '{${key},readers,everyone}', (select jsonb_agg(to_jsonb(n) order by to_jsonb(n)::text) from public.places t, private.town_names(t) n where t.id = '${m.market.id}'));
      said := jsonb_set(said, '{${key},each}', (
        select jsonb_agg(jsonb_build_object('town', i.id, 'entry', e.id, 'listed', l.words, 'name', n.name, 'map_number', n.map_number) order by i.id, e.id, l.words)
        from public.places t
        cross join (values ('market'), ('stilt-town'), ('hut'), (null)) i(id)
        cross join unnest(array['${ENTRIES.join("','")}', null]) e(id)
        cross join (values ('As listed'), (null)) l(words)
        cross join lateral private.town_place_name(jsonb_populate_record(t, jsonb_build_object('pack_entry_id', i.id, 'pack_id', case when i.id is not null then t.pack_id end)), e.id, l.words) n
        where t.id = '${m.market.id}'
      ));`;
    const { now, old } = inOneSession<{ now: Answers; old: Answers }>(`${answers('now')} execute $fn$${BEFORE}$fn$; execute $fn$${SPEC_BEFORE}$fn$; ${answers('old')}`);

    expect(now.readers).toEqual(old.readers);
    expect(now.each).toEqual(old.each);
    // The rows hold each kind, so the two did not agree on nothing.
    const names = now.readers.playerA!.map((n) => n.name);
    expect(names).toEqual(expect.arrayContaining([SMITHY.name, PLAYERS_NAME, 'A chapel with a lamp', DEN.name, 'The Tide Bell', RENAMED, 'The Salt Stair']));
    for (const hidden of [CELLAR.name, HEALER.name, CHAPEL.name, 'The East Pond', 'The West Pond', 'The pond nobody fishes', 'Nowhere']) expect(names, hidden).not.toContain(hidden);
    expect(now.readers.playerB).toEqual(now.readers.playerA);
    expect(now.readers.gm).toEqual(now.readers.playerA);
    expect(now.readers.outsider).toEqual([]);
    expect(new Set(now.each.map((n) => n.town)).size).toBe(3);
    expect(now.each.filter((n) => n.map_number !== null).length).toBeGreaterThan(5);
  });

  // Purpose 2. One session asks, the GM shuts one name and changes another, and the same session asks again.
  it('a name that the GM shut or changed does not come back in the same database session', async () => {
    const m = await inTheMarket(ctx);
    const smithy = await m.h.place('hut', { name: SMITHY.name, pack_entry_id: 'reed-smithy', pack_parent_id: 'market', pack_key: NUMBERS.smithy, players_name: 'The first name' });
    const list = (open: boolean) => JSON.stringify({ [SMITHY.key]: { name: SMITHY.name, kind: 'shop', shown: true, open: true }, [LOFT.key]: { name: LOFT.name, kind: 'shop', shown: open, open: true } });
    must(await world.admin.from('places').update({ town: JSON.parse(list(true)) as Row }).eq('id', m.market.id).select('id'));
    const ask = (key: string) => `${as('playerA')} for i in 1..8 loop said := jsonb_set(said, '{${key}}', (select jsonb_agg(n.name order by n.name) from public.town_names_for_players('${m.h.campaign.id}') n)); end loop;`;
    const change = `${as('gm')}
      update public.places set town = '${list(false)}' where id = '${m.market.id}';
      update public.places set players_name = 'The second name' where id = '${smithy.id}';`;
    const { first, then } = inOneSession<{ first: string[]; then: string[] }>(`${ask('first')} ${change} ${ask('then')}`);
    expect(new Set(first)).toEqual(new Set(['The first name', LOFT.name]));
    expect(then).toEqual(['The second name']);
  });

  // Purpose 3. Each way to write an option, with each way that it may be settled, for an entry and for a patch, sure and in doubt.
  it('whether an option is in play has the answer of before, for every way to write it and to settle it', () => {
    const specs = ['', ' ', ',', 'fog', 'fog=on', ' fog = on ', 'fog:on', 'fog=thick', 'fog=thick,tide=high', 'tide', 'tide=low,', 'fen:fog=thick', ' fen : fog = on ', ':fog=on', 'fen:=on', '=on', 'fog=', 'a=b=c', 'fen:fog=a:b', 'none=on'];
    const settled = ['{}', '{"fog": ["on"]}', '{"fog": ["on", "thick"], "tide": ["high"]}', '{"fog": ["thick"], "fen:fog": ["on"], "tide": ["low", "high"]}', '{"fog": [""], "tide": [], "a": ["b=c"]}', '{"fog": [], "fen:fog": ["thick", "on"], "": ["on"]}'];
    const all = (list: string[]) => `array['${list.join("','")}', null]`;
    const grid = `(select jsonb_agg(jsonb_build_array(s.v, w.v, p.v, d.v, private.spec_in_play(s.v::jsonb, w.v, p.v, d.v)) order by s.at, w.at, p.v, d.v)
      from unnest(${all(settled)}) with ordinality s(v, at), unnest(${all(specs)}) with ordinality w(v, at), (values (true), (false), (null)) p(v), (values (true), (false), (null)) d(v))`;
    const { now, old } = inOneSession<{ now: unknown[][]; old: unknown[][] }>(`said := jsonb_build_object('now', ${grid}); execute $fn$${SPEC_BEFORE}$fn$; said := said || jsonb_build_object('old', ${grid});`);
    expect(now).toHaveLength((settled.length + 1) * (specs.length + 1) * 9);
    expect(now).toEqual(old);
    expect(new Set(now.map((row) => row[4]))).toEqual(new Set([true, false, null]));
  });

  // Purpose 4. Written in SQL again they would be slow, and no other test would fail.
  it('both keep their plans, their owner’s rights, their marks and an empty search_path, and nobody signed in runs them', () => {
    const found = JSON.parse(
      runSql(
        sqlTarget(),
        `select p.proname as name, l.lanname as language, p.prosrc like '%#variable_conflict use_column%' as column_first, p.prosecdef as definer, p.provolatile::text as volatile, p.proconfig::text as config, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as signed_in from pg_proc p join pg_language l on l.oid = p.prolang where p.oid in ('private.town_place_name(public.places, text, text)'::regprocedure, 'private.spec_in_play(jsonb, text, boolean, boolean)'::regprocedure) order by 1`,
      ),
    ) as Row[];
    const marks = { language: 'plpgsql', column_first: true, definer: true, anon: false, signed_in: false };
    expect(found).toEqual([
      { name: 'spec_in_play', volatile: 'i', config: '{"search_path=\\"\\""}', ...marks },
      { name: 'town_place_name', volatile: 's', config: '{"search_path=\\"\\"",plan_cache_mode=force_generic_plan}', ...marks },
    ]);
  });
});
