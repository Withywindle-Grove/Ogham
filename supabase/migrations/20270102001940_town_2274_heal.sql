-- Healing at dawn in a town, and Prepare spells after a night there (#2274; docs/specs/town.md, TWN11; twn-38, twn-51,
-- twn-63, twn-72; L8, L9, L15). Data and logic only: the waking tile comes in a thread of its own.
--   1. private.dice_range: the least and the most that dice as a pack writes them can give.
--   2. town_rest_gains.prepared: a night of a character is open for Prepare spells until it is prepared. A row's two rights
--      are used apart: `used` (it healed) and `prepared`.
--   3. private.town_heals: what is open to heal. A night heals the wounds it was slept with: once the character was at full hit
--      points, what earlier nights gave heals nothing more. So thirty nights slept in health are no store of healing.
--   4. public.town_waking (the read), public.heal_in_town and public.prepare_in_town (the character's player, or the GM). The
--      numbers are those of the row, as the packs had them at that dawn. The app sends rolls, never a sum.
--   5. The clock back. Its Undo is refused while a night that it takes back healed or was prepared. "Set the time" always goes
--      through, and leaves the hit points and the spells.
--   6. The log. A healing's line on the character's row, and that of its Undo, is the character's player's and the GM's
--      (private.log_audience_actors). Every other line of a character's row has the readers it had.
-- builds on (calls, replaces nothing): private.inn_guest, private.begin_coin_action, private.end_coin_action,
-- private.request_targets, private.night_spells_ok, private.town_rest_told, private.own_room_undone.
-- Adds one column with a default and new functions. Replaces three functions (same signature, settings and rights). Drops,
-- renames and deletes nothing; changes no row.

-- 1. Dice -----------------------------------------------------------------------------------------------------------------------

-- "1d4", "d6", "2d6+1", "3d6 × 10": { least, most }, neither under 0 nor over 9999; null when it is no dice. As diceRange
-- reads it (src/modules/characters/creationRules.ts); src/testing/townHealCases.ts holds the two to one table.
create function private.dice_range(dice text) returns jsonb
language sql immutable set search_path = '' as $$
  select case when d.count >= 1 and d.sides >= 1 and d.times >= 1 then jsonb_build_object(
    'least', least(greatest((d.count + d.bonus) * d.times, 0), 9999),
    'most', least(greatest((d.count * d.sides + d.bonus) * d.times, 0), 9999)) end
  from (
    select coalesce(nullif(m[1], ''), '1')::numeric as count, m[2]::numeric as sides,
      coalesce(m[4]::numeric, 0) * case when m[3] = '+' then 1 else -1 end as bonus, coalesce(m[5], '1')::numeric as times
    from regexp_match(dice, '^\s*(\d*)\s*d\s*(\d+)\s*(?:([+−-])\s*(\d+))?\s*(?:[×x*]\s*(\d+))?\s*(?:[a-z]+)?\s*$', 'i') m
  ) d;
$$;
revoke execute on function private.dice_range(text) from public, anon, authenticated;

-- 2. A night that is not prepared ------------------------------------------------------------------------------------------------

alter table public.town_rest_gains add column prepared boolean not null default false;
create index town_rest_gains_unprepared on public.town_rest_gains (actor_id) where what = 'night' and not prepared and not undone;

-- As before, and: `prepared` is as `used`, for a night alone; its Undo is refused once a spell was cast since. An Undo of
-- either says why when the clock took the night back.
-- builds on: private.town_rest_gain_rules from 20270102001900_town_2273_rest.sql
create or replace function private.town_rest_gain_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  by_dawn boolean := coalesce(current_setting('grimoire.own_dawn', true), '') = 'on';
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.town_rests r
      where r.id = new.rest_id and r.campaign_id = new.campaign_id and r.actor_id = new.actor_id and r.town_id = new.town_id
    ) then
      raise exception 'That character isn''t in this campaign.';
    end if;
    new.used := false;
    new.prepared := false;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if reverting and not by_dawn and old.undone then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  if (to_jsonb(new) - array['used', 'prepared', 'undone', 'updated_at', 'created_by']) is distinct from (to_jsonb(old) - array['used', 'prepared', 'undone', 'updated_at', 'created_by'])
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    -- Taken back with the clock alone, and for good: the next time is a row of its own.
    or (new.undone <> old.undone and not (by_dawn and new.undone))
    -- Used once; only an Undo opens it again, and not when the clock took it back.
    or (new.used <> old.used and (old.undone or new.used = reverting))
    or (new.prepared <> old.prepared and (old.undone or old.what <> 'night' or new.prepared = reverting)) then
    raise exception 'That can''t be changed.';
  end if;
  -- The preparation left no spell cast (public.prepare_in_town), so any cast is one since.
  if old.prepared and not new.prepared and exists (
    select 1 from public.character_play p where p.actor_id = old.actor_id and p.spells_cast <> '{}'::jsonb
  ) then
    raise exception 'A spell was cast since, so the preparation can''t be undone.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 3. What is open to heal --------------------------------------------------------------------------------------------------------

