-- Which item categories start unidentified (07, itemCategories; hard rule 5) is read from the campaign's rules sets as
-- the campaign plays them: a rules set's hidden part laid over its readable part, then its `byOption` for the choices in
-- play (private.rules_with_choices, private.campaign_choices), as private.campaign_rules_sets reads every other rule.
-- A rules set whose own option (`option`, or the older `onlyWithOption`) is off marks nothing.
--
-- What it changes, plainly. An item handed out from now on is stored as its face, or identified, by the rules in play.
-- So are a player's read of the setting rules and the log's "is it masked?", which ask the same function. A line already
-- stored stays as it is.
--
-- Read narrowly, for speed, as private.down_at is (#1347): each rules set is cut to the four keys read here before the
-- choices are applied. The answer is the same: the merge takes `itemCategories` from the set's own list and from that
-- key of each `byOption` value only.
--
-- Still wider than the app's own reading in two cases, both on the side that hides: a category counts when any attached
-- rules set marks it, also one that another copy of the same id replaces in the stack, or one an update dropped and the
-- pack keeps. As before.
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

create or replace function private.unidentified_categories(campaign uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct c ->> 'id'), '{}')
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
    select private.rules_with_choices(
      jsonb_build_object(
        'itemCategories', w.categories,
        'byOption', case when jsonb_typeof(w.by_option) = 'object' then (
          select jsonb_object_agg(o.key, jsonb_build_object('itemCategories', o.value -> 'itemCategories'))
          from jsonb_each(w.by_option) o
          where jsonb_typeof(o.value) = 'object' and o.value ? 'itemCategories'
        ) end),
      ch.choices) -> 'itemCategories' as categories
  ) played
  cross join lateral jsonb_array_elements(case when jsonb_typeof(played.categories) = 'array' then played.categories else '[]'::jsonb end) c
  -- The option the rules set needs, as the app's specText has it: words, or a list of them (any of them).
  cross join lateral (
    select coalesce(nullif(private.option_spec_text(w.option), ''), private.option_spec_text(w.only_with_option)) as spec
  ) gate
  where cp.campaign_id = campaign and jsonb_typeof(c) = 'object' and (c -> 'unidentified') = 'true'::jsonb
    and jsonb_typeof(c -> 'id') = 'string'
    -- Off only when the database is sure (false): when it can't tell (null), the category still hides.
    and case when gate.spec = '' then true else private.option_spec_on(campaign, gate.spec) is distinct from false end;
$$;
revoke execute on function private.unidentified_categories(uuid) from public, anon;
grant execute on function private.unidentified_categories(uuid) to authenticated, service_role;

-- realtime-ok: only the campaigns whose answer changes (a rules set with such a list under an option, or kept for the GM), once.
select private.bump_seen_revs(array(
  select b.id from categories_before b where b.ids is distinct from private.unidentified_categories(b.id)
));
