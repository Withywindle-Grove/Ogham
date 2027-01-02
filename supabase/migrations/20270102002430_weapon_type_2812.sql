-- A magic weapon whose type is picked when it is found (07 `weapon.baseWeapon: { choose: [item ids] }`; ruling mb-1 of
-- docs/design/rulings/m5b-magic-items-base-2026-11-04.md; #2812). The pick is kept where magic armour's is, in
-- inventory_lines.base_armour_id: one of the thing's own choices, picked once by a player, after that only by the GM
-- (private.guard_line_update, unchanged).
-- What it changes, plainly: replaces one trigger function (same name, same trigger), so that it also knows a weapon's
-- choices. Adds no table or column. Drops, renames and deletes no data; changes no existing row, policy or grant.
-- Tests: supabase/tests/weapon-type-2812.test.ts.
-- builds on: private.verify_base_armour from 20261030100000_m5_small_fixes.sql
-- no-canary: a trigger function that answers only whether a pick is one of the line's own choices.

create or replace function private.verify_base_armour() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.base_armour_id is not null
    and (tg_op = 'INSERT' or new.base_armour_id is distinct from old.base_armour_id)
    and not (
      coalesce(
        jsonb_typeof(new.item_data #> '{armour,baseArmour,choose}') = 'array'
          and (new.item_data #> '{armour,baseArmour,choose}') ? new.base_armour_id,
        false)
      or coalesce(
        jsonb_typeof(new.item_data #> '{weapon,baseWeapon,choose}') = 'array'
          and (new.item_data #> '{weapon,baseWeapon,choose}') ? new.base_armour_id,
        false)) then
    raise exception 'That isn''t one of this thing''s bases.';
  end if;
  return new;
end;
$$;
revoke execute on function private.verify_base_armour() from public, anon, authenticated;
