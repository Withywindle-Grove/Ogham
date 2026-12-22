-- Pack 10b fix round 3b (#1034; follow-up of 20261219220000_pack10b_fix3_1034_face_word_and_hidden_lines.sql, hard rule
-- 5): that migration names a hidden magic item with no "appears as" by its face's word ("Arrows", not "Arrow of power"),
-- but the join on an add (public.join_added_line) still named the thing added by its true category's word, so a second
-- lot of the same hidden arrows no longer found its stack and made a second line.
--
-- What it changes, plainly.
--   public.join_added_line names the thing added as private.copy_item_details names the line: with no "appears as", by
--   the word of the category its face shows (the face's while it is magic). Same name, arguments, security and grants;
--   nothing else differs.
-- Drops, renames or deletes no table, column or row; no read rule changes.
--
-- builds on: public.join_added_line from 20261122100000_k22_unidentified_face.sql

-- As in 20261122100000_k22_unidentified_face.sql, with the face's word for a magic item.
create or replace function public.join_added_line(
  campaign uuid, actor uuid, location uuid, container uuid, entry uuid, how_many integer, made_id uuid,
  how_got text default 'found', cost text default '', note text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  done boolean;
  joined uuid;
  item public.library_entries;
  item_name text;
  item_stack integer;
  target public.inventory_lines;
  whole jsonb;
  added public.inventory_lines;
begin
  select r.done, r.line into done, joined from private.request_join_done() r;
  if done then
    return joined;
  end if;
  if how_many is null or how_many < 1 or entry is null
    or coalesce(how_got, '') not in ('bought', 'found', 'given')
    or (how_got = 'given' and not private.is_gm(campaign))
    or exists (select 1 from public.inventory_lines l where l.id = made_id)
    or not private.may_change_carrier(campaign, actor, location) then
    return null;
  end if;
  select e.* into item from public.library_entries e where e.id = entry;
  if item.id is null or item.kind <> 'item' or (item.data ? 'charges')
    or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = item.pack_id) then
    return null;
  end if;
  -- As private.copy_item_details names and counts the new line.
  item_name := item.name;
  if item.data ->> 'bundle' ~ '^[0-9]+$' and (item.data ->> 'bundle')::integer > 1 then
    item_name := coalesce(nullif(trim(item.data ->> 'unitName'), ''), item.name);
  end if;
  item_stack := case when item.data ->> 'stack' ~ '^[0-9]+$' then (item.data ->> 'stack')::integer else 1 end;
  -- Only a thing carried in numbers joins (sw-10): several to a slot (07's stack) or sold in a bundle (07's bundle).
  if item_stack <= 1 and not (item.data ->> 'bundle' ~ '^[0-9]+$' and (item.data ->> 'bundle')::integer > 1) then
    return null;
  end if;
  -- The line it would make, as private.copy_item_details would make it (K22a): its face when it starts unidentified.
  whole := item.data || coalesce((select s.data from public.library_entry_secrets s where s.id = item.id), '{}'::jsonb);
  added.source_pack_id := item.pack_id;
  added.source_entry_id := item.pack_entry_id;
  added.revealed_fields := '{}';
  if private.starts_unidentified(campaign, whole) then
    added.identified := false;
    added.appears_as := left(btrim(coalesce(whole ->> 'appearsAs', '')), 200); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql (as private.copy_item_details trims the same words).
    added.noticed := left(btrim(coalesce(whole ->> 'noticed', '')), 2000); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql (as private.copy_item_details trims the same words).
    -- Fix 3b: named as the line is made (fix 3), by the word of the category its face shows: the face's while it is magic.
    item_name := private.face_name(campaign, added.appears_as, case
      when private.is_magic(whole, left(coalesce(item.data ->> 'category', ''), 60))
        then private.face_category(left(coalesce(item.data ->> 'category', ''), 60))
      else left(coalesce(item.data ->> 'category', ''), 60) end);
  else
    added.identified := true;
    added.appears_as := '';
    added.noticed := '';
  end if;
  select l.* into target from public.inventory_lines l
  where l.campaign_id = campaign and l.actor_id is not distinct from actor and l.location_id is not distinct from location
    and l.container_line_id is not distinct from container
    and private.same_stack_name(l.name, item_name)
    and (l.stack > 1 or l.per_units > 1)
    and private.stack_joinable(l)
    and private.same_face(l, added)
    -- A character still waiting for approval keeps its lines apart: creation's records count what each pick added.
    and (actor is null or exists (select 1 from public.actors a where a.id = actor and a.approval = 'approved'))
  order by l.created_at, l.id
  limit 1
  for update;
  if target.id is null then
    return null;
  end if;
  perform set_config('grimoire.event_reason', jsonb_build_object('join', jsonb_build_object(
    'howGot', how_got,
    'cost', case when how_got = 'bought' then left(btrim(coalesce(cost, '')), 100) else '' end, -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql.
    'note', left(btrim(coalesce(note, '')), 300)))::text, true); -- btrim-ok: copied unchanged from 20261122100000_k22_unidentified_face.sql.
  update public.inventory_lines l set qty = target.qty + how_many where l.id = target.id;
  perform set_config('grimoire.event_reason', '', true);
  return target.id;
end;
$$;
