-- The encounter check players read is the one in force, or none (#1970; docs/specs/scene-build.md, SB8; hard rule 5; the
-- review of #1924, finding 5).
--
-- Before: public.encounter_check_for_players looked for the nearest check in the part of each place players may read. A
-- room whose check the pack keeps for the GM was passed over, and the open check of the place around it was sent as the
-- one in force. Now the whole entry decides which place's check is in force, as the GM's own reader does (ownCheckOf,
-- placeRules.ts): the nearest check, whatever encounter rules stand nearer. When that check is kept for the GM, nothing
-- is sent, and nothing says so.
--
-- Replaces one body, with the same signature, settings and grants. No table, column, trigger or policy changes; writes no
-- row and deletes no data.

-- builds on: public.encounter_check_for_players from 20261226021558_reads_1924_new_eyes.sql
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
