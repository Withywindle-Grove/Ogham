-- A wrongly written link keeps less of its id (follow-up to #2505; hard rule 5). Only the last pass of
-- private.plain_link_text changes: two forms of a broken link, each with a bar straight after the id, lose their id
-- too. A well written link and a style mark read as before. Same name, arguments and grants. Writes no row; drops,
-- renames and deletes nothing.
-- builds on: private.plain_link_text from 20270102000580_text_2505_setting_keeps_marks.sql

create or replace function private.plain_link_text(body text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  found text[];
  target text;
  label text;
  words text;
  done text := body;
  n integer := 0;
  turns integer := 0;
  before text;
  start text;
  pack text;
  sets text;
  id text;
begin
  if done is null then
    return null;
  end if;
  loop
    -- As linkMarks.ts: `[[`, the kind's letters, `:`, a target with no `[`, `]` or `|`, then an optional `|label` with no `]`.
    found := regexp_match(done, '\[\[([A-Za-z]+):([^][|]+)(\|([^]]*))?\]\]');
    exit when found is null or n >= 200;
    target := found[2];
    label := btrim(coalesce(found[4], ''), E' \t\r\n');
    if found[1] = 'mark' then
      words := coalesce(found[4], '');
    elsif label <> '' then
      words := label;
    else
      if position(':' in target) > 0 then
        target := substr(target, position(':' in target) + 1);
      end if;
      -- btrim-ok: it shapes a mark's words, not who sees them (as in 20270102000580_text_2505_setting_keeps_marks.sql)
      words := btrim(regexp_replace(btrim(target), '[-_]+', ' ', 'g')); -- btrim-ok: trims the words just made, not who sees them
    end if;
    done := replace(done, '[[' || found[1] || ':' || found[2] || coalesce(found[3], '') || ']]', words);
    n := n + 1;
  end loop;
  -- Anything still shaped like the start of a mark goes, with its target (to its `|`, or a pack's name and a word) and the
  -- word after it, up to `]]`. The last start first, so no other start is ever inside the piece. Again until none is left:
  -- what stood round a piece can meet and make another. After 200 the rest of the text goes. The signs 1, 2, 6 and 7 are a
  -- link's that stays (private.player_link_text, private.player_marked_text): a piece ends there.
  -- A link with a closing bracket or a bar after its id can hide the id from the last pass below, which would then take
  -- only the start of the link. Two such forms go first, both only with a bar straight after the id, so the piece is a
  -- link's target and not a word of the text: (a) a link that stays (the signs 1, 2, 6 and 7) stands between the start and
  -- the id; (b) a stray `]` follows a pack's name, before the id. A pack's name is one word here, as in the last pass. In
  -- every other broken form the id may stay (Francis, 30 Dec 2026: keep the words).
  start := '^(.*)\[\[[A-Za-z]+:(?:[[:space:]]|\](?!\]))*';
  pack := '(?:[^][|:[:space:]\u0001-\u0007]*[[:space:]]*:(?:[[:space:]]|\](?!\]))*)';
  sets := '((?:(?:\u0001[^\u0002]*\u0002|\u0006[0-9]+\u0007)[[:space:]]*)+)';
  id := '[^][|:[:space:]\u0001-\u0007]+';
  while done ~ '\[\[[A-Za-z]+:' loop
    turns := turns + 1;
    if turns > 200 then
      return regexp_replace(done, '\[\[[A-Za-z]+:.*$', '');
    end if;
    before := done;
    done := regexp_replace(done, start || pack || '?' || sets || pack || '?' || id || '(?=\|)', '\1\2');
    if done = before then
      done := regexp_replace(done, start || pack ||'?(?:[^][|:[:space:]\u0001-\u0007]*[[:space:]]*:[[:space:]]*\](?!\]))(?:[[:space:]]|\](?!\]))*' || id || '(?=\|)', '\1');
    end if;
    if done = before then
      done := regexp_replace(done, '^(.*)\[\[[A-Za-z]+:(?:[[:space:]]|\](?!\]))*(?:[^][|\n\u0001\u0002\u0006\u0007]*\||[^][|:[:space:]\u0001\u0002\u0006\u0007]*[[:space:]]*:)?[[:space:]]*[^][:space:]\u0001\u0002\u0006\u0007]*(?:\]\])?', '\1');
    end if;
  end loop;
  return done;
end;
$$;
-- No revoke here: a signed-in GM's tell runs it (granted in 20261226021541_fix_2157_link_marks_on_lines.sql), and the
-- replace keeps that grant.
