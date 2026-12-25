-- Players' links to spells and rules (specs/magic-tab.md, MM3, #2143; after #2103 and #2157; hard rule 5).
--
-- A player's read keeps a pack's link mark, `[[kind:id|label]]`, only when it names something that player may open. Until
-- now that was an item alone. A player's screens now open a spell too, and the rule on a patron's disfavour.
--
-- What it changes, plainly.
--   1. private.links_open_to_players keeps two more kinds. A `spell`: every entry of that id in the campaign's packs is
--      one its players read. A `rule`: it names a reference panel (`gmReference`), and every panel of that id in the
--      campaign's packs is one its players are sent. An item's rule is as before.
--   2. private.line_links_open asks that function when an item line's words name a spell or a rule too, not only an item.
--   3. The seen stamp of each campaign whose packs hold such a mark moves once, so its devices read the setting again and
--      get the links. An item line written before keeps its words as they are.
-- public.campaign_rules is not changed: its list of new links is for what the party comes to know, and no spell or rule
-- waits for that. A pack attached or taken off moves the seen stamp, so every text is sent again.
-- Same names, arguments, answers and grants. No other row is written; nothing is dropped, renamed or deleted.

-- builds on: private.links_open_to_players from 20261226021540_fix_2103_link_marks_for_players.sql
-- builds on: private.line_links_open from 20261226021541_fix_2157_link_marks_on_lines.sql

-- 1. Which marks a player keeps ---------------------------------------------------------------------------------------------

-- Which of these targets (`kind:id`) a player of this campaign may open: the one place that names the kinds. `open_items`
-- is the campaign's private.items_open_in, which the caller has already read.
--   item: the players read the item, a pack in use holds it, and in none of them does it start unidentified (a masked
--   item's row says its face, never what it is).
--   spell: a pack in use holds it, and the players read each one of that id. A part of it that is the GM's stays in
--   library_entry_secrets, whatever links to it.
--   rule: the id of a reference panel, a rules set's or a pack's own, and each one of that id is sent to the players.
-- To add a kind: a `union all` below, with the same test. Every entry of that kind and id in the campaign's packs is one
-- its players read, by its true name; and a player's screen opens it. Then private.line_links_open's pattern.
create or replace function private.links_open_to_players(campaign uuid, targets text[], open_items text[]) returns text[]
language sql stable security definer set search_path = '' as $$
  with named as materialized (
    select distinct u.target, split_part(u.target, ':', 1) as kind, substr(u.target, strpos(u.target, ':') + 1) as entry
    from unnest(targets) u(target)
  ), marked as materialized (
    -- The categories whose items start unidentified, worked out once for all the targets.
    select private.unidentified_categories(campaign) as categories
  ), panels as materialized (
    -- The campaign's reference panels, read once, and only when a mark names a rule.
    select e.pack_entry_id as id, private.panel_open_to_players(e.data) as sent
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'gmReferencePanel'
    where cp.campaign_id = campaign and exists (select 1 from named n where n.kind = 'rule')
    union all
    -- A rules set's panels stand whole in its hidden part when one of them is closed, or its own list hides them all: a
    -- panel is sent when it is open and the part the players read has the list.
    select private.stock_trim(p.value ->> 'id'), private.panel_open_to_players(p.value) and e.data ? 'gmReference'
    from public.campaign_packs cp
    join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
    left join public.library_entry_secrets s on s.id = e.id
    cross join lateral (select coalesce(s.data -> 'gmReference', e.data -> 'gmReference') as list) w
    cross join lateral jsonb_array_elements(case when jsonb_typeof(w.list) = 'array' then w.list else '[]'::jsonb end) p(value)
    where cp.campaign_id = campaign and exists (select 1 from named n where n.kind = 'rule')
  )
  select coalesce(array_agg(o.target), '{}')
  from (
    select n.target
    from named n
    join public.library_entries e on e.kind = 'item' and e.pack_entry_id = n.entry
      and e.pack_id in (select cp.pack_id from public.campaign_packs cp where cp.campaign_id = campaign)
    left join public.library_entry_secrets s on s.id = e.id
    where n.kind = 'item' and n.entry in (select i.item from unnest(open_items) i(item))
    group by n.target
    having bool_and(not private.is_masked(e.data || coalesce(s.data, '{}'::jsonb), (select m.categories from marked m)))
    union all
    select n.target
    from named n
    join public.library_entries e on e.kind = 'spell' and e.pack_entry_id = n.entry
      and e.pack_id in (select cp.pack_id from public.campaign_packs cp where cp.campaign_id = campaign)
    where n.kind = 'spell'
    group by n.target
    having bool_and(private.player_facing_entry(e.kind, e.data))
    union all
    select n.target
    from named n
    join panels p on p.id = n.entry
    where n.kind = 'rule'
    group by n.target
    having bool_and(p.sent)
  ) o;
$$;
revoke execute on function private.links_open_to_players(uuid, text[], text[]) from public, anon, authenticated;

-- 2. An item line's words ---------------------------------------------------------------------------------------------------

-- Which marks in an item line's words stay: those the campaign's players may open now. The one place that decides it.
create or replace function private.line_links_open(campaign uuid, body text) returns text[]
language sql stable security definer set search_path = '' as $$
  -- Only a mark to an item, a spell or a rule can stay, so words with none never read the campaign's entries.
  select case when body ~ '\[\[(item|spell|rule):'
    then private.links_open_to_players(campaign, private.link_targets(body),
      case when body ~ '\[\[item:' then array(select private.items_open_in(campaign)) else '{}' end)
    else '{}' end;
$$;
revoke execute on function private.line_links_open(uuid, text) from public, anon, authenticated;

-- 3. The copies the devices hold ----------------------------------------------------------------------------------------------

-- realtime-ok: one small row for each campaign (a handful), once, pushed outside a session; its devices must get the links (#2143).
select private.bump_seen_revs(array(
  select distinct cp.campaign_id
  from public.campaign_packs cp
  join public.library_entries e on e.pack_id = cp.pack_id
  where e.data::text ~ '\[\[[A-Za-z]+:' and e.data::text ~ '\[\[(spell|rule):'
));
