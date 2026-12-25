-- Link marks in what players are sent (#2103, #2072; hard rule 5; docs/07-content-packs.md, Links).
--
-- The rule. A pack's text may hold link marks, `[[kind:id|label]]`. A player's read keeps a mark only when it names an
-- entry that same player reads, by its true name, in that campaign, and is of a kind a player's screen opens. Any other
-- mark is its label (private.plain_link_text, as in the other reads for players). The GM reads every mark as written.
--
-- What it changes, plainly.
--   1. Four small functions. private.links_open_to_players says which marks a player keeps: the one place that names the
--      kinds (an item today; pp-10). private.link_targets lists what a text's marks name. private.player_link_text and
--      private.player_link_marks turn every other mark into its words, in a text and through a JSON value (its keys too).
--   2. A small index: the entries whose data holds a mark. Most packs have few, and a player's read of the setting asks
--      for them alone, so it does not look through every entry's text (#1314 made that read fast).
--   3. private.library_read (public.campaign_library and public.campaign_rules read it): a player's rows follow the rule.
--      A name is always plain words, and an unidentified item's face holds no mark at all.
--   4. public.campaign_rules: when the party comes to know an item, a device that holds the pack is also sent the
--      entries whose marks name that item, so the mark opens there. Such an entry replaces the held one by its row id,
--      as the item itself does, in the app copies already open too.
--   5. public.campaign_calendars and public.campaign_exceptions: an entry's words and names go out as plain words.
--   6. The read rule of public.library_entries: a member no longer reads straight from the table an entry that holds a
--      mark. Every app copy reads a player's setting through the functions above, which send that entry. A row without
--      a mark, the pack's owner and the GM are as before.
--   7. private.weather_reading (#2072): the row's words are plain before they are stored, and cut after that. A row with
--      no words left is no row. Weather stored before stays as it is.
--   8. The seen stamp of each campaign using a pack with a mark moves once, so its devices read the setting again and
--      drop the copy they hold. No other row is written; nothing is dropped, renamed or deleted but the read rule, which
--      is made again.
-- Same names, arguments, answers and grants for every function that was there.

-- builds on: private.library_read from 20261226021528_rules_read_lists_once.sql
-- builds on: public.campaign_rules from 20261217130000_sb3c_1314_secrets_by_pack.sql
-- builds on: public.campaign_calendars from 20261030140000_m5_calendar_followups.sql
-- builds on: public.campaign_exceptions from 20261225170000_audit_82_exceptions_follow_the_entry.sql
-- builds on: private.weather_reading from 20261031090000_m5b_weather_roll.sql

-- 1. The rule -----------------------------------------------------------------------------------------------------------

-- What the marks in a text name, each once, as `kind:id`: the kind as written, the id with its blanks trimmed. A mark that
-- names a pack too (`kind:pack:id`) is not listed, so no player keeps one: its pack part would go out unread, and no
-- player's screen opens it. A mark inside another mark's label is listed. An id ends at a bracket or a quote, so a mark
-- nobody closed takes in neither the next mark nor the next field.
create function private.link_targets(body text) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct m[1] || ':' || private.stock_trim(m[2])), '{}')
  from regexp_matches(body, '\[\[([A-Za-z]+):([^][|":]+)(?=[]|])', 'g') m;
$$;
revoke execute on function private.link_targets(text) from public, anon;
grant execute on function private.link_targets(text) to authenticated, service_role;

