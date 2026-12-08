-- The magic loop, MG6 (#668): a cast that starts a light (docs/specs/magic-loop.md, Implementation Decisions, "A cast
-- that starts a light"; Sitting B, SB-2, SB-8, SB-9; 11 G-113).
--   A character has one light row (character_lights), and light_light lights only from an item line. Now a cast of a
--   spell whose pack entry names a light type lights the caster's light, with no item line: the app works out the
--   light type and the length from the pack (it cannot be read here) and passes them with the cast (light_type,
--   light_name, burn_seconds, warn_seconds; null burn_seconds: it burns until put out).
--   1. character_lights gains spell_id (the spell whose cast lit it; null for an item's light) and before_cast (the
--      light as it was before the cast, so the cast's Undo can give it back; at most two casts deep). Both nullable,
--      no default: no row is rewritten.
--   2. cast_spell (MG3's, 20261205120000_magic_loop_cantrip_cast.sql, its only newer definition) gains the four light
--      arguments, each defaulting to null, so a call without them reads as before:
--      * a cast (+1) with a light: the light lit before (a torch, a lantern), lit or put out, is put out with its time
--        kept on its item line (fuel_left_seconds; a torch's too, here), and the caster's light is the spell's, lit at
--        the clock's time: no line, never used up, no fuel, Keep lit off;
--      * its Undo (-1) while the light is still that spell's (no line): the light as it was comes back, relit from now
--        with the time it had left at the cast when it was lit, and its line's kept time is cleared (the row holds it);
--      * a cast with no light arguments (any other spell, or a reversed form: the app passes none) leaves the light as
--        it is.
--   3. light_light (newest in 20261030230000_m5_party_groups.sql): a light lit again from a line burns on from the
--      time kept on that line, a torch's as a holder's (before, only a holder's; only a cast keeps a torch's time), and
--      lighting from an item clears the spell's marks.
-- The light changes are in the cast's own request, so they are logged under the cast's command (character.castSpell,
-- character.uncastSpell: their logged_commands rows are there; no new command) and undone with it from the log too.
-- private.burn_lights needs no change: a light with no line is never used up and has no fuel, so it simply goes out
-- (out_at), and Keep lit cannot relight it (the database test checks it).
-- Add-only for data: two columns, two functions replaced. Drops, renames and deletes no data (the drop below is of the
-- five-argument cast_spell, made again with nine).

-- 1. The spell's marks on the light -----------------------------------------------------------------------------------

alter table public.character_lights
  add column spell_id text check (spell_id is null or length(trim(spell_id)) between 1 and 200),
  add column before_cast jsonb check (before_cast is null or jsonb_typeof(before_cast) = 'object');

-- 2. cast_spell with a light ------------------------------------------------------------------------------------------

drop function public.cast_spell(uuid, text, integer, integer, integer);

-- As in 20261205120000_magic_loop_cantrip_cast.sql, with the light added (the play row's write now goes on to the light
-- before returning).
create function public.cast_spell(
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
  back jsonb;
  back_lit boolean;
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
  if has_row is null then
    insert into public.character_play (actor_id, campaign_id, spells_cast)
    values (actor, campaign, jsonb_build_object(cast_key, now_cast))
    returning spells_cast into spent;
  else
    update public.character_play p
      set spells_cast = case when now_cast = 0 then p.spells_cast - cast_key else jsonb_set(p.spells_cast, array[cast_key], to_jsonb(now_cast)) end
      where p.actor_id = actor
      returning p.spells_cast into spent;
  end if;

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

  -- Its Undo: while the light is still that spell's, the light before it comes back as it was.
  if change = -1 then
    select * into light from public.character_lights l where l.actor_id = actor for update;
    if light.id is not null and light.spell_id = spell and light.line_id is null and light.before_cast is not null then
      back := light.before_cast;
      back_lit := back ->> 'lit_at' is not null;
      update public.character_lights l
      set line_id = (back ->> 'line_id')::uuid, spell_id = back ->> 'spell_id', type_id = back ->> 'type_id',
        name = coalesce(back ->> 'name', ''),
        lit_at = case when back_lit then private.clock_now(l.campaign_id) end,
        burn_seconds = case when back_lit then (back ->> 'kept')::bigint else (back ->> 'burn_seconds')::bigint end,
        full_seconds = (back ->> 'full_seconds')::bigint, warn_seconds = (back ->> 'warn_seconds')::bigint,
        left_seconds = case when back_lit then null else (back ->> 'left_seconds')::bigint end,
        consumed = coalesce((back ->> 'consumed')::boolean, false), fuel_item = back ->> 'fuel_item',
        keep_lit = coalesce((back ->> 'keep_lit')::boolean, false), out_at = (back ->> 'out_at')::bigint,
        before_cast = case when jsonb_typeof(back -> 'before_cast') = 'object' then back -> 'before_cast' end
      where l.id = light.id;
      -- The row holds the light's time again: its line keeps none.
      if back ->> 'line_id' is not null then
        update public.inventory_lines l set fuel_left_seconds = null
        where l.id = (back ->> 'line_id')::uuid and l.fuel_left_seconds is not null;
      end if;
    end if;
  end if;
  return spent;
end;
$$;
revoke execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint) from public, anon;
grant execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint) to authenticated, service_role;

-- 3. light_light: a torch's kept time; the spell's marks cleared --------------------------------------------------

-- As in 20261030230000_m5_party_groups.sql, plus: a light lit again from a line burns on from the time kept on that
-- line, whatever the light (a cast keeps a torch's time there, MG6); lighting from an item clears the spell's marks.
create or replace function public.light_light(
  actor uuid,
  line uuid,
  light_type text,
  light_name text,
  burn_seconds bigint,
  warn_seconds bigint,
  consumed boolean,
  fuel_item text,
  seen_version integer default null
) returns public.character_lights
language plpgsql security invoker set search_path = '' as $$
declare
  found public.character_lights := private.light_of(actor);
  carried public.inventory_lines;
  burn bigint := burn_seconds;
  kept bigint;
begin
  if private.repeated_request('character_lights', found.id) then
    return found;
  end if;
  if light_type is null or length(trim(light_type)) not between 1 and 200 or light_name is null or length(trim(light_name)) not between 1 and 200 then
    raise exception 'Which light?';
  end if;
  if (burn_seconds is not null and burn_seconds < 1) or (warn_seconds is not null and warn_seconds < 0) then
    raise exception 'A light burns for a whole amount of time above 0.';
  end if;
  select * into carried from public.inventory_lines l where l.id = line;
  if carried.id is null or carried.actor_id is distinct from actor or carried.approval <> 'approved' or carried.qty < 1 then
    raise exception 'That light isn''t in their pack any more.';
  end if;
  if found.lit_at is not null and found.line_id = line then
    raise exception 'That light is already lit.';
  end if;
  if carried.needs_fuel
    or (found.lit_at is null and found.out_at is not null and found.line_id = line and found.fuel_item is not null) then
    raise exception 'It burnt out. Refill it first.';
  end if;
  if found.line_id = line and found.type_id = trim(light_type) and found.left_seconds is not null then
    burn := found.left_seconds;
  elsif carried.fuel_left_seconds is not null then
    burn := carried.fuel_left_seconds;
  end if;
  -- The holder it replaces keeps the fuel left in it (a torch's leftover time is dropped).
  if found.line_id is not null and found.line_id <> line and found.fuel_item is not null and not found.consumed then
    kept := case
      when found.lit_at is not null and found.burn_seconds is not null
        then greatest(1, found.lit_at + found.burn_seconds - private.clock_now(found.campaign_id))
      else found.left_seconds end;
    if kept is not null then
      update public.inventory_lines l set fuel_left_seconds = kept
      where l.id = found.line_id and l.fuel_left_seconds is distinct from kept;
    end if;
  end if;
  if carried.fuel_left_seconds is not null then
    update public.inventory_lines l set fuel_left_seconds = null where l.id = line;
  end if;
  update public.character_lights l
  set line_id = line, type_id = trim(light_type), name = trim(light_name), lit_at = private.clock_now(l.campaign_id),
    burn_seconds = burn, full_seconds = light_light.burn_seconds, warn_seconds = light_light.warn_seconds,
    left_seconds = null, consumed = coalesce(light_light.consumed, false),
    fuel_item = nullif(trim(coalesce(light_light.fuel_item, '')), ''), out_at = null,
    keep_lit = case when l.type_id is distinct from trim(light_type) then false else l.keep_lit end,
    spell_id = null, before_cast = null,
    version = coalesce(seen_version, l.version)
  where l.id = found.id
  returning * into found;
  if found.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return found;
end;
$$;
