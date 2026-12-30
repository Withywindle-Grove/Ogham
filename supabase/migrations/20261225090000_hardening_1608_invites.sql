-- #1608 (hardening study, S12): an invitation keeps the code, expiry and one-way status the database gave it, and failed
-- tries of a code are counted for each person.
--   1. A new trigger, guard_invite. A GM may write public.invites directly (the policies "invites: GM creates" and "GM
--      updates"), so a changed device could choose a weak code or a far expiry, or open a used invitation again. Now:
--        On insert, a signed-in person's row gets the database's code, 14 days, "pending", and them as its maker.
--        On update, the code, the expiry and the campaign never change; who made it and who used it are not a signed-in
--        person's to change; the status goes from pending to revoked, and to accepted only by public.redeem_invite. The
--        log's Undo of a revoke still puts it back to pending (same code, same expiry); a used one never opens again.
--        The GM's note (`email`) stays theirs.
--      Triggers of one kind fire by name: guard_invite, then refuse_when_retired, then stamp.
--      The secret key and the database's own functions still insert as they like (the tests' expired codes).
--   2. A new table, private.invite_tries: one row a person, how many codes that match nothing they tried, and since when.
--      No read rule and no grant: only private.find_invite, which runs with the owner's rights, touches it.
--   3. A new function, private.find_invite: the one lookup of a code, with the count and the lock-out. After 10 failures
--      within 10 minutes of the first, every code reads as unknown to that person for 10 minutes. A code that was real
--      once (expired, revoked, used) counts as no failure.
--   4. Replaces public.peek_invite and public.redeem_invite (same signatures and grants) to look the code up through it.
--      peek_invite is now volatile, as it may write a count.
--      redeem_invite answers null for a code that isn't valid, where it raised: a raise would undo its own count. The app
--      says the same words as before (src/core/campaignCommands.ts). It also reads a typed code as peek_invite does
--      (capitals and digits only), where it only trimmed it.
-- What it changes, plainly. Drops, renames and deletes no data; changes no row already there and no read rule.

-- ---------------------------------------------------------------------------
-- 1. The guard on invites
-- ---------------------------------------------------------------------------

create function private.guard_invite() returns trigger
language plpgsql set search_path = '' as $$
declare
  by_person constant boolean := current_user = 'authenticated';
begin
  if tg_op = 'INSERT' then
    if by_person then
      new.code := private.new_invite_code();
      new.expires_at := now() + interval '14 days';
      new.status := 'pending';
      new.invited_by := (select auth.uid());
      new.accepted_by := null;
      new.accepted_at := null;
    end if;
    return new;
  end if;

  if (new.code, new.expires_at, new.campaign_id) is distinct from (old.code, old.expires_at, old.campaign_id)
    or (by_person and (new.invited_by, new.accepted_by, new.accepted_at) is distinct from (old.invited_by, old.accepted_by, old.accepted_at))
    or (new.status is distinct from old.status and not (
      (old.status = 'pending' and (new.status = 'revoked' or not by_person))
      -- The log's Undo of a revoke (private.undo_put_back sets this while it writes).
      or (old.status = 'revoked' and new.status = 'pending' and nullif(current_setting('grimoire.reverting', true), '') is not null)
    ))
  then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.guard_invite() from public, anon, authenticated;

create trigger guard_invite before insert or update on public.invites
  for each row execute function private.guard_invite();


-- ---------------------------------------------------------------------------
-- 2. Failed tries, one row a person
-- ---------------------------------------------------------------------------

create table private.invite_tries (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  failed integer not null check (failed > 0),
  since timestamptz not null -- the first failure counted; once locked out, the last
);
alter table private.invite_tries enable row level security;
revoke all on private.invite_tries from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- 3. The one lookup of a code
-- ---------------------------------------------------------------------------

-- The invitation a code opens for this person, its row locked; null for a code that is unknown, expired, revoked or
-- used, and for every code while they are locked out: the caller can't tell which.
create function private.find_invite(invite_code text, me uuid) returns public.invites
language plpgsql security definer set search_path = '' as $$
declare
  most_failures constant integer := 10;
  within constant interval := interval '10 minutes';
  tried private.invite_tries;
  found_invite public.invites;
begin
  -- One try at a time for each person, so a burst can't pass the count.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('invite_tries:' || me::text, 0));
  select * into tried from private.invite_tries t where t.user_id = me and t.since > now() - within;
  if tried.failed >= most_failures then
    return null;
  end if;

  select * into found_invite from public.invites i
  where i.code = upper(regexp_replace(invite_code, '[^A-Za-z0-9]', '', 'g'))
  for update;
  if not found then
    insert into private.invite_tries as t (user_id, failed, since)
    values (me, coalesce(tried.failed, 0) + 1, coalesce(tried.since, now()))
    on conflict (user_id) do update set
      failed = excluded.failed,
      -- The lock-out runs from the failure that starts it.
      since = case when excluded.failed >= most_failures then now() else excluded.since end;
    return null;
  end if;

  if found_invite.status <> 'pending' or found_invite.expires_at <= now() then
    return null;
  end if;
  return found_invite;
end;
$$;
revoke execute on function private.find_invite(text, uuid) from public, anon, authenticated;


-- ---------------------------------------------------------------------------
-- 4. Looking a code up, and joining with it
-- ---------------------------------------------------------------------------

-- builds on: public.peek_invite from 20261019160000_m1_peek_invite.sql
create or replace function public.peek_invite(invite_code text)
returns table (campaign_id uuid, campaign_name text, gm_name text, already_member boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  found_invite public.invites;
begin
  if me is null then
    raise exception 'Sign in before using an invite code.' using errcode = '42501';
  end if;

  found_invite := private.find_invite(invite_code, me);
  return query
  select c.id, c.name, coalesce(p.display_name, 'your GM'),
         exists (select 1 from public.members m where m.campaign_id = c.id and m.user_id = me)
  from public.campaigns c
  left join public.members gm on gm.campaign_id = c.id and gm.base_role = 'gm'
  left join public.profiles p on p.id = gm.user_id
  where c.id = found_invite.campaign_id;
end;
$$;

-- builds on: public.redeem_invite from 20261019120000_m1_core_tables.sql
create or replace function public.redeem_invite(invite_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  found_invite public.invites;
begin
  if me is null then
    raise exception 'Sign in before using an invite code.' using errcode = '42501';
  end if;

  found_invite := private.find_invite(invite_code, me);
  -- Not raised: a raise would undo the count of this failed try.
  if found_invite.id is null then
    return null;
  end if;

  -- Already a member: nothing to do, and the code stays usable for someone else.
  if exists (select 1 from public.members where campaign_id = found_invite.campaign_id and user_id = me) then
    return found_invite.campaign_id;
  end if;

  insert into public.members (campaign_id, user_id, base_role) values (found_invite.campaign_id, me, 'player');
  update public.invites set status = 'accepted', accepted_by = me, accepted_at = now() where id = found_invite.id;
  return found_invite.campaign_id;
end;
$$;
