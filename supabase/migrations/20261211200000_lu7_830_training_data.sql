-- The level-up loop, LU7 (ticket #830; docs/specs/level-up-loop.md, Implementation Decisions "The data" (the LU7
-- lines) and "The commands"; rulings docs/design/rulings/level-up-loop-a-2026-12-08.md, lu-16 to lu-19, lu-25, lu-26,
-- lu-29 to lu-32): migration B, group 2. Training, the GM's mentors, the level-up record and a level the GM gave.
--   1. mentors: one row a person the GM has made a mentor of, or shown to players: a pack's person (`pack_id` and
--      `entry_id`, as place_rule_switches name a pack's location) or a character of the campaign (`actor_id`). It
--      carries the mentor's words as the GM saw them (name, the classes they train, their level, the level they train
--      to, where to find them), `from_pack` (the pack gives the person a mentor block, lu-16), `marked` (the GM's mark,
--      lu-19) and `shown` (the per-mentor "shown to players" flag, lu-16, as places keep theirs). The GM reads every
--      row; a player reads a row only once it is shown (hard rule 5: a hidden mentor and its place are the GM's alone),
--      and its log lines are the GM's alone.
--   2. trainings: one row a training asked for: the character, the level it trains for, the mentor (or none: alone),
--      the weeks, the cost (a coin map), the campaign clock when the GM allowed it (`started_clock`), its state
--      (asked, allowed, done) and the request it was asked in. The GM and the character's owner read it; its log lines
--      are theirs. Done is set when the level it trained for is taken (level.confirm), by a change the log does not
--      keep, so the Undo of that level leaves it done (lu-31). A training answered Not yet stays asked; its request
--      says Not yet.
--   3. level_ups: the level-up record, one row a level taken: the class (its place in actors.classes), the level, the
--      hit point roll and gain, the picks as the preview made them, the mentor and the training. The GM and the owner
--      read it. Undo of the level marks it undone and keeps it, so the preview reopens with its picks (lu-31).
--   4. given_levels: a level the GM gave (level.give, lu-29), with its reason, so the gate reader reads that level as
--      having no needs and the notice says "Level N · From the GM". The GM and the owner read it.
--   5. The request kind `training` (the scene driver's rule): the kind check starts from SL1's definition
--      (20261210230000_sl1_909_caller_ask.sql, branch scene-loop, which keeps `moveOn`); DM-C (20261211180000) adds no
--      request kind. SL1's trigger request_rules_on_insert_move_on and its read policy are left as they are.
--   6. The commands' functions, each a repeat-safe request:
--        public.give_level       level.give (the GM's): a given level and its reason; the character's XP raised to the
--                                level's start when below (the app works out the gains, lu-30).
--        public.ask_training     training.ask (the character's owner): the training, asked, and its request.
--        public.allow_training   training.allow (the GM's): the request answered Yes, the weeks started on the
--                                campaign clock, the cost taken from the character's purse (lu-17).
--        public.not_yet_training training.notYet (the GM's): the request answered No.
--        public.mark_mentor, public.unmark_mentor, public.show_mentor, public.hide_mentor: mentor.mark, mentor.unmark,
--                                mentor.show, mentor.hide (the GM's).
--        public.confirm_level    level.confirm (the character's owner, or the GM): the class's level up by one, the
--                                hit points and the figures the preview worked out, the level-up record, and the
--                                training done; one request (lu-26).
--   7. The actor guards let level.confirm through: a player may not otherwise change an approved character's level,
--      class or Max HP. One helper, private.level_confirm_through, says yes inside confirm_level for its character, and
--      during the owner's Undo of their own level.confirm line on that character. Four guards gain that one test, each
--      from its newest definition (named at each).
--   8. Nine rows in public.logged_commands (all Simple), five in public.undoable_makings, and the four tables in
--      public.undoable_tables.
-- What it changes, plainly. Adds four tables with their rules, policies and triggers, eleven functions and the rows
-- above. Replaces the requests' kind check (one kind added) and four guard functions (one test added to each). Drops,
-- renames and deletes no data; changes no existing row.

-- 1. The request kind `training` ---------------------------------------------------------------------------------------

-- From SL1's list (20261210230000_sl1_909_caller_ask.sql), `training` added.
alter table public.requests drop constraint requests_kind_check;
alter table public.requests add constraint requests_kind_check
  check (kind in ('describe', 'escapeRoll', 'secretActivity', 'buy', 'sell', 'lodging', 'askGm', 'moveOn', 'training')) not valid;

-- 2. Mentors -------------------------------------------------------------------------------------------------------------

create table public.mentors (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The person: a pack's person (the GM's pack and the person's own id in it), or a character of the campaign.
  pack_id uuid references public.packs (id) on delete cascade,
  entry_id text check (entry_id is null or entry_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$'),
  actor_id uuid references public.actors (id) on delete cascade,
  -- The pack gives the person a mentor block (lu-16); the GM marked the person a mentor (lu-19); shown to players.
  from_pack boolean not null default false,
  marked boolean not null default false,
  shown boolean not null default false,
  -- The mentor's words, as the GM saw them: what a player reads once shown (the pack's person is the GM's alone).
  name text not null check (length(btrim(name)) between 1 and 200),
  -- The classes they train: a list of class ids, or "any".
  classes jsonb not null check (classes = '"any"'::jsonb or (jsonb_typeof(classes) = 'array' and jsonb_array_length(classes) between 1 and 30)),
  level integer not null check (level between 1 and 100),
  trains_to integer check (trains_to is null or trains_to between 1 and 100),
  -- Where to find them, in words ("The Fenwatch keep, a day north"); empty when the GM gave none.
  place text not null default '' check (length(place) <= 200),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mentors_one_person check (
    (pack_id is not null and entry_id is not null and actor_id is null)
    or (pack_id is null and entry_id is null and actor_id is not null)
  )
);
-- One standing row a person.
create unique index mentors_one_a_person on public.mentors
  (campaign_id, coalesce(pack_id::text, ''), coalesce(entry_id, ''), coalesce(actor_id::text, '')) where not undone;
create index mentors_pack on public.mentors (pack_id);
create index mentors_actor on public.mentors (actor_id);

alter table public.mentors enable row level security;
grant select, update on public.mentors to authenticated;
grant select, insert, update, delete on public.mentors to service_role;

-- The GM reads every mentor; a member reads a mentor only once shown (hard rule 5).
create policy "mentors: the GM, and members once shown" on public.mentors
  for select to authenticated using (private.is_gm(campaign_id) or (shown and not undone and private.is_member(campaign_id)));
create policy "mentors: an undo by the GM" on public.mentors
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- Who the person is never changes; nothing but an undo changes `undone`.
create function private.mentor_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.name := btrim(new.name);
    new.place := btrim(new.place);
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.pack_id is distinct from old.pack_id
    or new.entry_id is distinct from old.entry_id or new.actor_id is distinct from old.actor_id
    or new.from_pack is distinct from old.from_pack
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.mentor_rules() from public, anon, authenticated;

create trigger check_copy_version before insert or update on public.mentors
  for each row execute function private.check_copy_version();
create trigger mentor_rules before update on public.mentors for each row
  when (not private.gone_account_cleared('public.mentors', to_jsonb(old), to_jsonb(new))) execute function private.mentor_rules();
create trigger mentor_rules_on_insert before insert on public.mentors
  for each row execute function private.mentor_rules();
-- Written only by the functions below (or put back by an undo), as party XP is (20261211050000_lu2_824_party_xp.sql).
create trigger mentors_by_functions before insert or update on public.mentors
  for each row execute function private.party_xp_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.mentors
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.mentors
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.mentors
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- A mentor's log lines are the GM's alone: they carry the row, a hidden one's place included (hard rule 5).
create function private.log_audience_mentors(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select 'gm'::text, null::uuid;
$$;
revoke execute on function private.log_audience_mentors(jsonb, jsonb) from public, anon, authenticated;

-- 3. Trainings -----------------------------------------------------------------------------------------------------------

create table public.trainings (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The level it trains for.
  level integer not null check (level between 2 and 100),
  -- The mentor (public.mentors) and their name as the player chose them; both empty: alone.
  mentor_id uuid,
  mentor_name text check (mentor_name is null or length(btrim(mentor_name)) between 1 and 200),
  weeks integer not null check (weeks between 1 and 520),
  -- The cost: a coin map ({ "<coin>": whole number }); {} when it costs nothing.
  cost jsonb not null default '{}'::jsonb,
  -- The campaign clock (seconds) when the GM allowed it: the weeks start there.
  started_clock bigint,
  state text not null default 'asked' check (state in ('asked', 'allowed', 'done')),
  -- The request it was asked in (public.requests, kind `training`).
  request_id uuid,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trainings_mentor_both check ((mentor_id is null) = (mentor_name is null)),
  constraint trainings_started check ((state = 'asked') = (started_clock is null))
);
create index trainings_actor on public.trainings (actor_id, created_at);
create index trainings_campaign on public.trainings (campaign_id, created_at);

alter table public.trainings enable row level security;
grant select, update on public.trainings to authenticated;
grant select, insert, update, delete on public.trainings to service_role;

-- The GM and the character's owner (private.owns_actor_of, 20261211050000_lu2_824_party_xp.sql).
create policy "trainings: the GM and the character's owner read" on public.trainings
  for select to authenticated using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));
-- An undo by the GM, or by the owner of their own ask.
create policy "trainings: an undo by the GM or the owner" on public.trainings
  for update to authenticated
  using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id))
  with check (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));

-- What it asked for never changes. Its state moves asked → allowed (allow_training, which starts the clock) and
-- allowed → done (confirm_level); an undo puts anything back.
create function private.training_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    if not private.is_coin_map(new.cost) then
      raise exception 'The cost is a whole number of each coin.';
    end if;
    new.state := 'asked';
    new.started_clock := null;
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.actor_id is distinct from old.actor_id
    or new.level is distinct from old.level or new.mentor_id is distinct from old.mentor_id
    or new.mentor_name is distinct from old.mentor_name or new.weeks is distinct from old.weeks
    or new.cost is distinct from old.cost or new.request_id is distinct from old.request_id
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting then
    if new.undone <> old.undone then
      raise exception 'That can''t be changed.';
    end if;
    if new.state is distinct from old.state
      and not ((old.state = 'asked' and new.state = 'allowed') or (old.state = 'allowed' and new.state = 'done')) then
      raise exception 'That can''t be changed.';
    end if;
    if new.started_clock is distinct from old.started_clock and not (old.state = 'asked' and new.state = 'allowed') then
      raise exception 'That can''t be changed.';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.training_rules() from public, anon, authenticated;

create trigger check_copy_version before insert or update on public.trainings
  for each row execute function private.check_copy_version();
create trigger training_rules before update on public.trainings for each row
  when (not private.gone_account_cleared('public.trainings', to_jsonb(old), to_jsonb(new))) execute function private.training_rules();
create trigger training_rules_on_insert before insert on public.trainings
  for each row execute function private.training_rules();
create trigger trainings_by_functions before insert or update on public.trainings
  for each row execute function private.party_xp_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.trainings
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert on public.trainings
  for each row execute function private.log_change();
-- Done (allowed → done, written by confirm_level) is not kept in the log, so the Undo of the level leaves the training
-- done and its cost spent (lu-31). Every other change is.
create trigger log_change_on_update after update on public.trainings
  for each row when (not (old.state = 'allowed' and new.state = 'done')) execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.trainings
  deferrable initially deferred for each row execute function private.tick_campaign_row();

-- A character's row's log lines are its owner's (and the GM's); a character no person owns, the GM's alone.
create function private.log_audience_of_character(this_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  carrier_owner_type text;
  carrier_owner uuid;
begin
  who_sees := 'gm';
  owner := null;
  select a.owner_type, a.owner_user_id into carrier_owner_type, carrier_owner
  from public.actors a where a.id = (this_row ->> 'actor_id')::uuid;
  if carrier_owner_type = 'user' and carrier_owner is not null then
    who_sees := 'owner';
    owner := carrier_owner;
  end if;
end;
$$;
revoke execute on function private.log_audience_of_character(jsonb) from public, anon, authenticated;

create function private.log_audience_trainings(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_of_character(coalesce(new_row, old_row)) a;
$$;
revoke execute on function private.log_audience_trainings(jsonb, jsonb) from public, anon, authenticated;

-- 4. The level-up record, and a level the GM gave -----------------------------------------------------------------------

create table public.level_ups (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The class levelled: its place in actors.classes.
  class_index integer not null check (class_index between 0 and 9),
  -- The level taken.
  level integer not null check (level between 2 and 100),
  -- The hit point roll as entered (none for a set gain), and the hit points it gave.
  hp_roll integer check (hp_roll is null or hp_roll between 0 and 999),
  hp_gain integer not null check (hp_gain between 0 and 999),
  -- The picks as the preview made them (docs/04-data-model.md, "Level-up record"), so Undo reopens it with them.
  picks jsonb not null default '{}'::jsonb check (jsonb_typeof(picks) = 'object' and length(picks::text) <= 8000),
  -- The mentor who trained it (none: alone, or no training) and the training.
  mentor_id uuid,
  mentor_name text check (mentor_name is null or length(btrim(mentor_name)) between 1 and 200),
  training_id uuid,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index level_ups_actor on public.level_ups (actor_id, created_at);
create index level_ups_campaign on public.level_ups (campaign_id, created_at);

create table public.given_levels (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  class_index integer not null check (class_index between 0 and 9),
  level integer not null check (level between 2 and 100),
  -- The GM's reason, as given (lu-28).
  reason text not null check (length(btrim(reason)) between 1 and 500),
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index given_levels_once on public.given_levels (actor_id, class_index, level) where not undone;
create index given_levels_campaign on public.given_levels (campaign_id, created_at);

alter table public.level_ups enable row level security;
grant select, update on public.level_ups to authenticated;
grant select, insert, update, delete on public.level_ups to service_role;
alter table public.given_levels enable row level security;
grant select, update on public.given_levels to authenticated;
grant select, insert, update, delete on public.given_levels to service_role;

create policy "level ups: the GM and the character's owner read" on public.level_ups
  for select to authenticated using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));
create policy "level ups: an undo by the GM or the owner" on public.level_ups
  for update to authenticated
  using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id))
  with check (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));
create policy "given levels: the GM and the character's owner read" on public.given_levels
  for select to authenticated using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));
create policy "given levels: an undo by the GM" on public.given_levels
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- A record is written once; nothing but an undo's mark changes after.
create function private.level_record_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'INSERT' then
    new.undone := false;
    new.created_by := (select auth.uid());
    return new;
  end if;
  if (to_jsonb(new) - array['undone', 'version', 'updated_at']) is distinct from (to_jsonb(old) - array['undone', 'version', 'updated_at']) then
    raise exception 'That can''t be changed.';
  end if;
  if not reverting and new.undone <> old.undone then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.level_record_rules() from public, anon, authenticated;

create trigger check_copy_version before insert or update on public.level_ups
  for each row execute function private.check_copy_version();
create trigger level_record_rules before update on public.level_ups for each row
  when (not private.gone_account_cleared('public.level_ups', to_jsonb(old), to_jsonb(new))) execute function private.level_record_rules();
create trigger level_record_rules_on_insert before insert on public.level_ups
  for each row execute function private.level_record_rules();
create trigger level_ups_by_functions before insert or update on public.level_ups
  for each row execute function private.party_xp_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.level_ups
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.level_ups
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.level_ups
  deferrable initially deferred for each row execute function private.tick_campaign_row();

create trigger check_copy_version before insert or update on public.given_levels
  for each row execute function private.check_copy_version();
create trigger level_record_rules before update on public.given_levels for each row
  when (not private.gone_account_cleared('public.given_levels', to_jsonb(old), to_jsonb(new))) execute function private.level_record_rules();
create trigger level_record_rules_on_insert before insert on public.given_levels
  for each row execute function private.level_record_rules();
create trigger given_levels_by_functions before insert or update on public.given_levels
  for each row execute function private.party_xp_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.given_levels
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.given_levels
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.given_levels
  deferrable initially deferred for each row execute function private.tick_campaign_row();

create function private.log_audience_level_ups(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_of_character(coalesce(new_row, old_row)) a;
$$;
revoke execute on function private.log_audience_level_ups(jsonb, jsonb) from public, anon, authenticated;
create function private.log_audience_given_levels(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_of_character(coalesce(new_row, old_row)) a;
$$;
revoke execute on function private.log_audience_given_levels(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('mentors'), ('trainings'), ('level_ups'), ('given_levels');

-- 5. The actor guards let level.confirm through -------------------------------------------------------------------------

-- Yes inside public.confirm_level for its own character (grimoire.levelling, set only there), and during an Undo of a
-- level.confirm line on this character by the person who wrote it (grimoire.reverting names the line being put back).
-- An Undo puts back only what that line changed, and confirm_level changes only the level, the class's level, the hit
-- points and the figures it was given.
create function private.level_confirm_through(actor uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  reverting text := nullif(current_setting('grimoire.reverting', true), '');
begin
  if nullif(current_setting('grimoire.levelling', true), '') = actor::text then
    return true;
  end if;
  if reverting is null or reverting !~ '^[0-9a-fA-F-]{36}$' then
    return false;
  end if;
  return exists (
    select 1 from public.events e
    where e.id = reverting::uuid and e.type = 'level.confirm' and e.target_table = 'actors' and e.target_id = actor
      and e.actor_user_id is not distinct from (select auth.uid())
  );
end;
$$;
revoke execute on function private.level_confirm_through(uuid) from public, anon;
grant execute on function private.level_confirm_through(uuid) to authenticated, service_role;

-- builds on: private.guard_actor_update from 20261026130000_m4b_draft.sql (the level test gains level.confirm's way)
create or replace function private.guard_actor_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id then
    raise exception 'A character can''t move to another campaign.' using errcode = '42501';
  end if;
  if private.is_gm(old.campaign_id) then
    return new;
  end if;
  if new.owner_type is distinct from old.owner_type
    or new.owner_user_id is distinct from old.owner_user_id
    or new.kind is distinct from old.kind
    or (new.company_id is distinct from old.company_id
        and nullif(current_setting('grimoire.joining', true), '') is distinct from old.id::text) then
    raise exception 'Only the GM can change a character''s owner, kind or company.' using errcode = '42501';
  end if;
  if new.review_note is distinct from old.review_note or new.review_sections is distinct from old.review_sections then
    raise exception 'Only the GM can write a review note.' using errcode = '42501';
  end if;
  if new.level is distinct from old.level and old.approval = 'approved' and not private.level_confirm_through(old.id) then
    raise exception 'Only the GM can change an approved character''s level.' using errcode = '42501';
  end if;
  if new.approval is distinct from old.approval
    and not (old.approval in ('rejected', 'draft') and new.approval = 'pending') then
    raise exception 'Only the GM can approve or reject characters.' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
    and not (new.status = 'archived' and old.status <> 'archived' and old.approval = 'approved') then
    raise exception 'Players can only remove (archive) an approved character; the GM restores it.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- builds on: private.guard_race_and_classes from 20261020130000_m1_race_and_classes.sql (classes: level.confirm's way)
create or replace function private.guard_race_and_classes() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_gm(old.campaign_id) then
    return new;
  end if;
  if old.approval = 'approved'
    and (new.classes is distinct from old.classes or new.race_ref is distinct from old.race_ref)
    and not (new.race_ref is not distinct from old.race_ref and private.level_confirm_through(old.id)) then
    raise exception 'Only the GM can change an approved character''s race or class.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- builds on: private.guard_class_race from 20261102312000_m5b_0c_class_race_guard_before_approval.sql (the same)
create or replace function private.guard_class_race() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.classes is not distinct from old.classes and new.race_ref is not distinct from old.race_ref then
    return new;
  end if;
  if (select auth.uid()) is null
    or nullif(current_setting('grimoire.reverting', true), '') is not null
    or private.is_gm(old.campaign_id)
    or old.approval <> 'approved'
    or (new.race_ref is not distinct from old.race_ref and private.level_confirm_through(old.id)) then
    return new;
  end if;
  raise exception 'Only the GM can change an approved character''s class or race.' using errcode = '42501';
end;
$$;

-- builds on: private.guard_rules_figures from 20261121100000_fix_rules_figures_undo_after_approval.sql (Max HP:
-- level.confirm's way; the scores stay the GM's)
create or replace function private.guard_rules_figures() returns trigger
language plpgsql set search_path = '' as $$
declare
  scores text[];
  key text;
begin
  if (select auth.uid()) is null
    or private.is_gm(old.campaign_id)
    or old.approval <> 'approved' then
    return new;
  end if;
  if new.hp_max is distinct from old.hp_max and not private.level_confirm_through(old.id) then
    raise exception 'Your GM approves a change to Max HP: send it from Edit.' using errcode = '42501';
  end if;
  if new.fields is not distinct from old.fields then
    return new;
  end if;
  scores := private.score_keys(old.campaign_id);
  foreach key in array scores loop
    if (coalesce(new.fields, '{}'::jsonb) -> key) is distinct from (coalesce(old.fields, '{}'::jsonb) -> key) then
      raise exception 'Your GM approves a change to a score: send it from Edit.' using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;
revoke execute on function private.guard_rules_figures() from public, anon, authenticated;

-- 6. The commands' functions ---------------------------------------------------------------------------------------------

-- A character's class level: the class at `class_at` in actors.classes (its `level`, or the character's when the class
-- has none). Null when there is no such class.
create function private.class_level_of(found public.actors, class_at integer) returns integer
language sql stable set search_path = '' as $$
  select case
    when jsonb_typeof(found.classes) <> 'array' or class_at is null or class_at < 0 or class_at >= jsonb_array_length(found.classes) then null
    when jsonb_typeof(found.classes -> class_at -> 'level') = 'number' then floor((found.classes -> class_at ->> 'level')::numeric)::integer
    else found.level
  end;
$$;
revoke execute on function private.class_level_of(public.actors, integer) from public, anon, authenticated;

-- level.give (lu-28 to lu-30): the GM gives a character its next level now, with a reason. The level is marked given,
-- so the gate reader reads it as having no needs; the character takes it through the preview as any level. `gains` is
-- one whole number a class (as xp.give's), raising the XP to the level's start when below (the app works it out from
-- the pack). A repeat of the request gives back its row.
create function public.give_level(campaign uuid, actor uuid, class_at integer, to_level integer, why text, gains jsonb default '[]'::jsonb)
returns public.given_levels
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('given_levels');
  found public.given_levels;
  hero public.actors;
  was integer;
begin
  if made is not null then
    select * into found from public.given_levels g where g.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(give_level.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(give_level.why, ''))) = 0 then
    raise exception 'Say why you give the level.';
  end if;
  if length(btrim(give_level.why)) > 500 then
    raise exception 'Say why in 500 characters or fewer.';
  end if;
  select * into hero from public.actors a where a.id = give_level.actor and a.campaign_id = give_level.campaign;
  if hero.id is null or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  was := private.class_level_of(hero, give_level.class_at);
  if was is null then
    raise exception 'That character has no such class.';
  end if;
  if give_level.to_level is distinct from was + 1 then
    raise exception 'A level is given one at a time: the next is level %.', was + 1;
  end if;
  if exists (
    select 1 from public.given_levels g
    where g.actor_id = give_level.actor and g.class_index = give_level.class_at and g.level = give_level.to_level and not g.undone
  ) then
    raise exception 'Level % is given already.', give_level.to_level;
  end if;
  insert into public.given_levels (campaign_id, actor_id, class_index, level, reason)
  values (give_level.campaign, give_level.actor, give_level.class_at, give_level.to_level, btrim(give_level.why))
  returning * into found;
  if give_level.gains is not null and jsonb_typeof(give_level.gains) = 'array' and jsonb_array_length(give_level.gains) > 0 then
    perform private.add_class_xp(give_level.campaign, give_level.actor, give_level.gains);
  end if;
  return found;
end;
$$;
revoke execute on function public.give_level(uuid, uuid, integer, integer, text, jsonb) from public, anon;
grant execute on function public.give_level(uuid, uuid, integer, integer, text, jsonb) to authenticated, service_role;

-- training.ask (lu-17): the character's owner asks the GM to train for a level, alone (no mentor) or with a mentor the
-- GM has shown, for so many weeks at a cost. Makes the training (asked) and its request (kind `training`, in Waiting
-- for you), in one request. Refused while another training of the character waits for the GM or runs. A repeat of the
-- request gives back its training.
create function public.ask_training(campaign uuid, actor uuid, to_level integer, weeks_count integer, coins jsonb,
  mentor uuid default null, body text default '')
returns public.trainings
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('trainings');
  found public.trainings;
  hero public.actors;
  chosen public.mentors;
  training_id uuid := gen_random_uuid();
  asked public.requests;
begin
  if made is not null then
    select * into found from public.trainings t where t.id = made;
    if found.id is null or not private.owns_actor_of(found.campaign_id, found.actor_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.owns_actor_of(ask_training.campaign, ask_training.actor) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into hero from public.actors a where a.id = ask_training.actor and a.campaign_id = ask_training.campaign;
  if hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'Only a character in play can ask.';
  end if;
  if ask_training.to_level is null or ask_training.to_level not between 2 and 100 then
    raise exception 'Which level is the training for?';
  end if;
  if ask_training.weeks_count is null or ask_training.weeks_count not between 1 and 520 then
    raise exception 'Training takes 1 to 520 weeks.';
  end if;
  if ask_training.coins is null or not private.is_coin_map(ask_training.coins) then
    raise exception 'The cost is a whole number of each coin.';
  end if;
  if length(coalesce(ask_training.body, '')) > 2000 then
    raise exception 'A request is at most 2000 characters.';
  end if;
  if ask_training.mentor is not null then
    select * into chosen from public.mentors m
    where m.id = ask_training.mentor and m.campaign_id = ask_training.campaign and m.shown and not m.undone;
    if chosen.id is null then
      raise exception 'That mentor isn''t one your GM has shown.';
    end if;
  end if;
  if exists (
    select 1 from public.trainings t
    left join public.requests r on r.id = t.request_id
    where t.actor_id = ask_training.actor and not t.undone
      and (t.state = 'allowed' or (t.state = 'asked' and r.status = 'waiting' and not r.undone))
  ) then
    raise exception 'A training is already asked for or under way.';
  end if;
  insert into public.requests (campaign_id, expedition_id, group_number, requester_id, actor_id, kind, direction, text, prompt)
  values (
    ask_training.campaign, private.expedition_under_way(ask_training.campaign),
    (select m.group_number from public.party_group_members m where m.campaign_id = ask_training.campaign and m.actor_id = ask_training.actor limit 1),
    (select auth.uid()), ask_training.actor, 'training', 'playerAsks', btrim(coalesce(ask_training.body, '')),
    jsonb_build_object('training', training_id, 'level', ask_training.to_level, 'weeks', ask_training.weeks_count,
      'cost', ask_training.coins, 'mentor', chosen.id, 'mentorName', chosen.name))
  returning * into asked;
  insert into public.trainings (id, campaign_id, actor_id, level, mentor_id, mentor_name, weeks, cost, request_id)
  values (training_id, ask_training.campaign, ask_training.actor, ask_training.to_level, chosen.id, chosen.name,
    ask_training.weeks_count, ask_training.coins, asked.id)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.ask_training(uuid, uuid, integer, integer, jsonb, uuid, text) from public, anon;
grant execute on function public.ask_training(uuid, uuid, integer, integer, jsonb, uuid, text) to authenticated, service_role;

-- A training the GM answers: found, the GM's, its request still waiting, from the copy the GM saw.
create function private.training_to_answer(training uuid, seen_version integer) returns public.trainings
language plpgsql security definer set search_path = '' as $$
declare
  found public.trainings;
  asked public.requests;
begin
  select * into found from public.trainings t where t.id = training_to_answer.training for update;
  if found.id is null or (select auth.uid()) is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.undone then
    raise exception 'That training was undone.';
  end if;
  select * into asked from public.requests r where r.id = found.request_id;
  if found.state <> 'asked' or asked.id is null or asked.undone or asked.status <> 'waiting' then
    raise exception 'That request was already %.', coalesce(nullif(asked.status, 'waiting'), 'answered');
  end if;
  if training_to_answer.seen_version is not null and training_to_answer.seen_version <> found.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  return found;
end;
$$;
revoke execute on function private.training_to_answer(uuid, integer) from public, anon, authenticated;

-- training.allow (lu-17): the GM allows it. The cost leaves the character's purse (refused, changing nothing, when the
-- purse is short: "Wren has 30 herons."); the weeks start on the campaign clock; the request is answered Yes. The
-- coin's line is a purse.remove of its own (its own request id and its words, "Training for level 4"), so the purse's
-- own Undo rules hold for it (20261114090000_dec_6b_purse_commands.sql): the GM's Undo of the Allow puts the training
-- and the request back, and the coin is put back by Undo on its own line. A repeat changes nothing.
create function public.allow_training(training uuid, seen_version integer default null)
returns public.trainings
language plpgsql security definer set search_path = '' as $$
declare
  found public.trainings;
  p public.purses;
begin
  select * into found from public.trainings t where t.id = allow_training.training;
  if found.id is not null and private.is_gm(found.campaign_id) and found.state <> 'asked' and not found.undone then
    return found;
  end if;
  found := private.training_to_answer(allow_training.training, allow_training.seen_version);
  if found.cost <> '{}'::jsonb then
    p := private.purse_of(found.campaign_id, found.actor_id, null);
    if p.id is null then
      raise exception 'That character has no purse.';
    end if;
    perform private.lock_purses(array[p.id]);
    perform set_config('grimoire.request_id', gen_random_uuid()::text, true);
    perform set_config('grimoire.event_type', 'purse.remove', true);
    perform set_config('grimoire.event_reason', format('Training for level %s', found.level), true);
    perform private.change_purse(private.purse_now(p.id), found.cost, -1);
    perform set_config('grimoire.request_id', '', true);
    perform private.end_coin_action();
  end if;
  update public.trainings t
  set state = 'allowed', started_clock = private.clock_now(t.campaign_id), version = coalesce(allow_training.seen_version, t.version)
  where t.id = found.id
  returning * into found;
  update public.requests r
  set status = 'answered', answer = jsonb_build_object('kind', 'yesNo', 'yes', true, 'turns', 0, 'note', '')
  where r.id = found.request_id;
  return found;
end;
$$;
revoke execute on function public.allow_training(uuid, integer) from public, anon;
grant execute on function public.allow_training(uuid, integer) to authenticated, service_role;

-- training.notYet (lu-17): the GM says Not yet: the request is answered No, with the GM's words if any. The training
-- stays asked; its request says Not yet. A repeat changes nothing.
create function public.not_yet_training(training uuid, note text default '', seen_version integer default null)
returns public.requests
language plpgsql security definer set search_path = '' as $$
declare
  found public.trainings;
  answered public.requests;
begin
  select * into found from public.trainings t where t.id = not_yet_training.training;
  if found.id is not null and private.is_gm(found.campaign_id) and private.repeated_request('requests', found.request_id) then
    select * into answered from public.requests r where r.id = found.request_id;
    return answered;
  end if;
  found := private.training_to_answer(not_yet_training.training, not_yet_training.seen_version);
  if length(coalesce(not_yet_training.note, '')) > 500 then
    raise exception 'Say it in 500 characters or fewer.';
  end if;
  update public.requests r
  set status = 'answered', answer = jsonb_build_object('kind', 'yesNo', 'yes', false, 'turns', 0, 'note', btrim(coalesce(not_yet_training.note, '')))
  where r.id = found.request_id
  returning * into answered;
  return answered;
end;
$$;
revoke execute on function public.not_yet_training(uuid, text, integer) from public, anon;
grant execute on function public.not_yet_training(uuid, text, integer) to authenticated, service_role;

-- A mentor as the GM's device sends it: who ({"packId", "entryId"} for a pack's person, or {"actorId"} for a character
-- of the campaign) and the words ({"name", "classes": [ids] or "any", "level", "trainsTo"?, "place"?}). Refused in
-- plain words when it does not fit. Returns the standing row for that person, if any (not locked).
create function private.mentor_person(campaign uuid, mentor jsonb, out pack uuid, out entry text, out actor uuid, out standing uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  if mentor is null or jsonb_typeof(mentor) <> 'object' then
    raise exception 'Say which person.';
  end if;
  if coalesce(mentor ->> 'actorId', '') ~ '^[0-9a-fA-F-]{36}$' and mentor ->> 'packId' is null and mentor ->> 'entryId' is null then
    actor := (mentor ->> 'actorId')::uuid;
    if not exists (select 1 from public.actors a where a.id = actor and a.campaign_id = campaign) then
      raise exception 'That person isn''t in this campaign.';
    end if;
  elsif coalesce(mentor ->> 'packId', '') ~ '^[0-9a-fA-F-]{36}$' and coalesce(mentor ->> 'entryId', '') ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$'
    and mentor ->> 'actorId' is null then
    pack := (mentor ->> 'packId')::uuid;
    entry := mentor ->> 'entryId';
    if not exists (select 1 from public.packs k where k.id = pack) then
      raise exception 'That person''s pack isn''t here.';
    end if;
  else
    raise exception 'Say which person.';
  end if;
  select m.id into standing from public.mentors m
  where m.campaign_id = campaign and not m.undone
    and m.pack_id is not distinct from pack and m.entry_id is not distinct from entry and m.actor_id is not distinct from actor;
end;
$$;
revoke execute on function private.mentor_person(uuid, jsonb) from public, anon, authenticated;

-- The mentor's words, checked: name, classes, level, trains to, place.
create function private.check_mentor_words(mentor jsonb) returns void
language plpgsql immutable set search_path = '' as $$
begin
  if length(btrim(coalesce(mentor ->> 'name', ''))) not between 1 and 200 then
    raise exception 'Say the mentor''s name, in 200 characters or fewer.';
  end if;
  if not (mentor -> 'classes' = '"any"'::jsonb or (
    jsonb_typeof(mentor -> 'classes') = 'array' and jsonb_array_length(mentor -> 'classes') between 1 and 30
    and not exists (
      select 1 from jsonb_array_elements(mentor -> 'classes') c
      where jsonb_typeof(c) <> 'string' or length(c #>> '{}') not between 1 and 120
    ))) then
    raise exception 'Say which classes the mentor trains.';
  end if;
  if jsonb_typeof(mentor -> 'level') <> 'number' or (mentor ->> 'level') !~ '^[0-9]{1,3}$' or (mentor ->> 'level')::integer not between 1 and 100 then
    raise exception 'A mentor''s level is a whole number from 1 to 100.';
  end if;
  if mentor -> 'trainsTo' is not null and jsonb_typeof(mentor -> 'trainsTo') <> 'null' and (
    jsonb_typeof(mentor -> 'trainsTo') <> 'number' or (mentor ->> 'trainsTo') !~ '^[0-9]{1,3}$'
    or (mentor ->> 'trainsTo')::integer not between 1 and 100) then
    raise exception 'The level a mentor trains to is a whole number from 1 to 100.';
  end if;
  if length(btrim(coalesce(mentor ->> 'place', ''))) > 200 then
    raise exception 'Say where to find them in 200 characters or fewer.';
  end if;
end;
$$;
revoke execute on function private.check_mentor_words(jsonb) from public, anon, authenticated;

-- mentor.mark (lu-19): the GM marks a person a mentor, with the classes they train and their level. A person already
-- on the list (a pack's mentor, or marked and unmarked before) is marked and its words brought up to date.
create function public.mark_mentor(campaign uuid, mentor jsonb)
returns public.mentors
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('mentors');
  found public.mentors;
  who record;
begin
  if made is not null then
    select * into found from public.mentors m where m.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(mark_mentor.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into who from private.mentor_person(mark_mentor.campaign, mark_mentor.mentor);
  perform private.check_mentor_words(mark_mentor.mentor);
  if who.standing is not null then
    update public.mentors m
    set marked = true, name = btrim(mark_mentor.mentor ->> 'name'), classes = mark_mentor.mentor -> 'classes',
      level = (mark_mentor.mentor ->> 'level')::integer, trains_to = (mark_mentor.mentor ->> 'trainsTo')::integer,
      place = btrim(coalesce(mark_mentor.mentor ->> 'place', ''))
    where m.id = who.standing
    returning * into found;
    return found;
  end if;
  insert into public.mentors (campaign_id, pack_id, entry_id, actor_id, marked, name, classes, level, trains_to, place)
  values (mark_mentor.campaign, who.pack, who.entry, who.actor, true, mark_mentor.mentor ->> 'name', mark_mentor.mentor -> 'classes',
    (mark_mentor.mentor ->> 'level')::integer, (mark_mentor.mentor ->> 'trainsTo')::integer, coalesce(mark_mentor.mentor ->> 'place', ''))
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.mark_mentor(uuid, jsonb) from public, anon;
grant execute on function public.mark_mentor(uuid, jsonb) to authenticated, service_role;

-- mentor.unmark: the GM takes the mark off; a person the GM marked (not a pack's mentor) is hidden from players too.
create function public.unmark_mentor(mentor uuid, seen_version integer default null)
returns public.mentors
language plpgsql security definer set search_path = '' as $$
declare
  found public.mentors;
begin
  select * into found from public.mentors m where m.id = unmark_mentor.mentor;
  if found.id is null or (select auth.uid()) is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.undone or not found.marked then
    if private.repeated_request('mentors', found.id) then
      return found;
    end if;
    raise exception 'That person isn''t marked as a mentor.';
  end if;
  update public.mentors m
  set marked = false, shown = m.shown and m.from_pack, version = coalesce(unmark_mentor.seen_version, m.version)
  where m.id = found.id
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.unmark_mentor(uuid, integer) from public, anon;
grant execute on function public.unmark_mentor(uuid, integer) to authenticated, service_role;

-- mentor.show (lu-16): the GM shows a mentor to players, with where to find them. A pack's mentor not on the list yet
-- joins it (`from_pack`), with the words the GM's device read from the pack; one already there is shown, its words
-- brought up to date.
create function public.show_mentor(campaign uuid, mentor jsonb)
returns public.mentors
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('mentors');
  found public.mentors;
  who record;
begin
  if made is not null then
    select * into found from public.mentors m where m.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(show_mentor.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into who from private.mentor_person(show_mentor.campaign, show_mentor.mentor);
  perform private.check_mentor_words(show_mentor.mentor);
  if who.standing is not null then
    update public.mentors m
    set shown = true, name = btrim(show_mentor.mentor ->> 'name'), classes = show_mentor.mentor -> 'classes',
      level = (show_mentor.mentor ->> 'level')::integer, trains_to = (show_mentor.mentor ->> 'trainsTo')::integer,
      place = btrim(coalesce(show_mentor.mentor ->> 'place', ''))
    where m.id = who.standing
    returning * into found;
    return found;
  end if;
  if who.pack is null then
    raise exception 'Mark them as a mentor first.';
  end if;
  insert into public.mentors (campaign_id, pack_id, entry_id, from_pack, shown, name, classes, level, trains_to, place)
  values (show_mentor.campaign, who.pack, who.entry, true, true, show_mentor.mentor ->> 'name', show_mentor.mentor -> 'classes',
    (show_mentor.mentor ->> 'level')::integer, (show_mentor.mentor ->> 'trainsTo')::integer, coalesce(show_mentor.mentor ->> 'place', ''))
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.show_mentor(uuid, jsonb) from public, anon;
grant execute on function public.show_mentor(uuid, jsonb) to authenticated, service_role;

-- mentor.hide: the GM hides a mentor from players again.
create function public.hide_mentor(mentor uuid, seen_version integer default null)
returns public.mentors
language plpgsql security definer set search_path = '' as $$
declare
  found public.mentors;
begin
  select * into found from public.mentors m where m.id = hide_mentor.mentor;
  if found.id is null or (select auth.uid()) is null or not private.is_gm(found.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if found.undone then
    raise exception 'That mentor was undone.';
  end if;
  if not found.shown then
    return found;
  end if;
  update public.mentors m set shown = false, version = coalesce(hide_mentor.seen_version, m.version)
  where m.id = found.id
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.hide_mentor(uuid, integer) from public, anon;
grant execute on function public.hide_mentor(uuid, integer) to authenticated, service_role;

-- level.confirm (lu-25, lu-26): the character's owner (or the GM) takes the next level of one class, as the preview
-- worked it out: the class's level and the character's up by one; the hit points up by the gain (Max HP and, when
-- kept, current HP); the figures the level changes (`figures`, merged into actors.fields; a score or a key the app keeps
-- for itself, `_…`, is refused); the level-up record with the hit point roll and the picks; and the training named, if
-- any, done. One request: one log line, one Undo, which puts the character back and marks the record undone, and leaves
-- the training done (lu-31). The gates and the XP are the app's to check (the database does not read the pack's XP
-- table or gates); every choice is made before Confirm (lu-25). A repeat of the request gives back its record.
create function public.confirm_level(campaign uuid, actor uuid, class_at integer, to_level integer, hp_gain integer,
  hp_roll integer default null, figures jsonb default '{}'::jsonb, picks jsonb default '{}'::jsonb, training uuid default null)
returns public.level_ups
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('level_ups');
  found public.level_ups;
  hero public.actors;
  trained public.trainings;
  was integer;
  scores text[];
begin
  if made is not null then
    select * into found from public.level_ups l where l.id = made;
    if found.id is null or not (private.is_gm(found.campaign_id) or private.owns_actor_of(found.campaign_id, found.actor_id)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null
    or not (private.is_gm(confirm_level.campaign) or private.owns_actor_of(confirm_level.campaign, confirm_level.actor)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into hero from public.actors a where a.id = confirm_level.actor and a.campaign_id = confirm_level.campaign for update;
  if hero.id is null or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  was := private.class_level_of(hero, confirm_level.class_at);
  if was is null then
    raise exception 'That character has no such class.';
  end if;
  if confirm_level.to_level is distinct from was + 1 or confirm_level.to_level > 100 then
    raise exception 'A level is taken one at a time: the next is level %.', was + 1;
  end if;
  if confirm_level.hp_gain is null or confirm_level.hp_gain not between 0 and 999
    or (confirm_level.hp_roll is not null and confirm_level.hp_roll not between 0 and 999) then
    raise exception 'Hit points are a whole number from 0 to 999.';
  end if;
  if confirm_level.figures is null or jsonb_typeof(confirm_level.figures) <> 'object' or length(confirm_level.figures::text) > 8000 then
    raise exception 'The level''s figures don''t fit.';
  end if;
  scores := private.score_keys(confirm_level.campaign);
  if exists (select 1 from jsonb_object_keys(confirm_level.figures) k where k = any (scores) or left(k, 1) = '_') then
    raise exception 'A level-up doesn''t change a score: your GM does, from Edit.';
  end if;
  if confirm_level.picks is null or jsonb_typeof(confirm_level.picks) <> 'object' or length(confirm_level.picks::text) > 8000 then
    raise exception 'The level''s picks don''t fit.';
  end if;
  if confirm_level.training is not null then
    select * into trained from public.trainings t where t.id = confirm_level.training for update;
    if trained.id is null or trained.actor_id <> confirm_level.actor or trained.undone or trained.level <> confirm_level.to_level
      or trained.state <> 'allowed' then
      raise exception 'That training isn''t for this level.';
    end if;
  end if;

  perform set_config('grimoire.levelling', confirm_level.actor::text, true);
  update public.actors a
  set level = a.level + 1,
    classes = jsonb_set(a.classes, array[confirm_level.class_at::text, 'level'], to_jsonb(confirm_level.to_level)),
    hp_max = case when a.hp_max is null then null else a.hp_max + confirm_level.hp_gain end,
    hp_current = case when a.hp_current is null then null else a.hp_current + confirm_level.hp_gain end,
    fields = case when confirm_level.figures = '{}'::jsonb then a.fields else coalesce(a.fields, '{}'::jsonb) || confirm_level.figures end
  where a.id = confirm_level.actor;
  insert into public.level_ups (campaign_id, actor_id, class_index, level, hp_roll, hp_gain, picks, mentor_id, mentor_name, training_id)
  values (confirm_level.campaign, confirm_level.actor, confirm_level.class_at, confirm_level.to_level, confirm_level.hp_roll,
    confirm_level.hp_gain, confirm_level.picks, trained.mentor_id, trained.mentor_name, trained.id)
  returning * into found;
  if trained.id is not null then
    update public.trainings t set state = 'done' where t.id = trained.id;
  end if;
  perform set_config('grimoire.levelling', '', true);
  return found;
end;
$$;
revoke execute on function public.confirm_level(uuid, uuid, integer, integer, integer, integer, jsonb, jsonb, uuid) from public, anon;
grant execute on function public.confirm_level(uuid, uuid, integer, integer, integer, integer, jsonb, jsonb, uuid) to authenticated, service_role;

-- 7. Logged commands and Undo ----------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values
  ('level.give', 'simple', true),
  ('training.ask', 'simple', false),
  ('training.allow', 'simple', true),
  ('training.notYet', 'simple', true),
  ('mentor.mark', 'simple', true),
  ('mentor.unmark', 'simple', true),
  ('mentor.show', 'simple', true),
  ('mentor.hide', 'simple', true),
  ('level.confirm', 'simple', false);

insert into public.undoable_makings (name) values ('level.give'), ('training.ask'), ('mentor.mark'), ('mentor.show'), ('level.confirm');
