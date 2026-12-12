-- The level-up loop, LU7b (ticket #834; fix forward of 20261211200000_lu7_830_training_data.sql,
-- 20261211210000_lu7_830_confirm_proof.sql and 20261211050000_lu2_824_party_xp.sql, all applied to TEST): three faults
-- found before LU12 and by the review of #1049.
--   1. The spell book. A level that learns a spell or a cantrip writes actors.spell_book, which only the GM may change
--      once the character is approved: a player confirming a caster's level (lu-22, lu-26) was refused, and so was
--      their own Undo of it (lu-31). private.guard_spell_book gains the narrow test the four other actor guards have
--      (private.level_confirm_through): yes inside confirm_level for its character, and during the owner's Undo of the
--      very line a level-up record holds. public.confirm_level adds the spells itself, from the picks it already takes
--      (`spells` and `cantrips`, each a list of spell ids), in its one change of the character: one request, one log
--      line, one Undo, and the record and the book can't differ. It only adds; its signature stays.
--   2. A mentor's words (hard rule 5; Francis, 2026-12-11: hide them). A shown mentor's row sent every member who the
--      person is (pack_id, entry_id, actor_id). The table is now the GM's alone, and a member reads the shown mentors'
--      words through public.shown_mentors.
--   3. Treasure counted once (lu-3). The treasure mark named an inventory line's id: part of a counted stack split off
--      (public.split_inventory_line) was a new line, counted again, and treasure added to a counted stack was never
--      counted. Now each count keeps how many units it counted, and on which line they are now:
--        public.party_xp_counts      one row a count a line: the units of that line this line of party XP counted.
--        public.add_party_xp         counts a treasure's units not counted yet; refused when there are none.
--        private.move_counted        a split and a merge carry the counted units along: what leaves a stack is what was
--                                    counted first. An Undo of either brings them back (private.counted_with_units).
--      An undone line of party XP counts nothing, so Undo of a count frees its units wherever they are. The rows are
--      the app's own bookkeeping (as private ones, no log line): the split, the merge and the count are the log's.
-- What it changes, plainly. Adds one table with its rule, five functions and two triggers on inventory_lines. Replaces
-- four functions (same signatures and grants). Replaces one read rule: a player no longer reads public.mentors. Adds
-- one row for each treasure counted before and still carried. Drops, renames and deletes no data.

-- 1. The spell book ------------------------------------------------------------------------------------------------------

-- builds on: private.guard_spell_book from 20261120110000_fix_spellbook_undo_after_approval.sql
create or replace function private.guard_spell_book() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.spell_book is not distinct from old.spell_book then
    return new;
  end if;
  if exists (
    select 1 from jsonb_array_elements_text(new.spell_book) as spell
    where length(spell) not between 1 and 80
  ) or (
    select count(*) from jsonb_array_elements_text(new.spell_book)
  ) <> (
    select count(distinct spell) from jsonb_array_elements_text(new.spell_book) as spell
  ) then
    raise exception 'Each spell goes in the book once.' using errcode = '23514';
  end if;
  if (select auth.uid()) is null
    or private.is_gm(old.campaign_id)
    or old.approval <> 'approved'
    or (jsonb_typeof(old.creation -> 'toFinish') = 'array' and old.creation -> 'toFinish' ? 'spells')
    or private.level_confirm_through(old.id) then
    return new;
  end if;
  raise exception 'Only the GM can change the spell book once the character is approved.' using errcode = '42501';
end;
$$;

