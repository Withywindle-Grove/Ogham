-- Issue #2185 (its first part): a load that lost a deadlock was skipped, and the change was saved with the old load word.
--
-- As a change commits, four triggers work out the load of each character that it touched. Each does so in a block that
-- catches every fault, so that a fault there never stops the change. It caught a deadlock too (40P01: two saves hold a
-- row each and wait for the other, and the database stops one). The change was then saved, its load word stayed old
-- with only a warning in the server's log, and the request, which still held its rows, could stop the other save next.
--
-- Now each block passes that one fault on. The request is undone whole, and the app sends it again by itself (#1512,
-- src/core/deadlockFetch.ts), so the change and its load are both saved. Every other fault is caught as before.
--
-- Its limits are #1512's: four sends at most, and a tap only within 2 seconds of its first send. A change stopped later
-- than that is not saved, and the person is told; before, it was saved with the old load word.
--
-- This file goes live with or after #1512: an older copy of the app does not send again, and shows a failed tap instead.
-- Still open on #2185, after the town: one order of the characters' rows for XP to several and for Undo.
--
-- builds on: private.settle_load_tier from 20261029160000_m5_intents.sql
-- builds on: private.settle_load_tier_on_coin from 20261219002000_fb11b_1401_coins_in_load.sql
-- builds on: private.settle_load_tier_on_score from 20261230000030_pack_1872_coin_in_slots.sql
-- builds on: private.settle_tiers_on_rules from 20261030100000_m5_small_fixes.sql
-- Replaces those four functions, each word for word but for the lines of that fault; the same settings, triggers and
-- grants. No table, column, policy or row changes. Test: supabase/tests/db-2185-load-after-deadlock.test.ts.

create or replace function private.settle_load_tier() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A fault here must never stop items being saved: the change stands, without its tier line.
  begin
    if tg_op in ('UPDATE', 'DELETE') and old.actor_id is not null then
      perform private.record_load_tier(old.actor_id);
    end if;
    if tg_op in ('INSERT', 'UPDATE') and new.actor_id is not null
      and (tg_op = 'INSERT' or new.actor_id is distinct from old.actor_id) then
      perform private.record_load_tier(new.actor_id);
    end if;
  exception
    -- The change goes back whole, and the app sends it again (#2185).
    when deadlock_detected then raise;
    when others then
      raise warning 'The tier line was skipped: %', sqlerrm;
  end;
  return null;
end;
$$;

create or replace function private.settle_load_tier_on_coin() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A fault here must never stop coin moving: the change stands, without its tier line (as settle_load_tier).
  begin
    perform private.record_load_tier(new.actor_id);
  exception
    -- The change goes back whole, and the app sends it again (#2185).
    when deadlock_detected then raise;
    when others then
      raise warning 'The tier line was skipped: %', sqlerrm;
  end;
  return null;
end;
$$;

create or replace function private.settle_load_tier_on_score() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ability text;
begin
  -- A fault here must never stop the change itself: it stands, without its tier line (as settle_load_tier_on_coin).
  begin
    -- A character with no word kept carries nothing to weigh.
    if not exists (select 1 from public.carrier_loads c where c.actor_id = new.id) then
      return null;
    end if;
    ability := private.stock_trim(private.campaign_encumbrance(new.campaign_id) -> 'scoreLimit' ->> 'ability');
    if ability = '' or private.stored_score(ability, new.fields, new.creation) is not distinct from private.stored_score(ability, old.fields, old.creation) then
      return null;
    end if;
    perform private.record_load_tier(new.id);
  exception
    -- The change goes back whole, and the app sends it again (#2185).
    when deadlock_detected then raise;
    when others then
      raise warning 'The tier line was skipped: %', sqlerrm;
  end;
  return null;
end;
$$;

create or replace function private.settle_tiers_on_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin
    if tg_table_name = 'campaigns' then
      perform private.settle_campaign_tiers(new.id);
    elsif tg_op = 'DELETE' then
      perform private.settle_campaign_tiers(old.campaign_id);
    elsif tg_op = 'INSERT' or new.option_choices is distinct from old.option_choices
      or new.priority is distinct from old.priority or to_jsonb(new) -> 'overrides' is distinct from to_jsonb(old) -> 'overrides' then
      perform private.settle_campaign_tiers(new.campaign_id);
    end if;
  exception
    -- The change goes back whole, and the app sends it again (#2185).
    when deadlock_detected then raise;
    when others then
      raise warning 'The tier lines were skipped: %', sqlerrm;
  end;
  return null;
end;
$$;
