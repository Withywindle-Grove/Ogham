-- KG-2 (#968; spec docs/specs/keep-pack-gaps.md, "Who reads what"; rulings kpg-2, kpg-5, kpg-6, P-1, P-3, P-5, P-6;
-- hard rule 5): the database keeps a secret condition's parts from players.
--
-- A condition may list its secret parts in `gmOnly` (any of name, notes, duration, levels; 07, KG-1) and give
-- `appearsAs`, the name players see. Then:
--   1. No player reads its library entry, on any road. The readable part of such an entry keeps its `gmOnly` list (the
--      parts it names still go to library_entry_secrets, as for an item), so private.player_facing_entry, which every
--      players' road already asks (the read rule, public.campaign_library, a pack update's players' line, the log's
--      audience for a homebrew entry), tells it from the data alone. The list names parts, never their words.
--        private.secret_condition        new: whether an entry is a condition with a non-empty gmOnly list.
--        private.player_facing_entry     replaces the newest (20261111110000_fix_hidden_data_cache_and_patches.sql):
--                                        a secret condition is not player-facing.
--        private.split_hidden_fields     replaces the newest (20261130200000_g70_one_hidden_field.sql): a secret
--                                        condition's readable part keeps its gmOnly list; and a write of that
--                                        readable part as it is (a kept entry marked removed, an Undo putting the
--                                        readable part back) leaves its hidden part as it is, which the readable part
--                                        alone would otherwise split again into an empty hidden part.
--                                        private.visible_of is left as it is (another open branch replaces it); so a
--                                        pack update's "what changed" counts a secret condition as changed for the GM
--                                        each time (its readable part holds the list, visible_of's answer does not).
--                                        Players' lines are unaffected.
--      Entries already stored are given their list back in their readable part (below; quietly, no log line), and
--      the devices of campaigns using such a pack read the pack again.
--   2. A status made from a secret condition keeps on character_statuses only what players may read: the name players
--      see (`appearsAs` while the name is secret), the effect only when it is not secret, each level's name only when
--      it is not secret (a hidden level is `{}`, so the count and the level it is at stay), the condition's symbol and
--      ring colour (kpg-5: the new column `tone`, as players can no longer look the condition up), and no
--      condition_id while any part is hidden. The truth (the condition's id, name, effect, levels, the name players
--      see) and which parts are secret and which shown go to public.status_hidden_parts, a table only the GM reads,
--      beside status_secrets. A secret length is a secret timer (status_secrets, the built "Hide time left").
--        public.status_hidden_parts      new table, the GM's alone; made by add_status (unlogged, as status_secrets);
--                                        its changes are logged for the GM alone and undone by private.undo_body.
--        character_statuses.tone         new column, null by default (set only for a status from a secret condition).
--        private.condition_whole_in      new: the GM's read of a condition in a campaign (the winning entry, its
--                                        hidden part laid over); null for anyone else.
--        public.add_status               replaces the newest (20261206010000_pp26_status_caster_length.sql), same
--                                        16 arguments: a condition whose winning entry has a secret part is put on
--                                        from the GM's own read of it (its name, effect, levels, symbol, ring colour),
--                                        never from the device's words; a secret length is a secret timer whatever
--                                        the device sends. A status already on is found through the GM's table too.
--                                        A condition with no secret part is put on exactly as before.
--   3. Showing and hiding a part (P-6): two GM-only commands, status.show and status.hide (public.show_status_part,
--      public.hide_status_part). Show copies the part onto the status row (the name, the effect, a level's name, or
--      the length from status_secrets onto the status); hide takes it back off. Each is logged (Simple) and its Undo
--      is the reversing event (both tables are undoable). The condition's id goes back on the row once nothing is
--      hidden, and comes off again with a hide.
--        private.end_statuses            replaces the newest (20261031120000_m5_statuses.sql): a secret timer ends a
--                                        status only while the status is still marked secret (a shown length is on
--                                        the status itself; its old copy in status_secrets no longer counts).
--   4. The log: a line players read names the status by the name they see (the status row's own words); the GM's
--      line names the truth: public.log_names (replaces the newest, 20261207160000_perf_739_log_names.sql) gains
--      `status_truths`, read under the GM table's own rule (a player gets none).
-- Adds a table, a column (null by default) and functions; replaces six functions. Drops, renames and deletes no
-- data. The only data written: the gmOnly list copied into the readable part of conditions that already carry one in
-- their hidden part (nothing removed).

-- 1. A secret condition is the GM's --------------------------------------------------------------------------------

create function private.secret_condition(kind text, data jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select kind = 'condition' and jsonb_typeof(data -> 'gmOnly') = 'array' and jsonb_array_length(data -> 'gmOnly') > 0;
$$;
revoke execute on function private.secret_condition(text, jsonb) from public, anon;
grant execute on function private.secret_condition(text, jsonb) to authenticated, service_role;

-- As in 20261111110000_fix_hidden_data_cache_and_patches.sql, plus: a secret condition is not player-facing.
create or replace function private.player_facing_entry(kind text, data jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(private.player_facing(kind), false)
    and not private.secret_condition(kind, data)
    and (kind <> 'patch' or (
      coalesce(private.player_facing(data -> 'match' ->> 'kind'), false)
      and not ('gmOnly' = any (private.patch_heads(data)))
      and not (data -> 'match' ->> 'kind' = 'rulesSet'
        and private.patch_heads(data) && array['monsters', 'magicItems', 'procedures', 'gmReference'])
    ));
$$;

-- builds on: private.split_hidden_fields from 20261130200000_g70_one_hidden_field.sql
-- As in 20261130200000_g70_one_hidden_field.sql, plus: a secret condition's readable part keeps its gmOnly list, and
-- that readable part written back as it is (the same data, or an Undo putting an earlier readable part back) is stored
-- as it is and its hidden part kept: it holds the list but none of the parts, so splitting it again would empty the
-- hidden part.
create or replace function private.split_hidden_fields() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hidden jsonb;
  keys text[] := private.hidden_keys(new.kind, new.data);
begin
  -- An import's insert that meets an existing entry becomes an update (on conflict): that update splits it.
  if tg_op = 'INSERT' and exists (
    select 1 from public.library_entries x
    where x.pack_id = new.pack_id and x.kind = new.kind and x.pack_entry_id = new.pack_entry_id
  ) then
    return new;
  end if;
  if tg_op = 'UPDATE' and private.secret_condition(new.kind, new.data)
    and (new.data is not distinct from old.data or nullif(current_setting('grimoire.reverting', true), '') is not null) then
    return new;
  end if;
  if cardinality(keys) > 0 or jsonb_typeof(new.data -> 'gmOnly') = 'array' then
    select (case when new.data ? 'gmOnly' then jsonb_build_object('gmOnly', new.data -> 'gmOnly') else '{}'::jsonb end)
        || coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)
      into hidden
      from jsonb_each(new.data) e
      where e.key = any (keys);
    if cardinality(private.one_hidden_labels(new.data)) > 0 and not ('fields' = any (keys)) then
      hidden := hidden || jsonb_build_object('fields', new.data -> 'fields');
    end if;
    -- KG-2: a secret condition's readable part keeps its gmOnly list.
    new.data := private.visible_of(new.kind, new.data)
      || case when private.secret_condition(new.kind, new.data) then jsonb_build_object('gmOnly', new.data -> 'gmOnly') else '{}'::jsonb end;
    insert into public.library_entry_secrets as s (id, pack_id, data) values (new.id, new.pack_id, hidden)
      on conflict (id) do update set data = excluded.data where s.data is distinct from excluded.data;
  elsif tg_op = 'UPDATE' and new.data is distinct from old.data
    and nullif(current_setting('grimoire.reverting', true), '') is null then
    delete from public.library_entry_secrets s where s.id = new.id;
  end if;
  return new;
end;
$$;

-- Conditions stored before this migration with a gmOnly list in their hidden part: the list is copied into their
-- readable part (nothing removed; the parts stay hidden), quietly (no log line: the split is no change anyone made).
create temporary table kg2_secret_conditions as
  select e.id, e.pack_id, s.data -> 'gmOnly' as list
  from public.library_entries e
  join public.library_entry_secrets s on s.id = e.id
  where e.kind = 'condition'
    and jsonb_typeof(s.data -> 'gmOnly') = 'array' and jsonb_array_length(s.data -> 'gmOnly') > 0
    and not (e.data ? 'gmOnly');

alter table public.library_entries disable trigger split_hidden_fields;
alter table public.library_entries disable trigger log_change;
alter table public.library_entries disable trigger refuse_when_retired;

update public.library_entries e
  set data = e.data || jsonb_build_object('gmOnly', k.list)
  from kg2_secret_conditions k
  where e.id = k.id;

set constraints all immediate;

alter table public.library_entries enable trigger refuse_when_retired;
alter table public.library_entries enable trigger log_change;
alter table public.library_entries enable trigger split_hidden_fields;

-- Devices that stored such an entry read the pack again, and no longer get it.
-- realtime-ok: only the campaigns using a pack that holds a secret condition (none or a handful), once.
select private.bump_seen_revs(array(
  select distinct cp.campaign_id from public.campaign_packs cp where cp.pack_id in (select k.pack_id from kg2_secret_conditions k)
));

drop table kg2_secret_conditions;

-- 2. A status from a secret condition --------------------------------------------------------------------------------

-- kpg-5: the ring keeps the condition's own colour. Players can't look a secret condition up, so its status carries
-- the colour itself. Null for every other status (the app reads the condition, as before).
alter table public.character_statuses
  add column tone text check (tone is null or tone in ('light', 'harm', 'boon', 'neutral'));

create table public.status_hidden_parts (
  id uuid primary key references public.character_statuses (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The condition (conditions[].id) it was put on from.
  condition_id text not null check (length(trim(condition_id)) between 1 and 200),
  -- The truth: its name, its effect, its levels ([{ id, name }], in order).
  name text not null check (length(trim(name)) between 1 and 80),
  note text check (note is null or length(note) <= 2000),
  levels jsonb check (levels is null or (jsonb_typeof(levels) = 'array' and jsonb_array_length(levels) between 1 and 20)),
  -- The name players see while the name is hidden (its `appearsAs`; the truth when the name is not secret).
  players_name text not null check (length(trim(players_name)) between 1 and 80),
  -- The parts the pack keeps secret (gmOnly: name, notes, duration, levels), and those shown since (name, notes,
  -- duration, or one level as `level:<its place from 0>`).
  parts text[] not null check (cardinality(parts) between 1 and 4 and parts <@ array['name', 'notes', 'duration', 'levels']),
  shown text[] not null default '{}',
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index status_hidden_parts_campaign on public.status_hidden_parts (campaign_id);

alter table public.status_hidden_parts enable row level security;
grant select, insert, update on public.status_hidden_parts to authenticated;
grant select, insert, update, delete on public.status_hidden_parts to service_role;

create policy "status hidden parts: the GM reads" on public.status_hidden_parts
  for select to authenticated using (private.is_gm(campaign_id));
create policy "status hidden parts: the GM keeps them" on public.status_hidden_parts
  for insert to authenticated with check (private.is_gm(campaign_id));
create policy "status hidden parts: the GM keeps them, again" on public.status_hidden_parts
  for update to authenticated using (private.is_gm(campaign_id)) with check (private.is_gm(campaign_id));

-- As status_secrets' rules: whose status it is never changes, and it belongs to a status of the same campaign.
create function private.status_hidden_part_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (new.id is distinct from old.id or new.campaign_id is distinct from old.campaign_id
    or new.condition_id is distinct from old.condition_id or new.parts is distinct from old.parts) then
    raise exception 'That can''t be changed.';
  end if;
  if not exists (select 1 from public.character_statuses s where s.id = new.id and s.campaign_id = new.campaign_id) then
    raise exception 'That status isn''t in this campaign.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
revoke execute on function private.status_hidden_part_rules() from public, anon, authenticated;

-- Its making isn't logged (the status's own line is, with the words players see); its changes are, for the GM only
-- (no log_audience function of its own: hidden means hidden).
create trigger check_copy_version before insert or update on public.status_hidden_parts
  for each row execute function private.check_copy_version();
create trigger status_hidden_part_rules before insert or update on public.status_hidden_parts
  for each row execute function private.status_hidden_part_rules();
create trigger refuse_when_retired before insert or update or delete on public.status_hidden_parts
  for each row execute function private.refuse_when_retired();
create trigger log_change after update on public.status_hidden_parts
  for each row execute function private.log_change();

insert into public.undoable_tables (name) values ('status_hidden_parts');

-- The GM's read of a condition in a campaign: the winning entry of that id (the GM's exception first, then the
-- homebrew pack, then the stack's order; an entry still in its pack before one kept as removed), its hidden part laid
-- over. Null when the campaign has none, and for anyone but the campaign's GM.
create function private.condition_whole_in(campaign uuid, condition text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select e.data || coalesce(x.data, '{}'::jsonb)
  from public.campaign_packs cp
  join public.packs p on p.id = cp.pack_id
  left join public.campaign_pack_secrets s on s.id = cp.id
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'condition' and e.pack_entry_id = condition
  left join public.library_entry_secrets x on x.id = e.id
  where cp.campaign_id = campaign and private.is_gm(campaign)
  order by coalesce(s.overrides ? ('condition:' || condition), false) desc, e.removed, (p.kind = 'homebrew') desc,
    cp.priority desc, cp.pack_id::text
  limit 1;
$$;
revoke execute on function private.condition_whole_in(uuid, text) from public, anon;
grant execute on function private.condition_whole_in(uuid, text) to authenticated, service_role;

-- The parts of a condition a status keeps secret: its gmOnly list, of the four parts a condition can hide.
create function private.status_secret_parts(whole jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array(
    select distinct g.v
    from jsonb_array_elements_text(case when jsonb_typeof(whole -> 'gmOnly') = 'array' then whole -> 'gmOnly' else '[]'::jsonb end) g(v)
    where g.v in ('name', 'notes', 'duration', 'levels')
    order by 1
  ), '{}');
$$;
revoke execute on function private.status_secret_parts(jsonb) from public, anon;
grant execute on function private.status_secret_parts(jsonb) to authenticated, service_role;

-- The levels players read: each level as it is when levels are not secret, or when that level is shown; else `{}`.
create function private.status_players_levels(levels jsonb, parts text[], shown text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when levels is null or jsonb_typeof(levels) <> 'array' then null
    when not ('levels' = any (parts)) then levels
    else (
      select jsonb_agg(case when ('level:' || (o - 1)) = any (shown) then l else '{}'::jsonb end order by o)
      from jsonb_array_elements(levels) with ordinality as t(l, o)
    )
  end;
$$;
revoke execute on function private.status_players_levels(jsonb, text[], text[]) from public, anon;
grant execute on function private.status_players_levels(jsonb, text[], text[]) to authenticated, service_role;

-- Whether nothing of a status is hidden any more: every secret part shown (levels: every level).
create function private.status_all_shown(parts text[], shown text[], levels jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select not exists (
    select 1 from unnest(parts) p(part)
    where case
      when p.part = 'levels' then exists (
        select 1 from generate_series(0, coalesce(jsonb_array_length(case when jsonb_typeof(levels) = 'array' then levels end), 0) - 1) i
        where not (('level:' || i) = any (shown)))
      else not (p.part = any (shown))
    end
  );
$$;
revoke execute on function private.status_all_shown(text[], text[], jsonb) from public, anon;
grant execute on function private.status_all_shown(text[], text[], jsonb) to authenticated, service_role;

-- As in 20261206010000_pp26_status_caster_length.sql, plus: a condition whose winning entry keeps a part secret is
-- put on from the GM's own read of it, its truth in status_hidden_parts and only its readable parts on the status; a
-- secret length is a secret timer. A status already on is found through status_hidden_parts too, and a typed name
-- never matches a status from a secret condition. Every other status is put on as before.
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
  if cardinality(parts) > 0 then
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
    row_stacking := (whole -> 'stacks') = 'true'::jsonb;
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

-- 3. Show and hide a part ----------------------------------------------------------------------------------------------

-- Shows (`showing`) or hides one secret part of a status: `name`, `notes`, `duration`, or `level:<n>` (a level's
-- name, from 0). The GM's only. Show copies the part onto the status (the length from status_secrets onto it, no
-- longer secret); hide takes it back off (the length back into status_secrets). The condition's id is on the status
-- only while nothing is hidden. A part already as asked, or a repeat of the request, changes nothing. Undo puts both
-- rows back (private.undo_body; both tables are undoable).
create function private.set_status_part(status uuid, part text, showing boolean) returns public.character_statuses
language plpgsql security definer set search_path = '' as $$
declare
  st public.character_statuses;
  t public.status_hidden_parts;
  sec public.status_secrets;
  what text := trim(coalesce(part, ''));
  at_level integer;
  now_shown text[];
begin
  select * into st from public.character_statuses s where s.id = status;
  if st.id is null or not private.is_gm(st.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if private.repeated_request('character_statuses', st.id) or private.repeated_request('status_hidden_parts', st.id) then
    return st;
  end if;
  select * into t from public.status_hidden_parts h where h.id = st.id for update;
  if t.id is null then
    raise exception 'Nothing of that status is kept from the party.';
  end if;
  if st.undone or st.ended_at is not null then
    raise exception 'That status has already ended.';
  end if;
  if what in ('name', 'notes', 'duration') then
    if not (what = any (t.parts)) then
      raise exception 'That part of the status isn''t kept from the party.';
    end if;
  elsif what ~ '^level:[0-9]{1,2}$' then
    at_level := substr(what, 7)::integer;
    if not ('levels' = any (t.parts)) or t.levels is null or at_level >= jsonb_array_length(t.levels) then
      raise exception 'That part of the status isn''t kept from the party.';
    end if;
  else
    raise exception 'Which part of the status?';
  end if;
  if (what = any (t.shown)) = showing then
    return st;
  end if;
  now_shown := case when showing then t.shown || what else array_remove(t.shown, what) end;

  perform set_config('grimoire.status_command', 'on', true);
  update public.status_hidden_parts h set shown = now_shown where h.id = t.id;
  if what = 'name' then
    update public.character_statuses s set name = case when showing then t.name else t.players_name end where s.id = st.id;
  elsif what = 'notes' then
    update public.character_statuses s set note = case when showing then t.note end where s.id = st.id;
  elsif what = 'duration' then
    if showing and st.secret then
      select * into sec from public.status_secrets x where x.id = st.id;
      if sec.id is not null then
        update public.character_statuses s
        set ends_at = sec.ends_at, total_seconds = sec.total_seconds, unit = sec.unit, length_figures = sec.length_figures,
            secret = false
        where s.id = st.id;
      end if;
    elsif not showing and not st.secret and st.ends_at is not null then
      insert into public.status_secrets as x (id, campaign_id, ends_at, total_seconds, unit, length_figures)
      values (st.id, st.campaign_id, st.ends_at, coalesce(st.total_seconds, greatest(st.ends_at - st.started_at, 1)), st.unit, st.length_figures)
      on conflict (id) do update
        set ends_at = excluded.ends_at, total_seconds = excluded.total_seconds, unit = excluded.unit, length_figures = excluded.length_figures;
      update public.character_statuses s
      set ends_at = null, total_seconds = null, unit = null, length_figures = null, secret = true
      where s.id = st.id;
    end if;
  else
    update public.character_statuses s
    set levels = private.status_players_levels(t.levels, t.parts, now_shown)
    where s.id = st.id;
  end if;
  update public.character_statuses s
  set condition_id = case when private.status_all_shown(t.parts, now_shown, t.levels) then t.condition_id end
  where s.id = st.id;
  perform set_config('grimoire.status_command', '', true);
  select * into st from public.character_statuses s where s.id = status;
  return st;
end;
$$;
revoke execute on function private.set_status_part(uuid, text, boolean) from public, anon;
grant execute on function private.set_status_part(uuid, text, boolean) to authenticated, service_role;

create function public.show_status_part(status uuid, part text) returns public.character_statuses
language sql security invoker set search_path = '' as $$
  select * from private.set_status_part(status, part, true);
$$;
revoke execute on function public.show_status_part(uuid, text) from public, anon;
grant execute on function public.show_status_part(uuid, text) to authenticated, service_role;

create function public.hide_status_part(status uuid, part text) returns public.character_statuses
language sql security invoker set search_path = '' as $$
  select * from private.set_status_part(status, part, false);
$$;
revoke execute on function public.hide_status_part(uuid, text) from public, anon;
grant execute on function public.hide_status_part(uuid, text) to authenticated, service_role;

insert into public.logged_commands (name, level, gm_only) values ('status.show', 'simple', true), ('status.hide', 'simple', true);

-- As in 20261031120000_m5_statuses.sql, plus: a secret timer ends a status only while the status is marked secret. A
-- shown length is on the status itself (status.show); its old copy in status_secrets no longer counts.
create or replace function private.end_statuses(campaign uuid, to_at bigint) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if to_at is null then
    return;
  end if;
  perform set_config('grimoire.event_type', 'status.timerEnd', true);
  update public.character_statuses s set ended_at = s.ends_at, end_reason = 'timer'
  where s.campaign_id = campaign and s.ended_at is null and not s.undone and s.ends_at is not null and s.ends_at <= to_at;
  update public.character_statuses s set ended_at = x.ends_at, end_reason = 'timer'
  from public.status_secrets x
  where x.id = s.id and s.campaign_id = campaign and s.secret and s.ended_at is null and not s.undone and x.ends_at <= to_at;
  perform set_config('grimoire.event_type', '', true);
end;
$$;

-- 4. The GM's log names the truth ----------------------------------------------------------------------------------

-- As in 20261207160000_perf_739_log_names.sql, plus `status_truths`: the truth of each status from a secret condition,
-- under status_hidden_parts' own read rule (the GM's alone; a player gets none).
create or replace function public.log_names(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    -- The people (and who is the GM), each with the name on their profile when the reader may read it.
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'base_role', m.base_role,
        'profiles', case when p.id is null then null else jsonb_build_object('display_name', p.display_name) end
      )), '[]'::jsonb)
      from public.members m left join public.profiles p on p.id = m.user_id
      where m.campaign_id = campaign),
    'actors', (
      select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name)), '[]'::jsonb)
      from public.actors a where a.campaign_id = campaign),
    'companies', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)), '[]'::jsonb)
      from public.companies c where c.campaign_id = campaign),
    'field_definitions', (
      select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label)), '[]'::jsonb)
      from public.field_definitions f where f.campaign_id = campaign),
    'campaign_packs', (
      select coalesce(jsonb_agg(jsonb_build_object('id', cp.id, 'pack_name', cp.pack_name)), '[]'::jsonb)
      from public.campaign_packs cp where cp.campaign_id = campaign),
    'inventory_lines', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'category', i.category, 'item_data', i.item_data, 'stack', i.stack, 'qty', i.qty,
        'actor_id', i.actor_id, 'location_id', i.location_id, 'container_line_id', i.container_line_id
      )), '[]'::jsonb)
      from public.inventory_lines i where i.campaign_id = campaign),
    'locations', (
      select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'kind', l.kind)), '[]'::jsonb)
      from public.locations l where l.campaign_id = campaign),
    'character_lights', (
      select coalesce(jsonb_agg(jsonb_build_object('id', cl.id, 'actor_id', cl.actor_id, 'name', cl.name)), '[]'::jsonb)
      from public.character_lights cl where cl.campaign_id = campaign),
    'character_statuses', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'actor_id', s.actor_id, 'name', s.name, 'levels', s.levels, 'level', s.level)), '[]'::jsonb)
      from public.character_statuses s where s.campaign_id = campaign),
    -- KG-2: the truth of a status from a secret condition, for the GM's lines (a player reads none of these rows).
    'status_truths', (
      select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'name', h.name, 'levels', h.levels)), '[]'::jsonb)
      from public.status_hidden_parts h where h.campaign_id = campaign),
    'character_rests', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'actor_id', r.actor_id)), '[]'::jsonb)
      from public.character_rests r where r.campaign_id = campaign),
    'places', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'name', pl.name)), '[]'::jsonb)
      from public.places pl where pl.campaign_id = campaign),
    'group_places', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'place_id', g.place_id)), '[]'::jsonb)
      from public.group_places g where g.campaign_id = campaign),
    'gm_messages', (
      select coalesce(jsonb_agg(jsonb_build_object('id', gm.id, 'body', gm.body)), '[]'::jsonb)
      from public.gm_messages gm where gm.campaign_id = campaign),
    'place_pieces', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pp.id, 'body', pp.body)), '[]'::jsonb)
      from public.place_pieces pp where pp.campaign_id = campaign),
    'piece_shows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', sh.id, 'piece_id', sh.piece_id, 'group_number', sh.group_number)), '[]'::jsonb)
      from public.piece_shows sh where sh.campaign_id = campaign),
    -- The expeditions that ended in a safe place.
    'safe_ends', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id)), '[]'::jsonb)
      from public.expeditions x where x.campaign_id = campaign and x.ended_safe = true),
    'sheet_changes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', sc.id, 'actor_id', sc.actor_id, 'label', sc.label, 'to_value', sc.to_value)), '[]'::jsonb)
      from public.sheet_changes sc where sc.campaign_id = campaign),
    -- Only the purses the reader may read (the read rule decides), so a line names whose it is.
    'purses', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pu.id, 'actor_id', pu.actor_id)), '[]'::jsonb)
      from public.purses pu where pu.campaign_id = campaign),
    'party_moves', (
      select coalesce(jsonb_agg(jsonb_build_object('clock_event_id', pm.clock_event_id, 'turns', pm.turns, 'to_name', pm.to_name, 'from_name', pm.from_name)), '[]'::jsonb)
      from public.party_moves(campaign) pm),
    -- The log's copies of item lines that are gone (used up, dropped, given out of the party), oldest first, so a later
    -- copy wins; under the log's own rules, so a reader gets only copies already in their log. All of them: one
    -- answer is not held to the 1,000 rows a table read sends.
    'gone_lines', (
      select coalesce(jsonb_agg(jsonb_build_object('target_id', e.target_id, 'before', e.before, 'seq', e.seq) order by e.seq), '[]'::jsonb)
      from public.events e
      where e.campaign_id = campaign and e.target_table = 'inventory_lines' and e.after is null),
    -- The expeditions' changes the reader may see, for which were undone.
    'expedition_events', (
      select coalesce(jsonb_agg(jsonb_build_object('reverts_event_id', e.reverts_event_id)), '[]'::jsonb)
      from public.events e
      where e.campaign_id = campaign and e.target_table = 'expeditions')
  );
$$;
