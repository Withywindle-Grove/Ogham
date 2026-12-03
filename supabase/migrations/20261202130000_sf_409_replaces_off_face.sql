-- Spec setting-format A-D12a (#409; ruling lb-28, review finding 1 on PR #385, Francis "A" 2026-12-02; hard rule 5):
-- while an item is hidden (unidentified or cursed, not yet revealed) a player's copy of it carries no `replaces`.
--
-- What it changes, plainly.
--   Replaces private.item_face_data: the face of an item that starts unidentified or cursed (the line's copy, and a
--     player's read of the library entry through public.campaign_library) also leaves out `replaces`, the old ids the
--     entry lists (lb-10). An old id can name the item's truth ("ring-of-the-reedwife" for "ring-07"), so it never
--     reaches a player's device. Everything else on the face is as before. The GM's and the pack owner's reads, and a
--     plain item's copy, keep `replaces`.
--   One bump of the seen stamp of every campaign using a pack with an item that lists `replaces`, so a device holding
--     an old copy of such an entry's face fetches it again.
-- No table, column, grant, read rule or stored row changes: lines already made keep the copy they carry (a hidden
-- item's line made before this from an entry with `replaces` keeps it). Drops, renames or deletes no data.

-- builds on: private.item_face_data from 20261128120000_dec5_d_face_unit.sql
-- As in 20261128120000_dec5_d_face_unit.sql, plus `replaces` among the keys left out.
create or replace function private.item_face_data(whole jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select f.d
    || case when jsonb_typeof(f.d -> 'weapon') = 'object'
         then jsonb_build_object('weapon', (f.d -> 'weapon') - 'magicBonus' - 'bonusVs') else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'armour') = 'object'
         then jsonb_build_object('armour', (f.d -> 'armour') - 'magicBonus' - 'bonusVs') else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'fields') = 'object'
         then jsonb_build_object('fields', (f.d -> 'fields') - private.hidden_labels(whole)
           - array(select ff.label from private.fact_fields(whole) ff)) else '{}'::jsonb end
    || case when jsonb_typeof(f.d -> 'charges') = 'object'
         then jsonb_build_object('charges', (f.d -> 'charges') - 'unit' - 'units') else '{}'::jsonb end
  from (
    select private.visible_part(coalesce(whole, '{}'::jsonb))
      - array['name', 'bonus', 'cursed', 'properties', 'description', 'source', 'notes', 'appearsAs', 'noticed',
              'unitName', 'pluralName', 'replaces'] as d
  ) f;
$$;
revoke execute on function private.item_face_data(jsonb) from public, anon;
grant execute on function private.item_face_data(jsonb) to authenticated, service_role;

-- Devices that stored the face of an entry listing `replaces` read it again, without the old ids.
select private.bump_seen_revs(array(
  select distinct cp.campaign_id
  from public.campaign_packs cp
  join public.library_entries e on e.pack_id = cp.pack_id and e.kind = 'item'
  where e.data ? 'replaces'
));
