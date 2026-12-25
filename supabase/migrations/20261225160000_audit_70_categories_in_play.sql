-- Which item categories start unidentified (07, itemCategories; hard rule 5) is read from the campaign's rules sets as
-- the campaign plays them: a rules set's hidden part laid over its readable part, then its `byOption` for the choices in
-- play (private.campaign_choices), each key read as the app reads it. A rules set whose own option (`option`, or the
-- older `onlyWithOption`) is off marks nothing, as in the app from #1971 on: the two go live together.
--
-- What it changes, plainly. An item handed out from now on is stored as its face, or identified, by the rules in play.
-- So are a player's read of the setting rules and the log's "is it masked?", which ask the same function. A line already
-- stored stays as it is.
--
-- Read narrowly, for speed, as private.down_at is (#1347): each rules set is cut to the four keys read here. A list under
-- a key that is on takes the place of the set's own list, as a merge would give it.
--
-- Wider than the app's own reading in these cases, each on the side that hides. A category counts when any attached
-- rules set marks it, also one that another copy of the same id replaces in the stack, or one an update dropped and the
-- pack keeps (as before). With two keys on at once each one's list counts, since the stored set no longer has the file's
-- order. Where the database can't tell whether a key is on, its list counts beside the others.
-- A patch in play that changes such a list, or a `byOption`: each mark it puts there counts, whichever entry it matches
-- and whether its key is on or not, and a mark it takes away still hides. So does each mark in a list written as a
-- section with choices of its own (`{ default, byOption }`). Where a patch, in play or not, sets the whole `byOption` or
-- a whole key, or takes a key's list away or makes a section of it, the set's own list counts beside the key's. A mark
-- that a patch puts on a category by name counts for each category written with that name, or given it by any patch.
--
-- Same signature, security settings and grants. One bump of the seen stamp of each campaign whose answer changes, so a
-- device that holds the setting rules reads them again. Drops, renames and deletes no data; no stored line changes.
-- builds on: private.unidentified_categories from 20261122100000_k22_unidentified_face.sql

create temporary table categories_before on commit drop as
  select c.id, private.unidentified_categories(c.id) as ids from public.campaigns c;

-- An entry's option spec as words: the words themselves, or a list of them joined with commas; '' for none.
create function private.option_spec_text(value jsonb) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(private.stock_trim(t.v #>> '{}'), ',' order by t.n), '')
  from jsonb_array_elements(case when jsonb_typeof(value) = 'array' then value else jsonb_build_array(value) end) with ordinality t(v, n)
  where jsonb_typeof(t.v) = 'string' and private.stock_trim(t.v #>> '{}') <> '';
$$;
revoke execute on function private.option_spec_text(jsonb) from public, anon, authenticated;

-- In plpgsql, so that it is planned once for all the rows of a read (#1726).
create or replace function private.unidentified_categories(campaign uuid) returns text[]
language plpgsql stable security definer set search_path = '' as $$
begin
  return (
  -- The rules sets' keys read, in one pass over the entry (a real rules set is large), the hidden part's over the
  -- readable part's.
  with recursive sets as materialized (
    select r.id, cp.pack_id, coalesce(h."itemCategories", v."itemCategories") as categories,
      case when jsonb_typeof(coalesce(h."byOption", v."byOption")) = 'object' then coalesce(h."byOption", v."byOption") else '{}'::jsonb end as by_option,
      -- The option the rules set needs, as the app's specText has it: words, or a list of them (any of them).
      coalesce(nullif(private.option_spec_text(coalesce(h.option, v.option)), ''), private.option_spec_text(coalesce(h."onlyWithOption", v."onlyWithOption"))) as needs
    from public.campaign_packs cp
    join public.library_entries r on r.pack_id = cp.pack_id and r.kind = 'rulesSet'
    left join public.library_entry_secrets hidden on hidden.id = r.id
    cross join jsonb_to_record(r.data) as v("itemCategories" jsonb, "byOption" jsonb, option jsonb, "onlyWithOption" jsonb)
    cross join jsonb_to_record(coalesce(hidden.data, '{}'::jsonb)) as h("itemCategories" jsonb, "byOption" jsonb, option jsonb, "onlyWithOption" jsonb)
    where cp.campaign_id = campaign
  ), changes as materialized (
    -- What a patch changes in a rules set's list, or in its `byOption`.
    select cp.pack_id, w.by_option, private.stock_trim(t.path) as path, t.value
    from public.campaign_packs cp
    join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
    left join public.library_entry_secrets hidden on hidden.id = p.id
    cross join lateral (
      select coalesce(hidden.data -> 'match', p.data -> 'match') ->> 'kind' as kind, coalesce(hidden.data ->> 'byOption', p.data ->> 'byOption') as by_option,
        coalesce(hidden.data -> 'change', p.data -> 'change') as change
    ) w
    cross join lateral jsonb_each(case when jsonb_typeof(w.change) = 'object' then w.change else '{}'::jsonb end) t(path, value)
    where cp.campaign_id = campaign and private.stock_trim(w.kind) = 'rulesSet'
      and private.stock_trim(split_part(split_part(t.path, '.', 1), '[', 1)) in ('itemCategories', 'byOption')
  ), asked as materialized (
    -- Each choice asked about: a `byOption` key (a patch's too), or an option that a rules set needs.
    select s.pack_id, o.key as spec, true as is_key from sets s cross join lateral jsonb_each(s.by_option) o
    where jsonb_typeof(o.value) = 'object' and (o.value ? 'itemCategories' or o.value ? 'byOption')
    union
    select t.pack_id, t.by_option, true from changes t where t.by_option is not null
    union
    select s.pack_id, s.needs, false from sets s where s.needs <> ''
  ), chosen as materialized (
    select c.pack_id, c.choices from private.campaign_choices(campaign) c where exists (select 1 from asked)
  ), options as materialized (
    -- The campaign's options, each with its choice, and whether the database can't tell it: the rule of
    -- private.option_spec_on, worked out once for all the questions.
    select o.pack_entry_id as id, max(c.choices ->> o.pack_entry_id) as choice,
      count(*) > 1 or not coalesce(bool_and(not o.data ?| array['requires', 'extends', 'part']
        and (c.choices ->> o.pack_entry_id is null or o.data -> 'choices' @> jsonb_build_array(jsonb_build_object('id', c.choices ->> o.pack_entry_id)))), true) as unsure
    from chosen c join public.library_entries o on o.pack_id = c.pack_id and o.kind = 'option'
    group by o.pack_entry_id
  ), answers as materialized (
    -- Whether each is on; null when the database can't tell. One choice, or several between commas and any of them the
    -- campaign's (of-12). A `byOption` key with a part that names no choice is never on, as in the app's byOptionKeyOn
    -- (null for another pack's option with none); and the app lays the pack's own choices over the campaign's for a
    -- rules set's keys, so where the two give different answers for a part the database can't tell. Nor can it for a
    -- need that names no option.
    select a.pack_id, a.spec, a.is_key,
      case
        when a.is_key and bool_or(p.names_none) then false
        when a.is_key and bool_or(p.blank_choice or (p.own_on is not null and p.own_on is distinct from p.is_on)) then null
        when not a.is_key and not bool_or(p.names_option) then null
        when bool_or(p.is_on) then true
        when bool_or(p.unsure) then null
        else false
      end as is_on
    from asked a
    join chosen c on c.pack_id = a.pack_id
    cross join lateral (
      select private.stock_trim(part) not in ('', '=', ':') and private.stock_trim(part) !~ '[=:].' as names_none,
        c.choices ->> private.stock_trim(w.words[1]) = private.stock_trim(w.words[2]) as own_on,
        w.other_pack and private.stock_trim(part) ~ '=$' as blank_choice,
        w.other_pack or private.stock_trim(w.words[1]) <> '' as names_option,
        w.other_pack or coalesce(o.unsure, false) as unsure,
        not w.other_pack and not coalesce(o.unsure, false) and coalesce(o.choice = coalesce(nullif(private.stock_trim(w.words[2]), ''), 'on'), false) as is_on
      from unnest(string_to_array(a.spec, ',')) part
      cross join lateral (select regexp_match(part, '^([^=:]*)[=:]?(.*)$') as words, part ~ '^[^=]*:.*=' as other_pack) w
      left join options o on o.id = private.stock_trim(w.words[1])
    ) p
    group by a.pack_id, a.spec, a.is_key
  ), written_names as materialized (
    -- Each category's name with its id, for a patch that names one so: as a rules set or a patch writes it.
    select private.stock_trim(c ->> 'name') as name, c -> 'id' as id
    from (select jsonb_build_array(s.categories, s.by_option) as written from sets s union all select t.value from changes t) w
    cross join lateral jsonb_path_query(w.written, '$.** ? (@.id != null)') c
    where jsonb_typeof(c) = 'object' and c ? 'name' and exists (select 1 from changes t where t.path like '%[%=%')
    union
    select private.stock_trim(t.value #>> '{}'), to_jsonb(private.stock_trim(step[1]))
    from changes t
    cross join lateral regexp_match(t.path, '\[\s*id\s*=([^\]]*)\]\s*\.\s*name\s*$') step
    where jsonb_typeof(t.value) = 'string' and step is not null
  ), names as (
    -- And each name that a patch gives in place of an older name.
    select w.name, w.id from written_names w
    union
    select private.stock_trim(t.value #>> '{}'), n.id
    from names n
    join changes t on jsonb_typeof(t.value) = 'string'
    cross join lateral regexp_match(t.path, '\[\s*name\s*=([^\]]*)\]\s*\.\s*name\s*$') step
    where step is not null and private.stock_trim(step[1]) = n.name
  ), marked as (
    -- 1. The rules sets' own lists.
    select c -> 'id' as id
    from sets s
    cross join lateral (
      with keyed as materialized (
        select o.key, o.value as override, a.is_on
        from jsonb_each(s.by_option) o
        join answers a on a.pack_id = s.pack_id and a.spec = o.key and a.is_key
        where jsonb_typeof(o.value) = 'object' and a.is_on is distinct from false
      )
      select k.override -> 'itemCategories' as categories from keyed k
      union all
      select jsonb_build_object('byOption', k.override -> 'byOption') from keyed k where k.override ? 'byOption'
      union all
      -- The set's own list, unless a key that is surely on takes its place and no patch may take that key's list away.
      select s.categories
      where not exists (
        select 1 from keyed k
        where k.is_on and jsonb_typeof(k.override -> 'itemCategories') = 'array'
          and not exists (
            select 1 from changes t
            -- The steps as the app matches them: exactly. A patch elsewhere under the key leaves the list as it is.
            where t.path in ('byOption', 'byOption.' || k.key)
              or (t.path = 'byOption.' || k.key || '.itemCategories'
                and (t.value = 'null'::jsonb or (jsonb_typeof(t.value) = 'object' and not t.value ?| array['append', 'remove'])))
          )
      )
    ) played
    cross join lateral (
      select e from jsonb_array_elements(case when jsonb_typeof(played.categories) = 'array' then played.categories else '[]'::jsonb end) e
      union all
      -- A list written as a section with choices of its own: each mark in it counts.
      select e from jsonb_path_query(case when jsonb_typeof(played.categories) = 'object' then played.categories else '{}'::jsonb end, '$.** ? (@.unidentified == true)') e
    ) m(c)
    where jsonb_typeof(c) = 'object' and (c -> 'unidentified') = 'true'::jsonb
      -- Off only when the database is sure (false): when it can't tell (null), the category still hides.
      and not exists (select 1 from answers a where a.pack_id = s.pack_id and a.spec = s.needs and not a.is_key and a.is_on is false)
    union all
    -- 2. The marks in a value that a patch in play sets or adds.
    select e -> 'id'
    from changes t
    cross join lateral jsonb_path_query(t.value, '$.** ? (@.unidentified == true)') e
    where jsonb_typeof(e) = 'object'
      and exists (select 1 from answers a where a.pack_id = t.pack_id and a.spec = t.by_option and a.is_key and a.is_on is distinct from false)
    union all
    -- 3. The one category that a patch's path names, by id or by name, when it is marked there; and its new id, when the
    -- patch gives it one.
    select named.id
    from changes t
    cross join lateral regexp_match(t.path, '\[([^=\]]*)=([^\]]*)\]\s*(\.\s*(unidentified|id)\s*)?$') step
    cross join lateral (
      select to_jsonb(private.stock_trim(step[2])) as id where step[4] is distinct from 'id' and private.stock_trim(step[1]) = 'id'
      union all
      select n.id from names n
      where step[4] is distinct from 'id' and private.stock_trim(step[1]) = 'name' and n.name = private.stock_trim(step[2])
      union all
      select t.value where step[4] = 'id'
    ) named
    where (step[4] = 'id' or (step[4] = 'unidentified' and t.value = 'true'::jsonb) or (step[4] is null and (t.value -> 'unidentified') = 'true'::jsonb))
      and exists (select 1 from answers a where a.pack_id = t.pack_id and a.spec = t.by_option and a.is_key and a.is_on is distinct from false)
  )
  select coalesce(array_agg(distinct m.id #>> '{}'), '{}') from marked m where jsonb_typeof(m.id) = 'string'
  );
end;
$$;
revoke execute on function private.unidentified_categories(uuid) from public, anon;
grant execute on function private.unidentified_categories(uuid) to authenticated, service_role;

-- realtime-ok: only the campaigns whose answer changes (a list under an option, kept for the GM or marked by a patch, or
-- a rules set whose own option is off), once.
select private.bump_seen_revs(array(
  select b.id from categories_before b where b.ids is distinct from private.unidentified_categories(b.id)
));
