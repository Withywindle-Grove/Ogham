-- M14 of the Scene build (#1911; docs/specs/scene-build.md, SB4 "Who slipped?" and SB24): the GM says who a place's rule
-- caught. The app records it, takes the hit points and puts the condition on, all of it or none, with one Undo. Data and
-- logic only: no screen, and no field of a pack that says what a rule does (both #1912).
--   * READERS (hard rule 5): the record and its log line are the GM's alone, for every rule: one the book keeps, one the
--     GM closed, and an open one. What players read is what happened to people: the lines of the hit points and of the
--     condition, written under one neutral name, character.harmed, which says no rule did it, in words or in type.
--   * The rule's `gmOnly` mark and the GM's eye change nothing here, so nothing a player reads can tell them apart.
--
-- What it adds (no function is replaced; nothing is dropped, renamed or deleted; no stored row changes):
--   1. private.harm_people: takes hit points and puts statuses on, for a list of people. The inner step a rule's hit and a
--      sprung trap (#1796) share. private.condition_to_put_on reads a condition whole from the campaign's setting rules.
--   2. public.rule_hits, the record, written by the functions below alone; after that only an Undo changes a row.
--   3. public.hit_by_rule, the command rule.hit.

-- 1. The inner step -------------------------------------------------------------------------------------------------------

-- Whether one person's part is one private.harm_people reads whole: every key known, every value of its kind.
create function private.harm_part_ok(part jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(part) is distinct from 'object' then false else
    part - array['actor', 'damage', 'statuses'] = '{}'::jsonb
    and coalesce(part ->> 'actor', '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and jsonb_typeof(part -> 'damage') is not distinct from 'number' and (part ->> 'damage') ~ '^(0|[1-9][0-9]{0,3})$'
    and (not part ? 'statuses' or case when jsonb_typeof(part -> 'statuses') <> 'array' then false else
      jsonb_array_length(part -> 'statuses') <= 20 and not exists (
        select 1 from jsonb_array_elements(part -> 'statuses') s
        where case when jsonb_typeof(s) <> 'object' then true else
          s - array['name', 'conditionId', 'icon', 'stacks', 'levels', 'seconds', 'unit', 'secret', 'note'] <> '{}'::jsonb
          or jsonb_typeof(s -> 'name') is distinct from 'string'
          or coalesce(jsonb_typeof(s -> 'conditionId'), 'null') not in ('string', 'null') or char_length(s ->> 'conditionId') > 200
          or coalesce(jsonb_typeof(s -> 'icon'), 'null') not in ('string', 'null') or char_length(s ->> 'icon') > 40
          or coalesce(jsonb_typeof(s -> 'stacks'), 'boolean') <> 'boolean'
          or coalesce(jsonb_typeof(s -> 'levels'), 'null') not in ('array', 'null')
          or coalesce(jsonb_typeof(s -> 'seconds'), 'null') not in ('number', 'null') or (s ->> 'seconds') !~ '^[1-9][0-9]{0,9}$'
          or coalesce(jsonb_typeof(s -> 'unit'), 'null') not in ('string', 'null') or char_length(s ->> 'unit') > 40
          or coalesce(jsonb_typeof(s -> 'secret'), 'boolean') <> 'boolean'
          or coalesce(jsonb_typeof(s -> 'note'), 'null') not in ('string', 'null') or char_length(s ->> 'note') > 2000 end
      ) end)
  end;
$$;
revoke execute on function private.harm_part_ok(jsonb) from public, anon;
grant execute on function private.harm_part_ok(jsonb) to authenticated, service_role;

-- Harm to people, all of it or none: the hit points each loses, then the statuses each gets. Called by a function of the
-- GM's (public.hit_by_rule; a trap's, #1796), never by a device.
--   `people`: a list, one part for each person, each named once:
--     actor     its id: a character, a hireling or an animal of the campaign, approved and active
--     damage    a whole number, 0 to 9999
--     statuses  what it now has, each {name, conditionId?, icon?, stacks?, levels?, seconds?, unit?, secret?, note?}, put on
--               by public.add_status, which decides what a secret condition shows. With a conditionId it is one of the
--               campaign's conditions (private.condition_to_put_on makes such a part); without one, typed words.
--   Answers one row for each person: the statuses put on or stepped up (one it had already, which neither stacks nor has
--   levels left, is not among them: nothing was done to it, so an Undo leaves it on).
-- THE CALLER owns everything about its own record: a lock (one a campaign), then the check that this request ran already
-- (private.made_by_request, or private.repeated_request, on the record's row), then this, then its record and its line.
-- Nothing here knows a repeat, a rule or a trap. Its log lines are the people's own, for whoever reads those people, under
-- the name character.harmed; the caller's own lines keep the name they had.
-- Damage is the one rule of splitHpChange, bonusHpNow and hpColumns (src/modules/characters/hp.ts): the bonus hit points
-- first, unless their end on the clock has come; none left clears all of them; then hit points, below 0 too. No current
-- number means full.
create function private.harm_people(campaign uuid, people jsonb) returns table (actor uuid, put_on uuid[])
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
        case when nullif(trim(coalesce(status ->> 'conditionId', '')), '') is null then 'typed' else 'condition' end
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

-- A status part for private.harm_people, from one of the campaign's conditions. `condition`: {id, seconds?, unit?, hidden?};
-- `hidden`: its time is the GM's alone. The name, the icon, the levels and the words are the setting's own, never the
-- device's. A part the pack keeps for the GM that public.add_status has no secret place for (an icon, say) is left out:
-- the status is a line players read.
create function private.condition_to_put_on(campaign uuid, condition jsonb) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  asked text;
  whole jsonb;
  levels jsonb;
begin
  if jsonb_typeof(condition) is distinct from 'object' or condition - array['id', 'seconds', 'unit', 'hidden'] <> '{}'::jsonb
    or jsonb_typeof(condition -> 'id') is distinct from 'string' or char_length(condition ->> 'id') > 200
    or coalesce(jsonb_typeof(condition -> 'seconds'), 'null') not in ('number', 'null') or (condition ->> 'seconds') !~ '^[1-9][0-9]{0,9}$'
    or coalesce(jsonb_typeof(condition -> 'unit'), 'null') not in ('string', 'null') or char_length(condition ->> 'unit') > 40
    or coalesce(jsonb_typeof(condition -> 'hidden'), 'boolean') <> 'boolean' then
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

-- 2. The record -----------------------------------------------------------------------------------------------------------

create table public.rule_hits (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The group it happened to, and the place it was at: the rule is that place's, or of a place that one sits in.
  group_number integer not null check (group_number between 1 and 50),
  place_id uuid not null references public.places (id) on delete cascade,
  -- Whose rule: the pack, its location and the rule's id in it. Not a link to the pack: the record stays when a pack goes.
  pack_id uuid not null,
  entry_id text not null,
  rule_id text not null,
  -- The rule's and its place's names then, as the pack gives them; and each person's: {actor, name, damage}.
  rule_name text not null,
  place_name text not null,
  hits jsonb not null check (jsonb_typeof(hits) = 'array' and jsonb_array_length(hits) between 1 and 50),
  -- The condition put on, or null: {id, name, seconds?, unit?, hidden?}; its true name, a secret one's too.
  condition jsonb check (condition is null or jsonb_typeof(condition) = 'object'),
  undone boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default now()
);
create index rule_hits_campaign on public.rule_hits (campaign_id, created_at);
create index rule_hits_place on public.rule_hits (place_id);
create index rule_hits_created_by on public.rule_hits (created_by);

alter table public.rule_hits enable row level security;
revoke all on public.rule_hits from anon, authenticated;
-- The GM's update is an Undo's alone (the guard below).
grant select, update on public.rule_hits to authenticated;
grant select, insert, update, delete on public.rule_hits to service_role;

create policy "rule hits: the GM reads" on public.rule_hits
  for select to authenticated using (private.is_gm(campaign_id));
create policy "rule hits: an undo by the GM" on public.rule_hits
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- A row is written once; after that only an Undo marks it undone, or takes that back.
create function private.rule_hit_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if to_jsonb(new) - array['undone', 'updated_at'] is distinct from to_jsonb(old) - array['undone', 'updated_at']
    or nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.rule_hit_rules() from public, anon, authenticated;

-- Security invoker on purpose (as private.group_nights_by_functions): a direct write through the API is refused unless it
-- is an undo putting things back; the function below writes as the database.
create function private.rule_hits_by_functions() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- The guard skips a deleted account's link being emptied (20261124160000_account_deletion_keeps_rows.sql).
create trigger rule_hit_rules before update on public.rule_hits for each row
  when (not private.gone_account_cleared('public.rule_hits', to_jsonb(old), to_jsonb(new))) execute function private.rule_hit_rules();
create trigger rule_hits_by_functions before insert or update on public.rule_hits
  for each row execute function private.rule_hits_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.rule_hits
  for each row execute function private.refuse_when_retired();
-- No audience function: the lines are the GM's alone (private.log_audience's default).
create trigger log_change after insert or update on public.rule_hits
  for each row execute function private.log_change();
-- The campaign's tick (perf_723), so the GM's other device reads again. It says nothing of what changed.
create constraint trigger tick_campaign after insert or update or delete on public.rule_hits
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('rule_hits');
-- The record, and the statuses put on, are marked undone from any line of the request.
insert into public.undoable_makings (name) values ('rule.hit'), ('character.harmed');
-- character.harmed is the line of what happened to people inside another command's request (rule.hit; a trap's, #1796).
insert into public.logged_commands (name, level, gm_only) values
  ('rule.hit', 'simple', true), ('character.harmed', 'simple', true);

-- Writes the record: the rule must be one of the place's the group is at, or of a place that one sits in
-- (private.place_chain), and every name in it is the database's own reading. Security definer: the table is written here
-- alone, and the chain is nobody's to call. `people` and `condition` are read already (private.harm_people,
-- private.condition_to_put_on).
create function private.keep_rule_hit(campaign uuid, party_group integer, place uuid, entry_id text, rule_id text, people jsonb, condition jsonb)
returns public.rule_hits
language plpgsql security definer set search_path = '' as $$
declare
  here public.places;
  the_rule record;
  kept public.rule_hits;
begin
  if (select auth.uid()) is null or not private.is_gm(keep_rule_hit.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = keep_rule_hit.campaign and g.number = keep_rule_hit.party_group) then
    raise exception 'That group isn''t there any more.';
  end if;
  select * into here from public.places p where p.id = keep_rule_hit.place and p.campaign_id = keep_rule_hit.campaign and not p.undone;
  if here.id is null then
    raise exception 'That place isn''t there any more.';
  end if;
  -- The rule in the whole entry: a pack may keep all of a place's rules for the GM, whose device reads them all the same.
  select (c.entry).pack_entry_id as entry_id, (c.entry).name as place_name, private.stock_trim(r ->> 'id') as rule_id, r ->> 'name' as rule_name
    into the_rule
  from private.place_chain(here.pack_id, here.pack_entry_id) c
  left join public.library_entry_secrets x on x.id = (c.entry).id
  cross join lateral (select (c.entry).data || coalesce(x.data, '{}'::jsonb) as data) whole
  cross join lateral jsonb_array_elements(case when jsonb_typeof(whole.data -> 'rules') = 'array' then whole.data -> 'rules' else '[]'::jsonb end) with ordinality as t(r, o)
  where exists (select 1 from public.campaign_packs cp where cp.campaign_id = keep_rule_hit.campaign and cp.pack_id = here.pack_id)
    and (c.entry).pack_entry_id = keep_rule_hit.entry_id
    and jsonb_typeof(r) = 'object' and jsonb_typeof(r -> 'id') = 'string'
    and private.stock_trim(r ->> 'id') = private.stock_trim(keep_rule_hit.rule_id) and private.stock_trim(keep_rule_hit.rule_id) <> ''
    and private.stock_trim(private.plain_link_text(r ->> 'name')) <> ''
  order by c.depth, o
  limit 1;
  if the_rule.rule_id is null then
    raise exception 'That rule isn''t in that place.';
  end if;
  insert into public.rule_hits (campaign_id, group_number, place_id, pack_id, entry_id, rule_id, rule_name, place_name, hits, condition)
  select keep_rule_hit.campaign, keep_rule_hit.party_group, here.id, here.pack_id, the_rule.entry_id, the_rule.rule_id,
    left(private.stock_trim(private.plain_link_text(the_rule.rule_name)), 200),
    left(coalesce(private.stock_trim(private.plain_link_text(the_rule.place_name)), ''), 200),
    (select jsonb_agg(jsonb_build_object('actor', a.id, 'name', a.name, 'damage', part -> 'damage') order by o)
      from jsonb_array_elements(keep_rule_hit.people) with ordinality as t(part, o)
      join public.actors a on a.id = (part ->> 'actor')::uuid and a.campaign_id = keep_rule_hit.campaign),
    keep_rule_hit.condition
  returning * into kept;
  return kept;
end;
$$;
revoke execute on function private.keep_rule_hit(uuid, integer, uuid, text, text, jsonb, jsonb) from public, anon;
grant execute on function private.keep_rule_hit(uuid, integer, uuid, text, text, jsonb, jsonb) to authenticated, service_role;

-- 3. The command ----------------------------------------------------------------------------------------------------------

-- rule.hit: a rule of the place caught these people.
--   `place`      the place the group is at (places.id)
--   `entry_id`   the pack's location that has the rule: this place's own, or one it sits in; `rule_id`: the rule's id in it
--   `people`     a list of one or more, each {actor, damage}: a whole number, 0 too
--   `condition`  null, or one of the campaign's conditions for everyone in the list: {id, seconds?, unit?, hidden?}
-- With no damage and no condition it only records. Words for the log, and who may read them, are never the device's to say.
-- A repeat of the request changes nothing and answers the same row; two at once wait for each other. Security invoker, as
-- public.end_night: each built function checks what it checks today.
create function public.hit_by_rule(campaign uuid, party_group integer, place uuid, entry_id text, rule_id text, people jsonb, condition jsonb default null)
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
      'id', status -> 'conditionId', 'name', status -> 'name', 'seconds', status -> 'seconds', 'unit', status -> 'unit',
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
