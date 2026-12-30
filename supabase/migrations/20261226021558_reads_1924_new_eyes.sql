-- #1924 (Scene build; docs/specs/scene-build.md, SB3, SB8, SB14; rgs-2, srp-9, pts-15, mc-51; hard rule 5): the players'
-- reads of a place follow the GM's new eyes.
--
-- What it changes, plainly:
--   * every read here goes by the group's number, which a later group may have again: it then reads the places visited,
--     the old pieces shown and the Knowledge shared under that number. That is Francis's ruling (gk-1, 2026-11-15; "Keep
--     all five", 2026-12-22, #1663). The rows of the book's text alone are put aside for a new group (#1657), unchanged
--     here;
--   * a section of Knowledge the GM shares is everyone's in the campaign (Francis, 2026-12-23, "Everyone in the campaign";
--     replaces ppf-3): public.knowledge_for_players gives it to every group while one of the groups is at a place that
--     holds it, with no name of a place a group does not know; public.set_knowledge_share has one eye for the campaign:
--     taking a section back shuts every group's share of it;
--   * a place counts as shown to a group when an old piece of it was shown on a visit of that number, or a row of its
--     book text is shown to it now (private.place_shown); before, only an old piece counted;
--   * public.place_card_for_players gives the name and number of the place the group is at from the moment it arrives;
--     the trail, the Area, the known places beside it and its activities wait until something of it is shown. A number
--     the pack keeps for the GM is not sent (private.place_number);
--   * public.knowledge_for_players gives a section the GM shared with nothing else of the place shown;
--   * public.place_rules_for_players leaves out an encounter rule that a narrower place's rule or check replaces
--     (private.encounter_marks), whoever the narrower one is kept for;
--   * public.encounter_check_for_players and public.map_for_players count a shown row too, for the last place shown; a
--     map's title is told as players read the place (pn-1, rp-11);
--   * public.visited_place_names gives each place's number, its kind and the places above it whose names the group may
--     know, tied together by the answer's own numbers;
--   * public.scene_for_players carries public.scene_place_rows as one more part.
-- Adds four private functions; replaces nine bodies, each from its newest definition, with the same signatures, settings
-- and grants; drops public.visited_place_names and makes it again, with the same grants, because it answers more columns.
-- The GM's eye on a section is placeKnowledge.share from here: the log lines of placeKnowledge.eye keep their words and
-- their Undo. In the lists of command names the new one is written and the old one leaves public.logged_commands (an app
-- still open from before logs a plain line, the GM's alone). No table, column, trigger or policy changes; no campaign's row
-- is written and no data deleted.

-- 1. What counts as shown, and what a place may say of itself ---------------------------------------------------------------

-- The visits of a group's number that stand, of an expedition that stands; with a place, its visits there.
create function private.group_visits(campaign uuid, group_no integer, place uuid default null) returns setof public.group_places
language sql stable security definer set search_path = '' as $$
  select v.* from public.group_places v
  join public.expeditions x on x.id = v.expedition_id and not x.undone
  where v.campaign_id = group_visits.campaign and v.group_number = group_visits.group_no and not v.undone
    and (group_visits.place is null or v.place_id = group_visits.place);
$$;
revoke execute on function private.group_visits(uuid, integer, uuid) from public, anon, authenticated;

-- Whether something of this place is shown to this group: it has been there (private.group_visits), and an old piece was
-- shown on one of its visits, or a row of the book's text is shown to it now.
create function private.place_shown(campaign uuid, group_no integer, place uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.group_visits(place_shown.campaign, place_shown.group_no, place_shown.place) v
    where private.visit_shown(v.id)
      or exists (
        select 1 from public.place_row_shows s
        where s.place_id = v.place_id and s.campaign_id = v.campaign_id and s.group_number = v.group_number
          and s.shown and not s.undone and not s.replaced
      )
  );
$$;
revoke execute on function private.place_shown(uuid, integer, uuid) from public, anon, authenticated;

-- The ids of a place's rules the pack marks `encounter: true`, from the whole entry (as encounterRuleIds, placeLevels.ts).
create function private.encounter_marks(entry_data jsonb) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(private.stock_trim(r.value ->> 'id')), '{}'::text[])
  from jsonb_array_elements(case when jsonb_typeof(entry_data -> 'rules') = 'array' then entry_data -> 'rules' else '[]'::jsonb end) r(value)
  where jsonb_typeof(r.value) = 'object' and r.value -> 'encounter' = 'true'::jsonb and jsonb_typeof(r.value -> 'id') = 'string';
$$;
revoke execute on function private.encounter_marks(jsonb) from public, anon, authenticated;

-- A place's number as players may read it: null when it has none, and for a pack's place unless its entry is found and
-- does not keep `key` for the GM (the place's row holds a copy, made on the GM's device from the whole entry).
create function private.place_number(pack uuid, entry_id text, key text) returns text
language sql stable security definer set search_path = '' as $$
  select case when place_number.pack is null or exists (
    select 1 from private.location_now(place_number.pack, place_number.entry_id) e
    left join public.library_entry_secrets h on h.id = e.id
    where not coalesce(h.data ? 'key', false)
  ) then nullif(private.stock_trim(place_number.key), '') end;
