-- MP-1 (#989; spec docs/specs/magic-tab-memorise-and-pray.md, Implementation Decisions "The data" and "03"; Testing
-- Decisions, Seam D; sitting B, B2; hard rules 3, 4 and 5): the database keeps a character's standing with its patron.
--   1. public.patron_standings, new: one row a character, keyed by actor_id (as character_play): favoured (true or
--      false, nothing else); since (the campaign clock's seconds when favoured last changed; null until it first
--      does); the penalty: rolls (X of "-X to rolls", 1 to 99), spells_a_day ([{ level, count }], a spell level's
--      spells a day, 0 withholding the level), other (words); why and atone (words). No row reads as favoured with
--      nothing. Only the GM writes it; the GM and the character's player read it; no other player reads it (row-level
--      security), nor its log lines (private.log_audience_patron_standings: the owner and the GM; a character with
--      no player: the GM). Its changes are logged and undoable (undoable_tables); it ticks its campaign (perf P1).
--   2. public.set_patron_standing, new: the command character.setPatronStanding (the GM's; the simple log). It sets the
--      whole standing at once (the GM's pop-up sends what it holds, the words kept while favoured). A character with
--      no row yet gets one apart from the change, made favoured with nothing on a line of its own (a request of the
--      database's own, no command's name; as cast_spell makes the play row, 20261206130000_magic_loop_cast_undo.sql),
--      so the change is only ever an update and its Undo, from the toast or the log, puts the standing before back.
--      `since` moves to the clock's now only when favoured changes. A repeat of the request changes nothing.
--   3. public.logged_commands gains character.setPatronStanding (simple, the GM's only).
--   4. A memorised entry may be `reversed: true` (character_play.prepared and chosen; the columns' checks are the
--      array's type and size only, so they take it as they are). The two ways are counted apart (Francis's ruling on
--      MP-1's flag, 17 Dec 2026):
--        public.cast_spell   replaces the newest (20261206130000_magic_loop_cast_undo.sql), word for word, with one
--                            last argument, `reversed boolean default false`. A reversed cast counts only the ready
--                            entries marked reversed and keeps its castings under "~<level>:<spell>"; a normal cast
--                            counts only the entries not so marked, under "<level>:<spell>" as before. Its Undo
--                            (change -1) names the same way, so it gives back that way's casting. The always-ready
--                            level 0 path (a spell in the book) is the normal way only. A new argument is a new
--                            signature: the old nine-argument function is DROPPED (`drop function`) and the new one
--                            made, with the same security settings (invoker, empty search_path) and the same grants
--                            (authenticated, service_role; revoked from public and anon), as 20261206120000 did for
--                            the light. Every existing call names its arguments, so it still runs, the normal way.
--                            The drop removes no data: only the old definition.
--        public.set_spells   replaces the newest (20261126120000_dec_first_spells_ready.sql): the castings it keeps
--                            for the spells still ready are matched by way too ("~" keys to the reversed entries),
--                            so the GM's set no longer drops a reversed casting. Same signature, settings, grants.
-- Adds a table, four functions, five triggers and one logged command; replaces set_spells; drops and remakes
-- cast_spell (a definition only). Drops no table, column or row; renames and deletes nothing.

-- 1. The standing ------------------------------------------------------------------------------------------------------

-- A penalty's spells a day: at most 20 levels, each { level: 1 to 99, count: 0 to 99 } and nothing else, a level once.
create function private.spells_a_day_shape(list jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(list) <> 'array' or jsonb_array_length(list) > 20 then false else
    not exists (
      select 1 from jsonb_array_elements(list) e
      where case
        when jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'level') <> 'number' or jsonb_typeof(e -> 'count') <> 'number' then true
        when (select count(*) from jsonb_object_keys(e)) <> 2 then true
        else not ((e ->> 'level')::numeric between 1 and 99 and (e ->> 'level')::numeric = floor((e ->> 'level')::numeric)
          and (e ->> 'count')::numeric between 0 and 99 and (e ->> 'count')::numeric = floor((e ->> 'count')::numeric))
      end
    )
    and (select count(distinct e -> 'level') = count(*) from jsonb_array_elements(list) e)
  end;
$$;
revoke execute on function private.spells_a_day_shape(jsonb) from public, anon;
grant execute on function private.spells_a_day_shape(jsonb) to authenticated, service_role;

create table public.patron_standings (
  actor_id uuid primary key references public.actors (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  favoured boolean not null default true,
  -- The campaign clock's seconds (campaign_clocks.seconds) when favoured last changed; null until it first does.
  since bigint check (since is null or since >= 0),
  -- The penalty, kept while favoured (the GM's words come back when the switch is turned off again).
  rolls integer check (rolls is null or rolls between 1 and 99),
  spells_a_day jsonb not null default '[]'::jsonb check (private.spells_a_day_shape(spells_a_day)),
  other text check (other is null or char_length(other) between 1 and 500),
  why text check (why is null or char_length(why) between 1 and 500),
  atone text check (atone is null or char_length(atone) between 1 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patron_standings_campaign on public.patron_standings (campaign_id);
comment on table public.patron_standings is 'A character''s standing with its patron (MP-1): the GM writes it; the GM and the character''s player read it; no other player.';

alter table public.patron_standings enable row level security;
grant select, insert, update on public.patron_standings to authenticated;
grant select, insert, update, delete on public.patron_standings to service_role;

create policy "patron standings: the GM and the character's player read" on public.patron_standings
  for select to authenticated using (
    private.is_gm(campaign_id) or (private.is_member(campaign_id) and private.plays_character(actor_id))
  );
create policy "patron standings: the GM sets them" on public.patron_standings
  for insert to authenticated with check (private.is_gm(campaign_id));
create policy "patron standings: the GM sets them, again" on public.patron_standings
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Whose standing it is never changes, and the character is the campaign's.
create function private.patron_standing_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.actor_id is distinct from old.actor_id or new.campaign_id is distinct from old.campaign_id) then
    raise exception 'That can''t be changed.';
  end if;
  if not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id) then
    raise exception 'That character isn''t in this campaign.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.patron_standing_rules() from public, anon, authenticated;

-- Its lines: the character's player and the GM (the GM reads every line); a character with no player: the GM alone.
-- Never every member: hidden means hidden.
create function private.log_audience_patron_standings(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  player_type text;
  player uuid;
begin
  select a.owner_type, a.owner_user_id into player_type, player
  from public.actors a where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  if player_type = 'user' and player is not null then
    who_sees := 'owner';
    owner := player;
  else
    who_sees := 'gm';
    owner := null;
  end if;
end;
$$;
revoke execute on function private.log_audience_patron_standings(jsonb, jsonb) from public, anon, authenticated;

create trigger patron_standing_rules before insert or update on public.patron_standings
  for each row execute function private.patron_standing_rules();
create trigger refuse_when_retired before insert or update or delete on public.patron_standings
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update or delete on public.patron_standings
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.patron_standings
  deferrable initially deferred for each row execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('patron_standings');

-- 2. The command -------------------------------------------------------------------------------------------------------

-- character.setPatronStanding: the GM sets a character's whole standing with its patron. Runs as the GM (security
-- invoker), so the table's rules apply too. Words are trimmed; an empty line is none.
create function public.set_patron_standing(
  actor uuid,
  favoured boolean,
  rolls integer default null,
  spells_a_day jsonb default '[]'::jsonb,
  other text default null,
  why text default null,
  atone text default null
) returns public.patron_standings
language plpgsql security invoker set search_path = '' as $$
declare
  campaign uuid;
  standing public.patron_standings;
  list jsonb := coalesce(set_patron_standing.spells_a_day, '[]'::jsonb);
  other_said text := nullif(private.stock_trim(set_patron_standing.other), '');
  why_said text := nullif(private.stock_trim(set_patron_standing.why), '');
  atone_said text := nullif(private.stock_trim(set_patron_standing.atone), '');
  own_request text;
  own_type text;
begin
  select a.campaign_id into campaign from public.actors a where a.id = set_patron_standing.actor;
  if campaign is null or not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if set_patron_standing.favoured is null then
    raise exception 'Favoured or not?';
  end if;
  if set_patron_standing.rolls is not null and set_patron_standing.rolls not between 1 and 99 then
    raise exception 'A penalty to rolls is a whole number from 1 to 99.';
  end if;
  if not private.spells_a_day_shape(list) then
    raise exception 'A level''s spells a day is a whole number from 0 to 99, each level once.';
  end if;
  if char_length(other_said) > 500 or char_length(why_said) > 500 or char_length(atone_said) > 500 then
    raise exception 'Keep each line to 500 characters.';
  end if;
  -- A repeat of the request (its answer lost, sent again) changes nothing.
  if private.repeated_request('patron_standings', set_patron_standing.actor) then
    select * into standing from public.patron_standings s where s.actor_id = set_patron_standing.actor;
    return standing;
  end if;
  -- No row yet: made favoured with nothing, apart from the change, on a line of its own (a request of the database's
  -- own, no command's name), so the change's lines are updates only and its Undo puts the standing before back. The
  -- settings are put back as they were before the change is written.
  if not exists (select 1 from public.patron_standings s where s.actor_id = set_patron_standing.actor) then
    own_request := coalesce(current_setting('grimoire.request_id', true), '');
    own_type := coalesce(current_setting('grimoire.event_type', true), '');
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
    perform set_config('grimoire.event_type', 'patron_standings.insert', true);
    insert into public.patron_standings (actor_id, campaign_id) values (set_patron_standing.actor, campaign)
      on conflict (actor_id) do nothing;
    perform set_config('grimoire.request_id', own_request, true);
    perform set_config('grimoire.event_type', own_type, true);
  end if;
  update public.patron_standings s
  set favoured = set_patron_standing.favoured,
    since = case when s.favoured is distinct from set_patron_standing.favoured then private.clock_now(s.campaign_id) else s.since end,
    rolls = set_patron_standing.rolls,
    spells_a_day = list,
    other = other_said,
    why = why_said,
    atone = atone_said
  where s.actor_id = set_patron_standing.actor
  returning s.* into standing;
  return standing;
end;
$$;
revoke execute on function public.set_patron_standing(uuid, boolean, integer, jsonb, text, text, text) from public, anon;
grant execute on function public.set_patron_standing(uuid, boolean, integer, jsonb, text, text, text) to authenticated, service_role;

-- 3. The log -----------------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values ('character.setPatronStanding', 'simple', true);

-- 4. A reversed memorised entry is cast apart -----------------------------------------------------------------------

-- builds on: public.cast_spell from 20261206130000_magic_loop_cast_undo.sql
-- As in 20261206130000_magic_loop_cast_undo.sql, plus the last argument `reversed`: the way counted and keyed apart
-- (a reversed cast reads only the entries marked reversed, under "~<level>:<spell>"; the level 0 book path is the
-- normal way only). A new signature: the old nine-argument definition is dropped (no data) and this one made.
drop function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint);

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
revoke execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean) from public, anon;
grant execute on function public.cast_spell(uuid, text, integer, integer, integer, text, text, bigint, bigint, boolean) to authenticated, service_role;

-- builds on: public.set_spells from 20261126120000_dec_first_spells_ready.sql
-- As in 20261126120000_dec_first_spells_ready.sql, plus: a casting kept for a spell still ready is matched by way too
-- (a "~" key to the entries marked reversed), so the GM's set keeps a reversed casting.
create or replace function public.set_spells(actor uuid, new_ready jsonb, new_chosen jsonb, new_cast jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  campaign uuid;
  was_cast jsonb;
  kept jsonb;
begin
  select a.campaign_id into campaign from public.actors a where a.id = actor;
  if campaign is null or not private.is_gm(campaign) then
    raise exception 'Only the GM can change someone''s spells this way.' using errcode = '42501';
  end if;
  if new_ready is null or jsonb_typeof(new_ready) <> 'array' or (new_chosen is not null and jsonb_typeof(new_chosen) <> 'array') then
    raise exception 'Those spells aren''t in the right shape.';
  end if;
  if new_cast is not null and not private.whole_counts(new_cast) then
    raise exception 'A count of casts must be a whole number, 0 or more.';
  end if;
  select p.spells_cast into was_cast from public.character_play p where p.actor_id = actor for update;
  select coalesce(jsonb_object_agg(e.key, least(e.value::numeric::integer, ready.times)), '{}'::jsonb) into kept
  from jsonb_each(coalesce(new_cast, was_cast, '{}'::jsonb)) e
  cross join lateral (
    select count(*)::integer as times from jsonb_array_elements(new_ready) r
    where case when coalesce(r -> 'reversed' = 'true'::jsonb, false) then '~' else '' end || (r ->> 'level') || ':' || (r ->> 'spell') = e.key
  ) ready
  where least(e.value::numeric::integer, ready.times) > 0;
  insert into public.character_play as p (actor_id, campaign_id, prepared, chosen, spells_cast, rested_once)
  values (actor, campaign, new_ready, new_chosen, kept, true)
  on conflict (actor_id) do update
    set prepared = excluded.prepared, chosen = excluded.chosen, spells_cast = excluded.spells_cast, rested_once = true;
end;
$$;
