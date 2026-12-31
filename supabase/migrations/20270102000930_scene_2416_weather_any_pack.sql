-- Ticket #2416 (spec big-test-repairs, BT10; tsr-8, tsr-9, tsr-23): the weather is found in any pack in force.
--
-- What it changes, plainly. A player may enter the day's weather only where the database says that weather is rolled. It
-- read the weather from one rules set alone, the one with the ways of exploring. So a homebrew pack that adds weather to
-- the setting it extends gave none, and a player's roll was refused.
--   1. private.weather_every joins the weather block of every rules set, as the app does (src/modules/expedition/
--      joinedRules.ts): lowest first, a set replaces the block below it, and one that `extends` a set below joins it field
--      by field. Of two sets with one id the higher counts, as in the app. The block's option is read under both of its
--      names (`option`, `onlyWithOption`), and as a list, as the app reads it.
--   2. The app asks for weather by how the party explores its place now, not only by the expedition's method. So a party
--      that began in a dungeon and now walks outdoors has the day's weather. The database asked the method alone and
--      refused that player's roll. private.weather_every takes the way as a third argument; private.weather_now gives it.
-- src/testing/joinedWeatherCases.ts is the one list of cases for the app and the database.
-- Drops one private function (its old form, with two arguments) and makes it again with three; replaces one body. No table,
-- column, policy or row changes.

drop function private.weather_every(uuid, text);

