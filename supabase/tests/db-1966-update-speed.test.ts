// Ticket #1966: an Update of a large pack finishes inside a signed-in person's 8 seconds, and leaves behind what it left
// before. Migration 20261225150000_db_1966_update_speed.sql rewrites four functions; the first three tests run the
// functions before it and the ones in it on the same data, in one transaction that is taken back at the end, and compare.
// Both sets are read from their migration files, so a later rewrite of any of the four does not change what is compared.
// CI's local database, or the TEST project; invented content. Every value a player must never read holds the word "murk".
//
// Purposes, one sentence each:
//   1. Each save of a pack (new, the same again, visible and hidden changes, entries added, removed, kept and put back,
//      refused ones, a campaign's homebrew) leaves the same rows with the same ids, the same hidden parts, the same log
//      lines for the same readers, and the same rules read by the GM and by each player.
//   2. A device holding the rules is sent the pack again after a change to one hidden part, to several in one save, and to
//      the rules set alone; and no log line or read of a player holds a hidden value.
//   3. What players may read of an entry (private.visible_of) is the same for every kind of entry and for each way an
//      entry or a rules set can keep something from them.
//   4. In a retired campaign every write to each guarded table the test's world holds a row of is refused, or let through,
//      as before, with the same message; an account's deletion still goes through, and its rows stay.
//   5. An Update that changes all of 5,000 entries is saved; before, it ran out of time.
//   6. Two saves of one pack at once leave the whole file of the one saved last, though the later file is the one stored
//      when both began.
//   7. A row that only points at the pack (a campaign that takes it up) does not wait for an Update still at work.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { holdWhile } from './sendTwice.ts';
import { runSql } from './sqlQuery.mjs';
import { sqlTarget } from './sqlTarget.ts';
import { buildWorld, must, tearDownWorld, type World } from './world.ts';

const MIGRATIONS = import.meta.glob<string>(
  [
    '../migrations/20261111110000_fix_hidden_data_cache_and_patches.sql',
    '../migrations/20261124160000_account_deletion_keeps_rows.sql',
    '../migrations/20261211020000_lr10_1054_open_panels.sql',
    '../migrations/20261225100000_db_1609_pack_size_limit.sql',
    '../migrations/20261225150000_db_1966_update_speed.sql',
  ],
  { query: '?raw', import: 'default', eager: true },
);
/** One function as a migration writes it, from its `create` to its end. */
function written(file: string, name: string): string {
  const text = Object.entries(MIGRATIONS).find(([path]) => path.includes(`/${file}_`))?.[1] ?? '';
  const from = text.indexOf(`create or replace function ${name}(`);
  const to = text.indexOf('\n$$;', from);
  if (from < 0 || to < 0) throw new Error(`${file} does not write ${name}.`);
  return text.slice(from, to + 4);
}
const NEW = '20261225150000';
const BEFORE = {
  'public.import_pack': '20261225100000',
  'private.visible_of': '20261211020000',
  'private.bump_pack_content_rev': '20261111110000',
  'private.refuse_when_retired': '20261124160000',
};
const install = (side: 'before' | 'after') =>
  Object.entries(BEFORE)
    .map(([name, file]) => `execute $fn$${written(side === 'before' ? file : NEW, name)}$fn$;`)
    .join('\n');

const json = (value: unknown) => `$json$${JSON.stringify(value)}$json$::jsonb`;
/** Runs the block, which ends by raising what it found (so nothing it did stays), and gives that back. */
function found<T>(block: string): T {
  try {
    runSql(sqlTarget(), block);
  } catch (error) {
    const said = String(error);
    const at = said.indexOf('FOUND ');
    if (at < 0) throw error;
    const line = said.slice(at + 6).split('\n')[0]!;
    return JSON.parse(line) as T;
  }
  throw new Error('The block ended without saying what it found.');
}

let world: World;
beforeAll(async () => {
  world = await buildWorld();
}, 300_000);
afterAll(async () => {
  await tearDownWorld(world);
}, 300_000);

// The packs --------------------------------------------------------------------------------------------------------------

type Data = Record<string, unknown>;
interface Entry {
  kind: string;
  pack_entry_id: string;
  name: string;
  data: Data;
}
const entry = (kind: string, id: string, name: string, data: Data = {}): Entry => ({ kind, pack_entry_id: id, name, data: { id, name, ...data } });
const patch = (id: string, kind: string, ids: string[], change: Data) => entry('patch', id, `Mark ${id}`, { match: { kind, ids }, change });

const rules = (unidentified: boolean, dice = 'murk dice') =>
  entry('rulesSet', 'fen-rules', 'Fen rules', {
    itemCategories: [{ id: 'magic-bog', name: 'Bog magic', ...(unidentified ? { unidentified: true } : {}) }],
    monsters: { note: dice },
    magicItems: { charges: { rod: 3 }, note: 'murk rods' },
    gmReference: [{ id: 'open', title: 'Open panel' }, { id: 'shut', title: 'murk panel', gmOnly: true }],
    specialSeasons: [{ id: 'thaw', name: 'Thaw', start: 'murk day' }],
    weather: { table: 'Fog', tags: 'fog' },
    exploration: { modes: [{ id: 'reeds', weather: { table: 'Mist', tags: 'mist' } }] },
    byOption: { boats: { monsters: { note: 'murk boats' }, weather: { table: 'Spray', tags: 'spray' } } },
  });
