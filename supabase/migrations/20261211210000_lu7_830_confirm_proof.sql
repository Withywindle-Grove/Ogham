-- The level-up loop, LU7 (ticket #830), fix forward of 20261211200000_lu7_830_training_data.sql (applied to TEST).
-- The owner's Undo of a level let the actor guards through on any log line named `level.confirm` that the owner wrote
-- on that character. A line's name comes from the request's tag, which the device sends, and `level.confirm` is a
-- player's command: so a plain change of a character while it waited for approval (Max HP, level or class, which a
-- player may change then), sent under that name, could be undone after approval past the guards, the hole
-- 20261121100000_fix_rules_figures_undo_after_approval.sql closed for Max HP, and wider.
-- Now the proof is a row only public.confirm_level writes: the level-up record keeps the id of the character's log
-- line it wrote (`actor_event_id`), and private.level_confirm_through says yes to an Undo only of that very line, by
-- the person who wrote it. Inside confirm_level (grimoire.levelling) nothing changes.
--   1. public.level_ups gains `actor_event_id` (empty on the records written before; those can't be undone past the
--      guards by a player, only by the GM, whose Undo the guards never stopped).
--   2. private.level_confirm_through: from 20261211200000_lu7_830_training_data.sql, its Undo half rests on the record.
--   3. public.confirm_level: from 20261211200000_lu7_830_training_data.sql, it writes `actor_event_id`.
-- What it changes, plainly. Adds one column. Replaces two functions of 20261211200000 (same signatures and grants).
-- Drops, renames and deletes no data; changes no existing row.

alter table public.level_ups add column actor_event_id uuid;

-- builds on: private.level_confirm_through from 20261211200000_lu7_830_training_data.sql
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
  );
end;
$$;

-- builds on: public.confirm_level from 20261211200000_lu7_830_training_data.sql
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