-- Which of these targets (`kind:id`) a player of this campaign may open: the one place that names the kinds. `open_items`
-- is the campaign's private.items_open_in, which the caller has already read.
--   item: the players read the item, a pack in use holds it, and in none of them does it start unidentified (a masked
--   item's row says its face, never what it is).
-- To add a kind (a spell, say): a `union all` below, with the same test. Every entry of that kind and id in the
-- campaign's packs is one its players read, by its true name; and a player's screen opens it.
create function private.links_open_to_players(campaign uuid, targets text[], open_items text[]) returns text[]
language sql stable security definer set search_path = '' as $$
  with named as materialized (
    select distinct u.target, split_part(u.target, ':', 1) as kind, substr(u.target, strpos(u.target, ':') + 1) as entry
    from unnest(targets) u(target)
  ), marked as materialized (
    -- The categories whose items start unidentified, worked out once for all the targets.
    select private.unidentified_categories(campaign) as categories
  )
  select coalesce(array_agg(o.target), '{}')
  from (
    select n.target
    from named n
    join public.library_entries e on e.kind = 'item' and e.pack_entry_id = n.entry
      and e.pack_id in (select cp.pack_id from public.campaign_packs cp where cp.campaign_id = campaign)
    left join public.library_entry_secrets s on s.id = e.id
    where n.kind = 'item' and n.entry in (select i.item from unnest(open_items) i(item))
    group by n.target
    having bool_and(not private.is_masked(e.data || coalesce(s.data, '{}'::jsonb), (select m.categories from marked m)))
  ) o;
$$;
revoke execute on function private.links_open_to_players(uuid, text[], text[]) from public, anon, authenticated;

-- A text as a player reads it: a mark whose target is in `open_links` stays (not one with another mark in its label), and
-- any other is its words. The marks that stay are set aside between two control characters while private.plain_link_text
-- reads the rest. A mark's target is read as private.link_targets reads it. The blanks beside a mark's colons go first:
-- that function cuts a mark nobody closed at its next blank, and an id after one would stay.
create function private.player_link_text(body text, open_links text[]) returns text
language plpgsql immutable set search_path = '' as $$
declare
  done text := body;
  m text[];
begin
  if done is null or strpos(done, '[[') = 0 then
    return done;
  end if;
  done := translate(done, chr(1) || chr(2), '');
  done := regexp_replace(done, '(\[\[[A-Za-z]+:)[[:space:]]+', '\1', 'g');
  done := regexp_replace(done, '(\[\[[A-Za-z]+:[^][|:[:space:]]*)[[:space:]]*:[[:space:]]*', '\1:', 'g');
  if cardinality(open_links) > 0 then
    for m in select distinct x from regexp_matches(done, '\[\[([A-Za-z]+):([^][|":]+)(\|[^]]*)?\]\]', 'g') x loop
      if coalesce(strpos(m[3], '[['), 0) = 0
        and m[1] || ':' || private.stock_trim(m[2]) = any (open_links) then
        done := replace(done, '[[' || m[1] || ':' || m[2] || coalesce(m[3], '') || ']]', chr(1) || m[1] || ':' || m[2] || coalesce(m[3], '') || chr(2));
      end if;
    end loop;
    return replace(replace(private.plain_link_text(done), chr(1), '[['), chr(2), ']]');
  end if;
  return private.plain_link_text(done);
end;
$$;
revoke execute on function private.player_link_text(text, text[]) from public, anon, authenticated;

-- The same through a JSON value: each string and each key. A part with no mark goes back as it is, unread.
create function private.player_link_marks(body jsonb, open_links text[]) returns jsonb
language plpgsql immutable set search_path = '' as $$
begin
  if body is null or strpos(body::text, '[[') = 0 then
    return body;
  end if;
  case jsonb_typeof(body)
    when 'string' then
      return to_jsonb(private.player_link_text(body #>> '{}', open_links));
    when 'array' then
      return (select jsonb_agg(private.player_link_marks(e.value, open_links) order by e.at) from jsonb_array_elements(body) with ordinality e(value, at));
    else
      return (select jsonb_object_agg(private.player_link_text(e.key, open_links), private.player_link_marks(e.value, open_links)) from jsonb_each(body) e);
  end case;
end;
$$;
revoke execute on function private.player_link_marks(jsonb, text[]) from public, anon, authenticated;

-- 2. The entries with a mark ---------------------------------------------------------------------------------------------

-- A mark starts `[[kind:`: a list in a list is `[[` too in the JSON, and is none.
create index library_entries_with_links on public.library_entries (pack_id) where data::text ~ '\[\[[A-Za-z]+:';

-- 3. The setting's read --------------------------------------------------------------------------------------------------

-- As in 20261226021528_rules_read_lists_once.sql, plus `linked`, `open_links` and the rule's two
-- functions round a player's name and data. `faces` is the old lateral join's work, done once for each item and for items
-- alone: the same rows, in less time, which pays for the rule.
create or replace function private.library_read(campaign uuid, packs uuid[], after_id uuid, page_size integer)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  with by_entry as materialized (
    -- The kinds whose answer reads the entry's data, so they are asked about entry by entry (keep pack gaps KG-2: a
    -- condition's gmOnly list). A kind whose answer comes to read its data joins this list.
    select b.kind from (values ('patch'), ('condition')) b(kind)
  ), open_items as materialized (
    select o.item
    from private.items_open_in(campaign) o(item)
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), kinds as materialized (
    -- The kinds of the packs read, once (materialized: kept apart, so the next step runs once per kind).
    select distinct e.kind
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign and (packs is null or cp.pack_id = any (packs))
  ), facing as materialized (
    -- The kinds a player may read, asked once per kind: for every kind but those of `by_entry`,
    -- private.player_facing_entry's answer depends on the kind alone.
    select k.kind from kinds k
    where k.kind not in (select b.kind from by_entry b) and private.player_facing_entry(k.kind, null)
  ), masking as materialized (
    select private.unidentified_categories(campaign) as categories
    where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
  ), marks as materialized (
    -- For a player: the categories that start unidentified, once for each campaign that holds one of the packs read (this
    -- one first), for the rule changes below. No more lists than there are rule changes on items to ask with; a campaign
    -- left out is asked there.
    select jsonb_object_agg(h.campaign_id, to_jsonb(case when h.campaign_id = campaign then (select m.categories from masking m)
      else private.unidentified_categories(h.campaign_id) end)) as lists
    from (
      select held.campaign_id
      from (
        select distinct cp.campaign_id
        from public.campaign_packs mine
        join public.campaign_packs cp on cp.pack_id = mine.pack_id
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
      ) held
      where (select private.is_member(campaign)) and not (select private.is_gm(campaign))
      order by held.campaign_id <> campaign, held.campaign_id
      limit (
        select count(*)
        from public.campaign_packs mine
        join public.library_entries p on p.pack_id = mine.pack_id and p.kind = 'patch'
        where mine.campaign_id = campaign and (packs is null or mine.pack_id = any (packs))
          and p.data -> 'match' ->> 'kind' = 'item'
      )
    ) h
  ), rows_read as materialized (
    select e.id, e.pack_id, e.kind, e.pack_entry_id, e.name, e.data, e.removed
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (select private.is_member(campaign))
      and (packs is null or cp.pack_id = any (packs))
      and (after_id is null or e.id > after_id)
      and (
        (select private.is_gm(campaign))
        or (case when e.kind in (select b.kind from by_entry b) then private.player_facing_entry(e.kind, e.data)
              else e.kind in (select f.kind from facing f) end
          and case e.kind
            when 'item' then e.pack_entry_id in (select o.item from open_items o)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data, (select k.lists from marks k))
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (e.kind = 'table' and (e.data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(e.data))
        -- LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
        or (e.kind = 'gmReferencePanel' and private.panel_open_to_players(e.data))
      )
    order by e.id
    -- null: every row (the rules read); public.campaign_library holds its own page to 1 to 1,000.
    limit page_size
  ), linked as materialized (
    -- The entries with a link mark, through the index library_entries_with_links. Only for a player, as `masking`.
    select e.id
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id
    where cp.campaign_id = campaign
      and (packs is null or cp.pack_id = any (packs))
      and e.data::text ~ '\[\[[A-Za-z]+:'
      and exists (select 1 from masking)
  ), open_links as materialized (
    -- What the rows' marks name that a player may open: asked once for the whole read.
    select private.links_open_to_players(campaign,
      (select array_agg(distinct t.target) from rows_read r cross join lateral unnest(private.link_targets(r.data::text)) t(target)
       where r.id in (select k.id from linked k)),
      (select array_agg(o.item) from open_items o)) as targets
    where exists (select 1 from linked)
  ), faces as materialized (
    -- The unidentified items among the rows, for a player: the whole entry its face is made of, put together once for
    -- each item (`offset 0` keeps the planner from writing it out again at each use).
    select w.id, w.whole,
      -- The category the face shows: its magic word taken off while the item is magic, as private.item_face_data does.
      case when private.is_magic(w.whole, w.category) then private.face_category(w.category) else w.category end as name_category
    from masking m
    cross join lateral (
      select r.id, r.data ->> 'category' as category, r.data || coalesce(s.data, '{}'::jsonb) as whole
      from rows_read r
      left join public.library_entry_secrets s on s.id = r.id
      where r.kind = 'item'
      offset 0
    ) w
    where private.is_masked(w.whole, m.categories)
  ), singulars as materialized (
    -- One read of the category's word per category read, not one per item. Only for a player (`masking` is empty for
    -- the GM and for someone outside the campaign, who get no face).
    -- Each category read and its face (fix 3: a hidden magic item is named by its face's word).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (
      select distinct x.category
      from rows_read r
      cross join lateral (values (r.data ->> 'category'), (private.face_category(r.data ->> 'category'))) x(category)
      where r.kind = 'item'
    ) c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else the word of the category its face shows (the face's
    -- of a magic item, fix 3). A player reads a name as plain words (#2103).
    case when f.id is not null then left(private.player_link_text(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''), -- btrim-ok: copied unchanged from public.campaign_library (20261213020000); private.stock_trim would change the rows sent.
           (select sg.singular from singulars sg where sg.category is not distinct from f.name_category)), '{}'), 200)
         when strpos(r.name, '[[') > 0 and exists (select 1 from masking) then private.player_link_text(r.name, '{}')
         else r.name end,
    case when f.id is not null then private.player_link_marks(private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed')), '{}')
         when r.id in (select k.id from linked k) then private.player_link_marks(r.data, (select l.targets from open_links l))
         else r.data end,
    r.removed
  from rows_read r
  left join faces f on f.id = r.id
  order by r.id;
$$;
revoke execute on function private.library_read(uuid, uuid[], uuid, integer) from public, anon;
grant execute on function private.library_read(uuid, uuid[], uuid, integer) to authenticated, service_role;

-- 4. The rules read ------------------------------------------------------------------------------------------------------

-- As in 20261217130000_sb3c_1314_secrets_by_pack.sql, plus in `told`: the entries whose marks name an item made known.
create or replace function public.campaign_rules(campaign uuid, held jsonb default '[]'::jsonb, known bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  links jsonb;
  seen bigint;
  known_now bigint;
  sent uuid[];
  new_items text[] := '{}';
  new_links text[] := '{}';
  unsent uuid[] := '{}';
  answer jsonb;
begin
  -- The packs, as the device's read of campaign_packs with its pack embedded (a pack the reader may not read: null).
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', cp.id, 'campaign_id', cp.campaign_id, 'pack_id', cp.pack_id, 'option_choices', cp.option_choices,
      'priority', cp.priority,
      'packs', case when p.id is null then null else jsonb_build_object(
        'name', p.name, 'version', p.version, 'kind', p.kind, 'campaign_id', p.campaign_id, 'extra_meta', p.extra_meta,
        'content_rev', p.content_rev, 'format_version', p.format_version) end
    ) order by cp.id), '[]'::jsonb)
  into links
  from public.campaign_packs cp
  left join public.packs p on p.id = cp.pack_id
  where cp.campaign_id = campaign;

  select r.seen_rev, r.known_rev into seen, known_now from public.campaign_rules_revs r where r.campaign_id = campaign;
  seen := coalesce(seen, 0);
  known_now := coalesce(known_now, 0);

  -- Every linked pack but those the device holds under the same stamps (compared as JSON values: a malformed `held`
  -- matches nothing, so the pack is sent).
  select coalesce(array_agg(l.value ->> 'pack_id' order by l.value ->> 'pack_id'), '{}')::uuid[]
  into sent
  from jsonb_array_elements(links) l
  where not exists (
    select 1
    from jsonb_array_elements(case when jsonb_typeof(held) = 'array' then held else '[]'::jsonb end) h
    where h.value -> 'pack' = l.value -> 'pack_id'
      and h.value -> 'content_rev' = coalesce(l.value -> 'packs' -> 'content_rev', '0'::jsonb)
      and h.value -> 'seen_rev' = to_jsonb(seen)
  );

  -- What was made known since the device's stamp (known_items' own read rule: members only), and the packs not sent
  -- whole, where its entries are looked for.
  if known is not null and known < known_now then
    select coalesce(array_agg(k.item_id order by k.item_id), '{}'), coalesce(array_agg('item:' || k.item_id), '{}') into new_items, new_links
    from public.known_items k
    where k.campaign_id = campaign and k.known_rev > known;
    select coalesce(array_agg(l.value ->> 'pack_id' order by l.value ->> 'pack_id'), '{}')::uuid[] into unsent
    from jsonb_array_elements(links) l
    where not ((l.value ->> 'pack_id')::uuid = any (sent));
  end if;

  with sent_rows as materialized (
    -- The entries of the packs sent, in one pass (read only when a pack is sent).
    select l.id, l.pack_id, l.kind, l.pack_entry_id, l.name, l.data, l.removed
    from private.library_read(campaign, sent, null, null) l
    where cardinality(sent) > 0
  ), told as materialized (
    -- From the packs not sent whole: each item made known, each patch naming one, and each entry whose link marks name
    -- one (#2103: a player's mark to it was its label until now), as this person may read it.
    select l.id, l.pack_id, l.kind, l.pack_entry_id, l.name, l.data, l.removed
    from private.library_read(campaign, unsent, null, null) l
    where cardinality(new_items) > 0 and cardinality(unsent) > 0
      and (l.kind = 'item' and l.pack_entry_id = any (new_items)
        or l.kind = 'patch' and l.data -> 'match' ->> 'kind' = 'item' and private.patch_ids(l.data) && new_items
        or strpos(l.data::text, '[[') > 0 and private.link_targets(l.data::text) && new_links)
  ), hidden_parts as (
    -- The hidden parts this person may read (library_entry_secrets' own read rule), each read led by an index: of an
    -- entry sent, from the packs sent (by pack); of an entry in `known` (by id). `union`: a part in both is sent once.
    select s.id, s.data
    from public.library_entry_secrets s
    where s.pack_id = any (sent) and s.id in (select r.id from sent_rows r)
    union
    select s.id, s.data
    from public.library_entry_secrets s
    where s.id in (select t.id from told t)
  )
  select jsonb_build_object(
    'links', links,
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from public.campaign_exceptions(campaign) x),
    'seen_rev', seen,
    'sent', to_jsonb(sent),
    'entries', (select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb) from sent_rows r),
    'secrets', (select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'data', h.data) order by h.id), '[]'::jsonb) from hidden_parts h),
    'calendars', (select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]'::jsonb) from public.campaign_calendars(campaign) c),
    'known_rev', known_now,
    'known', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from told t)
  )
  into answer;
  return answer;
