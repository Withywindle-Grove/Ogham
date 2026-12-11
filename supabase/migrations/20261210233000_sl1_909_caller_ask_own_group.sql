-- SL1 (#909), fix forward of 20261210230000_sl1_909_caller_ask.sql (applied on TEST): the caller's ask always lands in
-- the caller's own group. The trigger kept a `group_number` sent with a direct insert into public.requests, so a caller
-- could file an ask in another group (read by that group's players, and one waiting per group). Now the group is the
-- caller's own (their character's row in public.party_group_members, else group 1, the party), whatever is sent.
-- Replaces private.request_move_on_ask() (its only definition, 20261210230000_sl1_909_caller_ask.sql); nothing else
-- changes. Drops, renames and deletes no data.

create or replace function private.request_move_on_ask() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  caller text;
  kept jsonb;
begin
  select c.settings ->> 'caller' into caller from public.campaigns c where c.id = new.campaign_id;
  if new.direction <> 'playerAsks' or new.actor_id is null or caller is null or caller <> new.actor_id::text
    or private.is_gm(new.campaign_id) then
    raise exception 'Only the caller asks the GM to move on.' using errcode = '42501';
  end if;
  -- Changed: the caller's own group, never one sent with the row.
  new.group_number := coalesce(
    (select m.group_number from public.party_group_members m where m.campaign_id = new.campaign_id and m.actor_id = new.actor_id limit 1),
    1);
  select coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb) into kept
  from jsonb_each(case when jsonb_typeof(new.prompt) = 'object' then new.prompt else '{}'::jsonb end) e
  where e.key in ('to', 'place', 'way', 'word', 'time', 'by')
    and jsonb_typeof(e.value) = 'string' and length(e.value #>> '{}') <= 200;
  new.prompt := kept;
  update public.requests r set status = 'withdrawn'
  where r.campaign_id = new.campaign_id and r.kind = 'moveOn' and r.status = 'waiting' and not r.undone
    and coalesce(r.group_number, 1) = new.group_number;
  return new;
end;
$$;
revoke execute on function private.request_move_on_ask() from public, anon, authenticated;
