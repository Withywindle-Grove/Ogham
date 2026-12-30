-- A group number used again starts clean (audit row 92; ticket #2008). When the last member of a group leaves its number
-- (Join up, a lone member who picks another group, the Undo of a split, or a character deleted for good), the group is no
-- more, but its open rows stayed live under the number, and the next group given that number took them over. They close
-- now, in the same action, once every move of it is made (a deferred trigger): an action can empty a number and fill it
-- again, as when the last two groups join and everyone is the party, group 1, again. That number then keeps its rows, as
-- before.
--   * the open lost mark (public.group_lost): the group found the way that day;
--   * the travel row of the expedition under way (public.travel_groups), with its points and any shortfall: ended
--     (`undone`), so the next group's day starts as a new number's does;
--   * the live turn state (public.turn_states): closed.
-- Undo of that action opens them again, also for a player: the closes are written with the owner's rights, in a request
-- of their own (worked out from the action's), so no row or line a player may not read decides their Undo. A row that
-- changed since, or whose place a new row has taken, stays as it is.
--
-- Left as it is, and why:
--   * what the group was shown (gk-1): knowledge stays with the number;
--   * the evening's camp (public.camps): Next day still counts the meals eaten and the fire burnt there;
--   * its choices of the turn (public.turn_actions): each is a character's own, and the clock closes it.
--
-- Who reads the new log lines: as each table's lines today (the lost mark's and the turn state's are the GM's alone; the
-- travel row's go to the group's players, none are left, so the GM's). They carry no command's name, so the log shows
-- them only with every change on.
--
-- Replaces one function, private.travel_group_rules (same signature, result, security settings and grants), to let this
-- trigger end a travel row; adds one function and two triggers. Drops, renames and deletes no data; the migration writes
-- no rows.

-- realtime-ok: closing or opening a group's own rows is a change its readers wait for; each row changes at most once an
-- action.
-- builds on: private.travel_group_rules from 20261103110000_m5b_1_travel.sql
create or replace function private.travel_group_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  -- Set by private.end_group_number alone, which ends the row of a number nobody is in.
  ending boolean := coalesce(current_setting('grimoire.group_ending', true), '') = 'on';
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.expeditions x where x.id = new.expedition_id and x.campaign_id = new.campaign_id) then
      raise exception 'That expedition isn''t in this campaign.';
    end if;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.expedition_id is distinct from old.expedition_id
    or new.group_number is distinct from old.group_number or new.created_by is distinct from old.created_by then
    raise exception 'That can''t be changed.';
  end if;
  if old.undone and not reverting then
    raise exception 'That was undone.';
  end if;
  if not reverting and not ending then
    new.undone := old.undone;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.travel_group_rules() from public, anon, authenticated;

create function private.end_group_number() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  this_request text := private.request_tag() ->> 'requestId';
  -- The request the closes of an action are written under.
  closes constant text := ':group-ended';
  trip uuid;
  reverted public.events;
  closed public.events;
  -- What the action's settings were, put back at the end.
  own_type text := coalesce(current_setting('grimoire.event_type', true), '');
  own_request text := coalesce(current_setting('grimoire.request_id', true), '');
  own_reverting text := coalesce(current_setting('grimoire.reverting', true), '');
begin
  select x.id into trip from public.expeditions x where x.campaign_id = old.campaign_id and x.ended_at is null and not x.undone;
  perform set_config('grimoire.event_type', 'group.ended', true);
  perform set_config('grimoire.reverting', '', true);

  -- The number they left, when nobody is in it any more.
  if not exists (
    select 1 from public.party_group_members m where m.campaign_id = old.campaign_id and m.group_number = old.group_number
  ) then
    perform set_config('grimoire.request_id', case when this_request is null then '' else md5(this_request || closes)::uuid::text end, true);
    perform set_config('grimoire.group_ending', 'on', true);
    update public.group_lost l
    set found_day = greatest(l.since_day, coalesce((
      select t.day from public.travel_groups t where t.expedition_id = l.expedition_id and t.group_number = l.group_number and not t.undone
    ), l.since_day))
    where l.campaign_id = old.campaign_id and l.expedition_id = trip and l.group_number = old.group_number
      and l.found_day is null and not l.undone;
    update public.travel_groups t set undone = true
    where t.campaign_id = old.campaign_id and t.expedition_id = trip and t.group_number = old.group_number and not t.undone;
    update public.turn_states s set closed = true
    where s.campaign_id = old.campaign_id and s.group_number = old.group_number and not s.closed and not s.undone;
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
revoke execute on function private.end_group_number() from public, anon, authenticated;

create constraint trigger end_group_number after update of group_number on public.party_group_members
  deferrable initially deferred for each row when (old.group_number is distinct from new.group_number) execute function private.end_group_number();
create constraint trigger end_group_number_on_delete after delete on public.party_group_members
  deferrable initially deferred for each row execute function private.end_group_number();
