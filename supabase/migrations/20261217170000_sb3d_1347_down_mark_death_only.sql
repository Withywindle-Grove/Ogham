-- SB-3d (#1347, speed batch; docs/specs/speed-batch.md): the Down mark reads only what it can come from.
-- private.down_at (the setting's Down mark, read by private.is_down_or_dead, which the purses' read rule asks through
-- private.may_read_purse once per other person's purse) built every rules set of the campaign whole, with its choices,
-- to read one number. A real setting's rules sets are large (1.4 MB on a seeded campaign on the test project): about
-- 25 to 45 ms a call, and so most of a player's public.scene_for_players. Francis ruled the cut on 17 Dec 2026
-- ("Yes, make the cut").
-- Now each rules set is cut, before its choices are applied, to its `death` part and its `byOption` with each value cut
-- to its `death` part (a value that is not an object, and a `byOption` that is not an object, are kept whole). The
-- choices merge as before (private.rules_with_choices, unchanged), the sets keep their order, and the last set whose
-- `death.at` is a whole number of at most nine digits gives the mark, as before. The same answer: a deep merge's
-- `death` comes only from the two sides' `death` parts, or from the right side whole when either side is not an object.
-- Replaces one body: same signature, volatility, security settings and grants. Who reads what does not change. No table,
-- column, policy or grant on a table changes; drops, renames and deletes nothing, and writes no stored row.
-- builds on: private.down_at from 20261111160000_dec_6a_purse_data.sql

create or replace function private.down_at(campaign uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select (s.rules -> 'death' ->> 'at')::integer
  from jsonb_array_elements((
    select coalesce(jsonb_agg(private.rules_with_choices(x.data, x.choices) order by x.homebrew, x.priority, x.pack_id desc, x.id), '[]'::jsonb)
    from (
      select
        -- The rules set (its hidden part over it, as private.campaign_rules_sets reads it), cut to the parts the mark
        -- can come from.
        case when jsonb_typeof(w.whole) <> 'object' then w.whole else coalesce((
          select jsonb_object_agg(k.key, case
            when k.key = 'byOption' and jsonb_typeof(k.value) = 'object' then (
              select jsonb_object_agg(o.key, case
                when jsonb_typeof(o.value) = 'object'
                  then coalesce((select jsonb_object_agg(d.key, d.value) from jsonb_each(o.value) d where d.key = 'death'), '{}'::jsonb)
                else o.value
              end)
              from jsonb_each(k.value) o)
            else k.value
          end)
          from jsonb_each(w.whole) k
          where k.key in ('death', 'byOption')
        ), '{}'::jsonb) end as data,
        c.choices, (p.kind = 'homebrew') as homebrew, cp.priority, p.id as pack_id, e.id
      from public.campaign_packs cp
      join private.campaign_choices(campaign) c on c.pack_id = cp.pack_id
      join public.packs p on p.id = cp.pack_id
      join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'rulesSet'
      left join public.library_entry_secrets hidden on hidden.id = e.id
      cross join lateral (select e.data || coalesce(hidden.data, '{}'::jsonb) as whole) w
      where cp.campaign_id = campaign
    ) x
  )) with ordinality as s(rules, place)
  where jsonb_typeof(s.rules -> 'death' -> 'at') = 'number'
    and (s.rules -> 'death' ->> 'at') ~ '^-?\d{1,9}$'
  order by s.place desc
  limit 1;
$$;
revoke execute on function private.down_at(uuid) from public, anon, authenticated;
