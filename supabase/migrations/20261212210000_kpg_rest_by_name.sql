-- Keep pack gaps (spec docs/specs/keep-pack-gaps.md, "Who reads what"; hard rule 5): one fix forward of
-- 20261212130000_kpg_patch_old_id.sql (applied on TEST; never edited).
--
-- What it changes, plainly.
--   A rest naming a condition the setting doesn't know goes on by name (Francis, 12 Dec 2026, on a card: "add it by
--   name"). 20261212130000 made Push on (the rest flow's `source` 'rest': the rest.pushOn command and the Next turn's
--   rest, private.apply_rest_flow) refuse a condition id that finds no entry, and a refusal inside the Next turn's rest
--   refuses the whole move. Now such a status goes on as a plain status with its name and no condition id, and the
--   rest carries on.
--     public.add_status             replaces the newest (20261212130000_kpg_patch_old_id.sql), same 16 arguments: with
--                                   `source` 'rest', a condition id that finds no entry in the campaign's setting rules
--                                   (private.condition_whole_in, `replaces` included) is dropped and the status is put
--                                   on by its name. An id no condition has or lists in its `replaces` is no secret
--                                   condition this database knows, so the row holds nothing players may not read. An
--                                   id some condition claims that still finds no one entry (an old id two conditions
--                                   claim) is refused, whether or not either is secret (driver's rule, 12 Dec 2026).
--                                   Unchanged: a status from the conditions (`source` 'condition', the GM's + Status)
--                                   with such an id is still refused; an id that finds a secret condition, by its id
--                                   or an old one, is still put on as that secret (name hidden, no id on the row).
-- Replaces one function. No table, column, grant or read rule changes; drops, renames and deletes nothing; writes no
-- stored row.

-- builds on: public.add_status from 20261212130000_kpg_patch_old_id.sql
-- As there, plus: a rest naming a condition id nothing claims is put on by its name, with no condition id; one an
-- old-id clash leaves unresolved is refused.
create or replace function public.add_status(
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
  -- KG-2: the GM's own read of the condition, and the parts it keeps secret.
  whole jsonb;
  parts text[] := '{}';
  true_name text;
  players_name text;
  true_note text := nullif(trim(coalesce(note, '')), '');
  true_levels jsonb;
  row_icon text := nullif(trim(coalesce(icon, '')), '');
  row_tone text;
  row_stacking boolean := coalesce(stacking, false);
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
  -- KG-2: a condition with a secret part is put on from the GM's own read of it, never from the device's words.
  if condition is not null then
    whole := private.condition_whole_in(campaign, condition);
    parts := private.status_secret_parts(whole);
  end if;
  -- Review of PR 1062, Important 2: a status from the conditions whose id the campaign's setting rules don't hold is
  -- never put on plainly (it could be a secret one under an id this database can't read): refused.
  if whole is null and kind = 'condition' then
    raise exception 'That condition isn''t in this campaign''s setting rules. Read the setting again and pick it there.';
  end if;
  -- A rest (Push on, the Next turn's rest) naming a condition id that no condition of the campaign's setting rules has
  -- or lists in its `replaces` goes on by its name alone, with no condition id, and the rest carries on (Francis,
  -- 12 Dec 2026: add it by name). An id some condition claims that still finds no one entry (an old id two conditions
  -- claim, either of which may be secret) is refused: a GM-only fact never reaches a player (driver's rule, 12 Dec).
  if whole is null and kind = 'rest' and condition is not null then
    if exists (
      select 1
      from public.campaign_packs cp
      join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'condition'
      where cp.campaign_id = campaign
        and (e.pack_entry_id = condition or (jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? condition))
    ) then
      raise exception 'More than one condition in this campaign''s setting rules answers to that one. Read the setting again and pick it there.';
    end if;
    condition := null;
  end if;
  if cardinality(parts) > 0 then
    -- A secret condition found by an old id keeps its entry's id now.
    condition := coalesce(nullif(trim(coalesce(whole ->> 'id', '')), ''), condition);
    true_name := left(nullif(trim(coalesce(whole ->> 'name', '')), ''), 80);
    true_name := coalesce(true_name, shown_name);
    if 'name' = any (parts) then
      players_name := left(nullif(trim(coalesce(whole ->> 'appearsAs', '')), ''), 80);
      if players_name is null then
        raise exception 'This condition''s name is secret and its pack gives no name for players.';
      end if;
    else
      players_name := true_name;
    end if;
    true_note := left(coalesce(true_note, nullif(trim(coalesce(whole ->> 'notes', whole ->> 'note', '')), '')), 2000);
    if jsonb_typeof(whole -> 'levels') = 'array' and jsonb_array_length(whole -> 'levels') between 1 and 20
      and not exists (
        select 1 from jsonb_array_elements(whole -> 'levels') l
        where jsonb_typeof(l) <> 'object' or coalesce(trim(l ->> 'name'), '') = '' or length(trim(l ->> 'name')) > 80
      ) then
      select jsonb_agg(jsonb_build_object('id', coalesce(nullif(trim(l ->> 'id'), ''), trim(l ->> 'name')), 'name', trim(l ->> 'name')) order by o)
        into true_levels
      from jsonb_array_elements(whole -> 'levels') with ordinality as t(l, o);
    else
      true_levels := kept_levels;
    end if;
    kept_levels := true_levels;
    row_icon := coalesce(left(nullif(trim(coalesce(whole ->> 'icon', '')), ''), 40), row_icon);
    row_tone := case when whole ->> 'tone' in ('light', 'harm', 'boon', 'neutral') then whole ->> 'tone' end;
    row_stacking := coalesce((whole -> 'stacks') = 'true'::jsonb, false);
    -- A secret length is a secret timer, whatever the device sends.
    hidden := hidden or ('duration' = any (parts) and timer_seconds is not null);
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
    -- The one being ended is left out: the new one is put on beside it, not stacked onto it. A status from a secret
    -- condition keeps its condition in the GM's table; a typed name never matches it.
    select * into found from public.character_statuses s
    where s.actor_id = who and s.ended_at is null and not s.undone
      and s.id is distinct from end_status
      and (
        (condition is not null and (s.condition_id = condition
          or exists (select 1 from public.status_hidden_parts h where h.id = s.id and h.condition_id = condition)))
        or (condition is null and s.condition_id is null and lower(s.name) = lower(shown_name)
          and not exists (select 1 from public.status_hidden_parts h where h.id = s.id))
      )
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
        started_at, ends_at, total_seconds, unit, secret, until_rest, caster_id, length_figures, tone
      ) values (
        campaign, who,
        case when cardinality(parts) > 0 then players_name else shown_name end,
        case when cardinality(parts) > 0 then null else condition end,
        row_icon, row_stacking,
        case when cardinality(parts) > 0 then private.status_players_levels(kept_levels, parts, '{}') else kept_levels end,
        case when kept_levels is not null then 0 end, kind,
        case when cardinality(parts) > 0 then (case when 'notes' = any (parts) then null else true_note end)
             else nullif(trim(coalesce(note, '')), '') end,
        now_at,
        case when timer_seconds is not null and not hidden then now_at + timer_seconds end,
        case when not hidden then timer_seconds end,
        case when timer_seconds is not null and not hidden then nullif(trim(coalesce(timer_unit, '')), '') end,
        hidden,
        coalesce(until_rest, false),
        caster,
        case when not hidden then figures end,
        row_tone
      )
      returning * into found;
      if hidden then
        insert into public.status_secrets (id, campaign_id, ends_at, total_seconds, unit, length_figures)
        values (found.id, campaign, now_at + timer_seconds, timer_seconds, nullif(trim(coalesce(timer_unit, '')), ''), figures);
      end if;
      if cardinality(parts) > 0 then
        insert into public.status_hidden_parts (id, campaign_id, condition_id, name, note, levels, players_name, parts)
        values (found.id, campaign, condition, true_name, true_note, kept_levels, players_name, parts);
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
