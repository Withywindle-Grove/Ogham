-- A condition that a rule or a trap puts on "until a rest" ends at that rest (#1954; docs/specs/scene-build.md, SB4, story
-- 17), as one put on with + Status does. Until now a rule's hit carried a timer only, so such a condition went on with no
-- end, and the GM was told to take it off by hand.
--   * One new key, `untilRest`: true, beside `seconds` and `unit` in the condition a device sends, in the status part made
--     from it, and in the record of a rule's hit. The rest ends it as it ends any status with until_rest
--     (private.apply_rest_flow, unchanged). A length that is both a timer and until a rest is refused.
--   * public.spring_trap (#1796) calls the first three functions below, so a trap's condition may last until a rest too;
--     it needs no change.
--   * HIDDEN MEANS HIDDEN (hard rule 5): that a status lasts until a rest is on its row, which players read. So a length the
--     GM keeps, by the condition's `gmOnly` or `durationHidden` or by the device's `hidden`, is not put on: the condition
--     goes on with no end, as before, and the record says no `untilRest`, so the app tells the GM to take it off. #1274 will
--     give such a length a secret place.
--
-- Replaces four functions, with the same arguments, answers and grants. No table, column or read rule changes; nothing is
-- dropped, renamed or deleted; no stored row changes.

-- builds on: private.harm_part_ok from 20261223233000_m14_1911_rule_hits.sql
-- As there, and: a status may say `untilRest`, true or false; not true beside `seconds`.
create or replace function private.harm_part_ok(part jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(part) is distinct from 'object' then false else
    part - array['actor', 'damage', 'statuses'] = '{}'::jsonb
    and coalesce(part ->> 'actor', '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and jsonb_typeof(part -> 'damage') is not distinct from 'number' and (part ->> 'damage') ~ '^(0|[1-9][0-9]{0,3})$'
    and (not part ? 'statuses' or case when jsonb_typeof(part -> 'statuses') <> 'array' then false else
      jsonb_array_length(part -> 'statuses') <= 20 and not exists (
        select 1 from jsonb_array_elements(part -> 'statuses') s
        where case when jsonb_typeof(s) <> 'object' then true else
          s - array['name', 'conditionId', 'icon', 'stacks', 'levels', 'seconds', 'unit', 'secret', 'note', 'untilRest'] <> '{}'::jsonb
          or jsonb_typeof(s -> 'name') is distinct from 'string'
          or coalesce(jsonb_typeof(s -> 'conditionId'), 'null') not in ('string', 'null') or char_length(s ->> 'conditionId') > 200
          or coalesce(jsonb_typeof(s -> 'icon'), 'null') not in ('string', 'null') or char_length(s ->> 'icon') > 40
          or coalesce(jsonb_typeof(s -> 'stacks'), 'boolean') <> 'boolean'
          or coalesce(jsonb_typeof(s -> 'levels'), 'null') not in ('array', 'null')
          or coalesce(jsonb_typeof(s -> 'seconds'), 'null') not in ('number', 'null') or (s ->> 'seconds') !~ '^[1-9][0-9]{0,9}$'
          or coalesce(jsonb_typeof(s -> 'unit'), 'null') not in ('string', 'null') or char_length(s ->> 'unit') > 40
          or coalesce(jsonb_typeof(s -> 'secret'), 'boolean') <> 'boolean'
          or coalesce(jsonb_typeof(s -> 'note'), 'null') not in ('string', 'null') or char_length(s ->> 'note') > 2000
          or coalesce(jsonb_typeof(s -> 'untilRest'), 'boolean') <> 'boolean'
          or ((s -> 'untilRest') = 'true'::jsonb and jsonb_typeof(s -> 'seconds') = 'number') end
      ) end)
  end;
$$;
revoke execute on function private.harm_part_ok(jsonb) from public, anon;
grant execute on function private.harm_part_ok(jsonb) to authenticated, service_role;

-- builds on: private.harm_people from 20261223233000_m14_1911_rule_hits.sql
-- As there, and: a status's `untilRest` goes to public.add_status, which has it already. One the person has already keeps
-- the end it had, as with + Status.
create or replace function private.harm_people(campaign uuid, people jsonb) returns table (actor uuid, put_on uuid[])
language plpgsql security invoker set search_path = '' as $$
declare
  named_before text := coalesce(current_setting('grimoire.event_type', true), '');
  now_at bigint := private.clock_now(harm_people.campaign);
  part jsonb;
  status jsonb;
  ids uuid[] := '{}';
  body public.actors;
  got public.character_statuses;
  had jsonb;
  touched uuid[];
  damage integer;
  hp integer;
  bonus integer;
  from_bonus integer;
begin
  if not private.is_gm(harm_people.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if jsonb_typeof(harm_people.people) is distinct from 'array' then
    raise exception 'That harm can''t be read.';
  end if;
  if jsonb_array_length(harm_people.people) not between 1 and 50 then
    raise exception 'Pick who it happened to: up to 50 people.';
  end if;
  for part in select e from jsonb_array_elements(harm_people.people) e loop
    if not private.harm_part_ok(part) then
      raise exception 'That harm can''t be read.';
    end if;
    if (part ->> 'actor')::uuid = any (ids) then
      raise exception 'Somebody is named twice there. Name each person once.';
    end if;
    ids := ids || (part ->> 'actor')::uuid;
  end loop;
  -- Everyone's row, in one order, so two of these at once wait for each other and never cross.
  perform 1 from public.actors a
  where a.id = any (ids) and a.campaign_id = harm_people.campaign
  order by a.id for update;
  if (
    select count(*) from public.actors a
    where a.id = any (ids) and a.campaign_id = harm_people.campaign and a.kind in ('pc', 'hireling', 'animal')
      and a.approval = 'approved' and a.status = 'active'
  ) <> cardinality(ids) then
    raise exception 'Somebody there isn''t in play in this campaign. Look at the Scene and try again.';
  end if;

  perform set_config('grimoire.event_type', 'character.harmed', true);
  for part in select e from jsonb_array_elements(harm_people.people) e order by e ->> 'actor' loop
    select * into body from public.actors a where a.id = (part ->> 'actor')::uuid;
    damage := (part ->> 'damage')::integer;
    if damage > 0 then
      hp := coalesce(body.hp_current, body.hp_max);
      if hp is null then
        raise exception '% has no hit points written down. Write them down first, or take 0.', body.name;
      end if;
      bonus := case when body.bonus_hp is null or (body.bonus_hp_ends_at is not null and now_at >= body.bonus_hp_ends_at) then 0 else body.bonus_hp end;
      from_bonus := least(bonus, damage);
      update public.actors a set
        hp_current = hp - (damage - from_bonus),
        bonus_hp = case when from_bonus = 0 then a.bonus_hp when from_bonus < bonus then bonus - from_bonus end,
        bonus_hp_source = case when from_bonus = 0 or from_bonus < bonus then a.bonus_hp_source end,
        bonus_hp_until_rest = case when from_bonus = 0 or from_bonus < bonus then a.bonus_hp_until_rest else false end,
        bonus_hp_ends_at = case when from_bonus = 0 or from_bonus < bonus then a.bonus_hp_ends_at end
      where a.id = body.id;
    end if;
    touched := '{}';
    put_on := '{}';
    -- The version of each status it has now: public.add_status answers one it left as it was too.
    select coalesce(jsonb_object_agg(s.id, s.version), '{}'::jsonb) into had
    from public.character_statuses s where s.actor_id = body.id and s.ended_at is null and not s.undone;
    for status in select s from jsonb_array_elements(coalesce(part -> 'statuses', '[]'::jsonb)) s loop
      select * into got from public.add_status(
        harm_people.campaign, array[body.id], status ->> 'name', status ->> 'conditionId', status ->> 'icon',
        coalesce((status ->> 'stacks')::boolean, false),
        case when jsonb_typeof(status -> 'levels') = 'array' then status -> 'levels' end,
        (status ->> 'seconds')::bigint, status ->> 'unit', coalesce((status ->> 'secret')::boolean, false), status ->> 'note',
        case when nullif(trim(coalesce(status ->> 'conditionId', '')), '') is null then 'typed' else 'condition' end,
        until_rest => coalesce((status ->> 'untilRest')::boolean, false)
      );
      -- One status put on twice in one change would be two changes of it, which no Undo can put back (as public.end_night).
      if got.id = any (touched) then
        raise exception 'One condition is there twice for the same person. Put it on once.';
      end if;
      touched := touched || got.id;
      if (had ->> got.id::text)::integer is distinct from got.version then
        put_on := put_on || got.id;
      end if;
    end loop;
    actor := body.id;
    return next;
  end loop;
  perform set_config('grimoire.event_type', named_before, true);
end;
$$;
revoke execute on function private.harm_people(uuid, jsonb) from public, anon;
grant execute on function private.harm_people(uuid, jsonb) to authenticated, service_role;

-- builds on: private.condition_to_put_on from 20261223233000_m14_1911_rule_hits.sql
-- As there, and: `condition` may say `untilRest`, {id, seconds?, unit?, hidden?, untilRest?}; the status part says it only
-- when it is true and no secret: public.add_status has no secret place for it (#1274).
create or replace function private.condition_to_put_on(campaign uuid, condition jsonb) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  asked text;
  whole jsonb;
  levels jsonb;
begin
  if jsonb_typeof(condition) is distinct from 'object' or condition - array['id', 'seconds', 'unit', 'hidden', 'untilRest'] <> '{}'::jsonb
    or jsonb_typeof(condition -> 'id') is distinct from 'string' or char_length(condition ->> 'id') > 200
    or coalesce(jsonb_typeof(condition -> 'seconds'), 'null') not in ('number', 'null') or (condition ->> 'seconds') !~ '^[1-9][0-9]{0,9}$'
    or coalesce(jsonb_typeof(condition -> 'unit'), 'null') not in ('string', 'null') or char_length(condition ->> 'unit') > 40
    or coalesce(jsonb_typeof(condition -> 'hidden'), 'boolean') <> 'boolean'
    or coalesce(jsonb_typeof(condition -> 'untilRest'), 'boolean') <> 'boolean'
    or ((condition -> 'untilRest') = 'true'::jsonb and jsonb_typeof(condition -> 'seconds') = 'number') then
    raise exception 'That condition can''t be read.';
  end if;
  asked := private.stock_trim(condition ->> 'id');
  whole := private.condition_whole_in(condition_to_put_on.campaign, asked);
  if whole is null then
    raise exception 'That condition isn''t in this campaign''s setting rules. Read the setting again and pick it there.';
  end if;
  if cardinality(private.status_secret_parts(whole)) = 0 and jsonb_typeof(whole -> 'gmOnly') = 'array' then
    whole := whole - array(select jsonb_array_elements_text(whole -> 'gmOnly'));
  end if;
  -- Its levels, when each has a name: as public.add_status takes them.
  if jsonb_typeof(whole -> 'levels') = 'array' and jsonb_array_length(whole -> 'levels') between 1 and 20 and not exists (
    select 1 from jsonb_array_elements(whole -> 'levels') l
    where jsonb_typeof(l) <> 'object' or char_length(private.stock_trim(l ->> 'name')) not between 1 and 80
  ) then
    select jsonb_agg(jsonb_build_object('id', coalesce(nullif(private.stock_trim(l ->> 'id'), ''), private.stock_trim(l ->> 'name')), 'name', private.stock_trim(l ->> 'name')) order by o)
      into levels
    from jsonb_array_elements(whole -> 'levels') with ordinality as t(l, o);
  end if;
  return jsonb_strip_nulls(jsonb_build_object(
    'name', left(private.stock_trim(whole ->> 'name'), 80),
    'conditionId', coalesce(nullif(private.stock_trim(whole ->> 'id'), ''), asked),
    'icon', case when jsonb_typeof(whole -> 'icon') = 'string' then left(nullif(private.stock_trim(whole ->> 'icon'), ''), 40) end,
    'stacks', (whole -> 'stacks') is not distinct from 'true'::jsonb,
    'levels', levels,
    'seconds', condition -> 'seconds',
    'unit', condition -> 'unit',
    'untilRest', case when (condition ->> 'untilRest')::boolean and not coalesce((condition ->> 'hidden')::boolean, false)
      and not ('duration' = any (private.status_secret_parts(whole))) and (whole -> 'durationHidden') is distinct from 'true'::jsonb then true end,
    'secret', coalesce((condition ->> 'hidden')::boolean, false),
    'note', left(coalesce(
      case when jsonb_typeof(whole -> 'notes') = 'string' then nullif(private.stock_trim(whole ->> 'notes'), '') end,
      case when jsonb_typeof(whole -> 'note') = 'string' then nullif(private.stock_trim(whole ->> 'note'), '') end
    ), 2000)
  ));
end;
$$;
revoke execute on function private.condition_to_put_on(uuid, jsonb) from public, anon;
grant execute on function private.condition_to_put_on(uuid, jsonb) to authenticated, service_role;

-- builds on: public.hit_by_rule from 20261223233000_m14_1911_rule_hits.sql
-- As there, and: the condition in the record says `untilRest` when it was put on so: {id, name, seconds?, unit?, hidden?, untilRest?}.
create or replace function public.hit_by_rule(campaign uuid, party_group integer, place uuid, entry_id text, rule_id text, people jsonb, condition jsonb default null)
returns public.rule_hits
language plpgsql security invoker set search_path = '' as $$
declare
  kept public.rule_hits;
  status jsonb;
  wanted jsonb := case when jsonb_typeof(hit_by_rule.condition) = 'null' then null else hit_by_rule.condition end;
begin
  if (select auth.uid()) is null or not private.is_gm(hit_by_rule.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('rule-hits:' || hit_by_rule.campaign::text, 0));
  select * into kept from public.rule_hits h
  where h.id = private.made_by_request('rule_hits') and h.campaign_id = hit_by_rule.campaign;
  if kept.id is not null then
    return kept;
  end if;
  -- Only who and how much: a status comes from `condition` alone.
  if jsonb_typeof(hit_by_rule.people) is distinct from 'array' or exists (
    select 1 from jsonb_array_elements(hit_by_rule.people) p where case when jsonb_typeof(p) <> 'object' then true else p ? 'statuses' end
  ) then
    raise exception 'That harm can''t be read.';
  end if;
  if wanted is not null then
    status := private.condition_to_put_on(hit_by_rule.campaign, wanted);
    wanted := jsonb_strip_nulls(jsonb_build_object(
      'id', status -> 'conditionId', 'name', status -> 'name', 'seconds', status -> 'seconds', 'unit', status -> 'unit', 'untilRest', status -> 'untilRest',
      'hidden', case when (status ->> 'secret')::boolean and status ? 'seconds' then true end
    ));
  end if;
  perform private.harm_people(hit_by_rule.campaign, (
    select coalesce(jsonb_agg(case when status is null then p else p || jsonb_build_object('statuses', jsonb_build_array(status)) end order by o), '[]'::jsonb)
    from jsonb_array_elements(hit_by_rule.people) with ordinality as t(p, o)
  ));
  return private.keep_rule_hit(hit_by_rule.campaign, hit_by_rule.party_group, hit_by_rule.place, hit_by_rule.entry_id, hit_by_rule.rule_id, hit_by_rule.people, wanted);
end;
$$;
revoke execute on function public.hit_by_rule(uuid, integer, uuid, text, text, jsonb, jsonb) from public, anon;
grant execute on function public.hit_by_rule(uuid, integer, uuid, text, text, jsonb, jsonb) to authenticated, service_role;
