-- MG-1 (#1031; spec docs/specs/pack-tab-make-give-reveal.md: Implementation Decisions, "The commands and the database";
-- Further Notes B3 and B4; Testing Decisions, seam D; rulings pt-1, pt-30, pt-38, pt-46, pk-2, k22-6, k22-10; hard
-- rules 3, 4, 5 and 8): Divide the stash in one step, and the GM hides a told fact again.
--
-- What it changes, plainly.
--   1. Adds public.divide_stash (stash.divide): the Party stash's coin and things divided in one change. Each coin is
--      divided by the number who share, rounded down; what is left over stays in the stash; no coin is changed into
--      another (pt-1, pt-46). Each thing named goes whole to one of those who share (as inventory.move does, without
--      joining a stack there); a thing not named stays (B4). All or nothing: one transaction, its lines under the
--      request's one id, so a half-done division never shows. Who may: the GM, or any member of the campaign, on its
--      own Party stash (as Take, pk-2). Those who share: approved player characters of the campaign, not archived, each
--      once. Refused when the stash's coin is not what the device showed, or a thing is no longer in the stash ("That's
--      changed since. Here's the latest.", GR409). A purse that would pass 999,999,999 of a coin refuses the whole
--      change (GR423 where the divider may read that purse, else GR424 naming no one, as public.purse_give does). The
--      same request sent again changes nothing.
--   2. Undo of a division: one Undo puts all of it back (hard rule 4). public.undo_request sends a stash.divide line,
--      the GM's and its author's alike, to private.undo_divide (run as the database, because the divider may not read
--      the purses and lines it reached), which holds the action to exactly what public.divide_stash makes
--      (private.divide_action_lines: every line of its request is a stash.divide change to a purse or a line, none a
--      reversal, the coin balancing coin by coin) and, for a player, refuses while a receiving character is no longer
--      open to coin (archived or unapproved since). Then the generic Undo (private.undo_body) puts back each line,
--      which refuses as usual if anything changed since ("That's changed since. Undo the later change first.") or it
--      was undone already. Its reversal lines go under the database's own request id, and afterwards the purse lines
--      reversed must be exactly the division's purse lines. An Undo of it, like every Undo of coin, can't be undone.
--   3. Adds public.untell_item (inventory.untell), the twin of public.tell_item (B3): the GM takes told facts off a
--      line again. Each fact asked that is told now comes off revealed_fields, and what its tell laid on the line's
--      copy goes back to what the copy holds with it untold (the face, for an item that started unidentified; else
--      the entry's visible part): the true name, identified, unitName, pluralName and value, and the count's unit
--      (name); the bonus; the curse; each power; a hidden field; the charges (hidden again, the count of uses kept);
--      the fields that say a fact in words; and the item's own words, source and notes once something is hidden
--      again. Hiding "That it's magic" hides every told fact (pick 6 the other way: any told fact tells it).
--      "everything" hides every told fact. Only the GM (42501). A fact not told changes nothing (a retry). Refused
--      while its setting rules entry is gone, since what its copy held untold can't be known. One change to the line:
--      one log line, undone by the log's own Undo, which tells it again.
--   4. Replaces private.gm_only_event (the events read rule calls it): a player (not the GM) no longer reads any
--      inventory.untell line, its Undo, or the Undo of that Undo; nor an inventory.tell or inventory.reveal line on a
--      line while a later hide on that same line stands (once that hide is itself undone, those lines are theirs
--      again). Hard rule 5: the told value is in those lines. The GM reads all of them; nothing is deleted.
--   5. Adds private.untold_value (a helper for 3).
--   6. Two rows in public.logged_commands: stash.divide and inventory.untell.
-- Drops, renames or deletes no table, column or row; changes no stored row; the events read rule (the policy) is
-- unchanged and calls private.gm_only_event as before.
--
-- builds on: public.undo_request from 20261114093000_dec_6b_keep_fm1_in_core.sql
-- builds on: private.gm_only_event from 20261122110000_k22_tell.sql

-- 1. Divide the stash ------------------------------------------------------------------------------------------------------

-- Returns the stash's purse (the row the action answers, which every member reads).
-- `sharers`: the characters who share, each once. `things`: [{"line": <inventory line>, "to": <one of the sharers>}].
-- `seen_coins`: the stash's coin as the device showed it (null: not checked).
create function public.divide_stash(campaign uuid, stash uuid, sharers uuid[], things jsonb default '[]'::jsonb, seen_coins jsonb default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  pot public.purses := private.purse_of(campaign, null, stash);
  sharer_count integer := coalesce(cardinality(sharers), 0);
  id_pattern constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
  receivers uuid[];
  lines uuid[];
  share jsonb;
  total jsonb;
  sharer uuid;
  receiver public.purses;
  thing record;
begin
  -- Who may: the GM, or any member, on this campaign's own Party stash (as Take, pk-2). Checked on unlocked reads.
  if pot.id is null or not (private.is_gm(campaign) or private.is_member(campaign))
    or not exists (select 1 from public.locations l where l.id = stash and l.campaign_id = campaign and l.kind = 'stash') then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if sharer_count = 0 then
    raise exception 'Choose who shares.' using errcode = '22023';
  end if;
  -- Those who share: the party's characters (approved, not archived: ⚑ 6), each once (a repeated one would get two shares).
  if sharer_count > 200
    or sharer_count <> (select count(distinct s) from unnest(sharers) s where s is not null)
    or exists (
      select 1 from unnest(sharers) s
      where not exists (
        select 1 from public.actors a
        where a.id = s and a.campaign_id = campaign and a.kind = 'pc' and a.approval = 'approved' and a.status <> 'archived'
      )
    ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if things is null or jsonb_typeof(things) <> 'array' or jsonb_array_length(things) > 1000
    or exists (
      select 1 from jsonb_array_elements(things) t
      where jsonb_typeof(t) <> 'object' or coalesce(t ->> 'line', '') !~ id_pattern or coalesce(t ->> 'to', '') !~ id_pattern
    ) then
    raise exception 'That can''t be divided.' using errcode = '22023';
  end if;
  lines := array(select (t ->> 'line')::uuid from jsonb_array_elements(things) t);
  if cardinality(lines) <> (select count(distinct x) from unnest(lines) x) then
    raise exception 'That can''t be divided.' using errcode = '22023';
  end if;
  -- Each thing goes to one of those who share; a thing nobody is given stays in the stash (B4).
  if exists (select 1 from jsonb_array_elements(things) t where not ((t ->> 'to')::uuid = any (sharers))) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_coins is not null and not private.is_coin_map(seen_coins) then
    raise exception 'That can''t be divided.' using errcode = '22023';
  end if;
  receivers := array(select p.id from public.purses p where p.campaign_id = campaign and p.actor_id = any (sharers));
  if cardinality(receivers) <> sharer_count then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;

  perform private.begin_coin_action('stash.divide');
  -- Locked in one order (purses by id, then lines by id), before the repeat check, so a retry waits and then reads as one.
  perform private.lock_purses(array[pot.id] || receivers);
  perform 1 from public.inventory_lines l where l.id = any (lines) order by l.id for update;
  if private.repeated_request('purses', pot.id)
    or exists (select 1 from unnest(lines) x where private.repeated_request('inventory_lines', x)) then
    perform private.end_coin_action();
    return pot.id;
  end if;
  pot := private.purse_now(pot.id);
  if seen_coins is not null and pot.coins is distinct from seen_coins then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if exists (
    select 1 from unnest(lines) x
    where not exists (select 1 from public.inventory_lines l where l.id = x and l.campaign_id = campaign and l.location_id = stash)
  ) then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;

  -- The coin: each share is each coin divided by the number who share, rounded down; the rest stays (pt-46).
  select coalesce(jsonb_object_agg(c.key, (c.value #>> '{}')::bigint / sharer_count), '{}'::jsonb) into share
  from jsonb_each(pot.coins) c
  where (c.value #>> '{}')::bigint >= sharer_count;
  if share <> '{}'::jsonb then
    select jsonb_object_agg(c.key, (c.value #>> '{}')::bigint * sharer_count) into total from jsonb_each(share) c;
    perform set_config('grimoire.event_reason', '', true);
    perform private.change_purse(private.purse_now(pot.id), total, -1);
    -- Each sharer's line names the stash as its other side (pu-7), never what another purse holds.
    perform set_config('grimoire.event_reason', 'with:stash', true);
    foreach sharer in array sharers loop
      receiver := private.purse_of(campaign, sharer, null);
      begin
        perform private.change_purse(private.purse_now(receiver.id), share, 1);
      exception when sqlstate 'GR423' then
        -- As public.purse_give: to a divider who can't read that purse, the refusal names no one and says nothing of it.
        if not private.may_read_purse(receiver.campaign_id, receiver.actor_id, receiver.location_id) then
          raise exception 'That didn''t go through. Nothing changed.' using errcode = 'GR424';
        end if;
        raise;
      end;
    end loop;
    perform set_config('grimoire.event_reason', '', true);
  end if;

  -- The things: each whole, loose on its person (as inventory.move puts a thing on another carrier). What sits inside a
  -- container goes first, so a container that follows takes along only what is still in it.
  for thing in
    select (t ->> 'line')::uuid as line_id, (t ->> 'to')::uuid as to_actor
    from jsonb_array_elements(things) t
    join public.inventory_lines l on l.id = (t ->> 'line')::uuid
    order by (l.container_line_id is null), l.id
  loop
    update public.inventory_lines l
    set actor_id = thing.to_actor, location_id = null, container_line_id = null, equipped = false
    where l.id = thing.line_id;
  end loop;
  -- EN-1 (#1037, spec 10c) records each receiver's load tier again here (record_load_tier); not built in MG-1.

  perform private.end_coin_action();
  return pot.id;
end;
$$;
revoke execute on function public.divide_stash(uuid, uuid, uuid[], jsonb, jsonb) from public, anon;
grant execute on function public.divide_stash(uuid, uuid, uuid[], jsonb, jsonb) to authenticated, service_role;

-- 2. Undo of a division ------------------------------------------------------------------------------------------------------

-- The division an Undo is asked for, checked to be exactly what public.divide_stash makes, before anything is put back;
-- its lines' ids are returned. Refused (42501) unless the picked line is a stash.divide line with its request id, not
-- a reversal; every line of its action (its request id and author) is a stash.divide change (before and after) to a
-- purse or an inventory line, none a reversal; and the purse lines balance coin by coin (what left the stash is what
-- the sharers got). For a player, also as things are now: each character the division reached is still open to coin
-- (approved, not archived), else "That's changed since. Undo the later change first."
create function private.divide_action_lines(picked public.events, as_gm boolean) returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  ids uuid[];
  odd_lines integer;
  reversals integer;
  unbalanced integer;
begin
  if picked.id is null or picked.type <> 'stash.divide' or picked.request_id is null or picked.reverts_event_id is not null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  select coalesce(array_agg(e.id), '{}'),
         count(*) filter (where e.type <> 'stash.divide' or e.target_table not in ('purses', 'inventory_lines')
                            or e.before is null or e.after is null),
         count(*) filter (where e.reverts_event_id is not null)
    into ids, odd_lines, reversals
  from public.events e
  where e.campaign_id = picked.campaign_id and e.request_id = picked.request_id
    and e.actor_user_id is not distinct from picked.actor_user_id;
  select count(*) into unbalanced from (
    select k.coin
    from public.events e
    cross join lateral (
      select jsonb_object_keys(coalesce(e.after -> 'coins', '{}'::jsonb)) as coin
      union
      select jsonb_object_keys(coalesce(e.before -> 'coins', '{}'::jsonb))
    ) k
    where e.id = any (ids) and e.target_table = 'purses'
    group by k.coin
    having sum(coalesce((e.after -> 'coins' ->> k.coin)::bigint, 0) - coalesce((e.before -> 'coins' ->> k.coin)::bigint, 0)) <> 0
  ) moved;
  if odd_lines > 0 or reversals > 0 or unbalanced > 0 then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if not as_gm and exists (
    select 1
    from public.events e
    left join public.purses p on e.target_table = 'purses' and p.id = e.target_id
    where e.id = any (ids)
      and (
        (e.target_table = 'purses' and (p.id is null or not private.may_receive_coin(p)))
        or (e.target_table = 'inventory_lines' and (e.after ->> 'actor_id') is not null and not exists (
          select 1 from public.actors a
          where a.id = (e.after ->> 'actor_id')::uuid and a.approval = 'approved' and a.status <> 'archived'))
      )
  ) then
    raise exception 'That''s changed since. Undo the later change first.';
  end if;
  return ids;
end;
$$;
revoke execute on function private.divide_action_lines(public.events, boolean) from public, anon, authenticated;

-- The Undo of a division, the GM's or its author's: run as the database, as a player's Undo of a give is
-- (private.undo_coin_as_author), since the purses and lines it reached may be ones the divider can't read. Only a line
-- this person may undo (the GM; or its author, a member, who reads it), and only a division
-- private.divide_action_lines finds exactly as public.divide_stash made it. The purses are locked first in one order;
-- the reversal lines go under an id of the database's own; afterwards the purse lines reversed must be exactly the
-- division's purse lines, or nothing stands.
create function private.undo_divide(event_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  picked public.events;
  as_gm boolean;
  ids uuid[];
  purse_lines uuid[];
  own_request uuid := gen_random_uuid();
  reversed uuid[];
begin
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  as_gm := private.is_gm(picked.campaign_id);
  if not as_gm and not (
    private.is_member(picked.campaign_id)
    and picked.actor_user_id = (select auth.uid())
    and picked.reveal_at = 'now'
    and (
      picked.audience = 'all'
      or (picked.audience = 'owner' and picked.owner_user_id = (select auth.uid()))
      or (picked.audience = 'group' and coalesce((select auth.uid()) = any (picked.group_user_ids), false))
    )
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  ids := private.divide_action_lines(picked, as_gm);
  purse_lines := array(select e.id from public.events e where e.id = any (ids) and e.target_table = 'purses');
  perform private.lock_purses(array(select e.target_id from public.events e where e.id = any (purse_lines)));
  perform set_config('grimoire.request_id', own_request::text, true);
  perform set_config('grimoire.event_type', 'event.undo', true);
  perform private.undo_body(event_id);
  perform set_config('grimoire.request_id', '', true);
  perform set_config('grimoire.event_type', '', true);
  select coalesce(array_agg(e.reverts_event_id), '{}') into reversed
  from public.events e where e.request_id = own_request and e.target_table = 'purses';
  if not (reversed @> purse_lines and purse_lines @> reversed and cardinality(reversed) = cardinality(purse_lines)) then
    raise exception 'That can''t be undone.';
  end if;
end;
$$;
revoke execute on function private.undo_divide(uuid) from public, anon;
grant execute on function private.undo_divide(uuid) to authenticated, service_role;

-- As in 20261114093000_dec_6b_keep_fm1_in_core.sql, plus: a stash.divide line, the GM's or its author's, goes through
-- private.undo_divide (before the GM's own way, whose coin check knows only the purse commands' shapes).
create or replace function public.undo_request(event_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  picked public.events;
begin
  -- Only an entry this person can see (the events reading rule applies here).
  select * into picked from public.events e where e.id = event_id;
  if picked.id is null then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if picked.type = 'stash.divide' and picked.reverts_event_id is null then
    perform private.undo_divide(event_id);
  elsif private.is_gm(picked.campaign_id) then
    perform private.undo_as_gm(event_id);
  elsif picked.type = 'travel.forceMarch' and picked.target_table = 'travel_groups' and picked.audience = 'group' then
    perform private.undo_own_march(event_id);
  elsif picked.target_table = 'purses' and picked.type in ('purse.spend', 'purse.give', 'purse.take') then
    perform private.undo_coin_as_author(event_id);
  else
    perform private.undo_body(event_id);
  end if;
end;
$$;

-- 3. Hide a told fact again (B3) ---------------------------------------------------------------------------------------------

-- The line's copy at `path` put back to what `base` (the copy with nothing told) holds there, or taken out when it holds
-- nothing there. A path two deep whose first part the copy lacks is made.
create function private.untold_value(data jsonb, base jsonb, path text[]) returns jsonb
language sql immutable set search_path = '' as $$
  select case
    when base #> path is null then coalesce(data, '{}'::jsonb) #- path
    when cardinality(path) = 2 and jsonb_typeof(coalesce(data, '{}'::jsonb) -> path[1]) is distinct from 'object'
      then coalesce(data, '{}'::jsonb) || jsonb_build_object(path[1], jsonb_build_object(path[2], base #> path))
    else jsonb_set(coalesce(data, '{}'::jsonb), path, base #> path, true)
  end;
$$;
revoke execute on function private.untold_value(jsonb, jsonb, text[]) from public, anon;
grant execute on function private.untold_value(jsonb, jsonb, text[]) to authenticated, service_role;

-- Returns how many facts it hid (0: none of those asked was told, and nothing changed).
-- `facts`: ids as public.tell_item takes them, or ["everything"]; "magic" hides every told fact (pick 6 the other way).
create function public.untell_item(line uuid, facts text[], seen_version integer default null) returns integer
language plpgsql security invoker set search_path = '' as $$
declare
  l public.inventory_lines;
  entry public.library_entries;
  whole jsonb;
  base jsonb;
  hiding text[];
  fact text;
  new_revealed text[];
  data jsonb;
  new_name text;
  new_identified boolean;
  path text[];
  label text;
  charges_back boolean := false;
  total integer;
  remaining text[];
  powers_left boolean;
begin
  select * into l from public.inventory_lines x where x.id = untell_item.line for update;
  if l.id is null or not private.is_gm(l.campaign_id) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if seen_version is not null and seen_version <> l.version then
    raise exception 'That''s changed since. Here''s the latest.' using errcode = 'GR409';
  end if;
  if facts is null or cardinality(facts) = 0 or cardinality(facts) > 200 then
    raise exception 'There''s nothing like that to hide.';
  end if;
  foreach fact in array facts loop
    if coalesce(fact, '') !~ '^(everything|magic|name|bonus|cursed|charges|power:[0-9]+|fields\..+)$' then
      raise exception 'There''s nothing like that to hide.';
    end if;
  end loop;
  if 'everything' = any (facts) or ('magic' = any (facts) and 'magic' = any (l.revealed_fields)) then
    hiding := array(select distinct f from unnest(l.revealed_fields) f);
  else
    -- Not told (or hidden already by a retry of this same request): nothing changes twice.
    hiding := array(select distinct f from unnest(l.revealed_fields) f where f = any (facts));
  end if;
  if cardinality(hiding) = 0 then
    return 0;
  end if;
  select e.* into entry from public.library_entries e
  where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id;
  if entry.id is null then
    raise exception 'Its setting rules are gone, so what was told can''t be hidden again.';
  end if;
  whole := private.entry_whole(entry.id);
  -- The copy with nothing told: the face, for an item that started unidentified (as private.copy_item_details made
  -- it); else the entry's visible part.
  base := case when not l.identified or 'name' = any (l.revealed_fields) then private.item_face_data(whole) else entry.data end;
  new_revealed := array(select f from unnest(l.revealed_fields) f where not (f = any (hiding)));

  data := l.item_data;
  new_name := l.name;
  new_identified := l.identified;
  if 'name' = any (hiding) then
    new_identified := false;
    new_name := private.face_name(l.campaign_id, l.appears_as, l.category);
    foreach label in array array['unitName', 'pluralName', 'value'] loop
      data := private.untold_value(data, base, array[label]);
    end loop;
  end if;
  if 'bonus' = any (hiding) then
    foreach path slice 1 in array array[array['bonus', ''], array['weapon', 'magicBonus'], array['weapon', 'bonusVs'],
                                       array['armour', 'magicBonus'], array['armour', 'bonusVs']] loop
      data := private.untold_value(data, base, array_remove(path, ''));
    end loop;
  end if;
  if 'cursed' = any (hiding) then
    data := private.untold_value(data, base, array['cursed']);
  end if;
  if exists (select 1 from unnest(hiding) h where h like 'power:%') and jsonb_typeof(data -> 'properties') = 'array' then
    -- The entry's powers hidden now come off the copy's list (pick 9: one fact per power).
    data := data || jsonb_build_object('properties', (
      select coalesce(jsonb_agg(p.v order by p.i), '[]'::jsonb)
      from jsonb_array_elements(data -> 'properties') with ordinality p(v, i)
      where not exists (
        select 1
        from jsonb_array_elements(case when jsonb_typeof(whole -> 'properties') = 'array' then whole -> 'properties' else '[]'::jsonb end)
          with ordinality w(v, i)
        where ('power:' || (w.i - 1)) = any (hiding) and w.v = p.v)));
    if data -> 'properties' = '[]'::jsonb and not (base ? 'properties') then
      data := data - 'properties';
    end if;
  end if;
  for label in select substr(h, 8) from unnest(hiding) h where h like 'fields.%' loop
    data := private.untold_value(data, base, array['fields', label]);
  end loop;
  if 'charges' = any (hiding) then
    charges_back := true;
    select s.charges_total into total from public.inventory_line_secrets s where s.id = l.id;
  end if;
  -- dec5-gaps D (dg-7): the count's unit came with the charges or the true name; it goes once neither is told.
  if jsonb_typeof(data -> 'charges') = 'object' and ('charges' = any (hiding) or 'name' = any (hiding))
    and not ('charges' = any (new_revealed) or 'name' = any (new_revealed)) then
    data := private.untold_value(private.untold_value(data, base, array['charges', 'unit']), base, array['charges', 'units']);
  end if;
  -- A field that says a fact in words (Bonus, Curse…) stays only while its fact is told; Power and Powers while every
  -- power is (review of #40, finding 4).
  powers_left := exists (
    select 1
    from jsonb_array_elements(case when jsonb_typeof(whole -> 'properties') = 'array' then whole -> 'properties' else '[]'::jsonb end)
      with ordinality w(v, i)
    where not (('power:' || (w.i - 1)) = any (new_revealed)));
  for label in
    select ff.label from private.fact_fields(whole) ff
    where not (ff.fact = any (new_revealed) or (ff.fact = 'powers' and not powers_left))
  loop
    data := private.untold_value(data, base, array['fields', label]);
  end loop;
  -- Something hidden again: the item's own words, source and notes, which come only once nothing is left hidden (pick 11).
  remaining := private.hidden_facts(new_identified, new_revealed, data, l.charges_hidden or charges_back, l.category, whole);
  if cardinality(remaining) > 0 then
    foreach label in array array['description', 'source', 'notes'] loop
      data := private.untold_value(data, base, array[label]);
    end loop;
  end if;

  update public.inventory_lines x set
    name = new_name,
    identified = new_identified,
    item_data = data,
    revealed_fields = new_revealed,
    charges_hidden = case when charges_back then true else x.charges_hidden end,
    charges_left = case when charges_back then null else x.charges_left end,
    -- The uses counted from the told count, so the GM's total still marks it spent at the right use.
    charges_used = case when charges_back and total is not null and x.charges_left is not null
                        then greatest(total - x.charges_left, 0) else x.charges_used end
  where x.id = l.id;
  return cardinality(hiding);
end;
$$;
revoke execute on function public.untell_item(uuid, text[], integer) from public, anon;
grant execute on function public.untell_item(uuid, text[], integer) to authenticated, service_role;

-- 4. Who reads the lines (k22-10, B3) -----------------------------------------------------------------------------------------

-- As in 20261122110000_k22_tell.sql, plus (B3; hard rule 5): every inventory.untell line is the GM's alone (its `before`
-- holds what was told), and so is each inventory.tell or inventory.reveal line on a line while a later hide on that same
-- line stands (one not undone, or whose Undo was itself undone); the Undo of a hide, and the Undo of that Undo, too.
create or replace function private.gm_only_event(campaign uuid, event_type text, event_id uuid, reverts uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select not private.is_gm(campaign) and (
    event_type in ('inventory.editLook', 'inventory.untell')
    or (event_type in ('inventory.tell', 'inventory.reveal') and exists (
      select 1 from public.events r
      where r.reverts_event_id = event_id
        and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id)))
    or (event_type in ('inventory.tell', 'inventory.reveal') and exists (
      select 1
      from public.events t
      join public.events u on u.target_id = t.target_id and u.campaign_id = t.campaign_id
      where t.id = event_id and u.target_table = 'inventory_lines' and u.type = 'inventory.untell' and u.seq > t.seq
        and not exists (
          select 1 from public.events r
          where r.reverts_event_id = u.id
            and not exists (select 1 from public.events rr where rr.reverts_event_id = r.id))))
    or (reverts is not null and exists (
      select 1 from public.events o
      where o.id = reverts and (
        o.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell')
        or (o.reverts_event_id is not null and exists (
          select 1 from public.events oo
          where oo.id = o.reverts_event_id and oo.type in ('inventory.tell', 'inventory.reveal', 'inventory.editLook', 'inventory.untell'))))))
  );
$$;

-- 5. The logged commands -------------------------------------------------------------------------------------------------------

insert into public.logged_commands (name, level, gm_only) values
  ('stash.divide', 'simple', false),
  ('inventory.untell', 'simple', true);
