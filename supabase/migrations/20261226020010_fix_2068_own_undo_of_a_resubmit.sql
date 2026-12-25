-- A player's own Undo of sending a character to the GM again (ticket #2068). docs/03 gives a player the Undo of their own
-- logged change while nothing changed since, and the Log offers it on this line; the guard on public.actors refused it,
-- since only the GM marks a character as sent back.
--
-- The guard now lets a waiting character go back to sent back while the database's Undo puts back a line that says
-- exactly that change, of that character, written by the person undoing it. Undo's own checks stay: only a character that
-- still waits for the GM is put back. Any other way is refused as before.
--
-- One new function; private.guard_actor_update keeps its signature and settings, with one condition more. Drops, renames
-- and deletes no data; changes no stored row.

-- Whether the Undo running now puts back this person's own send of this character. `grimoire.reverting` is set only by
-- the database's Undo (private.undo_put_back), as private.level_confirm_through reads it.
create function private.own_send_back_through(actor uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  reverting text := nullif(current_setting('grimoire.reverting', true), '');
begin
  if reverting is null or reverting !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return exists (
    select 1 from public.events e
    where e.id = reverting::uuid and e.target_table = 'actors' and e.target_id = actor
      and e.before ->> 'approval' = 'rejected' and e.after ->> 'approval' = 'pending'
      and e.actor_user_id = (select auth.uid())
  );
end;
$$;
revoke execute on function private.own_send_back_through(uuid) from public, anon;
grant execute on function private.own_send_back_through(uuid) to authenticated, service_role;

-- One condition more, on the approval; the rest as it was.
-- builds on: private.guard_actor_update from 20261211200000_lu7_830_training_data.sql
create or replace function private.guard_actor_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id then
    raise exception 'A character can''t move to another campaign.' using errcode = '42501';
  end if;
  if private.is_gm(old.campaign_id) then
    return new;
  end if;
  if new.owner_type is distinct from old.owner_type
    or new.owner_user_id is distinct from old.owner_user_id
    or new.kind is distinct from old.kind
    or (new.company_id is distinct from old.company_id
        and nullif(current_setting('grimoire.joining', true), '') is distinct from old.id::text) then
    raise exception 'Only the GM can change a character''s owner, kind or company.' using errcode = '42501';
  end if;
  if new.review_note is distinct from old.review_note or new.review_sections is distinct from old.review_sections then
    raise exception 'Only the GM can write a review note.' using errcode = '42501';
  end if;
  if new.level is distinct from old.level and old.approval = 'approved' and not private.level_confirm_through(old.id) then
    raise exception 'Only the GM can change an approved character''s level.' using errcode = '42501';
  end if;
  if new.approval is distinct from old.approval
    and not (old.approval in ('rejected', 'draft') and new.approval = 'pending')
    and not (old.approval = 'pending' and new.approval = 'rejected' and private.own_send_back_through(old.id)) then
    raise exception 'Only the GM can approve or reject characters.' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
    and not (new.status = 'archived' and old.status <> 'archived' and old.approval = 'approved') then
    raise exception 'Players can only remove (archive) an approved character; the GM restores it.' using errcode = '42501';
  end if;
  return new;
end;
$$;
