-- Dies: the GM marks a character dead (ticket #1828, PM5 of docs/specs/player-tab.md, PLT8; ptb-16).
--
-- character.die is a function of its own, not a plain update from the app: what follows a death is done here, in the same
-- change. #1870 (docs/specs/pack-tab.md, PKT2) replaces it with one that also moves the character's things to the Party
-- Stash (pkb-27). Today it sets the status and nothing else.
--
-- The line of the log is written by private.log_change on public.actors, and it is everyone's, as every line of an
-- approved character is. Undo is the built one: it puts back the status the line says stood before.
--
-- One new function and one logged command. Replaces, drops, renames and deletes nothing; changes no stored row.

insert into public.logged_commands (name, level, gm_only) values ('character.die', 'simple', true);

-- Security invoker: the access rules and the guards of public.actors hold here as for any other change of the GM's.
create function public.character_dies(actor uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  who public.actors;
begin
  -- Locked, and read after the wait: the same request sent twice at once finds its own change below.
  select * into who from public.actors a where a.id = character_dies.actor for update;
  if who.id is null or not private.is_gm(who.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Sent again after a lost answer: it counts once, whatever was done since.
  if private.repeated_request('actors', who.id) then
    return;
  end if;
  if who.approval <> 'approved' or who.status = 'archived' then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if who.status = 'dead' then
    raise exception '% is dead already.', who.name;
  end if;
  update public.actors a set status = 'dead' where a.id = who.id;
end;
$$;
revoke execute on function public.character_dies(uuid) from public, anon;
grant execute on function public.character_dies(uuid) to authenticated, service_role;
