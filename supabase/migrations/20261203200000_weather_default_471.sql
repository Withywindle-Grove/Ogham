-- Ticket #471 (spec supplement-import, sitting C, a technical follow-up): the weather's optional rule uses its option's
-- own default when the campaign has stored no choice for it, as the app does.
--
-- What it changes, plainly. A setting's weather can hang on an optional rule ("lamp-oil:on"). With no choice stored for
-- that rule, the app reads the option's default, and the database read "no choice", so the weather was off: a player's
-- weather entry was refused on a day the app asked for it. Now both read the default. A stored choice still comes first,
-- also one stored under an old id; an option with no default stays off, as before.
-- Replaces one body. Same signature, volatility, security settings and grants. No table, column, policy or grant
-- changes; drops, renames and deletes nothing, and writes no stored row.

-- builds on: private.weather_every from 20261203140000_supplement_review_fixes_db.sql
-- As there, plus the block marked "None stored" below.
create or replace function private.weather_every(campaign uuid, mode_id text) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.campaign_rules_sets(campaign);
  n integer := jsonb_array_length(sets);
  rules jsonb := '{}'::jsonb;
  modes jsonb := '[]'::jsonb;
  mode jsonb;
  pace text;
  weather jsonb;
  spec text;
  choices jsonb;
  option_id text;
  chosen text;
  units jsonb;
  every bigint;
  i integer;
begin
  -- The rules set whose modes the campaign uses: the top one with modes (modes.ts, readExploration); the top set
  -- without any.
  for i in reverse n - 1 .. 0 loop
    if exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(sets -> i -> 'exploration' -> 'modes') = 'array' then sets -> i -> 'exploration' -> 'modes' else '[]'::jsonb end) m
      where private.mode_readable(m.value)
    ) then
      rules := sets -> i;
      modes := rules -> 'exploration' -> 'modes';
      exit;
    end if;
  end loop;
  if modes = '[]'::jsonb and n > 0 then
    rules := sets -> (n - 1);
  end if;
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
  -- its ways are counted in, so the lines below give it the setting's day weather: the rules set's weather block at
  -- that block's own rollEvery (a day without one), switched off by its optional rule as in any mode; none without
  -- a block.
  if mode_id = 'app:point-to-point' then
    mode := '{"id": "app:point-to-point", "step": {"value": 1, "unit": "day"}}'::jsonb;
  end if;
  pace := case when lower(mode -> 'step' ->> 'unit') in ('turn', 'turns', 'round', 'rounds', 'minute', 'minutes') then 'turn' else 'day' end;
  weather := case
    when jsonb_typeof(mode -> 'weather') = 'object' then mode -> 'weather'
    when pace = 'day' and jsonb_typeof(rules -> 'weather') = 'object' then rules -> 'weather'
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
    -- Its optional rule ("option" or "option:choice"), off: the weather is skipped entirely (engine ruling 4).
    spec := nullif(trim(coalesce(weather ->> 'onlyWithOption', '')), '');
    if spec is not null then
      select coalesce(jsonb_object_agg(k.key, k.value), '{}'::jsonb) into choices
      from public.campaign_packs cp, jsonb_each(cp.option_choices) k where cp.campaign_id = campaign;
      option_id := split_part(spec, ':', 1);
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
            when coalesce(btrim(e.data ->> 'extends'), '') = '' and jsonb_typeof(e.data -> 'default') = 'string' then e.data ->> 'default'
          end into chosen
        from public.campaign_packs cp
        join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'option' and e.pack_entry_id = option_id
        where cp.campaign_id = campaign
        order by e.id
        limit 1;
      end if;
      if chosen is distinct from coalesce(nullif(split_part(spec, ':', 2), ''), 'on') then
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
-- As before (replacing a function keeps who may run it; said again so it can't drift).
revoke execute on function private.weather_every(uuid, text) from public, anon, authenticated;
grant execute on function private.weather_every(uuid, text) to service_role;