const rope = entry('item', 'rope', 'Reed rope', { category: 'gear', weightCoin: 5 });
const lamp = entry('item', 'lamp', 'Eel lamp', { category: 'gear', notes: 'murk oil', gmOnly: ['notes'] });
const ring = entry('item', 'ring', 'Eel ring', { category: 'gear', cursed: true, notes: 'murk bite', gmOnly: ['notes'] });
const rod = entry('item', 'rod', 'Grey rod', { category: 'magic-bog' });
const charm = entry('item', 'charm', 'Pike charm', { category: 'gear', forSale: false });
const boat = entry('item', 'boat', 'Reed boat', { category: 'gear', startsUnidentified: true });
const hook = entry('item', 'hook', 'Reed hook', { category: 'gear' });
const net = entry('item', 'net', 'Reed net', { category: 'gear', notes: 'murk knots', gmOnly: ['notes'] });
const dread = entry('condition', 'dread', 'murk dread', { appearsAs: 'Restless', notes: 'murk dawn', gmOnly: ['name', 'notes'] });
const soaked = entry('condition', 'soaked', 'Fen-soaked');
const warden = entry('class', 'warden', 'Lantern Warden', { fields: { oath: 'Keep the light', doubt: 'murk oath' }, gmOnly: ['fields.doubt'] });
const patron = entry('patron', 'heron', 'The Heron', { cult: 'murk cult', statBlockId: 'lurker' });
const lurker = entry('statBlock', 'lurker', 'murk lurker', { hp: '3d8' });
const table = entry('table', 'sounds', 'murk sounds', { rows: [] });
const patches = [
  patch('on-rope', 'item', ['rope'], { weightCoin: 3 }),
  patch('on-ring', 'item', ['ring'], { description: 'murk teeth' }),
  patch('on-lamp', 'item', ['lamp'], { notes: 'murk flame' }),
  patch('on-nothing', 'item', ['no-such-reed'], { weightCoin: 1 }),
  patch('on-warden', 'class', ['warden'], { 'fields.doubt': 'murk change' }),
];
const onDread = patch('on-dread', 'condition', ['dread'], { icon: 'o' });
/**
 * The pack's first version. It holds no secret condition: every Update writes such an entry again and names it on the
 * GM's line, changed or not (so before #1966 too), so one is added only after the steps that change one thing, or none.
 */
const FIRST = [rules(true), rope, lamp, ring, rod, charm, boat, hook, net, soaked, warden, patron, lurker, table, ...patches];
// No patch here or above names a rules set: a change to the rules set alone reaches the campaigns by the save itself.
const BESIDE = [entry('item', 'far-rod', 'Far rod', { category: 'magic-bog' }), entry('item', 'far-rope', 'Far rope', { category: 'gear' })];

const but = (entries: Entry[], ...changed: Entry[]) => entries.map((e) => changed.find((c) => c.kind === e.kind && c.pack_entry_id === e.pack_entry_id) ?? e);
const without = (entries: Entry[], ...gone: Entry[]) => entries.filter((e) => !gone.some((g) => g.kind === e.kind && g.pack_entry_id === e.pack_entry_id));
const data = (e: Entry, more: Data): Entry => ({ ...e, data: { ...e.data, ...more } });
const names = (...entries: Entry[]) => entries.map((e) => ({ kind: e.kind, pack_entry_id: e.pack_entry_id }));

const CHANGED = but(
  FIRST,
  data(rope, { weightCoin: 7 }),
  { ...warden, name: 'Lamp Warden', data: { ...warden.data, name: 'Lamp Warden' } },
  data(lamp, { notes: 'murk wick' }),
  data(ring, { weightCoin: 1 }),
  data(patron, { cult: 'murk choir' }),
  patch('on-rope', 'item', ['rope'], { weightCoin: 2 }),
);
const ONE_HIDDEN = but(CHANGED, data(lamp, { notes: 'murk glass' }));
const SEVERAL_HIDDEN = but(ONE_HIDDEN, data(lamp, { notes: 'murk brass' }), data(net, { notes: 'murk holes' }), data(patron, { cult: 'murk flock' }), but([warden], data(CHANGED.find((e) => e.kind === 'class')!, { fields: { oath: 'Keep the light', doubt: 'murk doubt' } }))[0]!);
const HIDDEN_RULES = but(SEVERAL_HIDDEN, rules(true, 'murk coins'));
const OPEN_RULES = but(HIDDEN_RULES, rules(false, 'murk coins'));
const SECRET = [...OPEN_RULES, dread, onDread];
const FEWER = [
  ...without(SECRET, hook, net, dread, onDread, table, patches[1]!, patches[2]!),
  entry('item', 'pole', 'Reed pole', { category: 'gear' }),
  entry('item', 'mask', 'murk mask', { category: 'gear', cursed: true }),
  entry('spell', 'hush', 'Hush', { notes: 'murk word', gmOnly: ['notes'] }),
  patch('on-pole', 'item', ['pole'], { weightCoin: 4 }),
];
const BACK = [...FEWER, data(net, { notes: 'murk knots again' })];

