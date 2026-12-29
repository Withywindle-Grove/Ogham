-- The Log names the way a spell was cast (ticket #2386, under #2369). A spell whose way is chosen at the cast spends the
-- spell's own casting, so the cast's line did not say that the reversed way was cast, and the Log named the wrong one.
--   1. public.cast_spell takes one more argument, `reversed_at_cast`, last and false by default, so a call of today works
--      as before. A cast (never a give-back) with it writes the mark "way:reversed" in the reason of its own Log line,
--      the character_play one, through grimoire.event_reason as the purse functions do. The lines of the light and of the
--      statuses keep no mark. The mark holds no name: the reader's device takes the name from the pack it may read, so
--      a reader without the spell still reads only its level. Who reads the line is unchanged (private.log_audience).
--   2. A spell memorised its reversed way (`reversed`) gets no mark, whatever the call says: its key's "~" says it.
-- Lines written before stay as they are: the way of those casts was never kept.
-- The 19-argument function is dropped first (a function, not data) so that the two can't be confused; the rights of the
-- new one are the same.
-- builds on: public.cast_spell from 20261228000020_mgt3_1002_cast_statuses.sql
-- LOCK ORDER: unchanged. Changes no table and writes no row.
-- Tests: supabase/tests/magic-2386-log-cast-way.test.ts, src/testing/scenarios/castStatuses.scenario.ts.

drop function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean, uuid[], text, bigint, text, boolean, jsonb, boolean, boolean, text);

