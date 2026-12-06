-- pp_bonus_hit_points (spec docs/specs/player-pack-loop.md, pp-32; ticket #636 PPhp1; ruled 2026-12-05, ⚑ C-3).
-- A character's bonus hit points, kept where hp_current is (04's bonusHp: the amount, its source, an until-rest mark and
-- an optional end on the campaign clock). Damage takes them first (worked out in the app before the write, one pure
-- function in src/modules/characters/hp.ts); a rest ends until-rest ones; an end on the clock is applied at the read.
--   1. Four columns on public.actors, empty (or false) on every row. Who may change them is who may change hp_current:
--      the update rule "actors: GM or owner edits" (20261019120000_m1_core_tables.sql) covers every column, and no
--      column guard names hp_current, so none names these. They are read as hp_current is read.
--   2. private.apply_rest_flow, from its newest definition (20261103120000_m5b_g6c_next_rest_due.sql; later migrations
--      only call it), with one step more: where a rest ends a character's until-rest statuses, it ends that character's
--      until-rest bonus hit points (logged with the rest, rest.applied, so undoing the clock move puts them back).
--   3. One logged_commands row, character.grantBonusHp (simple). No undoable_makings row: a grant changes the
--      character's row, and actors is already among public.undoable_tables (20261023120000).
-- Add-only: drops, renames and deletes nothing; no stored row changes; no access rule changes.

alter table public.actors
  add column bonus_hp integer check (bonus_hp is null or bonus_hp > 0),
  -- What granted them: {"id": "...", "name": "..."} (a trait's id and name; later a spell's, an item's, or "by hand").
  add column bonus_hp_source jsonb
    check (bonus_hp_source is null or (jsonb_typeof(bonus_hp_source) = 'object' and coalesce(trim(bonus_hp_source ->> 'name'), '') <> '')),
  add column bonus_hp_until_rest boolean not null default false,
  -- On the campaign clock (seconds), as character_statuses.ends_at.
  add column bonus_hp_ends_at bigint check (bonus_hp_ends_at is null or bonus_hp_ends_at >= 0),
  -- An amount always has its source; none has no source, no mark and no end. Never on a monster.
  add constraint actors_bonus_hp_whole check (
    (bonus_hp is null) = (bonus_hp_source is null)
    and (bonus_hp is not null or (not bonus_hp_until_rest and bonus_hp_ends_at is null))
  ),
  add constraint actors_bonus_hp_not_monster check (kind <> 'monster' or bonus_hp is null);

-- As in 20261103120000_m5b_g6c_next_rest_due.sql, plus: a character who rests loses their until-rest bonus hit points.
create or replace function private.apply_rest_flow(campaign uuid, from_at bigint, rest jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  row_now public.character_rests;
  pushers uuid[] := '{}';
  wanted uuid[];
  cond jsonb := rest -> 'condition';
  due jsonb := rest -> 'nextDue';
  due_next jsonb;
begin
  if from_at is null or rest is null or jsonb_typeof(rest -> 'actors') <> 'array' then
    return;
  end if;
  select coalesce(array_agg(value::uuid), '{}') into wanted from jsonb_array_elements_text(rest -> 'actors');
  if cardinality(wanted) = 0 then
    return;
  end if;
  if jsonb_typeof(due) = 'object'
    and jsonb_typeof(due -> 'at') = 'number' and (due ->> 'at') ~ '^[0-9]{1,15}$'
    and jsonb_typeof(due -> 'number') = 'number' and (due ->> 'number') ~ '^[0-9]{1,9}$'
    and jsonb_typeof(due -> 'unit') = 'string' and char_length(trim(due ->> 'unit')) between 1 and 40 then
    due_next := jsonb_build_object('at', (due ->> 'at')::bigint, 'unit', trim(due ->> 'unit'), 'number', (due ->> 'number')::integer);
  end if;
  perform set_config('grimoire.event_type', 'rest.applied', true);
  for row_now in
    select * from public.character_rests r where r.campaign_id = campaign and r.actor_id = any (wanted) order by r.actor_id for update
  loop
    if row_now.chosen_at is not null then
      update public.character_rests r
      set rested_at = from_at, chosen_at = null, pushing_at = null, pushed_on_at = null, period_from = from_at, called_at = null, called_by = null,
          next_due = due_next
      where r.id = row_now.id;
      update public.character_statuses s set ended_at = from_at, end_reason = 'rested'
      where s.actor_id = row_now.actor_id and (s.source = 'rest' or s.until_rest) and s.ended_at is null and not s.undone;
      -- The new step (pp-32): until-rest bonus hit points end with the rest, quietly (no toast; the rest's own line).
      update public.actors a
      set bonus_hp = null, bonus_hp_source = null, bonus_hp_until_rest = false, bonus_hp_ends_at = null
      where a.id = row_now.actor_id and a.bonus_hp_until_rest;
    else
      update public.character_rests r
      set pushed_on_at = coalesce(r.pushed_on_at, from_at), pushing_at = null, period_from = from_at, called_at = null, called_by = null,
          next_due = due_next
      where r.id = row_now.id;
      pushers := pushers || row_now.actor_id;
    end if;
  end loop;
  if cardinality(pushers) > 0 and jsonb_typeof(cond) = 'object' and coalesce(trim(cond ->> 'name'), '') <> '' then
    perform public.add_status(
      campaign, pushers, cond ->> 'name', cond ->> 'conditionId', cond ->> 'icon',
      coalesce((cond ->> 'stacks')::boolean, false),
      case when jsonb_typeof(cond -> 'levels') = 'array' then cond -> 'levels' end,
      null, null, false, cond ->> 'note', 'rest'
    );
  end if;
  perform set_config('grimoire.event_type', '', true);
end;
$$;
revoke execute on function private.apply_rest_flow(uuid, bigint, jsonb) from public, anon;
grant execute on function private.apply_rest_flow(uuid, bigint, jsonb) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('character.grantBonusHp', 'simple', false);
