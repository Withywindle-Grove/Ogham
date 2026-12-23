-- Undo of a container moved with things in it (audit row 93; ticket #2005). Giving a sack moves the sack, and
-- private.carry_contents moves what is in it, in the same action. Undo puts the sack back first, and its things come
-- back with it; private.unmove_line then found each thing "changed since" and refused the whole Undo. Now:
--   * a line whose container was moved by the same action, and has brought it back where it was, is done: nothing more
--     to put back, and it stays in its container;
--   * a container given away that now holds a line the move did not carry is refused with the words there already: that
--     line would go to the giver with it. One moved within its own pack carries nothing to anyone, so it is not asked.
-- Every other rule is as it was: a line changed in any other way is still refused, and one moved within the receiver's
-- pack still comes back loose.
-- Replaces one function (same signature, result, security settings and grants); drops, renames and deletes no data; no
-- rows written by the migration.

-- realtime-ok: one line, by the Undo of the move that moved it; as before.
-- builds on: private.unmove_line from 20261026171000_m4b_undo_whats_left_rules.sql
create or replace function private.unmove_line(line uuid, moved_by uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  moved public.events;
  now_row jsonb;
  key text;
  assignments text;
  put_back jsonb;
  used integer := coalesce(nullif(current_setting('grimoire.used', true), '')::integer, 0);
  carried_back boolean;
begin
  select * into moved from public.events e where e.id = moved_by;
  if moved.id is null or moved.type <> 'inventory.move' or moved.target_table <> 'inventory_lines'
    or moved.target_id is distinct from line or moved.before is null or moved.after is null
    or nullif(current_setting('grimoire.reverting', true), '') is distinct from moved_by::text
    or not (private.is_gm(moved.campaign_id) or moved.actor_user_id = (select auth.uid())) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select to_jsonb(t) into now_row from public.inventory_lines t where t.id = line for update;
  if now_row is null then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  -- What this line holds now goes where it goes (private.carry_contents): only what the same action moved with it may.
  if moved.request_id is not null and (moved.before ? 'actor_id' or moved.before ? 'location_id') and exists (
    select 1 from public.inventory_lines inside
    where inside.container_line_id = line
      and not exists (
        select 1 from public.events e
        where e.campaign_id = moved.campaign_id and e.request_id = moved.request_id
          and e.target_table = 'inventory_lines' and e.target_id = inside.id
      )
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  -- Its container, moved by the same action, is back already (the newest change is put back first) and brought it along.
  carried_back := moved.request_id is not null
    and (moved.before ? 'actor_id' or moved.before ? 'location_id')
    and not exists (
      select 1 from unnest(array['actor_id', 'location_id']) holder
      where moved.before ? holder and (now_row -> holder) is distinct from (moved.before -> holder)
    )
    and exists (
      select 1 from public.events e
      where e.campaign_id = moved.campaign_id and e.request_id = moved.request_id and e.type = 'inventory.move'
        and e.target_table = 'inventory_lines' and e.target_id = (now_row ->> 'container_line_id')::uuid
        and e.seq > moved.seq
    );
  for key in select jsonb_object_keys(moved.after) loop
    if key not in ('updated_at', 'container_line_id', 'equipped') and (now_row -> key) is distinct from (moved.after -> key)
      and not (carried_back and key in ('actor_id', 'location_id')) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
  end loop;
  if carried_back then
    return;
  end if;
  put_back := moved.before;
  if used > 0 and put_back ? 'qty' then
    put_back := jsonb_set(put_back, '{qty}', to_jsonb((put_back ->> 'qty')::integer - used));
  end if;
  -- Moved in the receiver's pack: it comes back where the giver had it (the give's own values), else loose.
  if not (moved.after ? 'qty') then
    put_back := jsonb_build_object('container_line_id', null, 'equipped', false) || put_back;
  end if;
  select string_agg(format('%I = r.%I', k, k), ', ') into assignments from jsonb_object_keys(put_back) k;
  execute format(
    'update public.inventory_lines t set %s from jsonb_populate_record(null::public.inventory_lines, $1) r where t.id = $2',
    assignments
  ) using put_back, line;
end;
$$;
revoke execute on function private.unmove_line(uuid, uuid) from public, anon;
grant execute on function private.unmove_line(uuid, uuid) to authenticated, service_role;
