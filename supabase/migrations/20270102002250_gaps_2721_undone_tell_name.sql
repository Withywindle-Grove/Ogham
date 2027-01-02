-- The name of an unidentified item after an Undo (#2721; hard rule 5). Data and logic only: no screen.
--
-- What it changes, plainly: an unidentified item with no "appears as" is named by the word of the category it shows. An Undo
-- that changes that category now names it by that word too, as a hide does (public.untell_item). A name the GM gave, and a
-- name with an "appears as", are left as they are.
-- It replaces one function (same grants; its trigger stands). It drops, renames and deletes nothing, and changes no row: a line
-- stored before is put right by the next Undo on it or an edit of its look, and is counted before the push.

-- As there, and: the last part of an Undo, the item's name.
-- builds on: private.check_face from 20270102001930_town_2262_made.sql
create or replace function private.check_face() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  told public.events;
  true_category text;
begin
  new.identified := coalesce(new.identified, true);
  new.appears_as := coalesce(new.appears_as, '');
  new.noticed := coalesce(new.noticed, '');
  new.revealed_fields := coalesce(new.revealed_fields, '{}');
  if tg_op = 'UPDATE' and nullif(current_setting('grimoire.reverting', true), '') is not null
    and not (old.revealed_fields <@ new.revealed_fields) then
    select * into told from public.events e where e.id = current_setting('grimoire.reverting', true)::uuid;
    if told.type in ('inventory.tell', 'inventory.reveal') and told.target_id = new.id and exists (
      select 1 from public.events s
      where s.campaign_id = new.campaign_id and s.target_table = 'inventory_lines' and s.target_id = new.id
        and s.seq > told.seq and s.request_id is not null
        and s.before ? 'qty' and s.after ? 'qty' and (s.after ->> 'qty')::integer < (s.before ->> 'qty')::integer
        and exists (
          select 1 from public.events p
          where p.campaign_id = s.campaign_id and p.request_id = s.request_id and p.target_table = 'inventory_lines'
            and p.before is null and p.target_id is distinct from new.id)
    ) then
      raise exception 'Some of it was split off and handed on since, so what was told can''t be hidden again.';
    end if;
  end if;
  -- #2721: the word of the true category is no name for an item that shows another one.
  if tg_op = 'UPDATE' and nullif(current_setting('grimoire.reverting', true), '') is not null
    and not new.identified and new.appears_as = '' then
    true_category := private.line_true_category(new);
    if new.category is distinct from true_category and new.name = private.face_name(new.campaign_id, '', true_category) then
      new.name := private.face_name(new.campaign_id, '', new.category);
    end if;
  end if;
  if (select auth.uid()) is null or private.is_gm(new.campaign_id)
    or nullif(current_setting('grimoire.reverting', true), '') is not null
    or nullif(current_setting('grimoire.splitting', true), '') is not null
    or (tg_op = 'INSERT' and coalesce(current_setting('grimoire.landed_face', true) = new.id::text, false)) then
    return new;
  end if;
  if tg_op = 'INSERT' then
    if not new.identified or new.appears_as <> '' or new.noticed <> '' or cardinality(new.revealed_fields) > 0 then
      raise exception 'Only the GM changes what players see of an item.' using errcode = '42501';
    end if;
    return new;
  end if;
  if new.identified is distinct from old.identified or new.appears_as is distinct from old.appears_as
    or new.noticed is distinct from old.noticed or new.revealed_fields is distinct from old.revealed_fields then
    raise exception 'Only the GM changes what players see of an item.' using errcode = '42501';
  end if;
  return new;
end;
$$;