interface Step {
  does: string;
  entries: unknown;
  meta?: Data;
  /** Which pack it saves over: the pack (default), the campaign's homebrew, or none (a new pack). */
  over?: 'pack' | 'homebrew' | 'none';
  /** Who asks (the GM by default). */
  by?: 'player';
}
const STEPS: Step[] = [
  { does: 'the same file again', entries: FIRST, meta: { version: '1' } },
  { does: 'the same file, another version', entries: FIRST, meta: { version: '2', name: 'Fen rules, dry', notes: 'New words', extra: { author: 'A heron' } } },
  { does: 'the same file, in another order', entries: [...FIRST].reverse(), meta: { version: '2' } },
  { does: 'visible and hidden changes', entries: CHANGED, meta: { version: '3' } },
  { does: 'one hidden part', entries: ONE_HIDDEN, meta: { version: '3' } },
  { does: 'several hidden parts', entries: SEVERAL_HIDDEN, meta: { version: '3' } },
  { does: 'a hidden part of the rules set', entries: HIDDEN_RULES, meta: { version: '3' } },
  { does: 'the rules set alone', entries: OPEN_RULES, meta: { version: '3' } },
  { does: 'a secret condition added', entries: SECRET, meta: { version: '3' } },
  { does: 'the same file, with a secret condition', entries: SECRET, meta: { version: '3' } },
  { does: 'a secret condition changed', entries: but(SECRET, data(dread, { notes: 'murk noon' })), meta: { version: '3' } },
  { does: 'entries added, removed and kept', entries: FEWER, meta: { version: '4', keep: names(net, soaked) } },
  { does: 'the same file, one entry kept', entries: FEWER, meta: { version: '4', keep: names(net) } },
  { does: 'a kept entry back in the file', entries: BACK, meta: { version: '5' } },
  { does: 'an entry written back as kept', entries: [...FEWER, net, hook], meta: { version: '4', restore_kept: names(net, hook) } },
  { does: 'the first file again', entries: FIRST, meta: { version: '1' } },
  { does: 'an entry named twice', entries: [...FIRST, data(rope, { weightCoin: 9 })] },
  { does: 'no entry', entries: [] },
  { does: 'an entry of no known kind', entries: [...FIRST, entry('reed', 'reed', 'Reed')] },
  { does: 'an entry with no kind', entries: [...FIRST, { pack_entry_id: 'reed', name: 'Reed', data: {} }] },
  { does: 'an entry with no name', entries: but(FIRST, { ...hook, name: null as unknown as string }) },
  { does: 'another person’s pack', entries: CHANGED, by: 'player' },
  { does: 'a new pack', entries: [...FIRST, data(rope, { id: 'rope-two' })].slice(0, 5), over: 'none' },
  { does: 'a new pack naming an entry twice', entries: [rope, rope], over: 'none' },
  { does: 'homebrew', entries: [rope, lamp, net, ring], over: 'homebrew' },
  { does: 'homebrew, the same again', entries: [rope, lamp, net, ring], over: 'homebrew' },
  { does: 'homebrew, changed', entries: [data(rope, { weightCoin: 9 }), data(lamp, { notes: 'murk soot' }), ring, hook], over: 'homebrew' },
];

interface Look {
  does: string;
  /** The parts that differ between the two sides, each as both sides hold it. */
  differs: Record<string, { before: unknown; after: unknown }>;
  before: { answer: string; moved: Data };
  after: { answer: string; moved: Data; rows: number; hidden: number; log: { audience: string; after: Data }[]; playersHoldMurk: string[]; sentToHolder: Data };
}

