-- Who takes and reads a character's coin, and the read behind Draw (#1871, KM3 of docs/specs/pack-tab.md: PKT2, PKT5,
-- PKT8; rulings pkb-27 and pkb-28, docs/design/rulings/pack-tab-2026-12-22.md, and it-1,
-- docs/design/rulings/m5b-item-tables-2026-11-04.md; hard rules 3 and 5).
--
-- What it changes, plainly.
--   1. private.may_read_purse: a character's purse is read by its player (a hireling's: its employer) and the GM, Down
--      and dead too. The exception of 2026-10-29 ends: it was open to every member while its character was Down or dead.
--      The read rule on public.purses, and each read that runs as its caller, follow. The log's rule was never wider.
--   2. public.purse_take: a player takes from the Party stash alone. The GM takes from any purse, as before.
--   3. public.purse_give: the GM too gives from a character's purse, from each one the GM may change today (never
--      another person's draft). Its two log lines are the GM's own, so the GM's Undo takes both back, as built.
--   4. public.item_table, new: the rows of a thing's own table by name, or the words of the one row asked for. It
--      answers the GM, and the player of the character who carries the thing, once its true name is known. Only a table
--      whose use is `treasure.itemUse`; to a player, never a part the pack marks for the GM. Anyone else, and any other
--      table, gets nothing, with no word on why. It writes nothing. private.without_gm_parts and private.table_word are its
--      helpers.
-- Undo follows from 1 (private.coin_action_lines asks may_read_purse): a player's take from a Down or dead character,
-- made before this, is no longer the player's to undo. The GM can.
-- private.is_down_or_dead has no caller left and stays. The read rule keeps its old name, which still says "the Down or
-- dead": a name is not a rule, and this renames nothing.
-- Same names, arguments, answers and grants for the three functions that were there. Drops, renames and deletes nothing,
-- and changes no row.

-- builds on: private.may_read_purse from 20261111160000_dec_6a_purse_data.sql
-- builds on: public.purse_give from 20261114090000_dec_6b_purse_commands.sql
-- builds on: public.purse_take from 20261114090000_dec_6b_purse_commands.sql

-- 1. Who reads a purse ----------------------------------------------------------------------------------------------------