end;
$$;

-- 5. The calendars and the exceptions' names -------------------------------------------------------------------------------

-- As in 20261030140000_m5_calendar_followups.sql, its words and name plain. The GM's device has the calendars whole from
-- the setting's read, and doesn't use these rows.
create or replace function public.campaign_calendars(campaign uuid)
returns table (id uuid, pack_id uuid, pack_entry_id text, name text, data jsonb, preferred boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.pack_id, e.pack_entry_id, private.player_link_text(e.name, '{}'), private.player_link_marks(private.visible_of(e.kind, e.data), '{}'),
    coalesce(cp.overrides ? ('calendar:' || e.pack_entry_id), false)
      or exists (
        select 1 from public.campaign_pack_secrets s
        where s.id = cp.id and s.overrides ? ('calendar:' || e.pack_entry_id)
      )
  from public.campaign_packs cp
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'calendar'
  where cp.campaign_id = campaign and private.is_member(campaign)
  order by e.id;
$$;

-- As in 20261225170000_audit_82_exceptions_follow_the_entry.sql, a player's name plain.
create or replace function public.campaign_exceptions(campaign uuid) returns table (id uuid, overrides jsonb)
language sql stable security definer set search_path = '' as $$
  -- The campaign's marked categories, worked out once for all the keys (and not at all for the GM).
  with marked as materialized (select private.unidentified_categories(campaign) as ids)
  select s.id,
    case
      when private.is_gm(campaign) then s.overrides
      else coalesce((
        select jsonb_object_agg(o.key, case when shown.masked then '' else private.player_link_text(e.name, '{}') end)
        from jsonb_each(s.overrides) o
        cross join lateral (select split_part(o.key, ':', 1) as kind, substring(o.key from strpos(o.key, ':') + 1) as entry) k
        join public.library_entries e on e.pack_id = cp.pack_id and e.kind = k.kind and e.pack_entry_id = k.entry
        cross join lateral (
          select e.kind = 'item' and private.is_masked(private.entry_whole(e.id), (select ids from marked)) as masked
        ) shown
        where private.player_facing_entry(e.kind, e.data)
          and case e.kind
            when 'item' then private.item_open_in(campaign, e.pack_entry_id)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data)
            else true
          end
      ), '{}'::jsonb)
    end
  from public.campaign_pack_secrets s
  join public.campaign_packs cp on cp.id = s.id
  where s.campaign_id = campaign and private.is_member(campaign);