-- builds on: public.confirm_level from 20261211210000_lu7_830_confirm_proof.sql
create or replace function public.confirm_level(campaign uuid, actor uuid, class_at integer, to_level integer, hp_gain integer,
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
  line uuid;
  learned jsonb := '[]'::jsonb;
  list text;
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
  -- The spells and the cantrips the level learned, from the picks: each a list of spell ids.
  foreach list in array array['spells', 'cantrips'] loop
    if jsonb_typeof(confirm_level.picks -> list) = 'array' then
      learned := learned || (confirm_level.picks -> list);
    elsif coalesce(jsonb_typeof(confirm_level.picks -> list), 'null') <> 'null' then
      raise exception 'The level''s picks don''t fit.';
    end if;
  end loop;
  if jsonb_path_exists(learned, '$[*] ? (@.type() != "string")') then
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
    fields = case when confirm_level.figures = '{}'::jsonb then a.fields else coalesce(a.fields, '{}'::jsonb) || confirm_level.figures end,
    spell_book = a.spell_book || learned
  where a.id = confirm_level.actor;
  -- The character's line the update just wrote (private.log_change, after the row; written in this transaction, and the
  -- character is locked): the proof its Undo rests on.
  select e.id into line from public.events e
  where e.target_table = 'actors' and e.target_id = confirm_level.actor and e.created_at >= now()
    and e.actor_user_id is not distinct from (select auth.uid()) and e.reverts_event_id is null
  order by e.seq desc limit 1;
  insert into public.level_ups (campaign_id, actor_id, class_index, level, hp_roll, hp_gain, picks, mentor_id, mentor_name, training_id, actor_event_id)
  values (confirm_level.campaign, confirm_level.actor, confirm_level.class_at, confirm_level.to_level, confirm_level.hp_roll,
    confirm_level.hp_gain, confirm_level.picks, trained.mentor_id, trained.mentor_name, trained.id, line)
  returning * into found;
  if trained.id is not null then
    update public.trainings t set state = 'done' where t.id = trained.id;
  end if;
  perform set_config('grimoire.levelling', '', true);
  return found;
end;
$$;

-- 2. A mentor's words ----------------------------------------------------------------------------------------------------

drop policy "mentors: the GM, and members once shown" on public.mentors;
create policy "mentors: the GM reads" on public.mentors
  for select to authenticated using (private.is_gm(campaign_id));

-- The mentors the GM has shown, as every member reads them: their words, never who the person is (the pack, its entry
-- or the character).
create function public.shown_mentors(campaign uuid)
returns table (id uuid, name text, classes jsonb, level integer, trains_to integer, place text, shown boolean)
language sql stable security definer set search_path = '' as $$
  select m.id, m.name, m.classes, m.level, m.trains_to, m.place, m.shown
  from public.mentors m
  where m.campaign_id = shown_mentors.campaign and m.shown and not m.undone and private.is_member(shown_mentors.campaign)
  order by m.created_at, m.id;
$$;
revoke execute on function public.shown_mentors(uuid) from public, anon;
grant execute on function public.shown_mentors(uuid) to authenticated, service_role;

-- 3. Treasure counted once -----------------------------------------------------------------------------------------------

create table public.party_xp_counts (
  -- The line of party XP that counted them.
  xp_line_id uuid not null references public.party_xp_lines (id) on delete cascade,
  -- The inventory line they are on now. No link to the line itself: one dropped or given away comes back by Undo under
  -- its own id, and is counted still.
  line_id uuid not null,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  units integer not null check (units >= 0),
  primary key (xp_line_id, line_id)
);
create index party_xp_counts_line on public.party_xp_counts (line_id);
create index party_xp_counts_campaign on public.party_xp_counts (campaign_id);

alter table public.party_xp_counts enable row level security;
-- Read with the lines of party XP, by every member (lu-1); written only by the functions below.
revoke all on public.party_xp_counts from anon, authenticated;
grant select on public.party_xp_counts to authenticated;
grant select, insert, update, delete on public.party_xp_counts to service_role;
create policy "party xp counts: members read" on public.party_xp_counts
  for select to authenticated using (private.is_member(campaign_id));

-- The treasures counted before this: the whole stack, as each was counted.
insert into public.party_xp_counts (xp_line_id, line_id, campaign_id, units)
select l.id, i.id, l.campaign_id, i.qty
from public.party_xp_lines l
join public.inventory_lines i on i.id::text = l.from_ref and i.campaign_id = l.campaign_id
where l.source = 'treasure' and l.from_kind = 'inventory_line' and not l.undone;

-- How many units of an inventory line standing lines of party XP have counted.
create function private.units_counted(line uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(c.units), 0)::integer
  from public.party_xp_counts c join public.party_xp_lines l on l.id = c.xp_line_id
  where c.line_id = units_counted.line and not l.undone;
$$;
revoke execute on function private.units_counted(uuid) from public, anon, authenticated;