-- The nights and full days that can heal this character now. None at full hit points, nor with no hit points written. A row
-- counts while no change of hit points since its dawn began or ended at the most; a change that was undone, and its Undo, are
-- not there. With no maximum there is no full.
create function private.town_heals(campaign uuid, the_actor uuid) returns setof public.town_rest_gains
language sql stable security definer set search_path = '' as $$
  select g.* from public.town_rest_gains g join public.actors a on a.id = g.actor_id
  where g.campaign_id = campaign and g.actor_id = the_actor and not g.used and not g.undone and g.heal is not null
    and a.hp_current is not null and (a.hp_max is null or (a.hp_current < a.hp_max and not exists (
      select 1 from public.events e
      where e.target_id = a.id and e.target_table = 'actors' and e.before is not null and e.after ? 'hp_current' and e.reverts_event_id is null
        and e.seq > (select m.seq from public.events m where m.target_id = g.id and m.target_table = 'town_rest_gains' and m.before is null order by m.seq limit 1)
        and (coalesce((e.before ->> 'hp_current')::integer, a.hp_max) >= a.hp_max or coalesce((e.after ->> 'hp_current')::integer, a.hp_max) >= a.hp_max)
        and not exists (select 1 from public.events v where v.reverts_event_id = e.id)
    )))
  order by g.at_seconds, g.what desc, g.id;
$$;
revoke execute on function private.town_heals(uuid, uuid) from public, anon, authenticated;

-- 4. The read and the two commands -----------------------------------------------------------------------------------------------