-- The stash's: any member. A character's: its owner (a hireling's employer is its owner), and the GM, except another
-- person's draft.
create or replace function private.may_read_purse(campaign uuid, actor uuid, location uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when actor is null then location is not null and private.is_member(campaign)
    else
      (private.is_gm(campaign) and not private.is_others_draft(actor))
      or (
        private.is_member(campaign)
        and exists (
          select 1 from public.actors a
          where a.id = actor and a.campaign_id = campaign
            and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
        )
      )
  end;
$$;

-- 2. Give and take --------------------------------------------------------------------------------------------------------

-- As in 20261114090000_dec_6b_purse_commands.sql, plus: the GM gives from a purse the GM may change (as purse_remove).
create or replace function public.purse_give(campaign uuid, from_actor uuid, to_actor uuid, to_location uuid, coins jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  giver public.purses := private.purse_of(campaign, from_actor, null);
  receiver public.purses := private.purse_of(campaign, to_actor, to_location);
begin
  if giver.id is null or receiver.id is null or giver.id = receiver.id
    or not (private.owns_purse(giver) or (private.is_gm(giver.campaign_id) and not private.is_others_draft(giver.actor_id)))
    or not private.may_receive_coin(receiver) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('purse.give');
  -- A repeat on either purse is a repeat: never the giving half again without the receiving half.
  perform private.lock_purses(array[giver.id, receiver.id]);
  if not (private.repeated_request('purses', giver.id) or private.repeated_request('purses', receiver.id)) then
    -- Each side's line names the other purse (its character, or the stash), so both read "Wren gave Moss 5 herons"
    -- (pu-7) without either reading the other's purse.
    perform set_config('grimoire.event_reason', private.coin_counterpart(receiver), true);
    perform private.change_purse(private.purse_now(giver.id), coins, -1);
    perform set_config('grimoire.event_reason', private.coin_counterpart(giver), true);
    begin
      perform private.change_purse(private.purse_now(receiver.id), coins, 1);
    exception when sqlstate 'GR423' then
      -- The receiver's purse would pass the cap. To a giver who can't read it, the refusal says nothing of it and names
      -- no one (the lead, 2026-11-13); where the giver can read it (the stash, their own, the GM), pu-8's words.
      if not private.may_read_purse(receiver.campaign_id, receiver.actor_id, receiver.location_id) then
        raise exception 'That give didn''t go through. Nothing changed.' using errcode = 'GR424';
      end if;
      raise;
    end;
  end if;
  perform private.end_coin_action();
end;
$$;

-- As in 20261114090000_dec_6b_purse_commands.sql, less: a player's take from a Down or dead character's purse.
create or replace function public.purse_take(campaign uuid, from_actor uuid, from_location uuid, to_actor uuid, coins jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  source public.purses := private.purse_of(campaign, from_actor, from_location);
  taker public.purses := private.purse_of(campaign, to_actor, null);
  as_gm boolean := private.is_gm(campaign);
begin
  if source.id is null or taker.id is null or source.id = taker.id or not private.may_receive_coin(taker)
    or not (
      (as_gm and not (source.actor_id is not null and private.is_others_draft(source.actor_id)))
      or (private.owns_purse(taker) and source.location_id is not null)
    ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('purse.take');
  perform private.lock_purses(array[source.id, taker.id]);
  if not (private.repeated_request('purses', source.id) or private.repeated_request('purses', taker.id)) then
    perform set_config('grimoire.event_reason', private.coin_counterpart(taker), true);
    perform private.change_purse(private.purse_now(source.id), coins, -1);
    perform set_config('grimoire.event_reason', private.coin_counterpart(source), true);
    perform private.change_purse(private.purse_now(taker.id), coins, 1);
  end if;
  perform private.end_coin_action();
end;
$$;

-- 3. The read behind Draw ---------------------------------------------------------------------------------------------------

-- A pack's words less every part marked for the GM, at any depth: an object with `gmOnly: true` goes whole (null), and
-- one with a `gmOnly` list loses the parts it names. A mark of any other shape but `false` hides the whole object, and
-- "words.end" hides `words`: what can't be read for sure stays the GM's.
create function private.without_gm_parts(body jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare
  mark jsonb;
  kept_back text[] := '{}';
begin
  case jsonb_typeof(body)
    when 'object' then
      mark := body -> 'gmOnly';
      if jsonb_typeof(mark) = 'array' then
        kept_back := array(select split_part(m, '.', 1) from jsonb_array_elements_text(mark) m);
      elsif mark is not null and mark <> 'false'::jsonb then
        return null;
      end if;
      return (
        select coalesce(jsonb_object_agg(p.key, p.open) filter (where p.open is not null), '{}'::jsonb)
        from (select e.key, private.without_gm_parts(e.value) as open from jsonb_each(body - kept_back - 'gmOnly') e) p
      );
    when 'array' then
      return (
        select coalesce(jsonb_agg(p.open order by p.at) filter (where p.open is not null), '[]'::jsonb)
        from (select private.without_gm_parts(e.value) as open, e.at from jsonb_array_elements(body) with ordinality e(value, at)) p
      );
    else
      return body;
  end case;
end;
$$;
revoke execute on function private.without_gm_parts(jsonb) from public, anon, authenticated;

-- One word or number of a table's row, trimmed; null for anything else, so a part of another shape is never sent as text.
create function private.table_word(part jsonb) returns text
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(part) in ('string', 'number') then nullif(private.stock_trim(part #>> '{}'), '') end;
$$;
revoke execute on function private.table_word(jsonb) from public, anon, authenticated;

-- A thing's own table (07, an item's `refs.tableId`). With no `row_at`: { die, rows: [{ at, roll, name }] }, the names
-- alone. With one: { at, roll, name, words: [{ lead, text }], source }, that row alone. `at` is the row's place in the
-- table as the pack writes it, from 0. Null when there is nothing for this reader.
create function public.item_table(the_line uuid, row_at integer default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  l public.inventory_lines;
  as_gm boolean;
  item jsonb;
  own_table jsonb;
  whole jsonb;
  uses text[];
  answer jsonb;
begin
  select x.* into l from public.inventory_lines x where x.id = the_line;
  if l.id is null then
    return null;
  end if;
  -- The GM reads a line as public.inventory_lines' own rule has it: never one in another person's draft.
  as_gm := private.is_gm(l.campaign_id) and (l.actor_id is null or not private.is_others_draft(l.actor_id));
  if not as_gm and not (
    private.is_member(l.campaign_id)
    -- The true name: the thing never hid it, or the GM told it.
    and (l.identified or 'name' = any (l.revealed_fields))
    -- Its holder: the player of the character (or the employer of the hireling) who carries it. Nobody holds what lies
    -- in the stash.
    and exists (
      select 1 from public.actors a
      where a.id = l.actor_id and a.owner_type = 'user' and a.owner_user_id = (select auth.uid())
    )
  ) then
    return null;
  end if;

  -- The thing in its own pack, while the campaign uses that pack. A player gets the entry's open part alone.
  select case when as_gm then private.entry_whole(e.id) else e.data end into item
  from public.library_entries e
  join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = l.campaign_id
  where e.kind = 'item' and e.pack_id = l.source_pack_id and e.pack_entry_id = l.source_entry_id;

  -- Its table: the campaign's own version of it first, then the one in the thing's own pack, then another pack's. The
  -- one found is the one asked about: a table that is not for this reader never gives way to the next.
  select case when as_gm then private.entry_whole(t.id) else t.data end, private.entry_whole(t.id) into own_table, whole
  from public.campaign_packs cp
  join public.packs p on p.id = cp.pack_id
  join public.library_entries t on t.pack_id = cp.pack_id and t.kind = 'table'
  where cp.campaign_id = l.campaign_id and t.pack_entry_id = private.stock_trim(item #>> '{refs,tableId}')
  order by (p.kind = 'homebrew') desc, (p.id = l.source_pack_id) desc, cp.priority desc, cp.created_at desc, t.id
  limit 1;
  if own_table is null then
    return null;
  end if;

  -- What it is for (07: `uses`, one path or a list, and its older name `use`), and how it is marked: read from the whole
  -- entry, for a player too, so a mark the pack keeps for the GM is never read as missing.
  uses := array(
    select u.path
    from (values (whole -> 'uses'), (whole -> 'use')) f(field)
    cross join lateral jsonb_array_elements_text(case jsonb_typeof(f.field) when 'array' then f.field when 'string' then jsonb_build_array(f.field) else '[]'::jsonb end) u(path)
  );
  if not ('treasure.itemUse' = any (uses)) then
    return null;
  end if;
  -- To a player: not a table that also says what was found, or that the GM reads; not one marked for the GM whole; and
  -- never a rumours table, whatever else it is for (rm-3).
  if not as_gm and (uses && array['treasure.itemFound', 'treasure.itemReference']
    or coalesce(jsonb_typeof(whole -> 'gmOnly'), 'array') <> 'array' and whole -> 'gmOnly' <> 'false'::jsonb
    or private.is_rumours_table(whole)) then
    return null;
  end if;

  with written as (
    -- A row marked for the GM is no row to a player; the others keep their places.
    select (r.at - 1)::integer as at, case when as_gm then r.value else private.without_gm_parts(r.value) end as v
    from jsonb_array_elements(case when jsonb_typeof(own_table -> 'rows') = 'array' then own_table -> 'rows' else '[]'::jsonb end) with ordinality r(value, at)
    where jsonb_typeof(r.value) = 'object'
  ), parts as (
    select w.at, w.v,
      case when jsonb_typeof(w.v -> 'min') = 'number' then
        (w.v ->> 'min') || case when jsonb_typeof(w.v -> 'max') = 'number' and w.v -> 'max' <> w.v -> 'min' then '–' || (w.v ->> 'max') else '' end
      end as span,
      -- What stands for the roll, or for the row's own label ("Heron of reeds"), in a table that gives no span.
      coalesce(private.table_word(w.v -> 'roll'), private.table_word(w.v -> 'key'), private.table_word(w.v -> 'level')) as mark,
      coalesce(private.table_word(w.v -> 'result'), private.table_word(w.v -> 'value')) as said,
      case when jsonb_typeof(w.v -> 'cells') = 'array' then w.v -> 'cells' when jsonb_typeof(w.v -> 'values') = 'array' then w.v -> 'values'
        when jsonb_typeof(w.v -> 'results') = 'array' then w.v -> 'results' else '[]'::jsonb end as cells
    from written w
    where w.v is not null and (row_at is null or w.at = row_at)
  ), labelled as (
    select p.*, p.span is null and p.mark is not null and p.mark !~ '^≤?\s*\d+\s*([-–—/]\s*\d+|\+)?$' as by_label
    from parts p
  ), named as (
    -- A row's name is its label, else its result, else its first cell. The other two are its words, which only the read
    -- of that one row sends.
    select n.at, n.v, n.cells, n.said, n.by_label,
      not n.by_label and n.said is null as by_cell,
      coalesce(n.span, case when not n.by_label then replace(n.mark, '-', '–') end) as roll,
      case when n.by_label then n.mark else coalesce(n.said, private.table_word(n.cells -> 0)) end as name
    from labelled n
  )
  select case
    when row_at is null and count(*) > 0 then jsonb_strip_nulls(jsonb_build_object('die', own_table -> 'die'))
      || jsonb_build_object('rows', jsonb_agg(jsonb_strip_nulls(jsonb_build_object('at', n.at, 'roll', n.roll, 'name', n.name)) order by n.at))
    when row_at is not null then (array_agg(
      jsonb_strip_nulls(jsonb_build_object('at', n.at, 'roll', n.roll, 'name', n.name, 'source', coalesce(n.v -> 'source', own_table -> 'source')))
      || jsonb_build_object('words', (
        select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('lead', w.lead, 'text', w.words)) order by w.part, w.at), '[]'::jsonb)
        from (
          select 1 as part, 0::bigint as at, null::text as lead, to_jsonb(n.said) as words where n.by_label
          union all
          select 2, c.at, private.table_word(own_table -> 'columns' -> (c.at - 1)::integer), to_jsonb(private.table_word(c.value))
          from jsonb_array_elements(n.cells) with ordinality c(value, at)
          where not (n.by_cell and c.at = 1)
          union all
          select 3, f.at, null, n.v -> f.key from unnest(array['text', 'description', 'note', 'notes']) with ordinality f(key, at)
        ) w
        where w.words is not null and w.words not in ('null'::jsonb, '""'::jsonb)
      ))
    ))[1]
  end
  into answer
  from named n;
  -- A player reads link marks as their words (#2103); the GM reads them as the pack writes them.
  return case when as_gm then answer else private.player_link_marks(answer, '{}') end;
end;
$$;
revoke execute on function public.item_table(uuid, integer) from public, anon;
grant execute on function public.item_table(uuid, integer) to authenticated, service_role;