/** Every step run by one side, each followed by a look at what it left. The result is kept in `sides`. */
const PROGRAM = () => `
do $program$
declare
  sides jsonb := '{}';
  side text;
  steps jsonb := ${json(STEPS)};
  step jsonb;
  looks jsonb;
  main uuid; beside uuid; home uuid; over uuid; made uuid;
  answer text; why text;
  was_ids jsonb; ids jsonb;
  was_stamps jsonb; stamps jsonb;
  was_seq bigint;
  gm constant uuid := '${world.gm.id}';
  players constant uuid[] := array['${world.playerA.id}', '${world.playerB.id}']::uuid[];
  campaign constant uuid := '${world.campaignId}';
  other constant uuid := '${world.otherCampaignId}';
  report jsonb;
begin
  -- Text without the ids that are new on every run; an entry's own ids are compared from step to step instead.
  create function pg_temp.plain(value jsonb, main uuid, beside uuid, home uuid) returns jsonb language sql as $fn$
    select regexp_replace(replace(replace(replace(value::text, coalesce(main::text, '?'), 'main'), coalesce(beside::text, '?'), 'beside'), coalesce(home::text, '?'), 'home'),
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'id', 'g')::jsonb
  $fn$;
  create function pg_temp.become(person uuid) returns void language plpgsql as $fn$
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', person, 'role', 'authenticated')::text, true);
    perform set_config('role', 'authenticated', true);
  end $fn$;
  -- The rules as one person's device is sent them, in an order that is the same on every run (theirs is by id).
  create function pg_temp.read_rules(campaign uuid, main uuid, beside uuid, home uuid) returns jsonb language sql as $fn$
    select a - 'seen_rev' - 'known_rev' || jsonb_build_object(
      'sent', (select jsonb_agg(p order by p) from jsonb_array_elements(a -> 'sent') p),
      'links', (select jsonb_agg((l - 'id') #- '{packs,content_rev}' order by l ->> 'pack_id') from jsonb_array_elements(a -> 'links') l),
      'entries', (select jsonb_agg(e - 'id' order by e ->> 'pack_id', e ->> 'kind', e ->> 'pack_entry_id', e::text) from jsonb_array_elements(a -> 'entries') e),
      'secrets', (select jsonb_agg(s - 'id' order by (s - 'id')::text) from jsonb_array_elements(a -> 'secrets') s))
    from (select pg_temp.plain(public.campaign_rules(campaign, '[]'), main, beside, home) as a) r
  $fn$;

  foreach side in array array['before', 'after'] loop
    begin
      if side = 'before' then
        ${install('before')}
      else
        ${install('after')}
      end if;
      looks := '[]';
      -- Said here first, so that taking this side back also takes back when the constraints are checked.
      set constraints all deferred;
      -- The pack, another beside it (used by a second campaign too), and the campaign's homebrew.
      perform pg_temp.become(gm);
      beside := public.import_pack('{"name":"Beside","version":"1"}', ${json(BESIDE)});
      main := public.import_pack('{"name":"Fen rules","version":"1"}', ${json(FIRST)});
      perform set_config('role', 'postgres', true);
      insert into public.campaign_packs (campaign_id, pack_id, priority) values (campaign, main, 1), (campaign, beside, 2), (other, beside, 1);
      insert into public.packs (name, version, kind, campaign_id, owner_user_id) values ('Home', '1', 'homebrew', campaign, gm) returning id into home;
      insert into public.campaign_packs (campaign_id, pack_id, priority) values (campaign, home, 3);
      insert into public.known_items (campaign_id, item_id) values (campaign, 'charm');
      select coalesce(max(seq), 0) into was_seq from public.events;

      for step in select * from jsonb_array_elements(steps) loop
        select jsonb_object_agg(e.pack_id || '/' || e.kind || '/' || e.pack_entry_id, e.id) into was_ids from public.library_entries e where e.pack_id in (main, beside, home);
        select jsonb_object_agg(p.id, p.content_rev) || (select jsonb_object_agg(r.campaign_id, r.seen_rev) from public.campaign_rules_revs r where r.campaign_id in (campaign, other))
          into was_stamps from public.packs p where p.id in (main, beside, home);
        over := case coalesce(step ->> 'over', 'pack') when 'pack' then main when 'homebrew' then home end;
        made := null;
        begin
          -- A homebrew entry's own log line takes its name from the command that saves it.
          perform set_config('grimoire.event_type', case when over = home then 'library.saveHomebrew' else '' end, true);
          perform pg_temp.become(case when step ->> 'by' = 'player' then players[1] else gm end);
          made := public.import_pack(jsonb_build_object('name', 'Fen rules', 'version', '1', 'kind', case when over = home then 'homebrew' else 'setting' end) || coalesce(step -> 'meta', '{}'), step -> 'entries', over);
          perform set_config('role', 'postgres', true);
          set constraints all immediate;
          answer := case when over is null then 'a new pack' when made = over then 'saved' else 'another pack' end;
        exception when others then
          get stacked diagnostics answer = returned_sqlstate;
        end;
        set constraints all deferred;
        perform set_config('role', 'postgres', true);
        perform set_config('request.jwt.claims', '', true);

        select jsonb_object_agg(e.pack_id || '/' || e.kind || '/' || e.pack_entry_id, e.id) into ids from public.library_entries e where e.pack_id in (main, beside, home);
        select jsonb_object_agg(p.id, p.content_rev) || (select jsonb_object_agg(r.campaign_id, r.seen_rev) from public.campaign_rules_revs r where r.campaign_id in (campaign, other))
          into stamps from public.packs p where p.id in (main, beside, home);
        report := jsonb_build_object(
          'answer', answer,
          'rows', (select jsonb_agg(jsonb_build_object('pack', case e.pack_id when main then 'main' when beside then 'beside' when home then 'home' else 'new' end,
              'row', to_jsonb(e) - 'id' - 'pack_id', 'hidden', s.data) order by case e.pack_id when main then 1 when beside then 2 when home then 3 else 4 end, e.kind, e.pack_entry_id)
            from public.library_entries e left join public.library_entry_secrets s on s.id = e.id where e.pack_id in (main, beside, home, made)),
          'packs', (select jsonb_agg(to_jsonb(p) - 'id' - 'content_rev' order by p.id = main, p.id = beside, p.id = home) from public.packs p where p.id in (main, beside, home, made)),
          'ids kept', (select jsonb_object_agg(replace(replace(replace(k.key, main::text, 'main'), beside::text, 'beside'), home::text, 'home'), ids -> k.key = k.value) from jsonb_each(was_ids) k where ids ? k.key),
          'log', (select coalesce(jsonb_agg(pg_temp.plain(to_jsonb(v) - 'id' - 'seq' - 'request_id' - 'target_id' - 'created_at', main, beside, home) order by v.seq), '[]') from public.events v where v.seq > was_seq and v.campaign_id in (campaign, other)),
          'kept categories', (select jsonb_agg(jsonb_build_object('entry', c.pack_entry_id, 'category', c.category) order by c.pack_entry_id, c.category) from private.kept_true_categories c where c.pack_id in (main, beside, home)),
          -- A save's own setting, which leaves out a hidden part's bump, is off again once the save has ended or failed.
          'saving', coalesce(nullif(current_setting('grimoire.saving_pack', true), ''), 'off'),
          'moved', jsonb_build_object('main', stamps -> main::text > was_stamps -> main::text, 'beside', stamps -> beside::text > was_stamps -> beside::text, 'home', stamps -> home::text > was_stamps -> home::text,
            'campaign', coalesce(stamps -> campaign::text, '0') > coalesce(was_stamps -> campaign::text, '0'), 'other', coalesce(stamps -> other::text, '0') > coalesce(was_stamps -> other::text, '0')));
        perform pg_temp.become(gm);
        report := report || jsonb_build_object('the GM reads', pg_temp.read_rules(campaign, main, beside, home));
        for i in 1..2 loop
          perform pg_temp.become(players[i]);
          report := report
            || jsonb_build_object('player ' || i || ' reads', pg_temp.read_rules(campaign, main, beside, home))
            || jsonb_build_object('player ' || i || ' reads of the log', (select coalesce(jsonb_agg(pg_temp.plain(jsonb_build_object('type', v.type, 'before', v.before, 'after', v.after), main, beside, home) order by v.seq), '[]') from public.events v where v.seq > was_seq and v.campaign_id = campaign));
        end loop;
        -- What a player's device holding the rules as they were is sent: the packs it must read again.
        report := report || jsonb_build_object('sent to a holder', (
          select jsonb_build_object('main', a -> 'sent' ? main::text, 'beside', a -> 'sent' ? beside::text, 'home', a -> 'sent' ? home::text)
          from public.campaign_rules(campaign, (select jsonb_agg(jsonb_build_object('pack', p, 'content_rev', was_stamps -> p::text, 'seen_rev', coalesce(was_stamps -> campaign::text, '0'))) from unnest(array[main, beside, home]) p)) a));
        perform set_config('role', 'postgres', true);
        select coalesce(max(seq), 0) into was_seq from public.events;
        looks := looks || jsonb_build_array(report);
      end loop;
      sides := sides || jsonb_build_object(side, looks);
      raise exception using errcode = 'GR000', message = 'take it back';
    exception
      when sqlstate 'GR000' then
        perform set_config('role', 'postgres', true);
      when others then
        get stacked diagnostics why = pg_exception_context;
        raise exception 'The functions %, after % steps: % at %', side, jsonb_array_length(looks), sqlerrm, why;
    end;
  end loop;

  select jsonb_agg(jsonb_build_object(
      'does', s.step ->> 'does',
      'differs', (select coalesce(jsonb_object_agg(b.key, jsonb_build_object('before', left(b.value::text, 1500), 'after', left((a.value -> b.key)::text, 1500))), '{}') from jsonb_each(b.value) b where b.value is distinct from a.value -> b.key),
      'before', jsonb_build_object('answer', b.value -> 'answer', 'moved', b.value -> 'moved'),
      'after', jsonb_build_object('answer', a.value -> 'answer', 'moved', a.value -> 'moved', 'rows', jsonb_array_length(a.value -> 'rows'),
        'hidden', (select count(*) from jsonb_array_elements(a.value -> 'rows') r where jsonb_typeof(r -> 'hidden') = 'object'),
        'log', (select coalesce(jsonb_agg(jsonb_build_object('audience', l -> 'audience', 'after', l -> 'after')) filter (where l ->> 'type' = 'library.update'), '[]') from jsonb_array_elements(a.value -> 'log') l),
        'playersHoldMurk', (select coalesce(jsonb_agg(p.key || ': ' || substring(p.value::text from '(?i).{0,80}murk.{0,20}')), '[]') from jsonb_each(a.value) p where p.key like 'player %' and p.value::text ilike '%murk%'),
        'sentToHolder', a.value -> 'sent to a holder')
    ) order by s.n) into report
  from jsonb_array_elements(steps) with ordinality s(step, n)
  join jsonb_array_elements(sides -> 'before') with ordinality b(value, n) on b.n = s.n
  join jsonb_array_elements(sides -> 'after') with ordinality a(value, n) on a.n = s.n;
  raise exception 'FOUND %', report;
end $program$`;

