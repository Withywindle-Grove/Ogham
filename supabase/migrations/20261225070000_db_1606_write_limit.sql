-- #1606: at most 120 writes a minute for each person (ruled by Francis, card, 22 Dec 2026, "Recommended limits").
-- A member's script that loops a write fills the log and makes every device read again; the app's buttons are guarded,
-- the database was not.
--
-- How: PostgREST, which answers the app's data requests, runs one function before each of them (Supabase's guide
-- "Securing your API", pre-request function). The function counts the signed-in person's writes of the last minute and
-- refuses one over the limit with status 429, before anything of it runs.
--   - Not counted: a read of rows; a call of a function the database marks as read-only (stable or immutable: it cannot
--     write); the two requests that end the send of a map picture, whose start is counted (#1925); a request with no
--     signed-in person (signed out, or the service key); sign-in, files and live updates, which PostgREST does not serve.
--   - A write that is refused later, or fails, takes its count back with it: it left nothing behind.
--   - One row a write, and not one counter a minute: two writes of one person at the same moment would wait for each
--     other on a counter, for as long as the slower one runs. Two at once can both pass the last place; that is fine.
--   - The first write after a quiet minute clears old rows, whoever they are of. The rows are not game data. The table
--     is unlogged: cheaper to write, and emptied if the database crashes.
--
-- The function is in a schema of its own, because PostgREST calls it as the person asking, a signed-out visitor too:
-- in `public` it would be a function a visitor may call by name, and `private` is closed to visitors.
--
-- To switch the limit off at once, with no migration: alter role authenticator reset pgrst.db_pre_request; then
-- notify pgrst, 'reload config';
--
-- Adds a schema, a table, a function and a setting. Replaces no function, and drops, renames or deletes no game data.

create unlogged table private.recent_writes (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  written_at timestamptz not null
);
create index recent_writes_person on private.recent_writes (user_id, written_at);
alter table private.recent_writes enable row level security;
revoke all on private.recent_writes from public, anon, authenticated, service_role;

create schema request_gate;
revoke all on schema request_gate from public;
grant usage on schema request_gate to anon, authenticated, service_role;

create function request_gate.count_write() returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  most_a_minute constant integer := 120;
  person constant uuid := (select auth.uid());
  called text;
  recent integer;
begin
  if person is null or coalesce(current_setting('request.method', true), '') not in ('POST', 'PUT', 'PATCH', 'DELETE') then
    return;
  end if;
  called := substring(current_setting('request.path', true) from '^/rpc/([A-Za-z0-9_]+)$');
  if called is not null and (
    select bool_and(p.provolatile <> 'v') from pg_catalog.pg_proc p
    where p.proname = called and p.pronamespace = 'public'::regnamespace
  ) then
    return;
  end if;
  -- One map picture sent to a group is one write, as it was before #1925 made it three requests: its start is counted
  -- (public.start_level_copy). These two end the same send. The first shows a started copy once, so it can't run more
  -- often than copies start; the second deletes only copies that were replaced or never shown.
  if called in ('send_level_view', 'delete_spare_copies') then
    return;
  end if;

  select count(*) into recent from private.recent_writes w
  where w.user_id = person and w.written_at > clock_timestamp() - interval '1 minute';
  if recent >= most_a_minute then
    raise sqlstate 'PGRST' using
      message = json_build_object('code', 'GR429', 'message', 'Too many tries. Wait a minute, then try again.')::text,
      detail = json_build_object('status', 429, 'headers', json_build_object())::text;
  end if;
  if recent = 0 then
    delete from private.recent_writes where id in (
      select w.id from private.recent_writes w
      where w.written_at < clock_timestamp() - interval '1 minute'
      limit 1000 for update skip locked
    );
  end if;
  insert into private.recent_writes (user_id, written_at) values (person, clock_timestamp());
end;
$$;
revoke execute on function request_gate.count_write() from public;
grant execute on function request_gate.count_write() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'request_gate.count_write';
notify pgrst, 'reload config';
