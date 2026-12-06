-- The magic loop, MG3 (#667): Cast on an always-ready cantrip (docs/specs/magic-loop.md, Implementation Decisions,
-- "Casting an always-ready glimmer"; Sitting B, SB-1, SB-4, SB-5, SB-7; ruling mg-10 in
-- docs/design/rulings/magic-loop-a-2026-12-05.md).
--   cast_spell refused a spell not in the ready list (prepared) at that level, and an always-ready cantrip is never in
--   it: the pack says it is cast at will. Now a level-0 spell in the character's spell book that is not ready is cast
--   as an always-ready cantrip:
--   * with uses a day (`known.usesPerDay` in the pack), counted in spells_cast under "0:<spell>", as a ready spell is,
--     up to that many; the app passes the limit (uses_per_day) because the database cannot read the pack (SB-5). It is
--     taken only at level 0, a whole number from 1 to 99 (the app's spell-level limit); anything else is refused;
--   * with none, at will: never refused for a count, but still counted, up to 999 (the column's limit), because the
--     log is written by the row's change (private.log_change logs nothing for a change that changes nothing); the app
--     shows no count for it. The rest clears the count with the spells' casts (afterRest's set_spells; SB-4).
--   A spell in the ready list at level 0 (a prepared cantrip) is cast as before, against the ready list (SB-7).
--   A character with no play row yet gets one with the cast (an always-ready caster may never have prepared).
-- The four-argument cast_spell is dropped and the five-argument one made in its place, its fifth argument defaulting
-- to null, so a call without it reads as before (two functions side by side would make the call ambiguous). Runs as
-- the caller, as before, so the character_play rules still apply and the cast is logged under the caller's command
-- (character.castSpell, character.uncastSpell: their logged_commands rows are already there). No access rule changes.
-- Add-only for data: replaces one function. Drops, renames and deletes no data.

drop function public.cast_spell(uuid, text, integer, integer);

-- As in 20261113140000_dec_8a_magic_state.sql (its only definition until now), with the always-ready path added.
create function public.cast_spell(actor uuid, spell text, spell_level integer, change integer, uses_per_day integer default null) returns jsonb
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
    return spent;
  end if;
  update public.character_play p
    set spells_cast = case when now_cast = 0 then p.spells_cast - cast_key else jsonb_set(p.spells_cast, array[cast_key], to_jsonb(now_cast)) end
    where p.actor_id = actor
    returning p.spells_cast into spent;
  return spent;
end;
$$;
revoke execute on function public.cast_spell(uuid, text, integer, integer, integer) from public, anon;
grant execute on function public.cast_spell(uuid, text, integer, integer, integer) to authenticated, service_role;
