-- A dead character's own player who adds coin hears why it is refused (#1870 with PT-2 of PR 2201's review; #1887's join
-- of the Pack tab and the Player tab): "<name> is dead and can't carry anything.", as for a gift, a thing and the GM's coin.
--   public.purse_add: 20261230000120 answered such a player with the words for no permission, before the rule for the dead
--   (private.no_coin_for_the_dead, 20261230000070) was asked. Who may add coin is checked first, as before, without the
--   character's death: anyone with no right to the purse gets the words for no permission, whether the character lives or
--   not. Then the write itself is refused with the reason, the GM's too. No coin gets to a dead character, before or after.
-- builds on: public.purse_add from 20261230000120_ptb_2201_review_fixes.sql
-- Adds, drops, renames and deletes nothing; changes no row of play and no read rule.

create or replace function public.purse_add(campaign uuid, actor uuid, location uuid, coins jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  p public.purses := private.purse_of(campaign, actor, location);
begin
  if p.id is null or not (
    (private.is_gm(p.campaign_id) and not (p.actor_id is not null and private.is_others_draft(p.actor_id)))
    or (private.owns_purse(p) and exists (select 1 from public.actors a where a.id = p.actor_id and a.kind = 'pc'))
  ) then
    raise exception 'You don''t have permission to do that.' using errcode = '42501';
  end if;
  perform private.begin_coin_action('purse.add');
  -- Locked before the repeat check, so a retry arriving while its original is still at work waits and then reads as a
  -- repeat, even one whose own transaction began first (private.repeated_request counts the lines any other
  -- transaction wrote, #732): the same request changes the purse once.
  perform private.lock_purses(array[p.id]);
  if not private.repeated_request('purses', p.id) then
    -- A dead character's purse refuses the write, with the reason (the trigger no_coin_for_the_dead).
    perform private.change_purse(private.purse_now(p.id), coins, 1);
  end if;
  perform private.end_coin_action();
end;
$$;
