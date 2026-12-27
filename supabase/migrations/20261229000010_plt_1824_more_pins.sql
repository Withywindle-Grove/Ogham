-- #1824 (spec player-tab, PLT1, migration PM1; ptb-2, ptb-13): a player can pin a skill, a detail and a section of
-- Reference, beside today's spells and abilities.
--
-- character_play.pins takes three more kinds: 'skill' (its code), 'detail' (its category) and 'reference' (its section's
-- pack id, ":" and the section's own key). The list still holds at most 24.
--
-- The key's limit was 80 characters. A pack id is 36, so 43 were left for a section's key, and an entry's id has no limit
-- of its own. It is now 320 bytes, for every kind: 80 characters take 320 bytes at the most, so each key that was allowed
-- still is, and 24 of the longest still fit the column's own limit (10,000 bytes).
--
-- Replaces private.valid_pins (20261115170000), which the column's check calls. The new rule only allows more, so every
-- stored list stays valid and the check stays as it is. No policy, read rule, grant or command name changes.
-- Drops, renames and deletes nothing, and changes no row.
create or replace function private.valid_pins(pins jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(pins) <> 'array' then false
    when jsonb_array_length(pins) > 24 then false
    else not exists (
      select 1 from jsonb_array_elements(pins) e
      where jsonb_typeof(e.value) <> 'object'
        or e.value ->> 'kind' is null
        or e.value ->> 'kind' not in ('spell', 'trait', 'skill', 'detail', 'reference')
        or jsonb_typeof(e.value -> 'key') <> 'string'
        or octet_length(e.value ->> 'key') not between 1 and 320
        or (case when jsonb_typeof(e.value) = 'object' then (e.value - 'kind' - 'key') <> '{}'::jsonb else true end)
    )
  end;
$$;

comment on column public.character_play.pins is 'What the player pinned: [{ kind: spell | trait | skill | detail | reference, key }], at most 24, a key of at most 320 bytes; read like the rest of the row; an entry whose thing is gone is ignored by readers.';
