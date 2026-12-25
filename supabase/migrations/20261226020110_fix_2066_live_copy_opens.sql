-- Which copy of an item decides whether it is for sale, and so open to the players, when two attached packs hold it
-- (ticket #2066, follow-up of #2001). A copy its pack no longer has is kept, marked removed (#316). It now gives way to a
-- live copy, whatever the order and whatever the GM's exception, as the app picks it (src/modules/library/stack.ts,
-- resolveStack) and as the shop's readers do since #2001.
--
-- An item with only removed copies stays as it was: such a copy is offered nowhere, but still read by name (#316).
--
-- Same signatures, settings and grants. One bump of the seen stamp of each campaign whose answer changes, so a device
-- that holds the setting rules reads them again. Drops, renames and deletes no data; no stored line changes.

create temporary table open_before on commit drop as
  select c.id, array(select o.item from private.items_open_in(c.id) o(item) order by 1) as items from public.campaigns c;

-- As in 20261029090000_m4b_rulings_fixes.sql, but for the first word of the order.
-- builds on: private.item_for_sale_in from 20261029090000_m4b_rulings_fixes.sql
create or replace function private.item_for_sale_in(campaign uuid, item text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select private.for_sale(e.data)
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    left join public.campaign_pack_secrets s on s.id = cp.id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item' and e.pack_entry_id = item
    where cp.campaign_id = campaign
    order by e.removed, coalesce(s.overrides ? ('item:' || item), false) desc, (p.kind = 'homebrew') desc, cp.priority desc,
      cp.pack_id::text
    limit 1
  ), false);
$$;

-- As in 20261111190000_dec_hd2_ways_on_read.sql, but for the same word: the two stay in step.
-- builds on: private.items_open_in from 20261111190000_dec_hd2_ways_on_read.sql
create or replace function private.items_open_in(campaign uuid) returns setof text
language sql stable security definer set search_path = '' as $$
  select k.item_id from public.known_items k where k.campaign_id = campaign
  union
  select w.item
  from (
    select distinct on (e.pack_entry_id) e.pack_entry_id as item, private.for_sale(e.data) as on_sale
    from public.campaign_packs cp
    join public.packs p on p.id = cp.pack_id
    left join public.campaign_pack_secrets s on s.id = cp.id
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
    where cp.campaign_id = campaign
    order by e.pack_entry_id, e.removed, coalesce(s.overrides ? ('item:' || e.pack_entry_id), false) desc,
      (p.kind = 'homebrew') desc, cp.priority desc, cp.pack_id::text
  ) w
  where w.on_sale
  union
  select v.id #>> '{}'
  from public.campaign_packs cp
  join public.library_entries k on k.pack_id = cp.pack_id and k.kind = 'startingKit'
  cross join lateral (
    select jsonb_path_query(k.data, '$.items[*].itemId') as id
    union all
    select jsonb_path_query(k.data, '$.rolls[*].rows[*].items[*].itemId')
  ) v
  where cp.campaign_id = campaign and jsonb_typeof(v.id) = 'string'
  union
  select v.id #>> '{}'
  from public.campaign_packs cp
  join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patron'
  cross join lateral (select jsonb_path_query(p.data, '$.holyGarb[*].itemIds[*]') as id) v
  where cp.campaign_id = campaign and jsonb_typeof(v.id) = 'string';
$$;

-- realtime-ok: only the campaigns whose open items change (an item in two packs, one copy removed), once.
select private.bump_seen_revs(array(
  select b.id from open_before b
  where b.items is distinct from array(select o.item from private.items_open_in(b.id) o(item) order by 1)
));
