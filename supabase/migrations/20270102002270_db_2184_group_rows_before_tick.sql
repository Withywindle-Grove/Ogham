-- The last of a group leaves it while the GM moves that group: no deadlock (#2184). When a number empties,
-- private.end_group_number closes its open rows as the request commits: the lost mark, the travel row and the turn state.
-- By then the request may hold the campaign's tick (a new group was made, or a character deleted, in the same request). The
-- GM's move holds the travel row and waits for the tick, so each waited for the other, and the database refused one
-- ("deadlock detected").
-- Now the last to leave a number, as their request sees it, takes its open rows at once. The tick is counted at the end of a
-- request, so the rows always come before it. They are taken in the order in which a step of the clock takes them: the
-- turn, then the travel.
-- Only the last: a request that moves several people then has all their rows before the group's, so it can't cross with one
-- that moves one of them.
-- It adds one function and two triggers, and replaces none. It writes no row. No table, policy or stored row changes.

create function private.hold_group_rows() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  trip uuid;
begin
  if not exists (
    select 1 from public.party_group_members m where m.campaign_id = old.campaign_id and m.group_number = old.group_number and m.id <> old.id
  ) then
    select x.id into trip from public.expeditions x where x.campaign_id = old.campaign_id and x.ended_at is null and not x.undone;
    perform 1 from public.turn_states s
    where s.campaign_id = old.campaign_id and s.group_number = old.group_number and not s.closed and not s.undone
    order by s.id for no key update;
    perform 1 from public.travel_groups t
    where t.campaign_id = old.campaign_id and t.expedition_id = trip and t.group_number = old.group_number and not t.undone
    order by t.id for no key update;
    perform 1 from public.group_lost l
    where l.campaign_id = old.campaign_id and l.expedition_id = trip and l.group_number = old.group_number and l.found_day is null and not l.undone
    order by l.id for no key update;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke execute on function private.hold_group_rows() from public, anon, authenticated;

create trigger hold_group_rows before update of group_number on public.party_group_members
  for each row when (old.group_number is distinct from new.group_number) execute function private.hold_group_rows();
create trigger hold_group_rows_on_delete before delete on public.party_group_members
  for each row execute function private.hold_group_rows();
