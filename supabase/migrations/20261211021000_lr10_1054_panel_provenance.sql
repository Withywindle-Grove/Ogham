-- LR-10 (#1054), fix forward of 20261211020000_lr10_1054_open_panels.sql (already on the TEST project; hard rule 5): an
-- open panel inside a rules set's `gmReference` reaches players without its `provenance`.
--
-- The leak, plainly. A top-level panel's `provenance` goes to its hidden part on import (the pack reader lists it in
-- the panel's gmOnly; 07 F14), but a panel inside a rules set is not an entry of its own: 20261211020000 gave players
-- an open panel whole, `provenance` included, at the top of the rules set and in an override.
--
-- What it changes.
--   private.gm_reference_for_players  replaces the newest (20261211020000_lr10_1054_open_panels.sql): each open panel
--                                  is given without its `provenance`. A panel that carries one then differs from the
--                                  players' copy, so private.hidden_keys keeps the whole `gmReference` in the hidden
--                                  part and private.visible_of and private.overrides_for_players give players the copy
--                                  without it; all three call this function and follow without being replaced.
--                                  Mirrored by gmReferenceForPlayers in src/modules/library/packFile.ts.
--   Existing rules sets            re-filed as 20261211020000 did: only the readable part's `gmReference` and
--                                  `byOption`, from private.visible_of on the whole entry. The hidden part already holds
--                                  the whole of both, so nothing is lost. Their packs' content stamps move.
-- No table, column, grant or read rule changes. Drops, renames or deletes no data; no row is removed.

-- builds on: private.gm_reference_for_players from 20261211020000_lr10_1054_open_panels.sql

-- As in 20261211020000_lr10_1054_open_panels.sql, plus: each open panel without its provenance.
create or replace function private.gm_reference_for_players(panels jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when jsonb_typeof(panels) = 'array' then coalesce((
    select jsonb_agg(p.value - 'provenance' order by p.n)
    from jsonb_array_elements(panels) with ordinality p(value, n)
    where private.panel_open_to_players(p.value)
  ), '[]'::jsonb) end;
$$;

-- Rules sets holding a GM reference, at the top or in an override, whose readable part is not what players may now
-- read (as in 20261211020000_lr10_1054_open_panels.sql).
create temporary table panel_provenance_refile as
select w.id, private.visible_of('rulesSet', w.data) as players
from (
  select e.id, e.data as readable, e.data || coalesce(s.data, '{}'::jsonb) as data
  from public.library_entries e left join public.library_entry_secrets s on s.id = e.id
  where e.kind = 'rulesSet'
) w
where (w.data ? 'gmReference'
    or (jsonb_typeof(w.data -> 'byOption') = 'object'
      and exists (select 1 from jsonb_each(w.data -> 'byOption') o where jsonb_typeof(o.value) = 'object' and o.value ? 'gmReference')))
  and ((w.readable -> 'gmReference') is distinct from (private.visible_of('rulesSet', w.data) -> 'gmReference')
    or (w.readable -> 'byOption') is distinct from (private.visible_of('rulesSet', w.data) -> 'byOption'));

-- The hidden part must hold the whole GM reference and overrides before the readable part loses a provenance: a rules
-- set whose panels were all open kept them only in its readable part.
alter table public.library_entries disable trigger split_hidden_fields;
alter table public.library_entries disable trigger log_change;
alter table public.library_entries disable trigger refuse_when_retired;
alter table public.library_entry_secrets disable trigger log_change;
alter table public.library_entry_secrets disable trigger refuse_when_retired;

insert into public.library_entry_secrets as s (id, pack_id, data)
select e.id, e.pack_id,
  case when w.whole ? 'gmReference' then jsonb_build_object('gmReference', w.whole -> 'gmReference') else '{}'::jsonb end
    || case when w.whole ? 'byOption' then jsonb_build_object('byOption', w.whole -> 'byOption') else '{}'::jsonb end
from panel_provenance_refile r
join public.library_entries e on e.id = r.id
cross join lateral (
  select e.data || coalesce((select x.data from public.library_entry_secrets x where x.id = e.id), '{}'::jsonb) as whole
) w
on conflict (id) do update set data = s.data || excluded.data;

update public.library_entries e
  set data = (e.data - 'gmReference' - 'byOption')
    || case when r.players ? 'gmReference' then jsonb_build_object('gmReference', r.players -> 'gmReference') else '{}'::jsonb end
    || case when r.players ? 'byOption' then jsonb_build_object('byOption', r.players -> 'byOption') else '{}'::jsonb end
  from panel_provenance_refile r
  where e.id = r.id;

-- The hidden part's link to its entry is checked at commit (deferred); run those checks now, or turning the triggers
-- back on is refused ("pending trigger events"; as in 20261207190000_fx2_742_gm_only_list_in_overrides.sql).
set constraints all immediate;

alter table public.library_entry_secrets enable trigger refuse_when_retired;
alter table public.library_entry_secrets enable trigger log_change;
alter table public.library_entries enable trigger refuse_when_retired;
alter table public.library_entries enable trigger log_change;
alter table public.library_entries enable trigger split_hidden_fields;

drop table panel_provenance_refile;
