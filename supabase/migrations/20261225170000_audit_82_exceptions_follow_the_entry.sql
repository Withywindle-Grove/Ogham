-- The GM's exceptions a player reads (public.campaign_exceptions; ruled 2026-10-29, A4: only those for entries the player
-- can read, so the player's device picks the same winning copy; hard rule 5) follow the entry itself, not its kind alone.
--
-- What it changes, plainly. A player's row holds a key only when the pack of that row has the entry and a player may read
-- it: private.player_facing_entry on the entry's data (a condition with a secret part and a patch that is the GM's are
-- not a player's), an item open in this campaign as before, and a patch only as private.patch_open_in has it. The name
-- beside the key is the entry's name as players read it, never the words stored with the exception; for an item that
-- starts unidentified in the campaign it is empty. The device needs the key alone: the app's stack (resolveStack) asks
-- whether it is there and never reads the name.
-- The GM's read does not change, nor what is stored.
--
-- Same signature, security settings and grants. One bump of the seen stamp of each campaign with an exception, so a
-- device that keeps the old answer reads again. Drops, renames and deletes no data.
-- builds on: public.campaign_exceptions from 20261111190000_dec_hd2_ways_on_read.sql

create or replace function public.campaign_exceptions(campaign uuid) returns table (id uuid, overrides jsonb)
language sql stable security definer set search_path = '' as $$
  -- The campaign's marked categories, worked out once for all the keys (and not at all for the GM).
  with marked as materialized (select private.unidentified_categories(campaign) as ids)
  select s.id,
    case
      when private.is_gm(campaign) then s.overrides
      else coalesce((
        select jsonb_object_agg(o.key, case when shown.masked then '' else e.name end)
        from jsonb_each(s.overrides) o
        cross join lateral (select split_part(o.key, ':', 1) as kind, substring(o.key from strpos(o.key, ':') + 1) as entry) k
        join public.library_entries e on e.pack_id = cp.pack_id and e.kind = k.kind and e.pack_entry_id = k.entry
        cross join lateral (
          select e.kind = 'item' and private.is_masked(private.entry_whole(e.id), (select ids from marked)) as masked
        ) shown
        where private.player_facing_entry(e.kind, e.data)
          and case e.kind
            when 'item' then private.item_open_in(campaign, e.pack_entry_id)
            when 'patch' then private.patch_open_in(campaign, e.pack_id, e.data)
            else true
          end
      ), '{}'::jsonb)
    end
  from public.campaign_pack_secrets s
  join public.campaign_packs cp on cp.id = s.id
  where s.campaign_id = campaign and private.is_member(campaign);
$$;
revoke execute on function public.campaign_exceptions(uuid) from public, anon;
grant execute on function public.campaign_exceptions(uuid) to authenticated, service_role;

-- realtime-ok: only the campaigns whose GM made an exception, once.
select private.bump_seen_revs(array(
  select distinct s.campaign_id from public.campaign_pack_secrets s where s.overrides <> '{}'::jsonb
));