-- Moves up to `how_many` counted units from one inventory line to another, the oldest count's first, and says how many
-- moved (fewer when fewer were counted).
create function private.move_counted(from_line uuid, to_line uuid, how_many integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  counted public.party_xp_counts;
  part integer;
  moved integer := 0;
begin
  for counted in
    select c.* from public.party_xp_counts c join public.party_xp_lines l on l.id = c.xp_line_id
    where c.line_id = move_counted.from_line and c.units > 0 and not l.undone
    order by l.created_at, l.id
    for update of c
  loop
    exit when moved >= move_counted.how_many;
    part := least(counted.units, move_counted.how_many - moved);
    update public.party_xp_counts c set units = c.units - part
    where c.xp_line_id = counted.xp_line_id and c.line_id = counted.line_id;
    insert into public.party_xp_counts as c (xp_line_id, line_id, campaign_id, units)
    values (counted.xp_line_id, move_counted.to_line, counted.campaign_id, part)
    on conflict (xp_line_id, line_id) do update set units = c.units + excluded.units;
    moved := moved + part;
  end loop;
  return moved;
end;
$$;
revoke execute on function private.move_counted(uuid, uuid, integer) from public, anon, authenticated;

-- The counted units follow a line's units where no function says so itself:
--   * part of a stack split off (public.split_inventory_line, which names the stack in grimoire.splitting);
--   * an Undo that gives a line back units a split, a move or a give took from it (grimoire.reverting names the line's
--     own log entry): they come back from the lines that took them in the same request, a line made then or a stack
--     whose count rose, still there or not.
create function private.counted_with_units() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  splitting text := nullif(current_setting('grimoire.splitting', true), '');
  reverting text := nullif(current_setting('grimoire.reverting', true), '');
  gained integer := new.qty;
  taker uuid;
begin
  if tg_op = 'UPDATE' then
    gained := new.qty - old.qty;
  elsif splitting is not null then
    perform private.move_counted(splitting::uuid, new.id, new.qty);
    return null;
  end if;
  if reverting is null or reverting !~ '^[0-9a-fA-F-]{36}$' then
    return null;
  end if;
  for taker in
    select distinct took.target_id
    from public.events gave
    join public.events took on took.request_id = gave.request_id and took.campaign_id = gave.campaign_id
      and took.actor_user_id is not distinct from gave.actor_user_id
    where gave.id = reverting::uuid and gave.target_table = 'inventory_lines' and gave.target_id = new.id
      and (gave.after is null or (gave.after ->> 'qty')::integer < (gave.before ->> 'qty')::integer)
      and took.target_table = 'inventory_lines' and took.target_id <> new.id
      and (took.before is null or (took.after ->> 'qty')::integer > (took.before ->> 'qty')::integer)
  loop
    exit when gained < 1;
    gained := gained - private.move_counted(taker, new.id, gained);
  end loop;
  return null;
end;
$$;
revoke execute on function private.counted_with_units() from public, anon, authenticated;

create trigger counted_with_units_on_insert after insert on public.inventory_lines
  for each row execute function private.counted_with_units();
create trigger counted_with_units after update of qty on public.inventory_lines
  for each row when (new.qty > old.qty) execute function private.counted_with_units();

-- builds on: public.add_party_xp from 20261211050000_lu2_824_party_xp.sql
create or replace function public.add_party_xp(campaign uuid, source text, amount integer, what text,
  from_kind text default null, from_ref text default null)
returns public.party_xp_lines
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('party_xp_lines');
  found public.party_xp_lines;
  kind text := nullif(btrim(coalesce(add_party_xp.from_kind, '')), '');
  ref text := nullif(btrim(coalesce(add_party_xp.from_ref, '')), '');
  treasure public.inventory_lines;
  units integer;
  earlier integer;
begin
  if made is not null then
    select * into found from public.party_xp_lines l where l.id = made;
    if found.id is null or not private.is_gm(found.campaign_id) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null or not private.is_gm(add_party_xp.campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if add_party_xp.amount is null or add_party_xp.amount < 0 or add_party_xp.amount > 10000000 then
    raise exception 'Party XP is a whole number from 0 to 10,000,000.';
  end if;
  if length(btrim(coalesce(add_party_xp.what, ''))) = 0 then
    raise exception 'Say what the XP is for.';
  end if;
  if length(btrim(add_party_xp.what)) > 200 then
    raise exception 'Say what the XP is for in 200 characters or fewer.';
  end if;
  if coalesce(add_party_xp.source, '') !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$' then
    raise exception 'That isn''t a source of XP.';
  end if;
  if (nullif(btrim(coalesce(add_party_xp.from_kind, '')), '') is null) <> (nullif(btrim(coalesce(add_party_xp.from_ref, '')), '') is null)
    or coalesce(nullif(btrim(add_party_xp.from_kind), ''), 'none') !~ '^[a-z][a-z_]{0,39}$'
    or length(btrim(coalesce(add_party_xp.from_ref, ''))) > 200 then
    raise exception 'Say what the XP came from, or leave it out.';
  end if;
  -- A treasure the party has as an inventory line is counted by its units: those not counted yet. The line is locked,
  -- so two devices can't count the same units.
  if add_party_xp.source = 'treasure' and kind = 'inventory_line' and ref ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then
    select * into treasure from public.inventory_lines l
    where l.id = ref::uuid and l.campaign_id = add_party_xp.campaign for update;
  end if;
  if treasure.id is not null then
    units := treasure.qty - private.units_counted(treasure.id);
    if units < 1 then
      raise exception 'That treasure has been counted already.';
    end if;
    -- The line's second count and later ones are named after it ("<line>#2"): the unique index keeps one line a count.
    select count(*) into earlier from public.party_xp_lines l
    where l.campaign_id = add_party_xp.campaign and l.source = 'treasure' and l.from_kind = kind
      and split_part(l.from_ref, '#', 1) = ref;
    if earlier > 0 then
      ref := ref || '#' || (earlier + 1);
    end if;
  elsif add_party_xp.source = 'treasure' and kind is not null and exists (
    select 1 from public.party_xp_lines l
    where l.campaign_id = add_party_xp.campaign and l.source = 'treasure' and l.from_kind = kind
      and l.from_ref = ref and not l.undone
  ) then
    raise exception 'That treasure has been counted already.';
  end if;
  insert into public.party_xp_lines (campaign_id, source, amount, what, from_kind, from_ref)
  values (add_party_xp.campaign, add_party_xp.source, add_party_xp.amount, add_party_xp.what,
    kind, ref)
  returning * into found;
  if treasure.id is not null then
    insert into public.party_xp_counts (xp_line_id, line_id, campaign_id, units)
    values (found.id, treasure.id, found.campaign_id, units);
  end if;
  return found;
end;
$$;

-- builds on: public.move_into_stack from 20261122100000_k22_unidentified_face.sql
create or replace function public.move_into_stack(
  line uuid, how_many integer, to_actor uuid, to_location uuid, to_container uuid, seen_version integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  done boolean;
  joined uuid;
  source public.inventory_lines;
  target public.inventory_lines;
begin
  select r.done, r.line into done, joined from private.request_join_done() r;
  if done then
    return joined;
  end if;
  select l.* into source from public.inventory_lines l where l.id = move_into_stack.line for update;
  -- Anything amiss is left to the move itself, which says why.
  if source.id is null or how_many is null or how_many < 1 or how_many > source.qty
    or (seen_version is not null and seen_version <> source.version)
    or not private.may_change_carrier(source.campaign_id, source.actor_id, source.location_id)
    or not private.may_receive(source.campaign_id, to_actor, to_location) then
    return null;
  end if;
  -- A one-off keeps its own line; so does a container with something in it, and anything that isn't joinable.
  if (source.library_entry_id is null and source.source_pack_id is null)
    or not private.stack_joinable(source, true)
    or exists (select 1 from public.inventory_lines c where c.container_line_id = source.id) then
    return null;
  end if;
  select l.* into target from public.inventory_lines l
  where l.campaign_id = source.campaign_id and l.actor_id is not distinct from to_actor
    and l.location_id is not distinct from to_location and l.container_line_id is not distinct from to_container
    and l.id <> source.id
    and private.same_stack_name(l.name, source.name)
    and (l.stack > 1 or l.per_units > 1) and (source.stack > 1 or source.per_units > 1)
    and private.stack_joinable(l)
    and private.same_face(l, source)
    and (to_actor is null or exists (select 1 from public.actors a where a.id = to_actor and a.approval = 'approved'))
  order by l.created_at, l.id
  limit 1
  for update;
  if target.id is null then
    return null;
  end if;
  if how_many < source.qty then
    update public.inventory_lines l set qty = source.qty - how_many where l.id = source.id;
  end if;
  update public.inventory_lines l set qty = target.qty + how_many where l.id = target.id;
  -- The units counted for XP go with the treasure (lu-3).
  perform private.move_counted(source.id, target.id, how_many);
  if how_many = source.qty then
    delete from public.inventory_lines l where l.id = source.id;
  end if;
  return target.id;
end;
$$;
