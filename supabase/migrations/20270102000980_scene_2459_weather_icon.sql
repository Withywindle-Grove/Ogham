-- Ticket #2459 (std-29): a row of a pack's weather table names its own icon, and the roll keeps it.
--
-- What it changes, plainly. The weather table is the GM's, so a player's device never gets a row's icon from the pack.
-- The database reads it from the row that was rolled and keeps it on the roll, beside the row's words and tags. It keeps
-- one of the nine words the app draws; any other word is none, and then the app shows a tag's icon, else the cloud.
-- A roll of before keeps an empty icon and shows as it did.
-- Adds one column and replaces two function bodies. Nothing is dropped, and no row is written.
-- Read, and left as they are: private.scene_part_weather_rolls sends the whole roll; private.undo_put_back puts back
-- each column that the log line says changed; the roll's log_change trigger fires on table_id and roll, and the icon
-- never changes without one of them.
-- no-canary: the icon is one of nine words, of the rolled row alone, for every member to read, as its result and tags are.

alter table public.weather_rolls add column icon text;
comment on column public.weather_rolls.icon is 'The rolled row''s own icon, read by the database: one of the app''s nine words, or empty.';

-- 1. The rolled row's icon --------------------------------------------------------------------------------------------

-- The same row, with its icon beside its result and tags.
-- builds on: private.weather_reading from 20261226021540_fix_2103_link_marks_for_players.sql
create or replace function private.weather_reading(tbl jsonb, roll text) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  said text := regexp_replace(coalesce(roll, ''), '\s+', '', 'g');
  n integer;
  r jsonb;
  covers int4range;
  result text;
begin
  if said ~ '^\d{1,4}$' then
    n := said::integer;
  elsif said !~ '^\d{1,4}/\d{1,4}$' then
    return null;
  end if;
  for r in
    select x.value from jsonb_array_elements(case when jsonb_typeof(tbl -> 'rows') = 'array' then tbl -> 'rows' else '[]'::jsonb end) x
  loop
    if jsonb_typeof(r) <> 'object' then
      continue;
    end if;
    if n is null then
      if not (jsonb_typeof(r -> 'key') = 'string' and regexp_replace(regexp_replace(r ->> 'key', '\s+', '', 'g'), '[\\|,]', '/', 'g') = said) then
        continue;
      end if;
    else
      covers := case
        when jsonb_typeof(r -> 'min') = 'number' and (r ->> 'min') ~ '^\d{1,6}$' then
          int4range((r ->> 'min')::integer,
            case when jsonb_typeof(r -> 'max') = 'number' and (r ->> 'max') ~ '^\d{1,6}$' then (r ->> 'max')::integer else (r ->> 'min')::integer end, '[]')
        else coalesce(private.row_range(r -> 'roll'), private.row_range(r -> 'level'),
          case when coalesce(position('/' in r ->> 'key'), 0) = 0 then private.row_range(r -> 'key') end)
      end;
      if covers is null or not (n <@ covers) then
        continue;
      end if;
    end if;
    result := coalesce(
      nullif(trim(private.player_link_text(case when jsonb_typeof(r -> 'result') in ('string', 'number') then r ->> 'result' end, '{}')), ''),
      nullif(trim(private.player_link_text(case when jsonb_typeof(r -> 'value') in ('string', 'number') then r ->> 'value' end, '{}')), ''),
      nullif(trim(private.player_link_text(case when jsonb_typeof(r -> 'results') = 'array' then r -> 'results' ->> 0 end, '{}')), '')
    );
    -- A row with no result isn't a row the app reads either.
    if result is null then
      continue;
    end if;
    return jsonb_build_object(
      'result', left(result, 1000),
      'tags', coalesce((
        select jsonb_agg(t.value order by t.at)
        from jsonb_array_elements(case when jsonb_typeof(r -> 'tags') = 'array' then r -> 'tags' else '[]'::jsonb end) with ordinality as t(value, at)
        where jsonb_typeof(t.value) = 'string'
      ), '[]'::jsonb),
      -- The app's own list of words: WEATHER_ICONS in src/modules/expedition/modes.ts. Any other word is none.
      'icon', case when r ->> 'icon' in ('clear', 'cloudy', 'rain', 'storm', 'snow', 'fog', 'wind', 'cold', 'heat') then r ->> 'icon' end
    );
  end loop;
  return null;