const SAME_AGAIN = ['the same file again', 'the same file, another version', 'the same file, in another order', 'the same file, one entry kept', 'homebrew, the same again'];
/** The parts that may differ where a save changes no entry: the stamps, so a device is not sent the pack again. */
const STAMPS = ['moved', 'sent to a holder'];

describe('a save of a pack leaves behind what it left before (#1966)', () => {
  let looks: Look[] = [];
  const look = (does: string) => looks.find((l) => l.does === does)!;
  beforeAll(() => {
    looks = found<Look[]>(PROGRAM());
  }, 300_000);

  it('every step ends the same way, with the same rows, ids, hidden parts, log lines and reads', () => {
    expect(looks.map((l) => l.does)).toEqual(STEPS.map((s) => s.does));
    const differs = looks.map((l) => ({ does: l.does, differs: Object.fromEntries(Object.entries(l.differs).filter(([part]) => !(SAME_AGAIN.includes(l.does) && STAMPS.includes(part)))) }));
    expect(differs.filter((l) => Object.keys(l.differs).length > 0)).toEqual([]);
  });

  it('the steps are what their names say: saved or refused, with entries, hidden parts and log lines to compare', () => {
    const answers = Object.fromEntries(looks.map((l) => [l.does, l.after.answer]));
    expect(answers).toMatchObject({
      'visible and hidden changes': 'saved',
      'entries added, removed and kept': 'saved',
      'an entry written back as kept': 'saved',
      'an entry named twice': '21000',
      'no entry': 'P0001',
      'an entry of no known kind': '23514',
      'an entry with no kind': '23502',
      'an entry with no name': '23502',
      'another person’s pack': '42501',
      'a new pack': 'a new pack',
      'a new pack naming an entry twice': '21000',
      homebrew: 'saved',
      'homebrew, changed': 'saved',
    });
    expect(look('visible and hidden changes').after.rows).toBeGreaterThan(20);
    expect(look('visible and hidden changes').after.hidden).toBeGreaterThan(6);
    expect(look('entries added, removed and kept').after.log.map((l) => l.audience).sort()).toEqual(['all', 'gm']);
    const players = look('entries added, removed and kept').after.log.find((l) => l.audience === 'all')!.after;
    expect(players).toMatchObject({ added: expect.arrayContaining(['Reed pole', 'Hush']), removed: expect.arrayContaining(['Reed hook']) });
  });

  it('a device that holds the rules is sent the pack again after a change to one hidden part, to several, and to the rules set alone', () => {
    for (const does of ['visible and hidden changes', 'one hidden part', 'several hidden parts', 'a hidden part of the rules set', 'the rules set alone', 'entries added, removed and kept']) {
      expect({ does, ...look(does).after.sentToHolder }).toMatchObject({ does, main: true });
      expect({ does, ...look(does).after.moved }).toMatchObject({ does, main: true, campaign: true });
    }
    // The rules set says which categories hide their items: the pack beside it, unchanged, is sent again too, and the
    // other campaign that uses that pack learns of it.
    expect(look('the rules set alone').after.sentToHolder).toMatchObject({ beside: true });
    expect(look('the rules set alone').after.moved).toMatchObject({ beside: false, other: true });
  });

  it('a save that changes no entry sends no pack again: the one thing that differs', () => {
    for (const does of SAME_AGAIN) {
      expect({ does, ...look(does).after.moved }).toEqual({ does, main: false, beside: false, home: false, campaign: false, other: false });
      // And what a device that holds the rules is really sent: none of the packs.
      expect({ does, ...look(does).after.sentToHolder }).toEqual({ does, main: false, beside: false, home: false });
    }
  });

  it('no player reads a hidden value, in the rules or in the log, after any step', () => {
    expect(looks.filter((l) => l.after.playersHoldMurk.length > 0).map((l) => [l.does, l.after.playersHoldMurk])).toEqual([]);
    // A change to hidden parts alone is on the GM's line, never on the players'.
    for (const does of ['one hidden part', 'several hidden parts']) expect(look(does).after.log.map((l) => l.audience)).toEqual(['gm']);
  });
});

