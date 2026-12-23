-- A magic item in an encounter's treasure has eyes, and keeps them once given (#2090; docs/specs/scene-build.md, SB4 and
-- SB7; page 97, 97-G31). Data and logic only: no new screen.
-- What an encounter gives is logged under a key of its own, "held:<encounter>:<row>.<entry>.thing.<table>" (#1679), so
-- that the same table row met twice gives twice. private.magic_key read the encounter's id as a person's, found nothing,
-- and so tied no line to the item: no eye could show its name or a property. It reads the key as its table's now
-- ("table:<table>:<row>:<entry>"), for an encounter of this campaign only; a table's key and a place's as before. The app cuts a
-- key's last part at 80 signs: one that long may be a cut table id, so it finds nothing, as before.
-- Two packs of a campaign may have a table or a person with one id (one renamed since included). The key does not say which
-- one the give read, and the app and this function may choose another one: so where they have different things there, an
-- encounter's key and a person's find nothing (hard rule 5). A show would tie the line to another thing, and its holder
-- would read that one's words.
-- Replaces private.magic_key, same arguments and answer, copied whole from its newest definition; the encounter's branch
-- and the person's test are new. Drops, renames and deletes nothing.
-- builds on: private.magic_key from 20261223120000_m2_1665_magic_rows_shown.sql

create or replace function private.magic_key(campaign uuid, place uuid, item_key text) returns table (source text, pack uuid, at integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  part text[];
  own uuid := (select p.pack_id from public.places p where p.id = place and p.campaign_id = campaign);
  entry public.library_entries;
begin
  if item_key ~ '^\d{1,4}:thing$' then
    if own is not null then
      return query select 'place'::text, own, split_part(item_key, ':', 1)::integer;
    end if;
    return;
  end if;
  -- An encounter's treasure: its log key is its own, so that one row met twice gives twice; the item is the table's.
  part := regexp_match(item_key, '^held:([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}):(\d{1,4})\.(\d{1,4})\.thing\.([a-z0-9][a-z0-9_.-]*)$');
  if part is not null and char_length(split_part(item_key, ':', 3)) < 80 and exists (select 1 from public.waiting_encounters w where w.id = part[1]::uuid and w.campaign_id = campaign) then
    -- Only where every table that answers to this id gives the same thing there. The tables are one then, so the place's
    -- own pack does not matter: a row shown for one encounter is shown for all.
    if (
      select count(distinct jsonb_build_array(t.thing -> 'itemId', t.thing -> 'itemRef', t.thing -> 'text', t.thing -> 'magicItem')) from public.library_entries e
      join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
      cross join lateral (select e.data #> array['rows', part[2], 'treasure', part[3]] as thing) t
      where e.kind = 'table' and (e.pack_entry_id = part[4] or (jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? part[4]))
    ) = 1 then
      return query select k.source, k.pack, k.at from private.magic_key(campaign, null, 'table:' || part[4] || ':' || part[2] || ':' || part[3]) k;
    end if;
    return;
  end if;
  part := regexp_match(item_key, '^(held|table):([a-z0-9][a-z0-9_.-]{0,79}):([a-z0-9][a-z0-9_.-]{0,79})(?::(\d{1,4}))?$');
  if part is null or (part[1] = 'table') <> (part[4] is not null) or (part[1] = 'table' and part[3] !~ '^\d{1,4}$') then
    return;
  end if;
  select e.* into entry from public.library_entries e
  join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
  where e.kind = case part[1] when 'held' then 'npc' else 'table' end
    and (e.pack_entry_id = part[2] or (jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? part[2]))
  order by (e.pack_id = own) desc nulls last, (e.pack_entry_id = part[2]) desc, cp.priority desc, e.pack_id::text
  limit 1;
  if entry.id is null then
    return;
  end if;
  if part[1] = 'table' then
    return query select 'table:' || entry.pack_entry_id, entry.pack_id,
      part[4]::integer + coalesce(sum(case when jsonb_typeof(r.value -> 'treasure') = 'array' then jsonb_array_length(r.value -> 'treasure') else 0 end), 0)::integer
    from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'rows') = 'array' then entry.data -> 'rows' else '[]'::jsonb end) with ordinality r(value, ord)
    where r.ord <= part[3]::integer
    -- Only a treasure line the row has: never the next row's.
    having part[4]::integer < coalesce(jsonb_array_length(case when jsonb_typeof(entry.data -> 'rows' -> part[3]::integer -> 'treasure') = 'array'
      then entry.data -> 'rows' -> part[3]::integer -> 'treasure' end), 0);
    return;
  end if;
  -- Only where everyone who answers to this id and holds the thing holds the same one, in the item, the words and the magic.
  if (
    select count(distinct held.thing) from public.library_entries e
    join public.campaign_packs cp on cp.pack_id = e.pack_id and cp.campaign_id = campaign
    cross join lateral (
      select jsonb_build_array(h.value -> 'itemId', h.value -> 'itemRef', h.value -> 'text', h.value -> 'magicItem') as thing
      from jsonb_array_elements(case when jsonb_typeof(e.data -> 'holds') = 'array' then e.data -> 'holds' else '[]'::jsonb end) with ordinality h(value, ord)
      where case when part[3] ~ '^holds-\d{1,4}$' then h.ord = substr(part[3], 7)::integer
        else part[3] = coalesce(nullif(private.stock_trim(h.value ->> 'itemId'), ''), private.stock_trim(regexp_replace(h.value ->> 'itemRef', '^[^:]*:', ''))) end
      order by h.ord limit 1
    ) held
    where e.kind = 'npc' and (e.pack_entry_id = part[2] or (jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? part[2]))
  ) > 1 then
    return;
  end if;
  return query select 'npc:' || entry.pack_entry_id, entry.pack_id, (h.ord - 1)::integer
  from jsonb_array_elements(case when jsonb_typeof(entry.data -> 'holds') = 'array' then entry.data -> 'holds' else '[]'::jsonb end) with ordinality h(value, ord)
  where case when part[3] ~ '^holds-\d{1,4}$' then h.ord = substr(part[3], 7)::integer
    else part[3] = coalesce(nullif(private.stock_trim(h.value ->> 'itemId'), ''), private.stock_trim(regexp_replace(h.value ->> 'itemRef', '^[^:]*:', ''))) end
  order by h.ord limit 1;
end;
$$;
revoke execute on function private.magic_key(uuid, uuid, text) from public, anon, authenticated;