end;
$$;

-- 2. The roll keeps it ------------------------------------------------------------------------------------------------

-- The icon goes with the tags each time: read at the entry and at a change of table or roll, kept otherwise, and
-- compared in a player's own Undo. What a device sends for it never counts.
-- builds on: private.weather_roll_rules from 20261114235500_fix_weather_table_readable.sql
create or replace function private.weather_roll_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who uuid := (select auth.uid());
  as_gm boolean := private.is_gm(new.campaign_id);
  reverting boolean := nullif(current_setting('grimoire.reverting', true), '') is not null;
  reading jsonb;
  due jsonb;
begin
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.expeditions x
      where x.id = new.expedition_id and x.campaign_id = new.campaign_id and x.ended_at is null and not x.undone
    ) then
      raise exception 'The weather is entered while an expedition is under way.';
    end if;
    if who is not null and not as_gm
      and (select c.settings ->> 'weatherRolledBy' from public.campaigns c where c.id = new.campaign_id) = 'gm' then
      raise exception 'You don''t have permission to do that.' using errcode = '42501';
    end if;
    if who is not null and not as_gm then
      due := private.weather_now(new.campaign_id, new.expedition_id);
      if due is null then
        raise exception 'The weather isn''t rolled on this expedition.';
      end if;
      if new.period is distinct from (due ->> 'period')::integer then
        raise exception 'That isn''t the weather that''s due. Enter today''s.';
      end if;
      new.starts_at := (due ->> 'startsAt')::bigint;
      if exists (
        select 1 from public.weather_rolls w
        where w.expedition_id = new.expedition_id and w.period = new.period and w.undone and w.entered_by = who
      ) then
        raise exception 'You undid the weather for this step. The GM enters it now.';
      end if;
      if not (coalesce(trim(new.table_id), '') = any (private.campaign_readable_weather_tables(new.campaign_id))) then
        raise exception 'That isn''t one of the setting''s weather tables.';
      end if;
    end if;
    new.table_id := trim(new.table_id);
    new.roll := regexp_replace(coalesce(new.roll, ''), '\s+', '', 'g');
    reading := private.weather_read(new.campaign_id, new.table_id, new.roll);
    new.result := reading ->> 'result';
    new.tags := reading -> 'tags';
    new.icon := reading ->> 'icon';
    new.entered_by := who;
    new.entered_at := now();
    new.corrected_by := null;
    new.undone := false;
    return new;
  end if;
  if old.undone then
    raise exception 'That weather was undone.';
  end if;
  if new.campaign_id is distinct from old.campaign_id or new.expedition_id is distinct from old.expedition_id
    or new.period is distinct from old.period or new.starts_at is distinct from old.starts_at
    or new.entered_by is distinct from old.entered_by or new.entered_at is distinct from old.entered_at
    or new.created_at is distinct from old.created_at then
    raise exception 'That can''t be changed.';
  end if;
  if who is not null and not as_gm then
    -- The entrant's Undo from the toast, and only that, while the toast could still be showing.
    if not (reverting and new.undone and old.entered_by = who and old.entered_at >= now() - interval '30 seconds'
      and new.table_id is not distinct from old.table_id and new.roll is not distinct from old.roll
      and new.result is not distinct from old.result and new.tags is not distinct from old.tags
      and new.icon is not distinct from old.icon
      and new.corrected_by is not distinct from old.corrected_by) then
      raise exception 'Only the GM changes the weather once it''s in.' using errcode = '42501';
    end if;
  elsif not reverting then
    if new.table_id is distinct from old.table_id or new.roll is distinct from old.roll then
      new.table_id := trim(new.table_id);
      new.roll := regexp_replace(coalesce(new.roll, ''), '\s+', '', 'g');
      reading := private.weather_read(new.campaign_id, new.table_id, new.roll);
      new.result := reading ->> 'result';
      new.tags := reading -> 'tags';
      new.icon := reading ->> 'icon';
      new.corrected_by := who;
    else
      new.result := old.result;
      new.tags := old.tags;
      new.icon := old.icon;
      new.corrected_by := old.corrected_by;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
