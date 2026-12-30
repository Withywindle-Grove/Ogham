-- #1592 (hard rule 5; the whole-app audit's row 51; Francis, 22 Dec 2026, "Both rules"): "Hide it again" also hides the
-- told name, and a told power's name, in the other rows that players read, and in those rows' log lines.
--
-- The fault: public.untell_item closes the item's own rows alone. The told words stayed in character_play (`uses_spent`
-- and `pins`, by the key "<item's name>: <power>"), in party_xp_lines.what, in camp_entries.food_name, and in the log
-- lines of the three.
--
-- What it changes, plainly.
--   1. A new trigger, names_follow, on public.inventory_lines runs when what is told of a line changes: a hide, a tell
--      after a hide, and the Undo of either.
--      - A power hidden: its spent uses and its pin leave the row and are kept in private.kept_names. Told again, they come
--        back, so a tell gives no spent use back.
--      - The name hidden: the keys, the XP words and the food go by the name that the line shows. Told again, or the hide
--        undone, they go back.
--      - Another line that still shows the same key keeps its uses, its pin and their log lines.
--      - A power used under the name shown before the true one was told is hidden with it, under each name.
--      A first tell, with no hide before it, changes no other row, as before.
--      What is hidden stays out: a use or a pin sent late, by a device that still shows the old name, is refused
--      (private.hidden_use_keys, trigger keep_hidden_out), and so is an Undo, the GM's too, that would write the words back.
--   2. private.gm_only_event: the log lines that held the words are the GM's while the hide stands. They are written down
--      when the hide happens (private.hidden_name_lines), so a read of the log looks for one row and works nothing out.
--   3. private.request_has_gm_only_line: a player's Undo of an action is refused when one of these lines of it is now the
--      GM's, as it is for an item's own line. Else the Undo of a meal would give the food back and leave the meal.
--   These changes of the other rows write no log line of their own, since one would hold both names; the hide's own line
--   says it. log_change and the two rules triggers are made again to let them pass; their functions stay as they are.
-- It changes no row that is there now: a hide made before this migration keeps what it left. Drops, renames and deletes no
-- table, column, row or log line. No policy and no grant of the app's changes.
--
-- builds on: private.gm_only_event from 20270102000020_speed_2311_log_access_check.sql
-- builds on: private.request_has_gm_only_line from 20261220090000_pack10b_fix4_1034_undone_split_and_partial_undo.sql

-- 1. What the database keeps ------------------------------------------------------------------------------------------------

create table private.kept_names (
  id bigint generated always as identity primary key,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  -- The item's line whose name or power was hidden.
  line_id uuid not null,
  -- 'power': a hidden power's uses and pin, off a character's play row. Else the table whose words were renamed.
  kind text not null check (kind in ('power', 'party_xp_lines', 'camp_entries')),
  -- The character ('power'), or the row that was renamed.
  row_id uuid not null,
  -- The item's rules entry: another copy of it, told, brings the uses back too.
  entry_id uuid,
  -- The power's name, or the words as they were.
  was text not null,
  became text,
  spent integer,
  pin_at integer,
  created_at timestamptz not null default now()
);
create index kept_names_campaign on private.kept_names (campaign_id, line_id);

create table private.hidden_name_lines (
  -- The log line that holds the hidden words, and the log line of the hide (or of the Undo of a tell) that closed it.
  event_id uuid not null,
  hide_event uuid not null,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  primary key (event_id, hide_event)
);
create index hidden_name_lines_hide on private.hidden_name_lines (hide_event);
create index hidden_name_lines_campaign on private.hidden_name_lines (campaign_id);

create table private.hidden_use_keys (
  -- A key of a use or a pin that a hide of this line took away, until it is told again.
  line_id uuid not null,
  key text not null,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  primary key (line_id, key)
);
create index hidden_use_keys_campaign on private.hidden_use_keys (campaign_id, key);

alter table private.hidden_use_keys enable row level security;
alter table private.kept_names enable row level security;
alter table private.hidden_name_lines enable row level security;
revoke all on private.kept_names, private.hidden_name_lines, private.hidden_use_keys from public, anon, authenticated;
grant select, insert, update, delete on private.kept_names, private.hidden_name_lines, private.hidden_use_keys to service_role;

-- 2. The words --------------------------------------------------------------------------------------------------------------