describe('what players may read of an entry (private.visible_of) is worked out the same (#1966)', () => {
  it('for every kind of entry, and for each way it keeps something from them', () => {
    const lists = [undefined, [], ['weather'], ['gmReference', 'specialSeasons'], ['exploration', 'byOption'], ['monsters', 'fields'], 'notes', [null], ['fields.doubt'], ['fields', 'fields.doubt'], ['name', 'notes']];
    const sections: Record<string, unknown[]> = {
      gmOnly: lists,
      magicItems: [undefined, { charges: { rod: 3 }, note: 'murk' }, { charges: 'x', gmOnly: true }],
      byOption: [
        undefined,
        'x',
        { boats: { name: 'Boats', monsters: {}, magicItems: { charges: { rod: 1 } }, gmReference: [{ id: 'a' }, { id: 'b', gmOnly: true }], weather: { tags: 'x', table: 'y' }, exploration: { modes: [{ weather: { tags: 'x' } }] }, specialSeasons: [{ id: 's', start: 1 }] }, plain: 3 },
      ],
      gmReference: [undefined, [], [{ id: 'open', provenance: 'x' }, { id: 'shut', gmOnly: true }], [{ id: 'shut', gmOnly: true }], [{ id: 'open' }], { wrong: 1 }],
      specialSeasons: [undefined, [{ id: 's', start: 1, encounterSwap: 2 }], [{ id: 's' }], 'x'],
      weather: [undefined, { tags: 'x', table: 'y' }, { table: 'y' }, { gmOnly: true, tags: 'x' }, []],
      exploration: [undefined, { modes: [{ id: 'm', weather: { tags: 'x', table: 'y' } }] }, { modes: [] }, { gmOnly: true, modes: [{ weather: { tags: 'x' } }] }],
      fields: [undefined, { oath: 'Keep', doubt: 'murk' }, 'x'],
    };
    const kinds = ['rulesSet', 'item', 'patron', 'condition', 'class', 'race', 'spell', 'spellList', 'statBlock', 'table', 'patch', 'hook', 'traitList', 'fieldTemplate', 'startingKit', 'gmReferencePanel', 'location', 'route', 'no-such-kind', null];
    // Each section as an object of its own ('{}' where it is left out), so a row of data is their sum.
    const parts = Object.entries(sections).map(([key, options]) => options.map((value) => (value === undefined ? {} : { [key]: value })));
    const before = written(BEFORE['private.visible_of'], 'private.visible_of').replace('function private.visible_of(', 'function pg_temp.visible_before(');
    const after = written(NEW, 'private.visible_of').replace('function private.visible_of(', 'function pg_temp.visible_after(');
    const answer = found<{ asked: number; hides: number; differs: number; first: unknown }>(`
do $program$
declare report jsonb;
begin
  ${before}
  ${after}
  -- One in 83 of the rules sets, numbered in the order of their ways: 83 shares no factor with any section's number of
  -- ways, so each pair of ways is asked.
  with rules as (
    select 'rulesSet' as kind, '{"id":"fen","name":"Fen","monsters":{"note":"murk"},"stealth":{"gmOnly":true},"hits":{"die":"d6"}}'::jsonb || ${parts.map((_, i) => `p${i}.value`).join(' || ')} as data
    from ${parts.map((options, i) => `jsonb_array_elements(${json(options)}) with ordinality p${i}`).join(' cross join ')}
    where (${parts.map((_, i) => `p${i}.ordinality * ${parts.slice(i + 1).reduce((ways, options) => ways * options.length, 1)}`).join(' + ')}) % 83 = 0
  ), others as (
    select k.kind, '{"id":"fen","name":"Fen","cult":"murk","statBlockId":"murk","startsUnidentified":true,"monsters":{},"gmReference":[{"gmOnly":true}],"weather":{"tags":"x"}}'::jsonb || g.value || f.value as data
    from unnest(array[${kinds.map((k) => (k === null ? 'null' : `'${k}'`)).join(', ')}]) k(kind)
    cross join jsonb_array_elements(${json(parts[0])}) g cross join jsonb_array_elements(${json(parts.at(-1))}) f
  ), asked as (
    select kind, data from rules
    union all select kind, data from others
    union all select kind, null from unnest(array['rulesSet', 'item']) k(kind)
    union all select kind, '{}' from unnest(array['rulesSet', 'item']) k(kind)
  ), answered as materialized (
    select kind, data, pg_temp.visible_before(kind, data) as was, pg_temp.visible_after(kind, data) as now from asked
  )
  select jsonb_build_object('asked', count(*), 'hides', count(*) filter (where was is distinct from data), 'differs', count(*) filter (where was is distinct from now),
    'first', (array_agg(jsonb_build_object('kind', kind, 'data', data, 'was', was, 'now', now)) filter (where was is distinct from now))[1])
  into report from answered;
  raise exception 'FOUND %', report;
end $program$`);
    expect(answer).toMatchObject({ differs: 0, first: null });
    expect(answer.asked).toBeGreaterThan(2_000);
    expect(answer.hides).toBeGreaterThan(1_500);
  }, 120_000);
});