$$;

-- 6. The table read straight -----------------------------------------------------------------------------------------------

-- As in 20261211020000_lr10_1054_open_panels.sql, plus: a member's row holds no link mark. A read rule gives a row whole or
-- not at all, so the entry with a mark comes only through public.campaign_library and public.campaign_rules.
drop policy "library entries: owner or campaigns using the pack read" on public.library_entries;
create policy "library entries: owner or campaigns using the pack read" on public.library_entries
  for select to authenticated
  using (
    exists (select 1 from public.packs p where p.id = pack_id and p.owner_user_id = (select auth.uid()))
    or private.pack_in_my_campaign(pack_id, true)
    or (private.pack_in_my_campaign(pack_id) and name !~ '\[\[[A-Za-z]+:' and data::text !~ '\[\[[A-Za-z]+:'
      and (
        (private.player_facing_entry(kind, data)
          and case kind
            when 'item' then private.item_readable(pack_id, pack_entry_id) and not private.entry_masked_for_me(id, pack_id, data)
            when 'patch' then private.patch_open_to_me(pack_id, data)
            else true
          end)
        -- fs-1: a table the pack opens to players, never a rumours table (rm-3).
        or (kind = 'table' and (data -> 'gmOnly') = 'false'::jsonb and not private.is_rumours_table(data))
        -- LR-10 (G-247): a GM reference panel not marked "gmOnly": true.
        or (kind = 'gmReferencePanel' and private.panel_open_to_players(data))
      ))
  );

