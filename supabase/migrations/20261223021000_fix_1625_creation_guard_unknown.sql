-- #1625: once a character is approved, its owner's one change to the starting money of its creation record is the one-time
-- starting-gear spend.
--   The guard's test for that spend asked the type of a key the new record may lack: with no spend in it the answer was
--   unknown, not no, and an unknown refuses nothing. So the owner could add a starting coin to a record that held none,
--   without the spend. Now each of the guard's two exceptions answers yes or no: unknown counts as no.
--   The To finish exception is wrapped the same way. By reading it is never unknown (the column is not null, and it asks
--   the type only of a key that is there), so nothing changes in it.
--   Unchanged: the GM, a level confirm and its Undo, the spend itself, the To finish list, a character not yet approved.
-- What it changes, plainly. Replaces one function (same signature and grants; the trigger guard_creation_record calls it
-- and stays as made). Drops, renames and deletes no data; changes no row and no read rule.

-- builds on: private.guard_creation_record from 20261222120000_fix_1586_to_finish_shrinks.sql
create or replace function private.guard_creation_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_gm(old.campaign_id) or private.level_confirm_through(old.id) then
    return new;
  end if;
  if old.approval = 'approved' and new.creation is distinct from old.creation
    -- The one-time starting-gear spend (20261028090000). Unknown is no (#1625): a record with no spend is not a spend.
    and not coalesce((
      not (old.creation ? 'spentBase')
      and (new.creation - 'spentBase' - 'moneyCoin') = (old.creation - 'moneyCoin')
      and jsonb_typeof(new.creation -> 'spentBase') = 'number'
      and (new.creation ->> 'spentBase')::numeric >= 0
      and (new.creation ->> 'spentBase')::numeric = trunc((new.creation ->> 'spentBase')::numeric)
      and (not (old.creation ? 'moneyCoin') or new.creation -> 'moneyCoin' is not distinct from old.creation -> 'moneyCoin')
    ), false)
    -- The To finish list alone (M5b step 0): removed, or a short list of short step names, each of them on the old list
    -- (#1586: steps only come off). No old list, or an old value that is no array, holds no step.
    and not coalesce((
      (new.creation - 'toFinish') = (old.creation - 'toFinish')
      and (
        not (new.creation ? 'toFinish')
        or (
          jsonb_typeof(new.creation -> 'toFinish') = 'array'
          and jsonb_array_length(new.creation -> 'toFinish') <= 12
          and coalesce(old.creation -> 'toFinish', '[]'::jsonb) @> (new.creation -> 'toFinish')
          and not exists (
            select 1 from jsonb_array_elements(new.creation -> 'toFinish') as step
            where jsonb_typeof(step) <> 'string' or length(step #>> '{}') > 40
          )
        )
      )
    ), false) then
    raise exception 'Only the GM can change how an approved character was made.' using errcode = '42501';
  end if;
  return new;
end;
$$;