describe('a retired campaign refuses and lets through the same writes (#1966)', () => {
  it('for a row of each guarded table the world holds: a change, a link emptied by hand, a delete, a new row, an account deleted', async () => {
    const c = world.campaignId;
    // Rows of more tables than the world makes itself, each linked to the account that made it.
    const make = async (table: string, values: Data) => must(await world.gm.db.from(table).insert({ campaign_id: c, ...values }).select('id').single()) as { id: string };
    await make('sessions', { number: 1 });
    const expedition = await make('expeditions', { mode: 'dungeon' });
    const place = await make('places', { name: 'The Drowned Stair' });
    const visit = await make('group_places', { expedition_id: expedition.id, group_number: 1, place_id: place.id });
    const piece = await make('place_pieces', { place_id: place.id, kind: 'exit', body: 'An archway to the east' });
    await make('piece_shows', { group_place_id: visit.id, piece_id: piece.id, group_number: 1 });
    await make('reminders', { label: 'Wandering eels', every_value: 2, every_unit: 'turns' });
    must(await world.playerA.db.from('notes').insert({ campaign_id: c, text: 'Reeds move' }).select('id'));

    const answers = found<{ before: Record<string, string>; after: Record<string, string> }>(`
do $program$
declare
  sides jsonb := '{}'; side text; answers jsonb; t record; one tid; col text; what text; tries jsonb; said text; home uuid; entry uuid;
begin
  foreach side in array array['before', 'after'] loop
    begin
      if side = 'before' then
        ${install('before')}
      else
        ${install('after')}
      end if;
      insert into public.packs (name, version, kind, campaign_id, owner_user_id) values ('Home', '1', 'homebrew', '${c}', '${world.gm.id}') returning id into home;
      insert into public.library_entries (pack_id, kind, pack_entry_id, name, data) values (home, 'item', 'lamp', 'Eel lamp', '{"id":"lamp","notes":"murk","gmOnly":["notes"]}') returning id into entry;
      update public.campaigns set retired_at = now() where id = '${c}';
      answers := '{}';
      for t in select k.relname as name, k.oid as rel from pg_catalog.pg_trigger g join pg_catalog.pg_class k on k.oid = g.tgrelid
        where g.tgfoid = 'private.refuse_when_retired'::regproc and not g.tgisinternal and k.relnamespace = 'public'::regnamespace group by k.relname, k.oid order by k.relname
      loop
        one := null;
        execute format('select x.ctid from public.%I x where %s limit 1', t.name, case
          when t.name = 'campaigns' then format('x.id = %L', '${c}')
          when t.name = 'packs' then format('x.id = %L', home)
          when t.name in ('library_entries', 'library_entry_secrets') then format('x.pack_id = %L', home)
          when t.name = 'actor_secrets' then format('x.actor_id in (select a.id from public.actors a where a.campaign_id = %L)', '${c}')
          else format('x.campaign_id = %L', '${c}') end) into one;
        continue when one is null;
        select a.attname into col from pg_catalog.pg_attribute a where a.attrelid = t.rel and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attname not in ('id', 'version', 'updated_at') order by a.attnum limit 1;
        tries := jsonb_build_object(
          'a change', format('update public.%I set %I = %I where ctid = %L', t.name, col, col, one),
          'a delete', format('delete from public.%I where ctid = %L', t.name, one),
          'a new row', format('insert into public.%I select (jsonb_populate_record(x, jsonb_build_object(''id'', gen_random_uuid()))).* from public.%I x where x.ctid = %L', t.name, t.name, one));
        for col in select unnest(private.account_links(t.rel)) loop
          tries := tries || jsonb_build_object(col || ' emptied by hand', format('update public.%I set %I = null where ctid = %L and %I is not null', t.name, col, one, col));
        end loop;
        for what in select jsonb_object_keys(tries) loop
          begin
            execute tries ->> what;
            get diagnostics said = row_count;
            raise exception using errcode = 'GR000', message = said || ' written';
          exception when others then
            answers := answers || jsonb_build_object(t.name || ', ' || what, sqlstate || ' ' || sqlerrm);
          end;
        end loop;
      end loop;
      foreach what in array array['${world.playerA.id}', '${world.gm.id}'] loop
        begin
          delete from auth.users u where u.id = what::uuid;
          answers := answers || jsonb_build_object('the account of ' || case what when '${world.gm.id}' then 'the GM' else 'a player' end || ' deleted', (
            select jsonb_build_object('actors', (select count(*) from public.actors a where a.campaign_id = '${c}'), 'notes', (select count(*) from public.notes n where n.campaign_id = '${c}'),
              'places', (select count(*) from public.places p where p.campaign_id = '${c}'), 'made by someone', (select count(*) from public.places p where p.campaign_id = '${c}' and p.created_by is not null),
              'played by someone', (select count(*) from public.actors a where a.campaign_id = '${c}' and a.owner_user_id is not null)))::text);
        exception when others then
          answers := answers || jsonb_build_object('the account of ' || case what when '${world.gm.id}' then 'the GM' else 'a player' end || ' deleted', sqlstate || ' ' || sqlerrm);
        end;
      end loop;
      update public.campaigns set retired_at = null where id = '${c}';
      get diagnostics said = row_count;
      answers := answers || jsonb_build_object('brought back', said || ' written');
      sides := sides || jsonb_build_object(side, answers);
      raise exception using errcode = 'GR000', message = 'take it back';
    exception when sqlstate 'GR000' then null;
    end;
  end loop;
  raise exception 'FOUND %', regexp_replace(sides::text, '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}', 'id', 'g');
end $program$`);
    expect(answers.after).toEqual(answers.before);
    const said = Object.entries(answers.after);
    const refused = said.filter(([, answer]) => answer.includes('This campaign is retired, so nothing in it can change.')).map(([what]) => what);
    expect(new Set(said.map(([what]) => what.split(',')[0])).size).toBeGreaterThan(12);
    expect(refused).toEqual(expect.arrayContaining(['actors, a change', 'actors, a delete', 'actors, a new row', 'actors, owner_user_id emptied by hand', 'notes, created_by emptied by hand','library_entries, a change', 'library_entry_secrets, a change']));
    expect(answers.after['the account of a player deleted']).toContain('"played by someone": 1');
    expect(answers.after['the account of the GM deleted']).toContain('"made by someone": 0');
    expect(answers.after['brought back']).toBe('1 written');
  }, 120_000);
});