-- For the player of the character `who`, and the GM: { hp, max, heals, prepare }; null when nothing is left, and for anyone
-- else.
--   heals    each open night and full day, in order: { id, what, at, heal, least, most }. `heal`: hit points, or dice as
--            written; `least` and `most`: what those dice can give, null for hit points and for words that are no dice.
--   prepare  a night has passed that was not prepared. Whether the character has spells is the app's to say, by the rule of
--            the camp (restRows, src/modules/characters/magicView.ts).
create function public.town_waking(campaign uuid, who uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  body public.actors;
  heals jsonb;
  prepare boolean;
begin
  select * into body from public.actors a
  where a.id = who and a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
    and private.is_member(campaign) and (private.is_gm(campaign) or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())));
  if body.id is null then
    return null;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'what', g.what, 'at', g.at_seconds, 'heal', g.heal,
    'least', private.dice_range(case when jsonb_typeof(g.heal) = 'string' then g.heal #>> '{}' end) -> 'least',
    'most', private.dice_range(case when jsonb_typeof(g.heal) = 'string' then g.heal #>> '{}' end) -> 'most') order by g.at_seconds, g.what desc, g.id), '[]'::jsonb)
  into heals from private.town_heals(campaign, who) g;
  prepare := exists (select 1 from public.town_rest_gains g where g.actor_id = who and g.what = 'night' and not g.prepared and not g.undone);
  if heals = '[]'::jsonb and not prepare then
    return null;
  end if;
  return jsonb_build_object('hp', body.hp_current, 'max', body.hp_max, 'heals', heals, 'prepare', prepare);
end;
$$;
revoke execute on function public.town_waking(uuid, uuid) from public, anon;
grant execute on function public.town_waking(uuid, uuid) to authenticated, service_role;

-- `actor` heals by the nights and full days that are the keys of `rolls`: { "<row>": the roll of its dice, null for a row with
-- hit points of its own }. All of them, or none. Never above the maximum; bonus hit points stay. Answers one of those rows;
-- the same request twice heals once.
-- no-canary: its only answer is the id of the character's own row.
create function public.heal_in_town(campaign uuid, actor uuid, rolls jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  done uuid[] := private.request_targets('town_rest_gains');
  gain public.town_rest_gains;
  first uuid;
  found_rows integer := 0;
  total integer := 0;
  dice text;
  can jsonb;
  roll jsonb;
begin
  if cardinality(done) > 0 then
    -- The same request again: its row, for the same character alone.
    return (select g.id from public.town_rest_gains g where g.id = any (done) and g.actor_id = heal_in_town.actor order by g.at_seconds, g.what desc, g.id limit 1);
  end if;
  if jsonb_typeof(rolls) is distinct from 'object' or rolls = '{}'::jsonb then
    raise exception 'That healing can''t be read.';
  end if;
  -- A clock at work is done first; then the character's row, so that no hit point changes meanwhile.
  perform 1 from public.campaign_clocks c where c.campaign_id = heal_in_town.campaign for no key update;
  select * into guest from public.actors a where a.id = heal_in_town.actor for no key update;
  if guest.hp_current >= guest.hp_max then
    raise exception '% has all their hit points. Nothing changed.', guest.name using errcode = 'GR427';
  end if;
  perform 1 from public.town_rest_gains g where g.actor_id = heal_in_town.actor and rolls ? g.id::text order by g.id for update;
  for gain in select * from private.town_heals(campaign, actor) h where rolls ? h.id::text loop
    first := coalesce(first, gain.id);
    found_rows := found_rows + 1;
    if jsonb_typeof(gain.heal) = 'number' then
      total := total + (gain.heal #>> '{}')::integer;
      continue;
    end if;
    dice := gain.heal #>> '{}';
    -- Words that are no dice: the pack gives no bounds.
    can := coalesce(private.dice_range(dice), '{"least": 0, "most": 9999}'::jsonb);
    roll := rolls -> gain.id::text;
    if jsonb_typeof(roll) = 'null' then
      raise exception 'Enter the roll of % first. Nothing changed.', dice using errcode = 'GR427';
    elsif jsonb_typeof(roll) <> 'number' or roll #>> '{}' !~ '^-?[0-9]{1,9}$' or (roll #>> '{}')::integer not between (can ->> 'least')::integer and (can ->> 'most')::integer then
      raise exception '% gives % to %. Nothing changed.', dice, can ->> 'least', can ->> 'most' using errcode = 'GR427';
    end if;
    total := total + (roll #>> '{}')::integer;
  end loop;
  if found_rows <> (select count(*) from jsonb_object_keys(rolls)) then
    raise exception 'That rest can''t heal any more. Nothing changed.' using errcode = 'GR427';
  end if;
  total := least(total, coalesce(guest.hp_max - guest.hp_current, total));
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('town.heal');
  perform set_config('grimoire.event_reason', jsonb_build_object('rest', jsonb_build_object('who', actor, 'healed', total))::text, true);
  -- The character's row before the nights: an Undo goes the other way round, and the nights' own trigger makes it the
  -- character's own (private.own_room_undone).
  if total > 0 then
    update public.actors a set hp_current = a.hp_current + total where a.id = heal_in_town.actor;
  end if;
  update public.town_rest_gains g set used = true where g.actor_id = heal_in_town.actor and rolls ? g.id::text;
  perform private.end_coin_action();
  return first;
end;
$$;
revoke execute on function public.heal_in_town(uuid, uuid, jsonb) from public, anon;
grant execute on function public.heal_in_town(uuid, uuid, jsonb) to authenticated, service_role;

-- After a night in a town `actor`'s spells `ready` are ready, with no casts, as the morning of a night on an expedition makes
-- them (public.end_night by public.set_spells, which answers the GM alone): the same four values. `kept`: what stays chosen,
-- null for nothing. Every night that has passed is one preparation. The app works both lists out (afterRest) and checks them
-- as character.chooseSpells does. Answers the last of those nights; the same request twice prepares once.
-- no-canary: its only answer is the id of the character's own row.
create function public.prepare_in_town(campaign uuid, actor uuid, ready jsonb, kept jsonb default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  done uuid[] := private.request_targets('town_rest_gains');
  last uuid;
  own_play public.character_play;
begin
  if cardinality(done) > 0 then
    return (select g.id from public.town_rest_gains g where g.id = any (done) and g.actor_id = prepare_in_town.actor order by g.at_seconds desc, g.id limit 1);
  end if;
  if not private.night_spells_ok(ready) or (kept is not null and not private.night_spells_ok(kept)) then
    raise exception 'Those spells can''t be read.';
  end if;
  perform 1 from public.campaign_clocks c where c.campaign_id = prepare_in_town.campaign for no key update;
  perform 1 from public.town_rest_gains g
  where g.actor_id = prepare_in_town.actor and g.what = 'night' and not g.prepared and not g.undone order by g.id for update;
  select g.id into last from public.town_rest_gains g
  where g.actor_id = prepare_in_town.actor and g.what = 'night' and not g.prepared and not g.undone order by g.at_seconds desc, g.id limit 1;
  if last is null then
    raise exception '% can prepare spells after the next night. Nothing changed.', guest.name using errcode = 'GR427';
  end if;
  select * into own_play from public.character_play p where p.actor_id = prepare_in_town.actor for update;
  if ready = '[]'::jsonb and kept is null and coalesce(own_play.prepared, '[]'::jsonb) = '[]'::jsonb and own_play.chosen is null and coalesce(own_play.spells_cast, '{}'::jsonb) = '{}'::jsonb then
    raise exception '% has no spells to prepare. Nothing changed.', guest.name using errcode = 'GR427';
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  -- No play row yet: made empty on a line of its own, so this request's lines are changes only (as public.end_night does it).
  if own_play.actor_id is null then
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'character_play.insert', true);
    insert into public.character_play (actor_id, campaign_id) values (prepare_in_town.actor, prepare_in_town.campaign) on conflict (actor_id) do nothing;
    perform set_config('grimoire.request_id', '', true);
  end if;
  perform private.begin_coin_action('town.prepareSpells');
  perform set_config('grimoire.event_reason', jsonb_build_object('rest', jsonb_build_object('who', actor))::text, true);
  update public.character_play p
  set prepared = prepare_in_town.ready, chosen = prepare_in_town.kept, spells_cast = '{}'::jsonb, rested_once = true
  where p.actor_id = prepare_in_town.actor;
  update public.town_rest_gains g set prepared = true
  where g.actor_id = prepare_in_town.actor and g.what = 'night' and not g.prepared and not g.undone;
  perform private.end_coin_action();
  return last;
end;
$$;
revoke execute on function public.prepare_in_town(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function public.prepare_in_town(uuid, uuid, jsonb, jsonb) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('town.heal', 'simple', false), ('town.prepareSpells', 'simple', false);
-- Neither takes a coin; the rows here make each Undo the character's own (private.own_room_undone).
insert into private.payment_commands (name, own_trade) values ('town.heal', true), ('town.prepareSpells', true);

-- 5. The clock back -------------------------------------------------------------------------------------------------------------

-- As before, and an Undo is refused when a night that it takes back was prepared, as when it healed.
-- builds on: private.take_back_town_rests from 20270102001900_town_2273_rest.sql
create or replace function private.take_back_town_rests(campaign uuid, back_to bigint, strict boolean) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  changed constant text := 'That''s changed since. Undo the later change first.';
  gain public.town_rest_gains;
  rest public.town_rests;
  line uuid;
begin
  perform set_config('grimoire.event_type', 'event.undo', true), set_config('grimoire.event_reason', '', true);
  for gain in
    select * from public.town_rest_gains g where g.campaign_id = campaign and g.at_seconds > back_to and not g.undone order by g.at_seconds desc, g.what, g.id for update
  loop
    if strict and (gain.used or gain.prepared) then
      raise exception '%', changed;
    end if;
    select e.id into line from public.events e where e.target_table = 'town_rest_gains' and e.target_id = gain.id and e.before is null;
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.reverting', coalesce(line::text, ''), true);
    update public.town_rest_gains g set undone = true where g.id = gain.id;
  end loop;
  for rest in
    select * from public.town_rests r where r.campaign_id = campaign and r.ended_seconds > back_to and r.ended_by <> 'gm' and not r.undone order by r.ended_seconds desc, r.id for update
  loop
    -- The line of the dawn that ended it; none: an expedition did.
    select e.id into line from public.events e
    where e.target_table = 'town_rests' and e.target_id = rest.id and e.type = 'town.restNight' and e.after ? 'ended_by'
      and not exists (select 1 from public.events v where v.reverts_event_id = e.id)
    order by e.seq desc limit 1;
    continue when line is null or (not strict and rest.began_seconds > back_to);
    if exists (select 1 from public.town_rests r where r.actor_id = rest.actor_id and r.ended_by is null and not r.undone) then
      if strict then
        raise exception '%', changed;
      end if;
      continue;
    end if;
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.reverting', line::text, true);
    update public.town_rests r set ended_by = null, ended_seconds = null where r.id = rest.id;
  end loop;
  perform set_config('grimoire.reverting', '', true);
end;
$$;

-- 6. The log --------------------------------------------------------------------------------------------------------------------

-- Whether an event is a healing in a town. (The Undo of its Undo is refused: private.town_rest_gain_rules.)
create function private.is_town_heal(event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.events e where e.id = event and e.type = 'town.heal');
$$;
revoke execute on function private.is_town_heal(uuid) from public, anon, authenticated;

-- As before, and a healing in a town, with its Undo, is for the character's player and the GM (L9).
-- builds on: private.log_audience_actors from 20261029160000_m5_intents.sql
create or replace function private.log_audience_actors(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable set search_path = '' as $$
  select
    case
      when own.only then case when coalesce(new_row, old_row) ->> 'owner_type' = 'user' then 'owner' else 'gm' end
      else 'all'
    end,
    case when own.only and coalesce(new_row, old_row) ->> 'owner_type' = 'user' then (coalesce(new_row, old_row) ->> 'owner_user_id')::uuid end
  from (
    select case
      when coalesce(new_row ->> 'approval', '') <> 'approved' and coalesce(old_row ->> 'approval', '') <> 'approved' then true
      when coalesce(current_setting('grimoire.event_type', true), '') = 'town.heal' then true
      when coalesce(current_setting('grimoire.reverting', true), '') = '' then false
      else private.is_town_heal(current_setting('grimoire.reverting', true)::uuid)
    end as only
  ) own;
$$;
