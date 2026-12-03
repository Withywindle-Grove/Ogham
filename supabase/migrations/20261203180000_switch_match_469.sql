-- Ticket #469 (spec supplement-import, sitting C, ruling 9): a GM's switch on a place's rule or check, saved under an old
-- id, is matched in the database as the app matches it (src/modules/library/replaces.ts, `replacedBy`).
--
-- What it changes, plainly. A player's reads of a place's rules and check count a GM's switch saved under an id the
-- place had before. Now they refuse an old id that is still one of the pack's own places, and one that two of its places
-- both claim: such a switch counts for neither claim, as private.location_now reads a place's stored id. A switch saved
-- under the place's own id, or under an old id it alone claims, counts as before.
-- Replaces two bodies (public.place_rules_for_players and public.encounter_check_for_players, the two-argument forms; the
-- one-argument forms call them), each from its newest definition. Same signatures, return columns, security settings and
-- grants. No table, column, policy or grant changes; drops, renames and deletes nothing, and writes no stored row.

-- builds on: public.place_rules_for_players from 20261202180000_supplement_315c_renamed_places.sql
-- As there, but for the switch: an old id still one of the pack's places, or that two of them claim, matches nothing.
create or replace function public.place_rules_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, name text, body jsonb, button text)
language sql stable security definer set search_path = '' as $$
  select gp.group_number,
    case when c.depth = 0 then coalesce(nullif(p.players_name, ''), p.name)
      else private.shown_place_name(g.campaign_id, gp.group_number, p.pack_id, (c.entry).pack_entry_id, coalesce(nullif(p.players_name, ''), p.name)) end,
    private.plain_link_text(r.value ->> 'name'), private.plain_link_marks(r.value -> 'text'), private.plain_link_text(coalesce(r.value ->> 'button', ''))
  from public.party_groups g
  cross join lateral private.current_group_place(g.campaign_id, g.number) gp
  join public.places p on p.id = gp.place_id and not p.undone and p.pack_id is not null
  join public.campaign_packs cp on cp.campaign_id = g.campaign_id and cp.pack_id = p.pack_id
  cross join lateral private.place_chain(p.pack_id, p.pack_entry_id) c
  cross join lateral jsonb_array_elements(case when jsonb_typeof((c.entry).data -> 'rules') = 'array' then (c.entry).data -> 'rules' else '[]'::jsonb end) with ordinality r(value, at)
  where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
    and private.visit_shown(gp.id)
    and jsonb_typeof(r.value) = 'object'
    and coalesce(r.value ->> 'id', '') <> '' and coalesce(r.value ->> 'name', '') <> ''
    -- Never a rule the pack keeps for the GM, whatever a switch says (Francis's approved words); else open unless closed.
    and (r.value -> 'gmOnly') is distinct from 'true'::jsonb
    and coalesce(
      (select s.value from public.place_rule_switches s
       where s.campaign_id = g.campaign_id and s.pack_id = p.pack_id
         and (s.entry_id = (c.entry).pack_entry_id
           or (jsonb_typeof((c.entry).data -> 'replaces') = 'array' and ((c.entry).data -> 'replaces') ? s.entry_id
             and not exists (
               select 1 from public.library_entries x
               where x.pack_id = s.pack_id and x.kind = 'location' and x.pack_entry_id = s.entry_id
             )
             and not exists (
               select 1 from public.library_entries y
               where y.pack_id = s.pack_id and y.kind = 'location' and y.id <> (c.entry).id
                 and jsonb_typeof(y.data -> 'replaces') = 'array' and (y.data -> 'replaces') ? s.entry_id
             )))
         and s.rule_id = r.value ->> 'id' and s.which = 'eye' and not s.undone
       order by s.updated_at desc, s.id
       limit 1),
      true
    )
  order by gp.group_number, c.depth, r.at;
$$;
revoke execute on function public.place_rules_for_players(uuid, uuid) from public, anon;
grant execute on function public.place_rules_for_players(uuid, uuid) to authenticated, service_role;

-- builds on: public.encounter_check_for_players from 20261202180000_supplement_315c_renamed_places.sql
-- As there, but for the switch: an old id still one of the pack's places, or that two of them claim, matches nothing.
create or replace function public.encounter_check_for_players(campaign uuid, as_player uuid)
returns table (group_number integer, place_name text, checked jsonb)
language sql stable security definer set search_path = '' as $$
  with mine as (
    select g.number from public.party_groups g
    where g.campaign_id = campaign and private.group_read_as(campaign, g.number, as_player)
  ),
  -- Each group's last place shown to it, in the expedition under way (mc-39b).
  last_shown as (
    select distinct on (gp.group_number) gp.group_number, p.pack_id, p.pack_entry_id, coalesce(nullif(p.players_name, ''), p.name) as shown_name
    from public.group_places gp
    join mine on mine.number = gp.group_number
    join public.expeditions x on x.id = gp.expedition_id and x.ended_at is null and not x.undone
    join public.places p on p.id = gp.place_id and not p.undone
    where gp.campaign_id = campaign and not gp.undone and private.visit_shown(gp.id)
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
