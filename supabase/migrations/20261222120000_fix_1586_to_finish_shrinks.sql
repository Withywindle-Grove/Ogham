-- #1586: once a character is approved, its owner only takes steps off the To finish list of its creation record.
--   The guard let the owner write any short list of step names, and private.guard_spell_book opens while the list holds
--   "spells": the owner could put First spells on the list and then write any spells in the book, which only the GM
--   changes after approval (cr-13). Now every step on the new list must have been on the old one. The order is free, and
--   so is taking the list away. The limits on the list's length and its names stay.
--   An Undo is held to the same rule (as the spell book's is, 20261120110000): the owner's Undo of a finished step is
--   refused once the character is approved; the GM's goes through.
--   Unchanged: the GM, a level confirm and its Undo (private.level_confirm_through), the one-time starting-gear spend,
--   and a character not yet approved, on which guided creation's Decide later adds its steps.
-- What it changes, plainly. Replaces one function (same signature and grants; the trigger guard_creation_record calls it
-- and stays as made). Drops, renames and deletes no data; changes no row and no read rule.

-- builds on: private.guard_creation_record from 20261212030000_lu7b_834_creation_guard.sql
create or replace function private.guard_creation_record() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null or private.is_gm(old.campaign_id) or private.level_confirm_through(old.id) then
    return new;
  end if;
  if old.approval = 'approved' and new.creation is distinct from old.creation
    -- The one-time starting-gear spend (20261028090000).
    and not (
      not (old.creation ? 'spentBase')
      and (new.creation - 'spentBase' - 'moneyCoin') = (old.creation - 'moneyCoin')
      and jsonb_typeof(new.creation -> 'spentBase') = 'number'
      and (new.creation ->> 'spentBase')::numeric >= 0
      and (new.creation ->> 'spentBase')::numeric = trunc((new.creation ->> 'spentBase')::numeric)
      and (not (old.creation ? 'moneyCoin') or new.creation -> 'moneyCoin' is not distinct from old.creation -> 'moneyCoin')
    )
    -- The To finish list alone (M5b step 0): removed, or a short list of short step names, each of them on the old list
    -- (#1586: steps only come off). No old list, or an old value that is no array, holds no step.
    and not (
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
    ) then
    raise exception 'Only the GM can change how an approved character was made.' using errcode = '42501';
  end if;
  return new;
end;
$$;
