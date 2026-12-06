-- pp-26 (spec docs/specs/player-pack-loop.md; sitting B, ⚑ B-5b ruled A, 2026-12-05): what a status keeps, one
-- add-only migration for pp-16 (#629, a condition's length) and pp-17 (#631, the cap that asks first).
--   1. character_statuses gains:
--      - caster_id: the character whose effect it is (pp-17's count: running statuses of a capped condition whose
--        caster is the character); null for every status already on, and for one with no caster.
--      - length_figures: the figures its length was worked out from (pp-16's sheet line, "Ends after 4 days: the
--        caster's level (4)", and + Status's "last time"): an object of whole numbers keyed `level`, `spellLevel`
--        and `roll`. Null when the length was not worked out from one. For a secret length it is kept in
--        status_secrets instead (below): the figure would give the hidden length away (hard rule 5).
--      - ended_for: the status whose adding ended this one (pp-17: "Which ward ends?" ends one and adds one in one
--        request), so the end's toast (#630, #631) tells it from the GM's End it now with no log lookup. The end
--        itself keeps the reason 'removed' (the reason list is unchanged).
--   2. status_secrets gains length_figures, the GM's copy for a secret length.
--   3. private.status_rules (newest copy: 20261102350000_m5b_g6_until_rest.sql): a player can't change the three new
--      columns on their own status (added to the list of columns only the GM or a command changes).
--   4. public.add_status (newest copy: 20261102350000_m5b_g6_until_rest.sql) takes three more arguments, last and with
--      defaults, so every call that names 12 or 13 keeps working (private.apply_rest_flow names 12, and is not
--      replaced here): `caster` (stored on a new status; one already on keeps its own when it stacks or steps up),
--      `end_status` (a running status in the campaign, ended in the same request, after the new one is on, with
--      ended_for naming it; Undo of the request takes both back, as private.undo_body already does for a request
--      that makes one row and changes another), and `length_figures` (needs a timer). The 13-argument function is
--      dropped first (a function, not data) so the two can't be confused.
-- Adds four columns, each null by default; drops one function signature (replaced at once). No rows are removed or
-- changed; nothing is renamed.

-- 1. The columns ---------------------------------------------------------------------------------------------------

-- caster_id and ended_for are plain ids, checked by add_status, with no foreign key: a key's "on delete" action would
-- run as an update of the status under its rules trigger (refused for a player deleting their own archived character,
-- and for a campaign's own cascade), and the status keeps who cast it after that character is gone (nothing erased).
alter table public.character_statuses
  add column caster_id uuid,
  add column length_figures jsonb check (length_figures is null or jsonb_typeof(length_figures) = 'object'),
  add column ended_for uuid;

-- 2. The GM's copy of a secret length's figures ------------------------------------------------------------------------

alter table public.status_secrets
  add column length_figures jsonb check (length_figures is null or jsonb_typeof(length_figures) = 'object');

-- 3. Who may change them -------------------------------------------------------------------------------------------

-- As in 20261102350000_m5b_g6_until_rest.sql, plus caster_id, length_figures and ended_for among the columns a player
-- can't change.
create or replace function private.status_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  as_gm boolean := private.is_gm(new.campaign_id);
  by_command boolean := nullif(current_setting('grimoire.status_command', true), '') is not null
    or nullif(current_setting('grimoire.reverting', true), '') is not null;
begin
  if tg_op = 'UPDATE' and (new.actor_id is distinct from old.actor_id or new.campaign_id is distinct from old.campaign_id) then
    raise exception 'That can''t be changed.';
  end if;
  if tg_op = 'INSERT' and not as_gm and (select auth.uid()) is not null and nullif(current_setting('grimoire.reverting', true), '') is null then
    raise exception 'Only the GM gives a status.' using errcode = '42501';
  end if;
  if not as_gm and (
    (new.secret and (tg_op = 'INSERT' or not old.secret))
    or (new.source = 'rest' and (tg_op = 'INSERT' or old.source <> 'rest'))
  ) then
    raise exception 'Only the GM can do that.' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' and not as_gm and not by_command and (
    new.undone is distinct from old.undone or new.ended_at is distinct from old.ended_at
    or new.end_reason is distinct from old.end_reason or new.ends_at is distinct from old.ends_at
    or new.total_seconds is distinct from old.total_seconds or new.secret is distinct from old.secret
    or new.name is distinct from old.name or new.stacks is distinct from old.stacks
    or new.until_rest is distinct from old.until_rest
    or new.caster_id is distinct from old.caster_id or new.length_figures is distinct from old.length_figures
    or new.ended_for is distinct from old.ended_for
  ) then
    raise exception 'That can''t be changed.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- 4. The add command: a caster, the length's figures, and one status ended in the same request ----------------------

drop function public.add_status(uuid, uuid[], text, text, text, boolean, jsonb, bigint, text, boolean, text, text, boolean);

-- As in 20261102350000_m5b_g6_until_rest.sql, plus `caster`, `end_status` and `length_figures`.
create function public.add_status(
  campaign uuid,
  actors uuid[],
  status_name text,
  condition_id text default null,
  icon text default null,
  stacking boolean default false,
  levels jsonb default null,
  timer_seconds bigint default null,
  timer_unit text default null,
  secret boolean default false,
  note text default null,
  source text default 'typed',
  until_rest boolean default false,
  caster uuid default null,
  end_status uuid default null,
  length_figures jsonb default null
) returns setof public.character_statuses
language plpgsql security invoker set search_path = '' as $$
declare
  done uuid[] := private.request_targets('character_statuses');
  who uuid;
  found public.character_statuses;
  ending public.character_statuses;
  now_at bigint := private.clock_now(campaign);
  kept_levels jsonb;
  shown_name text := trim(coalesce(status_name, ''));
  condition text := nullif(trim(coalesce(condition_id, '')), '');
  kind text := coalesce(source, 'typed');
  hidden boolean := coalesce(secret, false) and timer_seconds is not null;
  figures jsonb := case when jsonb_typeof(length_figures) = 'object' and length_figures <> '{}'::jsonb then length_figures end;
  touched uuid[] := '{}';
begin
  -- A repeat returns what the first call put on (not the status it ended).
  if cardinality(done) > 0 then
    return query select s.* from public.character_statuses s where s.id = any (done) and s.id is distinct from end_status;
    return;
  end if;
  if actors is null or cardinality(actors) = 0 or cardinality(actors) > 50 then
    raise exception 'Who has it?';
  end if;
  if length(shown_name) not between 1 and 80 then
    raise exception 'Give the status a name of up to 80 characters.';
  end if;
  if kind not in ('condition', 'typed', 'rest') then
    raise exception 'Where does it come from?';
  end if;
  if timer_seconds is not null and (timer_seconds < 1 or timer_seconds > 3153600000) then
    raise exception 'A timer runs for a whole amount of time above 0.';
  end if;
  if not private.is_gm(campaign) then
    raise exception 'Only the GM gives a status.' using errcode = '42501';
  end if;
  -- The levels, as names in order (each with an id and a name).
  if levels is not null then
    if jsonb_typeof(levels) <> 'array' or jsonb_array_length(levels) not between 1 and 20 then
      raise exception 'A status has 1 to 20 levels.';
    end if;
    select jsonb_agg(jsonb_build_object('id', trim(l ->> 'id'), 'name', trim(l ->> 'name')) order by o) into kept_levels
    from jsonb_array_elements(levels) with ordinality as t(l, o);
    if exists (select 1 from jsonb_array_elements(kept_levels) l where coalesce(l ->> 'name', '') = '' or length(l ->> 'name') > 80) then
      raise exception 'Each level needs a name of up to 80 characters.';
    end if;
  end if;
  -- The caster: a character (or hireling) of this campaign.
  if caster is not null and not exists (select 1 from public.actors a where a.id = caster and a.campaign_id = campaign) then
    raise exception 'Whose is it? Pick a character in this campaign.';
  end if;
  -- The figures its length came from: whole numbers from 1 to 9999, keyed level, spellLevel or roll; only with a timer.
  if length_figures is not null and (
    jsonb_typeof(length_figures) <> 'object'
    or exists (
      select 1 from jsonb_each(length_figures) f
      where f.key not in ('level', 'spellLevel', 'roll')
        or case
          when jsonb_typeof(f.value) = 'number' then (f.value)::numeric <> trunc((f.value)::numeric) or (f.value)::numeric not between 1 and 9999
          else true
        end
    )
  ) then
    raise exception 'The length''s figures are whole numbers from 1 to 9999.';
  end if;
  if figures is not null and timer_seconds is null then
    raise exception 'Only a timed status keeps the figures of its length.';
  end if;
  -- The status to end in the same request: one running in this campaign.
  if end_status is not null then
    select * into ending from public.character_statuses s where s.id = end_status and s.campaign_id = campaign for update;
    if ending.id is null then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    if ending.undone or ending.ended_at is not null then
      raise exception 'That status has already ended.';
    end if;
  end if;

  perform set_config('grimoire.status_command', 'on', true);
  foreach who in array actors loop
    if not exists (select 1 from public.actors a where a.id = who and a.campaign_id = campaign) or not private.may_play(campaign, who) then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    -- The one being ended is left out: the new one is put on beside it, not stacked onto it.
    select * into found from public.character_statuses s
    where s.actor_id = who and s.ended_at is null and not s.undone
      and s.id is distinct from end_status
      and ((condition is not null and s.condition_id = condition) or (condition is null and s.condition_id is null and lower(s.name) = lower(shown_name)))
    order by s.created_at
    limit 1
    for update;
    if found.id is not null then
      if found.stacking and found.stacks < 99 then
        update public.character_statuses s set stacks = s.stacks + 1 where s.id = found.id returning * into found;
      elsif found.levels is not null and coalesce(found.level, 0) < jsonb_array_length(found.levels) - 1 then
        update public.character_statuses s set level = coalesce(s.level, 0) + 1 where s.id = found.id returning * into found;
      end if;
    else
      insert into public.character_statuses (
        campaign_id, actor_id, name, condition_id, icon, stacking, levels, level, source, note,
        started_at, ends_at, total_seconds, unit, secret, until_rest, caster_id, length_figures
      ) values (
        campaign, who, shown_name, condition, nullif(trim(coalesce(icon, '')), ''), coalesce(stacking, false), kept_levels,
        case when kept_levels is not null then 0 end, kind, nullif(trim(coalesce(note, '')), ''),
        now_at,
        case when timer_seconds is not null and not hidden then now_at + timer_seconds end,
        case when not hidden then timer_seconds end,
        case when timer_seconds is not null and not hidden then nullif(trim(coalesce(timer_unit, '')), '') end,
        hidden,
        coalesce(until_rest, false),
        caster,
        case when not hidden then figures end
      )
      returning * into found;
      if hidden then
        insert into public.status_secrets (id, campaign_id, ends_at, total_seconds, unit, length_figures)
        values (found.id, campaign, now_at + timer_seconds, timer_seconds, nullif(trim(coalesce(timer_unit, '')), ''), figures);
      end if;
    end if;
    touched := touched || found.id;
  end loop;
  -- The one ended for it: now, as Remove ends one, naming the status put on in its place.
  if ending.id is not null then
    update public.character_statuses s
    set ended_at = now_at, end_reason = 'removed', ended_for = touched[1]
    where s.id = ending.id;
  end if;
  perform set_config('grimoire.status_command', '', true);
  return query select s.* from public.character_statuses s where s.id = any (touched);
end;
$$;
revoke execute on function public.add_status(uuid, uuid[], text, text, text, boolean, jsonb, bigint, text, boolean, text, text, boolean, uuid, uuid, jsonb) from public, anon;
grant execute on function public.add_status(uuid, uuid[], text, text, text, boolean, jsonb, bigint, text, boolean, text, text, boolean, uuid, uuid, jsonb) to authenticated, service_role;