-- The powers a line shows. The key of each one's uses and pin is "<the line's name>: <power>" (itemPowersOf,
-- src/modules/characters/itemPowers.ts).
create function private.shown_powers(item_data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct private.stock_trim(a ->> 'name')), '{}')
  from jsonb_array_elements(case when jsonb_typeof(item_data -> 'abilities') = 'array' then item_data -> 'abilities' else '[]'::jsonb end) a
  where jsonb_typeof(a -> 'name') = 'string' and private.stock_trim(a ->> 'name') <> '';
$$;
revoke execute on function private.shown_powers(jsonb) from public, anon, authenticated;

-- A pattern that finds any of a line's names (one, a unit's, the plural), in any case; null when nothing is hidden.
create function private.names_pattern(name text, item_data jsonb, shown text) returns text
language sql immutable set search_path = '' as $$
  select '(' || string_agg(regexp_replace(n.word, '([^[:alnum:][:space:]])', '\\\1', 'g'), '|' order by length(n.word) desc) || ')'
  from (
    select distinct private.stock_trim(w) as word from unnest(array[name, item_data ->> 'unitName', item_data ->> 'pluralName']) w
  ) n
  where n.word <> '' and lower(n.word) <> lower(private.stock_trim(shown));
$$;
revoke execute on function private.names_pattern(text, jsonb, text) from public, anon, authenticated;

-- Whether another line shows a power under this key: of the same character, or, for one who does not carry the hidden
-- line (it was given away), of anyone.
create function private.key_shown_elsewhere(line public.inventory_lines, actor uuid, key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.inventory_lines x
    where x.campaign_id = line.campaign_id and x.id <> line.id
      and (x.actor_id = actor or line.actor_id is distinct from actor)
      and starts_with(key, private.stock_trim(x.name) || ': ')
      and substr(key, length(private.stock_trim(x.name)) + 3) = any (private.shown_powers(x.item_data)));
$$;
revoke execute on function private.key_shown_elsewhere(public.inventory_lines, uuid, text) from public, anon, authenticated;

-- How often a power was used: a player may write any value there, and only a whole number counts.
create function private.spent_count(uses jsonb, key text) returns integer
language sql immutable set search_path = '' as $$
  select case when uses ->> key ~ '^[0-9]{1,9}$' then (uses ->> key)::integer end;
$$;
revoke execute on function private.spent_count(jsonb, text) from public, anon, authenticated;

-- 3. The rows follow the line ------------------------------------------------------------------------------------------------

create function private.names_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  hiding boolean := not (old.revealed_fields <@ new.revealed_fields);
  this_event uuid;
  after_seq bigint := 0;
  old_name text := private.stock_trim(old.name);
  new_name text := private.stock_trim(new.name);
  old_powers text[] := private.shown_powers(old.item_data);
  new_powers text[] := private.shown_powers(new.item_data);
  names text[];
  hidden_keys text[] := '{}';
  hidden_powers text[] := '{}';
  pattern text;
  play record;
  power text;
  shown_as text;
  old_key text;
  new_key text;
  uses jsonb;
  pinned jsonb;
  spent_now integer;
  pin_now integer;
  i integer;
  kept private.kept_names;
  part record;
  renamed text;
