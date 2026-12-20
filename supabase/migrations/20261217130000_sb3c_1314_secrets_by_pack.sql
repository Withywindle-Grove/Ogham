-- Speed batch SB-3c (#1314), fix forward of 20261217120000_sb3c_1314_rules_read_one_pass.sql (applied to the test
-- project): the rules read finds the hidden parts through the pack again.
--
-- Why. 20261217120000 read the hidden parts with one condition, `s.id in (the ids read) and (s.pack_id = any (sent) or
-- s.id in (known))`. Its `or` kept the planner from the pack's index: it read every row of library_entry_secrets this
-- person may see, with the table's read rule asked row by row (about 50 ms for 200 rows on the test project, where the
-- invented pack has none). Before it, `s.pack_id = any (sent)` led, and the index found the pack's rows only.
--
-- What it changes, plainly. public.campaign_rules is made again from 20261217120000's body, with one change: the
-- hidden parts are two reads, each led by an index (the packs sent, by pack; the entries in `known`, by id), joined to
-- the ids read, and put together without repeats. They are the same rows: (a sent pack's part of an entry sent) or (a
-- part of an entry in `known`). Same name, arguments, answer and grants (`create or replace`). No table, column, read
-- rule or table grant changes; no row is written, deleted or renamed.

-- builds on: public.campaign_rules from 20261217120000_sb3c_1314_rules_read_one_pass.sql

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
