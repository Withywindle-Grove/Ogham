-- SB-6b (#888, spec speed-batch, SB-6 "A give is one write"): a move or a give of a line is one request.
--
-- Until now `inventory.move` sent up to three requests, each waiting for the one before: public.move_into_stack (a
-- same-name stack where it lands takes it), then, when nothing joined, public.split_inventory_line (part of a stack) and
-- an update of the line; after a join, a read of the stack. public.move_line does all of it in one call, in the same
-- order, with the same statements, and gives back the line as the person sees it.
--
-- Security invoker, on purpose: the move itself is the same update the app sent, so the lines' own access rules judge it
-- exactly as before ("inventory lines: change, or hand on, what you may change", and the read rule on the line given
-- back), and every trigger (version check, repeat of a request, log) runs as before. The join stays in
-- public.move_into_stack (security definer, unchanged: it counts onto a stack the mover may not change themselves).
-- It adds no read a player could not make before (hard rule 5): it gives back only a line the read rule lets them read.
--
-- One difference from the three requests: when part of a stack is split off and the move of that part is then refused
-- by the access rules, the split is undone with it (one transaction), where the split used to stay.
--
-- public.move_into_stack and public.split_inventory_line are left as they are (devices still on the old app call them).
-- Drops, renames or deletes no data.
--
-- calls: public.move_into_stack from 20261122100000_k22_unidentified_face.sql
-- calls: public.split_inventory_line from 20261122100000_k22_unidentified_face.sql

-- `whole`: the app's own word that the whole line goes (its count of it equals how many go), as before; otherwise part
-- of it is split off first. Returns the line moved (or the stack it joined), or no row when the access rules matched
-- nothing (the app then says why, as before).
create function public.move_line(
  line uuid, how_many integer, whole boolean, to_actor uuid, to_location uuid, to_container uuid,
  seen_version integer default null
) returns setof public.inventory_lines
language plpgsql security invoker set search_path = '' as $$
declare
  joined uuid;
  moving uuid := move_line.line;
  moved public.inventory_lines;
begin
  joined := public.move_into_stack(move_line.line, how_many, to_actor, to_location, to_container, seen_version);
  if joined is not null then
    return query select l.* from public.inventory_lines l where l.id = joined;
    return;
  end if;
  if not coalesce(whole, false) then
    moving := public.split_inventory_line(move_line.line, how_many, seen_version);
  end if;
  update public.inventory_lines l
  set actor_id = to_actor, location_id = to_location, container_line_id = to_container, equipped = false,
    version = case when coalesce(whole, false) then coalesce(seen_version, l.version) else l.version end
  where l.id = moving
  returning l.* into moved;
  if moved.id is null then
    if not coalesce(whole, false) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return;
  end if;
  return next moved;
end;
$$;
revoke execute on function public.move_line(uuid, integer, boolean, uuid, uuid, uuid, integer) from public, anon;
grant execute on function public.move_line(uuid, integer, boolean, uuid, uuid, uuid, integer) to authenticated, service_role;
