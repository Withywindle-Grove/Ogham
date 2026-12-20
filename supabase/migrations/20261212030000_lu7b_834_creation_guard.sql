-- The level-up loop, LU7b part 4 (ticket #834; fix forward of 20261212020000_lu7b_834_spell_book_guard.sql, applied to
-- TEST): a level's other picks, so that LU12 needs no other migration.
--   1. A trait's rolled spell is kept in the creation record (creation.traitSpells, by list id; bq3-18), which
--      private.guard_creation_record keeps from a player once the character is approved. It gains the narrow test the
--      actor guards have (private.level_confirm_through): yes inside confirm_level for its character, and during the
--      owner's Undo of the very line a level-up record holds; every other refusal is kept.
--   2. public.confirm_level writes them, in its one change of the character (one request, one log line, one Undo): the
--      picks' `traitSpells` merged into creation.traitSpells, and the picks' `expertise` (every point, the saved with
--      the new, as the preview hands them) as actors.expertise. A trait's own pick is a field's value, which
--      confirm_level already writes from `figures`.
--   Expertise's guard (private.guard_expertise, 20261120100000_g208_expertise.sql) needs nothing: after approval an
--   owner may add points, a level's points are added, and its Undo is of a line logged after the approval, which the
--   guard lets through. It still refuses a level that would take points away.
-- What it changes, plainly. Replaces two functions (same signatures and grants). Adds, drops, renames and deletes
-- nothing; changes no row and no read rule.

-- builds on: private.guard_creation_record from 20261101151000_m5b_to_finish_name_length.sql
create or replace function private.guard_creation_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_gm(old.campaign_id) or private.level_confirm_through(old.id) then
    return new;
  end if;
  if old.approval = 'approved' and new.creation is distinct from old.creation
    -- The one-time starting-gear spend (20261028090000).
    and not (
      not (old.creation ? 'spentBase')
      and (new.creation - 'spentBase' - 'moneyCoin') = (old.creation - 'moneyCoin')
      and jsonb_typeof(new.creation -> 'spentBase') = 'number'
      and (new.creation ->> 'spentBase')::numeric >= 0
      and (new.creation ->> 'spentBase')::numeric = trunc((new.creation ->> 'spentBase')::numeric)
      and (not (old.creation ? 'moneyCoin') or new.creation -> 'moneyCoin' is not distinct from old.creation -> 'moneyCoin')
    )
    -- The To finish list alone (M5b step 0): removed, or a short list of short step names.
    and not (
      (new.creation - 'toFinish') = (old.creation - 'toFinish')
      and (
        not (new.creation ? 'toFinish')
        or (
          jsonb_typeof(new.creation -> 'toFinish') = 'array'
          and jsonb_array_length(new.creation -> 'toFinish') <= 12
          and not exists (
            select 1 from jsonb_array_elements(new.creation -> 'toFinish') as step
            where jsonb_typeof(step) <> 'string' or length(step #>> '{}') > 40
          )
        )
      )
    ) then
    raise exception 'Only the GM can change how an approved character was made.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- builds on: public.confirm_level from 20261212020000_lu7b_834_spell_book_guard.sql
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
  -- A trait's rolled spell (the creation record's traitSpells, by list id) and the expertise points, all of them (the
  -- saved ones with the new: an owner only adds them, private.guard_expertise).
  if coalesce(jsonb_typeof(confirm_level.picks -> 'traitSpells'), 'object') <> 'object'
    or coalesce(jsonb_typeof(confirm_level.picks -> 'expertise'), 'object') not in ('object', 'null') then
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
  if trained.id is not null then
    update public.trainings t set state = 'done' where t.id = trained.id;
  end if;
  perform set_config('grimoire.levelling', '', true);
  return found;
end;
$$;
