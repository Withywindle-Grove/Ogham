-- An encounter's answer names the creature the GM met (#2164). Two of a campaign's packs may have a creature, or a person,
-- with one id. The GM's device finds the one its card shows by the packs' order; private.encounter_players_name asked the
-- place's own pack first. Now, of those with the id, the one that goes by the name sent comes first.
-- Also: an id may name its pack ("<meta.id>:<id>", #2126), and a short name that the pack keeps for the GM gives way to the
-- plain name.
-- Replaces private.encounter_players_name, same trigger; adds private.goes_by and private.met_name, which it calls. Drops, renames and deletes
-- nothing, and changes no stored row.
-- builds on: private.encounter_players_name from 20261226021621_scene_2058_person_box.sql

-- Whether a pack's person or creature goes by this name: its name or its short name, one the pack keeps for the GM too (the
-- GM's device reads it, and sends it).
create function private.goes_by(being public.library_entries, said text) returns boolean
language sql stable security definer set search_path = '' as $$
  -- private.stock_trim gives '' for a missing name, so a name of blanks alone goes by nobody.
  select private.stock_trim(said) <> '' and (
    lower(private.stock_trim(said)) in (lower(private.stock_trim((being).name)), lower(private.stock_trim((being).data ->> 'shortName')))
    or exists (select 1 from public.library_entry_secrets x where x.id = (being).id
      and lower(private.stock_trim(said)) in (lower(private.stock_trim(x.data ->> 'name')), lower(private.stock_trim(x.data ->> 'shortName')))));
$$;
revoke execute on function private.goes_by(public.library_entries, text) from public, anon, authenticated;

-- What players read for this person or creature where the GM's device sent `said`: the pack's name for players; "The others"
-- where they can't be given one; the plain name where the pack keeps the short name for the GM; else the name sent.
create function private.met_name(being public.library_entries, said text) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when a.alias = '' or ((being).kind = 'npc' and private.person_shown_name(being) is null) then 'The others'
    when a.alias is not null then a.alias
    when lower(private.stock_trim(said)) <> lower(private.stock_trim((being).name))
      and exists (select 1 from public.library_entry_secrets x where x.id = (being).id and x.data ? 'shortName')
      then coalesce(nullif(left(private.book_words(to_jsonb((being).name)), 200), ''), 'The others')
    else said end
  from (select private.players_alias(being) as alias) a;
$$;
revoke execute on function private.met_name(public.library_entries, text) from public, anon, authenticated;

-- An encounter with one person or one creature is answered under its name, and players read three of the answers
-- (docs/03). A card made at a place says who is met, by an id that more than one pack may have; one that names its pack is
-- looked for by the bare id too, and its name tells which it is. In order:
--   1. of those with the id (or that replaced it), one that goes by the name sent;
--   2. whoever in the campaign's packs goes by the name sent and has another name for players: also for a card that names
--      nobody (a check's: the table's row does, on the GM's device), or more than one (the device leaves out whom it
--      doesn't find);
--   3. one with the id, whatever the name sent (the pack was updated since the device read it).
-- Among several, one that players read under another name than the one sent comes first (a printed name may be a secret in
-- one pack and plain in another), then the place's own pack, the exact id, and the packs' order.
create or replace function private.encounter_players_name() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  card public.waiting_encounters;
  met_kind text;
  met_id text;
  being public.library_entries;
begin
  select * into card from public.waiting_encounters w where w.id = new.encounter_id;
  select min(k.kind), min(k.id) into met_kind, met_id
  from (
    select distinct case when b.creature <> '' then 'statBlock' else 'npc' end as kind, coalesce(nullif(b.creature, ''), b.person) as id
    from jsonb_array_elements(card.pieces) m(value)
    cross join lateral (select private.stock_trim(m.value ->> 'statBlockId') as creature, private.stock_trim(m.value ->> 'npcId') as person) b
    where b.creature <> '' or b.person <> ''
  ) k
  having count(*) = 1;
  met_id := private.stock_trim(regexp_replace(met_id, '^[^:]*:', ''));
  if met_id is not null then
    select e.* into being
    from public.campaign_packs cp
    left join public.places p on p.id = card.place_id
    cross join lateral private.pack_being(cp.pack_id, met_kind, met_id) e
    where cp.campaign_id = card.campaign_id and private.goes_by(e, new.other_name)
    order by (private.met_name(e, new.other_name) <> new.other_name) desc,
      (e.pack_id = p.pack_id) desc nulls last, (e.pack_entry_id = met_id) desc, cp.priority desc, e.pack_id::text
    limit 1;
  end if;
  if being.id is null then
    select e.* into being
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind in ('npc', 'statBlock')
    where cp.campaign_id = card.campaign_id and private.goes_by(e, new.other_name) and private.met_name(e, new.other_name) <> new.other_name
    order by cp.priority desc, e.pack_id::text, e.id
    limit 1;
  end if;
  if being.id is null and met_id is not null then
    select e.* into being
    from public.campaign_packs cp
    left join public.places p on p.id = card.place_id
    cross join lateral private.pack_being(cp.pack_id, met_kind, met_id) e
    where cp.campaign_id = card.campaign_id
    order by (private.met_name(e, new.other_name) <> new.other_name) desc,
      (e.pack_id = p.pack_id) desc nulls last, (e.pack_entry_id = met_id) desc, cp.priority desc, e.pack_id::text
    limit 1;
  end if;
  if being.id is not null then
    new.other_name := private.met_name(being, new.other_name);
  end if;
  return new;
end;
$$;
revoke execute on function private.encounter_players_name() from public, anon, authenticated;
