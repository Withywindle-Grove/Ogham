-- Perf P3e (#739; spec docs/specs/performance-store.md, The store (the border; pa-9's outside list) and What counts;
-- rulings pa-5, pa-6, pa-9; hard rule 5): the log's names in one read. The log (src/core/events.ts, loadLogNames)
-- named its people, characters, items, places and the rest with 21 reads, one per table, at every load of every log
-- (the Scene's "Recently" lines included). This adds one read function that sends what those 21 reads sent, so a log
-- load names its lines with one request.
--   * public.log_names(campaign): one JSON object, one key per read, each its read exactly as loadLogNames made it (the
--     same table, columns and filters; the gone item lines oldest first, as the page-at-a-time read gave them) under the
--     reader's own rights (security invoker): every table's read rules decide what the reader gets, as they did for
--     each read on its own, so a name the reader may not read never reaches them. The party's moves are
--     public.party_moves, called as it is (one copy of its rules).
--   * The log stays outside the campaign store (pa-9): this is the log's own read, not a part of scene_for_players.
-- Adds one function. No table, column, policy or grant on a table changes; drops, renames and deletes nothing, and
-- writes no stored row.

create function public.log_names(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    -- The people (and who is the GM), each with the name on their profile when the reader may read it.
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'base_role', m.base_role,
        'profiles', case when p.id is null then null else jsonb_build_object('display_name', p.display_name) end
      )), '[]'::jsonb)
      from public.members m left join public.profiles p on p.id = m.user_id
      where m.campaign_id = campaign),
    'actors', (
      select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name)), '[]'::jsonb)
      from public.actors a where a.campaign_id = campaign),
    'companies', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name)), '[]'::jsonb)
      from public.companies c where c.campaign_id = campaign),
    'field_definitions', (
      select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'label', f.label)), '[]'::jsonb)
      from public.field_definitions f where f.campaign_id = campaign),
    'campaign_packs', (
      select coalesce(jsonb_agg(jsonb_build_object('id', cp.id, 'pack_name', cp.pack_name)), '[]'::jsonb)
      from public.campaign_packs cp where cp.campaign_id = campaign),
    'inventory_lines', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', i.id, 'name', i.name, 'category', i.category, 'item_data', i.item_data, 'stack', i.stack, 'qty', i.qty,
        'actor_id', i.actor_id, 'location_id', i.location_id, 'container_line_id', i.container_line_id
      )), '[]'::jsonb)
      from public.inventory_lines i where i.campaign_id = campaign),
    'locations', (
      select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'kind', l.kind)), '[]'::jsonb)
      from public.locations l where l.campaign_id = campaign),
    'character_lights', (
      select coalesce(jsonb_agg(jsonb_build_object('id', cl.id, 'actor_id', cl.actor_id, 'name', cl.name)), '[]'::jsonb)
      from public.character_lights cl where cl.campaign_id = campaign),
    'character_statuses', (
      select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'actor_id', s.actor_id, 'name', s.name, 'levels', s.levels, 'level', s.level)), '[]'::jsonb)
      from public.character_statuses s where s.campaign_id = campaign),
    'character_rests', (
      select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'actor_id', r.actor_id)), '[]'::jsonb)
      from public.character_rests r where r.campaign_id = campaign),
    'places', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pl.id, 'name', pl.name)), '[]'::jsonb)
      from public.places pl where pl.campaign_id = campaign),
    'group_places', (
      select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'place_id', g.place_id)), '[]'::jsonb)
      from public.group_places g where g.campaign_id = campaign),
    'gm_messages', (
      select coalesce(jsonb_agg(jsonb_build_object('id', gm.id, 'body', gm.body)), '[]'::jsonb)
      from public.gm_messages gm where gm.campaign_id = campaign),
    'place_pieces', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pp.id, 'body', pp.body)), '[]'::jsonb)
      from public.place_pieces pp where pp.campaign_id = campaign),
    'piece_shows', (
      select coalesce(jsonb_agg(jsonb_build_object('id', sh.id, 'piece_id', sh.piece_id, 'group_number', sh.group_number)), '[]'::jsonb)
      from public.piece_shows sh where sh.campaign_id = campaign),
    -- The expeditions that ended in a safe place.
    'safe_ends', (
      select coalesce(jsonb_agg(jsonb_build_object('id', x.id)), '[]'::jsonb)
      from public.expeditions x where x.campaign_id = campaign and x.ended_safe = true),
    'sheet_changes', (
      select coalesce(jsonb_agg(jsonb_build_object('id', sc.id, 'actor_id', sc.actor_id, 'label', sc.label, 'to_value', sc.to_value)), '[]'::jsonb)
      from public.sheet_changes sc where sc.campaign_id = campaign),
    -- Only the purses the reader may read (the read rule decides), so a line names whose it is.
    'purses', (
      select coalesce(jsonb_agg(jsonb_build_object('id', pu.id, 'actor_id', pu.actor_id)), '[]'::jsonb)
      from public.purses pu where pu.campaign_id = campaign),
    'party_moves', (
      select coalesce(jsonb_agg(jsonb_build_object('clock_event_id', pm.clock_event_id, 'turns', pm.turns, 'to_name', pm.to_name, 'from_name', pm.from_name)), '[]'::jsonb)
      from public.party_moves(campaign) pm),
    -- The log's copies of item lines that are gone (used up, dropped, given out of the party), oldest first, so a later
    -- copy wins; under the log's own rules, so a reader gets only copies already in their log. All of them: one
    -- answer is not held to the 1,000 rows a table read sends.
    'gone_lines', (
      select coalesce(jsonb_agg(jsonb_build_object('target_id', e.target_id, 'before', e.before, 'seq', e.seq) order by e.seq), '[]'::jsonb)
      from public.events e
      where e.campaign_id = campaign and e.target_table = 'inventory_lines' and e.after is null),
    -- The expeditions' changes the reader may see, for which were undone.
    'expedition_events', (
      select coalesce(jsonb_agg(jsonb_build_object('reverts_event_id', e.reverts_event_id)), '[]'::jsonb)
      from public.events e
      where e.campaign_id = campaign and e.target_table = 'expeditions')
  );
$$;

-- Anyone signed in may call it: it reads under their own rights. Anon never.
revoke execute on function public.log_names(uuid) from public, anon;
grant execute on function public.log_names(uuid) to authenticated, service_role;
