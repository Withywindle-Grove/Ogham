-- The last two people of a group leave it at the same moment: the group is ended (#2871). Each request saw the other's
-- character still in the group (its move was not committed yet), so neither closed the group's open rows, and the next
-- group given that number started with its travel, its turn and its lost mark.
--
-- Now a request in which someone leaves a number takes the campaign's tick before it looks whether anyone is left
-- (private.tick_campaign, as private.record_load_tier does since #2183). The look runs as the request commits, and only one
-- request of a campaign holds the tick: the second waits until the first is done, and then sees that its character left.
-- The request takes the tick at its commit anyway, so this adds no lock. A lock on the number's public.party_groups row
-- would: a request that made a new group has the tick by then, and it and one that had the row would wait for each other.
--
-- The rows now close in the order in which the clock's step takes them: the turn, the travel, the lost mark. The day of the
-- lost mark is read before the travel closes.
--
-- What is left: the second of two such requests closes rows that it did not take before the tick (private.hold_group_rows
-- takes them only for one who sees that they are the last). If the GM moves that same group, or the clock, at that moment
-- too, the database can still stop one of the three; the app sends a stopped request again.
--
-- builds on: private.end_group_number from 20261226000710_audit_92_group_number_again.sql
-- Calls private.tick_campaign from 20270102000050_speed_2336_skip_when_unchanged.sql.
-- Replaces that one function: the same signature, settings and rights. Drops, renames and deletes nothing; writes no row and
-- changes no access rule.
-- Test: supabase/tests/db-2871-two-leave-at-once.test.ts.

-- realtime-ok: closing or opening a group's own rows is a change its readers wait for; each row changes at most once an
-- action.
create or replace function private.end_group_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  this_request text := private.request_tag() ->> 'requestId';
  -- The request the closes of an action are written under.
  closes constant text := ':group-ended';
  trip uuid;
  travel_day integer;
  reverted public.events;
  closed public.events;
  -- What the action's settings were, put back at the end.
  own_type text := coalesce(current_setting('grimoire.event_type', true), '');
  own_request text := coalesce(current_setting('grimoire.request_id', true), '');
  own_reverting text := coalesce(current_setting('grimoire.reverting', true), '');
begin
  -- Before any look: another request in which someone leaves is done first, or waits for this one (#2871).
  perform private.tick_campaign(old.campaign_id);
  select x.id into trip from public.expeditions x where x.campaign_id = old.campaign_id and x.ended_at is null and not x.undone;
  perform set_config('grimoire.event_type', 'group.ended', true);
  perform set_config('grimoire.reverting', '', true);

  -- The number they left, when nobody is in it any more.
  if not exists (
    select 1 from public.party_group_members m where m.campaign_id = old.campaign_id and m.group_number = old.group_number
  ) then
    perform set_config('grimoire.request_id', case when this_request is null then '' else md5(this_request || closes)::uuid::text end, true);
    perform set_config('grimoire.group_ending', 'on', true);
    select t.day into travel_day from public.travel_groups t
    where t.campaign_id = old.campaign_id and t.expedition_id = trip and t.group_number = old.group_number and not t.undone;
    update public.turn_states s set closed = true
    where s.campaign_id = old.campaign_id and s.group_number = old.group_number and not s.closed and not s.undone;
    update public.travel_groups t set undone = true
    where t.campaign_id = old.campaign_id and t.expedition_id = trip and t.group_number = old.group_number and not t.undone;
    update public.group_lost l set found_day = greatest(l.since_day, coalesce(travel_day, l.since_day))
    where l.campaign_id = old.campaign_id and l.expedition_id = trip and l.group_number = old.group_number
      and l.found_day is null and not l.undone;
    perform set_config('grimoire.group_ending', '', true);
  end if;

  -- An Undo that puts someone back into a number: what the undone action closed there opens again.
  if tg_op = 'UPDATE' then
    select u.* into reverted
    from public.events e join public.events u on u.id = e.reverts_event_id
    where e.campaign_id = new.campaign_id and e.target_table = 'party_group_members' and e.target_id = new.id
      and e.created_at >= now() and (e.after ->> 'group_number')::integer = new.group_number
    order by e.seq desc limit 1;
    if reverted.request_id is not null and exists (
      select 1 from public.party_group_members m where m.id = new.id and m.group_number = new.group_number
    ) then
      perform set_config('grimoire.request_id', case when this_request is null then '' else md5(this_request || ':group-back')::uuid::text end, true);
      for closed in
        select * from public.events c
        where c.campaign_id = new.campaign_id and c.request_id = md5(reverted.request_id::text || closes)::uuid
          and c.actor_user_id is not distinct from reverted.actor_user_id
          and c.target_table in ('group_lost', 'travel_groups', 'turn_states')
          and not exists (select 1 from public.events r where r.reverts_event_id = c.id)
        order by c.seq desc
      loop
        perform set_config('grimoire.reverting', closed.id::text, true);
        if closed.target_table = 'group_lost' then
          update public.group_lost l set found_day = null
          where l.id = closed.target_id and l.group_number = new.group_number and l.expedition_id = trip and not l.undone
            and to_jsonb(l.found_day) = closed.after -> 'found_day'
            and not exists (
              select 1 from public.group_lost o
              where o.expedition_id = l.expedition_id and o.group_number = l.group_number and o.found_day is null and not o.undone
            );
        elsif closed.target_table = 'travel_groups' then
          update public.travel_groups t set undone = false
          where t.id = closed.target_id and t.group_number = new.group_number and t.expedition_id = trip and t.undone
            and not exists (
              select 1 from public.travel_groups o
              where o.expedition_id = t.expedition_id and o.group_number = t.group_number and not o.undone
            );
        else
          update public.turn_states s set closed = false
          where s.id = closed.target_id and s.group_number = new.group_number and s.closed and not s.undone
            and not exists (
              select 1 from public.turn_states o
              where o.campaign_id = s.campaign_id and o.group_number = s.group_number and not o.closed and not o.undone
            );
        end if;
      end loop;
    end if;
  end if;

  perform set_config('grimoire.reverting', own_reverting, true);
  perform set_config('grimoire.request_id', own_request, true);
  perform set_config('grimoire.event_type', own_type, true);
  return null;
end;
$$;
