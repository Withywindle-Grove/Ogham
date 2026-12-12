-- Review of PR 1062 (keep pack gaps, KG-2 #968; spec docs/specs/keep-pack-gaps.md, "Who reads what"; hard rule 5),
-- Important 1 to 3: three ways a secret condition's truth still reached players. A fix forward of
-- 20261211080000_kg2_968_secret_statuses.sql and 20261211090000_kg2_968_secret_statuses_fix.sql (both applied on TEST;
-- never edited).
--
-- What it changes, plainly.
--   1. The players' log keeps no hidden part (Important 1). A show writes the truth onto the status row, and that
--      change is logged with the character's audience; so after a Hide, or an Undo of the show, every player's read of
--      the log still held it (the show's line, the hide's own line, the Undo's line). The read rule on public.events
--      gains one test, beside private.gm_only_event: a player (not the GM) does not read a line on a status from a
--      secret condition whose before or after values hold a part that is hidden now: the true name, a secret effect, a
--      secret length (any of its timer values), a hidden level's name, or the condition's id while any part is hidden.
--      It reads the GM's table (status_hidden_parts) as it is now, so a part shown again makes its lines the players'
--      again, and an Undo of a hide does too. Nothing is written or erased: the lines stay as they were (hard rule 4).
--        private.status_line_hidden    new: that test, for one line (the GM is never refused).
--        the policy "events: read what you may see" on public.events: changed in place (alter policy, not dropped),
--                                      as in 20261122110000_k22_tell.sql plus the new test, asked only for a line on
--                                      character_statuses. private.event_readable and private.gm_only_event are not
--                                      touched (another open branch, MG-1, replaces gm_only_event).
--      What players read of a hide is then nothing while the part stays hidden: the hide's own line holds the truth in
--      its before values (which its Undo needs), so it is the GM's alone.
--   2. add_status no longer fails open (Important 2).
--        private.condition_whole_in    replaces the newest (20261211080000_kg2_968_secret_statuses.sql): an id no entry
--                                      has still finds the one entry of a pack whose `replaces` lists it, as
--                                      private.location_now reads a place (an old id two entries of one pack claim
--                                      finds neither). An entry that has the id itself wins first, in any pack.
--        public.add_status             replaces the newest (20261211090000_kg2_968_secret_statuses_fix.sql), same 16
--                                      arguments: a status put on from a condition (`source` 'condition') whose id
--                                      finds no entry is refused, never put on plainly from the device's words; a
--                                      secret condition found by an old id keeps its entry's id now in the GM's table
--                                      (and is found by it when put on again). Everything else is as before.
--   3. A patch on a secret condition is the GM's (Important 3). A patch that names a secret condition by id and changes
--      no secret part (its symbol, say) stayed player-facing, and its `match` carried the id.
--        private.patch_hides_target_field  replaces the newest (20261206140000_perf_library_faster.sql): a patch whose
--                                      `match.ids` names a secret condition (a condition with a non-empty gmOnly list)
--                                      hides a target field, as one changing a gmOnly part does. Every road a players'
--                                      patch takes already asks this function (the read rule, the campaign's library,
--                                      a pack update's players' line); the test sits in the loop over matched entries
--                                      it already runs, with no second function call per entry (review nit 4).
--                                      private.player_facing_entry is not changed: it reads the patch alone and cannot
--                                      know whether the condition it names is secret.
-- Adds one function; replaces three; changes one read rule in place. No table, column or grant changes; drops, renames
-- and deletes nothing; writes no stored row.

-- 1. The players' log keeps no hidden part -------------------------------------------------------------------------------

-- Does this line on a status hold a part that is hidden from players now? Never for the GM, nor for a status with
-- nothing kept from the party. Reads the GM's table as the database owner (the events read rule calls it).
create function private.status_line_hidden(campaign uuid, status uuid, before jsonb, after jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.status_hidden_parts h
    cross join lateral (select v from (values (before), (after)) as t(v) where jsonb_typeof(v) = 'object') snap
    where h.id = status and h.campaign_id = campaign
      and not private.is_gm(campaign)
      and (
        ('name' = any (h.parts) and not ('name' = any (h.shown)) and h.name <> h.players_name and snap.v ->> 'name' = h.name)
        or ('notes' = any (h.parts) and not ('notes' = any (h.shown)) and snap.v ->> 'note' is not null)
        or ('duration' = any (h.parts) and not ('duration' = any (h.shown)) and (
          snap.v ->> 'ends_at' is not null or snap.v ->> 'total_seconds' is not null
          or snap.v ->> 'unit' is not null or snap.v ->> 'length_figures' is not null))
        or ('levels' = any (h.parts) and jsonb_typeof(snap.v -> 'levels') = 'array' and exists (
          select 1 from jsonb_array_elements(snap.v -> 'levels') with ordinality as l(x, o)
          where l.x <> '{}'::jsonb and not (('level:' || (l.o - 1)) = any (h.shown))))
        or (snap.v ->> 'condition_id' is not null and not private.status_all_shown(h.parts, h.shown, h.levels))
      )
  );
$$;
revoke execute on function private.status_line_hidden(uuid, uuid, jsonb, jsonb) from public, anon;
grant execute on function private.status_line_hidden(uuid, uuid, jsonb, jsonb) to authenticated, service_role;

-- As in 20261122110000_k22_tell.sql, plus private.status_line_hidden for a line on a status (`case` keeps every other
-- line from paying for it).
alter policy "events: read what you may see" on public.events
  using (
    private.event_readable(campaign_id, target_table, target_id, after, before, reveal_at, seq, audience, owner_user_id, group_user_ids)
    and not private.gm_only_event(campaign_id, type, id, reverts_event_id)
    and case when target_table = 'character_statuses' then not private.status_line_hidden(campaign_id, target_id, before, after) else true end
  );

-- 2. add_status no longer fails open ----------------------------------------------------------------------------------

-- builds on: private.condition_whole_in from 20261211080000_kg2_968_secret_statuses.sql
-- As there, plus: an id no entry has finds the one entry of a pack whose `replaces` lists it (as private.location_now);
-- an entry with the id itself is first, in any pack. Its readable part keeps its own `id`, which add_status reads.
create or replace function private.condition_whole_in(campaign uuid, condition text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select e.data || coalesce(x.data, '{}'::jsonb)
  from public.campaign_packs cp
  join public.packs p on p.id = cp.pack_id
  left join public.campaign_pack_secrets s on s.id = cp.id
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'condition'
    and (e.pack_entry_id = condition or (
      jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? condition
      and not exists (
        select 1 from public.library_entries o where o.pack_id = e.pack_id and o.kind = 'condition' and o.pack_entry_id = condition)
      and (
        select count(distinct c.pack_entry_id) from public.library_entries c
        where c.pack_id = e.pack_id and c.kind = 'condition'
          and jsonb_typeof(c.data -> 'replaces') = 'array' and (c.data -> 'replaces') ? condition) = 1))
  left join public.library_entry_secrets x on x.id = e.id
  where cp.campaign_id = campaign and private.is_gm(campaign)
  order by (e.pack_entry_id = condition) desc, coalesce(s.overrides ? ('condition:' || e.pack_entry_id), false) desc,
    e.removed, (p.kind = 'homebrew') desc, cp.priority desc, cp.pack_id::text
  limit 1;
$$;

-- builds on: public.add_status from 20261211090000_kg2_968_secret_statuses_fix.sql
-- As there, plus: a status put on from a condition whose id finds no entry in the campaign's setting rules is refused
-- (never put on plainly from the device's words); a secret condition found by an old id keeps its entry's id now.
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
  -- Review of PR 1062, Important 2: a condition the campaign's setting rules don't hold is never put on plainly (it
  -- could be a secret one under an id this database can't read).
  if kind = 'condition' and whole is null then
    raise exception 'That condition isn''t in this campaign''s setting rules. Read the setting again and pick it there.';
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

-- 3. A patch on a secret condition is the GM's ------------------------------------------------------------------------

-- builds on: private.patch_hides_target_field from 20261206140000_perf_library_faster.sql
-- As there, plus: a patch whose match.ids names a secret condition (one with a non-empty gmOnly list) is the GM's,
-- whatever it changes: its match carries the condition's id, which players never read while a part is secret.
create or replace function private.patch_hides_target_field(patch_pack uuid, patch jsonb) returns boolean
language sql stable security definer set search_path = '' as $$
  with target as materialized (
    select patch -> 'match' ->> 'kind' as kind,
      private.patch_heads(patch) as heads,
      private.patch_paths(patch) as paths,
      private.patch_ids(patch) as ids,
      nullif(btrim(case when jsonb_typeof(patch -> 'match' -> 'category') = 'string' then patch -> 'match' ->> 'category' else '' end), '') as category
  ), alongside as (
    select patch_pack as pack_id
    union
    select other.pack_id
    from public.campaign_packs mine
    join public.campaign_packs other on other.campaign_id = mine.campaign_id
    where mine.pack_id = patch_pack
  )
  select exists (
    select 1
    from target
    join public.library_entries e on e.kind = target.kind
      and (cardinality(target.ids) = 0 or e.pack_entry_id = any (target.ids))
    join alongside on alongside.pack_id = e.pack_id
    -- Only an entry with a hidden part can keep a field hidden (private.visible_of moves gmOnly and every hidden
    -- section there), so the others are never merged. The category is still read on the whole entry: it may itself
    -- be one of the hidden fields.
    join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select e.data || s.data as whole) w
    -- The category is tested first, and the costly tests only for an entry that passes it (`case` fixes the order;
    -- the result is that of the two joined by `and`).
    where case when (target.category is null or w.whole ->> 'category' = target.category
        or exists (select 1 from jsonb_each(case when jsonb_typeof(w.whole -> 'byOption') = 'object' then w.whole -> 'byOption' else '{}'::jsonb end) o
                   where jsonb_typeof(o.value) = 'object' and o.value ->> 'category' = target.category)) is not true then false
      else (target.heads && case
          when e.kind = 'rulesSet' then private.hidden_keys(e.kind, w.whole)
          else coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(w.whole -> 'gmOnly') = 'array' then w.whole -> 'gmOnly' else '[]'::jsonb end)), '{}')
        end
        -- G-70: a label hidden one by one, a path under it, or the whole block holding it.
        or exists (
          select 1
          from unnest(private.one_hidden_labels(w.whole)) l(label)
          cross join unnest(target.paths) p(path)
          where p.path = 'fields' or p.path = 'fields.' || l.label or starts_with(p.path, 'fields.' || l.label || '.')
        )
        -- Review of PR 1062, Important 3: a patch naming a secret condition by id is the GM's, whatever it changes.
        or (e.kind = 'condition' and cardinality(target.ids) > 0
          and jsonb_typeof(w.whole -> 'gmOnly') = 'array' and jsonb_array_length(w.whole -> 'gmOnly') > 0)) end
  )
  -- #375: an item's startsUnidentified is never a player's (⚑ B-3 = A), so a patch that changes it is the GM's, whatever
  -- it matches.
  or exists (select 1 from target where target.kind = 'item' and 'startsUnidentified' = any (target.heads))
  -- K22a: a patch on an unidentified item's untold truth, when it targets that item (by id, or by its category: either
  -- way private.is_masked alone says whether the item is hidden, #453).
  or exists (
    select 1
    from target
    join public.library_entries e on target.kind = 'item' and e.kind = 'item'
      and (e.pack_entry_id = any (target.ids) or (cardinality(target.ids) = 0 and target.category is not null))
    join alongside on alongside.pack_id = e.pack_id
    cross join lateral (
      select e.data || coalesce((select s.data from public.library_entry_secrets s where s.id = e.id), '{}'::jsonb) as whole
    ) w
    -- The category first, as above: private.patch_touches_face ran for every item of every pack, once per patch.
    -- (`case` fixes the order of all three tests; the result is that of the three joined by `and`.)
    where case
      when (target.category is null or w.whole ->> 'category' = target.category) is not true then false
      when private.patch_touches_face(patch, w.whole) is not true then false
      else exists (
        select 1 from public.campaign_packs cp
        where cp.pack_id = e.pack_id
          and private.is_masked(w.whole, private.unidentified_categories(cp.campaign_id))
          and not private.patch_told_in(cp.campaign_id, e.pack_id, e.pack_entry_id, patch, w.whole))
      end
  );
$$;