-- As in 20261228000020_mgt3_1002_cast_statuses.sql, plus `reversed_at_cast`: the way chosen at the cast, for its Log line.
create function public.cast_spell(
  actor uuid,
  spell text,
  spell_level integer,
  change integer,
  uses_per_day integer default null,
  light_type text default null,
  light_name text default null,
  burn_seconds bigint default null,
  warn_seconds bigint default null,
  reversed boolean default false,
  targets uuid[] default null,
  condition_id text default null,
  timer_seconds bigint default null,
  timer_unit text default null,
  until_rest boolean default false,
  length_figures jsonb default null,
  cumulative boolean default null,
  concentration boolean default null,
  spell_name text default null,
  reversed_at_cast boolean default false
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid;
  has_row boolean;
  ready jsonb;
  spent jsonb;
  cast_key text;
  times integer;
  at_will boolean := false;
  was integer;
  now_cast integer;
  light public.character_lights;
  kept bigint;
  snapshot jsonb;
  given public.character_lights;
  own_request text;
  own_type text;
  own_reason text;
  power record;
  campaign_of uuid;
  people uuid[] := array(select distinct t.id from unnest(cast_spell.targets) t(id) where t.id is not null);
  condition text := private.stock_trim(cast_spell.condition_id);
  figures jsonb := case when cast_spell.length_figures <> '{}'::jsonb then cast_spell.length_figures end;
  keys text[];
  ring_name text;
begin
  if spell is null or char_length(spell) not between 1 and 200 then
    raise exception 'Which spell?';
  end if;
  if spell_level is null or spell_level not between 0 and 99 then
    raise exception 'Which spell level?';
  end if;
  if cast_spell.reversed is null then
    raise exception 'Which way is the spell cast?';
  end if;
  if change is null or change not in (-1, 1) then
    raise exception 'A spell is cast, or given back, one at a time.';
  end if;
  if uses_per_day is not null and uses_per_day not between 1 and 99 then
    raise exception 'Uses a day must be a whole number from 1 to 99.';
  end if;
  if light_type is not null and (
    length(trim(light_type)) not between 1 and 200 or light_name is null or length(trim(light_name)) not between 1 and 200
  ) then
    raise exception 'Which light?';
  end if;
  if (cast_spell.burn_seconds is not null and cast_spell.burn_seconds < 1) or (cast_spell.warn_seconds is not null and cast_spell.warn_seconds < 0) then
    raise exception 'A light burns for a whole amount of time above 0.';
  end if;
  if cardinality(people) > 0 and change = -1 then
    raise exception 'Who a spell goes on is said when it is cast.';
  end if;
  if cardinality(people) > 50 then
    raise exception 'Who is it on?';
  end if;
  -- The length, in the shape public.add_status takes.
  if cast_spell.timer_seconds is not null and (cast_spell.timer_seconds < 1 or cast_spell.timer_seconds > 3153600000) then
    raise exception 'A timer runs for a whole amount of time above 0.';
  end if;
  if char_length(private.stock_trim(cast_spell.timer_unit)) > 40 then
    raise exception 'A timer''s unit is a word of up to 40 characters.';
  end if;
  if cast_spell.length_figures is not null and (
    jsonb_typeof(cast_spell.length_figures) <> 'object'
    or exists (
      select 1 from jsonb_each(case when jsonb_typeof(cast_spell.length_figures) = 'object' then cast_spell.length_figures else '{}'::jsonb end) f
      where f.key not in ('level', 'spellLevel', 'roll')
        or case
          when jsonb_typeof(f.value) = 'number' then (f.value)::numeric <> trunc((f.value)::numeric) or (f.value)::numeric not between 1 and 9999
          else true
        end
    )
  ) then
    raise exception 'The length''s figures are whole numbers from 1 to 9999.';
  end if;
  if figures is not null and cast_spell.timer_seconds is null then
    raise exception 'Only a timed status keeps the figures of its length.';
  end if;
  select a.campaign_id into campaign from public.actors a where a.id = actor;
  if campaign is null or not private.may_play(campaign, actor) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  campaign_of := campaign;
  -- A repeat of this call changes nothing and gives back the castings as they are.
  if cardinality(private.request_targets('character_play')) > 0 or cardinality(private.request_targets('character_statuses')) > 0 then
    select p.spells_cast into spent from public.character_play p where p.actor_id = actor;
    return spent;
  end if;
  if change = 1 then
    keys := private.caster_keys(actor);
    if coalesce(private.spell_says(campaign, spell, keys, 'concentration', cast_spell.concentration), false)
      or exists (
        select 1 from private.entry_forms(campaign, 'spell', spell, array['duration']) f
        where private.for_class_keys(f.value, keys) = '"concentration"'::jsonb and (f.plain or cast_spell.concentration)
      ) then
      -- The ring is named after the spell: the device's name only where it is the reversed way's own.
      select left(coalesce(
        (select n.name from (
          select private.for_class_keys(f.value, keys) #>> '{}' as name from private.entry_forms(campaign, 'spell', spell, array['reversedName']) f
          union all
          select private.for_class_keys(f.value, keys) #>> '{}' from private.entry_forms(campaign, 'spell', spell, array['reversed', 'name']) f
        ) n where trim(n.name) = trim(cast_spell.spell_name) limit 1),
        nullif(trim(private.entry_of_ref(campaign, 'spell', spell) ->> 'name'), ''),
        spell), 80) into ring_name;
    end if;
    -- The lock order: the people first, by id. A cast that puts nothing on anyone locks as before.
    if cardinality(people) > 0 or ring_name is not null then
      perform private.hold_people(private.cast_people(actor, people, ring_name is not null));
    end if;
  elsif exists (
    -- The newest cast of this spell that still stands put a status on someone that is still on.
    select 1 from (
      select e.request_id, e.actor_user_id from public.events e
      where e.campaign_id = campaign_of and e.target_table = 'character_play' and e.target_id = actor
        and e.type = 'character.castSpell' and e.request_id is not null and not private.event_undone(e.id)
        and coalesce((e.after -> 'spells_cast' ->> ((case when cast_spell.reversed then '~' else '' end) || spell_level || ':' || spell))::integer, 0)
          > coalesce((e.before -> 'spells_cast' ->> ((case when cast_spell.reversed then '~' else '' end) || spell_level || ':' || spell))::integer, 0)
      order by e.seq desc limit 1
    ) c
    join public.events x on x.request_id = c.request_id and x.actor_user_id is not distinct from c.actor_user_id
      and x.target_table = 'character_statuses' and x.type = 'character.castSpell'
    join public.character_statuses s on s.id = x.target_id and s.ended_at is null and not s.undone
  ) then
    raise exception 'That spell put a status on someone. Take the cast back in the Log.';
  end if;
  select true, p.prepared, p.spells_cast into has_row, ready, spent from public.character_play p where p.actor_id = actor for update;
  -- The reversed way's castings are kept apart, under "~<level>:<spell>" (MP-1, ruling of 17 Dec 2026).
  cast_key := case when cast_spell.reversed then '~' else '' end || spell_level::text || ':' || spell;
  select count(*) into times from jsonb_array_elements(coalesce(ready, '[]'::jsonb)) r
    where r ->> 'spell' = spell and r -> 'level' = to_jsonb(spell_level)
      and coalesce(r -> 'reversed' = 'true'::jsonb, false) = cast_spell.reversed;
  -- Not ready, at level 0, and in the book: an always-ready cantrip (SB-1).
  if times = 0 and spell_level = 0 and not cast_spell.reversed and exists (
    select 1 from public.actors a where a.id = actor and jsonb_typeof(a.spell_book) = 'array' and a.spell_book ? spell
  ) then
    at_will := true;
    times := coalesce(uses_per_day, 999);
  end if;
  -- Not ready, above level 0: a power picked from a list, up to the limit its pack gives (MGT3). The device's is not read.
  if times = 0 and spell_level > 0 and not cast_spell.reversed then
    select * into power from private.power_of(actor, spell, spell_level);
    if power.is_power then
      at_will := true;
      uses_per_day := power.per_day;
      times := coalesce(power.per_day, 999);
    end if;
  end if;
  if uses_per_day is not null and spell_level <> 0 and not at_will then
    raise exception 'Only a level 0 spell has uses a day.';
  end if;
  if times = 0 then
    raise exception 'That spell isn''t ready.';
  end if;
  -- A count left over from a ready list (or a limit) that has since shrunk counts as all of them spent.
  was := least(coalesce((spent ->> cast_key)::integer, 0), times);
  now_cast := was + change;
  -- At will with no uses a day: never refused for a count.
  if at_will and uses_per_day is null then
    now_cast := least(now_cast, 999);
  end if;
  if now_cast > times then
    raise exception 'Every casting of that spell is spent.';
  end if;
  if now_cast < 0 then
    raise exception 'That spell hasn''t been cast.';
  end if;
  -- No play row yet (an always-ready caster who never prepared): made empty, apart from the cast, on a line of its own
  -- (a request of the database's own, no command's name), so the cast's own lines are changes only and its Undo from
  -- the log puts them back (fix 1). The settings are put back as they were before the cast is written.
  if has_row is null then
    own_request := coalesce(current_setting('grimoire.request_id', true), '');
    own_type := coalesce(current_setting('grimoire.event_type', true), '');
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
    perform set_config('grimoire.event_type', 'character_play.insert', true);
    insert into public.character_play (actor_id, campaign_id) values (actor, campaign) on conflict (actor_id) do nothing;
    perform set_config('grimoire.request_id', own_request, true);
    perform set_config('grimoire.event_type', own_type, true);
  end if;
  -- The way chosen at the cast, in this one line's reason (#2386); the setting is put back before the light is written.
  own_reason := coalesce(current_setting('grimoire.event_reason', true), '');
  if change = 1 and cast_spell.reversed_at_cast and not cast_spell.reversed then
    perform set_config('grimoire.event_reason', 'way:reversed', true);
  end if;
  update public.character_play p
    set spells_cast = case when now_cast = 0 then p.spells_cast - cast_key else jsonb_set(p.spells_cast, array[cast_key], to_jsonb(now_cast)) end
    where p.actor_id = actor
    returning p.spells_cast into spent;
  perform set_config('grimoire.event_reason', own_reason, true);

  -- The light (MG6). A cast with a light lights the caster's light from the spell.
  if change = 1 and light_type is not null then
    light := private.light_of(actor);
    select * into light from public.character_lights l where l.id = light.id for update;
    -- The light lit before keeps its time: what it had left when lit, else the time a put-out light kept.
    kept := case
      when light.lit_at is not null then
        case when light.burn_seconds is null then null
          else greatest(1, light.lit_at + light.burn_seconds - private.clock_now(light.campaign_id)) end
      else light.left_seconds end;
    if light.line_id is not null and kept is not null then
      update public.inventory_lines l set fuel_left_seconds = kept
      where l.id = light.line_id and l.fuel_left_seconds is distinct from kept;
    end if;
    -- The light as it was, for the cast's Undo: one cast back, and the one before it (no deeper).
    snapshot := to_jsonb(light) - array['id', 'actor_id', 'campaign_id', 'version', 'created_at', 'updated_at', 'before_cast'];
    snapshot := snapshot || jsonb_build_object('kept', kept, 'before_cast', light.before_cast - 'before_cast');
    update public.character_lights l
    set line_id = null, spell_id = spell, type_id = trim(light_type), name = trim(light_name),
      lit_at = private.clock_now(l.campaign_id), burn_seconds = cast_spell.burn_seconds, full_seconds = cast_spell.burn_seconds,
      warn_seconds = cast_spell.warn_seconds, left_seconds = null, consumed = false, fuel_item = null, keep_lit = false,
      out_at = null, before_cast = snapshot
    where l.id = light.id;
  end if;

  -- Its Undo: while the light is still that spell's, the light before it comes back (if still carried, fix 7).
  if change = -1 then
    select * into light from public.character_lights l where l.actor_id = actor for update;
    if light.id is not null and light.spell_id = spell and light.line_id is null and light.before_cast is not null then
      given := private.light_given_back(light, light.before_cast);
      update public.character_lights l
      set line_id = given.line_id, spell_id = given.spell_id, type_id = given.type_id, name = given.name,
        lit_at = given.lit_at, burn_seconds = given.burn_seconds, full_seconds = given.full_seconds,
        warn_seconds = given.warn_seconds, left_seconds = given.left_seconds, consumed = given.consumed,
        fuel_item = given.fuel_item, keep_lit = given.keep_lit, out_at = given.out_at, before_cast = given.before_cast
      where l.id = light.id;
      -- The row holds the light's time again: its line keeps none. A light that did not come back leaves its line's
      -- kept time where the cast put it.
      if given.line_id is not null then
        update public.inventory_lines l set fuel_left_seconds = null
        where l.id = given.line_id and l.fuel_left_seconds is not null;
      end if;
    end if;
  end if;
  -- The statuses, last: nothing above waits for a lock on them.
  if change = 1 and (cardinality(people) > 0 or ring_name is not null) then
    perform private.cast_statuses(campaign, actor, spell, keys, people, condition, ring_name,
      jsonb_build_object('seconds', cast_spell.timer_seconds,
        'unit', case when cast_spell.timer_seconds is not null then nullif(private.stock_trim(cast_spell.timer_unit), '') end,
        'figures', figures, 'untilRest', coalesce(cast_spell.until_rest, false)),
      private.spell_says(campaign, spell, keys, 'cumulative', cast_spell.cumulative));
  end if;
  return spent;
end;
$$;

revoke execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean, uuid[], text, bigint, text, boolean, jsonb, boolean, boolean, text, boolean) from public, anon;
grant execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean, uuid[], text, bigint, text, boolean, jsonb, boolean, boolean, text, boolean) to authenticated, service_role;