-- 7. The weather's words (#2072) --------------------------------------------------------------------------------------------

-- As in 20261031090000_m5b_weather_roll.sql, the row's words plain before they are cut.
create or replace function private.weather_reading(tbl jsonb, roll text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  said text := regexp_replace(coalesce(roll, ''), '\s+', '', 'g');
  n integer;
  r jsonb;
  covers int4range;
  result text;
begin
  if said ~ '^\d{1,4}$' then
    n := said::integer;
  elsif said !~ '^\d{1,4}/\d{1,4}$' then
    return null;
  end if;
  for r in
    select x.value from jsonb_array_elements(case when jsonb_typeof(tbl -> 'rows') = 'array' then tbl -> 'rows' else '[]'::jsonb end) x
  loop
    if jsonb_typeof(r) <> 'object' then
      continue;
    end if;
    if n is null then
      if not (jsonb_typeof(r -> 'key') = 'string' and regexp_replace(regexp_replace(r ->> 'key', '\s+', '', 'g'), '[\\|,]', '/', 'g') = said) then
        continue;
      end if;
    else
      covers := case
        when jsonb_typeof(r -> 'min') = 'number' and (r ->> 'min') ~ '^\d{1,6}$' then
          int4range((r ->> 'min')::integer,
            case when jsonb_typeof(r -> 'max') = 'number' and (r ->> 'max') ~ '^\d{1,6}$' then (r ->> 'max')::integer else (r ->> 'min')::integer end, '[]')
        else coalesce(private.row_range(r -> 'roll'), private.row_range(r -> 'level'),
          case when coalesce(position('/' in r ->> 'key'), 0) = 0 then private.row_range(r -> 'key') end)
      end;
      if covers is null or not (n <@ covers) then
        continue;
      end if;
    end if;
    result := coalesce(
      nullif(trim(private.player_link_text(case when jsonb_typeof(r -> 'result') in ('string', 'number') then r ->> 'result' end, '{}')), ''),
      nullif(trim(private.player_link_text(case when jsonb_typeof(r -> 'value') in ('string', 'number') then r ->> 'value' end, '{}')), ''),
      nullif(trim(private.player_link_text(case when jsonb_typeof(r -> 'results') = 'array' then r -> 'results' ->> 0 end, '{}')), '')
    );
    -- A row with no result isn't a row the app reads either.
    if result is null then
      continue;
    end if;
    return jsonb_build_object(
      'result', left(result, 1000),
      'tags', coalesce((
        select jsonb_agg(t.value order by t.at)
        from jsonb_array_elements(case when jsonb_typeof(r -> 'tags') = 'array' then r -> 'tags' else '[]'::jsonb end) with ordinality as t(value, at)
        where jsonb_typeof(t.value) = 'string'
      ), '[]'::jsonb)
    );
  end loop;
  return null;
end;
$$;

-- 8. The copies the devices hold --------------------------------------------------------------------------------------------

-- One bump of the seen stamp for each campaign using a pack with a mark: its devices read the setting again, once, by
-- the way they read it after any change of what a member may see. A name is looked at too: it is not in the index.
-- realtime-ok: one small row for each campaign (a handful), once, pushed outside a session; its devices must drop the copy they hold (#2103).
select private.bump_seen_revs(array(
  select distinct cp.campaign_id
  from public.campaign_packs cp
  join public.library_entries e on e.pack_id = cp.pack_id
  where e.data::text ~ '\[\[[A-Za-z]+:' or e.name ~ '\[\[[A-Za-z]+:'
));