-- How often the weather is rolled, in seconds, for an expedition's method and the way the party explores its place
-- (`way`; null: the method says it); null where none is rolled.
-- builds on: private.weather_every from 20261203230000_by_option_default_486.sql
create function private.weather_every(campaign uuid, mode_id text, way text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  n integer := jsonb_array_length(sets);
  modes jsonb := '[]'::jsonb;
  mode jsonb;
  in_dungeon boolean;
  explored text := weather_every.way;
  one jsonb;
  below text[] := '{}';
  general jsonb;
  weather jsonb;
  spec text;
  piece text;
  switched_on boolean := false;
  choices jsonb;
  option_id text;
  chosen text;
  units jsonb;
  every bigint;
  i integer;
begin
  -- The rules set whose modes the campaign uses: the top one with modes (modes.ts, readExploration).
  for i in reverse n - 1 .. 0 loop
    if exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(sets -> i -> 'exploration' -> 'modes') = 'array' then sets -> i -> 'exploration' -> 'modes' else '[]'::jsonb end) m
      where private.mode_readable(m.value)
    ) then
      modes := sets -> i -> 'exploration' -> 'modes';
      exit;
    end if;
  end loop;
  -- The weather block of all the rules sets, joined (joinedRules.ts). Its tables and tags are not joined here: only how
  -- often it is rolled and its option are read below.
  for i in 0 .. n - 1 loop
    one := sets -> i;
    continue when exists (
      select 1 from jsonb_array_elements(sets) with ordinality higher(value, at)
      where higher.at > i + 1 and higher.value ->> 'id' = one ->> 'id'
    );
    if jsonb_typeof(one -> 'weather') = 'object' then
      if general is not null and jsonb_typeof(one -> 'extends') = 'string' and private.stock_trim(one ->> 'extends') = any (below) then
        if private.option_spec_text(one -> 'weather' -> 'option') <> '' or private.option_spec_text(one -> 'weather' -> 'onlyWithOption') <> '' then
          general := general - 'option' - 'onlyWithOption';
        end if;
        general := general || (one -> 'weather');
      else
        general := one -> 'weather';
      end if;
    end if;
    if jsonb_typeof(one -> 'id') = 'string' and private.stock_trim(one ->> 'id') <> '' then
      below := below || private.stock_trim(one ->> 'id');
    end if;
  end loop;
  -- The mode by id; "dungeon" is the first turn-by-turn mode and "wilderness" the first day-by-day one (modeById);
  -- else the plain fallbacks.
  select m.value into mode from jsonb_array_elements(modes) with ordinality m
  where private.mode_readable(m.value) and m.value ->> 'id' = mode_id order by m.ordinality limit 1;
  if mode is null and mode_id in ('dungeon', 'wilderness') then
    select m.value into mode from jsonb_array_elements(modes) with ordinality m
    where private.mode_readable(m.value)
      and (lower(m.value -> 'step' ->> 'unit') in ('turn', 'turns', 'round', 'rounds', 'minute', 'minutes')) = (mode_id = 'dungeon')
    order by m.ordinality limit 1;
  end if;
  if mode is null then
    mode := case when mode_id = 'wilderness'
      then '{"id": "wilderness", "step": {"value": 1, "unit": "day"}}'::jsonb
      else '{"id": "dungeon", "step": {"value": 1, "unit": "turn"}}'::jsonb end;
  end if;
  -- Point to point, the app's own method (modes.ts, pointToPoint): never a rules set's mode, with no weather block
  -- and no weather step of its own. For the weather it goes by the day (flag 10, ruled 2026-11-18), whatever unit
  -- its ways are counted in, so the lines below give it the setting's day weather.
  if mode_id = 'app:point-to-point' then
    mode := '{"id": "app:point-to-point", "step": {"value": 1, "unit": "day"}}'::jsonb;
  end if;
  -- The way of exploring (wayOfExploring.ts): what the party's place says, else the method, where one stepped by turns is
  -- a dungeon, unless it is a mode for point-to-point Areas. A dungeon has only a dungeon mode's own weather (weatherBlock).
  in_dungeon := lower(mode -> 'step' ->> 'unit') in ('turn', 'turns', 'round', 'rounds', 'minute', 'minutes')
    and (mode -> 'forArea') is distinct from '"pointToPoint"'::jsonb;
  explored := coalesce(explored, case when in_dungeon then 'dungeon' else 'wilderness' end);
  weather := case
    when jsonb_typeof(mode -> 'weather') = 'object' and (explored <> 'dungeon' or in_dungeon) then mode -> 'weather'
    when explored <> 'dungeon' then general
  end;
  units := private.campaign_units(campaign, sets);
  if weather is null then
    -- A weather roll step of the procedure, every step; none: no weather.
    if not exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(mode -> 'procedure') = 'array' then mode -> 'procedure' else '[]'::jsonb end) s
      where s.value ->> 'kind' = 'roll' and s.value ->> 'icon' = 'weather'
    ) then
      return null;
    end if;
    every := private.amount_seconds(mode -> 'step', units);
  else
    -- Its optional rule ("option" or "option:choice", or a list: any of them), off: the weather is skipped entirely
    -- (engine ruling 4). `option` is the name and `onlyWithOption` its older one (modes.ts, optionSpecOf).
    spec := replace(coalesce(nullif(private.option_spec_text(weather -> 'option'), ''), private.option_spec_text(weather -> 'onlyWithOption')), '=', ':');
    if spec <> '' then
      select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) into choices
      from public.campaign_packs cp, jsonb_each(cp.option_choices) k where cp.campaign_id = campaign;
      foreach piece in array string_to_array(spec, ',') loop
        option_id := private.stock_trim(split_part(piece, ':', 1));
        continue when option_id = '';
        chosen := choices ->> option_id;
        -- Read through a rename (spec supplement-import, finding 6; renamedChoices.ts, madeChoice): with no choice under
        -- the option's own id, the one its pack stores under an old id the option's `replaces` lists, in the order
        -- listed. As replaces.ts (replacedBy) reads a claim: the option's own id, an old id still one of the pack's
        -- options, or one two of the pack's options claim, is no rename.
        if chosen is null then
          select cp.option_choices ->> r.old_id into chosen
          from public.campaign_packs cp
          join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'option' and e.pack_entry_id = option_id
          cross join lateral jsonb_array_elements_text(
            case when jsonb_typeof(e.data -> 'replaces') = 'array' then e.data -> 'replaces' else '[]'::jsonb end
          ) with ordinality r(old_id, at)
          where cp.campaign_id = campaign
            and cp.option_choices ? r.old_id
            and r.old_id <> option_id
            and not exists (
              select 1 from public.library_entries x
              where x.pack_id = e.pack_id and x.kind = 'option' and x.pack_entry_id = r.old_id
            )
            and not exists (
              select 1 from public.library_entries y
              where y.pack_id = e.pack_id and y.kind = 'option' and y.id <> e.id
                and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? r.old_id
            )
          order by r.at, cp.priority desc, cp.pack_id
          limit 1;
        end if;
        -- None stored: the option's own default, as the app reads it (campaignSetting.ts, choiceInPlay). An option that
        -- declares none has no choice, and neither has one that extends another; of two packs' options with this id, the
        -- app reads the first by entry id.
        if chosen is null then
          select case
              when not coalesce(jsonb_typeof(e.data -> 'extends') = 'string' and private.stock_trim(e.data ->> 'extends') <> '', false)
                and jsonb_typeof(e.data -> 'default') = 'string' then e.data ->> 'default'
            end into chosen
          from public.campaign_packs cp
          join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'option' and e.pack_entry_id = option_id
          where cp.campaign_id = campaign
          order by e.id
          limit 1;
        end if;
        if chosen = coalesce(nullif(private.stock_trim(split_part(piece, ':', 2)), ''), 'on') then
          switched_on := true;
          exit;
        end if;
      end loop;
      if not switched_on then
        return null;
      end if;
    end if;
    every := private.amount_seconds(
      case when private.whole_of(weather -> 'rollEvery' -> 'value') is not null or (weather -> 'rollEvery' ->> 'value') = '0'
        then weather -> 'rollEvery' else '{"value": 1, "unit": "day"}'::jsonb end,
      units);
  end if;
  return case when every > 0 then every end;
end;
$$;
revoke execute on function private.weather_every(uuid, text, text) from public, anon, authenticated;

-- The weather step due on an expedition now. The way is the one the app reads for the person asking: their first group's
-- (public.group_exploration, WeatherCard.tsx); null at a typed place, or for no person: the method says it.
-- builds on: private.weather_now from 20261101120000_m5_review_fixes.sql
create or replace function private.weather_now(campaign uuid, expedition uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  trip public.expeditions;
  every bigint;
  period bigint;
begin
  select * into trip from public.expeditions x where x.id = expedition and x.campaign_id = campaign;
  if trip.id is null then
    return null;
  end if;
  every := private.weather_every(campaign, trip.mode, (select g.way from public.group_exploration(campaign) g order by g.group_number limit 1));
  if every is null then
    return null;
  end if;
  period := greatest(0, private.clock_now(campaign) - trip.started_at) / every;
  return jsonb_build_object('every', every, 'period', period, 'startsAt', trip.started_at + period * every);
end;
$$;
