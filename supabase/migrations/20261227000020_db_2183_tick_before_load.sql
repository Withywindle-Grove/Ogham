-- Issue #2183: two different requests could each hold a row the other waited for, and the database refused one of them
-- (40P01, "deadlock detected"). Both sides were in the work done as a request commits: the load of each character it
-- touched (public.carrier_loads, private.record_load_tier) and the campaign's tick (public.campaign_ticks,
-- private.tick_campaign). A give of coins took the giver's load, the tick, then the receiver's load; a split of the
-- receiver's stack took that load, then the tick. The same crossing between two loads was caught, and lost the
-- character's load line with only a warning in the server's log.
--
-- Now one order holds: the tick first, then any load. A request that works out a load changed the campaign, so it takes
-- the tick anyway; it takes it a little earlier, and once (private.tick_campaign counts once per transaction). Loads are
-- worked out only behind the tick, so two of them cannot cross either.
--
-- One writer cannot follow that order: the delete of a character removes its load at once and takes the tick as it
-- commits. A change of the load rules works out every character's load, so private.settle_campaign_tiers now first waits
-- for the characters' own rows, in the order of their ids, and holds them (`for key share`, which stops only a delete and
-- a row locked `for update`): a delete at work is done before the tick is taken, and a later one waits for the change. A
-- trigger that took the tick at the delete would be worse: the delete would then wait for lines and purses behind it.
-- What is left: XP for several characters, and the Undo of a change to several, lock those rows in an order of their own,
-- so one of them and a change of the load rules could still cross if they came at one moment (#2185).
--
-- What this costs: the requests of one campaign that change a load now wait for each other while the load is worked out,
-- where before only those of the same character did.
--
-- private.refresh_load_tier_on_treasure writes the load before the commit, so it takes the tick first too. The GM's
-- switch changes one character and nothing after it, so the tick is not held over other work.
--
-- builds on: private.record_load_tier from 20261210130000_load_words_unnamed_791.sql
-- builds on: private.refresh_load_tier_on_treasure from 20261104220000_m5b_area_3_carrying_treasure.sql
-- builds on: private.settle_campaign_tiers from 20261030100000_m5_small_fixes.sql
-- Calls private.tick_campaign from 20261206234000_perf_723_ticks_and_scene_read.sql.
-- Replaces those three functions, each word for word but for the one statement; the same signatures, settings and grants.
-- Drops, renames and deletes nothing; changes no row and no access rule.
-- Test: supabase/tests/db-2183-load-and-tick-order.test.ts.

create or replace function private.record_load_tier(actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid;
  was text;
  new_tier text;
  who_sees text;
  owner uuid;
  line_level text;
  enc_mode text;
begin
  select a.campaign_id into campaign from public.actors a where a.id = actor;
  if campaign is null or not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  -- The campaign's tick before any load, in every request (#2183).
  perform private.tick_campaign(campaign);
  -- A character's first tier is what an empty pack would say; the row is locked before the tier is worked out,
  -- so a change made at the same moment on another device waits and then sees this one.
  insert into public.carrier_loads (actor_id, campaign_id, tier)
  values (actor, campaign, left(private.load_tier_words(campaign, null), 60))
  on conflict (actor_id) do nothing;
  select c.tier into was from public.carrier_loads c where c.actor_id = actor for update;
  new_tier := left(private.load_tier_words(campaign, actor), 60);
  if new_tier = was then
    return;
  end if;
  if new_tier = '' then
    -- In coin and slot modes an empty word with a level that has no name means the load is in that level (#791): the
    -- word clears, as the tile's, with no line. Any other empty word says nothing, and the last word stays.
    select c.settings -> 'encumbrance' ->> 'mode' into enc_mode from public.campaigns c where c.id = campaign;
    if enc_mode in ('coin', 'slot') and exists (
      select 1 from private.load_tiers(private.campaign_encumbrance(campaign) -> enc_mode -> 'tiers',
        case when enc_mode = 'coin' then 'max' else 'maxSlots' end) t
      where t.label = ''
    ) then
      update public.carrier_loads c set tier = '' where c.actor_id = actor;
    end if;
    return;
  end if;
  update public.carrier_loads c set tier = new_tier where c.actor_id = actor;
  select a.who_sees, a.owner into who_sees, owner
  from private.log_audience('carrier_loads', null, jsonb_build_object('actor_id', actor)) a;
  select c.level into line_level from public.logged_commands c where c.name = 'load.tier';
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience, owner_user_id)
  values (campaign, 'load.tier', coalesce(line_level, 'simple'), (select auth.uid()), 'carrier_loads', actor,
    jsonb_build_object('tier', was), jsonb_build_object('tier', new_tier), who_sees, owner);
end;
$$;

create or replace function private.refresh_load_tier_on_treasure() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.carrying_treasure is distinct from old.carrying_treasure then
    -- The campaign's tick before any load, in every request (#2183).
    perform private.tick_campaign(new.campaign_id);
    update public.carrier_loads c set tier = left(private.load_tier_words(new.campaign_id, new.id), 60) where c.actor_id = new.id;
  end if;
  return new;
end;
$$;

create or replace function private.settle_campaign_tiers(campaign uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid;
begin
  if campaign is null or not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  -- A character's delete at work is waited for here, before the tick (#2183).
  perform 1 from public.actors a
  where a.campaign_id = campaign
    and (exists (select 1 from public.inventory_lines l where l.actor_id = a.id)
      or exists (select 1 from public.carrier_loads c where c.actor_id = a.id))
  order by a.id for key share;
  for actor in
    select a.id from public.actors a
    where a.campaign_id = campaign
      and (exists (select 1 from public.inventory_lines l where l.actor_id = a.id)
        or exists (select 1 from public.carrier_loads c where c.actor_id = a.id))
    order by a.id
  loop
    perform private.record_load_tier(actor);
  end loop;
end;
$$;
