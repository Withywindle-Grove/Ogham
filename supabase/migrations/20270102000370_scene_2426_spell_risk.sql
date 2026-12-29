-- A spell that may fail after a bad night, or after a watch (#2426; docs/specs/big-test-repairs.md, BT11).
--   * public.spell_risks, new: one row a character, with why its spells may fail: `badRest`, `watch` or null, and the
--     expedition it is for. The pack's words are not kept here: the player's page reads them from the pack.
--   * Who reads a row: the character's player and the GM, and its log lines too. No other player: it tells who slept badly
--     or stood watch (hard rule 5), so it is no column of character_play, which every member reads.
--   * It is read while its expedition is under way. The app has no nights outside one, so nothing would end it there.
--   * Only a night's morning writes it. Its line is night.slept, so one Undo of the night puts back what was there. The
--     empty row that a character's first risk needs says nothing, and has no line.
--
-- What it adds: the table public.spell_risks with its triggers, private.log_audience_spell_risks and
-- private.set_spell_risk, and a row in undoable_tables.
-- What it replaces, each only to add to it, with the same arguments, answers and grants (nothing is dropped, renamed or
-- deleted; no stored row changes): private.night_result_ok and public.end_night.
-- no-canary: spell_risks holds one of two fixed words, so no secret's mark can stand in it; the shared scenario
-- spellRisk.scenario.ts reads it, and its log lines, as another player and finds nothing.

create table public.spell_risks (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null unique references public.actors (id) on delete cascade,
  reason text check (reason in ('badRest', 'watch')),
  expedition_id uuid references public.expeditions (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index spell_risks_campaign on public.spell_risks (campaign_id);
create index spell_risks_expedition on public.spell_risks (expedition_id);
comment on table public.spell_risks is 'Why a character''s spells may fail until its next good night (#2426): after a bad night, or after a watch. The GM and the character''s player read it; no other player.';

alter table public.spell_risks enable row level security;
revoke all on public.spell_risks from anon, authenticated;
grant select on public.spell_risks to authenticated;
grant select, insert, update, delete on public.spell_risks to service_role;
create policy "spell risks: the GM and the character's player read" on public.spell_risks
  for select to authenticated using (
    (private.is_gm(campaign_id) or (private.is_member(campaign_id) and private.plays_character(actor_id)))
    and exists (select 1 from public.expeditions x where x.id = expedition_id and x.ended_at is null and not x.undone)
  );

create function private.log_audience_spell_risks(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_spell_books(old_row, new_row) a;
$$;
revoke execute on function private.log_audience_spell_risks(jsonb, jsonb) from public, anon, authenticated;

create trigger refuse_when_retired before insert or update or delete on public.spell_risks
  for each row execute function private.refuse_when_retired();
create trigger log_change after update on public.spell_risks
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.spell_risks
  deferrable initially deferred for each row execute function private.tick_campaign_row();
insert into public.undoable_tables (name) values ('spell_risks');

-- The GM's, as a part of a night's morning. `why` null: no risk any more.
create function private.set_spell_risk(campaign uuid, actor uuid, expedition uuid, why text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_gm(set_spell_risk.campaign)
    or not exists (select 1 from public.actors a where a.id = set_spell_risk.actor and a.campaign_id = set_spell_risk.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if why is not null then
    insert into public.spell_risks (campaign_id, actor_id) values (set_spell_risk.campaign, set_spell_risk.actor) on conflict (actor_id) do nothing;
  end if;
  update public.spell_risks r
  set reason = why, expedition_id = case when why is not null then set_spell_risk.expedition end, updated_at = now()
  where r.actor_id = set_spell_risk.actor and (r.reason is not null or why is not null);
end;
$$;
revoke execute on function private.set_spell_risk(uuid, uuid, uuid, text) from public, anon;
grant execute on function private.set_spell_risk(uuid, uuid, uuid, text) to authenticated, service_role;

-- As there, and: `spellRisk`, why this one's spells may fail until the next good night.
-- builds on: private.night_result_ok from 20270102000280_scene_2425_until_good_rest.sql
create or replace function private.night_result_ok(part jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(part) is distinct from 'object' then false else
    part - array['actor', 'well', 'spells', 'uses', 'heal', 'conditions', 'stays', 'bonusStays', 'spellRisk'] = '{}'::jsonb
    and coalesce(part ->> 'actor', '') ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    and jsonb_typeof(part -> 'well') is not distinct from 'boolean'
    and (not part ? 'spells' or case when jsonb_typeof(part -> 'spells') <> 'object' then false else
      (part -> 'spells') - array['ready', 'chosen'] = '{}'::jsonb
      and private.night_spells_ok(part #> '{spells,ready}')
      and (not (part -> 'spells') ? 'chosen' or private.night_spells_ok(part #> '{spells,chosen}')) end)
    and (not part ? 'uses' or case when jsonb_typeof(part -> 'uses') <> 'array' then false else
      jsonb_array_length(part -> 'uses') between 1 and 200 and not exists (
        select 1 from jsonb_array_elements(part -> 'uses') u where jsonb_typeof(u) <> 'string' or char_length(u #>> '{}') not between 1 and 200
      ) end)
    and (not part ? 'heal' or (
      part -> 'well' = 'true'::jsonb and jsonb_typeof(part -> 'heal') = 'number' and (part ->> 'heal') ~ '^[1-9][0-9]{0,3}$'
    ))
    -- What stays on is a question for a bad sleeper alone.
    and (not part ? 'stays' or case when part -> 'well' <> 'false'::jsonb or jsonb_typeof(part -> 'stays') <> 'array' then false else
      jsonb_array_length(part -> 'stays') between 1 and 200 and not exists (
        select 1 from jsonb_array_elements(part -> 'stays') s where jsonb_typeof(s) <> 'string' or (s #>> '{}') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      ) end)
    and (not part ? 'bonusStays' or (part -> 'well' = 'false'::jsonb and part -> 'bonusStays' = 'true'::jsonb))
    -- One who slept well has stood watch at most.
    and (not part ? 'spellRisk' or part -> 'spellRisk' = '"watch"'::jsonb or (part -> 'well' = 'false'::jsonb and part -> 'spellRisk' = '"badRest"'::jsonb))
    and (not part ? 'conditions' or case when jsonb_typeof(part -> 'conditions') <> 'array' then false else
      jsonb_array_length(part -> 'conditions') between 1 and 5 and not exists (
        select 1 from jsonb_array_elements(part -> 'conditions') c
        where case when jsonb_typeof(c) <> 'object' then true else
          c - array['name', 'conditionId', 'icon', 'stacks', 'levels', 'note'] <> '{}'::jsonb
          or jsonb_typeof(c -> 'name') is distinct from 'string'
          or coalesce(jsonb_typeof(c -> 'conditionId'), 'null') not in ('string', 'null') or char_length(c ->> 'conditionId') > 200
          or coalesce(jsonb_typeof(c -> 'icon'), 'null') not in ('string', 'null') or char_length(c ->> 'icon') > 40
          or coalesce(jsonb_typeof(c -> 'stacks'), 'boolean') <> 'boolean'
          or coalesce(jsonb_typeof(c -> 'levels'), 'null') not in ('array', 'null')
          or coalesce(jsonb_typeof(c -> 'note'), 'null') not in ('string', 'null') or char_length(c ->> 'note') > 2000 end
      ) end)
  end;
$$;
revoke execute on function private.night_result_ok(jsonb) from public, anon;
grant execute on function private.night_result_ok(jsonb) to authenticated, service_role;

-- As there, and: each result says whether that character's spells may fail (`spellRisk`).
-- builds on: public.end_night from 20270102000280_scene_2425_until_good_rest.sql
create or replace function public.end_night(campaign uuid, night uuid, seen_version integer, results jsonb, next_due jsonb default null, days jsonb default null)
returns public.campaign_clocks
language plpgsql security invoker set search_path = '' as $$
declare
  clock public.campaign_clocks;
  found public.group_nights;
  members uuid[];
  part jsonb;
  cond jsonb;
  who uuid;
  seen uuid[] := '{}';
  put_on uuid[];
  one uuid;
  uses text[];
  tired record;
begin
  if (select auth.uid()) is null or not private.is_gm(end_night.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.lock_nights(end_night.campaign);
  select * into clock from public.campaign_clocks c where c.campaign_id = end_night.campaign for update;
  -- Asked of the night, which every end closes: the clock may not have moved.
  if private.repeated_request('group_nights', end_night.night) then
    return clock;
  end if;
  if end_night.seen_version is distinct from clock.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  select * into found from public.group_nights n where n.id = end_night.night and n.campaign_id = end_night.campaign;
  if found.id is null or found.id is distinct from (private.standing_night(found.campaign_id, found.group_number)).id then
    raise exception 'That night is over.';
  end if;
  members := private.night_members(end_night.campaign, found.group_number);
  if jsonb_typeof(end_night.results) is distinct from 'array'
    or coalesce(jsonb_typeof(end_night.days), 'array') <> 'array'
    or (end_night.next_due is not null and (
      jsonb_typeof(end_night.next_due) <> 'object' or end_night.next_due - array['at', 'unit', 'number'] <> '{}'::jsonb
      or coalesce(end_night.next_due ->> 'at', '') !~ '^[0-9]{1,15}$' or coalesce(end_night.next_due ->> 'number', '') !~ '^[0-9]{1,9}$'
      or char_length(trim(coalesce(end_night.next_due ->> 'unit', ''))) not between 1 and 40
    )) then
    raise exception 'That night can''t be read.';
  end if;
  for part in select e from jsonb_array_elements(end_night.results) e loop
    if not private.night_result_ok(part) then
      raise exception 'That night can''t be read.';
    end if;
    who := (part ->> 'actor')::uuid;
    if who = any (seen) or not who = any (members) then
      raise exception 'Somebody in that night isn''t in the group. Look at the Scene and try again.';
    end if;
    seen := seen || who;
  end loop;

  if found.ends_at > clock.seconds then
    clock := public.advance_clock(end_night.campaign, found.ends_at - clock.seconds, end_night.seen_version, null, end_night.days);
  else
    perform private.start_travel_days(end_night.campaign, end_night.days);
  end if;

  perform set_config('grimoire.night_rest', 'on', true);
  perform private.apply_rest_flow(end_night.campaign, clock.seconds, jsonb_build_object(
    'actors', to_jsonb(members), 'nextDue', end_night.next_due,
    'stays', (select coalesce(jsonb_agg(s), '[]'::jsonb) from jsonb_array_elements(end_night.results) e, jsonb_array_elements(e -> 'stays') s),
    'bonusStays', (select coalesce(jsonb_agg(e -> 'actor'), '[]'::jsonb) from jsonb_array_elements(end_night.results) e where e ? 'bonusStays')
  ));
  perform set_config('grimoire.night_rest', '', true);

  perform set_config('grimoire.event_type', 'night.slept', true);
  for part in select e from jsonb_array_elements(end_night.results) e order by e ->> 'actor' loop
    who := (part ->> 'actor')::uuid;
    if part ? 'spells' then
      -- No play row yet: made empty on a line of its own (a request of the database's own, no command's name), so the
      -- night's lines are changes only and its Undo puts them back (as public.cast_spell does). That line, too, is its
      -- player's and the GM's (private.log_audience reads grimoire.night_rest).
      if not exists (select 1 from public.character_play p where p.actor_id = who) then
        perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
        perform set_config('grimoire.event_type', 'character_play.insert', true);
        perform set_config('grimoire.night_rest', 'on', true);
        insert into public.character_play (actor_id, campaign_id) values (who, end_night.campaign) on conflict (actor_id) do nothing;
        perform set_config('grimoire.night_rest', '', true);
        perform set_config('grimoire.event_type', 'night.slept', true);
        perform set_config('grimoire.request_id', '', true);
      end if;
      perform public.set_spells(who, part #> '{spells,ready}', part #> '{spells,chosen}', '{}'::jsonb);
    end if;
    if part ? 'uses' then
      select array_agg(u.value) into uses from jsonb_array_elements_text(part -> 'uses') u;
      update public.character_play p set uses_spent = p.uses_spent - uses where p.actor_id = who and p.uses_spent ?| uses;
    end if;
    if part ? 'heal' then
      -- The one rule of healing (splitHpChange, src/modules/characters/hp.ts): with no most, the whole amount.
      update public.actors a set hp_current = least(a.hp_current + (part ->> 'heal')::integer, coalesce(a.hp_max, a.hp_current + (part ->> 'heal')::integer))
      where a.id = who and a.hp_current is not null and (a.hp_max is null or a.hp_current < a.hp_max);
    end if;
    put_on := '{}';
    if (part ->> 'well')::boolean then
      -- What bad nights put on, where the pack says that a good night ends it. The GM's own marks on the same status stay.
      for tired in
        select s.id, s.stacking, s.stacks, s.level, private.night_marks(s.id) as marks,
          case when s.stacking then s.stacks when s.levels is not null then coalesce(s.level, 0) + 1 else 1 end as held
        from public.character_statuses s
        left join public.status_hidden_parts h on h.id = s.id
        where s.actor_id = who and s.campaign_id = end_night.campaign and s.ended_at is null and not s.undone
          and private.condition_whole_in(end_night.campaign, coalesce(s.condition_id, h.condition_id)) -> 'untilGoodRest' = 'true'::jsonb
        order by s.id
      loop
        continue when tired.marks = 0;
        if tired.held <= tired.marks then
          update public.character_statuses s set ended_at = clock.seconds, end_reason = 'rested' where s.id = tired.id;
        elsif tired.stacking then
          update public.character_statuses s set stacks = tired.held - tired.marks where s.id = tired.id;
        else
          update public.character_statuses s set level = tired.held - tired.marks - 1 where s.id = tired.id;
        end if;
        put_on := put_on || tired.id;
      end loop;
    end if;
    for cond in select c from jsonb_array_elements(coalesce(part -> 'conditions', '[]'::jsonb)) c loop
      select s.id into one from public.add_status(
        end_night.campaign, array[who], cond ->> 'name', cond ->> 'conditionId', cond ->> 'icon',
        coalesce((cond ->> 'stacks')::boolean, false),
        case when jsonb_typeof(cond -> 'levels') = 'array' then cond -> 'levels' end,
        null, null, false, cond ->> 'note', case when nullif(trim(coalesce(cond ->> 'conditionId', '')), '') is null then 'typed' else 'condition' end
      ) s;
      -- One status put on twice in one night would be two changes of it, which no Undo can put back.
      if one = any (put_on) then
        raise exception 'That night can''t be read.';
      end if;
      put_on := put_on || one;
    end loop;
    -- A good night with no watch takes the risk away. A bad night that the pack gives none for leaves it as it was.
    if part ? 'spellRisk' or (part ->> 'well')::boolean then
      perform private.set_spell_risk(end_night.campaign, who, found.expedition_id, part ->> 'spellRisk');
    end if;
  end loop;
  perform set_config('grimoire.event_type', '', true);

  perform private.change_night(end_night.campaign, found.id, false, 'morning');
  return clock;
end;
$$;
revoke execute on function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.end_night(uuid, uuid, integer, jsonb, jsonb, jsonb) to authenticated, service_role;
