-- What the middle review of the town found (docs/specs/town.md, TWN14, L3, L8, L9; parent #2238). Data and logic only.
--   1. One who stays in a town while the party travels has the group's number and is not one of the group: not in its night,
--      its rests, its camp, its activities or its turn, not told of its encounters, and in reach of no spell of it.
--      public.end_night and private.apply_rest_flow stay as they are: what they are given leaves out who stays.
--   2. `grimoire.own_trade` makes a line and the campaign's signal a character's own. It ends where its work ends, so a public
--      change later in the same request is public (private.close_own_trade).
--   3. What a player reads: no pack id of a place that is not named to them now; no place above a town by what the group alone
--      knows; and one bad value in a town's eyes no longer breaks the names of all.
--   4. Coins and rests at dawn: only too little coin makes a night or a day due; nights paid late together go back right; a
--      rest without a bed gives nothing for the night.
-- WHO MAY READ IT: nothing new is readable. Adds no table and no column; makes one trigger again (tick_campaign on
-- public.town_room_shares). Drops, renames and deletes no data; changes no row.
-- For #2272: private.request_move_on_ask still lets one who stays ask for the party; private.begin_expedition may now end
-- rests, rooms and shares before its own public lines.

-- 1. Who stays is not in the group -------------------------------------------------------------------------------------------

-- A list of characters without those who stay: ids, or rows with an `actor`. For the GM, whose app may name everyone with the
-- group's number.
create function private.leave_out_stayers(campaign uuid, list jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when jsonb_typeof(list) is distinct from 'array' or not coalesce(private.is_gm(leave_out_stayers.campaign), false) then list else coalesce((
    select jsonb_agg(e.value order by e.at)
    from jsonb_array_elements(list) with ordinality e(value, at)
    where not exists (
      select 1 from public.actors a
      where a.campaign_id = leave_out_stayers.campaign and a.kind in ('pc', 'hireling')
        and a.id::text = case when jsonb_typeof(e.value) = 'object' then e.value ->> 'actor' else e.value #>> '{}' end
        and private.stays_behind(a.id)
    )
  ), '[]'::jsonb) end;
$$;
revoke execute on function private.leave_out_stayers(uuid, jsonb) from public, anon;
grant execute on function private.leave_out_stayers(uuid, jsonb) to authenticated, service_role;

-- The morning, as the GM's app sends it: public.end_night without what it names for those who stay. In front of it, for that
-- function has a newer body on another branch.
-- no-canary: it answers what public.end_night answers, to the GM alone.
create function public.end_group_night(campaign uuid, night uuid, seen_version integer, results jsonb, next_due jsonb default null, days jsonb default null)
returns public.campaign_clocks
language sql volatile security invoker set search_path = '' as $$
  select c.* from public.end_night(campaign, night, seen_version, private.leave_out_stayers(campaign, results), next_due, days) c;
$$;
revoke execute on function public.end_group_night(uuid, uuid, integer, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.end_group_night(uuid, uuid, integer, jsonb, jsonb, jsonb) to authenticated, service_role;

-- Who sleeps in a group's night. With the owner's rights now, for private.stays_behind is nobody's to call.
-- builds on: private.night_members from 20261226021555_m13_1804_group_nights.sql
create or replace function private.night_members(campaign uuid, group_no integer) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(a.id order by a.id), '{}') from public.actors a
  where a.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved' and a.status = 'active'
    and coalesce((select m.group_number from public.party_group_members m where m.actor_id = a.id), 1) = group_no
    and not private.stays_behind(a.id);
$$;

-- Who is in a camp, and in an activity.
-- builds on: private.actor_in_group from 20261103130000_m5b_3_activities.sql
create or replace function private.actor_in_group(campaign uuid, group_no integer, actor uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.actors a
    left join public.party_group_members m on m.actor_id = a.id
    where a.id = actor and a.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved' and a.status = 'active'
      and coalesce(m.group_number, 1) = group_no
      and not private.stays_behind(a.id)
  );
$$;

-- As there, and: the rest that comes with a step is not theirs who stay.
-- builds on: public.advance_clock from 20261112100000_fix_travel_day_with_clock.sql
create or replace function public.advance_clock(campaign uuid, by_seconds bigint, seen_version integer default null, rest jsonb default null, days jsonb default null)
returns public.campaign_clocks
language plpgsql security invoker set search_path = '' as $$
declare
  clock public.campaign_clocks;
  from_at bigint;
begin
  if by_seconds is null or by_seconds < 1 then
    raise exception 'Move the clock on by a whole amount above 0.';
  end if;
  select c.seconds into from_at from public.campaign_clocks c where c.campaign_id = campaign;
  update public.campaign_clocks c
  set seconds = c.seconds + by_seconds, version = coalesce(seen_version, c.version)
  where c.campaign_id = campaign
  returning * into clock;
  if clock.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.burn_lights(campaign, from_at, clock.seconds);
  if jsonb_typeof(rest -> 'actors') = 'array' then
    rest := rest || jsonb_build_object('actors', private.leave_out_stayers(campaign, rest -> 'actors'));
  end if;
  perform private.apply_rest_flow(campaign, from_at, rest);
  perform private.end_statuses(campaign, clock.seconds);
  perform private.start_travel_days(campaign, days);
  return clock;
end;
$$;

-- As there, and: one who stays is on no expedition, and is nobody's mate in one.
-- builds on: public.call_rest from 20270102000900_db_2487_repeated_request_check.sql
create or replace function public.call_rest(actor uuid) returns setof public.character_rests
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('character_rests');
  campaign uuid;
  group_of integer;
  now_at bigint;
  touched uuid[];
begin
  if cardinality(done) > 0 then
    return query select r.* from public.character_rests r where r.id = any (done) and private.may_play(r.campaign_id, call_rest.actor);
    if not found then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return;
  end if;
  select a.campaign_id into campaign from public.actors a where a.id = actor and a.kind in ('pc', 'hireling');
  if campaign is null or not private.may_play(campaign, actor) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.stays_behind(actor)
    or not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'Resting counts during an expedition. Start one first.';
  end if;
  now_at := private.clock_now(campaign);
  select coalesce((select m.group_number from public.party_group_members m where m.actor_id = actor), 1) into group_of;
  perform set_config('grimoire.rest_call', 'on', true);
  with mates as (
    select a.id from public.actors a
    left join public.party_group_members m on m.actor_id = a.id
    where a.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved' and a.status = 'active'
      and coalesce(m.group_number, 1) = group_of
      and not private.stays_behind(a.id)
  ), marked as (
    update public.character_rests r
    set called_at = now_at, called_by = actor,
        chosen_at = case when r.actor_id = actor then now_at else r.chosen_at end,
        pushing_at = case when r.actor_id = actor then null else r.pushing_at end
    where r.campaign_id = campaign and r.actor_id in (select id from mates)
    returning r.id
  )
  select coalesce(array_agg(id), '{}') into touched from marked;
  perform set_config('grimoire.rest_call', '', true);
  return query select r.* from public.character_rests r where r.id = any (touched);
end;
$$;

-- As there, and: the answer is not theirs who stay.
-- builds on: public.answer_group_rest from 20270102000900_db_2487_repeated_request_check.sql
create or replace function public.answer_group_rest(campaign uuid, group_no integer, answer text) returns setof public.character_rests
language plpgsql security definer set search_path = '' as $$
declare
  done uuid[] := private.request_targets('character_rests');
  now_at bigint;
  mates uuid[];
  touched uuid[];
begin
  if cardinality(done) > 0 then
    -- The group's caller can change between two sends, so the repeat asks for the GM or someone of the group.
    return query select r.* from public.character_rests r
      where r.id = any (done) and (private.is_gm(r.campaign_id) or private.in_my_group(r.campaign_id, answer_group_rest.group_no));
    if not found then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return;
  end if;
  if not coalesce(
    private.is_gm(campaign) or (private.is_member(campaign) and private.scene_caller(campaign, group_no) = (select auth.uid())), false
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if answer is null or answer not in ('rest', 'push') then
    raise exception 'Rest, or push on?';
  end if;
  if not exists (select 1 from public.expeditions x where x.campaign_id = campaign and x.ended_at is null and not x.undone) then
    raise exception 'Resting counts during an expedition. Start one first.';
  end if;
  -- Locked in the order Next turn takes them, so two answers at once leave one, whole.
  select coalesce(array_agg(l.id), '{}') into mates from (
    select r.id from public.character_rests r
    join public.actors a on a.id = r.actor_id
    where r.campaign_id = campaign and a.kind in ('pc', 'hireling') and a.approval = 'approved' and a.status = 'active'
      and coalesce((select m.group_number from public.party_group_members m where m.actor_id = a.id), 1) = group_no
      and not private.stays_behind(a.id)
    order by r.actor_id for update of r
  ) l;
  if cardinality(mates) = 0 then
    raise exception 'Nobody is in that group.';
  end if;
  now_at := private.clock_now(campaign);
  with answered as (
    update public.character_rests r
    set chosen_at = case when answer = 'rest' then now_at end,
        pushing_at = case when answer = 'push' then now_at end
    where r.id = any (mates) and case answer when 'rest' then r.chosen_at else r.pushing_at end is null
    returning r.id
  )
  select coalesce(array_agg(id), '{}') into touched from answered;
  return query select r.* from public.character_rests r where r.id = any (touched) order by r.actor_id;
end;
$$;

-- As there, and: one who stays has no turn of the party. Here, for each new row passes it.
-- builds on: private.turn_action_rules from 20261211130000_dt_a_944_dungeon_turn.sql
create or replace function private.turn_action_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    if private.stays_behind(new.actor_id) then
      raise exception 'There''s no expedition under way.';
    end if;
    new.closed := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.actor_id is distinct from old.actor_id
    or new.group_number is distinct from old.group_number or new.clock_seconds is distinct from old.clock_seconds
    or new.place_id is distinct from old.place_id or new.action_id is distinct from old.action_id
    or new.action_name is distinct from old.action_name or new.words is distinct from old.words
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and old.closed is not null and new.closed is distinct from old.closed then
    raise exception 'That can''t be changed.';
  end if;
  -- An undo opening a line again while the character has chosen since: the later choice is undone first.
  if reverting and new.closed is null and not new.undone and (old.closed is not null or old.undone) and exists (
    select 1 from public.turn_actions t
    where t.actor_id = new.actor_id and t.id <> new.id and t.closed is null and not t.undone
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- As there, and: a party that left somebody in a town is split, so what is told of an encounter is told to its group, never to
-- everyone.
-- builds on: private.party_split from 20261205101000_en2_party_split_for_meet.sql
create or replace function private.party_split(campaign uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_member(campaign) and (count(distinct m.group_number) > 1 or coalesce(bool_or(private.stays_behind(a.id)), false))
  from public.party_group_members m join public.actors a on a.id = m.actor_id
  where m.campaign_id = campaign and a.approval = 'approved' and a.status = 'active';
$$;

-- As there, and: the shop where the party is now is not offered to one who stays elsewhere. Their ask waits for the GM.
-- builds on: private.shop_offered_to from 20261126100000_dec16_tc12_ask_only_offered_shop.sql
create or replace function private.shop_offered_to(campaign uuid, actor uuid, service text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(service) between 1 and 200, false) and not private.stays_behind(actor) and exists (
    select 1
    from private.town_visit(campaign, coalesce(
      (select m.group_number from public.party_group_members m where m.campaign_id = campaign and m.actor_id = actor limit 1), 1)) v
    join public.places t on t.id = v.place_id and t.campaign_id = campaign and not t.undone
      and (t.safety is not null or t.settlement is not null)
    cross join lateral (
      select t.town -> (case when starts_with(service, 'place:') then service else 'service:' || service end) as entry
    ) k
    where (k.entry ->> 'shown') = 'true' and (k.entry ->> 'open') = 'true'
      and (not starts_with(service, 'place:') or exists (
        select 1 from public.places p
        where p.campaign_id = campaign and not p.undone
          and p.pack_id = t.pack_id and p.pack_parent_id = t.pack_entry_id
          and p.pack_entry_id = substr(service, 7)
      ))
  );
$$;

-- Whether two characters of one group are together: both travel, or both are in the same town. A hireling is where its player's
-- characters are.
create function private.together(campaign uuid, one uuid, other uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  towns uuid[];
begin
  if not private.stays_behind(one) and not private.stays_behind(other) then
    return true;
  end if;
  select array_agg(coalesce(
    (select w.town from private.town_where(campaign, x.id) w),
    (
      select w.town from public.actors h
      join public.actors a on a.campaign_id = h.campaign_id and a.kind = 'pc' and a.owner_type = 'user' and a.owner_user_id = h.owner_user_id
        and a.approval = 'approved' and a.status = 'active'
      cross join lateral private.town_where(campaign, a.id) w
      where h.id = x.id and h.kind = 'hireling' and h.owner_type = 'user' and w.town is not null
      order by a.created_at, a.id limit 1
    )
  ) order by x.at) into towns from unnest(array[one, other]) with ordinality x(id, at);
  return coalesce(towns[1] = towns[2], false);
end;
$$;
revoke execute on function private.together(uuid, uuid, uuid) from public, anon, authenticated;

-- As there, and: a spell goes from no road to a town, and from no town to the road.
-- builds on: private.cast_statuses from 20261230000110_mgt_2182_closed_patches_and_tables.sql
create or replace function private.cast_statuses(
  campaign uuid, caster uuid, spell text, keys text[], targets uuid[], condition text, ring_name text, length jsonb, cumulative boolean
) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  now_at bigint := private.clock_now(campaign);
  seconds bigint := (length ->> 'seconds')::bigint;
  length_unit text := length ->> 'unit';
  figures jsonb := nullif(length -> 'figures', 'null'::jsonb);
  rests boolean := coalesce((length ->> 'untilRest')::boolean, false);
  whole jsonb;
  kept_levels jsonb;
  adds boolean;
  hides boolean := false;
  ring uuid := case when ring_name is not null then gen_random_uuid() end;
  rings uuid[] := case when ring_name is not null then private.rings_of(caster) else '{}'::uuid[] end;
  my_group integer;
  who uuid;
  found public.character_statuses;
  new_id uuid;
begin
  if cardinality(targets) > 0 then
    -- The caster's party: approved, in play, and in the caster's group when the party is split. An animal is in no group
    -- of its own, so it goes with either. One who stays in a town is with those of the same town alone. One answer for everyone else, so that it tells nothing of them.
    select coalesce(max(m.group_number), 1) into my_group from public.party_group_members m where m.actor_id = caster;
    if exists (
      select 1 from unnest(targets) t(id)
      where t.id is distinct from caster and not exists (
        select 1 from public.actors a left join public.party_group_members m on m.actor_id = a.id
        where a.id = t.id and a.campaign_id = campaign and a.approval = 'approved' and a.status = 'active'
          and (a.kind = 'animal' or (a.kind in ('pc', 'hireling') and coalesce(m.group_number, 1) = my_group and private.together(campaign, caster, a.id)))
      )
    ) then
      raise exception 'Someone you chose isn''t in your party now. Choose again.';
    end if;
    whole := private.entry_of_ref(campaign, 'condition', condition, true);
    -- A condition the spell does not give, one the setting lacks, one for things and a secret one: refused in the same
    -- words, so that the answer never tells that a secret one is there.
    if whole is null or coalesce(trim(whole ->> 'name'), '') = '' or whole ->> 'appliesTo' = 'item'
      or not exists (
        select 1 from (
          select f.value from private.entry_forms(campaign, 'spell', spell, array['conditionId']) f
          union all select f.value from private.entry_forms(campaign, 'spell', spell, array['reversed', 'conditionId']) f
        ) c where private.stock_trim(private.for_class_keys(c.value, keys) #>> '{}') = condition)
      or private.secret_condition('condition', whole)
      or exists (
        select 1 from public.campaign_packs cp join public.library_entries p on p.pack_id = cp.pack_id and p.kind = 'patch'
        where cp.campaign_id = cast_statuses.campaign and p.data -> 'match' ->> 'kind' = 'condition'
          and (cardinality(private.patch_ids(p.data)) = 0 or condition = any (private.patch_ids(p.data)) or exists (
            -- An old id of the condition (its `replaces`), where no entry has that id now (as patches.ts reads one).
            select 1 from unnest(private.patch_ids(p.data)) old(id)
            where old.id = any (private.replaces_of(whole))
              and private.entry_of_ref(cast_statuses.campaign, 'condition', old.id) is null))
          and 'gmOnly' = any (private.patch_heads(p.data)))
    then
      raise exception 'That spell doesn''t put that status on anyone.';
    end if;
    -- A spell on the caster alone, in every form the pack gives it.
    if exists (select 1 from unnest(targets) t(id) where t.id is distinct from caster) and (
      select coalesce(bool_and(lower(private.stock_trim(case when jsonb_typeof(t.value) = 'object' then t.value ->> 'text' else t.value #>> '{}' end)) = 'self'), false)
      from (
        select private.for_class_keys(f.value, keys) as value from private.entry_forms(campaign, 'spell', spell, array['targets']) f
        union all select private.for_class_keys(f.value, keys) from private.entry_forms(campaign, 'spell', spell, array['reversed', 'targets']) f
      ) t
    ) then
      raise exception 'That spell is on the caster alone.';
    end if;
    -- The condition's own words, never the device's. Its levels as public.add_status keeps them.
    if jsonb_typeof(whole -> 'levels') = 'array' then
      select jsonb_agg(jsonb_build_object('id', coalesce(nullif(trim(l.value ->> 'id'), ''), trim(l.value ->> 'name')), 'name', left(trim(l.value ->> 'name'), 80)) order by l.ordinality)
        into kept_levels
      from jsonb_array_elements(whole -> 'levels') with ordinality l
      where coalesce(trim(l.value ->> 'name'), '') <> '' and l.ordinality <= 20;
    end if;
    -- renewOrAdd (spellEffect.ts): `cumulative`, else the condition's own stacking. src/testing/castAgainCases.ts holds
    -- the cases that test both.
    adds := coalesce(cumulative, whole -> 'stacks' = 'true'::jsonb or kept_levels is not null, false);
    -- A condition whose time left is kept from its wearer: the time goes in the GM's table, and no word of a rest.
    hides := coalesce(whole -> 'durationHidden' = 'true'::jsonb, false);
  end if;

  foreach who in array private.cast_people(caster, targets, ring is not null) loop
    for found in
      select s.* from public.character_statuses s
      where s.actor_id = who and s.concentration_id = any (rings) and s.ended_at is null and not s.undone
      order by s.id for update
    loop
      insert into private.cast_openings (status_id) values (found.id);
      update public.character_statuses s set ended_at = now_at, end_reason = 'removed', ended_for = ring where s.id = found.id;
      delete from private.cast_openings o where o.status_id = found.id;
    end loop;
    if who = caster and ring is not null then
      insert into private.cast_openings (status_id) values (ring);
      insert into public.character_statuses (
        id, campaign_id, actor_id, name, source, started_at, ends_at, total_seconds, unit, length_figures, until_rest, caster_id, concentration_id
      ) values (
        ring, campaign, caster, ring_name, 'typed', now_at, now_at + seconds, seconds, length_unit, figures, rests, caster, ring
      );
      delete from private.cast_openings o where o.status_id = ring;
    end if;
    continue when not (who = any (targets));

    select s.* into found from public.character_statuses s
    where s.actor_id = who and s.condition_id = condition and s.ended_at is null and not s.undone
    order by s.created_at, s.id limit 1 for update;
    if found.id is not null and adds then
      insert into private.cast_openings (status_id) values (found.id);
      if found.stacking and found.stacks < 99 then
        update public.character_statuses s set stacks = s.stacks + 1 where s.id = found.id;
      elsif found.levels is not null and coalesce(found.level, 0) < jsonb_array_length(found.levels) - 1 then
        update public.character_statuses s set level = coalesce(s.level, 0) + 1 where s.id = found.id;
      end if;
      delete from private.cast_openings o where o.status_id = found.id;
      continue;
    end if;
    new_id := gen_random_uuid();
    if found.id is not null then
      insert into private.cast_openings (status_id) values (found.id);
      if not found.secret and not (hides and seconds is not null) then
        update public.character_statuses s
        set started_at = now_at, ends_at = now_at + seconds, total_seconds = seconds, unit = length_unit, length_figures = figures,
          until_rest = rests and not hides, caster_id = caster, concentration_id = ring
        where s.id = found.id;
        delete from private.cast_openings o where o.status_id = found.id;
        continue;
      end if;
      -- A time that the GM keeps is not written over: a player's Undo could not put it back. The status ends, and the
      -- same one goes on anew.
      update public.character_statuses s set ended_at = now_at, end_reason = 'removed', ended_for = new_id where s.id = found.id;
      delete from private.cast_openings o where o.status_id = found.id;
    end if;
    insert into private.cast_openings (status_id) values (new_id);
    insert into public.character_statuses (
      id, campaign_id, actor_id, name, condition_id, icon, stacking, levels, level, source, note,
      started_at, ends_at, total_seconds, unit, secret, until_rest, caster_id, length_figures, concentration_id
    ) values (
      new_id, campaign, who, left(trim(whole ->> 'name'), 80), condition, left(nullif(trim(whole ->> 'icon'), ''), 40),
      coalesce(whole -> 'stacks' = 'true'::jsonb, false), kept_levels, case when kept_levels is not null then 0 end, 'condition',
      left(coalesce(nullif(trim(whole ->> 'notes'), ''), nullif(trim(whole ->> 'note'), '')), 2000), now_at,
      case when not hides then now_at + seconds end, case when not hides then seconds end,
      case when not hides then length_unit end, hides and seconds is not null, rests and not hides, caster,
      case when not hides then figures end, ring
    );
    delete from private.cast_openings o where o.status_id = new_id;
    if hides and seconds is not null then
      insert into public.status_secrets (id, campaign_id, ends_at, total_seconds, unit, length_figures)
      values (new_id, campaign, now_at + seconds, seconds, length_unit, figures);
    end if;
  end loop;
end;
$$;

-- 2. The mark of an own trade ends with its work -----------------------------------------------------------------------------

-- Puts the mark back as it was (`kept`). The signals of the rows written under it wait for the end of the transaction, and
-- read the mark there; so where the mark goes off, they are sent first, as they would be at that end: under no name.
create function private.close_own_trade(kept text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  settings constant text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting'];
  held text[];
begin
  if coalesce(current_setting('grimoire.own_trade', true), '') = 'on' and coalesce(kept, '') <> 'on' then
    select array_agg(coalesce(current_setting(s.name, true), '') order by s.at) into held from unnest(settings) with ordinality s(name, at);
    perform set_config(s.name, '', true) from unnest(settings) s(name);
    set constraints all immediate;
    set constraints all deferred;
    perform set_config(s.name, held[s.at], true) from unnest(settings) with ordinality s(name, at);
  end if;
  perform set_config('grimoire.own_trade', coalesce(kept, ''), true);
end;
$$;
revoke execute on function private.close_own_trade(text) from public, anon;
grant execute on function private.close_own_trade(text) to authenticated, service_role;

-- As there, and: the mark of an own trade ends with the Undo.
-- builds on: private.undo_body from 20270102000480_town_2259_buy.sql
create or replace function private.undo_body(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
  change public.events;
  as_gm boolean;
  is_drop boolean;
  dropped uuid[];
  passing uuid[];
  splits uuid[];
  made uuid[];
  joins uuid[];
  merged uuid[];
  garb uuid[];
  kept_trade text := coalesce(current_setting('grimoire.own_trade', true), '');
begin
  perform set_config('grimoire.came_back', '', true);
  perform set_config('grimoire.used', '', true);
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  as_gm := private.is_gm(picked.campaign_id);
  -- Players: only their own change, and only an entry they can see.
  if not as_gm and not (
    private.is_member(picked.campaign_id)
    and picked.actor_user_id = (select auth.uid())
    and picked.reveal_at = 'now'
    and (
      picked.audience = 'all'
      or (picked.audience = 'owner' and picked.owner_user_id = (select auth.uid()))
      or (picked.audience = 'group' and coalesce((select auth.uid()) = any (picked.group_user_ids), false))
    )
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if picked.type = 'shop.buy' then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  -- The deletions that can be undone (ruled 2026-10-25), listed in public.undoable_deletions.
  is_drop := exists (select 1 from public.undoable_deletions d where d.name = picked.type);
  select coalesce(array_agg(e.target_id), '{}') into dropped from public.events e
  where is_drop and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.after is null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- Lines this action both made and removed: nothing to put back.
  select coalesce(array_agg(e.target_id), '{}') into passing from public.events e
  where is_drop and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.before is null
    and e.target_id = any (dropped)
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  dropped := array(select d from unnest(dropped) d where not (d = any (passing)));
  -- Part of a stack moved (given inside the party, or put somewhere): the lines the move made by splitting.
  -- Undo merges them back (ruled 2026-10-26, a named exception to hard rule 4) while they're untouched.
  select coalesce(array_agg(e.target_id), '{}') into splits from public.events e
  where picked.type = 'inventory.move' and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines'
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- A record the action made (a session, an expedition, a reminder, a check result, a status…): marked undone, never
  -- removed. Any undoable table whose rows can be marked undone counts (private.made_tables), so a later table
  -- needn't copy this function again.
  select coalesce(array_agg(e.target_id), '{}') into made from public.events e
  where exists (select 1 from public.undoable_makings m where m.name = picked.type)
    and e.campaign_id = picked.campaign_id and e.target_table = any (private.made_tables())
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- Q2: the stacks an add or a move joined (a count raised), and the whole line a move merged into one (removed).
  select coalesce(array_agg(e.target_id), '{}') into joins from public.events e
  where e.campaign_id = picked.campaign_id and private.is_join_event(e)
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  select coalesce(array_agg(e.target_id), '{}') into merged from public.events e
  where picked.type = 'inventory.move' and cardinality(joins) > 0
    and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines' and e.after is null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));
  -- LU12a (lu-27; deletion exception 5, Francis 17 Dec 2026): the garb lines a level made, removed while untouched. The
  -- line a purchase made (#2259) goes the same way.
  select coalesce(array_agg(e.target_id), '{}') into garb from public.events e
  where picked.type in ('level.confirm', 'shop.buy') and e.campaign_id = picked.campaign_id and e.target_table = 'inventory_lines'
    and e.before is null and e.after is not null
    and (e.id = picked.id
      or (picked.request_id is not null and e.request_id = picked.request_id
          and e.actor_user_id is not distinct from picked.actor_user_id));

  -- Check everything first: the action's changes are those sharing its request id AND its author.
  for change in
    select * from public.events e
    where e.campaign_id = picked.campaign_id
      and (
        e.id = picked.id
        or (picked.request_id is not null and e.request_id = picked.request_id
            and e.actor_user_id is not distinct from picked.actor_user_id)
      )
  loop
    if change.target_table in ('inventory_lines', 'inventory_line_secrets') and change.target_id = any (garb) then
      if change.target_table = 'inventory_lines' and change.before is null then
        if picked.type = 'shop.buy' then
          perform private.undo_check_bought(change);
        else
          perform private.undo_check_garb(change);
        end if;
      end if;
      continue;
    end if;
    if change.target_table in ('inventory_lines', 'inventory_line_secrets') and change.target_id = any (passing) then
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (splits) then
      if change.before is null then
        perform private.undo_check_split_part(picked, change);
      end if;
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (joins) and private.is_join_event(change) then
      perform private.undo_check_join(change);
      continue;
    end if;
    if change.target_table = 'inventory_lines' and change.target_id = any (merged) and change.after is null then
      if exists (select 1 from public.events r where r.reverts_event_id = change.id) then
        raise exception 'That was already undone.';
      end if;
      -- Back only where it was, and only if nothing has taken its place (as a drop).
      perform private.undo_check_drop(change, '{}',
        (select to_jsonb(t) from public.inventory_lines t where t.id = change.target_id));
      continue;
    end if;
    if change.target_id = any (made) and change.before is null then
      perform private.undo_check_made(change);
      continue;
    end if;
    perform private.undo_check_change(picked, change, as_gm, is_drop, dropped);
  end loop;
  -- A forced march whose points were spent since comes after what spent them.
  perform private.undo_check_march(picked);

  -- Then write: dropped lines back, split-off parts merged back, joined stacks' added part off and merged lines made
  -- again, made records marked undone, changed values put back.
  if is_drop then
    perform private.undo_restore_drops(picked, dropped);
  end if;
  perform private.undo_unsplit(picked, splits);
  perform private.undo_unjoin(picked, joins, merged);
  perform private.undo_mark_made(picked, made);
  -- The place rows a split or a Join up made: the GM's lines, so a player's undo must mark them with the owner's rights.
  perform private.undo_follow_places(picked);
  -- A level's garb lines out (LU12a): each delete keeps a full copy, linked to the event that made the line.
  perform private.undo_remove_garb(picked, garb);
  -- The joined stacks and a level's garb lines are left out of the put-back (written above).
  perform private.undo_put_back(picked, passing || joins || garb, splits);
  perform set_config('grimoire.reverting', '', true);
  if picked.type = 'shop.buy' then
    perform private.end_own_trade(picked.campaign_id, picked.owner_user_id);
  end if;
  perform private.close_own_trade(kept_trade);
end;
$$;

-- As there, and the same.
-- builds on: private.undo_payment from 20270102000510_town_2266_own_trades.sql
create or replace function private.undo_payment(event_id uuid, as_gm boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  own_request uuid := gen_random_uuid();
  ids uuid[];
  purses uuid[];
  purse_lines integer;
  reversals integer;
  writers integer;
  reversed uuid[];
  own boolean;
  kept_trade text := coalesce(current_setting('grimoire.own_trade', true), '');
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.reverts_event_id is not null then
    raise exception 'An Undo of a payment can''t be undone. Pay again instead.';
  end if;
  select array_agg(e.id), array_agg(distinct e.target_id) filter (where e.target_table = 'purses'),
         count(*) filter (where e.target_table = 'purses'), count(e.reverts_event_id), count(distinct e.xmin::text)
    into ids, purses, purse_lines, reversals, writers
  from public.events e
  where e.campaign_id = picked.campaign_id
    and (e.id = picked.id or (e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id));
  if reversals > 0 or purse_lines <> cardinality(purses) or (not as_gm and writers > 1) then
    raise exception 'That can''t be undone.';
  end if;
  perform private.lock_purses(purses);
  if not as_gm and exists (select 1 from public.purses p where p.id = any (purses) and not private.owns_purse(p)) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  own := exists (
    select 1 from public.events e join private.payment_commands c on c.name = e.type
    where e.id = any (ids) and e.target_table = 'purses' and c.own_trade
  );
  if own then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  -- The reversal lines are filed under an id of the database's own, as private.undo_coin_checked files them.
  perform set_config('grimoire.request_id', own_request::text, true);
  perform set_config('grimoire.event_type', 'event.undo', true);
  perform private.undo_body(event_id);
  perform set_config('grimoire.request_id', '', true);
  perform set_config('grimoire.event_type', '', true);
  -- Whole, or nothing stands: each line reversed, once. (A line that reverses nothing is a follow-on of the Undo, such as
  -- what a clock put back brings.)
  select coalesce(array_agg(e.reverts_event_id), '{}') into reversed
  from public.events e where e.request_id = own_request and e.reverts_event_id is not null;
  if not (reversed @> ids and ids @> reversed and cardinality(reversed) = cardinality(ids)) then
    raise exception 'That can''t be undone.';
  end if;
  -- Last, after every lock: the devices of the player whose coins came back, once (private.tick_person counts a person once
  -- in a transaction, so a purchase, which private.undo_body told already, is not told twice).
  if own then
    perform private.end_own_trade(picked.campaign_id, a.owner_user_id)
    from public.purses p join public.actors a on a.id = p.actor_id and a.owner_type = 'user'
    where p.id = any (purses);
  end if;
  perform private.close_own_trade(kept_trade);
end;
$$;

-- Each step tells the player and the GM. The campaign's signal of a request is the clock's in any case
-- (private.tick_campaign_row), so only its Undo needs the mark, which private.undo_body ends.
-- builds on: private.town_request_told from 20270102001100_town_2261_orders.sql
create or replace function private.town_request_told() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  perform private.left_item_told(new.campaign_id, new.actor_id);
  return null;
end;
$$;

-- As there, and: only an Undo sets the mark. A share's own signal is private.tick_own_row's, below.
-- builds on: private.town_room_share_rules from 20270102000550_town_2270_share_room.sql
create or replace function private.town_room_share_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  -- An Undo of a share is the character's own (L8), its lines too: the campaign hears of the clock alone.
  if reverting then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.town_rooms r where r.id = new.room_id and r.campaign_id = new.campaign_id and r.actor_id <> new.actor_id)
      or not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id) then
      raise exception 'That room isn''t in this campaign.';
    end if;
    new.ended_by := null;
    new.ended_seconds := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
      is distinct from (to_jsonb(old) - array['ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
    -- An account that is deleted leaves its rows with no author.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (not reverting and (new.undone <> old.undone or (old.ended_by is not null and new.ended_by is distinct from old.ended_by))) then
    raise exception 'That can''t be changed.';
  end if;
  -- The later line of one who left is not always there for the person who undoes, so the row itself says it.
  if new.undone and not old.undone and old.ended_by is not null then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if new.ended_by is null and not new.undone and (old.ended_by is not null or old.undone) then
    perform private.lock_shares(new.campaign_id);
    if not private.room_has_bed(new.room_id, new.id) then
      raise exception 'There is no free bed in that room now.';
    end if;
    -- As a new share would: the other one that they have since ends, and nobody is told.
    perform private.end_share_of(new.actor_id, new.id);
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- As there, and: a share tells its people whatever else its request does. A room does so only as an own trade, as before.
-- builds on: private.room_share_told from 20270102000550_town_2270_share_room.sql
create or replace function private.room_share_told() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  the_room uuid := case when tg_table_name = 'town_rooms' then to_jsonb(new) ->> 'id' else to_jsonb(new) ->> 'room_id' end;
begin
  perform case when tg_table_name = 'town_room_shares' then private.tick_person(new.campaign_id, t.owner_user_id)
    else private.end_own_trade(new.campaign_id, t.owner_user_id) end
  from (
    select distinct a.owner_user_id from public.actors a
    where a.owner_type = 'user' and a.owner_user_id is not null and (
      a.id = new.actor_id or a.id = (select r.actor_id from public.town_rooms r where r.id = the_room)
      or a.id in (select s.actor_id from public.town_room_shares s where s.room_id = the_room and s.ended_by is null and not s.undone)
    )
    order by a.owner_user_id
  ) t;
  return null;
end;
$$;

-- The campaign's signal of a row that is always a character's own: of the clock alone, whatever the request does.
create function private.tick_own_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick_campaign_as(coalesce(new.campaign_id, old.campaign_id), 'clock');
  return null;
end;
$$;
revoke execute on function private.tick_own_row() from public, anon, authenticated;
drop trigger tick_campaign on public.town_room_shares;
create constraint trigger tick_campaign after insert or update or delete on public.town_room_shares
  deferrable initially deferred for each row execute function private.tick_own_row();

-- 3. What a player reads (findings 5, 6 and 13) ------------------------------------------------------------------------------

-- As there, and: the key is the pack's id of a place, so it is there only while the place is named to the reader (as in
-- private.shop_asks_read).
-- builds on: public.left_items_for_players from 20270102000600_town_2265_left_items.sql
create or replace function public.left_items_for_players(campaign uuid, who uuid, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  now_at bigint;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  now_at := (select c.seconds from public.campaign_clocks c where c.campaign_id = left_items_for_players.campaign);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'key', (
        select n.entry_key from private.town_names_to(tw, reader) n where n.entry_key = private.town_key_now(tw, t.place_key) and n.listed limit 1
      ), 'ref', t.service_ref, 'service', t.service,
      'item', private.plain_link_text(l.name), 'ready_at', r.ready_at, 'ready', r.ready, 'here', private.at_left_item(t),
      'answer', case when r.ready then (select w.answer from public.town_left_answers w where w.id = t.id) end) order by t.created_at, t.id)
    from public.town_left_items t
    join public.inventory_lines l on l.left_item_id = t.id
    cross join lateral (select private.left_ready_at(t) as ready_at, coalesce(private.left_ready_at(t) <= coalesce(now_at, 0), false) as ready) r
    where t.actor_id = who and t.town_id = tw.id and t.ended_by is null and not t.undone
  ), '[]'::jsonb);
end;
$$;

-- As there, and: the places above a place are named by what the GROUP knows, so never for one who stays while it is away.
-- builds on: private.visited_places from 20270102000270_town_2247_players_read.sql
create or replace function private.visited_places(campaign uuid, as_player uuid, known jsonb)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  return query
  with visited as materialized (
    select v.group_number, (row_number() over (partition by v.group_number order by v.came, p.id))::integer as at, p.id as place_id,
      coalesce(v.town_name, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name))) as place_name, p.pack_id, p.pack_entry_id, k.format_version
    from (
      select c.group_number, c.place_id, min(c.came) as came, max(c.place_name) as town_name
      from (
        select gp.group_number, gp.place_id, gp.created_at as came, null::text as place_name
        from public.party_groups g
        cross join lateral private.group_visits(visited_places.campaign, g.number) gp
        where g.campaign_id = visited_places.campaign
          and private.group_read_as(visited_places.campaign, g.number, as_player)
        union all
        -- The places in towns that the reader's own characters are or were at, where something is open (#2247).
        select k.group_number, k.place_id, k.came, k.place_name
        from jsonb_to_recordset(coalesce(visited_places.known, '[]'::jsonb)) k(group_number integer, place_id uuid, place_name text, came timestamptz)
      ) c
      group by c.group_number, c.place_id
    ) v
    join public.places p on p.id = v.place_id and not p.undone
    -- The pack, while it is attached.
    left join public.packs k on k.id = p.pack_id
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = visited_places.campaign and cp.pack_id = p.pack_id)
  ),
  -- Each place of a pack with the places it sits in: the part of each entry players may read.
  chains as materialized (
    select v.group_number, v.at, v.place_id, v.pack_id, c.depth, (c.entry).pack_entry_id as entry_id,
      nullif(private.place_type(case when jsonb_typeof((c.entry).data -> 'type') = 'string' then private.stock_trim((c.entry).data ->> 'type') end, v.format_version), '') as kind
    from visited v
    cross join lateral private.place_chain(v.pack_id, v.pack_entry_id) c
    where v.format_version is not null
  ),
  -- The places above whose names the group may know: those above a place shown to it, or shown to it themselves. Named
  -- once each, however many places sit in them.
  shown as materialized (
    select v.group_number, v.at from visited v
    where v.format_version is not null and private.place_shown(visited_places.campaign, v.group_number, v.place_id)
      and private.group_read_as(visited_places.campaign, v.group_number, as_player)
  ),
  known as materialized (
    select d.group_number, d.pack_id, d.entry_id, private.known_entry_name(visited_places.campaign, d.group_number, d.pack_id, d.entry_id) as name
    from (
      select distinct c.group_number, c.pack_id, c.entry_id from chains c
      join shown s on s.group_number = c.group_number and s.at = c.at
      where exists (select 1 from chains a where a.group_number = c.group_number and a.pack_id = c.pack_id and a.entry_id = c.entry_id and a.depth > 0)
    ) d
  ),
  above as (
    select c.group_number, c.at as holds, c.depth, c.kind, c.pack_id, c.entry_id, k.name
    from chains c
    join known k on k.group_number = c.group_number and k.pack_id = c.pack_id and k.entry_id = c.entry_id and k.name <> ''
    where c.depth > 0
  ),
  -- Each place above, with the number it has as a place visited, if it is one.
  held as (
    select a.group_number, a.pack_id, a.entry_id, min(array[a.holds, -a.depth]) as met,
      (select min(o.at) from chains o where o.group_number = a.group_number and o.pack_id = a.pack_id and o.entry_id = a.entry_id and o.depth = 0) as own_at
    from above a
    group by a.group_number, a.pack_id, a.entry_id
  ),
  numbered as (
    select h.group_number, h.pack_id, h.entry_id, coalesce(h.own_at,
      (select count(*) from visited v where v.group_number = h.group_number)::integer
        + (row_number() over (partition by h.group_number, h.own_at is null order by h.met))::integer) as at
    from held h
  )
  select v.group_number, v.at, v.place_id, v.place_name,
    null::text, -- place_number: the GM's (sfm-3, #2045).
    (select c.kind from chains c where c.group_number = v.group_number and c.at = v.at and c.depth = 0),
    coalesce((
      select jsonb_agg(jsonb_build_object('at', n.at, 'name', a.name, 'kind', a.kind) order by a.depth desc)
      from above a
      join numbered n on n.group_number = a.group_number and n.pack_id = a.pack_id and n.entry_id = a.entry_id
      where a.group_number = v.group_number and a.holds = v.at
    ), '[]'::jsonb)
  from visited v
  order by v.group_number, v.at;
end;
$$;

-- As there, and: an eye that holds neither true nor false counts as not set, and never breaks the list.
-- builds on: private.town_services from 20270102000530_town_2266_money_changer.sql
create or replace function private.town_services(the_town public.places) returns table (entry_key text, entry jsonb, name text, is_open boolean)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  size text := lower(private.stock_trim((the_town).settlement ->> 'size'));
begin
  for entry in select s.entry from private.setting_list((the_town).campaign_id, 'settlement', 'services') s loop
    entry_key := 'service:' || private.stock_trim(entry ->> 'id');
    name := private.plain_link_text(private.stock_trim(entry ->> 'name'));
    continue when entry_key = 'service:' or name = '' or not coalesce(entry ->> 'kind' in ('buy', 'sell', 'identify', 'store', 'loan', 'change'), false);
    continue when size <> '' and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(entry -> 'sizes') = 'array' then entry -> 'sizes' else '[]'::jsonb end) z(value) where private.stock_trim(z.value #>> '{}') <> '')
      and not exists (select 1 from jsonb_array_elements(entry -> 'sizes') z(value) where lower(private.stock_trim(z.value #>> '{}')) = size);
    continue when entry ->> 'kind' = 'change' and not private.coin_changing((the_town).campaign_id) and not private.has_stored_place((the_town).campaign_id);
    is_open := coalesce(case (the_town).town -> entry_key ->> 'shown' when 'true' then true when 'false' then false end, not (the_town).common_shut);
    return next;
  end loop;
end;
$$;

-- 4. Coins and rests at dawn -------------------------------------------------------------------------------------------------

-- Takes a price from a character's purse, and says whether it did. False: too little coin, none that make the change, or no
-- purse. Any other fault stops the step.
create function private.took_price(the_actor uuid, price jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  purse uuid := (select p.id from public.purses p where p.actor_id = the_actor);
begin
  if purse is null then
    return not exists (select 1 from jsonb_each_text(price) c where c.value::bigint > 0);
  end if;
  begin
    perform private.pay_price(purse, price);
  exception
    when sqlstate 'GR425' then
      return false;
    when raise_exception then
      -- The words of private.pay_price, which has no code of its own for this.
      if sqlerrm = 'No coins make the change for that. Pay with other coins.' then
        return false;
      end if;
      raise;
  end;
  return true;
end;
$$;
revoke execute on function private.took_price(uuid, jsonb) from public, anon, authenticated;

-- As there, and: only too little coin makes a night due.
-- builds on: private.write_town_night from 20270102000570_town_2271_dawn.sql
create or replace function private.write_town_night(the_room public.town_rooms, at_dawn bigint, wanted text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := gen_random_uuid();
  told text := wanted;
  sharer uuid;
  sharers uuid[] := case when wanted in ('over', 'lost') then private.room_sharers((the_room).id) else '{}' end;
begin
  perform set_config('grimoire.request_id', made::text, true), set_config('grimoire.event_type', 'lodging.night', true),
    set_config('grimoire.event_reason', jsonb_build_object('night', jsonb_build_object('who', (the_room).actor_id, 'name', left((the_room).name, 120), 'what', wanted, 'sum', case when wanted = 'paid' then (the_room).price end))::text, true);
  if wanted = 'paid' then
    -- A purse that holds the price's own coins gives those, as private.pay_price does first. Here it goes without reading the
    -- setting's coins, which would be half the time of a step over many days.
    update public.purses p set coins = (
      select coalesce(jsonb_object_agg(c.key, c.left_over), '{}'::jsonb)
      from (select h.key, h.value::bigint - coalesce(((the_room).price ->> h.key)::bigint, 0) as left_over from jsonb_each_text(p.coins) h) c where c.left_over > 0
    )
    where p.actor_id = (the_room).actor_id
      and exists (select 1 from jsonb_each_text((the_room).price) c where c.value::bigint > 0)
      and not exists (select 1 from jsonb_each_text((the_room).price) c where c.value::bigint > coalesce((p.coins ->> c.key)::bigint, 0));
    if not found then
      told := case when private.took_price((the_room).actor_id, (the_room).price) then 'paid' else 'due' end;
    end if;
    if told = 'due' then
      perform set_config('grimoire.event_reason', jsonb_build_object('night', jsonb_build_object('who', (the_room).actor_id, 'name', left((the_room).name, 120), 'what', told, 'sum', (the_room).price))::text, true);
    end if;
  end if;
  insert into public.town_nights (id, campaign_id, room_id, actor_id, at_seconds, what, price)
  values (made, (the_room).campaign_id, (the_room).id, (the_room).actor_id, at_dawn, told, case when wanted = 'paid' then (the_room).price end);
  update public.town_rooms r
  set nights_slept = r.nights_slept + case when told = 'lost' then 0 else 1 end,
    ended_by = case told when 'over' then 'over' when 'lost' then 'unpaid' end,
    ended_seconds = case when told in ('over', 'lost') then at_dawn end
  where r.id = (the_room).id;
  -- One who shares reads that the room is over, never why (L9): a line of their own.
  foreach sharer in array sharers loop
    made := gen_random_uuid();
    perform set_config('grimoire.request_id', made::text, true),
      set_config('grimoire.event_reason', jsonb_build_object('night', jsonb_build_object('who', sharer, 'what', 'ended'))::text, true);
    insert into public.town_nights (id, campaign_id, room_id, actor_id, at_seconds, what)
    values (made, (the_room).campaign_id, (the_room).id, sharer, at_dawn, 'ended');
  end loop;
end;
$$;

-- The same for a day of a way of living.
-- builds on: private.write_lifestyle_day from 20270102000610_town_2275_lifestyle.sql
create or replace function private.write_lifestyle_day(campaign uuid, actor uuid, town uuid, way jsonb, covered uuid, at_dawn bigint) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  made uuid := gen_random_uuid();
  sum jsonb := private.sum_to_pay(way -> 'price');
  told text := case when sum is null then 'free' else 'paid' end;
begin
  perform set_config('grimoire.request_id', made::text, true), set_config('grimoire.event_type', 'lifestyle.day', true),
    set_config('grimoire.event_reason', jsonb_build_object('day', jsonb_build_object('who', actor, 'name', left(way ->> 'name', 120), 'what', told, 'sum', sum))::text, true);
  if sum is not null then
    -- The price's own coins first, without reading the setting's coins (as private.write_town_night; change them together).
    update public.purses p set coins = (
      select coalesce(jsonb_object_agg(c.key, c.left_over), '{}'::jsonb)
      from (select h.key, h.value::bigint - coalesce((sum ->> h.key)::bigint, 0) as left_over from jsonb_each_text(p.coins) h) c where c.left_over > 0
    )
    where p.actor_id = actor and not exists (select 1 from jsonb_each_text(sum) c where c.value::bigint > coalesce((p.coins ->> c.key)::bigint, 0));
    if not found then
      told := case when private.took_price(actor, sum) then 'paid' else 'due' end;
      if told = 'due' then
        perform set_config('grimoire.event_reason', jsonb_build_object('day', jsonb_build_object('who', actor, 'name', left(way ->> 'name', 120), 'what', told, 'sum', sum))::text, true);
      end if;
    end if;
  end if;
  insert into public.lifestyle_days (id, campaign_id, actor_id, town_id, way, name, at_seconds, what, price, room_id)
  values (made, campaign, actor, town, way ->> 'ref', left(way ->> 'name', 200), at_dawn, told, sum, covered);
end;
$$;

-- As there, and: nights paid late in one payment. When the clock goes back over all of them, the purse is as it was before, once;
-- when it goes back over some, each of those gives its own price.
-- builds on: private.take_back_town_nights from 20270102000570_town_2271_dawn.sql
create or replace function private.take_back_town_nights(campaign uuid, back_to bigint, strict boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  changed constant text := 'That''s changed since. Undo the later change first.';
  night public.town_nights;
  room public.town_rooms;
  purse public.purses;
  paid public.events;
  line uuid;
  others boolean;
  -- Whether every night of its payment goes back, and the payments that are back already.
  whole boolean;
  given_back uuid[] := '{}';
begin
  if not exists (select 1 from public.town_nights n where n.campaign_id = campaign and n.at_seconds > back_to and not n.undone) then
    return;
  end if;
  perform private.lock_purses(array(
    select p.id from public.purses p
    where p.actor_id in (select n.actor_id from public.town_nights n where n.campaign_id = campaign and n.at_seconds > back_to and not n.undone)
  ));
  perform set_config('grimoire.event_type', 'event.undo', true), set_config('grimoire.event_reason', '', true);
  for night in
    select * from public.town_nights n where n.campaign_id = campaign and n.at_seconds > back_to and not n.undone order by n.at_seconds desc, n.created_at desc, n.id for update
  loop
    if strict and night.what = 'paidLate' then
      raise exception '%', changed;
    end if;
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
    -- The coins: of the dawn itself, or of the later payment.
    paid := null;
    if night.what = 'paid' then
      select * into paid from public.events e where e.request_id = night.id and e.target_table = 'purses' and e.reverts_event_id is null;
    elsif night.what = 'paidLate' then
      select p.* into paid from public.events e join public.events p on p.request_id = e.request_id and p.target_table = 'purses' and p.reverts_event_id is null
      where e.target_table = 'town_nights' and e.target_id = night.id and e.type = 'lodging.payNight' and e.campaign_id = campaign
      order by e.seq desc limit 1;
    end if;
    whole := night.what <> 'paidLate' or not exists (
      select 1 from public.events e join public.town_nights n on n.id = e.target_id
      where e.request_id = paid.request_id and e.target_table = 'town_nights' and e.type = 'lodging.payNight' and n.at_seconds <= back_to and not n.undone
    );
    if paid.id is not null and paid.id <> all (given_back) then
      select * into purse from public.purses p where p.id = paid.target_id for update;
      perform set_config('grimoire.reverting', paid.id::text, true);
      if whole and purse.coins = paid.after -> 'coins' then
        update public.purses p set coins = paid.before -> 'coins' where p.id = purse.id;
        given_back := given_back || paid.id;
      elsif strict then
        raise exception '%', changed;
      elsif not exists (select 1 from public.actors a where a.id = night.actor_id and a.status = 'dead') then
        update public.purses p set coins = p.coins || (
          select jsonb_object_agg(c.key, c.value::bigint + coalesce((p.coins ->> c.key)::bigint, 0)) from jsonb_each_text(night.price) c where c.value::bigint > 0
        ) where p.id = purse.id;
      end if;
    end if;
    -- The room.
    if night.what <> 'ended' then
      select * into room from public.town_rooms r where r.id = night.room_id for update;
      others := night.what in ('over', 'lost') and exists (select 1 from public.town_rooms r where r.actor_id = night.actor_id and r.id <> room.id and r.ended_by is null and not r.undone);
      if strict and others then
        raise exception '%', changed;
      end if;
      select e.id into line from public.events e where e.request_id = night.id and e.target_table = 'town_rooms' and e.reverts_event_id is null;
      perform set_config('grimoire.reverting', coalesce(line, night.id)::text, true);
      update public.town_rooms r
      set nights_slept = greatest(r.nights_slept - case when night.what = 'lost' then 0 else 1 end, 0),
        ended_by = case when night.what in ('over', 'lost') and not others then null else r.ended_by end,
        ended_seconds = case when night.what in ('over', 'lost') and not others then null else r.ended_seconds end
      where r.id = room.id;
    end if;
    select e.id into line from public.events e where e.request_id = night.id and e.target_table = 'town_nights' and e.reverts_event_id is null;
    perform set_config('grimoire.reverting', coalesce(line::text, ''), true);
    update public.town_nights n set undone = true where n.id = night.id;
  end loop;
end;
$$;

-- As there, and: the line of a rest that ended with nothing says that it is over, not that they left.
-- builds on: private.write_town_rest from 20270102001120_town_2273_rest.sql
create or replace function private.write_town_rest(rest public.town_rests, at_time bigint, gains jsonb, ended text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'town.restNight', true),
    set_config('grimoire.event_reason', jsonb_build_object('rest', jsonb_build_object('who', (rest).actor_id,
      'what', case when gains ? 'day' then 'day' when gains ? 'night' then 'night' when ended = 'over' then 'over' else 'left' end))::text, true);
  insert into public.town_rest_gains (campaign_id, rest_id, actor_id, town_id, at_seconds, what, heal)
  select (rest).campaign_id, (rest).id, (rest).actor_id, (rest).town_id, at_time, g.key, nullif(g.value, 'null'::jsonb) from jsonb_each(gains) g order by g.key desc;
  if ended is not null then
    update public.town_rests r set ended_by = ended, ended_seconds = at_time where r.id = (rest).id;
  end if;
end;
$$;

-- As there, and: a room that is lost in the rest (not paid for by dusk, or its paid nights ran out) ends no rest, but the nights
-- after it give nothing, until there is a room again. One who left the room by their own choice rests on, as before. A full day still gives what its end gives. (Ours, 30 Dec 2026: the
-- spec says who may begin a rest, not this.)
-- builds on: private.dawn_rest from 20270102001120_town_2273_rest.sql
create or replace function private.dawn_rest(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  rest public.town_rests;
  heals jsonb;
  gains jsonb;
  day bigint;
  over boolean;
begin
  if step = 'ask' then
    return exists (select 1 from public.town_rests r where r.campaign_id = campaign and r.ended_by is null and not r.undone);
  elsif step = 'back' then
    perform private.take_back_town_rests(campaign, at, undo);
    return true;
  elsif step = 'dusk' then
    return true;
  end if;
  day := at / (here ->> 'day')::bigint;
  for rest in
    select * from public.town_rests r
    where r.campaign_id = campaign and r.ended_by is null and not r.undone
      and (step = 'dawn' or r.ends_seconds <= at) and not (undo and r.began_seconds >= at)
    order by r.id for update
  loop
    if here ->> rest.actor_id::text is distinct from rest.town_id::text then
      perform private.write_town_rest(rest, at, '{}'::jsonb, 'left');
      continue;
    end if;
    -- The packs are read once in a move of the clock (private.town_dawn empties this).
    heals := nullif(current_setting('ogham.dawn_rests', true), '')::jsonb;
    if heals is null then
      heals := private.town_rest_heals(campaign);
      perform set_config('ogham.dawn_rests', heals::text, true);
    end if;
    over := rest.kind = 'sleep' or rest.ends_seconds <= at;
    gains := '{}'::jsonb;
    -- One night a day, also when the hour of dawn moved.
    if step = 'dawn' and not exists (
      select 1 from public.town_rest_gains g where g.actor_id = rest.actor_id and g.what = 'night' and not g.undone
        and g.at_seconds between day * (here ->> 'day')::bigint and (day + 1) * (here ->> 'day')::bigint - 1
    ) and (exists (
      -- A room that ends at this dawn gave its bed this night.
      select 1 from public.town_rooms r
      where r.town_id = rest.town_id and not r.undone and (r.ended_by is null or r.ended_seconds = at)
        and (r.actor_id = rest.actor_id or exists (
          select 1 from public.town_room_shares s
          where s.room_id = r.id and s.actor_id = rest.actor_id and not s.undone and (s.ended_by is null or s.ended_seconds = at)
        ))
    ) or not exists (
      -- No bed because the room was lost in this rest: not paid for by dusk, or its paid nights ran out. One who left a
      -- room by their own choice rests on, as before.
      select 1 from public.town_rooms r
      where r.town_id = rest.town_id and not r.undone and r.ended_by in ('unpaid', 'over')
        and r.ended_seconds >= rest.began_seconds and r.ended_seconds < at
        and (r.actor_id = rest.actor_id or exists (
          select 1 from public.town_room_shares s
          where s.room_id = r.id and s.actor_id = rest.actor_id and not s.undone and (s.ended_by is null or s.ended_seconds = r.ended_seconds)
        ))
    )) then
      gains := jsonb_build_object('night', coalesce(heals -> 'ways' -> rest.actor_id::text, heals -> 'night'));
    end if;
    if over and rest.kind = 'day' then
      gains := gains || jsonb_build_object('day', heals -> 'day');
    end if;
    if over or gains <> '{}'::jsonb then
      perform private.write_town_rest(rest, at, gains, case when over then 'over' end);
    end if;
  end loop;
  return true;
end;
$$;