begin
  -- The Undo of a hide, or of the Undo of a tell: the log lines it closed are the players' again.
  if reverting is not null then
    delete from private.hidden_name_lines h where h.hide_event = reverting;
  end if;
  -- A tell with no hide before it changes no other row.
  if not hiding and reverting is null and not exists (
    select 1 from public.events e
    where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.type = 'inventory.untell'
      and new.id in (select a.line_id from private.lines_absorbing(e.target_id) a)
  ) and not exists (
    -- A tell that was undone, and is now told anew.
    select 1 from public.events e
    where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.type in ('inventory.tell', 'inventory.reveal')
      and new.id in (select a.line_id from private.lines_absorbing(e.target_id) a)
      and exists (select 1 from public.events r where r.reverts_event_id = e.id)
  ) then
    return null;
  end if;
  if hiding then
    -- The log line of this change: log_change wrote it just before (triggers run in name order).
    select e.id into this_event from public.events e
    where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.target_id = new.id
    order by e.seq desc limit 1;
    -- The Undo of a tell closes what was logged since that tell, as private.gm_only_event does on the line itself.
    select e.seq into after_seq from public.events e where e.id = reverting and e.type in ('inventory.tell', 'inventory.reveal');
    after_seq := coalesce(after_seq, 0);
  end if;

  perform set_config('grimoire.names_follow', 'on', true);

  if hiding then
    -- The keys that no longer show: a power that stays goes by the new name; a hidden one goes under each name the line
    -- has had (it may have been used before the true name was told).
    select array_agg(distinct private.stock_trim(n.word)) into names
    from (
      select unnest(array[old.name, new.name]) as word
      union all
      select v.word from public.events e cross join lateral (values (e.before ->> 'name'), (e.after ->> 'name')) v(word)
      where e.campaign_id = new.campaign_id and e.target_table = 'inventory_lines' and e.target_id = new.id
    ) n
    where private.stock_trim(n.word) <> '';
    foreach power in array old_powers loop
      foreach shown_as in array case when power = any (new_powers) then array[old_name] else names end loop
        continue when power = any (new_powers) and shown_as = new_name;
        hidden_keys := hidden_keys || (shown_as || ': ' || power);
        hidden_powers := hidden_powers || power;
      end loop;
    end loop;
    insert into private.hidden_use_keys (line_id, key, campaign_id)
    select new.id, k, new.campaign_id from unnest(hidden_keys) k on conflict do nothing;
  else
    delete from private.hidden_use_keys h
    where h.campaign_id = new.campaign_id
      -- With the true name told, a told power hides under none of the line's names; else under the two that show it.
      and exists (
        select 1 from unnest(new_powers) p
        where h.key in (old_name || ': ' || p, new_name || ': ' || p)
          or ('name' = any (new.revealed_fields) and right(h.key, length(p) + 2) = ': ' || p))
      and new.id in (select a.line_id from private.lines_absorbing(h.line_id) a);
    if old_name <> new_name then
      select coalesce(array_agg(old_name || ': ' || p), '{}'), coalesce(array_agg(p), '{}') into hidden_keys, hidden_powers
      from unnest(old_powers) p where p = any (new_powers);
    end if;
  end if;

  -- Each character's uses and pins.
  for play in select p.actor_id, p.uses_spent, p.pins from public.character_play p where p.campaign_id = new.campaign_id order by p.actor_id for update loop
    uses := play.uses_spent;
    pinned := play.pins;
    for i in 1 .. cardinality(hidden_keys) loop
      old_key := hidden_keys[i];
      power := hidden_powers[i];
      continue when private.key_shown_elsewhere(new, play.actor_id, old_key);
      if hiding then
        insert into private.hidden_name_lines (event_id, hide_event, campaign_id)
        select e.id, this_event, e.campaign_id from public.events e
        where e.campaign_id = new.campaign_id and e.target_table = 'character_play' and e.target_id = play.actor_id and e.seq > after_seq
          and (e.before -> 'uses_spent' ? old_key or e.after -> 'uses_spent' ? old_key
            or e.before -> 'pins' @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', old_key))
            or e.after -> 'pins' @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', old_key)))
        on conflict do nothing;
      end if;
      select x.i - 1 into pin_now from jsonb_array_elements(pinned) with ordinality x(v, i)
      where x.v = jsonb_build_object('kind', 'trait', 'key', old_key);
      continue when not uses ? old_key and pin_now is null;
      spent_now := private.spent_count(uses, old_key);
      uses := uses - old_key;
      -- A key too long for a use or a pin (200 letters, 320 bytes), or for the room left in the row (4,000 bytes), can't
      -- be renamed: it is kept, as a hidden power's. A player can fill the row, and that must not stop the GM's hide.
      new_key := new_name || ': ' || power;
      if power = any (new_powers) and length(new_key) <= 200 and octet_length(new_key) <= 320
        and pg_column_size(uses || jsonb_build_object(new_key, coalesce(spent_now, 0))) <= 4000 then
        if spent_now is not null then
          uses := uses || jsonb_build_object(new_key, greatest(spent_now, private.spent_count(uses, new_key)));
        end if;
        if pin_now is not null then
          pinned := case when pinned @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', new_key))
            then pinned - pin_now else jsonb_set(pinned, array[pin_now::text, 'key'], to_jsonb(new_key)) end;
        end if;
      else
        -- The pin's place is the one it had before this change.
        insert into private.kept_names (campaign_id, line_id, kind, row_id, entry_id, was, spent, pin_at)
        select new.campaign_id, new.id, 'power', play.actor_id, new.library_entry_id, power, spent_now,
          (select x.i - 1 from jsonb_array_elements(play.pins) with ordinality x(v, i)
            where x.v = jsonb_build_object('kind', 'trait', 'key', old_key));
        if pin_now is not null then
          pinned := pinned - pin_now;
        end if;
      end if;
    end loop;

    -- Told again: what was kept of its powers, from this line, one merged into it since, or another copy that the
    -- character holds. The pins in their old order; not twice, and never a 25th (private.valid_pins).
    if not hiding then
      for kept in
        select k.* from private.kept_names k
        where k.campaign_id = new.campaign_id and k.kind = 'power' and k.row_id = play.actor_id and k.was = any (new_powers)
          and length(new_name || ': ' || k.was) <= 200 and octet_length(new_name || ': ' || k.was) <= 320
          and ((k.entry_id = new.library_entry_id and new.actor_id = play.actor_id)
            or new.id in (select a.line_id from private.lines_absorbing(k.line_id) a))
        order by k.pin_at, k.id
      loop
        new_key := new_name || ': ' || kept.was;
        -- No room in the row: it stays kept.
        continue when pg_column_size(uses || jsonb_build_object(new_key, coalesce(kept.spent, 0))) > 4000;
        delete from private.kept_names k where k.id = kept.id;
        if kept.spent is not null then
          uses := uses || jsonb_build_object(new_key, greatest(kept.spent, private.spent_count(uses, new_key)));
        end if;
        if kept.pin_at is not null and jsonb_array_length(pinned) < 24
          and not pinned @> jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', new_key)) then
          pinned := case when kept.pin_at >= jsonb_array_length(pinned)
            then pinned || jsonb_build_array(jsonb_build_object('kind', 'trait', 'key', new_key))
            else jsonb_insert(pinned, array[kept.pin_at::text], jsonb_build_object('kind', 'trait', 'key', new_key)) end;
        end if;
      end loop;
    end if;
    if uses is distinct from play.uses_spent or pinned is distinct from play.pins then
      update public.character_play p set uses_spent = uses, pins = pinned, updated_at = now() where p.actor_id = play.actor_id;
    end if;
  end loop;

  -- The party XP counted from the line, and what was eaten or burnt of it: by the row's own link to the line, or to one
  -- merged into it since.
  pattern := private.names_pattern(old.name, old.item_data, new.name);
  if hiding and old_name <> new_name and pattern is not null then
    for part in
      select 'party_xp_lines' as kind, l.id, l.what as words
      from public.party_xp_lines l
      where l.campaign_id = new.campaign_id and l.from_kind = 'inventory_line'
        and case when l.from_ref ~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}(#[0-9]+)?$'
          then new.id in (select a.line_id from private.lines_absorbing(split_part(l.from_ref, '#', 1)::uuid) a) else false end
      union all
      select 'camp_entries', c.id, c.food_name
      from public.camp_entries c
      where c.campaign_id = new.campaign_id and c.line_id is not null
        and new.id in (select a.line_id from private.lines_absorbing(c.line_id) a)
      order by 1, 2
    loop
      insert into private.hidden_name_lines (event_id, hide_event, campaign_id)
      select e.id, this_event, e.campaign_id from public.events e
      where e.campaign_id = new.campaign_id and e.target_table = part.kind and e.target_id = part.id and e.seq > after_seq
        and concat_ws(E'\n', e.before ->> 'what', e.after ->> 'what', e.before ->> 'food_name', e.after ->> 'food_name') ~* pattern
      on conflict do nothing;
      continue when part.words is null or part.words !~* pattern;
      renamed := left(regexp_replace(part.words, pattern, replace(new_name, '\', '\\'), 'gi'), 200);
      insert into private.kept_names (campaign_id, line_id, kind, row_id, was, became)
      values (new.campaign_id, new.id, part.kind, part.id, part.words, renamed);
      if part.kind = 'party_xp_lines' then
        update public.party_xp_lines l set what = renamed, updated_at = now() where l.id = part.id;
      else
        update public.camp_entries c set food_name = renamed, version = c.version + 1, updated_at = now() where c.id = part.id;
      end if;
    end loop;
  elsif not hiding and old_name <> new_name then
    pattern := private.names_pattern(new.name, new.item_data, old.name);
    -- The name is told again: the words as they were, unless the GM wrote others since.
    for kept in
      delete from private.kept_names k
      where k.campaign_id = new.campaign_id and k.kind <> 'power' and k.was ~* pattern
        and new.id in (select a.line_id from private.lines_absorbing(k.line_id) a)
      returning *
    loop
      if kept.kind = 'party_xp_lines' then
        update public.party_xp_lines l set what = kept.was, updated_at = now() where l.id = kept.row_id and l.what = kept.became;
      else
        update public.camp_entries c set food_name = kept.was, version = c.version + 1, updated_at = now() where c.id = kept.row_id and c.food_name = kept.became;
      end if;
    end loop;
  end if;

  perform set_config('grimoire.names_follow', '', true);
  return null;
end;
$$;
revoke execute on function private.names_follow() from public, anon, authenticated;

create trigger names_follow after update on public.inventory_lines
  for each row when (old.revealed_fields is distinct from new.revealed_fields) execute function private.names_follow();

-- What is hidden stays out of the rows: a use or a pin that a device sends late, and an Undo, whoever does it.
create function private.keep_hidden_out() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  reverting uuid := nullif(current_setting('grimoire.reverting', true), '')::uuid;
  stored_uses jsonb;
  stored_pins jsonb;
begin
  if tg_table_name = 'party_xp_lines' then
    -- The GM may write any words; an Undo may not bring back words that a hide closed, until the name is told again.
    if not exists (
      select 1 from private.hidden_name_lines h
      join public.events e on e.id = h.hide_event
      left join public.inventory_lines l on l.id = e.target_id
      where h.event_id = reverting and (l.id is null or not (l.identified or 'name' = any (l.revealed_fields)))
    ) then
      return new;
    end if;
  else
    -- What the row held before stays (an upsert comes here as an insert first, with the whole list of pins).
    select p.uses_spent, p.pins into stored_uses, stored_pins from public.character_play p where p.actor_id = new.actor_id;
    if not exists (
      select 1
      from (
        select k as key from jsonb_object_keys(case when jsonb_typeof(new.uses_spent) = 'object' then new.uses_spent else '{}'::jsonb end) k
        where not coalesce(stored_uses, '{}'::jsonb) ? k
        union
        select v ->> 'key' from jsonb_array_elements(case when jsonb_typeof(new.pins) = 'array' then new.pins else '[]'::jsonb end) v
        where v ->> 'kind' = 'trait' and not coalesce(stored_pins, '[]'::jsonb) @> jsonb_build_array(v)
      ) sent
      join private.hidden_use_keys h on h.campaign_id = new.campaign_id and h.key = sent.key
      left join public.inventory_lines hidden on hidden.id = h.line_id
      -- As private.key_shown_elsewhere: for the one who carries the hidden line, only a line of their own shows the key.
      where not exists (
        select 1 from public.inventory_lines x
        where x.campaign_id = new.campaign_id and (x.actor_id = new.actor_id or hidden.actor_id is distinct from new.actor_id)
          and starts_with(sent.key, private.stock_trim(x.name) || ': ')
          and substr(sent.key, length(private.stock_trim(x.name)) + 3) = any (private.shown_powers(x.item_data)))
    ) then
      return new;
    end if;
  end if;
  if reverting is not null then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  raise exception 'That''s changed since. Here''s the latest.';
end;
$$;
revoke execute on function private.keep_hidden_out() from public, anon, authenticated;

create trigger keep_hidden_out before insert or update of uses_spent, pins on public.character_play
  for each row when (nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.keep_hidden_out();
create trigger keep_hidden_out before update of what on public.party_xp_lines
  for each row when (old.what is distinct from new.what and nullif(current_setting('grimoire.reverting', true), '') is not null
    and nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.keep_hidden_out();

-- Made again as they were, but for the condition, which only private.names_follow meets.
drop trigger log_change on public.character_play;
create trigger log_change after insert or update or delete on public.character_play
  for each row when (nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.log_change();
drop trigger log_change on public.party_xp_lines;
create trigger log_change after insert or update on public.party_xp_lines
  for each row when (nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.log_change();
-- A line that was shared out or taken out keeps its words, but for this.
drop trigger party_xp_line_rules on public.party_xp_lines;
create trigger party_xp_line_rules before update on public.party_xp_lines for each row
  when (not private.gone_account_cleared('public.party_xp_lines', to_jsonb(old), to_jsonb(new))
    and nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.party_xp_line_rules();
drop trigger camp_rules on public.camp_entries;
create trigger camp_rules before update on public.camp_entries for each row
  when (not private.gone_account_cleared('public.camp_entries', to_jsonb(old), to_jsonb(new))
    and nullif(current_setting('grimoire.names_follow', true), '') is null) execute function private.camp_rules();

-- 4. The log ----------------------------------------------------------------------------------------------------------------

-- As it was, but for its last question: a line of the three tables is the GM's while a hide keeps it so. The table is read
-- with the line that was read here already, so a line of any other table costs what it did.
create or replace function private.gm_only_event(campaign uuid, event_type text, event_id uuid, reverts uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  line_campaign uuid;
  line_table text;
  line_target uuid;
  line_seq bigint;
begin
  if private.is_gm(campaign) then
    return false;
  end if;
  if event_type in ('inventory.editLook', 'inventory.untell') then
    return true;
  end if;

  -- A tell that was undone, or that a hide which stands came after.
  if event_type in ('inventory.tell', 'inventory.reveal') and (
    exists (
      select 1 from public.events r
      where r.reverts_event_id = event_id
        and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))
    or exists (
      select 1
      from public.events t
      join public.events u on u.target_id = t.target_id and u.campaign_id = t.campaign_id
      where t.id = event_id and u.target_table = 'inventory_lines' and u.type = 'inventory.untell' and u.seq > t.seq
        and not exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))))
  then
    return true;
  end if;

  -- The Undo of one of the four, or the Undo of that Undo.
  if reverts is not null and exists (
    select 1 from public.events o
    where o.id = reverts and (
      o.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell')
      or (o.reverts_event_id is not null and exists (
        select 1 from public.events oo
        where oo.id = o.reverts_event_id and oo.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell')))))
  then
    return true;
  end if;

  -- Fix 3 (finding 2) of PR 1060: on the line, or on any stack it was merged into, a hide that stands after this log
  -- line, or a tell or reveal made before it and undone after it (an Undo of it that stands). Only a log line on an item
  -- that holds its name, its copy or its told charges can be such a line; every other one stops here, but for a line of
  -- the three tables that a hide wrote down (#1592).
  select t.campaign_id, t.target_table, t.target_id, t.seq into line_campaign, line_table, line_target, line_seq
  from public.events t
  where t.id = event_id and (
    t.target_table in ('character_play', 'party_xp_lines', 'camp_entries')
    or (t.target_table = 'inventory_lines'
      and (coalesce(t.before, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left']
        or coalesce(t.after, '{}'::jsonb) ?| array['name', 'item_data', 'charges_left'])));
  if not found then
    return false;
  end if;
  if line_table <> 'inventory_lines' then
    return exists (select 1 from private.hidden_name_lines h where h.event_id = gm_only_event.event_id);
  end if;
  return exists (
    select 1
    from private.lines_absorbing(line_target) s
    join public.events u on u.target_id = s.line_id
    where u.campaign_id = line_campaign and u.target_table = 'inventory_lines'
      and (
        (u.type = 'inventory.untell' and u.seq > line_seq and not private.event_undone(u.id))
        or (u.type in ('inventory.tell', 'inventory.reveal') and u.seq < line_seq and exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id and r.seq > line_seq
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)))));
end;
$$;

-- As it was, with the three tables beside the item's lines.
create or replace function private.request_has_gm_only_line(event_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.events p
    join public.events e on e.campaign_id = p.campaign_id
      and (e.id = p.id
        or (p.request_id is not null and e.request_id = p.request_id and e.actor_user_id is not distinct from p.actor_user_id))
    where p.id = event_id and private.is_member(p.campaign_id)
      and e.target_table in ('inventory_lines', 'character_play', 'party_xp_lines', 'camp_entries')
      and private.gm_only_event(e.campaign_id, e.type, e.id, e.reverts_event_id)
  );
$$;
