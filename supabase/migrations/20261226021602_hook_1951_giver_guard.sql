-- A sent hook never tells players of a giver the pack keeps for the GM (#1951; hard rule 5; docs/07-content-packs.md, 7a).
-- Data and logic only: no screen.
--
-- Since #1906 the importer marks such a giver on the hook's own entry. A hook entry without that mark (a pack imported
-- before #1906, or one put back by Undo of a pack update) still let two givers through. The trigger now looks at the
-- person's entry itself:
--   * a person whose `gmOnly` is there and is neither a list nor `false` (true, null, a word, a number, a map): no giver
--     is kept. The split of hidden fields acts on a list alone, so such a mark stays in the entry's readable part;
--   * a hook that names a person the pack has no entry of (the importer refused them): no role is kept, as nothing says
--     whether the pack hid it.
--
-- What it can't know: in a pack imported before #1906 and not updated since, three secrets left no trace here, and a send
-- still copies them: the name the pack hides of a person the importer refused; a giver whom the hook's own `gmOnly` names
-- (that importer dropped the mark); and a person whose mark is no list and who has a `provenance` (it swapped the mark
-- for the list ["provenance"]). An Update of the pack brings the importer's mark, so each pack in use gets one before
-- players use the new Scene (a go-live step on #1951).
--
-- Replaces one function's body, private.keep_send_giver; its trigger on hook_sends and its grants stay. Drops, renames and
-- deletes nothing; no stored row changes: a send made before keeps the giver it has.
-- builds on: private.keep_send_giver from 20261226021547_hook_1728_giver_and_end.sql

-- The giver at the moment of the send. It never stops a send: a giver that is missing, has no name in words, or whose
-- name is over 200 characters keeps none, and a role that isn't words or is over 200 characters keeps no role. Read from
-- the entries' readable part: what a pack marks as the GM's (`gmOnly`), on the hook or on the person who gives it, is
-- in library_entry_secrets and is not copied.
create or replace function private.keep_send_giver() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  hook jsonb;
  person jsonb;
  hidden jsonb;
  unknown_person boolean;
  named text;
  part text := '';
begin
  select e.data into hook from public.library_entries e
  where e.pack_id = new.pack_id and e.kind = 'adventureHook' and e.pack_entry_id = new.hook_key;
  if jsonb_typeof(hook -> 'giver' -> 'name') is distinct from 'string' then
    return null;
  end if;
  select p.data, x.data into person, hidden
  from public.library_entries p left join public.library_entry_secrets x on x.id = p.id
  where p.pack_id = new.pack_id and p.kind = 'npc' and p.pack_entry_id = hook ->> 'giverNpcId';
  unknown_person := not found and hook ->> 'giverNpcId' is not null;
  -- The whole person is the GM's. A JSON null is a mark too; no `gmOnly` at all is none.
  if person ? 'gmOnly' and jsonb_typeof(person -> 'gmOnly') <> 'array' and person -> 'gmOnly' <> 'false'::jsonb then
    return null;
  end if;
  named := private.stock_trim(private.plain_link_text(hook -> 'giver' ->> 'name'));
  if length(named) not between 1 and 200 or coalesce(hidden ? 'name', false) then
    return null;
  end if;
  if jsonb_typeof(hook -> 'giver' -> 'role') = 'string' and not coalesce(hidden ? 'role', false) and not unknown_person then
    part := private.stock_trim(private.plain_link_text(hook -> 'giver' ->> 'role'));
  end if;
  insert into public.hook_send_givers (send_id, campaign_id, name, role)
  values (new.id, new.campaign_id, named, case when length(part) <= 200 then part else '' end);
  return null;
end;
$$;
