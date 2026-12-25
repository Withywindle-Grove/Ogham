// The speed repair of a player's rules read (migration 20261226021528_rules_read_lists_once.sql): the categories that start
// unidentified are worked out once for each campaign that holds a pack, not once for each rule change. Nobody may read a
// row more or less for it. The functions before it and the ones in it run on the same data, in one transaction that is
// taken back at the end; both are read from their migration files, so a later rewrite does not change what is compared.
// CI's local database, or the TEST project; invented content. The test ends with the first migration that changes who may
// read a rule change, or that drops a function the old ones call: delete it then.
//
// Purposes, one sentence each:
//   1. In every state of the campaigns (choices that differ, an item told, told in one campaign only, told and taken back,
//      a category marked by another pack, one rule change for many campaigns) the GM, each player and an outsider read the
//      same rows of the rules, the library (whole, by pack, by page, and straight from its table) and the exceptions as
//      before.
//   2. A rule change whose campaign has no list, an empty answer or something that is no list, is answered as before: a
//      missing list never opens it.
//   3. The states do tell the cases apart: some rule changes are open and some closed, and a list that wrongly says
//      "nothing is hidden" would open more.
//   4. Only the database's own functions may hand over lists.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, tearDownWorld, type World } from './world.ts';

const MIGRATIONS = import.meta.glob<string>(
  [
    '../migrations/20261212234500_kpg_old_id_whole_entry.sql',
    '../migrations/20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql',
    '../migrations/20261222121000_fix_1584_log_follows_mask.sql',
    '../migrations/20261226021528_rules_read_lists_once.sql',
  ],
  { query: '?raw', import: 'default', eager: true },
);
/** Every function of that name a migration writes, each as `create or replace`. */
function written(file: string, name: string): string[] {
  const text = Object.entries(MIGRATIONS).find(([path]) => path.includes(`/${file}_`))?.[1] ?? '';
  const all = [...text.matchAll(/^create (?:or replace )?function (\S+?)\([\s\S]*?^\$\$;/gm)]
    .filter((m) => m[1] === name)
    .map((m) => m[0].replace(/^create function/, 'create or replace function'));
  if (all.length === 0) throw new Error(`${file} does not write ${name}.`);
  return all;
}
const NEW = '20261226021528';
const OLD = {
  'private.patch_hides_target_field': '20261212234500',
  'private.patch_open_in': '20261222121000',
  'private.library_read': '20261219220000',
};
const install = (side: 'before' | 'after') =>
  Object.entries(OLD)
    .flatMap(([name, file]) => written(side === 'before' ? file : NEW, name))
    .map((text) => `execute $fn$${text}$fn$;`)
    .join('\n');
const json = (value: unknown) => `$json$${JSON.stringify(value)}$json$::jsonb`;

type Data = Record<string, unknown>;
const entry = (kind: string, id: string, data: Data = {}) => ({ kind, pack_entry_id: id, name: `Fen ${id}`, data: { id, name: `Fen ${id}`, ...data } });

// Items: hidden by their category (rod, far-rod), by a curse, by their own mark, plain, and one no player knows.
const FEN_ITEMS = [
  entry('item', 'rod', { category: 'magic-bog', description: 'A grey rod', replaces: ['old-rod'] }),
  entry('item', 'wand', { category: 'magic-bog', startsUnidentified: false }),
  entry('item', 'ring', { category: 'gear', cursed: true }),
  entry('item', 'boat', { category: 'gear', startsUnidentified: true }),
  entry('item', 'rope', { category: 'gear', weightCoin: 5 }),
  entry('item', 'lamp', { category: 'gear', notes: 'Wet oil', gmOnly: ['notes'] }),
  entry('item', 'charm', { category: 'gear', forSale: false }),
];
const FAR_ITEMS = [entry('item', 'far-rod', { category: 'magic-bog' }), entry('item', 'far-rope', { category: 'gear' })];
// A part its face shows, and one it hides.
const CHANGES: Record<string, Data> = { shown: { weightCoin: 3 }, hidden: { description: 'It hums' } };
const patchesOn = (pack: string, ids: string[], categories: string[]) =>
  Object.entries(CHANGES).flatMap(([what, change]) => [
    ...ids.map((id) => entry('patch', `${pack}-${id}-${what}`, { match: { kind: 'item', ids: [id] }, change })),
    ...categories.map((category) => entry('patch', `${pack}-all-${category}-${what}`, { match: { kind: 'item', category }, change })),
  ]);
const IDS = ['rod', 'old-rod', 'wand', 'ring', 'boat', 'rope', 'charm', 'far-rod', 'no-such-reed'];
const FEN = [
  entry('option', 'dim', { default: 'off', choices: [{ id: 'on' }, { id: 'off' }] }),
  entry('rulesSet', 'fen-rules', {
    itemCategories: [{ id: 'magic-bog', name: 'Bog magic' }, { id: 'gear', name: 'Gear' }],
    byOption: { 'dim=on': { itemCategories: [{ id: 'magic-bog', name: 'Bog magic', unidentified: true }, { id: 'gear', name: 'Gear' }] } },
  }),
  entry('condition', 'soaked'),
  ...FEN_ITEMS,
  ...patchesOn('fen', IDS, ['magic-bog', 'gear']),
  entry('patch', 'fen-soaked', { match: { kind: 'condition', ids: ['soaked'] }, change: { icon: 'o' } }),
];
// No rules set here: the campaign that holds only this pack has none.
const FAR = [...FAR_ITEMS, ...patchesOn('far', ['rod', 'far-rod', 'far-rope'], [])];
const EXCEPTIONS = Object.fromEntries(FEN.filter((e) => e.kind === 'patch' || e.kind === 'item').map((e) => [`${e.kind}:${e.pack_entry_id}`, e.name]));

/** The states, each made from the one before it. */
const STATES: { is: string; sql: string }[] = [
  { is: 'the choice differs: hidden in the first campaign, plain in the others', sql: '' },
  { is: 'an item told in the first', sql: `perform pg_temp.tell(gm, line_one, 'tell');` },
  { is: 'hidden in the second too, told in the first only', sql: `perform pg_temp.dim(two, fen, 'on');` },
  { is: 'told in both', sql: `perform pg_temp.tell(gm, line_two, 'tell');` },
  { is: 'taken back in the first', sql: `perform pg_temp.tell(gm, line_one, 'untell');` },
  { is: 'plain in every campaign', sql: `perform pg_temp.dim(one, fen, 'off'); perform pg_temp.dim(two, fen, 'off');` },
  { is: 'hidden only in a campaign with no player', sql: `perform pg_temp.dim(lone, fen, 'on');` },
  {
    is: 'another pack marks a category in one campaign',
    sql: `perform pg_temp.dim(lone, fen, 'off');
      insert into public.library_entries (pack_id, kind, pack_entry_id, name, data) values (far, 'patch', 'far-mark', 'Fen far-mark',
        '{"id":"far-mark","name":"Fen far-mark","byOption":"dim=off","match":{"kind":"rulesSet"},"change":{"itemCategories[id=gear].unidentified":true}}');`,
  },
  {
    is: 'one rule change for four campaigns, hidden in the one listed last',
    sql: `delete from public.library_entries where pack_id in (fen, far) and kind = 'patch' and pack_entry_id <> 'fen-rod-hidden';
      perform pg_temp.dim(lone, fen, 'on');`,
  },
];

interface State {
  is: string;
  rows: number;
  /** The reads that differ, by person, campaign and read. */
  differ: string[];
  /** The ways of handing over lists that change an answer. */
  answers: string[];
  open: number;
  closed: number;
  /** How many more a list that says "nothing is hidden" would open. */
  wronglyOpen: number;
  readByPlayer: string[];
}

const PROGRAM = () => `
do $program$
declare
  gm constant uuid := '${world.gm.id}';
  a constant uuid := '${world.playerA.id}';
  people constant jsonb := '${JSON.stringify({ gm: world.gm.id, a: world.playerA.id, b: world.playerB.id, outsider: world.outsider.id })}';
  one constant uuid := '${world.campaignId}';
  two constant uuid := '${world.otherCampaignId}';
  bare uuid; lone uuid; fen uuid; far uuid;
  actor_two uuid; line_one uuid; line_two uuid;
  before jsonb; later jsonb; open_before jsonb; open_later jsonb; hides_before jsonb; hides_later jsonb;
  marks jsonb; empty_marks jsonb; handed record;
  report jsonb := '[]'; wrong jsonb;
begin
  create function pg_temp.become(person uuid) returns void language plpgsql as $f$
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', person, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end $f$;
  create function pg_temp.dim(c uuid, p uuid, choice text) returns void language sql as $f$
    update public.campaign_packs set option_choices = jsonb_build_object('dim', choice) where campaign_id = c and pack_id = p;
  $f$;
  create function pg_temp.tell(person uuid, line uuid, what text) returns void language plpgsql as $f$
  begin
    perform pg_temp.become(person);
    if what = 'tell' then perform public.tell_item(line, array['everything']); else perform public.untell_item(line, array['everything']); end if;
    perform set_config('role', 'postgres', true);
  end $f$;
  -- What each person reads of each campaign: every row, by the read it came from.
  create function pg_temp.reads(people jsonb, campaigns uuid[], fen uuid, far uuid) returns jsonb language plpgsql as $f$
  declare person record; c uuid; got jsonb := '{}'; answer jsonb; middle uuid;
  begin
    select e.id into middle from public.library_entries e where e.pack_id = fen order by e.id offset 5 limit 1;
    for person in select * from jsonb_each_text(people) loop
      foreach c in array campaigns loop
        -- An outsider reads nothing of any campaign: one is enough. Nor does anyone else read one they are not in.
        continue when c <> campaigns[1] and not exists (select 1 from public.members m where m.campaign_id = c and m.user_id = person.value::uuid);
        perform pg_temp.become(person.value::uuid);
        select jsonb_build_object(
          'rules', public.campaign_rules(c, '[]'),
          'library', (select jsonb_agg(to_jsonb(l) order by l.id) from public.campaign_library(c) l),
          'far', (select jsonb_agg(to_jsonb(l) order by l.id) from public.campaign_library(c, array[far]) l),
          'page', (select jsonb_agg(to_jsonb(l) order by l.id) from public.campaign_library(c, null, middle, 9) l),
          -- The table itself, once for each person: it does not depend on the campaign.
          'table', case when c = campaigns[1] then (select jsonb_agg(to_jsonb(e) order by e.id) from public.library_entries e where e.pack_id in (fen, far)) end,
          'exceptions', (select jsonb_agg(to_jsonb(x) order by x.id) from public.campaign_exceptions(c) x)) into answer;
        perform set_config('role', 'postgres', true);
        got := got || jsonb_build_object(person.key || ' ' || array_position(campaigns, c), answer);
      end loop;
    end loop;
    return got;
  end $f$;

  perform pg_temp.become(gm);
  fen := public.import_pack('{"name":"Fen","version":"1"}', ${json(FEN)});
  far := public.import_pack('{"name":"Far fen","version":"1"}', ${json(FAR)});
  perform set_config('role', 'postgres', true);
  insert into public.campaigns (name, created_by) values ('The Bare Reeds', gm) returning id into bare;
  -- Its id is the last there is, so its list is the one left out when there are fewer rule changes than campaigns.
  insert into public.campaigns (id, name, created_by) values ('ffffffff-ffff-4fff-bfff-ffffffffffff', 'The Lone Reed', gm) returning id into lone;
  insert into public.members (campaign_id, user_id, base_role) select c, gm, 'gm' from unnest(array[bare, lone]) c on conflict do nothing;
  insert into public.members (campaign_id, user_id, base_role) values (two, a, 'player'), (bare, a, 'player');
  insert into public.campaign_packs (campaign_id, pack_id, priority) values (one, fen, 1), (one, far, 2), (two, fen, 1), (lone, fen, 1), (lone, far, 2), (bare, far, 1);
  perform pg_temp.dim(one, fen, 'on');
  insert into public.known_items (campaign_id, item_id)
    select c, i from unnest(array[one, two, bare]) c, unnest(array['rod', 'old-rod', 'wand', 'ring', 'boat', 'rope', 'lamp', 'far-rod', 'far-rope']) i;
  insert into public.campaign_pack_secrets (id, campaign_id, overrides) select cp.id, cp.campaign_id, ${json(EXCEPTIONS)} from public.campaign_packs cp where cp.pack_id = fen
    on conflict (id) do update set overrides = excluded.overrides;
  insert into public.actors (campaign_id, kind, name, owner_type, owner_user_id, approval) values (two, 'pc', 'Wren again', 'user', a, 'approved') returning id into actor_two;
  insert into public.inventory_lines (campaign_id, actor_id, library_entry_id, name, category, qty, how_got)
    select one, '${world.wrenId}', e.id, 'x', 'x', 1, 'found' from public.library_entries e where e.pack_id = fen and e.pack_entry_id = 'rod' and e.kind = 'item' returning id into line_one;
  -- Made while the category is hidden there, so that this line starts as a face too.
  perform pg_temp.dim(two, fen, 'on');
  insert into public.inventory_lines (campaign_id, actor_id, library_entry_id, name, category, qty, how_got)
    select two, actor_two, e.id, 'x', 'x', 1, 'found' from public.library_entries e where e.pack_id = fen and e.pack_entry_id = 'rod' and e.kind = 'item' returning id into line_two;
  perform pg_temp.dim(two, fen, 'off');

  for state in 1 .. ${STATES.length} loop
  case state
    ${STATES.map((s, n) => `when ${n + 1} then ${s.sql || 'null;'}`).join('\n    ')}
  end case;
  ${install('before')}
  before := pg_temp.reads(people, array[one, two, bare, lone], fen, far);
  select jsonb_object_agg(cp.campaign_id || ' ' || p.pack_entry_id, private.patch_open_in(cp.campaign_id, p.pack_id, p.data)) into open_before
    from public.campaign_packs cp join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch' where p.pack_id in (fen, far);
  -- The question an import and the log ask, in its first form.
  select jsonb_object_agg(p.pack_entry_id, private.patch_hides_target_field(p.pack_id, p.data)) into hides_before from public.library_entries p where p.kind = 'patch' and p.pack_id in (fen, far);
  ${install('after')}
  later := pg_temp.reads(people, array[one, two, bare, lone], fen, far);
  select jsonb_object_agg(c, to_jsonb(private.unidentified_categories(c))), jsonb_object_agg(c, '[]'::jsonb) into marks, empty_marks from unnest(array[one, two, bare, lone]) c;
  select jsonb_object_agg(p.pack_entry_id, private.patch_hides_target_field(p.pack_id, p.data)) into hides_later from public.library_entries p where p.kind = 'patch' and p.pack_id in (fen, far);
  wrong := case when hides_later is distinct from hides_before then '["what an import and the log ask"]' else '[]' end;
  for handed in select * from (values
      ('the first form', null::jsonb), ('every list', marks), ('one list', jsonb_build_object(one, marks -> one::text)), ('no list', '{}'), ('nothing', null),
      ('no answers in it', (select jsonb_object_agg(k, null::text) from jsonb_object_keys(marks) k)), ('words for a list', (select jsonb_object_agg(k, 'gear') from jsonb_object_keys(marks) k)),
      ('a list of lists', '[[]]'), ('says nothing is hidden', empty_marks)) h(how, lists) loop
    select jsonb_object_agg(cp.campaign_id || ' ' || p.pack_entry_id,
        case when handed.how = 'the first form' then private.patch_open_in(cp.campaign_id, p.pack_id, p.data) else private.patch_open_in(cp.campaign_id, p.pack_id, p.data, handed.lists) end) into open_later
      from public.campaign_packs cp join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch' where p.pack_id in (fen, far);
    if handed.how <> 'says nothing is hidden' and open_later is distinct from open_before then wrong := wrong || to_jsonb(handed.how); end if;
  end loop;
  report := report || jsonb_build_object(
    'is', ${json(STATES.map((s) => s.is))} -> (state - 1),
    'rows', (select sum(jsonb_array_length(x.value -> 'library')) from jsonb_each(before) x where jsonb_typeof(x.value -> 'library') = 'array'),
    'differ', (select coalesce(jsonb_agg(p.key || ': ' || r.key), '[]') from jsonb_each(before) p cross join lateral jsonb_each(p.value) r where r.value is distinct from later -> p.key -> r.key),
    'answers', wrong,
    'open', (select count(*) from jsonb_each(open_before) o where o.value = 'true'),
    'closed', (select count(*) from jsonb_each(open_before) o where o.value = 'false'),
    'wronglyOpen', (select count(*) from jsonb_each(open_later) o where o.value = 'true' and open_before -> o.key = 'false'),
    'readByPlayer', (select coalesce(jsonb_agg(l ->> 'pack_entry_id' order by l ->> 'pack_entry_id'), '[]') from jsonb_array_elements(later -> 'a 1' -> 'library') l where l ->> 'kind' = 'patch'));
  end loop;
  raise exception 'FOUND %', report;
end $program$;`;

let world: World;
let states: State[] = [];
beforeAll(async () => {
  world = await buildWorld();
  try {
    runSql(sqlTarget(), PROGRAM());
  } catch (error) {
    const said = String(error);
    const at = said.indexOf('FOUND ');
    if (at < 0) throw error;
    states = JSON.parse(said.slice(at + 6).split('\n')[0]!) as State[];
  }
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 300_000);
const read = (words: string) => states.find((s) => s.is.includes(words))!.readByPlayer;

describe('a player’s rules read, with each campaign’s list worked out once', () => {
  it('sends each person the same rows as before, in every state', () => {
    // Purpose 1.
    expect(states).toHaveLength(STATES.length);
    expect(states.filter((s) => s.differ.length > 0).map((s) => [s.is, s.differ])).toEqual([]);
    for (const s of states) expect(s.rows).toBeGreaterThan(40);
  });

  it('answers a rule change as before, whatever lists it is handed or not', () => {
    // Purpose 2.
    expect(states.filter((s) => s.answers.length > 0).map((s) => [s.is, s.answers])).toEqual([]);
  });

  it('is asked about states that do differ', () => {
    // Purpose 3: the comparisons above would see a list that is wrong or missing.
    for (const s of states.slice(0, -1)) expect([s.is, s.open > 0, s.closed > 0]).toEqual([s.is, true, true]);
    expect(read('the choice differs')).toEqual(expect.arrayContaining(['fen-rod-shown', 'fen-wand-hidden', 'far-far-rope-hidden']));
    for (const id of ['fen-rod-hidden', 'fen-ring-hidden', 'fen-boat-hidden', 'far-far-rod-hidden']) expect(read('the choice differs')).not.toContain(id);
    expect(read('an item told in the first')).toContain('fen-rod-hidden');
    expect(read('told in the first only')).not.toContain('fen-rod-hidden');
    expect(read('told in both')).toContain('fen-rod-hidden');
    expect(read('taken back')).not.toContain('fen-rod-hidden');
    expect(read('plain in every')).toContain('fen-rod-hidden');
    expect(read('no player')).not.toContain('fen-rod-hidden');
    expect(read('another pack marks')).not.toContain('far-far-rope-hidden');
    expect(read('one rule change')).toEqual([]);
    for (const words of ['the choice differs', 'no player', 'another pack marks', 'one rule change']) {
      expect([words, states.find((s) => s.is.includes(words))!.wronglyOpen > 0]).toEqual([words, true]);
    }
  });

  it('takes lists from the database’s own functions alone', () => {
    // Purpose 4: a person may not say what is hidden.
    const may = JSON.parse(
      runSql(
        sqlTarget(),
        `select has_function_privilege(r.role, f.name, 'execute') as may from (values ('anon'), ('authenticated')) r(role),
          (values ('private.patch_open_in(uuid, uuid, jsonb, jsonb)'), ('private.patch_hides_target_field(uuid, jsonb, jsonb)')) f(name)`,
      ),
    ) as { may: boolean }[];
    expect(may.map((m) => m.may)).toEqual([false, false, false, false]);
  });
});
