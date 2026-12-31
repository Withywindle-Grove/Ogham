-- Level up, part 2 of #2569: a growth at each level, and the rolls a character still has from levels it already passed.
--   1. public.confirm_level takes `picks.growth`, a list of one short text, and adds it to the growths in the character's
--      details (`fields._details.growth`), every other detail kept. The rest is word for word as it was.
--   2. public.earlier_rolls, a new table: one row a roll made later for a level taken before (a growth, or the class's roll
--      at each level), a miss too, so a miss leaves a trace. The GM and the character's owner read it; it is written only by
--      its function and marked undone only by an Undo, as public.level_ups is.
--   3. public.roll_earlier_level writes one: the GM or the owner, a character in play, a level reached whose roll is still
--      owed. The character is locked first, so two devices never give two results for one level; a request that comes twice
--      gets the row it made.
--   4. private.earlier_levels_owed says which levels still owe a roll (the app's earlierLevels.ts says the same):
--        the class's roll: each level after the first with no record of a roll;
--        a growth: the level less the growths on the sheet; those no record accounts for stand for the lowest levels.
--   5. private.level_confirm_through (the actor guards' narrow way in) also knows the line an earlier roll wrote, so its
--      player's own Undo can take a spell out of the book again.
-- What it changes, plainly. Adds one table and six functions; replaces two functions (same signatures and grants); adds
-- rows to three lists. Drops, renames and deletes no data; changes no existing row.
-- Tests: supabase/tests/earlier-rolls-2569.test.ts.
-- no-canary: earlier_rolls holds what a character's own player or the GM rolled, and those two alone read it; the new functions answer the same two.

-- 1. The growths in a character's details --------------------------------------------------------------------------------

-- One level's growth as it may come in: a list of one text, 1 to 200 characters (the app's cleanDetails).
create function private.growth_fits(growth jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(growth_fits.growth) is distinct from 'array' then false
    when jsonb_array_length(growth_fits.growth) <> 1 or jsonb_typeof(growth_fits.growth -> 0) <> 'string' then false
    else length(private.stock_trim(growth_fits.growth ->> 0)) between 1 and 200 end;
$$;
revoke execute on function private.growth_fits(jsonb) from public, anon, authenticated;

-- The growths a character's fields hold, as the app reads them (detailsOf): the texts that are not blank.
create function private.growths_of(fields jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(g.value order by g.n), '[]'::jsonb)
  from jsonb_array_elements(case when jsonb_typeof(growths_of.fields #> '{_details,growth}') = 'array' then growths_of.fields #> '{_details,growth}' else '[]'::jsonb end) with ordinality g(value, n)
  where jsonb_typeof(g.value) = 'string' and private.stock_trim(g.value #>> '{}') <> '';
$$;
revoke execute on function private.growths_of(jsonb) from public, anon, authenticated;

-- The fields with one more growth after those they hold, every other detail kept; as given without one.
create function private.with_growth(fields jsonb, growth jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(with_growth.growth) is distinct from 'array' then with_growth.fields
    else coalesce(with_growth.fields, '{}'::jsonb) || jsonb_build_object('_details',
      case when jsonb_typeof(with_growth.fields -> '_details') = 'object' then with_growth.fields -> '_details' else '{"tables": {}}'::jsonb end
        || jsonb_build_object('growth', private.growths_of(with_growth.fields) || jsonb_build_array(private.stock_trim(with_growth.growth ->> 0)))) end;
$$;
revoke execute on function private.with_growth(jsonb, jsonb) from public, anon, authenticated;

-- 2. The record ----------------------------------------------------------------------------------------------------------

create table public.earlier_rolls (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  actor_id uuid not null references public.actors (id) on delete cascade,
  -- What was rolled: a growth, or the class's roll at each level.
  kind text not null check (kind in ('growth', 'roll')),
  -- The class it is for: its place in actors.classes (0 for a growth, which is the kindred's).
  class_index integer not null default 0 check (class_index between 0 and 9),
  -- The level it was owed for.
  level integer not null check (level between 1 and 100),
  -- What came of it, with its words for the log: { growth: [text], words } or { roll: { steps }, spells, words }.
  picks jsonb not null default '{}'::jsonb check (jsonb_typeof(picks) = 'object' and length(picks::text) <= 8000),
  -- The character's own log line; none when the sheet did not change (a miss, or a spell the book holds).
  actor_event_id uuid,
  undone boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index earlier_rolls_once on public.earlier_rolls (actor_id, kind, class_index, level) where not undone;
create index earlier_rolls_campaign on public.earlier_rolls (campaign_id, created_at);

alter table public.earlier_rolls enable row level security;
grant select, update on public.earlier_rolls to authenticated;
grant select, insert, update, delete on public.earlier_rolls to service_role;
create policy "earlier rolls: the GM and the character's owner read" on public.earlier_rolls
  for select to authenticated using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));
create policy "earlier rolls: an undo by the GM or the owner" on public.earlier_rolls
  for update to authenticated
  using (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id))
  with check (private.is_gm(campaign_id) or private.owns_actor_of(campaign_id, actor_id));

-- The triggers public.level_ups has, its line when the character is deleted for good included.
create trigger check_copy_version before insert or update on public.earlier_rolls
  for each row execute function private.check_copy_version();
create trigger level_record_rules before update on public.earlier_rolls for each row
  when (not private.gone_account_cleared('public.earlier_rolls', to_jsonb(old), to_jsonb(new))) execute function private.level_record_rules();
create trigger level_record_rules_on_insert before insert on public.earlier_rolls
  for each row execute function private.level_record_rules();
create trigger earlier_rolls_by_functions before insert or update on public.earlier_rolls
  for each row execute function private.party_xp_by_functions();
create trigger refuse_when_retired before insert or update or delete on public.earlier_rolls
  for each row execute function private.refuse_when_retired();
create trigger log_change after insert or update on public.earlier_rolls
  for each row execute function private.log_change();
create trigger log_change_on_delete after delete on public.earlier_rolls
  for each row execute function private.log_change();
create constraint trigger tick_campaign after insert or update or delete on public.earlier_rolls
  deferrable initially deferred for each row execute function private.tick_campaign_row();

create function private.log_audience_earlier_rolls(old_row jsonb, new_row jsonb, out who_sees text, out owner uuid)
language sql stable security definer set search_path = '' as $$
  select a.who_sees, a.owner from private.log_audience_of_character(coalesce(new_row, old_row)) a;
$$;
revoke execute on function private.log_audience_earlier_rolls(jsonb, jsonb) from public, anon, authenticated;

insert into public.undoable_tables (name) values ('earlier_rolls');
insert into public.undoable_makings (name) values ('level.rollEarlier');
insert into public.logged_commands (name, level, gm_only) values ('level.rollEarlier', 'simple', false);

-- 3. The way through the guards ------------------------------------------------------------------------------------------

-- builds on: private.level_confirm_through from 20261211210000_lu7_830_confirm_proof.sql
create or replace function private.level_confirm_through(actor uuid) returns boolean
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
  -- The line being put back is the character's line a level-up record holds (only confirm_level writes one), and the
  -- person undoing it wrote it.
  return exists (
    select 1
    from public.level_ups l
    join public.events e on e.id = l.actor_event_id
    where l.actor_event_id = reverting::uuid and l.actor_id = actor
      and e.target_table = 'actors' and e.target_id = actor
      and e.actor_user_id is not distinct from (select auth.uid())
  ) or exists (
    -- Or the line an earlier level's roll holds (#2569; only public.roll_earlier_level writes one): the spell book or
    -- the details, since an Undo puts back only what the line changed.
    select 1
    from public.earlier_rolls r
    join public.events e on e.id = r.actor_event_id
    where r.actor_event_id = reverting::uuid and r.actor_id = actor
      and e.target_table = 'actors' and e.target_id = actor
      and e.actor_user_id is not distinct from (select auth.uid())
  );
end;
$$;

-- 4. The confirm ---------------------------------------------------------------------------------------------------------

-- builds on: public.confirm_level from 20261222130000_fix_1356_confirm_level_checks.sql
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
  garb_ids uuid[] := '{}';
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
  -- The XP and the campaign's needs (#1356), as the app checks them before it sends (levelGateOf); not for the GM.
  if not private.is_gm(confirm_level.campaign) and not private.level_needs_met(hero, confirm_level.class_at, confirm_level.to_level) then
    raise exception 'This level''s needs aren''t met yet.';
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
  -- A trait's rolled spell (the creation record's traitSpells, by list id) and the expertise points, all of them (the
  -- saved ones with the new: an owner only adds them, private.guard_expertise).
  if coalesce(jsonb_typeof(confirm_level.picks -> 'traitSpells'), 'object') <> 'object'
    or coalesce(jsonb_typeof(confirm_level.picks -> 'expertise'), 'object') not in ('object', 'null') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- The garb the level reaches (lu-27; LU12a): library entry ids, each an item of this campaign's setting rules that a
  -- patron's holy garb names (as the Gear step's garb may be read, private.item_in_patron_garb), by its id or by one it
  -- had before an Update (#1356); for the owner, their own patron's, at the tier this level reaches.
  if coalesce(jsonb_typeof(confirm_level.picks -> 'garb'), 'null') not in ('array', 'null') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  if jsonb_typeof(confirm_level.picks -> 'garb') = 'array' then
    if jsonb_array_length(confirm_level.picks -> 'garb') > 20
      or jsonb_path_exists(confirm_level.picks -> 'garb', '$[*] ? (@.type() != "string")')
      or exists (
        select 1 from jsonb_array_elements_text(confirm_level.picks -> 'garb') g
        where g !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      ) then
      raise exception 'The level''s picks don''t fit.';
    end if;
    select coalesce(array_agg(g::uuid order by n), '{}') into garb_ids
    from jsonb_array_elements_text(confirm_level.picks -> 'garb') with ordinality as t(g, n);
    if exists (
      select 1 from unnest(garb_ids) as g(id)
      where not exists (
        select 1 from public.library_entries e
        join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = confirm_level.campaign
        where e.id = g.id and e.kind = 'item'
          and exists (select 1 from unnest(private.item_garb_names(confirm_level.campaign, e.id)) n(name) where private.item_in_patron_garb(confirm_level.campaign, n.name))
      )
    ) then
      raise exception 'That item isn''t in this campaign''s setting rules.';
    end if;
    if not private.is_gm(confirm_level.campaign)
      and exists (select 1 from unnest(garb_ids) as g(id) where not private.level_garb_due(hero, confirm_level.class_at, confirm_level.to_level, g.id)) then
      raise exception 'The level''s picks don''t fit.';
    end if;
  end if;
  -- The growth the level gave (#2569): one roll a level, so a list of one text.
  if coalesce(jsonb_typeof(confirm_level.picks -> 'growth'), 'null') <> 'null' and not private.growth_fits(confirm_level.picks -> 'growth') then
    raise exception 'The level''s picks don''t fit.';
  end if;
  -- A training allowed, or done already: a level's Undo leaves its training done (lu-31), and the level taken again keeps
  -- the mentor (#1356). The app sends none then, so the one the undone level had is found (the latest, of several); one
  -- that is sent wins.
  if confirm_level.training is not null then
    select * into trained from public.trainings t where t.id = confirm_level.training for update;
    if trained.id is null or trained.actor_id <> confirm_level.actor or trained.undone or trained.level <> confirm_level.to_level
      or trained.state not in ('allowed', 'done') then
      raise exception 'That training isn''t for this level.';
    end if;
  else
    select t.* into trained from public.trainings t
    join public.level_ups l on l.training_id = t.id and l.actor_id = t.actor_id and l.class_index = confirm_level.class_at and l.undone
    where t.actor_id = confirm_level.actor and t.level = confirm_level.to_level and t.state = 'done' and not t.undone
    order by l.created_at desc, l.id desc
    limit 1 for update of t;
  end if;

  perform set_config('grimoire.levelling', confirm_level.actor::text, true);
  update public.actors a
  set level = a.level + 1,
    classes = jsonb_set(a.classes, array[confirm_level.class_at::text, 'level'], to_jsonb(confirm_level.to_level)),
    hp_max = case when a.hp_max is null then null else a.hp_max + confirm_level.hp_gain end,
    hp_current = case when a.hp_current is null then null else a.hp_current + confirm_level.hp_gain end,
    fields = private.with_growth(
      case when confirm_level.figures = '{}'::jsonb then a.fields else coalesce(a.fields, '{}'::jsonb) || confirm_level.figures end,
      confirm_level.picks -> 'growth'),
    spell_book = a.spell_book || learned,
    creation = case when jsonb_typeof(confirm_level.picks -> 'traitSpells') = 'object' and confirm_level.picks -> 'traitSpells' <> '{}'::jsonb
      then jsonb_set(coalesce(a.creation, '{}'::jsonb), '{traitSpells}',
        coalesce(case when jsonb_typeof(a.creation -> 'traitSpells') = 'object' then a.creation -> 'traitSpells' end, '{}'::jsonb)
          || (confirm_level.picks -> 'traitSpells'))
      else a.creation end,
    expertise = case when jsonb_typeof(confirm_level.picks -> 'expertise') = 'object' then confirm_level.picks -> 'expertise' else a.expertise end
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
  -- The garb: each a line of its own on the character, one of it, found (no cost), in the level's request, so the
  -- level's Undo takes it back (private.undo_body, below). private.copy_item_details fills in the rest from the entry.
  insert into public.inventory_lines (campaign_id, actor_id, library_entry_id, name, how_got, qty)
  select confirm_level.campaign, confirm_level.actor, e.id, e.name, 'found', 1
  from unnest(garb_ids) with ordinality as g(id, n)
  join public.library_entries e on e.id = g.id
  order by g.n;
  if trained.state = 'allowed' then
    update public.trainings t set state = 'done' where t.id = trained.id;
  end if;
  perform set_config('grimoire.levelling', '', true);
  return found;
end;
$$;

-- 5. A roll for an earlier level -----------------------------------------------------------------------------------------

-- The levels that still owe a roll of this kind, lowest first.
create function private.earlier_levels_owed(hero public.actors, of_kind text, class_at integer) returns integer[]
language sql stable security definer set search_path = '' as $$
  with done as materialized (
    select r.level from public.earlier_rolls r
    where r.actor_id = hero.id and r.kind = of_kind and r.class_index = class_at and not r.undone
    union
    select l.level from public.level_ups l
    where l.actor_id = hero.id and not l.undone and (of_kind = 'growth' or l.class_index = class_at)
      and case of_kind when 'growth' then jsonb_typeof(l.picks -> 'growth') = 'array'
        else jsonb_typeof(l.picks #> '{roll,steps}') = 'array' and l.picks #> '{roll,steps}' <> '[]'::jsonb end
  ), open_levels as (
    select s.level, row_number() over (order by s.level) as n
    from generate_series(case of_kind when 'growth' then 1 else 2 end,
      case of_kind when 'growth' then hero.level else private.class_level_of(hero, class_at) end) s(level)
    where not exists (select 1 from done d where d.level = s.level)
  )
  select coalesce(array_agg(o.level order by o.level), '{}') from open_levels o
  where of_kind <> 'growth' or o.n > jsonb_array_length(private.growths_of(hero.fields))
    - (select count(*) from done d where d.level <= hero.level);
$$;
revoke execute on function private.earlier_levels_owed(public.actors, text, integer) from public, anon, authenticated;

create function public.roll_earlier_level(campaign uuid, actor uuid, kind text, class_at integer, at_level integer, picks jsonb)
returns public.earlier_rolls
language plpgsql security definer set search_path = '' as $$
declare
  made uuid := private.made_by_request('earlier_rolls');
  found public.earlier_rolls;
  hero public.actors;
  class_ref text;
  learned jsonb := '[]'::jsonb;
  growth jsonb;
  line uuid;
begin
  if made is not null then
    select * into found from public.earlier_rolls r where r.id = made;
    if found.id is null or not (private.is_gm(found.campaign_id) or private.owns_actor_of(found.campaign_id, found.actor_id)) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    return found;
  end if;
  if (select auth.uid()) is null
    or not (private.is_gm(roll_earlier_level.campaign) or private.owns_actor_of(roll_earlier_level.campaign, roll_earlier_level.actor)) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  -- Locked to the end: a roll for the same level from another device waits here, then finds it made.
  select * into hero from public.actors a where a.id = roll_earlier_level.actor and a.campaign_id = roll_earlier_level.campaign for update;
  if hero.id is null or hero.approval <> 'approved' or hero.status <> 'active' then
    raise exception 'That character isn''t in play in this campaign.';
  end if;
  if roll_earlier_level.kind is null or roll_earlier_level.kind not in ('growth', 'roll')
    or roll_earlier_level.picks is null or jsonb_typeof(roll_earlier_level.picks) <> 'object' or length(roll_earlier_level.picks::text) > 8000 then
    raise exception 'That roll doesn''t fit.';
  end if;
  if roll_earlier_level.kind = 'growth' then
    growth := roll_earlier_level.picks -> 'growth';
    if roll_earlier_level.class_at is distinct from 0 or not private.growth_fits(growth) or roll_earlier_level.picks ? 'spells' then
      raise exception 'That roll doesn''t fit.';
    end if;
  else
    if private.class_level_of(hero, roll_earlier_level.class_at) is null then
      raise exception 'That character has no such class.';
    end if;
    -- A class the setting rules give no such roll has none; what the database can't tell (no copy of the class, a value a
    -- choice or a patch may change) it lets through, as the level's confirm does.
    class_ref := hero.classes -> roll_earlier_level.class_at ->> 'classRef';
    if exists (select 1 from private.entries_named(hero.campaign_id, 'class', class_ref))
      and not exists (
        select 1 from private.entries_named(hero.campaign_id, 'class', class_ref) c
        where private.stock_trim(c.data #>> '{spellcasting,runeRoll}') <> '' or private.key_may_move(hero.campaign_id, 'class', c.data, 'spellcasting')
      ) then
      raise exception 'That class makes no roll at each level.';
    end if;
    -- The rows tapped, and the spells they gave; none on a miss.
    if jsonb_typeof(roll_earlier_level.picks #> '{roll,steps}') is distinct from 'array' or roll_earlier_level.picks #> '{roll,steps}' = '[]'::jsonb
      or jsonb_typeof(roll_earlier_level.picks -> 'spells') is distinct from 'array' or roll_earlier_level.picks ? 'growth' then
      raise exception 'That roll doesn''t fit.';
    end if;
    if jsonb_array_length(roll_earlier_level.picks -> 'spells') > 10
      or jsonb_path_exists(roll_earlier_level.picks -> 'spells', '$[*] ? (@.type() != "string")') then
      raise exception 'That roll doesn''t fit.';
    end if;
    -- The book holds each spell once: one it has already stands in the record alone.
    select coalesce(jsonb_agg(s.spell order by s.n), '[]'::jsonb) into learned
    from (
      select t.spell, min(t.n) as n from jsonb_array_elements_text(roll_earlier_level.picks -> 'spells') with ordinality t(spell, n) group by t.spell
    ) s
    where not hero.spell_book ? s.spell;
    -- Only a spell of the setting rules goes into the book, where the campaign's packs hold spells at all.
    if exists (select 1 from public.campaign_packs cp join public.library_entries e on e.pack_id = cp.pack_id where cp.campaign_id = hero.campaign_id and e.kind = 'spell')
      and exists (
        select 1 from jsonb_array_elements_text(learned) t(spell)
        where not exists (select 1 from private.entries_named(hero.campaign_id, 'spell', t.spell))
      ) then
      raise exception 'That spell isn''t in your setting rules.';
    end if;
  end if;
  if roll_earlier_level.at_level is null
    or not (roll_earlier_level.at_level = any (private.earlier_levels_owed(hero, roll_earlier_level.kind, roll_earlier_level.class_at))) then
    raise exception 'No roll is left for that level.';
  end if;

  if roll_earlier_level.kind = 'growth' or learned <> '[]'::jsonb then
    perform set_config('grimoire.levelling', hero.id::text, true);
    update public.actors a
    set fields = private.with_growth(a.fields, growth), spell_book = a.spell_book || learned
    where a.id = hero.id;
    perform set_config('grimoire.levelling', '', true);
    -- The character's line the update just wrote (private.log_change), the proof its Undo rests on, as a level's.
    select e.id into line from public.events e
    where e.target_table = 'actors' and e.target_id = hero.id and e.created_at >= now()
      and e.actor_user_id is not distinct from (select auth.uid()) and e.reverts_event_id is null
    order by e.seq desc limit 1;
  end if;
  insert into public.earlier_rolls (campaign_id, actor_id, kind, class_index, level, picks, actor_event_id)
  values (hero.campaign_id, hero.id, roll_earlier_level.kind, roll_earlier_level.class_at, roll_earlier_level.at_level, roll_earlier_level.picks, line)
  returning * into found;
  return found;
end;
$$;
revoke execute on function public.roll_earlier_level(uuid, uuid, text, integer, integer, jsonb) from public, anon;
grant execute on function public.roll_earlier_level(uuid, uuid, text, integer, integer, jsonb) to authenticated, service_role;
