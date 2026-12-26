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
--      for the GM (`gmOnly`). It read only the visible part of the old entry. Adds the trigger note_hidden_figures on
--      public.library_entry_secrets, which keeps the old hidden block for the rest of the statement.
--   4. Replaces private.no_things_for_the_dead: a dead character's line can't be made more of either.
-- Drops, renames and deletes nothing; changes no row already there. No read rule changes. A modifier that a tell brought before
-- this migration has no mark, so a hide leaves it on its line: only the test project can hold one.
--
-- builds on: private.with_modifiers from 20261230000150_pack_2229_own_modifiers.sql
-- builds on: private.guard_conditions from 20261230000150_pack_2229_own_modifiers.sql
-- builds on: private.move_split_figures from 20261230000100_fix_2208_old_bonus.sql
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
declare
  was jsonb := case when tg_op = 'INSERT' then '{}'::jsonb else private.figure_blocks(old.data) end;
  now_is jsonb := case when tg_op = 'DELETE' then '{}'::jsonb else private.figure_blocks(new.data) end;
begin
  if was #> '{weapon,magicBonus}' is distinct from now_is #> '{weapon,magicBonus}'
    or was #> '{armour,magicBonus}' is distinct from now_is #> '{armour,magicBonus}' then
    perform set_config('grimoire.hidden_figures_before',
      (coalesce(nullif(current_setting('grimoire.hidden_figures_before', true), '')::jsonb, '{}'::jsonb)
        || jsonb_build_object(coalesce(new.id, old.id)::text, was))::text, true);
  end if;
  return null;
end;
$$;
revoke execute on function private.note_hidden_figures() from public, anon, authenticated;
create trigger note_hidden_figures after insert or update or delete on public.library_entry_secrets
  for each row execute function private.note_hidden_figures();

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
  for changes in with entries as (
    select n.pack_id, n.pack_entry_id, coalesce(noted -> n.id::text, private.figure_blocks(s.data)) || o.data as was,
      n.data || coalesce(s.data, '{}'::jsonb) as whole
    from now_entries n join was_entries o on o.id = n.id left join public.library_entry_secrets s on s.id = n.id
    where n.kind = 'item'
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
  where x.whole #> '{weapon,magicBonus}' is distinct from x.was #> '{weapon,magicBonus}'
    or x.whole #> '{armour,magicBonus}' is distinct from x.was #> '{armour,magicBonus}'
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
