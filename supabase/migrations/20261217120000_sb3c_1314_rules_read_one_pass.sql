-- Speed batch SB-3c (#1314, follow-up of SB-3 #881; docs/specs/speed-batch.md; hard rule 5): the rules read reads the
-- campaign's library in one pass.
--
-- Why. public.campaign_rules read the library through public.campaign_library a page at a time (at most 1,000 rows a
-- call: about three pages for a pack of 2,000 entries). Each page ran the read's once-per-call steps again
-- (private.items_open_in, the kinds and what a player may read of them, the masking categories) and sorted again; the
-- hidden parts were then found with `s.id = any (ids)` over every id sent, and the answer grew by copying an array per
-- page. A player's call took about 240 ms alone on the test project; the same read in one pass takes about 90 ms.
--
-- What it changes, plainly.
--   1. private.library_read: public.campaign_library's body as it was (20261213020000_lr11_1080_open_panels_over_rules_
--      read.sql), unchanged but for its page: `page_size` null reads every row this person may read, in one pass. The
--      read rules stay in this one copy. It sends no hidden part (only rows, as public.campaign_library did).
--   2. public.campaign_library keeps its name, arguments, return type, grants and rows: it reads private.library_read
--      with its own page (after_id, and page_size held to 1 to 1,000, as before).
--   3. public.campaign_rules reads private.library_read once for the packs it sends, and once for the packs it does
--      not send when an item was made known since the device's stamp (`known`); the hidden parts are still read here,
--      as the caller (library_entry_secrets' own read rule), joined by the ids read; the answer is built in one
--      statement. Its arguments, answer and grants are unchanged.
-- Same name, arguments and grants for both public functions (`create or replace`); one function added. No table,
-- column, read rule or table grant changes; no row is written, deleted or renamed.

-- builds on: public.campaign_library from 20261213020000_lr11_1080_open_panels_over_rules_read.sql
-- builds on: public.campaign_rules from 20261213010000_st2_1199_known_items_read.sql

-- 1. The one-pass read ---------------------------------------------------------------------------------------------

-- As public.campaign_library in 20261213020000_lr11_1080_open_panels_over_rules_read.sql; its page is `after_id` and
-- `page_size` as given (null: every row). The `materialized` fences carry SB-3's cut (20261211140000): without them
-- the planner pushes the once-per-kind call back down to every entry.
create function private.library_read(campaign uuid, packs uuid[], after_id uuid, page_size integer)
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
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data)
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
  ), singulars as materialized (
    -- One read of the category's word per category read, not one per item. Only for a player (`masking` is empty for
    -- the GM and for someone outside the campaign, who get no face).
    select c.category, private.category_singular(campaign, c.category) as singular
    from (select distinct r.data ->> 'category' as category from rows_read r where r.kind = 'item') c
    where exists (select 1 from masking)
  )
  select r.id, r.pack_id, r.kind, r.pack_entry_id,
    -- private.face_name, written out: what the item appears as, else its category's word.
    case when f.masked then left(coalesce(
           nullif(btrim(coalesce(f.whole ->> 'appearsAs', '')), ''), -- btrim-ok: copied unchanged from public.campaign_library (20261213020000); private.stock_trim would change the rows sent.
           (select sg.singular from singulars sg where sg.category is not distinct from r.data ->> 'category')), 200)
         else r.name end,
    case when f.masked then private.item_face_data(f.whole)
           || jsonb_strip_nulls(jsonb_build_object('appearsAs', f.whole -> 'appearsAs', 'noticed', f.whole -> 'noticed'))
         else r.data end,
    r.removed
  from rows_read r
  left join lateral (
    select w.whole, private.is_masked(w.whole, m.categories) as masked
    from masking m
    cross join lateral (
      select r.data || coalesce((select s.data from public.library_entry_secrets s where s.id = r.id), '{}'::jsonb) as whole
    ) w
    where r.kind = 'item'
  ) f on true
  order by r.id;
$$;
revoke execute on function private.library_read(uuid, uuid[], uuid, integer) from public, anon;
grant execute on function private.library_read(uuid, uuid[], uuid, integer) to authenticated, service_role;

-- 2. The campaign's library, a page at a time, for its other callers --------------------------------------------------

create or replace function public.campaign_library(campaign uuid, packs uuid[] default null, after_id uuid default null, page_size integer default 1000)
returns table (id uuid, pack_id uuid, kind text, pack_entry_id text, name text, data jsonb, removed boolean)
language sql stable security definer set search_path = '' as $$
  select l.id, l.pack_id, l.kind, l.pack_entry_id, l.name, l.data, l.removed
  from private.library_read(campaign, packs, after_id, least(greatest(coalesce(page_size, 1000), 1), 1000)) l
  order by l.id;
$$;

-- 3. The rules read, in one pass -----------------------------------------------------------------------------------

-- As in 20261213010000_st2_1199_known_items_read.sql: the same arguments and answer. The pages are gone: each library
-- read is one call of private.library_read; `secrets` keeps its rule ((sent pack and an entry sent) or an entry in
-- `known`), read as the caller and joined by id.
create or replace function public.campaign_rules(campaign uuid, held jsonb default '[]'::jsonb, known bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  links jsonb;
  seen bigint;
  known_now bigint;
  sent uuid[];
  new_items text[] := '{}';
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
    select coalesce(array_agg(k.item_id order by k.item_id), '{}') into new_items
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
    -- From the packs not sent whole: each item made known, and each patch naming one, as this person may read it.
    select l.id, l.pack_id, l.kind, l.pack_entry_id, l.name, l.data, l.removed
    from private.library_read(campaign, unsent, null, null) l
    where cardinality(new_items) > 0 and cardinality(unsent) > 0
      and (l.kind = 'item' and l.pack_entry_id = any (new_items)
        or l.kind = 'patch' and l.data -> 'match' ->> 'kind' = 'item' and private.patch_ids(l.data) && new_items)
  )
  select jsonb_build_object(
    'links', links,
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from public.campaign_exceptions(campaign) x),
    'seen_rev', seen,
    'sent', to_jsonb(sent),
    'entries', (select coalesce(jsonb_agg(to_jsonb(r) order by r.id), '[]'::jsonb) from sent_rows r),
    -- The hidden parts this person may read (library_entry_secrets' own read rule): of an entry sent from a pack sent,
    -- or of an entry in `known`. The ids come from the two reads above, joined, not searched in an array.
    'secrets', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'data', s.data) order by s.id), '[]'::jsonb)
      from public.library_entry_secrets s
      where s.id in (select r.id from sent_rows r union all select t.id from told t)
        and (s.pack_id = any (sent) or s.id in (select t.id from told t))),
    'calendars', (select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]'::jsonb) from public.campaign_calendars(campaign) c),
    'known_rev', known_now,
    'known', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]'::jsonb) from told t)
  )
  into answer;
  return answer;
end;
$$;