$$;
revoke execute on function private.place_number(uuid, text, text) from public, anon, authenticated;

-- builds on: private.shown_place_name from 20261216210000_fix_1302b_more_place_names_plain.sql
-- As there, by private.place_shown, on the group's own visits.
create or replace function private.shown_place_name(campaign uuid, group_no integer, pack uuid, entry_id text, shown_name text) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_link_text(coalesce(
    (select coalesce(nullif(p.players_name, ''), p.name) from public.places p
     cross join lateral private.group_visits(campaign, group_no, p.id) gp
     where p.campaign_id = campaign and p.pack_id = pack and not p.undone
       and (p.pack_entry_id = entry_id
         or ((select e.data -> 'replaces' from public.library_entries e
              where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = shown_place_name.entry_id) ? p.pack_entry_id
           and entry_id = (select n.pack_entry_id from private.location_now(pack, p.pack_entry_id) n)))
       and private.place_shown(campaign, group_no, p.id)
     order by gp.created_at desc limit 1),
    shown_name, ''));
$$;
revoke execute on function private.shown_place_name(uuid, integer, uuid, text, text) from public, anon, authenticated;

-- builds on: private.known_entry_name from 20261216210000_fix_1302b_more_place_names_plain.sql
-- As there, by private.place_shown, and trimming the pack's name as the app does.
create or replace function private.known_entry_name(campaign uuid, group_no integer, pack uuid, entry_id text) returns text
language sql stable security definer set search_path = '' as $$
  select private.plain_link_text(coalesce(
    nullif(private.shown_place_name(campaign, group_no, pack, entry_id, null), ''),
    (select coalesce(nullif(private.stock_trim(left(e.data #>> '{playerView,name}', 200)), ''), e.name)
     from public.library_entries e
     where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = known_entry_name.entry_id
       and exists (
         select 1 from public.places q
         where q.campaign_id = campaign and q.pack_id = pack and not q.undone and q.pack_entry_id is distinct from known_entry_name.entry_id
           and private.place_shown(campaign, group_no, q.id)
           and exists (select 1 from private.place_chain(pack, q.pack_entry_id) c where c.depth > 0 and (c.entry).pack_entry_id = known_entry_name.entry_id)
       )
     limit 1)));
$$;
revoke execute on function private.known_entry_name(uuid, integer, uuid, text) from public, anon, authenticated;

-- builds on: public.place_card_for_players from 20261216210000_fix_1302b_more_place_names_plain.sql
-- As there, but the group's own place comes on arrival, by name and number alone; the rest by private.place_shown.
create or replace function public.place_card_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, kind text, at integer, place_id uuid, key text, name text, line text)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, p.id as place_id, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      coalesce(private.place_number(p.pack_id, p.pack_entry_id, p.pack_key), '') as key,
      private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as name,
      -- Something of it is shown to the group: only then does anything but its name and number come (#1924).
      private.place_shown(campaign, g.number, p.id) as shown
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    join public.places p on p.id = gp.place_id and not p.undone
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
      -- A place of a pack no longer attached to the campaign sends nothing, as knowledge_for_players (local review of the
      -- P4 fixes, 1): since ppf-1 its Area's and Region's names come from the pack's entries.
      and (p.pack_id is null or exists (select 1 from public.campaign_packs cp where cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id))
  ),
  -- Each parent id the campaign's places of these packs stored, once, with the id of the entry it reads as now: its own,
  -- else the one entry whose `replaces` lists it (one nothing replaced, or two claim: as stored).
  parents as (
    select d.pack_id, d.stored,
      coalesce((select n.pack_entry_id from private.location_now(d.pack_id, d.stored) n order by n.id limit 1), d.stored) as now
    from (
      select distinct q.pack_id, q.pack_parent_id as stored
      from public.places q
      where q.campaign_id = campaign and not q.undone and coalesce(q.pack_parent_id, '') <> ''
        and q.pack_id in (select h.pack_id from here h where h.shown and h.pack_id is not null and h.parent <> '')
    ) d
  ),
  trail as (
    select h.group_number, c.depth, private.known_entry_name(campaign, h.group_number, h.pack_id, (c.entry).pack_entry_id) as name
    from here h
    cross join lateral private.place_chain(h.pack_id, h.pack_entry_id) c
    where h.shown and h.pack_id is not null and c.depth > 0
  ),
  known as (
    select h.group_number, q.id as place_id, coalesce(private.place_number(q.pack_id, q.pack_entry_id, q.pack_key), '') as key, private.plain_link_text(coalesce(nullif(q.players_name, ''), q.name)) as name,
      -- The first piece the group was shown there, on any visit of its own, as known_places_campaign
      -- sends its pieces (ppf-4); never a picture, never one not shown.
      (select private.plain_link_text(pc.body)
       from private.group_visits(campaign, h.group_number, q.id) v
       join public.piece_shows s on s.group_place_id = v.id and s.shown and not s.undone
       join public.place_pieces pc on pc.id = s.piece_id and not pc.undone and pc.kind <> 'picture' and private.stock_trim(pc.body) <> ''
       order by s.shown_at, s.id
       limit 1) as line
    from here h
    join parents hp on hp.pack_id = h.pack_id and hp.stored = h.parent
    join public.places q on q.campaign_id = campaign and not q.undone and q.pack_id = h.pack_id
      and q.id <> h.place_id and q.pack_entry_id is distinct from h.pack_entry_id
    join parents qp on qp.pack_id = q.pack_id and qp.stored = q.pack_parent_id and qp.now = hp.now
    where h.shown and h.pack_id is not null and h.parent <> ''
      and private.place_shown(campaign, h.group_number, q.id)
  ),
  -- The shown place's entry and the entries it sits in (#915), each with its type in the new words (lb-18) and its
  -- `playerActions` when that is a list with something in it.
  chain as (
    select h.group_number, h.place_id, c.depth,
      private.place_type(case when jsonb_typeof((c.entry).data -> 'type') = 'string' then btrim((c.entry).data ->> 'type', E' \t\n\r') end, pk.format_version) as type,
      -- As players may read it (review of PR 1056, finding 1; hard rule 5): each entry that is an object, in the pack's
      -- order, holding only its id, name, group, text, source and chance, its words through private.plain_link_marks
      -- (as 20261113200000 does for the card's other words). Null when nothing is left.
      case when jsonb_typeof((c.entry).data -> 'playerActions') = 'array' then
        (select jsonb_agg(private.plain_link_marks(e.kept) order by e.at)
         from (
           select a.at, (select jsonb_object_agg(k.key, k.value) from jsonb_each(a.value) k
                         where k.key in ('id', 'name', 'group', 'text', 'source', 'chance')) as kept
           from jsonb_array_elements((c.entry).data -> 'playerActions') with ordinality a(value, at)
           where jsonb_typeof(a.value) = 'object'
         ) e
         where e.kept is not null)
      end as actions
    from here h
    join public.packs pk on pk.id = h.pack_id
    cross join lateral private.place_chain(h.pack_id, h.pack_entry_id) c
    where h.shown and h.pack_id is not null
  ),
  -- The place's own list, then its Area's (sb-2): the nearest Area above a place that is neither an Area nor a Region.
  activities as (
    select o.group_number, o.place_id, o.actions as own,
      case when o.type not in ('area', 'region') then
        (select a.actions from chain a
         where a.group_number = o.group_number and a.depth > 0 and a.type = 'area'
         order by a.depth limit 1)
      end as area
    from chain o
    where o.depth = 0
  )
  select h.group_number, 'here', 0, h.place_id, h.key, h.name, null::text from here h
  union all
  select t.group_number, 'trail', (row_number() over (partition by t.group_number order by t.depth desc))::integer, null::uuid, null::text, t.name, null::text
  from trail t where t.name is not null
  union all
  select t.group_number, 'area', 0, null::uuid, null::text, t.name, null::text
  from trail t where t.depth = 1 and t.name is not null
  union all
  select k.group_number, 'known', (row_number() over (partition by k.group_number order by length(k.key), k.key, k.name, k.place_id))::integer, k.place_id, k.key, k.name, coalesce(k.line, '')
  from known k
  union all
  select a.group_number, 'activities', 0, a.place_id, null::text, null::text, jsonb_build_object('place', a.own, 'area', a.area)::text
  from activities a where a.own is not null or a.area is not null
  order by 1, 2, 3;
$$;
revoke execute on function public.place_card_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_card_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.knowledge_for_players from 20261216210000_fix_1302b_more_place_names_plain.sql
-- As there, without waiting for something of the place to be shown: sharing a section is showing it. And for every group
-- of the campaign, whichever it was shared with and wherever it is, while a group in play is at a place that holds it. The
-- place it belongs to is named only when the group may know its name; else the group's own place is, for a section its own
-- place holds, and none for one it does not.
create or replace function public.knowledge_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, share_id uuid, place_name text, heading text, body jsonb, shared_clock bigint)
language sql stable security definer set search_path = '' as $$
  with here as (
    select g.number as group_number, p.pack_id, p.pack_entry_id, coalesce(p.pack_parent_id, '') as parent,
      -- The ids its entry and the place it sits in have now.
      coalesce((select n.pack_entry_id from private.location_now(p.pack_id, p.pack_entry_id) n), p.pack_entry_id) as entry_now,
      (select n.pack_entry_id from private.location_now(p.pack_id, p.pack_parent_id) n) as parent_now,
      private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as name
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    -- A group that is nowhere yet (a new one) reads what is open too.
    left join public.places p on p.id = gp.place_id and not p.undone
    where g.campaign_id = campaign
  ),
  -- The campaign's shares, each with the id its entry has now; where one section has a row under an old id and one under
  -- the new, the newest decides, so a section taken back stays closed (ruling 4: the newest wins).
  shares as (
    select distinct on (k.group_number, k.pack_id, k.entry_now, k.section_at) k.*
    from (
      select s.*, coalesce((select n.pack_entry_id from private.location_now(s.pack_id, s.entry_id) n), s.entry_id) as entry_now
      from public.knowledge_shares s
      where s.campaign_id = campaign and not s.undone
    ) k
    order by k.group_number, k.pack_id, k.entry_now, k.section_at, k.updated_at desc, k.id
  ),
  -- Each open section once, whichever group it was shared with.
  sections as (
    select distinct on (o.pack_id, o.entry_now, o.section_at) o.*
    from shares o where o.shared
    order by o.pack_id, o.entry_now, o.section_at, o.updated_at desc, o.id
  ),
  -- The sections each group's place holds: its own, those of the places it sits in, and of the other places of its Area.
  held as (
    select h.group_number, s.id
    from here h
    -- A pack no longer attached to the campaign sends nothing, as place_rules_for_players (review of P4).
    join public.campaign_packs cp on cp.campaign_id = campaign and cp.pack_id = h.pack_id
    join sections s on s.pack_id = h.pack_id
    where private.group_in_play(campaign, h.group_number)
      and (s.entry_now in (select (c.entry).pack_entry_id from private.place_chain(h.pack_id, h.pack_entry_id) c)
        or (h.parent <> '' and exists (
          select 1 from public.library_entries e
          where e.pack_id = s.pack_id and e.kind = 'location' and e.pack_entry_id = s.entry_now and (e.data ->> 'parentId') in (h.parent, h.parent_now)
        )))
  )
  select h.group_number, s.id,
    case when s.pack_id = h.pack_id and s.entry_now = h.entry_now then h.name
      else coalesce(private.known_entry_name(campaign, h.group_number, s.pack_id, s.entry_now),
        case when exists (select 1 from held m where m.id = s.id and m.group_number = h.group_number) then h.name else '' end) end,
    private.plain_link_text(s.heading), private.plain_link_marks(s.body), s.shared_clock
  from here h
  cross join sections s
  where private.group_read_as(campaign, h.group_number, as_player)
    and exists (select 1 from held m where m.id = s.id)
  order by h.group_number, s.shared_clock, s.updated_at, s.id;
$$;
revoke execute on function public.knowledge_for_players(uuid, uuid) from public, anon;
grant execute on function public.knowledge_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.set_knowledge_share from 20261203235000_renamed_place_reads_465.sql
-- As there, with one eye for the campaign: a section open in any group's share is open, and taking it back shuts them all.
-- The group number says whose page the GM was on when a section was first shared; it limits nobody.
create or replace function public.set_knowledge_share(campaign uuid, group_no integer, pack uuid, entry_id text, section_at integer, share boolean)
returns public.knowledge_shares
language plpgsql security invoker set search_path = '' as $$
declare
  entry public.library_entries;
  section jsonb;
  clock_now bigint;
  row_now public.knowledge_shares;
  -- The section's shares, of any group and by any id the place had, newest first; and the one that is open, if any.
  mine uuid[];
  open_id uuid;
begin
  if not private.is_gm(campaign) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  if share is null or group_no is null or section_at is null or section_at < 0 then
    raise exception 'That isn''t a section to share.';
  end if;
  select * into entry from public.library_entries e where e.pack_id = pack and e.kind = 'location' and e.pack_entry_id = set_knowledge_share.entry_id;
  if entry.id is null then
    -- Else the one entry whose `replaces` lists it (two claiming it: neither).
    select * into entry from public.library_entries e
    where e.pack_id = pack and e.kind = 'location'
      and jsonb_typeof(e.data -> 'replaces') = 'array' and (e.data -> 'replaces') ? set_knowledge_share.entry_id
      and not exists (
        select 1 from public.library_entries y
        where y.pack_id = pack and y.kind = 'location' and y.id <> e.id
          and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? set_knowledge_share.entry_id
      );
  end if;
  if entry.id is null or not exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = pack) then
    raise exception 'That place isn''t in an attached pack.';
  end if;
  if not exists (select 1 from public.party_groups g where g.campaign_id = campaign and g.number = group_no) then
    raise exception 'There is no such group.';
  end if;
  section := case when jsonb_typeof(entry.data #> '{gm,sections}') = 'array' then entry.data #> '{gm,sections}' -> section_at end;
  if section is null or jsonb_typeof(section) <> 'object' then
    raise exception 'That section isn''t in that place''s knowledge.';
  end if;
  select c.seconds into clock_now from public.campaign_clocks c where c.campaign_id = campaign;
  select array_agg(s.id order by s.updated_at desc, s.id) into mine from public.knowledge_shares s
  where s.campaign_id = campaign and s.pack_id = pack
    and (s.entry_id = entry.pack_entry_id
      or (jsonb_typeof(entry.data -> 'replaces') = 'array' and (entry.data -> 'replaces') ? s.entry_id
        and not exists (
          select 1 from public.library_entries x
          where x.pack_id = pack and x.kind = 'location' and x.pack_entry_id = s.entry_id
        )
        and not exists (
          select 1 from public.library_entries y
          where y.pack_id = pack and y.kind = 'location' and y.id <> entry.id
            and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
        )))
    and s.section_at = set_knowledge_share.section_at and not s.undone;
  -- Open as the players' read has it: the newest of a group's rows is shared.
  select k.id into open_id
  from (
    select distinct on (s.group_number) s.* from public.knowledge_shares s
    where s.id = any (mine)
    order by s.group_number, s.updated_at desc, s.id
  ) k
  where k.shared
  order by k.updated_at desc, k.id
  limit 1;
  if share and mine is null then
    insert into public.knowledge_shares (campaign_id, group_number, pack_id, entry_id, section_at, heading, body, shared, shared_clock, place_name)
    values (campaign, group_no, pack, entry.pack_entry_id, section_at, left(coalesce(section ->> 'heading', ''), 1000), section -> 'text', true, coalesce(clock_now, 0), left(coalesce(entry.name, ''), 200))
    returning * into row_now;
    return row_now;
  end if;
  if share and open_id is null then
    update public.knowledge_shares s set shared = true, shared_clock = coalesce(clock_now, 0) where s.id = mine[1];
  elsif not share then
    -- Taking it back keeps the copies (the GM's alone while unshared).
    update public.knowledge_shares s set shared = false where s.id = any (mine) and s.shared;
  end if;
  select * into row_now from public.knowledge_shares s where s.id = coalesce(open_id, mine[1]);
  if row_now.id is null then
    return null;
  end if;
  return row_now;
end;
$$;
revoke execute on function public.set_knowledge_share(uuid, integer, uuid, text, integer, boolean) from public, anon;
grant execute on function public.set_knowledge_share(uuid, integer, uuid, text, integer, boolean) to authenticated, service_role;

-- Its command: the GM's line, Simple, its first share a making for Undo, as placeKnowledge.eye (20261121230000).
insert into public.undoable_makings (name) values ('placeKnowledge.share') on conflict do nothing;
insert into public.logged_commands (name, level, gm_only) values ('placeKnowledge.share', 'simple', true);
delete from public.logged_commands where name = 'placeKnowledge.eye';

-- builds on: public.place_rules_for_players from 20261216210000_fix_1302b_more_place_names_plain.sql
-- As there, by private.place_shown, and without the replaced encounter rules.
create or replace function public.place_rules_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, name text, body jsonb, button text)
language sql stable security definer set search_path = '' as $$
  with levels as materialized (
    select g.number as group_number, p.pack_id, coalesce(nullif(p.players_name, ''), p.name) as own_name, c.depth, c.entry, w.marks,
      -- The narrowest level with a marked rule or a check of its own, the GM's part and the GM's own rules counted:
      -- its encounter rules hold, every wider level's are replaced (srp-9; the same rule as levelsAt, placeLevels.ts).
      min(c.depth) filter (where cardinality(w.marks) > 0 or w.has_check) over (partition by g.number) as winner
    from public.party_groups g
    cross join lateral private.current_group_place(g.campaign_id, g.number) gp
    join public.places p on p.id = gp.place_id and not p.undone and p.pack_id is not null
    join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id
    cross join lateral private.place_chain(p.pack_id, p.pack_entry_id) c
    left join public.library_entry_secrets h on h.id = (c.entry).id
    cross join lateral (select (c.entry).data || coalesce(h.data, '{}'::jsonb) as whole) d
    cross join lateral (select private.encounter_marks(d.whole) as marks, coalesce(jsonb_typeof(d.whole -> 'encounterCheck') = 'object', false) as has_check) w
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
      and private.place_shown(campaign, g.number, p.id)
  )
  select l.group_number,
    case when l.depth = 0 then private.plain_link_text(l.own_name)
      else private.shown_place_name(campaign, l.group_number, l.pack_id, (l.entry).pack_entry_id, l.own_name) end,
    private.plain_link_text(r.value ->> 'name'), private.plain_link_marks(r.value -> 'text'), private.plain_link_text(coalesce(r.value ->> 'button', ''))
  from levels l
  -- Only from the part of the entry players may read.
  cross join lateral jsonb_array_elements(case when jsonb_typeof((l.entry).data -> 'rules') = 'array' then (l.entry).data -> 'rules' else '[]'::jsonb end) with ordinality r(value, at)
  where jsonb_typeof(r.value) = 'object'
    and coalesce(r.value ->> 'id', '') <> '' and coalesce(r.value ->> 'name', '') <> ''
    -- A replaced encounter rule is left out whole, and nothing says so.
    and not (l.depth > coalesce(l.winner, l.depth)
      and (coalesce(r.value -> 'encounter' = 'true'::jsonb, false) or private.stock_trim(r.value ->> 'id') = any (l.marks)))
    -- Never a rule the pack keeps for the GM, whatever a switch says (Francis's approved words); else open unless closed.
    and (r.value -> 'gmOnly') is distinct from 'true'::jsonb
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = l.pack_id
         and (s.entry_id = (l.entry).pack_entry_id
           or (jsonb_typeof((l.entry).data -> 'replaces') = 'array' and ((l.entry).data -> 'replaces') ? s.entry_id
             and not exists (
               select 1 from public.library_entries x
               where x.pack_id = s.pack_id and x.kind = 'location' and x.pack_entry_id = s.entry_id
             )
             and not exists (
               select 1 from public.library_entries y
               where y.pack_id = s.pack_id and y.kind = 'location' and y.id <> (l.entry).id
                 and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
             )))
         and s.rule_id = r.value ->> 'id' and s.which = 'eye' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true
    )
  order by l.group_number, l.depth, r.at;
$$;
revoke execute on function public.place_rules_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_rules_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.encounter_check_for_players from 20261216210000_fix_1302b_more_place_names_plain.sql
-- As there, by private.place_shown.
create or replace function public.encounter_check_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, checked jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.pack_id, p.pack_entry_id, private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as shown_name
    from mine
    cross join lateral private.group_visits(campaign, mine.number) gp
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null
    join public.places p on p.id = gp.place_id and not p.undone
    where private.place_shown(campaign, gp.group_number, p.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- The nearest place in its chain with an encounter check decides (07: a child's own check wins).
  deciding as (
    select distinct on (l.group_number) l.group_number, l.pack_id, l.shown_name, c.depth, c.entry,
      (c.entry).data -> 'encounterCheck' as ec
    from last_shown l
    cross join lateral private.place_chain(l.pack_id, l.pack_entry_id) c
    where l.pack_id is not null and jsonb_typeof((c.entry).data -> 'encounterCheck') = 'object'
    order by l.group_number, c.depth
  )
  select d.group_number,
    case when d.depth = 0 then d.shown_name else private.shown_place_name(campaign, d.group_number, d.pack_id, (d.entry).pack_entry_id, d.shown_name) end,
    case when (d.ec -> 'none') = 'true'::jsonb then jsonb_build_object('none', true)
    else jsonb_strip_nulls(jsonb_build_object(
      'when', d.ec -> 'when',
      'every', d.ec -> 'every',
      'chance', d.ec -> 'chance')) end
  from deciding d
  where exists (select 1 from public.campaign_packs cp where cp.campaign_id = campaign and cp.pack_id = d.pack_id)
    -- G-27 (dg-3): a "none" stands in for the setting's check; any other check only when it says it replaces it. A
    -- `none` that isn't `true` is no check at all.
    and ((d.ec -> 'none') = 'true'::jsonb or (not (d.ec ? 'none') and (d.ec -> 'replacesScheduled') = 'true'::jsonb))
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = d.pack_id
         and (s.entry_id = (d.entry).pack_entry_id
           or (jsonb_typeof((d.entry).data -> 'replaces') = 'array' and ((d.entry).data -> 'replaces') ? s.entry_id
             and not exists (
               select 1 from public.library_entries x
               where x.pack_id = s.pack_id and x.kind = 'location' and x.pack_entry_id = s.entry_id
             )
             and not exists (
               select 1 from public.library_entries y
               where y.pack_id = s.pack_id and y.kind = 'location' and y.id <> (d.entry).id
                 and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
             )))
         and s.rule_id = 'encounterCheck' and s.which = 'inForce' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true)
  order by d.group_number;
$$;
revoke execute on function public.encounter_check_for_players(uuid, uuid) from public, anon;
grant execute on function public.encounter_check_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.map_for_players from 20261206234000_perf_723_ticks_and_scene_read.sql
-- As there, by private.place_shown, and with the title told as players read the place.
create or replace function public.map_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, asset_id uuid, title text)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.id as place_id, p.pack_id, p.pack_entry_id, p.map_asset_id
    from mine
    cross join lateral private.group_visits(campaign, mine.number) gp
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null
    join public.places p on p.id = gp.place_id and not p.undone
    where private.place_shown(campaign, gp.group_number, p.id)
    order by gp.group_number, gp.created_at desc, gp.id desc
  ),
  -- Its copy: the one tied to it, else the copy another place of the campaign holds for the same pack map.
  held as (
    select l.group_number, l.place_id, coalesce(
      l.map_asset_id,
      (select q.map_asset_id from public.places q
       where l.pack_id is not null and q.campaign_id = campaign and not q.undone and q.id <> l.place_id
         and q.map_asset_id is not null and q.pack_id = l.pack_id and q.pack_entry_id is not null
         and private.pack_place_map(q.pack_id, q.pack_entry_id) = private.pack_place_map(l.pack_id, l.pack_entry_id)
       order by q.created_at, q.id
       limit 1)
    ) as asset_id
    from last_shown l
  )
  -- The title as players read the place (pn-1, rp-11): one that holds a name they may not read gives way to what they call
  -- the place they are at. Such a name is this place's own where it has a players' name, and that of any other place with
  -- this map that has one too, or that was not shown to the group.
  select c.group_number, a.id, private.plain_link_text(case
    when exists (
      select 1 from public.places p
      where p.campaign_id = campaign and not p.undone and (p.id = c.place_id or p.map_asset_id = a.id)
        and private.stock_trim(p.name) <> '' and strpos(lower(a.name), lower(private.stock_trim(p.name))) > 0
        and (private.stock_trim(coalesce(p.players_name, '')) <> '' or (p.id <> c.place_id and not private.place_shown(campaign, c.group_number, p.id)))
    ) then (select coalesce(nullif(private.stock_trim(o.players_name), ''), o.name) from public.places o where o.id = c.place_id)
    else a.name end)
  from held c
  join public.assets a on a.id = c.asset_id and a.campaign_id = campaign and a.kind = 'map' and a.visibility = 'all'
  order by c.group_number;
$$;
revoke execute on function public.map_for_players(uuid, uuid) from public, anon;
grant execute on function public.map_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.visited_place_names from 20261226021548_m4_1663_region_switches_and_way.sql
-- As there (the places each group has been to, in the order it first came), with more told of each. `at` numbers a
-- group's places within this answer: the places visited first, then those that only hold others; a place above that the
-- group also visited has one number in both. `above` is outermost first, and holds only places whose names the group may
-- know (private.known_entry_name); one it may not know is not told in any way. A typed place, and one of a pack no longer
-- attached, has its name alone.
drop function public.visited_place_names(uuid, uuid);
create function public.visited_place_names(campaign uuid, as_player uuid default null)
returns table (group_number integer, at integer, place_id uuid, place_name text, place_number text, kind text, above jsonb)
language sql stable security definer set search_path = '' as $$
  with visited as materialized (
    select v.group_number, (row_number() over (partition by v.group_number order by v.came, p.id))::integer as at, p.id as place_id,
      private.plain_link_text(coalesce(nullif(p.players_name, ''), p.name)) as place_name, p.pack_id, p.pack_entry_id, p.pack_key, k.format_version
    from (
      select gp.group_number, gp.place_id, min(gp.created_at) as came
      from public.party_groups g
      cross join lateral private.group_visits(visited_place_names.campaign, g.number) gp
      where g.campaign_id = visited_place_names.campaign
        and private.group_read_as(visited_place_names.campaign, g.number, as_player)
      group by gp.group_number, gp.place_id
    ) v
    join public.places p on p.id = v.place_id and not p.undone
    -- The pack, while it is attached.
    left join public.packs k on k.id = p.pack_id
      and exists (select 1 from public.campaign_packs cp where cp.campaign_id = visited_place_names.campaign and cp.pack_id = p.pack_id)
  ),
  -- Each place of a pack with the places it sits in: the part of each entry players may read.
  chains as materialized (
    select v.group_number, v.at, v.place_id, v.pack_id, c.depth, (c.entry).pack_entry_id as entry_id,
      nullif(private.place_type(case when jsonb_typeof((c.entry).data -> 'type') = 'string' then private.stock_trim((c.entry).data ->> 'type') end, v.format_version), '') as kind
    from visited v
    cross join lateral private.place_chain(v.pack_id, v.pack_entry_id) c
    where v.format_version is not null
  ),
  -- The places above whose names the group may know: those above a place shown to it, or shown to it themselves. Named
  -- once each, however many places sit in them.
  shown as materialized (
    select v.group_number, v.at from visited v
    where v.format_version is not null and private.place_shown(visited_place_names.campaign, v.group_number, v.place_id)
  ),
  known as materialized (
    select d.group_number, d.pack_id, d.entry_id, private.known_entry_name(visited_place_names.campaign, d.group_number, d.pack_id, d.entry_id) as name
    from (
      select distinct c.group_number, c.pack_id, c.entry_id from chains c
      join shown s on s.group_number = c.group_number and s.at = c.at
      where exists (select 1 from chains a where a.group_number = c.group_number and a.pack_id = c.pack_id and a.entry_id = c.entry_id and a.depth > 0)
    ) d
  ),
  above as (
    select c.group_number, c.at as holds, c.depth, c.kind, c.pack_id, c.entry_id, k.name
    from chains c
    join known k on k.group_number = c.group_number and k.pack_id = c.pack_id and k.entry_id = c.entry_id and k.name <> ''
    where c.depth > 0
  ),
  -- Each place above, with the number it has as a place visited, if it is one.
  held as (
    select a.group_number, a.pack_id, a.entry_id, min(array[a.holds, -a.depth]) as met,
      (select min(o.at) from chains o where o.group_number = a.group_number and o.pack_id = a.pack_id and o.entry_id = a.entry_id and o.depth = 0) as own_at
    from above a
    group by a.group_number, a.pack_id, a.entry_id
  ),
  numbered as (
    select h.group_number, h.pack_id, h.entry_id, coalesce(h.own_at,
      (select count(*) from visited v where v.group_number = h.group_number)::integer
        + (row_number() over (partition by h.group_number, h.own_at is null order by h.met))::integer) as at
    from held h
  )
  select v.group_number, v.at, v.place_id, v.place_name,
    case when v.format_version is not null then private.place_number(v.pack_id, v.pack_entry_id, v.pack_key) end,
    (select c.kind from chains c where c.group_number = v.group_number and c.at = v.at and c.depth = 0),
    coalesce((
      select jsonb_agg(jsonb_build_object('at', n.at, 'name', a.name, 'kind', a.kind) order by a.depth desc)
      from above a
      join numbered n on n.group_number = a.group_number and n.pack_id = a.pack_id and n.entry_id = a.entry_id
      where a.group_number = v.group_number and a.holds = v.at
    ), '[]'::jsonb)
  from visited v
  order by v.group_number, v.at;
$$;
revoke execute on function public.visited_place_names(uuid, uuid) from public, anon;
grant execute on function public.visited_place_names(uuid, uuid) to authenticated, service_role;

-- builds on: public.scene_for_players from 20261226021548_m4_1663_region_switches_and_way.sql
-- As there, with one part more: the rows of the book's text the GM shows.
create or replace function public.scene_for_players(campaign uuid, as_player uuid default null) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  -- A player naming themselves reads as themselves: nobody named.
  reader uuid := case when as_player = me then null else as_player end;
  my_role text;
begin
  select m.base_role into my_role from public.members m where m.campaign_id = campaign and m.user_id = me;
  -- Refused (⚑ 6): someone outside the campaign; anyone but its GM naming a player; the GM naming someone not in it.
  if my_role is null
    or (reader is not null and (
      my_role <> 'gm'
      or not exists (select 1 from public.members m where m.campaign_id = campaign and m.user_id = reader)
    )) then
    return jsonb_build_object('refused', true);
  end if;
  -- One statement: the tick and every part are read from the same snapshot.
  return jsonb_build_object(
    'role', my_role,
    'as_player', reader,
    'tick', coalesce((select t.tick from public.campaign_ticks t where t.campaign_id = campaign and t.user_id is null), 0),
    'campaign', (
      select jsonb_build_object(
        'mode', c.mode, 'adventure_mode', c.adventure_mode, 'active_night', c.active_night, 'out_day', c.out_day,
        'season_not_now_at', c.season_not_now_at, 'name', c.name, 'sigil_asset_id', c.sigil_asset_id
      )
      from public.campaigns c where c.id = campaign
    ),
    'parts', jsonb_build_object(
      'groups_meeting', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.groups_meeting(campaign) with ordinality r), '[]'::jsonb),
      'scene_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'known_places_campaign', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.known_places_campaign(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_here', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_here(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_town_pieces', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_town_pieces(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_rules_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_rules_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'place_card_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.place_card_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'knowledge_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.knowledge_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'map_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.map_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'campaign_ways_on', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.campaign_ways_on(campaign, reader) with ordinality r), '[]'::jsonb),
      'encounter_check_for_players', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.encounter_check_for_players(campaign, reader) with ordinality r), '[]'::jsonb),
      'group_exploration', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.group_exploration(campaign, reader) with ordinality r), '[]'::jsonb),
      'visited_place_names', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.visited_place_names(campaign, reader) with ordinality r), '[]'::jsonb),
      'scene_place_rows', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.scene_place_rows(campaign, reader) with ordinality r), '[]'::jsonb),
      'revealed_words', coalesce((select jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality) from public.revealed_words(campaign) with ordinality r), '[]'::jsonb)
    ) || case when reader is not null then '{}'::jsonb else jsonb_build_object(
      'scene_time', private.scene_part_time(campaign),
      'reminders', private.scene_part_reminders(campaign),
      'character_lights', private.scene_part_lights(campaign),
      'actor_names', private.scene_part_actor_names(campaign),
      'party_group_members', private.scene_part_group_members(campaign),
      'marchers', private.scene_part_marchers(campaign),
      'character_rests', private.scene_part_rests(campaign),
      'camps', private.scene_part_camps(campaign),
      'camp_entries', private.scene_part_camp_entries(campaign),
      'travel_groups', private.scene_part_travel_groups(campaign),
      'group_lost', private.scene_part_group_lost(campaign),
      'weather_rolls', private.scene_part_weather_rolls(campaign),
      'carrier_loads', private.scene_part_carrier_loads(campaign),
      'character_statuses', private.scene_part_statuses(campaign),
      'hook_sends', private.scene_part_hook_sends(campaign),
      'calls_seen', private.scene_part_calls_seen(campaign)
    ) || jsonb_build_object(
      'messages', private.scene_part_messages(campaign),
      'actors', private.scene_part_actors(campaign),
      'character_play', private.scene_part_character_play(campaign),
      'inventory_lines', private.scene_part_inventory_lines(campaign),
      'stashes', private.scene_part_stashes(campaign),
      'item_truths', private.scene_part_item_truths(campaign),
      'finds_seen', private.scene_part_finds_seen(campaign),
      'members', private.scene_part_members(campaign),
      'purses', private.scene_part_purses(campaign)
    ) || jsonb_build_object(
      'requests', private.scene_part_requests(campaign),
      'marching_orders', private.scene_part_marching_orders(campaign)
    ) || jsonb_build_object(
      'my_characters', private.scene_part_my_characters(campaign),
      'my_member', private.scene_part_my_member(campaign),
      'my_alignments', private.player_tab_part_alignments(campaign),
      'field_definitions', private.player_tab_part_field_definitions(campaign),
      'companies', private.player_tab_part_companies(campaign),
      'party', private.scene_part_party(campaign)
    ) end
  );
end;
$$;
