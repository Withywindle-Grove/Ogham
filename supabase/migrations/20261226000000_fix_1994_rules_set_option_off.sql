-- Ticket #1994: a rules set an optional rule switches off supplies nothing in the database either, as in the app (#936,
-- #1971).
--
-- What it changes, plainly. A pack's rules set can carry an `option` ("this set counts only with lamp oil on"; the older
-- name is `onlyWithOption`). The app leaves such a set out while its option is off. The database read it all the same: a
-- new item's charges stayed hidden for its player, and the load word in the log could differ from the one on the sheet.
-- Now each reader leaves it out: the campaign's rules sets (so a level's needs too), the load rules, the hidden charges, a
-- category's word, the Down mark, who sees an alignment and the names of the scores a player can't change alone. A level the app offers, its gate's set being off, is no longer refused.
--   Where the database can't tell (private.option_spec_on is null: another pack's option, an add-on, an id two packs have,
-- a choice the option doesn't list), the set stays in force, as before; but its level gates then hold nothing, since a
-- level a screen offers is never refused. And one that opens every character's alignment to all counts only when it is
-- surely on: a lower set that keeps alignments to their owners then holds (hard rule 5).
--   private.unidentified_categories is not here: the audit's ticket for row 70 replaces it.
-- A real setting's rules set is large (over 1 MB), and each look into the stored one unpacks it whole. So each reader
-- unpacks it once (`offset 0` keeps that step apart), and the new look at its option costs nothing on top.
--   The hidden charges: the database read neither a set's own optional rules (`byOption`) nor a patch on it, so it could
-- call a count shown that the setting hides, and a tell of an item's name brings the count where charges are shown
-- (#1995). It reads both now, and in doubt the count stays hidden.
-- Three new functions, for the database's own use. Replaces eight bodies: same signatures, volatility, security settings and
-- grants. No table, column, policy or grant changes; drops, renames and deletes nothing, and writes no stored row. A load
-- word kept from before is worked out again at the next change to what the character carries, or to the campaign's
-- setting rules, as ever.

-- Whether a rules set's own option is on in the campaign: true when it names none (the app's entryOptionSpec: `option`, a
-- text or a list of them, else `onlyWithOption`; a piece with no option's id, as in "," or "=on", names none: the app's
-- specParts), null when the database can't tell (private.option_spec_on). A set is
-- left out only on a false.
create function private.rules_set_option_on(campaign uuid, data jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when parts.spec is null then true else private.option_spec_on(rules_set_option_on.campaign, parts.spec) end
  from (
    select f.place, (
      select string_agg(private.stock_trim(v.word #>> '{}'), ',' order by v.at)
      from jsonb_array_elements(case jsonb_typeof(f.value) when 'array' then f.value when 'string' then jsonb_build_array(f.value) else '[]'::jsonb end)
        with ordinality v(word, at)
      where jsonb_typeof(v.word) = 'string' and private.stock_trim(v.word #>> '{}') <> ''
    ) as spec
    from (values (1, rules_set_option_on.data -> 'option'), (2, rules_set_option_on.data -> 'onlyWithOption')) f(place, value)
  ) named
  cross join lateral (
    select string_agg(piece, ',') as spec
    from regexp_split_to_table(named.spec, ',') piece
    where case when piece ~ '^[^=]*:.*='
      then private.stock_trim(split_part(piece, ':', 1)) <> ''
        and private.stock_trim(split_part(substr(piece, strpos(piece, ':') + 1), '=', 1)) <> ''
      else private.stock_trim(substring(piece from '^[^=:]*')) <> '' end
  ) parts
  order by named.spec is null, named.place
  limit 1;
$$;
revoke execute on function private.rules_set_option_on(uuid, jsonb) from public, anon, authenticated;

-- builds on: private.campaign_rules_sets from 20261204030000_load_tier_default_529.sql
-- As there, but a rules set an option switches off is left out.
create or replace function private.campaign_rules_sets(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.rules_with_choices(x.data, x.choices) order by x.homebrew, x.priority, x.pack_id desc, x.id), '[]'::jsonb)
  from (
    select w.whole as data, c.choices,
      (p.kind = 'homebrew') as homebrew, cp.priority, p.id as pack_id, e.id
    from public.campaign_packs cp
    join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    left join public.library_entry_secrets hidden on hidden.id = e.id
    cross join lateral (select e.data || coalesce(hidden.data, '{}'::jsonb) as whole offset 0) w
    where cp.campaign_id = campaign and private.rules_set_option_on(campaign, w.whole) is not false
  ) x;
$$;

-- builds on: private.campaign_burden_sections from 20261210120000_load_words_791.sql
-- As there, but a rules set an option switches off is left out.
create or replace function private.campaign_burden_sections(campaign uuid) returns table (pack_id uuid, section jsonb, at bigint)
language sql stable security definer set search_path = '' as $$
  select s.pack_id, s.section, row_number() over (order by s.homebrew, s.priority, s.pack_id::text desc, s.id)
  from (
    select cp.pack_id, cp.priority, (p.kind = 'homebrew') as homebrew, e.id, private.resolved_encumbrance(w.data, c.choices) as section
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet' and not e.removed
    cross join lateral (select e.data || '{}'::jsonb as data offset 0) w
    where cp.campaign_id = campaign and private.rules_set_option_on(campaign, w.data) is not false
  ) s
  where jsonb_typeof(s.section) = 'object';
$$;

-- Whether a spec leaves the database in doubt though private.option_spec_on calls it off: it names an option no pack holds
-- while a pack still stores a choice for it, which the app counts.
create function private.option_spec_stray(campaign uuid, spec text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from regexp_split_to_table(coalesce(option_spec_stray.spec, ''), ',') piece
    cross join lateral (select private.stock_trim(substring(piece from '^[^=:]*')) as option) named
    join public.campaign_packs cp on cp.campaign_id = option_spec_stray.campaign and cp.option_choices ? named.option
    where not exists (
      select 1 from public.library_entries o join public.campaign_packs its on its.pack_id = o.pack_id and its.campaign_id = option_spec_stray.campaign
      where o.kind = 'option' and o.pack_entry_id = named.option)
  );
$$;
revoke execute on function private.option_spec_stray(uuid, text) from public, anon, authenticated;

-- What one rules set says of hiding charges (its `magicItems.charges.hidden`, with its optional rules read): null when it
-- says nothing. A `byOption` that names it may stand on the set, on `magicItems`, on `charges` or on `hidden` itself. Where
-- the database can't tell what those make of it (an option it can't tell, two that both count, a form it doesn't read),
-- the set hides charges if it says so anywhere: a count is shown only when it surely is (hard rule 5).
create function private.set_hides_charges(campaign uuid, data jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with said as (
    select null::text as spec, b.word, false as unread
    from (select set_hides_charges.data #> '{magicItems,charges,hidden}' as word) b
    union all
    -- An override is unread when it isn't a plain yes or no there: it takes a part away, or has a `byOption` of its own.
    select o.key, o.value #> f.path,
      coalesce(jsonb_typeof(o.value #> f.path), 'boolean') <> 'boolean'
        or jsonb_path_exists(o.value #> f.path[1:1], '$.**.byOption')
        or exists (
          select 1 from generate_series(0, cardinality(f.path) - 1) i
          where coalesce(jsonb_typeof(o.value #> f.path[1:i]), 'object') <> 'object')
    from (values
      ('{byOption}'::text[], '{magicItems,charges,hidden}'::text[]),
      ('{magicItems,byOption}', '{charges,hidden}'),
      ('{magicItems,charges,byOption}', '{hidden}'),
      ('{magicItems,charges,hidden,byOption}', '{}')) f(at, path)
    cross join lateral jsonb_each(case when jsonb_typeof(set_hides_charges.data #> f.at) = 'object' then set_hides_charges.data #> f.at else '{}'::jsonb end) o
  ), words as (
    select s.spec is null as base, s.unread,
      case when s.spec is null then true
        -- A key that names no choice is never on in the app.
        when exists (select 1 from regexp_split_to_table(s.spec, ',') piece where private.stock_trim(piece) <> '' and coalesce(private.stock_trim(substring(piece from '[=:](.*)$')), '') = '')
          or private.option_spec_stray(set_hides_charges.campaign, s.spec) then null
        else private.option_spec_on(set_hides_charges.campaign, s.spec) end as counts,
      case when jsonb_typeof(s.word) = 'object' then case when s.word ? 'byOption' then s.word -> 'default' end else s.word end as word
    from said s
    where s.word is not null or s.unread
  ), known as (
    select coalesce(bool_or(counts is null or (counts and unread)), false) or count(*) filter (where counts and not base) > 1 as unsure,
      coalesce(bool_or(counts is not false and (unread or word = 'true'::jsonb)), false) as may_hide
    from words
  )
  select case when k.unsure then k.may_hide
    else (select (w.word #>> '{}')::boolean from words w where w.counts and jsonb_typeof(w.word) = 'boolean' order by w.base limit 1) end
  from known k;
$$;
revoke execute on function private.set_hides_charges(uuid, jsonb) from public, anon, authenticated;

-- builds on: private.charges_hidden_for from 20261025120000_m4b_homebrew_layer.sql
-- As there, but a rules set an option switches off, one its pack no longer has, and one a higher pack has its own copy of
-- are left out, and each set is read whole (its part for the GM too) with its optional rules. In doubt the charges are
-- hidden: a set the database can't tell of (its option, a pack's part that may not be allowed, the GM's choice between two
-- packs' sets) counts only when it hides them, and so does a patch on the field, or one that takes a rules set away.
create or replace function private.charges_hidden_for(campaign uuid, category text, item jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with charge_rules as materialized (
    select e.pack_entry_id as id, cp.pack_id, w.data -> 'magicItems' -> 'charges' as charges, private.set_hides_charges(campaign, w.data) as hides,
      coalesce(private.rules_set_option_on(campaign, w.data), false) and not (w.data ? 'part') and not exists (
        select 1 from public.campaign_pack_secrets x, jsonb_object_keys(case when jsonb_typeof(x.overrides) = 'object' then x.overrides else '{}'::jsonb end) k
        where x.campaign_id = campaign and k like 'rulesSet:%') as sure,
      (p.kind = 'homebrew') as homebrew, cp.priority
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet' and not e.removed
    left join public.library_entry_secrets hidden on hidden.id = e.id
    cross join lateral (select e.data || coalesce(hidden.data, '{}'::jsonb) as data offset 0) w
    where cp.campaign_id = campaign and (private.rules_set_option_on(campaign, w.data) is not false
      or private.option_spec_stray(campaign, translate(concat_ws(',', w.data ->> 'option', w.data ->> 'onlyWithOption'), '[]"', '')))
  ), winners as (
    select * from charge_rules r
    where not exists (
      select 1 from charge_rules up
      where up.sure and up.id = r.id and up.pack_id <> r.pack_id and (up.homebrew, up.priority) > (r.homebrew, r.priority))
  ), patched as materialized (
    -- What the patches on rules sets do that may count: take a set away, or change what hides charges.
    select coalesce(bool_or(w.data ? 'option' and jsonb_typeof(w.data -> 'option') = 'null'), false) as removes,
      coalesce(bool_or(exists (
        select 1
        from jsonb_each(case when jsonb_typeof(w.data -> 'change') = 'object' then w.data -> 'change' else '{}'::jsonb end) c
        cross join lateral (
          select array_agg(private.stock_trim(step) order by at) as steps from regexp_split_to_table(c.key, '\.') with ordinality s(step, at)
        ) path
        where not (path.steps = '{magicItems,charges,hidden}' and c.value = 'false'::jsonb)
          and ((path.steps[1] = 'byOption' and (cardinality(path.steps) < 3 or 'magicItems' = any (path.steps)))
            or (path.steps[1] = 'magicItems' and path.steps && '{byOption,default}'::text[])
            or path.steps[1:3] = ('{magicItems,charges,hidden}'::text[])[1:cardinality(path.steps)]))), false) as hides
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'patch' and not e.removed
    left join public.library_entry_secrets hidden on hidden.id = e.id
    cross join lateral (select e.data || coalesce(hidden.data, '{}'::jsonb) as data offset 0) w
    where cp.campaign_id = campaign and private.stock_trim(w.data -> 'match' ->> 'kind') = 'rulesSet'
      and (private.option_spec_on(campaign, w.data ->> 'byOption') is not false or private.option_spec_stray(campaign, w.data ->> 'byOption'))
  )
  select (
    (select hides from patched)
    or ((select removes from patched) and exists (select 1 from charge_rules r where r.hides))
    or coalesce((select r.hides from winners r where r.hides or (r.sure and r.hides is not null) order by r.homebrew desc, r.priority desc, r.hides desc limit 1), false)
  )
  and (
    coalesce(jsonb_typeof(item -> 'charges') = 'object', false)
    or exists (select 1 from charge_rules r where jsonb_typeof(r.charges -> category) = 'string')
  );
$$;

-- builds on: private.category_singular from 20261122100000_k22_unidentified_face.sql
-- As there, but a rules set an option switches off is left out, and words are trimmed as the app trims them.
create or replace function private.category_singular(campaign uuid, category text) returns text
language sql stable security definer set search_path = '' as $$
  select left(coalesce(
    (select coalesce(nullif(private.stock_trim(c ->> 'singular'), ''), nullif(private.stock_trim(c ->> 'name'), ''))
     from public.campaign_packs cp
     join public.library_entries r on r.pack_id = cp.pack_id and r.kind = 'rulesSet'
     cross join lateral jsonb_array_elements(
       case when jsonb_typeof(r.data -> 'itemCategories') = 'array' then r.data -> 'itemCategories' else '[]'::jsonb end) c
     where cp.campaign_id = campaign and jsonb_typeof(c) = 'object' and c ->> 'id' = category
       and coalesce(nullif(private.stock_trim(c ->> 'singular'), ''), nullif(private.stock_trim(c ->> 'name'), '')) is not null
       and private.rules_set_option_on(campaign, r.data) is not false
     order by cp.priority desc
     limit 1),
    nullif(upper(left(private.stock_trim(translate(coalesce(category, ''), '-_', '  ')), 1)) || substr(private.stock_trim(translate(coalesce(category, ''), '-_', '  ')), 2), ''),
    'Item'), 200);
$$;

-- builds on: private.down_at from 20261217170000_sb3d_1347_down_mark_death_only.sql
-- As there, but a rules set an option switches off is left out.
create or replace function private.down_at(campaign uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (s.rules -> 'death' ->> 'at')::integer
  from jsonb_array_elements((
    select coalesce(jsonb_agg(private.rules_with_choices(x.data, x.choices) order by x.homebrew, x.priority, x.pack_id desc, x.id), '[]'::jsonb)
    from (
      select
        -- The rules set (its hidden part over it, as private.campaign_rules_sets reads it), cut to the parts the mark
        -- can come from.
        case when jsonb_typeof(w.whole) <> 'object' then w.whole else coalesce((
          select jsonb_object_agg(k.key, case
            when k.key = 'byOption' and jsonb_typeof(k.value) = 'object' then (
              select jsonb_object_agg(o.key, case
                when jsonb_typeof(o.value) = 'object'
                  then coalesce((select jsonb_object_agg(d.key, d.value) from jsonb_each(o.value) d where d.key = 'death'), '{}'::jsonb)
                else o.value
              end)
              from jsonb_each(k.value) o)
            else k.value
          end)
          from jsonb_each(w.whole) k
          where k.key in ('death', 'byOption')
        ), '{}'::jsonb) end as data,
        c.choices, (p.kind = 'homebrew') as homebrew, cp.priority, p.id as pack_id, e.id
      from public.campaign_packs cp
      join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
      join public.packs p on p.id = cp.pack_id
      join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
      left join public.library_entry_secrets hidden on hidden.id = e.id
      cross join lateral (select e.data || coalesce(hidden.data, '{}'::jsonb) as whole offset 0) w
      where cp.campaign_id = campaign and private.rules_set_option_on(campaign, w.whole) is not false
    ) x
  )) with ordinality as s(rules, place)
  where jsonb_typeof(s.rules -> 'death' -> 'at') = 'number'
    and (s.rules -> 'death' ->> 'at') ~ '^-?\d{1,9}$'
  order by s.place desc
  limit 1;
$$;

-- builds on: private.level_needs_met from 20261222130000_fix_1356_confirm_level_checks.sql
-- As there, but for the rules sets whose gates are not surely read: one whose own option can't be told is among them (the
-- app may leave it out, and a level a screen offers is never refused), and one switched off is not. The gates themselves
-- come from private.campaign_rules_sets, above.
create or replace function private.level_needs_met(hero public.actors, class_at integer, to_level integer) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  class_ref text := hero.classes -> class_at ->> 'classRef';
  xp numeric := case when jsonb_typeof(hero.classes -> class_at -> 'xp') = 'number' then (hero.classes -> class_at ->> 'xp')::numeric else 0 end;
  starts numeric;
  moves boolean;
  in_adventure boolean;
  level_when text;
  sets jsonb;
  level_up jsonb;
  gates jsonb := '[]'::jsonb;
  gate jsonb;
  spec text;
  units jsonb;
  week bigint;
  i integer;
begin
  if exists (
    select 1 from public.given_levels g
    where g.actor_id = hero.id and g.class_index = level_needs_met.class_at and g.level = level_needs_met.to_level and not g.undone
  ) then
    return true;
  end if;

  select min(r.xp), bool_or(private.key_may_move(hero.campaign_id, 'class', c.data, 'xpTableId') or private.key_may_move(hero.campaign_id, 'xpTable', t.data, 'levels'))
  into starts, moves
  from private.entries_named(hero.campaign_id, 'class', class_ref) c
  cross join lateral private.entries_named(hero.campaign_id, 'xpTable', c.data ->> 'xpTableId') t
  left join lateral (
    select (l.value ->> 'xp')::numeric as xp
    from jsonb_array_elements(case when jsonb_typeof(t.data -> 'levels') = 'array' then t.data -> 'levels' else '[]'::jsonb end) with ordinality l(value, n)
    where l.value -> 'level' = to_jsonb(level_needs_met.to_level) and jsonb_typeof(l.value -> 'xp') = 'number'
    order by l.n
    limit 1
  ) r on true;
  if starts is not null and not moves and xp < starts then
    return false;
  end if;

  select c.mode = 'adventure', c.settings ->> 'levelUpWhen' into in_adventure, level_when from public.campaigns c where c.id = hero.campaign_id;
  -- The campaign's own switch: levels in downtime only, whatever the setting rules say.
  if level_when = 'downtime' and in_adventure then
    return false;
  end if;

  -- A rules set that speaks of gates in a way not surely read here (a part, an id two packs have, a hidden section, a
  -- patch, a choice that can't be told, its own option among them): its gates hold nothing. One its option switches off
  -- has none.
  if exists (
    select 1
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    cross join lateral (select private.entry_whole(e.id) as data) w
    left join lateral jsonb_each(case when jsonb_typeof(w.data -> 'byOption') = 'object' then w.data -> 'byOption' else '{}'::jsonb end) o
      on jsonb_typeof(o.value) = 'object' and o.value ? 'levelUp'
    where cp.campaign_id = hero.campaign_id
      and (o.key is not null or w.data -> 'levelUp' ?| array['gates', 'when', 'byOption'])
      and private.rules_set_option_on(hero.campaign_id, w.data) is not false
      and (private.rules_set_option_on(hero.campaign_id, w.data) is null
        or w.data ? 'part'
        or w.data -> 'levelUp' is distinct from e.data -> 'levelUp'
        or w.data -> 'levelUp' ? 'byOption'
        or jsonb_typeof(w.data #> '{levelUp,when}') = 'object'
        or (o.key is not null and (o.key ~ '[,:]' or w.data -> 'byOption' is distinct from e.data -> 'byOption' or private.option_spec_on(hero.campaign_id, o.key) is null))
        or exists (
          select 1 from public.campaign_packs other
          join public.library_entries x on x.pack_id = other.pack_id and x.kind = 'rulesSet' and x.pack_entry_id = e.pack_entry_id
          where other.campaign_id = cp.campaign_id and other.pack_id <> cp.pack_id
        )
        or private.key_may_move(hero.campaign_id, 'rulesSet', '{}'::jsonb, 'levelUp'))
  ) then
    return true;
  end if;

  -- The top rules set that says (the app's levelGatesOf): its gates, or the older `when`.
  sets := private.campaign_rules_sets(hero.campaign_id);
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    level_up := sets -> i -> 'levelUp';
    if jsonb_typeof(level_up -> 'gates') = 'array' then
      gates := level_up -> 'gates';
      exit;
    elsif level_up ->> 'when' in ('downtime', 'anyTime') then
      gates := case when level_up ->> 'when' = 'downtime' then '[{"kind": "time"}]'::jsonb else '[]'::jsonb end;
      exit;
    end if;
  end loop;

  for gate in select g.value from jsonb_array_elements(gates) g loop
    spec := case jsonb_typeof(gate -> 'option')
      when 'array' then (select string_agg(o.value #>> '{}', ',') from jsonb_array_elements(gate -> 'option') o where jsonb_typeof(o.value) = 'string')
      when 'string' then gate ->> 'option' end;
    if private.stock_trim(coalesce(spec, '')) <> '' and private.option_spec_on(hero.campaign_id, spec) is not true then
      continue;
    end if;
    if gate ->> 'kind' = 'time' and in_adventure and level_when is distinct from 'anyTime' then
      return false;
    end if;
    if gate ->> 'kind' = 'requirement' then
      -- Training: done, or allowed and its weeks run on the campaign's clock. A week as the app may count it: the
      -- calendar's, never longer than seven days.
      units := private.campaign_units(hero.campaign_id, sets);
      week := least((units ->> 'week')::bigint, 7 * (units ->> 'day')::bigint);
      if not exists (
        select 1 from public.trainings t
        where t.actor_id = hero.id and t.level = level_needs_met.to_level and not t.undone
          and (t.state = 'done' or (t.state = 'allowed' and private.clock_now(hero.campaign_id) - t.started_clock >= t.weeks * week))
      ) then
        return false;
      end if;
    end if;
  end loop;
  return true;
end;
$$;

-- builds on: private.alignment_visible_to_all from 20261102200000_m5b_0c_creation_data.sql
-- As there, but a rules set an option switches off is left out; one that opens alignments to all counts only when its
-- option is surely on.
create or replace function private.alignment_visible_to_all(campaign uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select w.data ->> 'alignmentVisibility'
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    cross join lateral (select e.data || '{}'::jsonb as data offset 0) w
    where cp.campaign_id = campaign and w.data ? 'alignmentVisibility'
      and coalesce(private.rules_set_option_on(campaign, w.data), w.data ->> 'alignmentVisibility' = 'owner')
    order by (p.kind = 'homebrew') desc, cp.priority desc, cp.created_at desc
    limit 1
  ), 'all') <> 'owner';
$$;

-- builds on: private.score_keys from 20261108210000_m5b_sheet_changes_guard.sql
-- As there, but a rules set an option switches off is left out, and one the database can't tell of never hides the scores of
-- the set below it.
create or replace function private.score_keys(campaign uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  with sets as (
    select w.data -> 'abilities' as abilities, private.rules_set_option_on(campaign, w.data) as set_on,
      row_number() over (order by (p.kind = 'homebrew') desc, cp.priority desc, cp.created_at desc) as place
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    cross join lateral (select e.data || '{}'::jsonb as data offset 0) w
    where cp.campaign_id = campaign and jsonb_typeof(w.data -> 'abilities') = 'array' and jsonb_array_length(w.data -> 'abilities') > 0
      and private.rules_set_option_on(campaign, w.data) is not false
  ),
  top as (
    -- The top set's scores; the next ones' too, while the database can't tell whether those above count.
    select abilities from sets where place <= coalesce((select min(x.place) from sets x where x.set_on), place)
  ),
  named as (
    select case when jsonb_typeof(a) = 'string' then a #>> '{}' else a ->> 'key' end as key
    from top, jsonb_array_elements(top.abilities) a
  )
  select coalesce(array_agg(distinct k), '{}')
  from named, lateral (
    values (named.key),
      (left(trim(both '_' from regexp_replace(normalize(lower(named.key), NFKD), '[^a-z0-9]+', '_', 'g')), 36))
  ) as v(k)
  where named.key is not null and length(trim(named.key)) > 0 and length(k) > 0;
$$;
