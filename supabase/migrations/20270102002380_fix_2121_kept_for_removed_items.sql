-- #2121: after the Undo of a removal the GM reads of an item what they read before, also when its rules entry has gone since.
--
-- What it changes, plainly. When the rules entry of an item that is not wholly known goes, the GM keeps what the players
-- were not told: its charges, how it recharges and its other parts (#1995, #2047). Until now only the items somebody held at
-- that moment were kept so. An item removed before, and brought back by Undo after, came back without them.
--   1. Adds private.gone_item_parts: those parts of the removed items, one row an item. Nobody reads it through the API.
--   2. Replaces private.keep_face_charges: when an entry goes, or an Update takes its charges, it writes the parts down for
--      the removed items too. What it keeps is no longer a log line: such a line counted as use of a find, and the
--      Undo of the activity that found it was refused ("was used or moved").
--   3. Adds two triggers that run in an Undo alone: the item that comes back has those parts again, for the GM only.
--   4. Adds an index on the log's lines of removed items, by the item's pack and entry, so an entry that goes finds them
--      without a read of the whole log.
--
-- The two ways the ticket names, and what each costs. Written at each removal: one more row and log line for every item
-- that leaves a pack, a stack or the game, nothing for the items removed before this ran, and parts to take off again when
-- the entry is still there. Written when the entry goes (built): one look in an index for each entry that goes, and a row
-- only for an item that was removed; it also serves the items removed before this ran, when their entry still stands.
-- An item whose entry went before this ran can't get its parts back.
--
-- A plain `create index` holds back writes to the log while it builds.
-- Drops, renames and deletes no table, column, row or log line. It changes no stored row.
-- no-canary: private.gone_item_parts is in the private schema with no rights for anyone signed in, and its parts go to public.inventory_line_secrets alone, which the GM alone reads
--
-- builds on: private.keep_face_charges from 20261227000010_fix_2175_update_time.sql

-- 1. What is kept of a removed item --------------------------------------------------------------------------------------------

create table private.gone_item_parts (
  line_id uuid primary key,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  charges jsonb,
  kept jsonb
);
create index gone_item_parts_campaign on private.gone_item_parts (campaign_id);
alter table private.gone_item_parts enable row level security;
revoke all on private.gone_item_parts from public, anon, authenticated;

create index events_gone_items_idx on public.events ((before ->> 'source_pack_id'), (before ->> 'source_entry_id'))
  where target_table = 'inventory_lines' and after is null;

-- 2. Written down when the entry goes ------------------------------------------------------------------------------------------

-- As in 20261227000010_fix_2175_update_time.sql, and the removed items too; with no log line.
create or replace function private.keep_face_charges() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  held jsonb;
  whole jsonb;
  late jsonb;
begin
  if tg_op = 'UPDATE' then
    -- The charges of private.entry_whole: the hidden part's, else the visible part's. A change keeps nothing else. Read here,
    -- not through that function: a call of it for each changed item takes back all that leaving early wins (measured).
    held := coalesce((select s.data -> 'charges' from public.library_entry_secrets s where s.id = old.id), old.data -> 'charges');
    if jsonb_typeof(held) is distinct from 'object' or held = '{}'::jsonb then
      return new;
    end if;
  end if;
  whole := private.entry_whole(old.id);
  held := case when jsonb_typeof(whole -> 'charges') = 'object' and whole -> 'charges' <> '{}'::jsonb then whole -> 'charges' end;
  late := case when tg_op = 'DELETE' then private.late_parts(whole)
    || case when private.visible_part(whole) ? 'recharge' then jsonb_build_object('recharge', whole -> 'recharge') else '{}'::jsonb end end;
  perform set_config('grimoire.secret_quiet', 'on', true);
  insert into public.inventory_line_secrets as s (id, campaign_id, charges, kept)
  select l.id, l.campaign_id, k.charges, k.kept
  from public.inventory_lines l
  join public.campaigns c on c.id = l.campaign_id and c.retired_at is null
  cross join lateral (select
    case when not ('charges' = any (l.revealed_fields)) and l.item_data -> 'charges' = '{}'::jsonb
      and not l.identified then held end as charges,
    -- A line told by name whose late parts still wait keeps for the GM the ones it does not hold.
    nullif(case when l.identified then late - array(select jsonb_object_keys(l.item_data)) else late end, '{}'::jsonb) as kept
  ) k
  where l.source_pack_id = old.pack_id and l.source_entry_id = old.pack_entry_id
    and (not l.identified or 'name' = any (l.revealed_fields)) and (k.charges is not null or k.kept is not null)
  on conflict (id) do update set charges = coalesce(excluded.charges, s.charges), kept = coalesce(excluded.kept, s.kept);
  perform set_config('grimoire.secret_quiet', '', true);
  -- The removed items of this entry, whole: what of it the GM needs is asked when an Undo brings the item back.
  if held is not null or late <> '{}'::jsonb then
    insert into private.gone_item_parts as g (line_id, campaign_id, charges, kept)
    select distinct e.target_id, e.campaign_id, held, nullif(late, '{}'::jsonb)
    from public.events e
    join public.campaigns c on c.id = e.campaign_id
    where e.target_table = 'inventory_lines' and e.after is null
      and e.before ->> 'source_pack_id' = old.pack_id::text and e.before ->> 'source_entry_id' = old.pack_entry_id
      and (e.before -> 'identified' = 'false'::jsonb or e.before -> 'revealed_fields' ? 'name')
      and not exists (select 1 from public.inventory_lines l where l.id = e.target_id)
    on conflict (line_id) do update set charges = coalesce(excluded.charges, g.charges), kept = coalesce(excluded.kept, g.kept);
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

-- 3. Back with the item --------------------------------------------------------------------------------------------------------

-- What the GM keeps of this line, by the same rule as above; nothing where its entry still says it.
create function private.parts_of_gone_item(l public.inventory_lines, out charges jsonb, out kept jsonb)
language sql stable security definer set search_path = '' as $$
  select
    case when not ('charges' = any (l.revealed_fields)) and l.item_data -> 'charges' = '{}'::jsonb and not l.identified
      and jsonb_typeof(e.whole -> 'charges') is distinct from 'object' then g.charges end,
    case when e.whole is null then
      nullif(case when l.identified then g.kept - array(select jsonb_object_keys(l.item_data)) else g.kept end, '{}'::jsonb) end
  from private.gone_item_parts g
  left join lateral (
    select private.entry_whole(x.id) as whole from public.library_entries x
    where x.kind = 'item' and x.pack_id = l.source_pack_id and x.pack_entry_id = l.source_entry_id
  ) e on true
  where g.line_id = l.id and (not l.identified or 'name' = any (l.revealed_fields));
$$;
revoke execute on function private.parts_of_gone_item(public.inventory_lines) from public, anon, authenticated;

-- The line is back, and its removal took no GM-only row with it: the row is made here. Quiet, as nobody changed the item.
create function private.keep_parts_of_undone_line() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  parts record;
begin
  select * into parts from private.parts_of_gone_item(new);
  if (parts.charges is null and parts.kept is null) or exists (
    -- private.restore_dropped_secrets puts that row back next, and only where there is none.
    select 1
    from public.events gone
    join public.events s on s.campaign_id = gone.campaign_id and s.request_id = gone.request_id
      and s.actor_user_id is not distinct from gone.actor_user_id
    where gone.id = current_setting('grimoire.reverting', true)::uuid
      and s.target_table = 'inventory_line_secrets' and s.target_id = new.id and s.after is null and s.before is not null
  ) then
    return null;
  end if;
  perform set_config('grimoire.secret_quiet', 'on', true);
  insert into public.inventory_line_secrets as s (id, campaign_id, charges, kept) values (new.id, new.campaign_id, parts.charges, parts.kept)
    on conflict (id) do update set charges = coalesce(s.charges, excluded.charges), kept = coalesce(s.kept, excluded.kept);
  perform set_config('grimoire.secret_quiet', '', true);
  return null;
end;
$$;
revoke execute on function private.keep_parts_of_undone_line() from public, anon, authenticated;
create trigger keep_parts_of_undone_line after insert on public.inventory_lines
  for each row when (new.source_entry_id is not null and nullif(current_setting('grimoire.reverting', true), '') is not null)
  execute function private.keep_parts_of_undone_line();

-- Its GM-only row comes back from the log, as it was at the removal: the parts are laid in.
create function private.keep_parts_of_undone_secret() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  parts record;
begin
  select p.* into parts from public.inventory_lines l cross join lateral private.parts_of_gone_item(l) p where l.id = new.id;
  new.charges := coalesce(new.charges, parts.charges);
  new.kept := coalesce(new.kept, parts.kept);
  return new;
end;
$$;
revoke execute on function private.keep_parts_of_undone_secret() from public, anon, authenticated;
create trigger keep_parts_of_undone_secret before insert on public.inventory_line_secrets
  for each row when (nullif(current_setting('grimoire.reverting', true), '') is not null
    and coalesce(current_setting('grimoire.secret_quiet', true), '') = '')
  execute function private.keep_parts_of_undone_secret();
