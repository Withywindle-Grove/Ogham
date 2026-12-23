-- Issue #2030: giving XP and casting a spell apply once when their request arrives twice. Both now use the shared look
-- (private.request_targets), which takes the lock on the request first (…_db_1092_hold_request.sql).
-- public.give_xp had a look of its own, with no lock; public.cast_spell had none, so a second copy counted a second
-- casting. A repeat of a gift answers as the first copy did; a repeat of a cast answers with the castings as they are.
-- builds on: public.give_xp from 20261211050000_lu2_824_party_xp.sql
-- builds on: public.cast_spell from 20261217060000_mp1_989_patron_standing.sql
-- Each word for word but for its look; the same signatures and grants. Drops, renames and deletes nothing; changes no
-- row and no access rule.
-- Tests: supabase/tests/db-2030-xp-and-spells-once.test.ts.

create or replace function public.give_xp(campaign uuid, gives jsonb)
returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  give jsonb;
  actor uuid;
  raised uuid[] := '{}';
begin
  if (select auth.uid()) is null or not private.is_gm(give_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if give_xp.gives is null or jsonb_typeof(give_xp.gives) <> 'array' or jsonb_array_length(give_xp.gives) = 0 then
    raise exception 'Choose who gets the XP.';
  end if;
  -- A repeat of this call changes nothing and answers as the first copy did: with every character it names.
  if cardinality(private.request_targets('actors')) > 0 then
    select array_agg((e.value ->> 'actor')::uuid order by e.ordinality) into raised
    from jsonb_array_elements(give_xp.gives) with ordinality e;
    return raised;
  end if;
  for give in select value from jsonb_array_elements(give_xp.gives) loop
    if jsonb_typeof(give) <> 'object' or coalesce(give ->> 'actor', '') !~ '^[0-9a-fA-F-]{36}$' then
      raise exception 'Each give names a character.';
    end if;
    actor := (give ->> 'actor')::uuid;
    perform private.add_class_xp(give_xp.campaign, actor, coalesce(give -> 'gains', '[]'::jsonb));
    raised := raised || actor;
  end loop;
  return raised;
end;
$$;

create or replace function public.cast_spell(
  actor uuid,
  spell text,
  spell_level integer,
  change integer,
  uses_per_day integer default null,
  light_type text default null,
  light_name text default null,
  burn_seconds bigint default null,
  warn_seconds bigint default null,
  reversed boolean default false
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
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
  if uses_per_day is not null and spell_level <> 0 then
    raise exception 'Only a level 0 spell has uses a day.';
  end if;
  if light_type is not null and (
    length(trim(light_type)) not between 1 and 200 or light_name is null or length(trim(light_name)) not between 1 and 200
  ) then
    raise exception 'Which light?';
  end if;
  if (cast_spell.burn_seconds is not null and cast_spell.burn_seconds < 1) or (cast_spell.warn_seconds is not null and cast_spell.warn_seconds < 0) then
    raise exception 'A light burns for a whole amount of time above 0.';
  end if;
  select a.campaign_id into campaign from public.actors a where a.id = actor;
  if campaign is null or not private.may_play(campaign, actor) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- A repeat of this call changes nothing and gives back the castings as they are.
  if cardinality(private.request_targets('character_play')) > 0 then
    select p.spells_cast into spent from public.character_play p where p.actor_id = actor;
    return spent;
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
  update public.character_play p
    set spells_cast = case when now_cast = 0 then p.spells_cast - cast_key else jsonb_set(p.spells_cast, array[cast_key], to_jsonb(now_cast)) end
    where p.actor_id = actor
    returning p.spells_cast into spent;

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
  return spent;
end;
$$;
