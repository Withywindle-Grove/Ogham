-- The magic loop's review fixes 1, 7 and 8 (PR #670's local review; docs/specs/magic-loop.md, "A cast that starts a
-- light"; hard rules 4 and 10).
--   1. The log's Undo of the first cast of an always-ready glimmer was refused ("Making or deleting things can't be
--      undone."): that cast made the character's play row, and the making was one of the cast's own lines. Now a
--      character with no play row gets one apart from the cast: made empty, on a line of its own under a request of
--      the database's own (grimoire.request_id, as the coin Undo files its lines) with no command's name
--      (character_play.insert, the Verbose log). The cast then only ever changes the row, so its Undo, from the toast
--      or the log, puts it back. No stored row is touched: a character with no row still gets one at its first cast.
--   7. The cast's Undo gave back the light it put out without asking whether the character still carries its line.
--      Now it gives it back only while light_light's carried checks pass (the character's line, approved, at least
--      one left); otherwise the spell's light goes out and the character is left unlit (the row as it is made), and
--      the line keeps the time the cast kept on it.
--   8. The toast's Undo relit the light put out from now with the time it had left at the cast; the log's Undo put
--      back the old lit_at, so the time the spell burned was taken off it too. The toast's is the one meant (the
--      spell's burn stays off the torch): the log's Undo now does the same, through a trigger on character_lights
--      that acts only while an Undo writes (grimoire.reverting) and only when a spell's light goes back past its cast.
--      private.undo_body, private.undo_put_back, public.undo_request and private.log_change are unchanged.
-- Both Undos share one function (private.light_given_back) for what comes back.
-- Replaces public.cast_spell (newest in 20261206120000_magic_loop_cast_light.sql; the same nine arguments, so no
-- drop and no grant change). Adds two private functions and a trigger. Drops, renames and deletes no data.

-- 1. What a cast's Undo gives back ------------------------------------------------------------------------------------

-- Whether this line is still the character's to light from: light_light's carried checks.
create function private.carries_light_line(actor uuid, line uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.inventory_lines l
    where l.id = line and l.actor_id = actor and l.approval = 'approved' and l.qty >= 1
  );
$$;
revoke execute on function private.carries_light_line(uuid, uuid) from public, anon;
grant execute on function private.carries_light_line(uuid, uuid) to authenticated, service_role;

-- The light row as a cast's Undo leaves it: `light` is the row being written (its id, actor, version kept), `back` the
-- light before the cast (its before_cast). A lit light comes back relit from now with the time it had left at the
-- cast (`kept`); a put-out one as it was. A light whose line is no longer the character's does not come back: the
-- row is left unlit, as it is made.
create function private.light_given_back(light public.character_lights, back jsonb) returns public.character_lights
language plpgsql stable security invoker set search_path = '' as $$
declare
  back_line uuid := (back ->> 'line_id')::uuid;
  back_lit boolean := back ->> 'lit_at' is not null;
begin
  if back_line is not null and not private.carries_light_line(light.actor_id, back_line) then
    light.line_id := null;
    light.spell_id := null;
    light.type_id := null;
    light.name := '';
    light.lit_at := null;
    light.burn_seconds := null;
    light.full_seconds := null;
    light.warn_seconds := null;
    light.left_seconds := null;
    light.consumed := false;
    light.fuel_item := null;
    light.keep_lit := false;
    light.out_at := null;
    light.before_cast := null;
    return light;
  end if;
  light.line_id := back_line;
  light.spell_id := back ->> 'spell_id';
  light.type_id := back ->> 'type_id';
  light.name := coalesce(back ->> 'name', '');
  light.lit_at := case when back_lit then private.clock_now(light.campaign_id) end;
  light.burn_seconds := case when back_lit then (back ->> 'kept')::bigint else (back ->> 'burn_seconds')::bigint end;
  light.full_seconds := (back ->> 'full_seconds')::bigint;
  light.warn_seconds := (back ->> 'warn_seconds')::bigint;
  light.left_seconds := case when back_lit then null else (back ->> 'left_seconds')::bigint end;
  light.consumed := coalesce((back ->> 'consumed')::boolean, false);
  light.fuel_item := back ->> 'fuel_item';
  light.keep_lit := coalesce((back ->> 'keep_lit')::boolean, false);
  light.out_at := (back ->> 'out_at')::bigint;
  light.before_cast := case when jsonb_typeof(back -> 'before_cast') = 'object' then back -> 'before_cast' end;
  return light;
end;
$$;
revoke execute on function private.light_given_back(public.character_lights, jsonb) from public, anon;
grant execute on function private.light_given_back(public.character_lights, jsonb) to authenticated, service_role;

-- 2. cast_spell -------------------------------------------------------------------------------------------------------

-- As in 20261206120000_magic_loop_cast_light.sql, plus: the play row made apart from the cast (1), and the Undo's light
-- through private.light_given_back (7), its line's kept time cleared only when the light came back.
create or replace function public.cast_spell(
  actor uuid,
  spell text,
  spell_level integer,
  change integer,
  uses_per_day integer default null,
  light_type text default null,
  light_name text default null,
  burn_seconds bigint default null,
  warn_seconds bigint default null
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
  select true, p.prepared, p.spells_cast into has_row, ready, spent from public.character_play p where p.actor_id = actor for update;
  cast_key := spell_level::text || ':' || spell;
  select count(*) into times from jsonb_array_elements(coalesce(ready, '[]'::jsonb)) r
    where r ->> 'spell' = spell and r -> 'level' = to_jsonb(spell_level);
  -- Not ready, at level 0, and in the book: an always-ready cantrip (SB-1).
  if times = 0 and spell_level = 0 and exists (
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

-- 3. The log's Undo gives the light back as the toast's does (fix 8) ---------------------------------------------------

-- While an Undo writes (grimoire.reverting, set by private.undo_put_back for each line it puts back), a spell's light
-- going back past its cast (before_cast changing from the cast's snapshot) is written as the cast's own Undo writes
-- it, so both Undos give the same light, with the same time. Inert for every other write: an Undo of a douse, of Keep
-- lit or of a time move leaves before_cast as it is; light_light clears the spell's marks.
create function private.light_given_back_on_undo() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if nullif(current_setting('grimoire.reverting', true), '') is not null
    and old.spell_id is not null and old.line_id is null and old.before_cast is not null
    and new.before_cast is distinct from old.before_cast then
    return private.light_given_back(new, old.before_cast);
  end if;
  return new;
end;
$$;
revoke execute on function private.light_given_back_on_undo() from public, anon, authenticated;
create trigger light_given_back_on_undo before update on public.character_lights
  for each row execute function private.light_given_back_on_undo();
