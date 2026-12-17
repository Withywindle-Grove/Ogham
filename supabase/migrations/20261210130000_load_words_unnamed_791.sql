-- Ticket #791 (FX3-17), a fix forward to 20261210120000_load_words_791.sql, on Francis's ruling of its ⚑ (10 Dec
-- 2026, "Match the app exactly"). A load in a level with no name anywhere (no label, and no pack's `levelNames`
-- fills it) reads no word on the app's tile (`tierWords`, packHelpers.ts: the level's label, ""), and its speed is
-- that level's own. Until now private.record_load_tier wrote nothing for an empty word, so carrier_loads.tier kept the
-- last level's word, and travel read that level's speed.
-- Now, in coin and slot modes, when the levels hold one with no name and the load is in it, the kept word clears to
-- "" as the tile does. No "is now" line is written for it: the app has no word to log ("<name> is now ." is not a
-- line), and the next named level writes its line as ever. Every other empty word (no tracking, no levels, armour
-- with no move) keeps the last word, as before.
-- Replaces private.record_load_tier from 20261029161000_m5_intents_tier_fix.sql, its newest; same signature, security
-- and grants. Drops, renames and deletes nothing; writes no stored row by itself.

create or replace function private.record_load_tier(actor uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  campaign uuid;
  was text;
  new_tier text;
  who_sees text;
  owner uuid;
  line_level text;
  enc_mode text;
begin
  select a.campaign_id into campaign from public.actors a where a.id = actor;
  if campaign is null or not exists (select 1 from public.campaigns c where c.id = campaign) then
    return;
  end if;
  -- A character's first tier is what an empty pack would say; the row is locked before the tier is worked out,
  -- so a change made at the same moment on another device waits and then sees this one.
  insert into public.carrier_loads (actor_id, campaign_id, tier)
  values (actor, campaign, left(private.load_tier_words(campaign, null), 60))
  on conflict (actor_id) do nothing;
  select c.tier into was from public.carrier_loads c where c.actor_id = actor for update;
  new_tier := left(private.load_tier_words(campaign, actor), 60);
  if new_tier = was then
    return;
  end if;
  if new_tier = '' then
    -- In coin and slot modes an empty word with a level that has no name means the load is in that level (#791): the
    -- word clears, as the tile's, with no line. Any other empty word says nothing, and the last word stays.
    select c.settings -> 'encumbrance' ->> 'mode' into enc_mode from public.campaigns c where c.id = campaign;
    if enc_mode in ('coin', 'slot') and exists (
      select 1 from private.load_tiers(private.campaign_encumbrance(campaign) -> enc_mode -> 'tiers',
        case when enc_mode = 'coin' then 'max' else 'maxSlots' end) t
      where t.label = ''
    ) then
      update public.carrier_loads c set tier = '' where c.actor_id = actor;
    end if;
    return;
  end if;
  update public.carrier_loads c set tier = new_tier where c.actor_id = actor;
  select a.who_sees, a.owner into who_sees, owner
  from private.log_audience('carrier_loads', null, jsonb_build_object('actor_id', actor)) a;
  select c.level into line_level from public.logged_commands c where c.name = 'load.tier';
  insert into public.events (campaign_id, type, level, actor_user_id, target_table, target_id, before, after, audience, owner_user_id)
  values (campaign, 'load.tier', coalesce(line_level, 'simple'), (select auth.uid()), 'carrier_loads', actor,
    jsonb_build_object('tier', was), jsonb_build_object('tier', new_tier), who_sees, owner);
end;
$$;
revoke execute on function private.record_load_tier(uuid) from public, anon, authenticated;
