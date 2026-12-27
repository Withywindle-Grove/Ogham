-- The fixes that the review of PR 2193 (the Pack tab, docs/specs/pack-tab.md) asked for in the database. Data and logic only.
--
-- What it changes, plainly.
--   1. Replaces private.with_modifiers: an item of the lists that would bring a thing past 20 modifiers leaves the rest out, so
--      a tell of everything never fails on it; and it is `volatile`, since it makes ids.
--   2. Replaces private.guard_conditions: a modifier that a tell brings from the item's entry is marked `brought` on the line,
--      and a hide takes off the marked ones. Before, it looked them up in the entry as it is at the hide, so one that an
--      edit or an Update had changed since the tell stayed, for the item's players to read (hard rule 5). A mark that a person put
--      on the thing stays now, also when it is the same as one of the entry's.
--   3. Replaces private.move_split_figures (#2208): an Update taken back also takes back the figures of a block that the pack keeps
--      for the GM (`gmOnly`). It read only the visible part of the old entry. Adds private.note_hidden_figures and its three
--      triggers on public.library_entry_secrets, which keep the old hidden block for the rest of the statement.
--      Replaces private.move_line_figures and adds private.held_moves: a figure goes back only to a line that held it before,
--      so a figure of the GM's in a later version reaches no player (hard rule 5).
--   4. Replaces private.no_things_for_the_dead: a dead character's line can't be made more of either.
-- Drops, renames and deletes nothing; changes no row already there. No read rule changes. A modifier that a tell brought before
-- this migration has no mark, so a hide leaves it on its line: only the test project can hold one.
--
-- builds on: private.with_modifiers from 20261230000150_pack_2229_own_modifiers.sql
-- builds on: private.guard_conditions from 20261230000150_pack_2229_own_modifiers.sql
-- builds on: private.move_split_figures from 20261230000100_fix_2208_old_bonus.sql
-- builds on: private.move_line_figures from 20261230000100_fix_2208_old_bonus.sql
-- builds on: private.no_things_for_the_dead from 20261230000070_km2_1870_dead_to_stash.sql

-- 1. The modifiers of an item of the lists -----------------------------------------------------------------------------------

-- As in 20261230000150_pack_2229_own_modifiers.sql, but for the limit, `volatile` and the `brought` mark.
create or replace function private.with_modifiers(campaign uuid, now_on jsonb, modifiers jsonb, strict boolean) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  one jsonb;
  adding jsonb;
  own_name text;
  own_words text;
  effects jsonb;
begin
  if jsonb_typeof(modifiers) is distinct from 'array' then
    return now_on;
  end if;
  for one in select m.value from jsonb_array_elements(modifiers) with ordinality m(value, at) order by m.at loop
    if one -> 'custom' = 'true'::jsonb then
      own_name := private.stock_trim(private.plain_link_text(coalesce(one ->> 'name', '')));
      own_words := private.stock_trim(private.plain_link_text(coalesce(one ->> 'words', '')));
      effects := private.own_effects(one -> 'effects');
      if char_length(own_name) not between 1 and 60 or char_length(own_words) > 500 or effects is null then
        if not strict then
          continue;
        elsif effects is null then
          raise exception 'What a modifier changes must be whole numbers.';
        elsif char_length(own_words) > 500 then
          raise exception 'A modifier''s words are 500 characters at most.';
        end if;
        raise exception 'A modifier''s name is 1 to 60 characters.';
      end if;
      adding := jsonb_build_object('custom', true, 'name', own_name, 'words', own_words)
        || case when effects = '{}'::jsonb then '{}'::jsonb else jsonb_build_object('effects', effects) end;
      continue when exists (select 1 from jsonb_array_elements(now_on) c where c.value - 'id' - 'brought' = adding);
      adding := adding || jsonb_build_object('id', gen_random_uuid());
    else
      adding := private.thing_condition(campaign, one ->> 'id') - 'next';
      if adding is null then
        continue when not strict;
        raise exception 'That condition isn''t one for things here.';
      end if;
      continue when exists (select 1 from jsonb_array_elements(now_on) c where c.value ->> 'id' = adding ->> 'id' and not c.value ? 'custom');
    end if;
    if jsonb_array_length(now_on) >= 20 then
      exit when not strict;
      raise exception 'A thing has 20 modifiers at most.';
    end if;
    now_on := now_on || jsonb_build_array(adding);
  end loop;
  return now_on;
end;
$$;

-- As in 20261230000150_pack_2229_own_modifiers.sql, but for the `brought` mark.
create or replace function private.guard_conditions() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  splitting text := nullif(current_setting('grimoire.splitting', true), '');
  reverting text := nullif(current_setting('grimoire.reverting', true), '');
  changed boolean;
  before_it integer;
  one_off boolean := new.library_entry_id is null and new.source_pack_id is null;
begin
  if tg_op = 'INSERT' then
    new.conditions := coalesce(new.conditions, '[]'::jsonb);
    changed := new.conditions <> '[]'::jsonb;
  else
    changed := new.conditions is distinct from old.conditions;
  end if;
  if changed and not ((select auth.uid()) is null
    or reverting is not null
    or coalesce(nullif(current_setting('grimoire.conditions', true), '') = new.id::text, false)
    or (tg_op = 'INSERT' and splitting is not null
        and coalesce(new.conditions = (select l.conditions from public.inventory_lines l where l.id::text = splitting), false))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if jsonb_typeof(new.item_data) = 'object' and new.item_data ? 'modifiers' then
    -- A split and an Undo bring the conditions as they were.
    if splitting is null and reverting is null then
      before_it := jsonb_array_length(new.conditions);
      new.conditions := private.with_modifiers(new.campaign_id, new.conditions, new.item_data -> 'modifiers', one_off);
      -- Those a tell brings say so, so a hide knows them again, whatever their entry says by then.
      if tg_op = 'UPDATE' and not one_off then
        select coalesce(jsonb_agg(case when c.at > before_it then c.value || '{"brought": true}'::jsonb else c.value end order by c.at), '[]'::jsonb)
          into new.conditions
        from jsonb_array_elements(new.conditions) with ordinality c(value, at);
      end if;
    end if;
    new.item_data := new.item_data - 'modifiers';
  end if;
  -- The GM hides again something of an item that started as its face (public.untell_item; the shut spark is not counted):
  -- the modifiers its entry brought go with the other parts its face leaves out, and one that a person put on stays. The
  -- next tell of all brings them back.
  if tg_op = 'UPDATE' and reverting is null and new.conditions <> '[]'::jsonb
    and (not new.identified or 'name' = any (old.revealed_fields))
    and exists (select 1 from unnest(old.revealed_fields) f where f <> 'magic' and not (f = any (new.revealed_fields))) then
    select coalesce(jsonb_agg(c.value order by c.at), '[]'::jsonb) into new.conditions
    from jsonb_array_elements(new.conditions) with ordinality c(value, at)
    where c.value -> 'brought' is distinct from 'true'::jsonb;
  end if;
  return new;
end;
$$;

-- 2. An Update taken back, with a block that is the GM's ---------------------------------------------------------------------

-- The weapon and armour blocks of an entry's hidden part as they were, when a magic bonus in them changes:
-- private.split_hidden_fields writes the hidden part before the entry's own statement ends, so private.move_split_figures finds
-- only the new one. Kept for that statement alone, by the entry's id.
create function private.note_hidden_figures() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.hidden_figures_before',
    (coalesce(nullif(current_setting('grimoire.hidden_figures_before', true), '')::jsonb, '{}'::jsonb)
      || jsonb_build_object(coalesce(new.id, old.id)::text,
        case when tg_op = 'INSERT' then '{}'::jsonb else private.figure_blocks(old.data) end))::text, true);
  return null;
end;
$$;
revoke execute on function private.note_hidden_figures() from public, anon, authenticated;
-- Asked of a changed bonus alone, so an Update of a large pack calls it for no other entry.
create trigger note_hidden_figures after update on public.library_entry_secrets
  for each row when (old.data #> '{weapon,magicBonus}' is distinct from new.data #> '{weapon,magicBonus}'
    or old.data #> '{armour,magicBonus}' is distinct from new.data #> '{armour,magicBonus}') execute function private.note_hidden_figures();
create trigger note_new_hidden_figures after insert on public.library_entry_secrets
  for each row when (new.data #> '{weapon,magicBonus}' is not null or new.data #> '{armour,magicBonus}' is not null)
  execute function private.note_hidden_figures();
create trigger note_gone_hidden_figures after delete on public.library_entry_secrets
  for each row when (old.data #> '{weapon,magicBonus}' is not null or old.data #> '{armour,magicBonus}' is not null)
  execute function private.note_hidden_figures();

-- Of an entry's figures put back, those that this line held before (private.split_figures keeps them for the line and for
-- each side of its log lines). What the line never held, its player never read: a figure of the GM's in a later version.
create function private.held_moves(line uuid, moves jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  with held as materialized (
    select h.blocks from private.split_figures k cross join lateral (values (k.was), (k.became)) h(blocks)
    where k.row_id = held_moves.line and k.side = 'line'
    union all
    select h.blocks from public.events e join private.split_figures k on k.row_id = e.id and k.side in ('before', 'after')
    cross join lateral (values (k.was), (k.became)) h(blocks)
    where e.target_id = held_moves.line and e.target_table = 'inventory_lines'
  )
  select coalesce(jsonb_agg(m.move), '[]'::jsonb)
  from jsonb_array_elements(moves) m(move)
  where exists (select 1 from held h
    where private.figure_with(h.blocks -> (m.move ->> 'block') -> (m.move ->> 'key'), 0) = private.figure_with(m.move -> 'to', 0));
$$;
revoke execute on function private.held_moves(uuid, jsonb) from public, anon, authenticated;

-- As in 20261230000100_fix_2208_old_bonus.sql, but for the figures that go back (`whole` left out): only those the line held.
create or replace function private.move_line_figures(changes jsonb, everywhere boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.moving_figures', 'on', true);
  -- The log first, while the lines still say what they are. A log line keeps only the columns that changed, so whether its
  -- line was unidentified, and what was told, is read from the snapshot, else from the line's history (as in
  -- 20261226000420_fix_1995_face_charges.sql).
  with items as materialized (
    select (c ->> 'pack')::uuid as pack, c ->> 'entry' as entry, c -> 'moves' as moves, c -> 'whole' as whole from jsonb_array_elements(changes) c
  ), copies as materialized (
    select l.id, m.moves, i.whole from items i join public.inventory_lines l on l.source_pack_id = i.pack and l.source_entry_id = i.entry
    cross join lateral (select case when i.whole is null then private.held_moves(l.id, i.moves) else i.moves end as moves) m
    union
    -- A line that is gone: its removal, or its making, holds the whole row.
    select e.target_id, case when i.whole is null then private.held_moves(e.target_id, i.moves) else i.moves end, i.whole
    from public.events e
    join items i on i.pack::text = coalesce(e.before, e.after) ->> 'source_pack_id' and i.entry = coalesce(e.before, e.after) ->> 'source_entry_id'
    where e.target_table = 'inventory_lines' and (e.before is null or e.after is null)
      and (everywhere or e.campaign_id in (select cp.campaign_id from public.campaign_packs cp join items x on x.pack = cp.pack_id))
  ), held as materialized (
    -- `offset 0`: each side is worked out once, here.
    select e.id, e.seq, e.target_id, e.campaign_id, e.before, e.after, m.before_became, m.after_became, c.whole
    from copies c join public.events e on e.target_id = c.id and e.target_table = 'inventory_lines'
    cross join lateral (select private.moved_figures(e.before -> 'item_data', c.moves) as before_became,
      private.moved_figures(e.after -> 'item_data', c.moves) as after_became offset 0) m
    where (e.before ? 'item_data' or e.after ? 'item_data')
      and (m.before_became is distinct from e.before -> 'item_data' or m.after_became is distinct from e.after -> 'item_data')
  ), state_at as materialized (
    -- A side that holds a whole row says both itself, so its history is not read.
    select h.*,
      case when coalesce(h.before ? 'identified', true) and coalesce(h.after ? 'identified', true) then null else coalesce(
        (select p.after ->> 'identified' from public.events p where p.campaign_id = h.campaign_id
          and p.target_table = 'inventory_lines' and p.target_id = h.target_id and p.seq < h.seq and p.after ? 'identified'
          order by p.seq desc limit 1),
        (select n.before ->> 'identified' from public.events n where n.campaign_id = h.campaign_id
          and n.target_table = 'inventory_lines' and n.target_id = h.target_id and n.seq > h.seq and n.before ? 'identified'
          order by n.seq limit 1),
        (select l.identified::text from public.inventory_lines l where l.id = h.target_id)) end as identified,
      case when coalesce(h.before ? 'revealed_fields', true) and coalesce(h.after ? 'revealed_fields', true) then null else coalesce(
        (select p.after -> 'revealed_fields' from public.events p where p.campaign_id = h.campaign_id
          and p.target_table = 'inventory_lines' and p.target_id = h.target_id and p.seq < h.seq and p.after ? 'revealed_fields'
          order by p.seq desc limit 1),
        (select n.before -> 'revealed_fields' from public.events n where n.campaign_id = h.campaign_id
          and n.target_table = 'inventory_lines' and n.target_id = h.target_id and n.seq > h.seq and n.before ? 'revealed_fields'
          order by n.seq limit 1),
        (select to_jsonb(l.revealed_fields) from public.inventory_lines l where l.id = h.target_id),
        '[]'::jsonb) end as told
    from held h
  ), sides as materialized (
    select s.id, s.campaign_id, v.side, v.data as was, v.became
    from state_at s
    cross join lateral (values
      ('before', s.before -> 'item_data', s.before_became, coalesce(s.before ->> 'identified', s.identified), coalesce(s.before -> 'revealed_fields', s.told)),
      ('after', s.after -> 'item_data', s.after_became, coalesce(s.after ->> 'identified', s.identified), coalesce(s.after -> 'revealed_fields', s.told))
    ) v(side, data, became, identified, told)
    where v.became is distinct from v.data and v.identified is not null
      and private.bonus_untold(v.identified = 'true', v.told, v.data, s.whole)
  ), kept as (
    insert into private.split_figures as k (row_id, side, campaign_id, was, became)
    select s.id, s.side, s.campaign_id, private.figure_blocks(s.was), private.figure_blocks(s.became) from sides s
    on conflict (row_id, side) do update set was = excluded.was, became = excluded.became, created_at = now()
  )
  -- realtime-ok: only the log lines of items that were unidentified then and hold such a figure; a listening device reads
  -- the copy with the plain figure, which is the fix.
  update public.events e set
    before = case when s.before is null then e.before else jsonb_set(e.before, '{item_data}', s.before) end,
    after = case when s.after is null then e.after else jsonb_set(e.after, '{item_data}', s.after) end
  from (
    select x.id, (array_agg(x.became) filter (where x.side = 'before'))[1] as before,
      (array_agg(x.became) filter (where x.side = 'after'))[1] as after
    from sides x group by x.id
  ) s
  where e.id = s.id;

  with items as materialized (
    select (c ->> 'pack')::uuid as pack, c ->> 'entry' as entry, c -> 'moves' as moves, c -> 'whole' as whole from jsonb_array_elements(changes) c
  ), copies as materialized (
    select l.id, l.campaign_id, l.item_data as was, private.moved_figures(l.item_data, case when i.whole is null then private.held_moves(l.id, i.moves) else i.moves end) as became
    from items i join public.inventory_lines l on l.source_pack_id = i.pack and l.source_entry_id = i.entry
    where private.bonus_untold(l.identified, to_jsonb(l.revealed_fields), l.item_data, i.whole)
  ), kept as (
    insert into private.split_figures as k (row_id, side, campaign_id, was, became)
    select c.id, 'line', c.campaign_id, private.figure_blocks(c.was), private.figure_blocks(c.became)
    from copies c where c.became is distinct from c.was
    on conflict (row_id, side) do update set was = excluded.was, became = excluded.became, created_at = now()
  )
  -- realtime-ok: only the lines of such items whose bonus is not told; a listening device reads the plain figure, which is
  -- the fix.
  update public.inventory_lines l set item_data = c.became from copies c where l.id = c.id and c.became is distinct from c.was;
  perform set_config('grimoire.moving_figures', '', true);
end;
$$;

-- As in 20261230000100_fix_2208_old_bonus.sql, but for the old entry's hidden blocks.
create or replace function private.move_split_figures() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changes jsonb;
  noted jsonb := coalesce(nullif(current_setting('grimoire.hidden_figures_before', true), '')::jsonb, '{}'::jsonb);
begin
  perform set_config('grimoire.hidden_figures_before', '', true);
  -- The new entry with its hidden part, which is written by now. The old one with the hidden blocks that
  -- private.note_hidden_figures kept; where it kept none, their bonus did not change, so those of now do. A block that
  -- the old entry showed was never hidden, so it stands.
  -- The splits and the ones put back go apart: an entry with one block of each would else name its line twice.
  -- Only an item whose bonus changed is read whole, and `materialized` keeps the work on it after the match by id: straight
  -- after an import the planner guesses one row, and did that work for each pair of an old and a new entry (minutes).
  for changes in with entries as materialized (
    select n.pack_id, n.pack_entry_id, jsonb_build_object('weapon', b.weapon, 'armour', b.armour) as was,
      n.data || coalesce(s.data, '{}'::jsonb) as whole
    from now_entries n join was_entries o on o.id = n.id left join public.library_entry_secrets s on s.id = n.id
    cross join lateral (select coalesce(noted -> n.id::text, s.data) as data) h
    cross join lateral (select coalesce(o.data -> 'weapon', h.data -> 'weapon') as weapon, coalesce(o.data -> 'armour', h.data -> 'armour') as armour) b
    where n.kind = 'item'
      and (b.weapon -> 'magicBonus' is distinct from coalesce(s.data -> 'weapon', n.data -> 'weapon') -> 'magicBonus'
        or b.armour -> 'magicBonus' is distinct from coalesce(s.data -> 'armour', n.data -> 'armour') -> 'magicBonus')
  )
  select jsonb_agg(c.change)
  from entries x cross join lateral (
    select jsonb_build_object('pack', x.pack_id, 'entry', x.pack_entry_id, 'whole', x.whole, 'moves', jsonb_agg(s.move)) as change
    from jsonb_array_elements(private.split_moves(x.whole)) s(move)
    where coalesce(x.was -> (s.move ->> 'block') -> 'magicBonus', '0') = '0'
    having count(*) > 0
    union all
    select jsonb_build_object('pack', x.pack_id, 'entry', x.pack_entry_id, 'moves', jsonb_agg(
      b.move || jsonb_build_object('from', private.figure_with(b.move -> 'to', 0), 'to', x.whole -> (b.move ->> 'block') -> (b.move ->> 'key'))))
    from jsonb_array_elements(private.split_moves(x.was)) b(move)
    where coalesce(x.whole -> (b.move ->> 'block') -> 'magicBonus', '0') = '0'
      and private.figure_with(x.whole -> (b.move ->> 'block') -> (b.move ->> 'key'), 0) = b.move -> 'from'
    having count(*) > 0
  ) c
  group by c.change ? 'whole'
  loop
    perform private.move_line_figures(changes, false);
  end loop;
  return null;
end;
$$;

-- 3. The dead ------------------------------------------------------------------------------------------------------------------

-- As in 20261230000070_km2_1870_dead_to_stash.sql, but for more of a line that is there.
create or replace function private.no_things_for_the_dead() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.actor_id is null or (select auth.uid()) is null
    or (tg_op = 'UPDATE' and new.actor_id is not distinct from old.actor_id and new.qty <= old.qty)
    or (tg_op = 'INSERT' and nullif(current_setting('grimoire.splitting', true), '') is not null) then
    return new;
  end if;
  -- More of a line that is there needs no hold: a death takes every line of the character itself, so it waits for this one.
  if tg_op = 'INSERT' or new.actor_id is distinct from old.actor_id then
    perform private.hold_carrier(new.actor_id, false);
  end if;
  perform private.refuse_dead_receiver(new.actor_id);
  return new;
end;
$$;
