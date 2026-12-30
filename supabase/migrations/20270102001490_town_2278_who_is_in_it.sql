-- Who is in an encounter of a town (#2278; docs/specs/town.md, TWN13, L13): the GM picks the characters, and a player with
-- none of them in it learns nothing of it.
--
-- What it changes, plainly.
--   1. public.waiting_encounters has a column `who`: the characters picked. It is empty for every encounter there is, and
--      for each one that is the whole group's. Then nothing changes: the same players read the same lines.
--   2. One function says who reads an encounter: private.who_is_in_encounter. The Log's lines of the answers, the words that
--      the GM shows, the encounter's XP and a thing given from it ask it.
--   3. An encounter with characters picked waits until the GM ends it: also with no expedition, and beside the party's own.
--   4. Its changes tell the other players' devices that the campaign's clock moved, as any act of the GM's, nothing more.
--   5. public.queue_encounter and public.meet_encounter take `who` as their last argument. Left out, as every app before
--      this one leaves it: the whole group, as before.
-- It replaces thirteen functions and one read rule (party_xp_lines). It drops, renames and deletes no data.

-- 1. --------------------------------------------------------------------------------------------------------------------

alter table public.waiting_encounters add column who uuid[]
  constraint waiting_encounters_who_somebody check (who is null or cardinality(who) > 0);
comment on column public.waiting_encounters.who is 'The characters that the GM picked for an encounter in a town; null: its group is in it.';

-- As there, and: who is picked is a character in play here, once each, and never changes after.
-- builds on: private.waiting_encounter_rules from 20261205100000_en2_encounter_answers.sql
create or replace function private.waiting_encounter_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  setting_watch boolean := current_setting('grimoire.set_watch', true) = 'on';
  hit public.check_results;
  met public.places;
  picked uuid[];
begin
  if tg_op = 'INSERT' then
    if new.check_result_id is not null then
      select * into hit from public.check_results r where r.id = new.check_result_id;
      if hit.id is null or hit.campaign_id <> new.campaign_id or hit.outcome <> 'hit' or hit.undone then
        raise exception 'Only a hit that stands can wait as an encounter.';
      end if;
      new.expedition_id := hit.expedition_id;
      new.place_id := null;
      new.pieces := null;
      new.group_number := null;
    else
      select * into met from public.places p where p.id = new.place_id;
      if met.id is null or met.campaign_id <> new.campaign_id or met.undone then
        raise exception 'That place isn''t in this campaign.';
      end if;
      select x.id into new.expedition_id from public.expeditions x
      where x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone
      order by x.created_at desc limit 1;
    end if;
    if new.who is not null then
      select array_agg(p.id order by p.at) into picked from (select w.id, min(w.at) as at from unnest(new.who) with ordinality w(id, at) group by w.id) p;
      if picked is null then
        raise exception 'Pick who is in it.';
      end if;
      if exists (
        select 1 from unnest(picked) w(id)
        where not exists (
          select 1 from public.actors a
          where a.id = w.id and a.campaign_id = new.campaign_id and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
        )
      ) then
        raise exception 'Only a character in play in this campaign can be in it.';
      end if;
      new.who := picked;
    end if;
    new.watch := nullif(trim(coalesce(new.watch, '')), '');
    new.state := 'waiting';
    new.started_at := null;
    new.dismissed_at := null;
    new.undone := false;
    new.created_by := (select auth.uid());
  else
    new.campaign_id := old.campaign_id;
    new.expedition_id := old.expedition_id;
    new.check_result_id := old.check_result_id;
    new.place_id := old.place_id;
    new.pieces := old.pieces;
    new.group_number := old.group_number;
    new.who := old.who;
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if not reverting then
      new.undone := old.undone;
      if setting_watch then
        new.watch := nullif(trim(coalesce(new.watch, '')), '');
      else
        new.watch := old.watch;
      end if;
      if new.state <> old.state then
        if old.state <> 'waiting' then
          raise exception 'That encounter was already %.', old.state;
        end if;
        if new.state = 'started' then
          new.started_at := now();
          new.dismissed_at := old.dismissed_at;
        else
          new.dismissed_at := now();
          new.started_at := old.started_at;
        end if;
      else
        new.started_at := old.started_at;
        new.dismissed_at := old.dismissed_at;
      end if;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- The two commands take one argument more, so each is made again; a call without it means the same as before.
drop function public.queue_encounter(uuid);
-- As there, with `who`.
-- builds on: public.queue_encounter from 20261103100000_m5b_2_waiting_encounters.sql
create function public.queue_encounter(result uuid, who uuid[] default null) returns public.waiting_encounters
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('waiting_encounters');
  found public.waiting_encounters;
  hit public.check_results;
begin
  if made is not null then
    select * into found from public.waiting_encounters w where w.id = made;
    return found;
  end if;
  select * into hit from public.check_results r where r.id = result;
  if hit.id is null or not private.is_gm(hit.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into found from public.waiting_encounters w where w.check_result_id = result and not w.undone;
  if found.id is not null then
    return found;
  end if;
  insert into public.waiting_encounters (campaign_id, check_result_id, who) values (hit.campaign_id, result, queue_encounter.who)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.queue_encounter(uuid, uuid[]) from public, anon;
grant execute on function public.queue_encounter(uuid, uuid[]) to authenticated, service_role;

drop function public.meet_encounter(uuid, jsonb, integer);
-- As there, with `who`.
-- builds on: public.meet_encounter from 20261226021622_fight_2074_multiplied_count.sql
create function public.meet_encounter(place uuid, pieces jsonb, party_group integer default null, who uuid[] default null) returns public.waiting_encounters
language plpgsql security invoker set search_path = '' as $$
declare
  made uuid := private.made_by_request('waiting_encounters');
  found public.waiting_encounters;
  met public.places;
  picked jsonb;
  dice text[];
  meeting integer := party_group;
begin
  if made is not null then
    select * into found from public.waiting_encounters w where w.id = made;
    return found;
  end if;
  select * into met from public.places p where p.id = meet_encounter.place;
  if met.id is null or not private.is_gm(met.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if met.undone then
    raise exception 'That place was undone.';
  end if;
  if jsonb_typeof(meet_encounter.pieces) is distinct from 'array' or jsonb_array_length(meet_encounter.pieces) = 0 then
    raise exception 'Pick who they meet first.';
  end if;
  if jsonb_array_length(meet_encounter.pieces) > 50 then
    raise exception 'That''s more than 50 to meet at once.';
  end if;
  for picked in select value from jsonb_array_elements(meet_encounter.pieces) loop
    -- A dice count, as the book writes it (C2 "A"): "1d4", "d6", "2d6+1", "1d4 × 10". Its parts: the dice, their sides, the
    -- sign and what is added, what the sum is multiplied by. Null for any other words.
    dice := case when jsonb_typeof(picked -> 'count') = 'string'
      then regexp_match(picked ->> 'count', '^([0-9]{0,2})d([0-9]{1,3})(?: ?([+−-]) ?([0-9]{1,3}))?(?: ?[×x*] ?([0-9]{1,3}))?$', 'i') end;
    if jsonb_typeof(picked) <> 'object'
      or (picked ->> 'piece') is null and nullif(trim(coalesce(picked ->> 'statBlockId', '')), '') is null
        and nullif(trim(coalesce(picked ->> 'npcId', '')), '') is null
      or length(coalesce(picked ->> 'statBlockId', '')) > 200 or length(coalesce(picked ->> 'npcId', '')) > 200
      or (picked ? 'count' and case
        when jsonb_typeof(picked -> 'count') = 'number'
          then (picked ->> 'count')::numeric <> trunc((picked ->> 'count')::numeric) or (picked ->> 'count')::numeric not between 1 and 999
        when dice is null then true
        -- A multiplied count's highest roll is a count too: from 1 to 999.
        when dice[5] is not null
          then (coalesce(nullif(dice[1], ''), '1')::integer * dice[2]::integer
            + (case when dice[3] = '+' then 1 else -1 end) * coalesce(dice[4], '0')::integer) * dice[5]::integer not between 1 and 999
        else false end) then
      raise exception 'That isn''t someone at this place.';
    end if;
    if (picked ->> 'piece') is not null and not exists (
      select 1 from public.place_pieces pp
      where pp.id::text = picked ->> 'piece' and pp.place_id = met.id and not pp.undone
    ) then
      raise exception 'That isn''t someone at this place.';
    end if;
  end loop;
  if meeting is not null and not exists (select 1 from public.party_groups g where g.campaign_id = met.campaign_id and g.number = meeting) then
    raise exception 'That group isn''t in this campaign.';
  end if;
  if meeting is null and private.party_split(met.campaign_id) then
    select min(g.number) into meeting from public.party_groups g
    where g.campaign_id = met.campaign_id and (private.current_group_place(met.campaign_id, g.number)).place_id = met.id
    having count(*) = 1;
  end if;
  insert into public.waiting_encounters (campaign_id, place_id, pieces, group_number, who)
  values (met.campaign_id, met.id, meet_encounter.pieces, meeting, meet_encounter.who)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.meet_encounter(uuid, jsonb, integer, uuid[]) from public, anon;
grant execute on function public.meet_encounter(uuid, jsonb, integer, uuid[]) to authenticated, service_role;

-- 2. --------------------------------------------------------------------------------------------------------------------

-- Who is in an encounter, as the players who read of it: those of the characters picked; with nobody picked, those of the
-- group it is for; null, every member (the whole party's). The app's own copy for the GM's device: whoIsInEncounter.
create function private.who_is_in_encounter(encounter uuid, group_no integer) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case
    when w.who is not null then array(
      select distinct a.owner_user_id from public.actors a
      where a.id = any (w.who) and a.owner_type = 'user' and a.owner_user_id is not null
    )
    when group_no is not null then private.group_readers(w.campaign_id, group_no)
  end
  from public.waiting_encounters w where w.id = encounter;
$$;
revoke execute on function private.who_is_in_encounter(uuid, integer) from public, anon, authenticated;

-- The same for a check's hit: by the last encounter that it made with characters picked, also one undone since. Null: every member.
create function private.who_reads_hit(hit uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select private.who_is_in_encounter(w.id, null) from public.waiting_encounters w
  where w.check_result_id = hit and w.who is not null
  order by w.created_at desc, w.id
  limit 1;
$$;
revoke execute on function private.who_reads_hit(uuid) from public, anon, authenticated;

-- And for a line of party XP: by the encounter that it came from. Null: every member.
create function private.who_reads_party_xp(from_kind text, from_ref text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when from_kind = 'encounter' and from_ref ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
    then private.who_is_in_encounter(from_ref::uuid, null) end;
$$;
revoke execute on function private.who_reads_party_xp(text, text) from public, anon, authenticated;

-- As there, but private.who_is_in_encounter says who reads it. Characters picked are no group: their line names none.
-- builds on: private.log_audience_encounter_answers from 20261205100000_en2_encounter_answers.sql
create or replace function private.log_audience_encounter_answers(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language plpgsql stable security definer set search_path = '' as $$
declare
  this_row jsonb := coalesce(new_row, old_row);
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  undone_line public.events;
begin
  who_sees := 'gm';
  owner := null;
  group_no := null;
  readers := null;
  if this_row ->> 'kind' = 'reaction' then
    return;
  end if;
  if reverting is not null then
    select * into undone_line from public.events e where e.id = reverting;
    if undone_line.audience = 'all' then
      who_sees := 'all';
    elsif undone_line.audience = 'group' then
      who_sees := 'group';
      group_no := undone_line.group_number;
      readers := undone_line.group_user_ids;
    end if;
    return;
  end if;
  readers := private.who_is_in_encounter((this_row ->> 'encounter_id')::uuid, (this_row ->> 'group_number')::integer);
  if readers is null then
    who_sees := 'all';
    return;
  end if;
  who_sees := 'group';
  if not exists (select 1 from public.waiting_encounters w where w.id = (this_row ->> 'encounter_id')::uuid and w.who is not null) then
    group_no := (this_row ->> 'group_number')::integer;
  end if;
end;
$$;

-- The line of an encounter's XP: read by those in it. One result more, so it is made again.
drop function private.log_audience_party_xp_lines(jsonb, jsonb);
-- builds on: private.log_audience_party_xp_lines from 20261211050000_lu2_824_party_xp.sql
create function private.log_audience_party_xp_lines(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid, out group_no integer, out readers uuid[])
language sql stable security definer set search_path = '' as $$
  select case when r.readers is null then 'all' else 'group' end, null::uuid, null::integer, r.readers
  from (select private.who_reads_party_xp(coalesce(new_row, old_row) ->> 'from_kind', coalesce(new_row, old_row) ->> 'from_ref') as readers) r;
$$;
revoke execute on function private.log_audience_party_xp_lines(jsonb, jsonb) from public, anon, authenticated;

create function private.may_read_party_xp(from_kind text, from_ref text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select auth.uid()) = any (private.who_reads_party_xp(from_kind, from_ref)), true);
$$;
revoke execute on function private.may_read_party_xp(text, text) from public, anon;
grant execute on function private.may_read_party_xp(text, text) to authenticated, service_role;
alter policy "party xp lines: members read" on public.party_xp_lines
  using (private.is_member(campaign_id) and (from_kind is distinct from 'encounter' or private.is_gm(campaign_id) or private.may_read_party_xp(from_kind, from_ref)));

-- As there, but the players' line is read by those in the encounter.
-- builds on: public.show_check_words from 20261126200000_sf_7a_reveal_words.sql
create or replace function public.show_check_words(result uuid, words text) returns public.check_reveals
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
  made uuid := private.made_by_request('check_reveals');
  hit public.check_results;
  said text := private.stock_trim(coalesce(show_check_words.words, ''));
  found public.check_reveals;
  readers uuid[];
begin
  if made is not null then
    select * into found from public.check_reveals r where r.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  -- The hit's row is locked, so two devices can't each make its standing reveal.
  select * into hit from public.check_results r where r.id = show_check_words.result for update;
  if who is null or hit.id is null or not private.is_gm(hit.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if hit.undone then
    raise exception 'That result was undone.';
  end if;
  if hit.outcome <> 'hit' then
    raise exception 'Only a hit has something to show.';
  end if;
  if said = '' then
    raise exception 'Write what the players see first.';
  end if;
  if length(said) > 2000 then
    raise exception 'That''s too long to show. Keep it under 2,000 characters.';
  end if;
  select * into found from public.check_reveals r where r.check_result_id = hit.id and not r.taken_back;
  if found.id is not null then
    if found.words = said then
      return found;
    end if;
    raise exception 'The players were shown other words for this. Take those back first.';
  end if;

  insert into public.check_reveals (campaign_id, check_result_id, words)
  values (hit.campaign_id, hit.id, said)
  returning * into found;

  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    request := null;
    part := null;
  end;
  -- Called with no tag, the two lines still read as one action.
  request := coalesce(request, gen_random_uuid());

  -- The GM's line (sf-20): the words, the hit, and the row as it is now, which names its table (check.setRoll keeps
  -- "<table>: <row>" as the GM read it). Read by the GM alone.
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, after, audience, request_id, request_part)
  values (hit.campaign_id, 'check.showWords', 'simple', who, 'check_reveals', found.id,
    jsonb_strip_nulls(jsonb_build_object('words', found.words, 'check_result_id', hit.id, 'row', hit.row_text)),
    'gm', request, part);
  -- The players' line (sf-20): the words they were shown, and which reveal. Nothing of the check: no hit, table, row,
  -- roll, stat line or count.
  readers := private.who_reads_hit(hit.id);
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, after, audience, group_user_ids, request_id, request_part)
  values (hit.campaign_id, 'check.showWords', 'simple', who, 'check_reveals', found.id,
    jsonb_build_object('shown', true, 'words', found.words), case when readers is null then 'all' else 'group' end, readers, request, part);
  return found;
end;
$$;

-- As there, but the players' line is read by those in the encounter.
-- builds on: public.take_back_check_words from 20261126200000_sf_7a_reveal_words.sql
create or replace function public.take_back_check_words(reveal uuid) returns public.check_reveals
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  tag jsonb := private.request_tag();
  request uuid;
  part integer;
  found public.check_reveals;
  readers uuid[];
begin
  select * into found from public.check_reveals r where r.id = take_back_check_words.reveal for update;
  if who is null or found.id is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.taken_back then
    return found;
  end if;
  update public.check_reveals r set taken_back = true, updated_at = now()
  where r.id = found.id
  returning * into found;

  begin
    request := (tag ->> 'requestId')::uuid;
    part := (tag ->> 'part')::integer;
  exception when others then
    request := null;
    part := null;
  end;
  request := coalesce(request, gen_random_uuid());

  -- The GM's line keeps the words that were taken back; the players' line says only that a reveal was taken back
  -- (the line of the showing, written before, keeps the words they were shown).
  -- Both are written as lines of their own (no `before`), so the log offers no Undo on them: showing again is the way back.
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, after, audience, request_id, request_part)
  values (found.campaign_id, 'check.takeBackWords', 'simple', who, 'check_reveals', found.id,
    jsonb_build_object('words', found.words, 'check_result_id', found.check_result_id, 'taken_back', true), 'gm', request, part);
  readers := private.who_reads_hit(found.check_result_id);
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, after, audience, group_user_ids, request_id, request_part)
  values (found.campaign_id, 'check.takeBackWords', 'simple', who, 'check_reveals', found.id, jsonb_build_object('shown', false), case when readers is null then 'all' else 'group' end, readers, request, part);
  return found;
end;
$$;

-- As there, but nothing of an encounter that a character of this reader is picked for is kept from them: it is their own.
-- builds on: private.check_result_untold_to from 20270102001473_town_2683_dawn_and_stayed.sql
create or replace function private.check_result_untold_to(result uuid, reader uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare
  trip record;
  stays boolean;
begin
  if check_result_untold_to.reader = any (private.who_reads_hit(check_result_untold_to.result)) then
    return false;
  end if;
  select r.campaign_id, coalesce(x.created_at, r.created_at) as created_at, x.who_went, coalesce(x.undone, false) as undone into trip
  from public.check_results r left join public.expeditions x on x.id = r.expedition_id
  where r.id = check_result_untold_to.result;
  if trip.undone and cardinality(trip.who_went) > 0 then
    select not bool_or(a.id = any (trip.who_went)) into stays
    from public.actors a
    where a.campaign_id = trip.campaign_id and a.owner_type = 'user' and a.owner_user_id = check_result_untold_to.reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
    return coalesce(stays, false);
  end if;
  if trip.campaign_id is null or not exists (
    select 1 from public.actors a join public.character_settlements s on s.actor_id = a.id and s.left_by is null and not s.undone
    where a.campaign_id = trip.campaign_id and a.owner_type = 'user' and a.owner_user_id = check_result_untold_to.reader
  ) then
    return false;
  end if;
  select bool_and(coalesce(trip.created_at >= private.parted_since(a.id), false)) into stays
  from public.actors a
  where a.campaign_id = trip.campaign_id and a.owner_type = 'user' and a.owner_user_id = check_result_untold_to.reader
    and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active';
  return coalesce(stays, false);
end;
$$;

-- As there, but the words of an encounter with characters picked reach the players of those alone.
-- builds on: public.revealed_words from 20270102001473_town_2683_dawn_and_stayed.sql
create or replace function public.revealed_words(campaign uuid)
returns table (id uuid, words text, shown_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.words, r.shown_at
  from public.check_reveals r
  join public.check_results c on c.id = r.check_result_id and not c.undone
  where r.campaign_id = revealed_words.campaign and not r.taken_back and private.is_member(revealed_words.campaign)
    and (private.is_gm(revealed_words.campaign) or coalesce((select auth.uid()) = any (private.who_reads_hit(r.check_result_id)), true))
    and (private.is_gm(revealed_words.campaign) or not private.check_result_untold(c.id))
  order by r.shown_at desc, r.id;
$$;

-- public.give_find for a thing given from an encounter. With characters picked, a thing given to a character is that player's
-- own line, as a purchase in a town is; one put in the party stash stays everybody's.
create function public.give_find_in_encounter(encounter uuid, campaign uuid, to_actor uuid, place uuid, things jsonb, coins jsonb, rows jsonb default '[]'::jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  kept text := coalesce(current_setting('grimoire.own_trade', true), '');
  card public.waiting_encounters;
  sent uuid;
begin
  select * into card from public.waiting_encounters w where w.id = encounter;
  if card.id is null or card.campaign_id is distinct from campaign or not private.is_gm(card.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if card.who is not null and to_actor is not null then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  sent := public.give_find(campaign => campaign, to_actor => to_actor, place => place, things => things, coins => coins, rows => rows);
  perform private.end_own_trade(card.campaign_id, (select a.owner_user_id from public.actors a where a.id = to_actor and a.owner_type = 'user'));
  perform private.close_own_trade(kept);
  return sent;
end;
$$;
revoke execute on function public.give_find_in_encounter(uuid, uuid, uuid, uuid, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.give_find_in_encounter(uuid, uuid, uuid, uuid, jsonb, jsonb, jsonb) to authenticated, service_role;

-- As there, but the Undo of a receiver's own line is that player's alone too.
-- builds on: public.undo_find from 20261115090000_dec_6_k16b_send_find.sql
create or replace function public.undo_find(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  change public.events;
  coin_line public.events;
  line public.inventory_lines;
  p public.purses;
  added jsonb := '{}'::jsonb;
  gm_line public.events;
  item text;
  known public.known_items;
  kept_trade text := coalesce(current_setting('grimoire.own_trade', true), '');
  receiver uuid;
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null or not private.is_gm(picked.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if picked.type <> 'find.give' or picked.request_id is null or picked.reverts_event_id is not null then
    raise exception 'That can''t be undone.';
  end if;
  perform private.begin_coin_action('find.undo');
  -- Once only: the send's lines are locked first, so a second Undo (a double tap, another device) waits for this one
  -- and then finds it already undone (a coin-only send has no inventory line to lock).
  perform 1 from public.events e where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id order by e.seq for update;
  if exists (
    select 1 from public.events r join public.events e on e.id = r.reverts_event_id
    where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id
  ) then
    raise exception 'That was already undone.';
  end if;

  -- A thing whose line was not everybody's (public.give_find_in_encounter: its receiver's own, or the GM's where no player
  -- has the receiver) goes back the same way.
  select e.owner_user_id into receiver from public.events e
  where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id and e.type = 'find.give'
    and e.target_table = 'inventory_lines' and e.before is null and e.audience <> 'all'
  order by e.seq limit 1;
  if found then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;

  -- Each line the send made: still there, and nothing changed it since.
  for change in
    select * from public.events e
    where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id and e.type = 'find.give'
      and e.target_table = 'inventory_lines' and e.before is null
    order by e.seq
  loop
    select * into line from public.inventory_lines l where l.id = change.target_id for update;
    if line.id is null
      -- A line put inside a found bag since: the players' own things never fall out of a bag being taken back.
      or exists (select 1 from public.inventory_lines c where c.container_line_id = change.target_id)
      or exists (
      -- A change to the line or to its secret part (a charge, a reveal: inventory_line_secrets shares the line's id).
      select 1 from public.events later
      where later.campaign_id = picked.campaign_id and later.target_table in ('inventory_lines', 'inventory_line_secrets')
        and later.target_id = change.target_id and later.seq > change.seq
        and later.request_id is distinct from picked.request_id
    ) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
  end loop;
  -- The coin it added: still in the purse.
  select * into coin_line from public.events e
  where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id and e.type = 'find.give' and e.target_table = 'purses'
  order by e.seq limit 1;
  if coin_line.id is not null then
    select coalesce(jsonb_object_agg(k.key, k.n), '{}'::jsonb) into added
    from (
      select keys.key, coalesce((coin_line.after -> 'coins' ->> keys.key)::bigint, 0) - coalesce((coin_line.before -> 'coins' ->> keys.key)::bigint, 0) as n
      from (
        select jsonb_object_keys(case when jsonb_typeof(coin_line.after -> 'coins') = 'object' then coin_line.after -> 'coins' else '{}'::jsonb end) as key
        union
        select jsonb_object_keys(case when jsonb_typeof(coin_line.before -> 'coins') = 'object' then coin_line.before -> 'coins' else '{}'::jsonb end)
      ) keys
    ) k
    where k.n > 0;
    perform private.lock_purses(array[coin_line.target_id]);
    p := private.purse_now(coin_line.target_id);
    if p.id is null or exists (select 1 from jsonb_each(added) c where coalesce((p.coins ->> c.key)::bigint, 0) < (c.value #>> '{}')::bigint) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
  end if;

  -- Then write: the lines out (the log keeps each whole copy), the coin back; each a reversal of the line it undoes.
  for change in
    select * from public.events e
    where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id and e.type = 'find.give'
      and e.target_table = 'inventory_lines' and e.before is null
    order by e.seq
  loop
    perform set_config('grimoire.reverting', change.id::text, true);
    delete from public.inventory_lines l where l.id = change.target_id;
  end loop;
  if coin_line.id is not null and added <> '{}'::jsonb then
    perform set_config('grimoire.reverting', coin_line.id::text, true);
    perform private.change_purse(p, added, -1);
  end if;
  perform set_config('grimoire.reverting', '', true);
  -- The knowledge that came with the find (uf-2, Francis, 2026-11-14: "Yes"): an item the send taught the party (its
  -- GM line's `learned`) is no longer known once no line the party holds has one (the lead's reading of the yes:
  -- "nobody else" is nobody in the party; private.held_by_party(actor uuid, place uuid), defined in
  -- 20261028100000_m4b_known_items.sql and never redefined, the same test learn_item uses). known_items has no log of its own,
  -- so its removal is written here as the GM's reversal of the send's GM line, keeping the row's whole copy.
  select * into gm_line from public.events e
  where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id and e.type = 'find.give' and e.audience = 'gm'
    and e.target_table = 'places'
  order by e.seq limit 1;
  if gm_line.id is not null and jsonb_typeof(gm_line.after -> 'learned') = 'array' then
    for item in select jsonb_array_elements_text(gm_line.after -> 'learned') loop
      if not exists (
        select 1 from public.inventory_lines l
        where l.campaign_id = picked.campaign_id and l.source_entry_id = item and private.held_by_party(l.actor_id, l.location_id)
      ) then
        delete from public.known_items k where k.campaign_id = picked.campaign_id and k.item_id = item returning * into known;
        if known.item_id is not null then
          insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, audience, request_id, request_part, reverts_event_id)
          values (picked.campaign_id, 'find.undo', 'simple', (select auth.uid()), 'known_items', null, to_jsonb(known), 'gm',
            (private.request_tag() ->> 'requestId')::uuid, (private.request_tag() ->> 'part')::integer, gm_line.id);
        end if;
        known := null;
      end if;
    end loop;
  end if;
  perform private.end_own_trade(picked.campaign_id, receiver);
  perform private.close_own_trade(kept_trade);
  perform private.end_coin_action();
end;
$$;

-- 3. --------------------------------------------------------------------------------------------------------------------

-- As there, and: those with characters picked, whatever the expedition. A row with nobody picked reads as it did.
-- builds on: private.gm_scene_part_waiting_encounters from 20261212120000_st3a_1200_scene_for_gm.sql
create or replace function private.gm_scene_part_waiting_encounters(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(case when w.who is null then to_jsonb(w) - 'who' else to_jsonb(w) end order by w.created_at desc), '[]'::jsonb)
  from public.waiting_encounters w
  where w.campaign_id = campaign and (w.expedition_id = private.scene_part_open_expedition(campaign) or w.who is not null)
    and w.state = 'waiting' and not w.undone;
$$;

-- As there, for the same encounters.
-- builds on: private.gm_scene_part_encounter_hits from 20261212120000_st3a_1200_scene_for_gm.sql
create or replace function private.gm_scene_part_encounter_hits(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb)
  from public.check_results h
  where not h.undone and h.id in (
    select w.check_result_id from public.waiting_encounters w
    where w.campaign_id = campaign and (w.expedition_id = private.scene_part_open_expedition(campaign) or w.who is not null)
      and w.state = 'waiting' and not w.undone
  );
$$;

-- As there, for the same encounters.
-- builds on: private.gm_scene_part_met_places from 20261212120000_st3a_1200_scene_for_gm.sql
create or replace function private.gm_scene_part_met_places(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'pack_key', p.pack_key)), '[]'::jsonb)
  from public.places p
  where p.id in (
    select w.place_id from public.waiting_encounters w
    where w.campaign_id = campaign and (w.expedition_id = private.scene_part_open_expedition(campaign) or w.who is not null)
      and w.state = 'waiting' and not w.undone and w.check_result_id is null
  );
$$;

-- 4. --------------------------------------------------------------------------------------------------------------------

-- A change of an encounter with characters picked, an answer in it or its XP: the campaign's signal says no more than for
-- any act of the GM's, and those in it are told by a signal of their own (as a private trade, #2259). A share-out of
-- party XP is everybody's, so it is left as it is.
create function private.town_fight_quiet() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  readers uuid[];
begin
  if tg_table_name = 'waiting_encounters' then
    readers := case when to_jsonb(new) -> 'who' <> 'null'::jsonb then '{}'::uuid[] end;
  elsif tg_table_name = 'encounter_answers' then
    readers := private.who_is_in_encounter(new.encounter_id, null);
  elsif tg_table_name = 'check_reveals' then
    readers := private.who_reads_hit(new.check_result_id);
  elsif tg_op = 'INSERT' or (to_jsonb(new) -> 'shared_in') is not distinct from (to_jsonb(old) -> 'shared_in') then
    readers := private.who_reads_party_xp(new.from_kind, new.from_ref);
  end if;
  if readers is not null then
    perform set_config('grimoire.own_trade', 'on', true);
    perform private.tick_person(new.campaign_id, r.id) from unnest(readers) r(id);
  end if;
  return new;
end;
$$;
revoke execute on function private.town_fight_quiet() from public, anon, authenticated;
create trigger town_fight_quiet before insert or update on public.waiting_encounters
  for each row when (new.who is not null) execute function private.town_fight_quiet();
create trigger town_fight_quiet before insert or update on public.encounter_answers
  for each row execute function private.town_fight_quiet();
create trigger town_fight_quiet before insert or update on public.check_reveals
  for each row execute function private.town_fight_quiet();
create trigger town_fight_quiet before insert or update on public.party_xp_lines
  for each row when (new.from_kind = 'encounter') execute function private.town_fight_quiet();
