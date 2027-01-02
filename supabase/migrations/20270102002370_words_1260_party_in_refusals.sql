-- #1260 (from #1133 part A; Francis, 11 Dec 2026): a refused command says "party", never "company".
--
-- What it changes, plainly. Eight refusals in six functions, their words alone: "company" becomes "party", and "Companies"
-- becomes "Parties". Who may do what stays as it is. No table, column, function or command changes its name.
-- The six functions keep their rights. Drops, renames and deletes no table, column or row.
--
-- builds on: private.guard_actor_update from 20261226020010_fix_2068_own_undo_of_a_resubmit.sql
-- builds on: private.guard_archived_company from 20261020120000_m1_companies.sql
-- builds on: private.join_company from 20261025130000_m4b_companies.sql
-- builds on: public.found_company from 20261028090000_m4b_review_fixes.sql
-- builds on: public.answer_invitation from 20270102000490_player_2453_remove_player.sql
-- builds on: public.ask_or_invite from 20270102000490_player_2453_remove_player.sql

create or replace function private.guard_actor_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if new.campaign_id is distinct from old.campaign_id then
    raise exception 'A character can''t move to another campaign.' using errcode = '42501';
  end if;
  if private.is_gm(old.campaign_id) then
    return new;
  end if;
  if new.owner_type is distinct from old.owner_type
    or new.owner_user_id is distinct from old.owner_user_id
    or new.kind is distinct from old.kind
    or (new.company_id is distinct from old.company_id
        and nullif(current_setting('grimoire.joining', true), '') is distinct from old.id::text) then
    raise exception 'Only the GM can change a character''s owner, kind or party.' using errcode = '42501';
  end if;
  if new.review_note is distinct from old.review_note or new.review_sections is distinct from old.review_sections then
    raise exception 'Only the GM can write a review note.' using errcode = '42501';
  end if;
  if new.level is distinct from old.level and old.approval = 'approved' and not private.level_confirm_through(old.id) then
    raise exception 'Only the GM can change an approved character''s level.' using errcode = '42501';
  end if;
  if new.approval is distinct from old.approval
    and not (old.approval in ('rejected', 'draft') and new.approval = 'pending')
    and not (old.approval = 'pending' and new.approval = 'rejected' and private.own_send_back_through(old.id)) then
    raise exception 'Only the GM can approve or reject characters.' using errcode = '42501';
  end if;
  if new.status is distinct from old.status
    and not (new.status = 'archived' and old.status <> 'archived' and old.approval = 'approved') then
    raise exception 'Players can only remove (archive) an approved character; the GM restores it.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.guard_archived_company() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if old.status = 'archived' and new.company_id is distinct from old.company_id then
    raise exception 'An archived character keeps its party.' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.join_company(actor uuid, company uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('grimoire.joining', actor::text, true);
  update public.actors set company_id = company where id = actor and company_id is null;
  if not found then
    perform set_config('grimoire.joining', '', true);
    raise exception 'That character is already in a party.';
  end if;
  perform set_config('grimoire.joining', '', true);
  -- One company per character: whatever else was open for them closes.
  update public.company_invitations set status = 'cancelled' where actor_id = actor and status = 'open';
end;
$$;

create or replace function public.found_company(actor uuid, company_name text, cofounders uuid[] default '{}') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  founder public.actors;
  made uuid;
  other uuid;
begin
  select * into founder from public.actors a where a.id = actor;
  if founder.id is null or not private.may_act_for(actor) then
    raise exception 'You can''t found a party for that character.' using errcode = '42501';
  end if;
  if not private.companies_on(founder.campaign_id) then
    raise exception 'Parties are switched off in this campaign.';
  end if;
  if founder.company_id is not null then
    raise exception 'That character is already in a party.';
  end if;
  if length(trim(coalesce(company_name, ''))) = 0 then
    raise exception 'Give the party a name.';
  end if;
  insert into public.companies (campaign_id, name, created_by, founder_ids)
  values (founder.campaign_id, trim(company_name), (select auth.uid()), array[actor])
  returning id into made;
  perform private.join_company(actor, made);
  foreach other in array coalesce(cofounders, '{}') loop
    if other <> actor and exists (
      select 1 from public.actors a
      where a.id = other and a.campaign_id = founder.campaign_id and a.company_id is null
        and a.kind = 'pc' and a.approval = 'approved' and a.status <> 'archived'
    ) then
      insert into public.company_invitations (campaign_id, company_id, actor_id, kind) values (founder.campaign_id, made, other, 'cofounder');
    end if;
  end loop;
  return made;
end;
$$;

create or replace function public.answer_invitation(invitation uuid, accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  inv public.company_invitations;
begin
  select * into inv from public.company_invitations i where i.id = invitation;
  if inv.id is null or not private.is_member(inv.campaign_id) or inv.status <> 'open' then
    raise exception 'That isn''t waiting any more.';
  end if;
  if not private.companies_on(inv.campaign_id) then
    raise exception 'Parties are switched off in this campaign.';
  end if;
  if not (
    private.is_gm(inv.campaign_id)
    or (inv.kind in ('invite', 'cofounder') and private.may_act_for(inv.actor_id))
    or (inv.kind = 'ask' and exists (
      select 1 from public.actors m where m.company_id = inv.company_id and m.owner_type = 'user' and m.owner_user_id = (select auth.uid()) and m.status <> 'archived'
    ))
  ) then
    raise exception 'That isn''t yours to answer.' using errcode = '42501';
  end if;
  update public.company_invitations set status = case when accept then 'accepted' else 'declined' end where id = invitation;
  if accept then
    perform private.join_company(inv.actor_id, inv.company_id);
    if inv.kind = 'cofounder' then
      update public.companies set founder_ids = array_append(founder_ids, inv.actor_id) where id = inv.company_id;
    end if;
  end if;
end;
$$;

create or replace function public.ask_or_invite(company uuid, actor uuid, ask boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  target public.actors;
  co public.companies;
  made uuid;
begin
  select * into co from public.companies c where c.id = company;
  select * into target from public.actors a where a.id = actor;
  if co.id is null or target.id is null or co.campaign_id <> target.campaign_id or not private.is_member(co.campaign_id) then
    raise exception 'That party or character isn''t here.';
  end if;
  if not private.companies_on(co.campaign_id) then
    raise exception 'Parties are switched off in this campaign.';
  end if;
  if target.company_id is not null then
    raise exception 'That character is already in a party.';
  end if;
  if ask then
    if not private.may_act_for(actor) then
      raise exception 'You can''t ask for that character.' using errcode = '42501';
    end if;
  else
    if not (private.is_gm(co.campaign_id) or exists (
      select 1 from public.actors m where m.company_id = company and m.owner_type = 'user' and m.owner_user_id = (select auth.uid()) and m.status <> 'archived'
    )) then
      raise exception 'Only the party''s members invite.' using errcode = '42501';
    end if;
    if not (target.kind = 'pc' and target.approval = 'approved' and target.status <> 'archived') then
      raise exception 'Only approved characters still in play can be invited.';
    end if;
  end if;
  insert into public.company_invitations (campaign_id, company_id, actor_id, kind)
  values (co.campaign_id, company, actor, case when ask then 'ask' else 'invite' end)
  returning id into made;
  return made;
end;
$$;

