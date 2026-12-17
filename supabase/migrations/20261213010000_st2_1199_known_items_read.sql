-- Speed at the table ST2 (#1199; spec docs/specs/speed-table.md, ST2; ruling spd-6; hard rule 5): a found item no
-- longer makes every device download every pack.
--
-- Why. Each item the party first holds adds a known_items row, and each such row bumped the campaign's seen stamp
-- (20261107120000_perf_pack_stamps.sql, widened to every campaign sharing a pack by 20261111110000). Every stored
-- pack copy carries the seen stamp it was read under, so the next rules read of every device (the GM's too) sent
-- every pack again.
--
-- What it changes, plainly.
--   1. A known-items stamp, apart from the seen stamp: campaign_rules_revs.known_rev (the campaign's count of items
--      made known) and known_items.known_rev (the count at which that row was made known). Written only here, by an
--      after-insert trigger, from the rows a statement really added (an `on conflict do nothing` that adds nothing
--      moves nothing). The campaign's row is updated under its row lock, so two finds in one campaign get their
--      numbers in the order they commit: a device that read number n never misses a row numbered n or less. A row
--      made known again (a find undone, then done again) gets a new number whatever it carried.
--   2. A known item added no longer bumps the seen stamp (the insert and update triggers on known_items go; nothing
--      else updates known_items, and the stamp of point 1 is written by an update). A known item removed (a find
--      undone, 20261115090000_dec_6_k16b_send_find.sql) still bumps it as before: a "since" list cannot say "gone",
--      so the device reads the packs again and the item leaves its lists (ST2's acceptance line 4).
--   3. public.campaign_rules takes the device's held known-items stamp (`known`, none by default) and sends, beside
--      the rest, `known_rev` (the campaign's stamp now) and `known`: the entries this person may read, from the packs
--      the answer does not send whole, that are items made known since that stamp, or patches naming such an item
--      (a patch naming items opens only once every item it names is open: 20261111190000_dec_hd2_ways_on_read.sql).
--      They come from public.campaign_library, so a player gets the player's face (an item that starts unidentified
--      stays its face) and only what the read rules let them read: one copy of those rules. Their hidden parts (the
--      GM's, by library_entry_secrets' own read rule) come in `secrets` with the others, so a copy patched with them
--      keeps its hidden fields. No `known` (a device that does not send it): `known` is empty, as before.
--      Asked only when an item was made known since the device's stamp; then it reads the packs not sent through
--      public.campaign_library, a page at a time (one player page of 1,000 entries: about 75 ms, SB-3).
-- The function's argument list changes, so it is dropped and made again (a function, no data), with its grants.
-- Adds two columns (0 for every row there is), one function and one trigger; drops two triggers and replaces one
-- function. No row is deleted or renamed; no read rule or table grant changes.
--
-- Not done here (the device half, ST2): the device sends its held known-items stamp, keeps the answer's, and patches
-- its kept copy and stored pack copies with `known`; its check on coming back compares the known-items stamp too.
-- Until it does, a found item reaches a player's lists only when a pack is sent again: this must not reach the main
-- project before the device half.

-- builds on: public.campaign_rules from 20261211070000_sb2_880_campaign_rules.sql

-- 1. The known-items stamp ----------------------------------------------------------------------------------------

alter table public.campaign_rules_revs add column known_rev bigint not null default 0;
alter table public.known_items add column known_rev bigint not null default 0;

-- One number per campaign per statement, in campaign order (two statements reaching the same campaigns take their
-- row locks in the same order). A campaign being deleted gets no row back (its row went in the cascade).
create function private.stamp_known_items() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  c uuid;
  rev bigint;
begin
  for c in
    select distinct n.campaign_id from changed n
    where exists (select 1 from public.campaigns k where k.id = n.campaign_id)
    order by n.campaign_id
  loop
    insert into public.campaign_rules_revs as r (campaign_id, known_rev) values (c, 1)
    on conflict (campaign_id) do update set known_rev = r.known_rev + 1
    returning r.known_rev into rev;
    update public.known_items k set known_rev = rev
    from changed n
    where n.campaign_id = c and k.campaign_id = n.campaign_id and k.item_id = n.item_id;
  end loop;
  return null;
end;
$$;
revoke execute on function private.stamp_known_items() from public, anon, authenticated;

create trigger stamp_known_items after insert on public.known_items
  referencing new table as changed for each statement execute function private.stamp_known_items();

-- 2. A known item added no longer moves the seen stamp; one removed still does ---------------------------------------

drop trigger bump_seen_rev_insert on public.known_items;
drop trigger bump_seen_rev_update on public.known_items;

-- 3. The rules read sends what was made known since the device's stamp ---------------------------------------------

drop function public.campaign_rules(uuid, jsonb);

-- As in 20261211070000_sb2_880_campaign_rules.sql, plus `known` (the argument and the answer) and `known_rev`, and the
-- hidden parts of the `known` entries in `secrets`.
create function public.campaign_rules(campaign uuid, held jsonb default '[]'::jsonb, known bigint default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  links jsonb;
  seen bigint;
  known_now bigint;
  sent uuid[];
  entries jsonb := '[]'::jsonb;
  ids uuid[] := '{}';
  page jsonb;
  page_ids uuid[];
  last_id uuid := null;
  new_items text[] := '{}';
  unsent uuid[];
  told jsonb := '[]'::jsonb;
  told_ids uuid[] := '{}';
  told_page jsonb;
  told_page_ids uuid[];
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

  -- Their entries: public.campaign_library a page at a time (it sends at most 1,000 rows a call), by row id.
  if cardinality(sent) > 0 then
    loop
      select coalesce(jsonb_agg(to_jsonb(l) order by l.id), '[]'::jsonb), coalesce(array_agg(l.id order by l.id), '{}')
      into page, page_ids
      from public.campaign_library(campaign, sent, last_id, 1000) l;
      entries := entries || page;
      ids := ids || page_ids;
      exit when cardinality(page_ids) < 1000;
      last_id := page_ids[cardinality(page_ids)];
    end loop;
  end if;

  -- What was made known since the device's stamp (known_items' own read rule: members only), from the packs not sent
  -- whole: each item made known, and each patch naming one, as public.campaign_library lets this person read it.
  if known is not null and known < known_now then
    select coalesce(array_agg(k.item_id order by k.item_id), '{}') into new_items
    from public.known_items k
    where k.campaign_id = campaign and k.known_rev > known;
    select coalesce(array_agg(l.value ->> 'pack_id' order by l.value ->> 'pack_id'), '{}')::uuid[] into unsent
    from jsonb_array_elements(links) l
    where not ((l.value ->> 'pack_id')::uuid = any (sent));
    if cardinality(new_items) > 0 and cardinality(unsent) > 0 then
      last_id := null;
      loop
        select
          coalesce(jsonb_agg(to_jsonb(l) order by l.id) filter (where l.kind = 'item' and l.pack_entry_id = any (new_items)
            or l.kind = 'patch' and l.data -> 'match' ->> 'kind' = 'item' and private.patch_ids(l.data) && new_items), '[]'::jsonb),
          coalesce(array_agg(l.id order by l.id) filter (where l.kind = 'item' and l.pack_entry_id = any (new_items)
            or l.kind = 'patch' and l.data -> 'match' ->> 'kind' = 'item' and private.patch_ids(l.data) && new_items), '{}'),
          coalesce(array_agg(l.id order by l.id), '{}')
        into told_page, told_page_ids, page_ids
        from public.campaign_library(campaign, unsent, last_id, 1000) l;
        told := told || told_page;
        told_ids := told_ids || told_page_ids;
        exit when cardinality(page_ids) < 1000;
        last_id := page_ids[cardinality(page_ids)];
      end loop;
    end if;
  end if;

  return jsonb_build_object(
    'links', links,
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(x) order by x.id), '[]'::jsonb) from public.campaign_exceptions(campaign) x),
    'seen_rev', seen,
    'sent', to_jsonb(sent),
    'entries', entries,
    'secrets', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'data', s.data) order by s.id), '[]'::jsonb)
      from public.library_entry_secrets s
      where (s.pack_id = any (sent) and s.id = any (ids)) or s.id = any (told_ids)),
    'calendars', (select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]'::jsonb) from public.campaign_calendars(campaign) c),
    'known_rev', known_now,
    'known', told
  );
end;
$$;
revoke execute on function public.campaign_rules(uuid, jsonb, bigint) from public, anon;
grant execute on function public.campaign_rules(uuid, jsonb, bigint) to authenticated, service_role;