/** The 8 seconds the database gives a person's call, and 2 for the file's way there and the answer's way back. */
const SLOWEST_UPDATE_MS = 10_000;

describe('a large pack (#1966)', () => {
  it('an Update that changes every one of 5,000 entries, a quarter with a hidden part, is saved', async () => {
    const reeds = (notes: string) =>
      Array.from({ length: 5_000 }, (_, n) => entry(['item', 'spell', 'statBlock', 'table', 'condition'][n % 5]!, `reed-${n}`, `Reed ${n}`, { category: 'gear', notes, words: 'x'.repeat(300), ...(n % 4 === 0 ? { gmOnly: ['notes'] } : {}) }));
    const made = await world.gm.db.rpc('import_pack', { meta: { name: 'Fen reeds', version: '1' }, entries: reeds('dry') });
    expect(made.error).toBeNull();
    must(await world.admin.from('campaign_packs').insert({ campaign_id: world.otherCampaignId, pack_id: made.data, priority: 9 }).select('id'));
    // The database stops a signed-in person's call at 8 seconds. That limit is no part of our migrations, so it is looked
    // for here, and the call is timed as well: a slow Update fails this test where the limit is gone or does not work.
    const [role] = JSON.parse(runSql(sqlTarget(), `select rolconfig from pg_catalog.pg_roles where rolname = 'authenticated'`)) as { rolconfig: string[] | null }[];
    expect(role?.rolconfig).toContain('statement_timeout=8s');
    const began = performance.now();
    const updated = await world.gm.db.rpc('import_pack', { meta: { name: 'Fen reeds', version: '2' }, entries: reeds('wet'), replace_pack_id: made.data });
    const took = performance.now() - began;
    expect(updated.error).toBeNull();
    expect(took).toBeLessThan(SLOWEST_UPDATE_MS);
    const wet = await world.admin.from('library_entries').select('id', { count: 'exact', head: true }).eq('pack_id', made.data).eq('data->>notes', 'wet');
    const hidden = await world.admin.from('library_entry_secrets').select('id', { count: 'exact', head: true }).eq('pack_id', made.data).eq('data->>notes', 'wet');
    expect([wet.count, hidden.count]).toEqual([3_750, 1_250]);
  }, 60_000);

  it('a save that waits for another save of the same pack is saved whole: the last file wins', async () => {
    const reeds = (notes: string) => Array.from({ length: 3_000 }, (_, n) => entry('item', `reed-${n}`, `Reed ${n}`, { category: 'gear', notes }));
    const made = await world.gm.db.rpc('import_pack', { meta: { name: 'Fen reeds, twice', version: '1' }, entries: reeds('dry') });
    const save = (version: string, notes: string) => world.gm.db.rpc('import_pack', { meta: { name: 'Fen reeds, twice', version }, entries: reeds(notes), replace_pack_id: made.data }).then((done) => done);
    let firstEnded = false;
    const first = save('2', 'wet').then((done) => {
      firstEnded = true;
      return done;
    });
    // Long enough for the first save to have begun, far shorter than it takes; the second file is the stored one.
    await new Promise((resolve) => setTimeout(resolve, 250));
    // The two do overlap: the first is still at work when the second is sent.
    expect(firstEnded).toBe(false);
    const saves = await Promise.all([first, save('3', 'dry')]);
    expect(saves.map((s) => s.error)).toEqual([null, null]);
    expect(must(await world.admin.from('packs').select('version').eq('id', made.data).single())).toEqual({ version: '3' });
    const dry = await world.admin.from('library_entries').select('id', { count: 'exact', head: true }).eq('pack_id', made.data).eq('data->>notes', 'dry');
    expect(dry.count).toBe(3_000);
  }, 60_000);

  it('a campaign takes up a pack while an Update of it is still at work', async () => {
    const save = (version: string) => ({ meta: { name: 'Fen reeds, slow', version }, entries: [entry('item', 'reed', `Reed ${version}`)] });
    const made = await world.gm.db.rpc('import_pack', save('1'));
    const { meta, entries } = save('2');
    const { ended } = await holdWhile(
      `perform set_config('request.jwt.claims', '{"sub":"${world.gm.id}","role":"authenticated"}', true); perform public.import_pack(${json(meta)}, ${json(entries)}, '${made.data}');`,
    );
    must(await world.admin.from('campaign_packs').insert({ campaign_id: world.otherCampaignId, pack_id: made.data, priority: 10 }).select('id'));
    // Still the version before: the new row did not wait for the Update's end.
    expect(must(await world.admin.from('packs').select('version').eq('id', made.data).single())).toEqual({ version: '1' });
    await ended;
    expect(must(await world.admin.from('packs').select('version').eq('id', made.data).single())).toEqual({ version: '2' });
  }, 60_000);
});
