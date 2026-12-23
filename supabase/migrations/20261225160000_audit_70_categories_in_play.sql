-- Which item categories start unidentified (07, itemCategories; hard rule 5) is read from the campaign's rules sets as
-- the campaign plays them: a rules set's hidden part laid over its readable part, then its `byOption` for the choices in
-- play (private.campaign_choices), each key read as the app reads it. A rules set whose own option (`option`, or the
-- older `onlyWithOption`) is off marks nothing, as in the app from #1971 on: the two go live together.
--
-- What it changes, plainly. An item handed out from now on is stored as its face, or identified, by the rules in play.
-- So are a player's read of the setting rules and the log's "is it masked?", which ask the same function. A line already
-- stored stays as it is.
--
-- A mark that a patch in play puts in such a list counts too, as in the app; a mark that a patch takes away still hides.
--
-- Read narrowly, for speed, as private.down_at is (#1347): each rules set is cut to the four keys read here. A list under
-- a key that is on takes the place of the set's own list, as a merge would give it.
--
-- Wider than the app's own reading in these cases, each on the side that hides. A category counts when any attached
-- rules set marks it, also one that another copy of the same id replaces in the stack, or one an update dropped and the
-- pack keeps (as before). With two keys on at once each one's list counts, since the stored set no longer has the file's
-- order. Where the database can't tell whether a key is on, its list counts beside the others.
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

-- Whether a `byOption` key is on, as the app's byOptionKeyOn reads it: one choice, or several between commas and any of
-- them the campaign's (of-12); a key with a part that names no choice is never on. Null when the database can't tell
-- (private.option_spec_on), and also when the pack's own choices, which the app lays over the campaign's for its rules
-- sets, give another answer than that function.
create function private.option_key_on(campaign uuid, key text, choices jsonb) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  is_on boolean;
  own_on boolean;
begin
  if exists (
    select 1 from unnest(string_to_array(option_key_on.key, ',')) part
    where private.stock_trim(part) not in ('', '=', ':') and private.stock_trim(part) !~ '[=:].'
  ) then
    return false;
  end if;
  is_on := private.option_spec_on(option_key_on.campaign, option_key_on.key);
  -- The pack's own reading: null when it holds no choice for any option the key names.
  select bool_or(option_key_on.choices ->> private.stock_trim(words[1]) = private.stock_trim(words[2])) into own_on
  from unnest(string_to_array(option_key_on.key, ',')) part
  cross join lateral regexp_match(part, '^([^=:]*)[=:](.*)$') words;
  return case when own_on is null or own_on = is_on then is_on end;
end;
$$;
revoke execute on function private.option_key_on(uuid, text, jsonb) from public, anon, authenticated;

create or replace function private.unidentified_categories(campaign uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct marked.id), '{}') from (
  select c ->> 'id' as id
  from public.campaign_packs cp
  join private.campaign_choices(campaign) ch on ch.pack_id = cp.pack_id
  join public.library_entries r on r.pack_id = cp.pack_id and r.kind = 'rulesSet'
  left join public.library_entry_secrets hidden on hidden.id = r.id
  -- The keys read, in one pass over the entry (a real rules set is large), the hidden part's over the readable part's.
  cross join lateral (
    select coalesce(h."itemCategories", v."itemCategories") as categories, coalesce(h."byOption", v."byOption") as by_option,
      coalesce(h.option, v.option) as option, coalesce(h."onlyWithOption", v."onlyWithOption") as only_with_option
    from jsonb_to_record(r.data) as v("itemCategories" jsonb, "byOption" jsonb, option jsonb, "onlyWithOption" jsonb)
    cross join jsonb_to_record(coalesce(hidden.data, '{}'::jsonb)) as h("itemCategories" jsonb, "byOption" jsonb, option jsonb, "onlyWithOption" jsonb)
  ) w
  cross join lateral (
    with keyed as materialized (
      select o.value -> 'itemCategories' as categories, private.option_key_on(campaign, o.key, ch.choices) as is_on
      from jsonb_each(case when jsonb_typeof(w.by_option) = 'object' then w.by_option else '{}'::jsonb end) o
      where jsonb_typeof(o.value) = 'object' and o.value ? 'itemCategories'
    )
    select k.categories from keyed k where k.is_on is distinct from false
    union all
    select w.categories where not exists (select 1 from keyed k where k.is_on)
  ) played
  cross join lateral jsonb_array_elements(case when jsonb_typeof(played.categories) = 'array' then played.categories else '[]'::jsonb end) c
  -- The option the rules set needs, as the app's specText has it: words, or a list of them (any of them).
  cross join lateral (
    select coalesce(nullif(private.option_spec_text(w.option), ''), private.option_spec_text(w.only_with_option)) as spec
  ) gate
  where cp.campaign_id = campaign and jsonb_typeof(c) = 'object' and (c -> 'unidentified') = 'true'::jsonb
    and jsonb_typeof(c -> 'id') = 'string'
    -- Off only when the database is sure (false): when it can't tell (null), the category still hides.
    and case when gate.spec = '' then true else private.option_spec_on(campaign, gate.spec) is distinct from false end
  union all
  -- The marks a patch in play puts in a rules set's list: in the value it sets or adds, or on the one category its path
  -- names, by id or by name.
  select marks.id
  from public.campaign_packs cp
  join private.campaign_choices(campaign) ch on ch.pack_id = cp.pack_id
  join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
  left join public.library_entry_secrets hidden on hidden.id = p.id
  cross join lateral (
    select coalesce(hidden.data -> 'match', p.data -> 'match') ->> 'kind' as kind, coalesce(hidden.data ->> 'byOption', p.data ->> 'byOption') as by_option,
      coalesce(hidden.data -> 'change', p.data -> 'change') as change
  ) w
  cross join lateral jsonb_each(case when jsonb_typeof(w.change) = 'object' then w.change else '{}'::jsonb end) t(path, value)
  cross join lateral (
    select m #>> '{}' as id from jsonb_path_query(t.value, '$.** ? (@.unidentified == true).id') m where jsonb_typeof(m) = 'string'
    union all
    select named.id
    from (select regexp_match(t.path, '\[\s*(id|name)\s*=\s*([^\]]*?)\s*\]') as step) s
    cross join lateral (
      select s.step[2] as id where s.step[1] = 'id'
      union all
      select l ->> 'id'
      from public.campaign_packs op
      join public.library_entries o on o.pack_id = op.pack_id and o.kind = 'rulesSet'
      cross join lateral jsonb_path_query(private.entry_whole(o.id), '$.**.itemCategories[*]') l
      where s.step[1] = 'name' and op.campaign_id = campaign and private.stock_trim(l ->> 'name') = s.step[2]
    ) named
    where t.value = 'true'::jsonb and private.stock_trim(split_part(t.path, '].', 2)) = 'unidentified'
      or (t.value -> 'unidentified') = 'true'::jsonb
  ) marks
  where cp.campaign_id = campaign and private.stock_trim(w.kind) = 'rulesSet'
    and private.stock_trim(split_part(split_part(t.path, '.', 1), '[', 1)) = 'itemCategories'
    and private.option_key_on(campaign, w.by_option, ch.choices) is distinct from false
  ) marked
  where marked.id is not null;
$$;
revoke execute on function private.unidentified_categories(uuid) from public, anon;
grant execute on function private.unidentified_categories(uuid) to authenticated, service_role;

-- realtime-ok: only the campaigns whose answer changes (a rules set with such a list under an option, or kept for the GM), once.
select private.bump_seen_revs(array(
  select b.id from categories_before b where b.ids is distinct from private.unidentified_categories(b.id)
));
