-- A rule or a check the GM closed at a place stays closed after a pack's Update gives the place a new id (#2064;
-- docs/specs/scene-build.md, SB8; hard rule 5; the review of #2053).
--
-- Before: the players' two reads looked for a switch kept under an old id in the part of the entry players may read, as it
-- is written there. The GM's device reads the old ids from the whole entry and without the blanks around them
-- (src/modules/library/replaces.ts). So where the pack keeps the old ids for the GM, or writes blanks around one, the GM
-- saw the rule closed and players read it. Now both reads take the old ids as the GM's device does.
--
-- They also still find a switch wherever private.location_now finds the place by that id. It reads an old id only as it is
-- written in the part players may read, so of two places that claim one it gives players the one that claims it so, where
-- the GM's device finds neither. A switch refused there would open a closed rule the GM's device no longer shows. It is not
-- changed here: other reads fall back to the stored id or to the pack's name where it answers nothing, and must be made
-- safe first. Until then a party whose place is kept under an old id with blanks, or one kept for the GM, reads no rule and
-- no check there, though the GM's device shows them: less than it could, never more.
--
-- Adds one function and replaces two bodies, with the same signatures, settings and grants. No table, column, trigger or
-- policy changes; writes no row and deletes no data.

-- Whether a switch kept under this id is a switch of this place: its own id, else an old id the place claims, by the whole
-- entry and trimmed. The old id must be no place of the pack now, and either no other place claims it (read the same way)
-- or players find this place by it (private.location_now). The cheap tests stand first, and its cost is said high, so a
-- read asks it last: the last tests read every place of the pack.
create function private.switch_names_place(stored text, entry public.library_entries) returns boolean
language sql stable security definer cost 10000 set search_path = '' as $$
  select stored = entry.pack_entry_id
    or (
      not exists (
        select 1 from public.library_entries e
        where e.pack_id = entry.pack_id and e.kind = 'location' and e.pack_entry_id = stored
      )
      and stored = any (private.replaces_of(jsonb_build_object('replaces',
        coalesce((select h.data -> 'replaces' from public.library_entry_secrets h where h.id = entry.id), entry.data -> 'replaces'))))
      and (
        not exists (
          select 1 from public.library_entries e
          left join public.library_entry_secrets h on h.id = e.id
          where e.pack_id = entry.pack_id and e.kind = 'location' and e.id <> entry.id
            and stored = any (private.replaces_of(jsonb_build_object('replaces', coalesce(h.data -> 'replaces', e.data -> 'replaces'))))
        )
        or exists (select 1 from private.location_now(entry.pack_id, stored) n where n.id = entry.id)
      )
    );
$$;
revoke execute on function private.switch_names_place(text, public.library_entries) from public, anon, authenticated;

-- builds on: public.place_rules_for_players from 20261226021620_fix_2053_one_undo_and_blanks.sql
-- As there, but the GM's switch is found by private.switch_names_place.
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
    and coalesce(private.stock_trim(r.value ->> 'id'), '') <> '' and coalesce(r.value ->> 'name', '') <> ''
    -- A replaced encounter rule is left out whole, and nothing says so.
    and not (l.depth > coalesce(l.winner, l.depth)
      and (coalesce(r.value -> 'encounter' = 'true'::jsonb, false) or private.stock_trim(r.value ->> 'id') = any (l.marks)))
    -- Never a rule the pack keeps for the GM, whatever a switch says (Francis's approved words); else open unless closed.
    and (r.value -> 'gmOnly') is distinct from 'true'::jsonb
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = l.pack_id
         and private.switch_names_place(s.entry_id, l.entry)
         and s.rule_id = private.stock_trim(r.value ->> 'id') and s.which = 'eye' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true
    )
  order by l.group_number, l.depth, r.at;
$$;
revoke execute on function public.place_rules_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_rules_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.encounter_check_for_players from 20261226021615_reads_1970_players_check.sql
-- As there, but the GM's switch is found by private.switch_names_place.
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
  -- The nearest place in its chain with an encounter check decides (07: a child's own check wins), the GM's part counted.
  -- `ec` is the check as players may read it: null when the pack keeps it for the GM.
  deciding as (
    select distinct on (l.group_number) l.group_number, l.pack_id, l.shown_name, c.depth, c.entry,
      (c.entry).data -> 'encounterCheck' as ec
    from last_shown l
    cross join lateral private.place_chain(l.pack_id, l.pack_entry_id) c
    left join public.library_entry_secrets h on h.id = (c.entry).id
    where l.pack_id is not null and jsonb_typeof(((c.entry).data || coalesce(h.data, '{}'::jsonb)) -> 'encounterCheck') = 'object'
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
    and jsonb_typeof(d.ec) = 'object'
    -- G-27 (dg-3): a "none" stands in for the setting's check; any other check only when it says it replaces it. A
    -- `none` that isn't `true` is no check at all.
    and ((d.ec -> 'none') = 'true'::jsonb or (not (d.ec ? 'none') and (d.ec -> 'replacesScheduled') = 'true'::jsonb))
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = campaign and s.pack_id = d.pack_id
         and private.switch_names_place(s.entry_id, d.entry)
         and s.rule_id = 'encounterCheck' and s.which = 'inForce' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true)
  order by d.group_number;
$$;
revoke execute on function public.encounter_check_for_players(uuid, uuid) from public, anon;
grant execute on function public.encounter_check_for_players(uuid, uuid) to authenticated, service_role;
