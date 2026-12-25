-- #2175: an Update that changes every entry of a very large pack does less work, so it stays inside a person's 8 seconds.
--
-- Technical only: every line and every kept part is the same as before.
--   Replaces private.keep_face_charges. When an entry changes, it kept something only where the stored entry held charges,
--     but it read every item line to find that out, once for each changed item. Now it looks at the stored entry first, and
--     leaves at once where that holds none. When an entry is deleted it works as before.
--   Adds an index on public.inventory_lines (source_pack_id, source_entry_id): the deletion of a large pack, and an Update
--     that takes entries or charges away, find an entry's lines without reading the whole table.
-- Drops, renames or deletes no table, column, row or index.
--
-- A plain `create index` holds back writes to its table while it builds: well under a second at today's sizes.
--
-- builds on: private.keep_face_charges from 20261226020620_fix_2047_face_parts.sql

create index inventory_lines_source_idx on public.inventory_lines (source_pack_id, source_entry_id);

-- As in 20261226020620_fix_2047_face_parts.sql, but a change of an entry that holds no charges leaves at once.
create or replace function private.keep_face_charges() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  held jsonb;
begin
  if tg_op = 'UPDATE' then
    -- The charges of private.entry_whole: the hidden part's, else the visible part's. A change keeps nothing else. Read here,
    -- not through that function: a call of it for each changed item takes back all that leaving early wins (measured).
    held := coalesce((select s.data -> 'charges' from public.library_entry_secrets s where s.id = old.id), old.data -> 'charges');
    if jsonb_typeof(held) is distinct from 'object' or held = '{}'::jsonb then
      return new;
    end if;
  end if;
  insert into public.inventory_line_secrets as s (id, campaign_id, charges, kept)
  select l.id, l.campaign_id, k.charges, k.kept
  from (
    select o.whole -> 'charges' as charges, private.late_parts(o.whole)
      || case when private.visible_part(o.whole) ? 'recharge' then jsonb_build_object('recharge', o.whole -> 'recharge') else '{}'::jsonb end as late
    from (select private.entry_whole(old.id) as whole offset 0) o offset 0
  ) w
  cross join public.inventory_lines l
  join public.campaigns c on c.id = l.campaign_id and c.retired_at is null
  cross join lateral (select
    case when not ('charges' = any (l.revealed_fields)) and l.item_data -> 'charges' = '{}'::jsonb
      and not l.identified and jsonb_typeof(w.charges) = 'object' and w.charges <> '{}'::jsonb then w.charges end as charges,
    -- A line told by name whose late parts still wait keeps for the GM the ones it does not hold.
    nullif(case when tg_op <> 'DELETE' then null when l.identified then w.late - array(select jsonb_object_keys(l.item_data)) else w.late end, '{}'::jsonb) as kept
  ) k
  where l.source_pack_id = old.pack_id and l.source_entry_id = old.pack_entry_id
    and (not l.identified or 'name' = any (l.revealed_fields)) and (k.charges is not null or k.kept is not null)
  on conflict (id) do update set charges = coalesce(excluded.charges, s.charges), kept = coalesce(excluded.kept, s.kept);
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
