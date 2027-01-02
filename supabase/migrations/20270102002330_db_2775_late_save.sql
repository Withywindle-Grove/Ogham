-- Issue #2775: a tap could be saved after the app had said "Not saved: the server didn't answer." The app gives a tap 10
-- seconds (TAP_LIMIT, src/core/commandQueue.ts), because the database stops a request at 8. But a request's work and its
-- commit are two statements, each with 8 seconds of its own, and no limit was found that stops a wait at the commit. That is
-- where every save of a campaign takes the campaign's tick (public.campaign_ticks), one save after the other.
--
-- Now a save waits at most 2 seconds for another save to let go of the tick. Then it is refused whole: nothing of it is
-- saved, and the person reads the words the app itself has for it.
--   * The limit is in private.tick_campaign_as, the one place that takes the tick. A limit in a trigger's function would
--     miss saves: a change of an item or a purse comes there first through the load of its character.
--   * 2 seconds is longer than the database waits before it looks for a deadlock (deadlock_timeout, 1 second). So where two
--     saves that block each other meet within that second, the loser still gets its own answer, and the app sends it again
--     (src/core/deadlockFetch.ts). Where they meet later, the one that waits for the tick is refused.
--   * The refusal has the code of a stopped statement (57014, query_canceled). `when others` does not catch that code. With
--     the code of a lock's limit (55P03), private.settle_load_tier and its like would take it for a fault of the load
--     alone, and save the change with an old load word.
--   * The limit holds for that one wait, and the setting is put back after it. A request that has the tick does not wait
--     for it again, so a long step of the clock is never stopped by its own.
-- Not covered: a commit that is slow for another reason; and several waits one after the other have 2 seconds each.
--
-- builds on: private.tick_campaign_as from 20270102001770_town_2259_buy.sql
-- Replaces that one function, word for word but for the wait; the same settings and grants. No table, column, policy or
-- row changes. Test: supabase/tests/db-2775-late-save.test.ts.

create or replace function private.tick_campaign_as(campaign uuid, kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  ticked text := coalesce(current_setting('ogham.ticked_campaigns', true), '');
  kinds text := coalesce(current_setting('ogham.ticked_kinds', true), '');
  known text := case when current_setting('grimoire.own_trade', true) = 'on' then 'clock' when kind in ('clock', 'place') then kind else 'rest' end;
  this text := known || ':' || campaign::text;
  first boolean := position(campaign::text in ticked) = 0;
  lock_limit text := current_setting('lock_timeout');
begin
  if campaign is null or (not first and (known = 'clock' or position(this in kinds) > 0)) then
    return;
  end if;
  if first then
    perform set_config('ogham.ticked_campaigns', ticked || campaign::text || ' ', true);
  end if;
  perform set_config('ogham.ticked_kinds', kinds || this || ' ', true);
  if not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  if first then
    begin
      perform set_config('lock_timeout', '2s', true);
      insert into public.campaign_ticks as t (campaign_id, user_id) values (campaign, null)
      on conflict (campaign_id) where user_id is null do update set
        tick = t.tick + 1,
        place_at = case when known = 'place' then t.tick + 1 else t.place_at end,
        rest_at = case when known = 'rest' then t.tick + 1 else t.rest_at end;
      perform set_config('lock_timeout', lock_limit, true);
    exception when lock_not_available then
      raise exception using errcode = 'query_canceled', message = 'Not saved: the server didn''t answer.';
    end;
  elsif known = 'place' then
    update public.campaign_ticks t set place_at = t.tick where t.campaign_id = campaign and t.user_id is null;
  else
    update public.campaign_ticks t set rest_at = t.tick where t.campaign_id = campaign and t.user_id is null;
  end if;
end;
$$;
