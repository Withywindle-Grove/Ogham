-- An item left at a service of a town (#2265; docs/specs/town.md, TWN9, from "On an item"; L7, L8; twn-40, twn-64). Data and
-- logic only: the pop-ups come in a thread of their own.
--   1. public.town_left_items: one row for each item that a character left: where, for which service, what was paid, the day,
--      and the days that the GM sets. public.town_left_answers: the GM's words for it. WHO MAY READ THEM: nobody reads either
--      table. The owner's player and the GM ask the functions of 5; no answer to a player says that the GM wrote one before
--      its ready day (twn-40).
--   2. public.inventory_lines.left_item_id. A line at a service keeps its id, and so its state and every hidden fact of it,
--      but it is in no pack: actor_id and location_id are empty. So all that asks for the lines of a carrier (a load, a light,
--      a key, a fight, a list) leaves it out with no change of its own. private.guard_left_line holds it there: no command
--      changes, moves or uses it, the GM's neither, but those of 4.
--   3. Who reads: no table read holds such a line, and its line of the log is its owner's player's and the GM's.
--   4. The commands: service.leaveItem, service.setReady, service.notAvailable, service.collect. Each is the character's own
--      trade (L8), and what changes the GM's words alone tells the GM's devices alone.
--   5. The reads. None is a part of the Scene's reads: a pop-up asks when it opens.
--   6. Their Undo, whole or not at all: private.undo_left_item.
-- An item that came back stands by itself in the pack (private.stack_joinable): in a stack its answer would be lost.
-- builds on (calls, replaces nothing): private.inn_guest, private.pay_service, private.town_where, private.town_names_to,
-- private.town_service_rows, public.split_inventory_line, private.change_purse.
-- Replaces five functions, each with one change and the same signature, settings and rights: public.undo_request,
-- private.log_audience_inventory_lines, private.stack_joinable, private.service_row_for, public.pay_town_service. Makes the
-- read rule of public.inventory_lines again with one more condition, and its check on the carrier with one more column.
-- Drops, renames and deletes no data; changes no row.
-- Codes for the app, as a service has them: GR425 too little coin, GR426 another price, GR427 the service is not there now.

-- 1. The items and the answers --------------------------------------------------------------------------------------------

create table public.town_left_items (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- Whose it is, and who paid.
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- The settlement, the row there (a key of private.town_names, by the id it had then), the service, and its name then.
  town_id uuid not null references public.places (id) on delete cascade,
  place_key text not null check (length(place_key) between 1 and 440),
  service_ref text not null check (length(service_ref) between 1 and 900),
  service text not null check (length(service) between 1 and 200),
  -- What was paid; {} for nothing.
  price jsonb not null,
  -- The clock when it was left, and how many days it takes: null until the GM says.
  left_seconds bigint not null,
  ready_days integer check (ready_days between 0 and 999),
  -- There (null), or how it ended: its owner has it back, or the service was not available. The line that came back.
  ended_by text check (ended_by in ('collected', 'notAvailable')),
  ended_seconds bigint,
  line_id uuid,
  undone boolean not null default false,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint town_left_items_ended check ((ended_by is null) = (ended_seconds is null) and (ended_by is null) = (line_id is null))
);
create index town_left_items_actor on public.town_left_items (actor_id);
create index town_left_items_campaign on public.town_left_items (campaign_id);
create index town_left_items_town on public.town_left_items (town_id);
create index town_left_items_line on public.town_left_items (line_id) where line_id is not null;
create index town_left_items_author on public.town_left_items (created_by);
comment on table public.town_left_items is 'An item that a character left at a service of a town (#2265). Nobody reads it: public.left_items_for_players and public.left_items_for_gm do.';
comment on column public.town_left_items.line_id is 'The line that came back, when it did. No foreign key: a line that is dropped and put back by an Undo keeps its answer.';

create table public.town_left_answers (
  id uuid primary key references public.town_left_items (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  answer text not null default '' check (length(answer) <= 2000),
  updated_at timestamptz not null default now()
);
create index town_left_answers_campaign on public.town_left_answers (campaign_id);
comment on table public.town_left_answers is 'The GM''s words on an item left at a service (#2265), hidden from its owner until the ready day (twn-40). Nobody reads it; its lines of the log are the GM''s.';

alter table public.town_left_items enable row level security;
alter table public.town_left_answers enable row level security;
revoke all on public.town_left_items, public.town_left_answers from anon, authenticated;
grant select, insert, update, delete on public.town_left_items, public.town_left_answers to service_role;

-- 2. The line at a service ------------------------------------------------------------------------------------------------

alter table public.inventory_lines add column left_item_id uuid references public.town_left_items (id) on delete cascade;
create unique index inventory_lines_left_item on public.inventory_lines (left_item_id) where left_item_id is not null;
comment on column public.inventory_lines.left_item_id is 'The item is at a service of a town, in no pack (#2265): actor_id and location_id are empty then.';
alter table public.inventory_lines drop constraint inventory_lines_check;
alter table public.inventory_lines add constraint inventory_lines_check check (num_nonnulls(actor_id, location_id, left_item_id) = 1);

-- `grimoire.left_item`: the row whose item the commands of 4 and their Undo move now. With it on, a line that is made is made
-- at the service (a part of a stack). Everything else finds a line at a service gone, in the words of a line that is gone.
create function private.guard_left_line() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  moving uuid := nullif(current_setting('grimoire.left_item', true), '')::uuid;
begin
  if tg_op = 'INSERT' then
    if moving is not null then
      new.actor_id := null;
      new.location_id := null;
      new.container_line_id := null;
      new.equipped := false;
      new.left_item_id := moving;
    elsif new.left_item_id is not null then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return new;
  end if;
  if tg_op = 'DELETE' then
    -- With its owner, its town or its campaign, it goes.
    if old.left_item_id is null or old.left_item_id = moving
      or not exists (select 1 from public.town_left_items t join public.campaigns c on c.id = t.campaign_id where t.id = old.left_item_id) then
      return old;
    end if;
  elsif coalesce(old.left_item_id, new.left_item_id) is null or moving in (old.left_item_id, new.left_item_id)
    -- An account that is deleted leaves its rows with no author.
    or (to_jsonb(new) - array['updated_at', 'version', 'created_by']) = (to_jsonb(old) - array['updated_at', 'version', 'created_by']) then
    return new;
  end if;
  raise exception 'That item isn''t there any more.';
end;
$$;
revoke execute on function private.guard_left_line() from public, anon, authenticated;
create trigger guard_left_line before insert or update or delete on public.inventory_lines
  for each row execute function private.guard_left_line();

-- 3. Who reads ------------------------------------------------------------------------------------------------------------

-- As in 20261026130000_m4b_draft.sql, but the GM reads a line at a service by public.left_items_for_gm alone: a list of lines
-- would take it for the stash's. (No player's side of the rule matches it: it has no carrier.)
drop policy "inventory lines: read like the carrier" on public.inventory_lines;
create policy "inventory lines: read like the carrier" on public.inventory_lines
  for select to authenticated
  using (
    (private.is_gm(campaign_id) and left_item_id is null and (actor_id is null or not private.is_others_draft(actor_id)))
    or (
      private.is_member(campaign_id)
      and (
        location_id is not null
        or exists (
          select 1 from public.actors a
          where a.id = actor_id
            and (a.approval = 'approved' or (a.owner_type = 'user' and a.owner_user_id = (select auth.uid())))
        )
      )
    )
  );

-- The player of a character, as the reader of a line of the log; the GM alone where there is none.
create function private.log_audience_town_left_items(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select case when a.owner_type = 'user' then a.owner_user_id end into owner from public.actors a
  where a.id = (coalesce(new_row, old_row) ->> 'actor_id')::uuid;
  who_sees := case when owner is null then 'gm' else 'owner' end;
end;
$$;
revoke execute on function private.log_audience_town_left_items(jsonb, jsonb) from public, anon, authenticated;
create function private.log_audience_town_left_answers(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable set search_path = '' as $$ select * from private.log_audience_gm_only(); $$;
revoke execute on function private.log_audience_town_left_answers(jsonb, jsonb) from public, anon, authenticated;

-- As there, and: a line that is at a service now is its owner's.
-- builds on: private.log_audience_inventory_lines from 20261029160000_m5_intents.sql
create or replace function private.log_audience_inventory_lines(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  at_service public.town_left_items;
begin
  if coalesce(new_row, old_row) ->> 'left_item_id' is not null then
    select * into at_service from public.town_left_items t where t.id = (coalesce(new_row, old_row) ->> 'left_item_id')::uuid;
    select a.who_sees, a.owner into who_sees, owner from private.log_audience_town_left_items(null, to_jsonb(at_service)) a;
  else
    select a.who_sees, a.owner into who_sees, owner from private.audience_of_character((coalesce(new_row, old_row) ->> 'actor_id')::uuid) a;
  end if;
end;
$$;

create trigger refuse_when_retired before insert or update or delete on public.town_left_items
  for each row execute function private.refuse_when_retired();
create trigger refuse_when_retired before insert or update or delete on public.town_left_answers
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.town_left_items
  for each row execute function private.log_change();
-- The empty row that comes with an item is no line of the log.
create trigger log_change after update on public.town_left_answers
  for each row execute function private.log_change();
-- The campaign's signal, as every table has it; the GM's words send none (`grimoire.own_dawn`, private.write_left_answer).
create constraint trigger tick_campaign after insert or update or delete on public.town_left_items
  deferrable initially deferred for each row execute function private.tick_campaign_row();
create constraint trigger tick_campaign after insert or update or delete on public.town_left_answers
  deferrable initially deferred for each row when (coalesce(current_setting('grimoire.own_dawn', true), '') <> 'on')
  execute function private.tick_campaign_row();

insert into public.undoable_tables (name) values ('town_left_items'), ('town_left_answers');
insert into public.undoable_makings (name) values ('service.leaveItem');
insert into public.logged_commands (name, level, gm_only) values
  ('service.leaveItem', 'simple', false), ('service.setReady', 'simple', true), ('service.notAvailable', 'simple', true), ('service.collect', 'simple', false);

-- As there, and: the last condition.
-- builds on: private.stack_joinable from 20261230000020_km1_1869_conditions_stored.sql
create or replace function private.stack_joinable(line public.inventory_lines, moving boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select line.id is not null
    and line.approval = 'approved'
    and (moving or not line.equipped)
    and line.given_to is null
    and not line.charges_hidden and line.charges_left is null and line.charges_used = 0
    and not (coalesce(line.item_data, '{}'::jsonb) ? 'charges')
    and not line.needs_fuel and line.fuel_left_seconds is null
    -- KM1: a thing with a condition stands by itself.
    and line.conditions = '[]'::jsonb
    -- #2265: a thing that came back from a service keeps its answer, so it stands by itself too.
    and not exists (select 1 from public.town_left_items t where t.line_id = line.id and not t.undone)
    and not exists (
      select 1 from public.character_lights c
      where c.line_id = line.id and (c.lit_at is not null or c.left_seconds is not null)
    )
$$;

-- 4. The commands ---------------------------------------------------------------------------------------------------------

-- As there, but a line that works on an item is a line like the others: who calls says what it takes.
-- builds on: private.service_row_for from 20270102001820_town_2264_services.sql
create or replace function private.service_row_for(campaign uuid, actor uuid, entry_key text, ref text, sells boolean) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  gm boolean := private.is_gm(campaign);
  who public.actors := private.inn_guest(campaign, actor);
  tw public.places;
  spot text;
  line jsonb;
begin
  select w.spot into spot from private.town_where(campaign, actor) w;
  select p.* into tw from private.town_where(campaign, actor) w join public.places p on p.id = w.town;
  if tw.id is not null and (gm or exists (
    select 1 from private.town_names_to(tw, (select auth.uid())) n where n.entry_key = service_row_for.entry_key and n.listed
  )) then
    select r.value into line from jsonb_array_elements(private.town_service_rows(tw, entry_key) -> 'rows') r(value)
    where r.value ->> 'ref' = ref and private.line_may_open(r.value) and (gm or r.value -> 'shown' = 'true'::jsonb) and (r.value -> 'thing' = 'true'::jsonb) = sells;
  end if;
  if line is null then
    raise exception 'That isn''t here now. You paid nothing.' using errcode = 'GR427';
  end if;
  -- A common service is open from any place in the town; a merchant works where the merchant is.
  if not starts_with(entry_key, 'service:') and spot is distinct from entry_key then
    raise exception '% isn''t at that place.', who.name;
  end if;
  return line;
end;
$$;

-- As there, and: a service on an item is paid for with the item (public.leave_at_town_service).
-- no-canary: its only answer is the id of the character's own purse, and a refusal holds a price that they may read.
-- builds on: public.pay_town_service from 20270102001820_town_2264_services.sql
create or replace function public.pay_town_service(campaign uuid, actor uuid, entry_key text, ref text, how_many integer, seen_price jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  line jsonb;
  purse uuid;
begin
  before_now := private.request_targets('purses');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  if how_many is null or how_many not between 1 and 99 then
    raise exception 'You can pay for 1 to 99 at a time.';
  end if;
  line := private.service_row_for(campaign, actor, entry_key, ref, false);
  if line -> 'on_item' = 'true'::jsonb then
    raise exception 'This works on an item. Pick the item to leave. You paid nothing.';
  end if;
  purse := private.pay_service(actor, 'service.pay', line -> 'price', seen_price, how_many, jsonb_build_object('name', left(line ->> 'name', 120)));
  perform private.end_coin_action();
  perform private.end_own_trade(campaign, case when who.owner_type = 'user' then who.owner_user_id end);
  return purse;
end;
$$;

-- When an item is ready: the start of the day, as the header counts days, that is `ready_days` after the day it was left.
-- Null until the GM says.
create function private.left_ready_at(item public.town_left_items) returns bigint
language sql stable security definer set search_path = '' as $$
  select (div(item.left_seconds, u.day) + item.ready_days)::bigint * u.day
  from (select (private.campaign_units(item.campaign_id, private.campaign_rules_sets(item.campaign_id)) ->> 'day')::bigint as day) u;
$$;
revoke execute on function private.left_ready_at(public.town_left_items) from public, anon, authenticated;

-- The devices of the owner's player, and the GM's, read again; the campaign heard of the clock alone. Last, after every lock.
create function private.left_item_told(campaign uuid, actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.tick_person(campaign, p.id) from (
    select a.owner_user_id as id from public.actors a where a.id = left_item_told.actor and a.owner_type = 'user'
    union
    select m.user_id from public.members m where m.campaign_id = campaign and m.base_role = 'gm'
    order by 1
  ) p;
end;
$$;
revoke execute on function private.left_item_told(uuid, uuid) from public, anon, authenticated;

-- An item of a campaign of the person asking, there still, for the GM, or also for its owner's player. Locked.
create function private.left_item_for(item uuid, gm_only boolean) returns public.town_left_items
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  found public.town_left_items;
begin
  select * into found from public.town_left_items t where t.id = item;
  if found.id is null or not (private.is_gm(found.campaign_id) or (not gm_only and private.is_member(found.campaign_id) and exists (
    select 1 from public.actors a
    where a.id = found.actor_id and a.owner_type = 'user' and a.owner_user_id = (select auth.uid()) and a.approval = 'approved' and a.status = 'active'
  ))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select * into found from public.town_left_items t where t.id = item for update;
  return found;
end;
$$;
revoke execute on function private.left_item_for(uuid, boolean) from public, anon, authenticated;

-- What the log says of an item: whose, its name for players, and the service.
create function private.left_item_said(item public.town_left_items, line_name text) returns text
language sql immutable set search_path = '' as $$
  select jsonb_build_object('left', jsonb_build_object('who', item.actor_id, 'item', left(private.plain_link_text(line_name), 120), 'service', left(item.service, 120)))::text;
$$;
revoke execute on function private.left_item_said(public.town_left_items, text) from public, anon, authenticated;

-- `actor` pays for the service `ref` on an item, and leaves the item `line` there; of a stack, one. All of it in one request,
-- or nothing changes. Answers the row; the same request twice leaves one item and pays once.
create function public.leave_at_town_service(campaign uuid, actor uuid, entry_key text, ref text, line uuid, seen_price jsonb, seen_version integer default null) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  who public.actors := private.inn_guest(campaign, actor);
  before_now uuid[];
  service jsonb;
  thing public.inventory_lines;
  made public.town_left_items;
begin
  before_now := private.request_targets('town_left_items');
  if cardinality(before_now) > 0 then
    return before_now[1];
  end if;
  service := private.service_row_for(campaign, actor, entry_key, ref, false);
  if service -> 'on_item' is distinct from 'true'::jsonb then
    raise exception 'This service takes no item. You paid nothing.';
  end if;
  -- The purse, then the item: the order of public.character_dies.
  perform private.lock_purses(array(select p.id from public.purses p where p.actor_id = actor));
  select l.* into thing from public.inventory_lines l where l.id = line and l.campaign_id = campaign for update;
  if thing.id is null or thing.actor_id is distinct from actor or thing.approval <> 'approved' or thing.qty < 1 then
    raise exception 'That item isn''t there any more. You paid nothing.';
  elsif seen_version is not null and seen_version <> thing.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  elsif exists (select 1 from public.inventory_lines l where l.container_line_id = thing.id) then
    raise exception 'There are things in it. Take them out first. You paid nothing.';
  elsif exists (select 1 from public.character_lights c where c.line_id = thing.id and c.lit_at is not null) then
    raise exception 'It''s lit. Put it out first. You paid nothing.';
  end if;

  made.actor_id := actor;
  made.service := left(service ->> 'name', 200);
  perform private.pay_service(actor, 'service.leaveItem', service -> 'price', seen_price, 1,
    jsonb_build_object('name', left(service ->> 'name', 120)) || (private.left_item_said(made, thing.name)::jsonb));
  insert into public.town_left_items (campaign_id, actor_id, town_id, place_key, service_ref, service, price, left_seconds, created_by)
  select campaign, actor, w.town, entry_key, ref, made.service,
    (select coalesce(jsonb_object_agg(c.key, c.value), '{}'::jsonb) from jsonb_each(service -> 'price') c where (c.value #>> '{}')::numeric > 0),
    private.clock_now(campaign), (select auth.uid())
  from private.town_where(campaign, actor) w
  returning * into made;
  insert into public.town_left_answers (id, campaign_id) values (made.id, campaign);
  perform set_config('grimoire.left_item', made.id::text, true);
  if thing.qty > 1 then
    perform public.split_inventory_line(thing.id, 1);
  else
    update public.inventory_lines l set actor_id = null, container_line_id = null, equipped = false, left_item_id = made.id where l.id = thing.id;
  end if;
  perform set_config('grimoire.left_item', '', true);
  perform private.end_coin_action();
  perform private.left_item_told(campaign, actor);
  return made.id;
end;
$$;
-- no-canary: its only answer is the id of the new row, and a refusal holds a price that they may read.
revoke execute on function public.leave_at_town_service(uuid, uuid, text, text, uuid, jsonb, integer) from public, anon;
grant execute on function public.leave_at_town_service(uuid, uuid, text, text, uuid, jsonb, integer) to authenticated, service_role;

-- The GM says how many days it takes (null: not yet) and what the answer is ('' for none), while the item is there. Both as
-- they are from now on. Words that change alone make no line, no signal and no time of change that a player reads.
-- no-canary: the GM's alone; it answers the id that it was given.
create function public.set_left_item(item uuid, days integer, answer text) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  there public.town_left_items := private.left_item_for(item, true);
  words text := btrim(coalesce(answer, ''), E' \t\r\n');
begin
  perform private.hold_request();
  if private.repeated_request('town_left_items', item) or private.repeated_request('town_left_answers', item) then
    return item;
  end if;
  if there.undone or there.ended_by is not null then
    raise exception 'That item isn''t at a service any more.';
  elsif days not between 0 and 999 then
    raise exception 'The days are a whole number from 0 to 999.';
  elsif length(words) > 2000 then
    raise exception 'The answer is too long. It can have 2,000 characters.';
  end if;
  perform private.begin_coin_action('service.setReady');
  perform set_config('grimoire.event_reason', private.left_item_said(there, (select l.name from public.inventory_lines l where l.left_item_id = item)), true);
  if days is distinct from there.ready_days then
    perform set_config('grimoire.own_trade', 'on', true);
    update public.town_left_items t set ready_days = days, updated_at = now() where t.id = item;
    perform private.left_item_told(there.campaign_id, there.actor_id);
  end if;
  perform private.write_left_answer(there, words);
  perform private.end_coin_action();
  return item;
end;
$$;
revoke execute on function public.set_left_item(uuid, integer, text) from public, anon;
grant execute on function public.set_left_item(uuid, integer, text) to authenticated, service_role;

-- The GM's words, written with no sign to the campaign (`grimoire.own_dawn`, as a dawn's lines have it) but to the GM's own
-- devices.
create function private.write_left_answer(item public.town_left_items, words text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.own_dawn', 'on', true);
  update public.town_left_answers t set answer = words, updated_at = now() where t.id = item.id and t.answer <> words;
  perform set_config('grimoire.own_dawn', '', true);
  perform private.left_item_told(item.campaign_id, null);
end;
$$;
revoke execute on function private.write_left_answer(public.town_left_items, text) from public, anon, authenticated;

-- The item goes back: to its owner's pack, in no container and not made ready; to the stash for an owner who carries nothing
-- any more. `ended`: how it ended. Under the caller's command and words.
create function private.give_left_item_back(item public.town_left_items, ended text, stash uuid) returns void
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  line uuid;
begin
  select l.id into line from public.inventory_lines l where l.left_item_id = item.id for update;
  if line is null then
    raise exception 'That item isn''t there any more.';
  end if;
  perform set_config('grimoire.left_item', item.id::text, true);
  update public.inventory_lines l set left_item_id = null, actor_id = case when stash is null then item.actor_id end, location_id = stash where l.id = line;
  perform set_config('grimoire.left_item', '', true);
  update public.town_left_items t set ended_by = ended, ended_seconds = private.clock_now(item.campaign_id), line_id = line, updated_at = now() where t.id = item.id;
end;
$$;
revoke execute on function private.give_left_item_back(public.town_left_items, text, uuid) from public, anon, authenticated;

-- Not available: the coins and the item go back to the owner, in one step.
-- no-canary: the GM's alone; it answers the id that it was given.
create function public.refuse_left_item(item uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  there public.town_left_items;
  purse uuid;
begin
  perform private.hold_request();
  select p.id into purse from public.town_left_items t join public.purses p on p.actor_id = t.actor_id where t.id = item and private.is_gm(t.campaign_id);
  perform private.lock_purses(array[purse]);
  there := private.left_item_for(item, true);
  if private.repeated_request('town_left_items', item) then
    return item;
  end if;
  if there.undone or there.ended_by is not null then
    raise exception 'That item isn''t at a service any more.';
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('service.notAvailable');
  perform set_config('grimoire.event_reason', (private.left_item_said(there, (select l.name from public.inventory_lines l where l.left_item_id = item))::jsonb
    || jsonb_build_object('paid', jsonb_build_object('who', there.actor_id, 'name', left(there.service, 120), 'count', 1, 'sum', there.price)))::text, true);
  if there.price <> '{}'::jsonb then
    perform private.change_purse(private.purse_now(purse), there.price, 1);
  end if;
  perform private.give_left_item_back(there, 'notAvailable', null);
  perform private.end_coin_action();
  perform private.left_item_told(there.campaign_id, there.actor_id);
  return item;
end;
$$;
revoke execute on function public.refuse_left_item(uuid) from public, anon;
grant execute on function public.refuse_left_item(uuid) to authenticated, service_role;

-- Whether the owner stands where their item is: a common service is anywhere in the town; a place's own, at the place. A
-- place that is not named to them now (the pack took it away, or the GM closed it) can't be gone to, so the town is enough.
create function private.at_left_item(item public.town_left_items) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  owner uuid := (select a.owner_user_id from public.actors a where a.id = item.actor_id and a.owner_type = 'user');
  tw public.places;
  at_town uuid;
  at_spot text;
  place text;
begin
  select w.town, w.spot into at_town, at_spot from private.town_where(item.campaign_id, item.actor_id) w;
  if at_town is distinct from item.town_id then
    return false;
  end if;
  select * into tw from public.places p where p.id = item.town_id;
  place := private.town_key_now(tw, item.place_key);
  return starts_with(place, 'service:') or at_spot is not distinct from place
    or not exists (select 1 from private.town_names_to(tw, owner) n where n.entry_key = place and n.listed);
end;
$$;
revoke execute on function private.at_left_item(public.town_left_items) from public, anon, authenticated;

-- The item goes back in its owner's pack: by their player from the ready day on, where the item is; by the GM at any time and
-- from anywhere, and into the Party stash when the owner is dead or out of play. Answers the line.
-- no-canary: it answers the id of the owner's own line.
create function public.collect_left_item(item uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  there public.town_left_items := private.left_item_for(item, false);
  who public.actors;
  stash uuid;
begin
  perform private.hold_request();
  if private.repeated_request('town_left_items', item) then
    return (select t.line_id from public.town_left_items t where t.id = item);
  end if;
  if there.undone or there.ended_by is not null then
    raise exception 'That item isn''t at a service any more.';
  end if;
  select * into who from public.actors a where a.id = there.actor_id;
  if not private.is_gm(there.campaign_id) then
    if not coalesce(private.left_ready_at(there) <= private.clock_now(there.campaign_id), false) then
      raise exception 'It isn''t ready yet.';
    elsif not private.at_left_item(there) then
      raise exception '% isn''t at that place.', who.name;
    end if;
  elsif who.status in ('dead', 'retired', 'archived') then
    select l.id into stash from public.locations l where l.campaign_id = there.campaign_id and l.kind = 'stash' order by l.id limit 1;
  end if;
  perform set_config('grimoire.own_trade', 'on', true);
  perform private.begin_coin_action('service.collect');
  perform set_config('grimoire.event_reason', private.left_item_said(there, (select l.name from public.inventory_lines l where l.left_item_id = item)), true);
  perform private.give_left_item_back(there, 'collected', stash);
  perform private.end_coin_action();
  if stash is not null then
    -- Everyone reads the stash: their devices hear that something changed, and no line says where it came from.
    perform set_config('grimoire.own_trade', '', true);
    perform private.tick_campaign(there.campaign_id);
  end if;
  perform private.left_item_told(there.campaign_id, there.actor_id);
  return (select t.line_id from public.town_left_items t where t.id = item);
end;
$$;
revoke execute on function public.collect_left_item(uuid) from public, anon;
grant execute on function public.collect_left_item(uuid) to authenticated, service_role;

-- 5. The reads ------------------------------------------------------------------------------------------------------------

-- What the character `who` left in the town where they stand, the first left first, for their player: { id, key, ref, service,
-- item, ready_at, ready, here, answer }. `item`: its name for players. `ready_at`: when its day starts, null until the GM says.
-- `here`: they can collect it where they stand. `answer`: from the ready day on, '' when there is none; before it null, and
-- nothing tells whether the GM wrote one. `as_player`: the GM reads as that character's player.
create function public.left_items_for_players(campaign uuid, who uuid, as_player uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  reader uuid := case when as_player is null then (select auth.uid()) when private.is_gm(campaign) then as_player end;
  tw public.places;
  now_at bigint;
begin
  if not exists (
    select 1 from public.actors a join public.members m on m.campaign_id = a.campaign_id and m.user_id = reader
    where a.id = who and a.campaign_id = campaign and a.owner_type = 'user' and a.owner_user_id = reader
      and a.kind = 'pc' and a.approval = 'approved' and a.status = 'active'
  ) then
    return null;
  end if;
  select p.* into tw from private.town_where(campaign, who) w join public.places p on p.id = w.town;
  now_at := (select c.seconds from public.campaign_clocks c where c.campaign_id = left_items_for_players.campaign);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'key', private.town_key_now(tw, t.place_key), 'ref', t.service_ref, 'service', t.service,
      'item', private.plain_link_text(l.name), 'ready_at', r.ready_at, 'ready', r.ready, 'here', private.at_left_item(t),
      'answer', case when r.ready then (select w.answer from public.town_left_answers w where w.id = t.id) end) order by t.created_at, t.id)
    from public.town_left_items t
    join public.inventory_lines l on l.left_item_id = t.id
    cross join lateral (select private.left_ready_at(t) as ready_at, coalesce(private.left_ready_at(t) <= coalesce(now_at, 0), false) as ready) r
    where t.actor_id = who and t.town_id = tw.id and t.ended_by is null and not t.undone
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.left_items_for_players(uuid, uuid, uuid) from public, anon;
grant execute on function public.left_items_for_players(uuid, uuid, uuid) to authenticated, service_role;

-- Everything that is at a service now, in every town of the campaign, for its GM: { id, actor_id, town_id, key, ref, service,
-- note, price, item, true_name, pack, entry, line_id, left_seconds, ready_days, ready_at, ready, answer }. `note`: the book's
-- words on the service as it is now. `true_name`: of an item that players know by its face alone. `pack` and `entry`: whose
-- words the item opens.
create function public.left_items_for_gm(campaign uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_variable
declare
  now_at bigint;
begin
  if (select auth.uid()) is null or not private.is_gm(campaign) then
    return null;
  end if;
  now_at := coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = left_items_for_gm.campaign), 0);
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', t.id, 'actor_id', t.actor_id, 'town_id', t.town_id, 'key', private.town_key_now(tw, t.place_key), 'ref', t.service_ref,
      'service', t.service, 'note', coalesce(s.note, ''), 'price', t.price, 'item', private.plain_link_text(l.name),
      'true_name', case when not l.identified then private.plain_link_text(coalesce(private.entry_whole(e.id) ->> 'name', e.name)) end, 'pack', l.source_pack_id, 'entry', l.source_entry_id, 'line_id', l.id,
      'left_seconds', t.left_seconds, 'ready_days', t.ready_days, 'ready_at', private.left_ready_at(t), 'ready', coalesce(private.left_ready_at(t) <= now_at, false),
      'answer', w.answer) order by t.created_at, t.id)
    from public.town_left_items t
    join public.places tw on tw.id = t.town_id
    join public.inventory_lines l on l.left_item_id = t.id
    join public.town_left_answers w on w.id = t.id
    left join public.library_entries e on e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id
    left join lateral (
      select r.value ->> 'note' as note from jsonb_array_elements(private.town_service_rows(tw, private.town_key_now(tw, t.place_key)) -> 'rows') r(value)
      where r.value ->> 'ref' = t.service_ref limit 1
    ) s on true
    where t.campaign_id = campaign and t.ended_by is null and not t.undone
  ), '[]'::jsonb);
end;
$$;
revoke execute on function public.left_items_for_gm(uuid) from public, anon;
grant execute on function public.left_items_for_gm(uuid) to authenticated, service_role;

-- The answers that came back with items: { line_id, service, answer }. An answer stays with its item: the player of the
-- character who carries it now reads it, whoever left it, and nobody reads one in the stash but the GM. A clock that is back
-- before the ready day hides it again.
create function public.left_item_answers(campaign uuid, as_player uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('line_id', l.id, 'service', t.service, 'answer', w.answer) order by t.created_at, t.id), '[]'::jsonb)
  from public.town_left_items t
  join public.town_left_answers w on w.id = t.id and w.answer <> ''
  join public.inventory_lines l on l.id = t.line_id and l.left_item_id is null
  left join public.actors a on a.id = l.actor_id
  where t.campaign_id = left_item_answers.campaign and t.ended_by = 'collected' and not t.undone
    and private.is_member(t.campaign_id)
    and case when private.is_gm(t.campaign_id) and as_player is null then true
      else a.approval = 'approved' and a.owner_type = 'user' and a.owner_user_id = case when as_player is null then (select auth.uid()) when private.is_gm(t.campaign_id) then as_player end
        and private.left_ready_at(t) <= coalesce((select c.seconds from public.campaign_clocks c where c.campaign_id = t.campaign_id), 0) end;
$$;
revoke execute on function public.left_item_answers(uuid, uuid) from public, anon;
grant execute on function public.left_item_answers(uuid, uuid) to authenticated, service_role;

-- 6. The Undo -------------------------------------------------------------------------------------------------------------

-- Whether a line of the log belongs to one of the four commands, or to an Undo of one.
create function private.is_left_item_line(event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events asked join public.events e on e.id = coalesce(asked.reverts_event_id, asked.id)
    where asked.id = is_left_item_line.event_id and e.type in ('service.leaveItem', 'service.setReady', 'service.notAvailable', 'service.collect')
  );
$$;
revoke execute on function private.is_left_item_line(uuid) from public, anon;
grant execute on function private.is_left_item_line(uuid) to authenticated, service_role;

-- Whole, while everything stands as the command left it: the coins, the item where it was (a part of a stack goes back into
-- it), the days and the words. By the GM, or by who did it while the character is theirs. Leaving an item is undone also when
-- the GM wrote an answer: a refusal would tell that there is one. The words stay with the row.
create function private.undo_left_item(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  item public.town_left_items;
  lines uuid[];
  change public.events;
  now_row jsonb;
  was public.inventory_lines;
  words_alone boolean := true;
  to_stash boolean := false;
begin
  select * into picked from public.events e where e.id = event_id;
  select t.* into item from public.town_left_items t
  join public.events e on e.target_id = t.id and e.target_table in ('town_left_items', 'town_left_answers')
  where e.campaign_id = picked.campaign_id and (e.id = picked.id or (e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id))
  limit 1;
  if item.id is null or not (private.is_gm(picked.campaign_id) or (
    private.is_member(picked.campaign_id) and picked.actor_user_id = (select auth.uid()) and exists (
      select 1 from public.actors a where a.id = item.actor_id and a.owner_type = 'user' and a.owner_user_id = (select auth.uid()) and a.approval = 'approved'
    )
  )) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  elsif picked.reverts_event_id is not null then
    raise exception 'That Undo can''t be undone. Do it again instead.';
  end if;
  select array_agg(e.id order by e.seq desc) into lines from public.events e
  where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id and e.actor_user_id is not distinct from picked.actor_user_id and e.reverts_event_id is null;

  -- Locked in the order of the commands: the purse, the row, the lines.
  perform private.lock_purses(array(select e.target_id from public.events e where e.id = any (lines) and e.target_table = 'purses'));
  select * into item from public.town_left_items t where t.id = item.id for update;
  perform 1 from public.inventory_lines l
  where l.id in (select e.target_id from public.events e where e.id = any (lines) and e.target_table = 'inventory_lines') order by l.id for update;
  if exists (select 1 from public.events r where r.reverts_event_id = any (lines)) then
    raise exception 'That was already undone.';
  end if;
  for change in select * from public.events e where e.id = any (lines) loop
    execute format('select to_jsonb(t) from public.%I t where t.id = $1', change.target_table) into now_row using change.target_id;
    if now_row is null or item.undone
      or exists (select 1 from jsonb_each(change.after) a where a.key not in ('updated_at', 'created_at', 'created_by') and now_row -> a.key is distinct from a.value)
      or (change.target_table = 'inventory_lines' and (
        exists (select 1 from public.inventory_lines c where c.container_line_id = change.target_id)
        or exists (select 1 from public.character_lights c where c.line_id = change.target_id and c.lit_at is not null)
        or exists (
          select 1 from public.events e
          where e.campaign_id = change.campaign_id and e.target_table in ('inventory_lines', 'inventory_line_secrets') and e.target_id = change.target_id
            and e.seq > change.seq and not (e.id = any (lines)) and e.reverts_event_id is null and not private.event_undone(e.id)
        )
      ))
      or (picked.type = 'service.setReady' and item.ended_by is not null) then
      raise exception 'That''s changed since. Undo the later change first.';
    end if;
    words_alone := words_alone and change.target_table = 'town_left_answers';
    to_stash := to_stash or change.after ->> 'location_id' is not null;
  end loop;

  if not words_alone then
    perform set_config('grimoire.own_trade', 'on', true);
  end if;
  perform set_config('grimoire.request_id', gen_random_uuid()::text, true), set_config('grimoire.event_type', 'event.undo', true),
    set_config('grimoire.left_item', item.id::text, true);
  for change in select * from public.events e where e.id = any (lines) order by e.seq desc loop
    perform set_config('grimoire.reverting', change.id::text, true);
    if change.target_table = 'town_left_answers' then
      perform private.write_left_answer(item, change.before ->> 'answer');
    elsif change.target_table = 'inventory_lines' and change.before is null then
      delete from public.inventory_lines l where l.id = change.target_id;
    elsif change.target_table = 'inventory_lines' then
      select r.* into was from public.inventory_lines l cross join lateral jsonb_populate_record(l, change.before) r where l.id = change.target_id;
      -- The bag it was in is no longer there.
      if was.container_line_id is not null and not exists (
        select 1 from public.inventory_lines c where c.id = was.container_line_id and c.actor_id is not distinct from was.actor_id and c.location_id is not distinct from was.location_id
      ) then
        raise exception 'That''s changed since. Undo the later change first.';
      end if;
      update public.inventory_lines l set actor_id = was.actor_id, location_id = was.location_id, left_item_id = was.left_item_id, container_line_id = was.container_line_id,
        equipped = was.equipped, mode_id = was.mode_id, qty = was.qty
      where l.id = change.target_id;
    elsif change.target_table = 'purses' then
      update public.purses p set coins = change.before -> 'coins' where p.id = change.target_id;
    elsif change.before is null then
      update public.town_left_items t set undone = true, updated_at = now() where t.id = item.id;
    else
      update public.town_left_items t set
        ready_days = case when change.before ? 'ready_days' then (change.before ->> 'ready_days')::integer else t.ready_days end,
        ended_by = case when change.before ? 'ended_by' then change.before ->> 'ended_by' else t.ended_by end,
        ended_seconds = case when change.before ? 'ended_seconds' then (change.before ->> 'ended_seconds')::bigint else t.ended_seconds end,
        line_id = case when change.before ? 'line_id' then (change.before ->> 'line_id')::uuid else t.line_id end,
        updated_at = now()
      where t.id = item.id;
    end if;
  end loop;
  perform set_config('grimoire.reverting', '', true), set_config('grimoire.request_id', '', true), set_config('grimoire.event_type', '', true), set_config('grimoire.left_item', '', true);
  if to_stash then
    perform set_config('grimoire.own_trade', '', true);
    perform private.tick_campaign(item.campaign_id);
  end if;
  if not words_alone then
    perform private.left_item_told(item.campaign_id, item.actor_id);
  end if;
end;
$$;
revoke execute on function private.undo_left_item(uuid) from public, anon;
grant execute on function private.undo_left_item(uuid) to authenticated, service_role;

-- As there, and: the first branch.
-- builds on: public.undo_request(uuid) from 20270102001700_town_2258_pay_any_coins.sql
create or replace function public.undo_request(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
begin
  -- Only an entry this person can see (the events reading rule applies here).
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Fix 4: a line of the action is now the GM's (a hide, or a tell undone, since): the player's Undo would act on part
  -- of it, losing or doubling things. The GM reads every line, so the GM's Undo runs as before. Fix 5: a player who is
  -- not the action's author is refused as every branch below refuses one, saying nothing of that line.
  if not private.is_gm(picked.campaign_id) and private.request_has_gm_only_line(event_id) then
    if picked.actor_user_id is distinct from (select auth.uid()) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    raise exception 'It''s changed since, so it can''t go back.';
  end if;
  if private.is_left_item_line(event_id) then
    perform private.undo_left_item(event_id);
  elsif picked.type = 'stash.divide' and picked.reverts_event_id is null then
    perform private.undo_divide(event_id);
  elsif picked.type = 'inventory.markCondition' and picked.reverts_event_id is null and private.marked_part_of(event_id) is not null then
    perform private.undo_marked_part(event_id);
  elsif private.is_gm(picked.campaign_id) and picked.type = 'character.die' and picked.reverts_event_id is null then
    perform private.undo_death(event_id);
  elsif private.is_gm(picked.campaign_id) and exists (
    select 1 from public.events d where d.id = picked.reverts_event_id and d.type = 'character.die'
  ) then
    raise exception 'The Undo of a death can''t be undone. Mark the character dead again instead.';
  elsif private.is_gm(picked.campaign_id) then
    perform private.undo_as_gm(event_id);
  elsif private.is_payment(event_id) then
    perform private.undo_own_payment(event_id);
  elsif picked.type = 'travel.forceMarch' and picked.target_table = 'travel_groups' and picked.audience = 'group' then
    perform private.undo_own_march(event_id);
  elsif picked.type = 'rest.answerGroup' and picked.reverts_event_id is null then
    perform private.undo_group_rest(event_id);
  elsif picked.target_table = 'purses' and picked.type in ('purse.spend', 'purse.give', 'purse.take') then
    perform private.undo_coin_as_author(event_id);
  elsif picked.target_table = 'purses' and picked.type = 'purse.add' then
    perform private.undo_own_coin_add(event_id);
  else
    perform private.undo_body(event_id);
  end if;
end;
$$;
