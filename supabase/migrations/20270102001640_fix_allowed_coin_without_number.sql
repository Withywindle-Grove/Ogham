-- Hard rule 5: the starting coin a player types is theirs and the GM's (Francis, card, 2026-12-31, "Leave the number out").
--   When the GM allows a coin above the dice, the approval wrote "Allowed: Starting coin 190" on the character's row and in
--   a log line for everyone. The app now writes "Allowed: Starting coin". A GM's page opened before that update still sends
--   the number, and a log line stays; so the database takes the number out in the same write.
-- What it changes, plainly. Replaces one function, private.clear_send_back_note (same signature, same trigger): one
-- statement added, the rest as it was. Changes no stored row, drops nothing. Old rows with the number: count them before
-- the push (private notes, count-on-main.sql: allowed_words_name_the_coin, log_lines_that_name_the_coin). 0 on 2026-12-30.
-- The way back: run the function's text of 20261225040000 again.

-- builds on: private.clear_send_back_note from 20261225040000_fix_1591_send_back_note.sql
create or replace function private.clear_send_back_note() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- The words this approval writes begin with "Allowed: " (ALLOWED_PREFIX, src/modules/characters/characterLog.ts) and
  -- are new in this write; a text that was already there is the note, whatever it begins with.
  if new.approval = 'approved' and old.approval <> 'approved' then
    if new.review_note = old.review_note or new.review_note not like 'Allowed: %' then
      new.review_note := '';
    end if;
    -- "Allowed: Croak, Starting coin 190 and Old lantern": everyone reads these words, so the coin's number goes.
    new.review_note := regexp_replace(new.review_note, '(^Allowed: |, | and )Starting coin [0-9]+(?=, | and |$)', '\1Starting coin', 'g');
    new.review_sections := '{}';
  end if;
  return new;
end;
$$;
revoke execute on function private.clear_send_back_note() from public, anon, authenticated;
