-- Rest in a town (#2273; docs/specs/town.md, TWN11; twn-37, twn-38, twn-52, twn-63, twn-71, twn-74, twn-75; L8, L9, L15). Data
-- and logic only: the pop-ups come in a thread of their own, the healing itself in #2274.
--   1. What a rest gives, from the packs alone: private.town_rest_heals. A night: the `onGoodRest` of the way of living, else
--      of `settlement.overnight`, else of the sleep step of the settlement's way of exploring; the first that is given
--      counts, and `[]` gives nothing. A full day adds `betweenAdventures.fullDayRest`.
--   2. public.town_rests: who rests, where, since when, and until when. One live rest a character; every row stays.
--   3. public.town_rest_gains: one row for each night slept and each full day finished, with what it gave. A row is open until
--      #2274 marks it `used`. No hit point changes here.
--      WHO MAY READ BOTH: the GM all of it, a player the rows of their own characters (L9).
--   4. The dawn. private.dawn_rest gives each one who rests their night, ends a sleep, and ends a full day whose end is come.
--      What this adds to private.town_dawn (#2271): the end of a full day is a time of its own (twn-52), so a clock that
--      passes it between two dawns stops there too, for private.dawn_rest alone. A character who is not in that town any
--      more rests no longer. The way back takes the rows away, the newest first, and opens the rest again.
--   5. public.rest_in_town (the player or the GM), public.set_town_rest_end and public.end_town_rest (the GM alone), and the
--      reads for the pop-up, the tile and the GM's rows.
-- For #2272 (leaving): private.end_town_rests(campaign, actors). The lines are the calling request's, so its Undo opens the
-- rests again; it is refused when a dawn has passed since.
-- For #2274 (healing): the open rows are those neither `used` nor `undone`. Set `used` and nothing else. The Undo of the clock
-- is refused while a row of a dawn that it takes back is used; "Set the time" takes such a row back too.
-- builds on (calls, replaces nothing): private.lifestyles_now, private.town_where, private.inn_guest, private.dawn_and_dusk,
-- private.next_dawn_or_dusk, private.rules_part_in_play, private.own_room_undone, private.own_room_told,
-- private.town_night_told, private.town_rooms_by_functions.
-- Adds two tables with their rules and functions. Replaces two functions (same signature, settings and rights). Drops,
-- renames and deletes nothing; changes no row.

-- 1. What a rest gives --------------------------------------------------------------------------------------------------------

-- Hit points as a pack gives them for a rest: a whole number above 0, or dice as written; null for anything else. As
-- healAmount reads it (src/modules/expedition/nightRules.ts).
create function private.heal_amount(heal jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(heal) = 'number' then case when (heal #>> '{}')::numeric > 0 and (heal #>> '{}')::numeric % 1 = 0 then to_jsonb(least(trunc((heal #>> '{}')::numeric), 9999)) end
    when jsonb_typeof(heal) is distinct from 'string' or heal #>> '{}' !~ '[0-9]' then null
    when private.stock_trim(heal #>> '{}') ~ '^[0-9]+$' then to_jsonb(nullif(least(private.stock_trim(heal #>> '{}')::numeric, 9999), 0))
    else to_jsonb(private.stock_trim(heal #>> '{}'))
  end;
$$;
revoke execute on function private.heal_amount(jsonb) from public, anon, authenticated;

-- What a list of a good night's effects heals: its first `heal` that is a whole number above 0 or has a digit in it.
create function private.good_rest_heal(effects jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select private.heal_amount(e.value -> 'heal')
  from jsonb_array_elements(case when jsonb_typeof(effects) = 'array' then effects else '[]'::jsonb end) with ordinality e(value, at)
  where jsonb_typeof(e.value) = 'object' and (
    (jsonb_typeof(e.value -> 'heal') = 'number' and private.heal_amount(e.value -> 'heal') is not null)
    or (jsonb_typeof(e.value -> 'heal') = 'string' and e.value ->> 'heal' ~ '[0-9]')
  )
  order by e.at limit 1;
$$;
revoke execute on function private.good_rest_heal(jsonb) from public, anon, authenticated;

-- The campaign's rules sets as private.campaign_rules_sets gives them, less what the pack keeps for the GM: what a rest gives
-- stands in the character's own reads, so a rule that players can't read gives nothing here (hard rule 5), as a way of living
-- that is kept is not there (#2275).
create function private.open_rules_sets(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.rules_with_choices(e.data, c.choices) order by (p.kind = 'homebrew'), cp.priority, p.id desc, e.id), '[]'::jsonb)
  from public.campaign_packs cp
  join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
  join public.packs p on p.id = cp.pack_id
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
  left join public.library_entry_secrets h on h.id = e.id
  where cp.campaign_id = campaign and private.rules_set_option_on(campaign, e.data || coalesce(h.data, '{}'::jsonb)) is not false;
$$;
revoke execute on function private.open_rules_sets(uuid) from public, anon, authenticated;

-- The setting's full day of rest, { heal, text }; null: there is none to choose. As readBetweenAdventures reads it
-- (src/modules/expedition/betweenAdventures.ts): from the top rules set whose section, its option on, gives it.
create function private.full_day_rest(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  sets jsonb := private.open_rules_sets(campaign);
  rest jsonb;
begin
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    rest := nullif(private.rules_part_in_play(campaign, sets -> i -> 'betweenAdventures') -> 'fullDayRest', 'null'::jsonb);
    exit when rest is not null;
  end loop;
  rest := private.rules_part_in_play(campaign, rest);
  if private.heal_amount(rest -> 'heal') is null and private.book_words(rest -> 'text') is null then
    return null;
  end if;
  return jsonb_build_object('heal', private.heal_amount(rest -> 'heal'), 'text', coalesce(private.book_words(rest -> 'text'), ''));
end;
$$;
revoke execute on function private.full_day_rest(uuid) from public, anon, authenticated;

-- An option's spec as text: words, or a list of them joined with commas; null for none. As specText reads it (optionGate.ts).
create function private.spec_text(given jsonb) returns text
language sql immutable set search_path = '' as $$
  select string_agg(private.stock_trim(o.value #>> '{}'), ',' order by o.at)
  from jsonb_array_elements(case jsonb_typeof(given) when 'array' then given when 'string' then jsonb_build_array(given) else '[]'::jsonb end) with ordinality o(value, at)
  where jsonb_typeof(o.value) = 'string' and private.stock_trim(o.value #>> '{}') <> '';
$$;
revoke execute on function private.spec_text(jsonb) from public, anon, authenticated;

-- What a night in a town heals for one whose way of living says nothing of it: `settlement.overnight` of the top rules set
-- that gives it, else the sleep step of the settlement's way of exploring. As townNightHeal reads it
-- (src/modules/expedition/townNight.ts); src/testing/townNightCases.ts holds the two to one table.
create function private.town_night_heal(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  sets jsonb := private.open_rules_sets(campaign);
  part jsonb;
  modes jsonb;
  mode jsonb;
  camp jsonb;
  step jsonb;
  spec text;
begin
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    part := private.rules_part_in_play(campaign, sets -> i -> 'settlement' -> 'overnight') -> 'onGoodRest';
    if jsonb_typeof(part) = 'array' then
      return private.good_rest_heal(part);
    end if;
  end loop;
  -- The way of exploring as readExploration and startModeOf pick it (modes.ts, startWhere.ts): the top rules set with ways;
  -- the first that steps by the part of the day, else the first by the day, else the first.
  for i in reverse jsonb_array_length(sets) - 1 .. 0 loop
    select jsonb_agg(m.value order by m.at) into modes
    from jsonb_array_elements(case when jsonb_typeof(sets -> i -> 'exploration' -> 'modes') = 'array' then sets -> i -> 'exploration' -> 'modes' else '[]'::jsonb end) with ordinality m(value, at)
    where private.mode_readable(m.value) and private.stock_trim(m.value ->> 'id') <> '' and lower(private.stock_trim(m.value ->> 'id')) not like 'app:%';
    exit when modes is not null;
  end loop;
  select m.value into mode from jsonb_array_elements(modes) with ordinality m(value, at)
  order by case
    when m.value -> 'step' ->> 'unit' ~* '^parts?ofday$' then 0
    when lower(m.value -> 'step' ->> 'unit') in ('turn', 'turns', 'round', 'rounds', 'minute', 'minutes') then 3
    when m.value ->> 'forArea' = 'pointToPoint' then 2
    else 1 end, m.at
  limit 1;
  camp := mode -> 'camp';
  if private.book_words(camp -> 'sameAs') is not null then
    select m.value -> 'camp' into camp from jsonb_array_elements(modes) with ordinality m(value, at)
    where m.value ->> 'id' = mode -> 'camp' ->> 'sameAs' and m.value ->> 'id' <> mode ->> 'id'
    order by m.at limit 1;
    if private.book_words(camp -> 'sameAs') is not null then
      return null;
    end if;
  end if;
  -- The sleep step, as partOf knows it (camp.ts), its option on.
  for step in
    select s.value from jsonb_array_elements(case when jsonb_typeof(camp -> 'procedure') = 'array' then camp -> 'procedure' else '[]'::jsonb end) with ordinality s(value, at)
    where s.value ->> 'kind' in ('note', 'roll', 'camp', 'auto') and (
      lower(s.value ->> 'id') = 'sleep'
      or (s.value ->> 'kind' = 'roll' and s.value ->> 'icon' = 'rest' and coalesce(lower(s.value ->> 'id'), '') not in
        ('setup', 'set-up', 'pitch', 'fire', 'campfire', 'cooking', 'cook', 'talk', 'campfire-talk', 'entertaining', 'eat', 'eating', 'meal'))
    )
    order by s.at
  loop
    spec := coalesce(private.spec_text(step -> 'option'), private.spec_text(step -> 'onlyWithOption'));
    if spec is null or private.spec_in_play(private.choices_in_play(campaign), spec, false, false) then
      return private.good_rest_heal(step -> 'onGoodRest');
    end if;
  end loop;
  return null;
end;
$$;
revoke execute on function private.town_night_heal(uuid) from public, anon, authenticated;

-- What a rest in a town gives now: { night, ways, day }. `ways`: "<character>": what a night gives one whose way of living
-- says it, in place of `night`; `day`: what a full day adds. Null: nothing.
create function private.town_rest_heals(campaign uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('night', private.town_night_heal(campaign), 'day', private.full_day_rest(campaign) -> 'heal', 'ways', coalesce((
    select jsonb_object_agg(l.key, private.good_rest_heal(l.value -> 'onGoodRest')) from jsonb_each(private.lifestyles_now(campaign)) l
    where jsonb_typeof(l.value -> 'onGoodRest') = 'array'
  ), '{}'::jsonb));
$$;
revoke execute on function private.town_rest_heals(uuid) from public, anon, authenticated;

-- 2. Who rests ----------------------------------------------------------------------------------------------------------------

create table public.town_rests (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  town_id uuid not null references public.places (id) on delete cascade,
  kind text not null check (kind in ('sleep', 'day')),
  began_seconds bigint not null,
  -- The end of a full day, on the clock; the GM can change it. A sleep has none: it ends at the next dawn, whenever that is.
  ends_seconds bigint,
  -- Live (null), or how it ended: it is over, the GM ended it early, or the character left the town.
  ended_by text check (ended_by in ('over', 'gm', 'left')),
  ended_seconds bigint,
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint town_rests_ends check ((kind = 'day') = (ends_seconds is not null)),
  constraint town_rests_ended check ((ended_by is null) = (ended_seconds is null))
);
create unique index town_rests_one_live on public.town_rests (actor_id) where ended_by is null and not undone;
-- The one look that a clock's move costs a campaign where nobody rests.
create index town_rests_live on public.town_rests (campaign_id) where ended_by is null and not undone;
create index town_rests_ended_since on public.town_rests (campaign_id, ended_seconds) where not undone;
create index town_rests_campaign on public.town_rests (campaign_id);
create index town_rests_actor on public.town_rests (actor_id);
create index town_rests_town on public.town_rests (town_id);
create index town_rests_author on public.town_rests (created_by);

-- 3. What each night and each full day gave ---------------------------------------------------------------------------------------

create table public.town_rest_gains (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  rest_id uuid not null references public.town_rests (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  town_id uuid not null references public.places (id) on delete cascade,
  -- The dawn, or the end of the full day, on the clock.
  at_seconds bigint not null,
  what text not null check (what in ('night', 'day')),
  -- As the packs had it then: hit points as a whole number, or dice as written ("1d4"); null: they gave none.
  heal jsonb check (jsonb_typeof(heal) in ('number', 'string')),
  -- The player used it (#2274).
  used boolean not null default false,
  -- The clock went back before it.
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index town_rest_gains_once on public.town_rest_gains (actor_id, at_seconds, what) where not undone;
create index town_rest_gains_since on public.town_rest_gains (campaign_id, at_seconds) where not undone;
create index town_rest_gains_open on public.town_rest_gains (actor_id) where not used and not undone;
create index town_rest_gains_campaign on public.town_rest_gains (campaign_id);
create index town_rest_gains_rest on public.town_rest_gains (rest_id);
create index town_rest_gains_actor on public.town_rest_gains (actor_id);
create index town_rest_gains_town on public.town_rest_gains (town_id);
create index town_rest_gains_author on public.town_rest_gains (created_by);

alter table public.town_rests enable row level security;
alter table public.town_rest_gains enable row level security;
revoke all on public.town_rests from anon, authenticated;
revoke all on public.town_rest_gains from anon, authenticated;
grant select, update on public.town_rests to authenticated;
grant select, update on public.town_rest_gains to authenticated;
grant select, insert, update, delete on public.town_rests to service_role;
grant select, insert, update, delete on public.town_rest_gains to service_role;
create policy "town rests: the GM, and each player their own" on public.town_rests
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
create policy "town rest gains: the GM, and each player their own" on public.town_rest_gains
  for select to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id));
-- Only an Undo writes through these two (private.town_rooms_by_functions).
create policy "town rests: an undo" on public.town_rests
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));
create policy "town rest gains: an undo" on public.town_rest_gains
  for update to authenticated using (private.is_gm(campaign_id) or private.is_my_character(actor_id))
  with check (private.is_gm(campaign_id) or private.is_my_character(actor_id));

create function private.town_rest_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  by_dawn boolean := coalesce(current_setting('grimoire.own_dawn', true), '') = 'on';
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  now_seconds bigint;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.actors a where a.id = new.actor_id and a.campaign_id = new.campaign_id)
      or not exists (select 1 from public.places p where p.id = new.town_id and p.campaign_id = new.campaign_id) then
      raise exception 'That character isn''t in this campaign.';
    end if;
    new.ended_by := null;
    new.ended_seconds := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['ends_seconds', 'ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
      is distinct from (to_jsonb(old) - array['ends_seconds', 'ended_by', 'ended_seconds', 'undone', 'updated_at', 'created_by'])
    -- An account that is deleted leaves its rows with no author.
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    or (not reverting and (new.undone <> old.undone
      or (old.ended_by is not null and (new.ended_by, new.ended_seconds, new.ends_seconds) is distinct from (old.ended_by, old.ended_seconds, old.ends_seconds)))) then
    raise exception 'That can''t be changed.';
  end if;
  -- A person's Undo. A rest that gave something stays; one that is opened again must be as if it had never ended.
  if reverting and not by_dawn then
    select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = new.campaign_id;
    if (new.undone and not old.undone and exists (select 1 from public.town_rest_gains g where g.rest_id = new.id and not g.undone))
      or (new.ended_by is null and not new.undone and (
        exists (select 1 from public.town_rests r where r.actor_id = new.actor_id and r.id <> new.id and r.ended_by is null and not r.undone)
        or new.ends_seconds <= now_seconds
        or ((old.ended_by is not null or old.undone)
          and private.next_dawn_or_dusk(new.campaign_id, coalesce(old.ended_seconds, old.began_seconds), 'dawn') <= now_seconds)
      )) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.town_rest_rules() from public, anon, authenticated;

create function private.town_rest_gain_rules() returns trigger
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
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['used', 'undone', 'updated_at', 'created_by']) is distinct from (to_jsonb(old) - array['used', 'undone', 'updated_at', 'created_by'])
    or (new.created_by is distinct from old.created_by and new.created_by is not null)
    -- Taken back with the clock alone, and for good: the next time is a row of its own.
    or (new.undone <> old.undone and not (by_dawn and new.undone))
    -- Used once; only an Undo opens it again, and not when the clock took it back.
    or (new.used <> old.used and (old.undone or new.used = reverting)) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.town_rest_gain_rules() from public, anon, authenticated;

-- A line of either is for the GM and the character's own player (L9).
create function private.log_audience_town_rests(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_town_rests(jsonb, jsonb) from public, anon, authenticated;
create function private.log_audience_town_rest_gains(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_town_rests(old_row, new_row) a;
$$;
revoke execute on function private.log_audience_town_rest_gains(jsonb, jsonb) from public, anon, authenticated;

-- A rest that a dawn ended with nothing gained: the character's own devices read again, as private.town_night_told does it for
-- a row of a dawn. The campaign hears of the clock alone.
create function private.town_rest_told() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  told text := coalesce(current_setting('ogham.told_nights', true), '');
  own_trade text := coalesce(current_setting('grimoire.own_trade', true), '');
  own_dawn text := coalesce(current_setting('grimoire.own_dawn', true), '');
begin
  if position(new.actor_id::text in told) > 0 then
    return null;
  end if;
  perform set_config('grimoire.own_trade', 'on', true), set_config('grimoire.own_dawn', 'on', true);
  -- The campaign's tick before any person's (#2183).
  perform private.tick_campaign(new.campaign_id);
  perform private.tick_person(new.campaign_id, (select a.owner_user_id from public.actors a where a.id = new.actor_id and a.owner_type = 'user'));
  perform set_config('ogham.told_nights', told || new.actor_id::text || ' ', true);
  perform set_config('grimoire.own_trade', own_trade, true), set_config('grimoire.own_dawn', own_dawn, true);
  return null;
end;
$$;
revoke execute on function private.town_rest_told() from public, anon, authenticated;

create trigger own_rest_undone before update on public.town_rests
  for each row execute function private.own_room_undone();
create trigger town_rest_rules before insert or update on public.town_rests
  for each row execute function private.town_rest_rules();
create trigger town_rests_by_functions before insert or update on public.town_rests
  for each row execute function private.town_rooms_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.town_rests
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.town_rests
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.town_rests
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
create constraint trigger own_rest_told after insert or update on public.town_rests
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.own_room_told();
create constraint trigger town_rest_told after insert or update on public.town_rests
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') = 'on')
  execute function private.town_rest_told();

create trigger own_gain_undone before update on public.town_rest_gains
  for each row execute function private.own_room_undone();
create trigger town_rest_gain_rules before insert or update on public.town_rest_gains
  for each row execute function private.town_rest_gain_rules();
create trigger town_rest_gains_by_functions before insert or update on public.town_rest_gains
  for each row execute function private.town_rooms_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.town_rest_gains
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.town_rest_gains
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.town_rest_gains
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();
create constraint trigger town_rest_gain_told after insert or update on public.town_rest_gains
  deferrable initially deferred for each row execute function private.town_night_told();

insert into public.undoable_tables (name) values ('town_rests'), ('town_rest_gains');
insert into public.undoable_makings (name) values ('town.restHere');
insert into public.logged_commands (name, level, gm_only) values ('town.restHere', 'simple', false), ('town.restUntil', 'simple', true), ('town.endRest', 'simple', true), ('town.restNight', 'simple', true);
-- None takes a coin; the rows here make each Undo the character's own (private.own_room_undone).
insert into private.payment_commands (name, own_trade) values ('town.restHere', true), ('town.restUntil', true), ('town.endRest', true), ('town.restNight', true);

-- 4. The dawn -------------------------------------------------------------------------------------------------------------------

-- One dawn, or one end of a full day, for one rest: its rows and its lines, under a request id of their own.
--   gains: what it gave, { night, day }, a JSON null for nothing; ended: how the rest ended, else null.
create function private.write_town_rest(rest public.town_rests, at_time bigint, gains jsonb, ended text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'town.restNight', true),
    set_config('grimoire.event_reason', jsonb_build_object('rest', jsonb_build_object('who', (rest).actor_id,
      'what', case when gains ? 'day' then 'day' when gains ? 'night' then 'night' else 'left' end))::text, true);
  insert into public.town_rest_gains (campaign_id, rest_id, actor_id, town_id, at_seconds, what, heal)
  select (rest).campaign_id, (rest).id, (rest).actor_id, (rest).town_id, at_time, g.key, nullif(g.value, 'null'::jsonb) from jsonb_each(gains) g order by g.key desc;
  if ended is not null then
    update public.town_rests r set ended_by = ended, ended_seconds = at_time where r.id = (rest).id;
  end if;
end;
$$;
revoke execute on function private.write_town_rest(public.town_rests, bigint, jsonb, text) from public, anon, authenticated;

-- The clock went back to `back_to`: what each later night and full day gave is taken back, the newest first, and a rest that
-- the clock ended since is open again. What the GM ended, or an expedition, stays ended.
--   strict (an Undo): refused when one of them was used, or when the character has another rest now.
--   Else ("Set the time"): a rest that began later still, or whose character has another now, stays ended.
create function private.take_back_town_rests(campaign uuid, back_to bigint, strict boolean) returns void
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
    if strict and gain.used then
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
revoke execute on function private.take_back_town_rests(uuid, bigint, boolean) from public, anon, authenticated;

-- The rest at a dawn ('dawn'), at the end of a full day between two dawns ('rest'), and on the way back.
-- builds on: private.dawn_rest from 20270102000570_town_2271_dawn.sql
create or replace function private.dawn_rest(campaign uuid, step text, at bigint, here jsonb, undo boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  rest public.town_rests;
  heals jsonb;
  gains jsonb;
  day bigint;
  over boolean;
begin
  if step = 'ask' then
    return exists (select 1 from public.town_rests r where r.campaign_id = campaign and r.ended_by is null and not r.undone);
  elsif step = 'back' then
    perform private.take_back_town_rests(campaign, at, undo);
    return true;
  elsif step = 'dusk' then
    return true;
  end if;
  day := at / (here ->> 'day')::bigint;
  for rest in
    select * from public.town_rests r
    where r.campaign_id = campaign and r.ended_by is null and not r.undone
      and (step = 'dawn' or r.ends_seconds <= at) and not (undo and r.began_seconds >= at)
    order by r.id for update
  loop
    if here ->> rest.actor_id::text is distinct from rest.town_id::text then
      perform private.write_town_rest(rest, at, '{}'::jsonb, 'left');
      continue;
    end if;
    -- The packs are read once in a move of the clock (private.town_dawn empties this).
    heals := nullif(current_setting('ogham.dawn_rests', true), '')::jsonb;
    if heals is null then
      heals := private.town_rest_heals(campaign);
      perform set_config('ogham.dawn_rests', heals::text, true);
    end if;
    over := rest.kind = 'sleep' or rest.ends_seconds <= at;
    gains := '{}'::jsonb;
    -- One night a day, also when the hour of dawn moved.
    if step = 'dawn' and not exists (
      select 1 from public.town_rest_gains g where g.actor_id = rest.actor_id and g.what = 'night' and not g.undone
        and g.at_seconds between day * (here ->> 'day')::bigint and (day + 1) * (here ->> 'day')::bigint - 1
    ) then
      gains := jsonb_build_object('night', coalesce(heals -> 'ways' -> rest.actor_id::text, heals -> 'night'));
    end if;
    if over and rest.kind = 'day' then
      gains := gains || jsonb_build_object('day', heals -> 'day');
    end if;
    if over or gains <> '{}'::jsonb then
      perform private.write_town_rest(rest, at, gains, case when over then 'over' end);
    end if;
  end loop;
  return true;
end;
$$;

-- The clock moved from `old.seconds` to `new.seconds`: as there, and the end of a full day of rest is a stop too ('rest'),
-- after a dawn or a dusk of the same moment, for private.dawn_rest alone.
-- builds on: private.town_dawn from 20270102000570_town_2271_dawn.sql
create or replace function private.town_dawn() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid := new.campaign_id;
  settings constant text[] := array['grimoire.request_id', 'grimoire.event_type', 'grimoire.event_reason', 'grimoire.reverting', 'grimoire.own_trade', 'grimoire.own_dawn'];
  kept text[];
  undo boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  back boolean := new.seconds < old.seconds;
  hours record;
  here jsonb := '{}'::jsonb;
  passed record;
begin
  if not back and not (
    private.dawn_lodging(campaign, 'ask', new.seconds, here, undo) or private.dawn_rest(campaign, 'ask', new.seconds, here, undo) or private.dawn_lifestyle(campaign, 'ask', new.seconds, here, undo)
  ) then
    return null;
  end if;
  select array_agg(coalesce(current_setting(s.name, true), '') order by s.at) into kept from unnest(settings) with ordinality s(name, at);
  perform set_config('grimoire.own_trade', 'on', true), set_config('grimoire.own_dawn', 'on', true), set_config('grimoire.reverting', '', true);
  if back then
    perform private.dawn_lifestyle(campaign, 'back', new.seconds, here, undo);
    perform private.dawn_rest(campaign, 'back', new.seconds, here, undo);
    perform private.dawn_lodging(campaign, 'back', new.seconds, here, undo);
  else
    select * into hours from private.dawn_and_dusk(campaign);
    perform set_config('ogham.dawn_rests', '', true);
    for passed in
      select t.at, t.what
      from generate_series(old.seconds / hours.day, new.seconds / hours.day) d(day)
      cross join lateral (values
        (d.day * hours.day + case when d.day = hours.first_day then hours.first_dawn else hours.dawn end, 'dawn'),
        (d.day * hours.day + case when d.day = hours.first_day then hours.first_dusk else hours.dusk end, 'dusk')
      ) t(at, what)
      where t.at > old.seconds and t.at <= new.seconds
      union
      select r.ends_seconds, 'rest' from public.town_rests r
      where r.campaign_id = campaign and r.ended_by is null and not r.undone and r.ends_seconds > old.seconds and r.ends_seconds <= new.seconds
      order by 1, 2
    loop
      if here = '{}'::jsonb then
        select jsonb_build_object('day', hours.day) || coalesce(jsonb_object_agg(a.id, w.town), '{}'::jsonb) into here
        from public.actors a cross join lateral private.town_where(campaign, a.id) w
        where a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active' and w.town is not null;
      end if;
      exit when not (
        private.dawn_lodging(campaign, 'ask', passed.at, here, undo) or private.dawn_rest(campaign, 'ask', passed.at, here, undo) or private.dawn_lifestyle(campaign, 'ask', passed.at, here, undo)
      );
      if passed.what = 'rest' then
        perform private.dawn_rest(campaign, passed.what, passed.at, here, undo);
        continue;
      end if;
      perform private.dawn_lodging(campaign, passed.what, passed.at, here, undo);
      perform private.dawn_rest(campaign, passed.what, passed.at, here, undo);
      perform private.dawn_lifestyle(campaign, passed.what, passed.at, here, undo);
    end loop;
  end if;
  perform set_config(s.name, kept[s.at], true) from unnest(settings) with ordinality s(name, at);
  return null;
end;
$$;

-- 5. The commands and the reads -------------------------------------------------------------------------------------------------

-- When a full day that begins at this time ends (twn-75): the first dawn after one whole day of rest and one sleep. After a
-- start at dawn, that is the next dawn.
create function private.full_day_end(campaign uuid, began bigint) returns bigint
language sql stable security definer set search_path = '' as $$
  select private.next_dawn_or_dusk(campaign, began + h.day - 1, 'dawn') from private.dawn_and_dusk(campaign) h;
$$;
revoke execute on function private.full_day_end(uuid, bigint) from public, anon, authenticated;

-- The town where this character can go to rest now: the one they are in, while they have a room there, their own or shared.
create function private.town_to_rest_in(campaign uuid, the_actor uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select w.town from private.town_where(campaign, the_actor) w
  where exists (select 1 from public.town_rooms r where r.actor_id = the_actor and r.town_id = w.town and r.ended_by is null and not r.undone)
    or exists (
      select 1 from public.town_room_shares s join public.town_rooms r on r.id = s.room_id
      where s.actor_id = the_actor and s.ended_by is null and not s.undone and r.town_id = w.town and r.ended_by is null and not r.undone
    );
$$;
revoke execute on function private.town_to_rest_in(uuid, uuid) from public, anon, authenticated;

-- `actor` rests in their town: `how` 'sleep', until the next dawn, or 'day', a full day; for their player, or the GM. No
-- clock moves. Answers the rest's row; the same request twice rests once.
-- no-canary: its only answer is the id of the character's own row.
create function public.rest_in_town(campaign uuid, actor uuid, how text) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  guest public.actors := private.inn_guest(campaign, actor);
  made uuid;
  town uuid;
  had public.town_rests;
  now_seconds bigint;
  ends bigint;
begin
  made := private.made_by_request('town_rests');
  if made is not null then
    -- The same request again: its rest, for the same character alone.
    return (select r.id from public.town_rests r where r.id = made and r.actor_id = rest_in_town.actor);
  end if;
  if how is null or how not in ('sleep', 'day') then
    raise exception 'That isn''t a way to rest.';
  end if;
  -- The clock: a dawn at work is done before the time is read, and two rests of one campaign wait for each other.
  select c.seconds into now_seconds from public.campaign_clocks c where c.campaign_id = rest_in_town.campaign for no key update;
  now_seconds := coalesce(now_seconds, 0);
  town := private.town_to_rest_in(campaign, actor);
  if town is null then
    raise exception '% has no room in this town. Nothing changed.', guest.name using errcode = 'GR427';
  elsif how = 'day' and private.full_day_rest(campaign) is null then
    raise exception 'This setting has no full day of rest. Nothing changed.' using errcode = 'GR427';
  end if;
  select * into had from public.town_rests r where r.actor_id = rest_in_town.actor and r.ended_by is null and not r.undone for update;
  if had.town_id = town then
    raise exception '% is resting already. Nothing changed.', guest.name using errcode = 'GR427';
  end if;
  ends := case when how = 'day' then private.full_day_end(campaign, now_seconds) end;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('town.restHere');
  perform set_config('grimoire.event_reason', jsonb_build_object('rest', jsonb_build_object('who', actor, 'kind', how))::text, true);
  -- A rest in a town that they left.
  update public.town_rests r set ended_by = 'left', ended_seconds = now_seconds where r.id = had.id;
  insert into public.town_rests (campaign_id, actor_id, town_id, kind, began_seconds, ends_seconds) values (campaign, actor, town, how, now_seconds, ends) returning id into made;
  perform private.end_coin_action();
  return made;
end;
$$;
revoke execute on function public.rest_in_town(uuid, uuid, text) from public, anon;
grant execute on function public.rest_in_town(uuid, uuid, text) to authenticated, service_role;

-- The live rest `rest`, for a change by the GM alone, its clock held; a rest that is over, or not there, gets one answer.
create function private.rest_to_change(campaign uuid, rest uuid, out found_rest public.town_rests, out now_seconds bigint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
begin
  select coalesce(c.seconds, 0) into now_seconds from public.campaign_clocks c where c.campaign_id = rest_to_change.campaign for no key update;
  select * into found_rest from public.town_rests r where r.id = rest and r.campaign_id = campaign and r.ended_by is null and not r.undone for update;
  if found_rest.id is null then
    raise exception 'That rest is over. Nothing changed.' using errcode = 'GR427';
  end if;
end;
$$;
revoke execute on function private.rest_to_change(uuid, uuid) from public, anon, authenticated;

-- The GM sets when a full day of rest ends (twn-52), a time on the clock that is not past. Answers the rest's row.
-- no-canary: its only answer is the id of a row that the GM named.
create function public.set_town_rest_end(campaign uuid, rest uuid, ends bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  one record;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if cardinality(private.request_targets('town_rests')) > 0 then
    return rest;
  end if;
  select * into one from private.rest_to_change(campaign, rest);
  if (one.found_rest).kind <> 'day' then
    raise exception 'A sleep ends at dawn. Nothing changed.' using errcode = 'GR427';
  elsif ends is null or ends <= one.now_seconds then
    raise exception 'That time is past. Nothing changed.' using errcode = 'GR427';
  elsif ends = (one.found_rest).ends_seconds then
    return rest;
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('town.restUntil');
  perform set_config('grimoire.event_reason', jsonb_build_object('rest', jsonb_build_object('who', (one.found_rest).actor_id))::text, true);
  update public.town_rests r set ends_seconds = ends where r.id = rest;
  perform private.end_coin_action();
  return rest;
end;
$$;
revoke execute on function public.set_town_rest_end(uuid, uuid, bigint) from public, anon;
grant execute on function public.set_town_rest_end(uuid, uuid, bigint) to authenticated, service_role;

-- The GM ends a rest early (twn-37): the day, or the night, that is not finished gives nothing (twn-63). Answers its row.
-- no-canary: its only answer is the id of a row that the GM named.
create function public.end_town_rest(campaign uuid, rest uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  one record;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if cardinality(private.request_targets('town_rests')) > 0 then
    return rest;
  end if;
  select * into one from private.rest_to_change(campaign, rest);
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('town.endRest');
  perform set_config('grimoire.event_reason', jsonb_build_object('rest', jsonb_build_object('who', (one.found_rest).actor_id))::text, true);
  update public.town_rests r set ended_by = 'gm', ended_seconds = one.now_seconds where r.id = rest;
  perform private.end_coin_action();
  return rest;
end;
$$;
revoke execute on function public.end_town_rest(uuid, uuid) from public, anon;
grant execute on function public.end_town_rest(uuid, uuid) to authenticated, service_role;

-- These characters leave the town with an expedition: their rests end now. For private.begin_expedition (#2272), which asks
-- who may do it and names the lines: they are its own request's, so its Undo opens the rests again.
create function private.end_town_rests(campaign uuid, actors uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  rest uuid;
begin
  for rest in
    select r.id from public.town_rests r where r.campaign_id = campaign and r.actor_id = any (actors) and r.ended_by is null and not r.undone order by r.id for update
  loop
    update public.town_rests r
    set ended_by = 'left', ended_seconds = coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = end_town_rests.campaign), 0)
    where r.id = rest;
  end loop;
end;
$$;
revoke execute on function private.end_town_rests(uuid, uuid[]) from public, anon, authenticated;

-- For the player of the character `who`: { mine, sleep, day }.
--   mine    the rest they are in: { id, kind, began, ends }, `ends` on the clock, for a sleep the next dawn; else null
--   sleep   when a sleep that begins now ends; null while they can't go to rest (they rest already, or have no room here)
--   day     the full day that they can choose: { ends, text }, in the book's words; null for none
-- Null for one who may not read, and for a character who is in no town. `as_player`: the GM reads as that character's player.
create function public.town_rest_for_players(campaign uuid, who uuid, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  town uuid;
  now_seconds bigint;
  rest public.town_rests;
  can boolean;
  full_day jsonb;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  town := (select w.town from private.town_where(campaign, who) w);
  if town is null then
    return null;
  end if;
  now_seconds := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = town_rest_for_players.campaign), 0);
  select * into rest from public.town_rests r where r.actor_id = who and r.town_id = town and r.ended_by is null and not r.undone;
  can := rest.id is null and private.town_to_rest_in(campaign, who) is not null;
  full_day := case when can then private.full_day_rest(campaign) end;
  return jsonb_build_object(
    'mine', case when rest.id is not null then jsonb_build_object('id', rest.id, 'kind', rest.kind, 'began', rest.began_seconds,
      'ends', coalesce(rest.ends_seconds, private.next_dawn_or_dusk(campaign, now_seconds, 'dawn'))) end,
    'sleep', case when can then private.next_dawn_or_dusk(campaign, now_seconds, 'dawn') end,
    'day', case when full_day is not null then jsonb_build_object('ends', private.full_day_end(campaign, now_seconds), 'text', full_day -> 'text') end);
end;
$$;
revoke execute on function public.town_rest_for_players(uuid, uuid, uuid) from public, anon;
grant execute on function public.town_rest_for_players(uuid, uuid, uuid) to authenticated, service_role;

-- For the GM: each character who rests in the town that they are in, [{ id, actor_id, town_id, kind, began, ends }].
create function public.town_rests_for_gm(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  next_dawn bigint;
begin
  if not private.is_gm(campaign) then
    return '[]'::jsonb;
  end if;
  next_dawn := private.next_dawn_or_dusk(campaign, coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = town_rests_for_gm.campaign), 0), 'dawn');
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'actor_id', a.id, 'town_id', r.town_id, 'kind', r.kind, 'began', r.began_seconds, 'ends', coalesce(r.ends_seconds, next_dawn)) order by a.created_at, a.id)
    from public.town_rests r join public.actors a on a.id = r.actor_id
    where r.campaign_id = campaign and r.ended_by is null and not r.undone and (select w.town from private.town_where(campaign, a.id) w) = r.town_id
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.town_rests_for_gm(uuid) from public, anon;
grant execute on function public.town_rests_for_gm(uuid) to authenticated, service_role;
