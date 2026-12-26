-- Ticket #2208 (hard rule 5): the copy of an unidentified item made before its setting split the magic bonus out of the
-- item's plain figure. A setting may write a +1 shield as one figure (`acBonus: 2`) and later as two (`acBonus: 1,
-- magicBonus: 1`). #2207 made the app read an old copy right. This does the database's part.
--
-- What it changes, plainly.
--   Replaces public.tell_item: a told bonus takes the plain figure with it, so an old copy's bonus counts once.
--   A bonus hidden again, by hand or by an Undo, leaves the plain figure too: a new trigger, hide_old_figure, on
--     public.inventory_lines.
--   When a setting's Update, or an edit of a homebrew item, splits an item's bonus out of its figure, the copies of it on
--     carried lines follow, while the item started unidentified and its bonus is kept from its player: the figure that is
--     exactly the setting's with the bonus in it becomes the plain one. Any other figure stays the line's own (fp-1), and so
--     does that of an item told in full. When the Update is taken back, the figures follow back the same way. A new trigger,
--     move_split_figures, on public.library_entries.
--   The log's copies of those lines change with them, so the log reads as the line does, and the Undo of an older change
--     finds the line as its log line left it and never brings the old figure back.
--   This is quiet, as #1995 and #2047 were: it writes no log line, since one would hold both figures, and moves no version. Six
--     triggers of public.inventory_lines are made again to let it pass; their functions stay as they are.
--   Does the same once, for the lines and log lines there now. Both reach a retired campaign, whose players still read it.
--   Adds private.split_figures, which only the database reads: each changed row's `weapon` and `armour` blocks as they were.
-- Drops, renames and deletes no table, column or row.
--
-- To put back by hand what each row held before its last change here (one that has changed since stays), as the
-- database's owner:
--   do $back$ begin
--     alter table public.inventory_lines disable trigger user;
--     update public.inventory_lines l set item_data = l.item_data || k.was from private.split_figures k
--       where k.side = 'line' and k.row_id = l.id and private.figure_blocks(l.item_data) = k.became;
--     update public.events e set before = jsonb_set(e.before, '{item_data}', (e.before -> 'item_data') || k.was)
--       from private.split_figures k where k.side = 'before' and k.row_id = e.id and private.figure_blocks(e.before -> 'item_data') = k.became;
--     update public.events e set after = jsonb_set(e.after, '{item_data}', (e.after -> 'item_data') || k.was)
--       from private.split_figures k where k.side = 'after' and k.row_id = e.id and private.figure_blocks(e.after -> 'item_data') = k.became;
--     set constraints all immediate;
--     alter table public.inventory_lines enable trigger user;
--   end $back$;
--
-- builds on: public.tell_item from 20261226021541_fix_2157_link_marks_on_lines.sql

-- 1. The figures that hold a bonus -----------------------------------------------------------------------------------------

-- A figure with a bonus in it: 1 with +1 is 2, "1d6" with +1 is "1d6+1". Null for what is neither a number nor dice.
-- The app's twins are holdsBonus (src/modules/inventory/lineItem.ts) and adjustDice (src/modules/library/patches.ts).
create function private.figure_with(figure jsonb, bonus numeric) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  dice text[];
  modifier numeric;
begin
  if jsonb_typeof(figure) = 'number' then
    return to_jsonb((figure #>> '{}')::numeric + bonus);
  end if;
  if jsonb_typeof(figure) = 'string' then
    dice := regexp_match(figure #>> '{}', '^\s*(\d*)\s*[dD]\s*(\d+)\s*(?:([+−-])\s*(\d+))?\s*$');
  end if;
  if dice is null then
    return null;
  end if;
  modifier := coalesce(case when dice[3] = '+' then 1 else -1 end * dice[4]::numeric, 0) + bonus;
  return to_jsonb(dice[1] || 'd' || dice[2]
    || case when modifier = 0 then '' when modifier > 0 then '+' || modifier else '−' || -modifier end);
end;
$$;
revoke execute on function private.figure_with(jsonb, numeric) from public, anon;
grant execute on function private.figure_with(jsonb, numeric) to authenticated, service_role;

-- What an entry with a magic bonus makes of an old copy's figures: from the figure with the bonus in it, to its plain one.
-- `ac` counts down, and `base` is in the setting's own direction, so either (as BONUS_IN_FIGURE in lineItem.ts).
create function private.split_moves(entry jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('block', m.block, 'key', m.key, 'from', m.held, 'to', m.plain)), '[]'::jsonb)
  from (
    select f.block, f.key, entry -> f.block -> f.key as plain,
      private.figure_with(entry -> f.block -> f.key, f.sign * (entry -> f.block ->> 'magicBonus')::numeric) as held
    from (values ('weapon', 'damage', 1), ('armour', 'acBonus', 1), ('armour', 'aac', 1), ('armour', 'ac', -1),
                 ('armour', 'base', 1), ('armour', 'base', -1)) f(block, key, sign)
    where case when jsonb_typeof(entry -> f.block -> 'magicBonus') = 'number' then (entry -> f.block ->> 'magicBonus')::numeric <> 0 else false end
  ) m
  where m.held is not null;
$$;
revoke execute on function private.split_moves(jsonb) from public, anon;
grant execute on function private.split_moves(jsonb) to authenticated, service_role;

-- An item's copy with those figures moved. A block with a `magicBonus` of its own says its bonus apart: it stays.
create function private.moved_figures(data jsonb, moves jsonb) returns jsonb
language plpgsql immutable strict set search_path = '' as $$
declare
  move jsonb;
  moved jsonb := data;
begin
  for move in select * from jsonb_array_elements(moves) loop
    if jsonb_typeof(data -> (move ->> 'block')) = 'object' and not (data -> (move ->> 'block') ? 'magicBonus')
      -- The plain comparison first: it is the usual answer, and the cheap one. The other reads "1D6 + 1" as "1d6+1".
      and (data -> (move ->> 'block') -> (move ->> 'key') = move -> 'from'
        or private.figure_with(data -> (move ->> 'block') -> (move ->> 'key'), 0) = move -> 'from') then
      moved := jsonb_set(moved, array[move ->> 'block', move ->> 'key'], move -> 'to');
    end if;
  end loop;
  return moved;
end;
$$;
revoke execute on function private.moved_figures(jsonb, jsonb) from public, anon;
grant execute on function private.moved_figures(jsonb, jsonb) to authenticated, service_role;

-- 2. A told bonus counts once ----------------------------------------------------------------------------------------------

-- As in 20261226021541_fix_2157_link_marks_on_lines.sql, but for the old figure of a told bonus.
create or replace function public.tell_item(line uuid, facts text[], seen_version integer default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  l public.inventory_lines;
  entry public.library_entries;
  whole jsonb;
  true_name text;
  hidden text[];
  told text[];
  remaining text[];
  data jsonb;
  block text;
  part jsonb;
  label text;
  fact text;
  total integer;
  new_name text;
  new_identified boolean;
  new_revealed text[];
  charges_shown boolean := false;
  charges_open boolean := false;
  left_now integer;
  true_category text;
  new_category text;
begin
  select * into l from public.inventory_lines x where x.id = tell_item.line for update;
  if l.id is null or not private.is_gm(l.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> l.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  -- The line's own entry, as the GM has it: its visible part with its hidden part laid over.
  select e.* into entry from public.library_entries e
  where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id;
  if entry.id is not null then
    whole := private.entry_whole(entry.id);
    true_name := entry.name;
    if l.per_units > 1 then
      true_name := coalesce(nullif(btrim(whole ->> 'unitName'), ''), entry.name); -- btrim-ok: copied unchanged from 20261213090000_rc10a_988_item_abilities_hidden.sql.
    end if;
  end if;
  true_category := private.line_true_category(l);
  hidden := private.hidden_facts(l.identified, l.revealed_fields, l.item_data, l.charges_hidden, true_category, whole);
  if facts is null or cardinality(facts) = 0 or cardinality(facts) > 200 then
    raise exception 'There''s nothing like that to tell.';
  end if;
  foreach fact in array facts loop
    if coalesce(fact, '') !~ '^(everything|magic|name|bonus|cursed|charges|power:[0-9]+|ability:[0-9]+|fields\..+)$' then
      raise exception 'There''s nothing like that to tell.';
    end if;
  end loop;
  if 'everything' = any (facts) then
    told := hidden;
  else
    -- Told already (or by a retry of this same request): nothing changes twice.
    told := array(select h from unnest(hidden) h where h = any (facts));
  end if;
  if cardinality(told) = 0 then
    return 0;
  end if;
  -- Pick 6: on a magic item, telling any fact tells "That it's magic" too.
  if 'magic' = any (hidden) and not ('magic' = any (told)) then
    told := array['magic'] || told;
  end if;
  -- #1995: the count of an unidentified item is the GM's. Where the setting shows charges to their holder, the true name
  -- tells the count too, set or not, so an identified item shows it, or asks its holder for it, as it always did.
  charges_open := coalesce(jsonb_typeof(private.visible_part(whole) -> 'charges') = 'object', false)
    and not private.charges_hidden_for(l.campaign_id, true_category, whole);
  if charges_open and 'name' = any (told) and 'charges' = any (hidden) and not ('charges' = any (told)) then
    told := told || array['charges'];
  end if;

  data := l.item_data;
  new_name := l.name;
  new_identified := l.identified;
  if 'name' = any (told) then
    if true_name is null then
      raise exception 'Its setting rules are gone, so its name can''t be told.';
    end if;
    new_name := left(true_name, 200);
    new_identified := true;
    -- pp-3: the value comes with the name, unless the pack keeps it GM-only (then no line of it ever shows it).
    data := data || jsonb_strip_nulls(jsonb_build_object('unitName', whole -> 'unitName', 'pluralName', whole -> 'pluralName',
      'value', case when coalesce(whole -> 'gmOnly' ? 'value', false) then null else whole -> 'value' end));
  end if;
  if 'bonus' = any (told) then
    if whole ? 'bonus' then
      data := data || jsonb_build_object('bonus', whole -> 'bonus');
    end if;
    -- #2208: a figure from before its setting split the bonus out of it holds that bonus, so it becomes the plain one.
    data := private.moved_figures(data, private.split_moves(whole));
    foreach block in array array['weapon', 'armour'] loop
      select coalesce(jsonb_object_agg(k, whole -> block -> k), '{}'::jsonb) into part
      from unnest(array['magicBonus', 'bonusVs']) k
      where jsonb_typeof(whole -> block) = 'object' and (whole -> block) ? k;
      if part <> '{}'::jsonb then
        data := data || jsonb_build_object(block,
          (case when jsonb_typeof(data -> block) = 'object' then data -> block else '{}'::jsonb end) || part);
      end if;
    end loop;
  end if;
  if 'cursed' = any (told) and whole ? 'cursed' then
    data := data || jsonb_build_object('cursed', whole -> 'cursed');
  end if;
  if exists (select 1 from unnest(told) t where t like 'power:%') then
    -- The entry's powers that are told now or were on the line, in the entry's order (pick 9: one fact per power).
    data := data || jsonb_build_object('properties', (
      select coalesce(jsonb_agg(p.v order by p.i), '[]'::jsonb)
      from jsonb_array_elements(whole -> 'properties') with ordinality p(v, i)
      where ('power:' || (p.i - 1)) = any (told)
        or coalesce(jsonb_typeof(data -> 'properties') = 'array'
          and private.player_link_marks(data -> 'properties', '{}') @> private.player_link_marks(jsonb_build_array(p.v), '{}'), false)));
  end if;
  if exists (select 1 from unnest(told) t where t like 'ability:%') then
    -- RC-10: the entry's abilities that are told now or were on the line whole, in the entry's order (one fact each).
    data := data || jsonb_build_object('abilities', (
      select coalesce(jsonb_agg(a.v order by a.i), '[]'::jsonb)
      from jsonb_array_elements(whole -> 'abilities') with ordinality a(v, i)
      where ('ability:' || (a.i - 1)) = any (told)
        or exists (
          select 1 from jsonb_array_elements(case when jsonb_typeof(data -> 'abilities') = 'array' then data -> 'abilities' else '[]'::jsonb end) own(v)
          where private.player_link_marks(own.v, '{}') = private.player_link_marks(a.v, '{}'))));
  end if;
  for label in select substr(t, 8) from unnest(told) t where t like 'fields.%' loop
    data := data || jsonb_build_object('fields',
      (case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end)
      || jsonb_build_object(label, whole -> 'fields' -> label));
  end loop;
  if 'charges' = any (told) then
    select s.charges_total into total from public.inventory_line_secrets s where s.id = l.id;
    if total is null and not charges_open then
      raise exception 'Set its charges first, then tell them.';
    end if;
    charges_shown := true;
    left_now := case when total is not null then greatest(total - l.charges_used, 0) end;
  end if;
  -- #1995 (dg-7 before it): a tell of the charges, or of the true name, brings the entry's `charges` back whole. Where
  -- the pack keeps them the GM's (`gmOnly`), a tell of the charges brings the count's unit alone, and the name nothing.
  if jsonb_typeof(whole -> 'charges') = 'object' then
    if jsonb_typeof(private.visible_part(whole) -> 'charges') = 'object' then
      if 'charges' = any (told) or 'name' = any (told) then
        data := data || jsonb_build_object('charges', whole -> 'charges');
      end if;
    elsif 'charges' = any (told) then
      part := jsonb_strip_nulls(jsonb_build_object('unit', whole -> 'charges' -> 'unit', 'units', whole -> 'charges' -> 'units'));
      if part <> '{}'::jsonb then
        data := data || jsonb_build_object('charges',
          (case when jsonb_typeof(data -> 'charges') = 'object' then data -> 'charges' else '{}'::jsonb end) || part);
      end if;
    end if;
  elsif 'charges' = any (told) or 'name' = any (told) then
    -- An entry that is gone, or has no charges any more: the line's own, kept for the GM, come back.
    select jsonb_build_object('charges', s.charges) into part
    from public.inventory_line_secrets s where s.id = l.id and jsonb_typeof(s.charges) = 'object';
    data := data || coalesce(part, '{}'::jsonb);
  end if;
  -- #2047: how it recharges comes the same way, unless the pack keeps it the GM's.
  if ('charges' = any (told) or 'name' = any (told)) and coalesce(private.visible_part(whole) ? 'recharge', false) then
    data := data || jsonb_build_object('recharge', whole -> 'recharge');
  elsif 'charges' = any (told) and whole is null then
    -- An entry that is gone: what the GM kept of it (its name can't be told).
    select jsonb_build_object('recharge', s.kept -> 'recharge') into part
    from public.inventory_line_secrets s where s.id = l.id and s.kept ? 'recharge';
    data := data || coalesce(part, '{}'::jsonb);
  end if;
  new_revealed := l.revealed_fields || array(select t from unnest(told) t where not (t = any (l.revealed_fields)));
  -- A visible field that carries a fact in words (Bonus, Curse…) comes back with its fact (review of #40, finding 4).
  for label in select ff.label from private.fact_fields(whole) ff where ff.fact = any (told) loop
    data := data || jsonb_build_object('fields',
      (case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end)
      || jsonb_build_object(label, whole -> 'fields' -> label));
  end loop;
  remaining := private.hidden_facts(new_identified, new_revealed, data, l.charges_hidden and not charges_shown, true_category, whole);
  -- Power and Powers once every power is told; every such field once nothing is left hidden.
  for label in
    select ff.label from private.fact_fields(whole) ff
    where cardinality(remaining) = 0 or (ff.fact = 'powers' and not exists (select 1 from unnest(remaining) r where r like 'power:%'))
  loop
    data := data || jsonb_build_object('fields',
      (case when jsonb_typeof(data -> 'fields') = 'object' then data -> 'fields' else '{}'::jsonb end)
      || jsonb_build_object(label, whole -> 'fields' -> label));
  end loop;
  -- Nothing left hidden: the item's own words, notes (unless they are the GM's) and source follow (pick 11).
  if cardinality(remaining) = 0 and whole is not null then
    data := data || jsonb_strip_nulls(jsonb_build_object(
      'description', whole -> 'description',
      'source', whole -> 'source',
      'notes', case when coalesce(whole -> 'gmOnly' ? 'notes', false) then null else whole -> 'notes' end));
    -- #2047: so does everything else its face left out.
    if not l.identified or 'name' = any (l.revealed_fields) then
      data := data || private.late_parts(whole);
    end if;
    -- An entry that is gone can't say what else of the item was hidden, so what the line keeps for the GM stays the GM's.
  end if;
  -- MG-4 ⚑ 1 (#1034): the true category once "magic" is told; the face's while it stays hidden. A line whose entry is
  -- gone keeps its own (fix 3: nothing of its magic can be told there, and its truth, kept for the GM, stays the GM's).
  new_category := case when whole is null then l.category else private.shown_category(true_category, remaining) end;
  if data ? 'category' then
    data := data || jsonb_build_object('category', new_category);
  end if;

  update public.inventory_lines x set
    name = new_name,
    identified = new_identified,
    category = new_category,
    item_data = data,
    revealed_fields = new_revealed,
    charges_hidden = case when charges_shown then false else x.charges_hidden end,
    charges_left = case when charges_shown then left_now else x.charges_left end,
    spent_shown = case when charges_shown then false else x.spent_shown end
  where x.id = l.id;
  return cardinality(told);
end;
$$;

-- Whether the bonus of a copy that started unidentified is still kept from its player: never told as such, and something else of
-- the item is hidden too. An item told in full before its setting split the bonus out keeps its figure: its player knows
-- it all. `whole`: its entry as it is now; without one, only the first is asked.
create function private.bonus_untold(identified boolean, told jsonb, data jsonb, whole jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when told ? 'bonus' then false
    when not identified then true
    when not told ? 'name' then false
    when whole is null then true
    -- That it's magic is not counted, as in public.untell_item: the split alone can make an item magic, which nobody could tell.
    else not private.hidden_facts(
      true, array(select jsonb_array_elements_text(told)), data, false, whole ->> 'category', whole) <@ array['bonus', 'magic']
  end;
$$;
revoke execute on function private.bonus_untold(boolean, jsonb, jsonb, jsonb) from public, anon;
grant execute on function private.bonus_untold(boolean, jsonb, jsonb, jsonb) to authenticated, service_role;

-- A bonus hidden again, or an item told in full of which something is: a figure from before the split goes too. On the line's
-- own trigger, since the Undo of a tell writes the line without public.untell_item, and its log line holds no copy when the
-- tell changed no word of it. After copy_item_details in the alphabet, before words_for_players.
create function private.hide_old_figure() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  whole jsonb;
begin
  whole := (select private.entry_whole(e.id) from public.library_entries e
    where e.kind = 'item' and e.pack_id = new.source_pack_id and e.pack_entry_id = new.source_entry_id);
  if ('bonus' = any (old.revealed_fields) and not 'bonus' = any (new.revealed_fields))
    or private.bonus_untold(new.identified, to_jsonb(new.revealed_fields), new.item_data, whole) then
    new.item_data := private.moved_figures(new.item_data, private.split_moves(whole));
  end if;
  return new;
end;
$$;
revoke execute on function private.hide_old_figure() from public, anon, authenticated;
create trigger hide_old_figure before update on public.inventory_lines
  for each row when (not old.revealed_fields <@ new.revealed_fields or (old.identified and not new.identified))
  execute function private.hide_old_figure();

-- 3. What they were --------------------------------------------------------------------------------------------------------

-- Each row changed below, as it was the last time: a carried line, or one side of a log line of it.
create table private.split_figures (
  row_id uuid not null,
  side text not null check (side in ('line', 'before', 'after')),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  was jsonb not null,
  became jsonb not null,
  created_at timestamptz not null default now(),
  primary key (row_id, side)
);
create index split_figures_campaign on private.split_figures (campaign_id);
alter table private.split_figures enable row level security;
revoke all on private.split_figures from public, anon, authenticated;
grant select, insert, update, delete on private.split_figures to service_role;

-- The parts of an item's copy that a move may change.
create function private.figure_blocks(data jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(b.key, b.value), '{}'::jsonb) from jsonb_each(data) b where b.key in ('weapon', 'armour');
$$;
revoke execute on function private.figure_blocks(jsonb) from public, anon, authenticated;

-- 4. The copies follow their item --------------------------------------------------------------------------------------------

-- Made again as they were, but for the condition, which only private.move_line_figures meets: its change writes no log line
-- and moves no version, rewrites none of the line's other words, reaches a retired campaign (its players still read it),
-- and may come with an Update by the pack's owner in a campaign another person runs. settle_load_tier is for the time alone:
-- it works out a whole load for each changed line, no figure of a weapon or armour weighs anything, and an Update that
-- moved many lines ran past the 8 seconds a person has.
drop trigger log_change on public.inventory_lines;
create trigger log_change after insert or update or delete on public.inventory_lines
  for each row when (nullif(current_setting('grimoire.moving_figures', true), '') is null) execute function private.log_change();
drop trigger copy_item_details on public.inventory_lines;
create trigger copy_item_details before insert or update on public.inventory_lines
  for each row when (nullif(current_setting('grimoire.moving_figures', true), '') is null) execute function private.copy_item_details();
drop trigger check_copy_version on public.inventory_lines;
create trigger check_copy_version before insert or update on public.inventory_lines
  for each row when (nullif(current_setting('grimoire.moving_figures', true), '') is null) execute function private.check_copy_version();
drop trigger refuse_when_retired on public.inventory_lines;
create trigger refuse_when_retired before insert or update or delete on public.inventory_lines
  for each row when (nullif(current_setting('grimoire.moving_figures', true), '') is null) execute function private.refuse_when_retired();
drop trigger words_for_players on public.inventory_lines;
create trigger words_for_players before insert or update on public.inventory_lines
  for each row when (nullif(current_setting('grimoire.moving_figures', true), '') is null) execute function private.line_words_for_players();
drop trigger settle_load_tier on public.inventory_lines;
create constraint trigger settle_load_tier after insert or update or delete on public.inventory_lines deferrable initially deferred
  for each row when (nullif(current_setting('grimoire.moving_figures', true), '') is null) execute function private.settle_load_tier();

-- `changes`: [{ "pack", "entry", "whole", "moves" }], each an item and its figures' moves (`whole`, the entry with its split
-- bonus, is left out when the moves go back). They reach the copies of the item whose bonus is kept from their player: on its
-- lines, and in the log of each, a line that is gone too. `everywhere`: also a gone line of a campaign that no longer uses the pack.
create function private.move_line_figures(changes jsonb, everywhere boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.moving_figures', 'on', true);
  -- The log first, while the lines still say what they are. A log line keeps only the columns that changed, so whether its
  -- line was unidentified, and what was told, is read from the snapshot, else from the line's history (as in
  -- 20261226000420_fix_1995_face_charges.sql).
  with items as materialized (
    select (c ->> 'pack')::uuid as pack, c ->> 'entry' as entry, c -> 'moves' as moves, c -> 'whole' as whole from jsonb_array_elements(changes) c
  ), copies as materialized (
    select l.id, i.moves, i.whole from items i join public.inventory_lines l on l.source_pack_id = i.pack and l.source_entry_id = i.entry
    union
    -- A line that is gone: its removal, or its making, holds the whole row.
    select e.target_id, i.moves, i.whole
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
    select l.id, l.campaign_id, l.item_data as was, private.moved_figures(l.item_data, i.moves) as became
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
revoke execute on function private.move_line_figures(jsonb, boolean) from public, anon, authenticated;

-- An entry changed: its bonus split out of its figure, or put back into it (an Update taken back). A change of the bonus
-- alone, or of the figure alone, moves nothing (fp-1).
create function private.move_split_figures() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  changes jsonb;
begin
  -- The new entry with its hidden part, which is written by now. Of the old one only the visible part is left to read.
  -- The splits and the ones put back go apart: an entry with one block of each would else name its line twice.
  for changes in with entries as (
    select n.pack_id, n.pack_entry_id, o.data as was, n.data || coalesce(s.data, '{}'::jsonb) as whole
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
revoke execute on function private.move_split_figures() from public, anon, authenticated;
create trigger move_split_figures after update on public.library_entries
  referencing old table as was_entries new table as now_entries for each statement execute function private.move_split_figures();

-- 5. Lines and log lines made before this ------------------------------------------------------------------------------------
-- supabase/tests/fix-2208-old-bonus.test.ts replays the block from the next line to "The clean-up ends".
-- The clean-up (#2208)
do $cleanup$
begin
  alter table public.inventory_lines disable trigger user;
  perform private.move_line_figures((
    select coalesce(jsonb_agg(jsonb_build_object('pack', e.pack_id, 'entry', e.pack_entry_id, 'whole', w.whole, 'moves', m.moves)), '[]'::jsonb)
    from public.library_entries e
    cross join lateral (select private.entry_whole(e.id) as whole offset 0) w
    cross join lateral (select private.split_moves(w.whole) as moves) m
    where e.kind = 'item' and m.moves <> '[]'::jsonb), true);
  set constraints all immediate;
  alter table public.inventory_lines enable trigger user;
end
$cleanup$;
-- The clean-up ends.
