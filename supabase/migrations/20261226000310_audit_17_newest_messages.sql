-- The newest messages (audit row 17; ticket #2004). private.scene_part_messages gave the oldest 500 messages the reader
-- may read, so in a long campaign a new message never came with the Scene. It gives the newest 500 now, and, only when
-- there are 500, the unread ones from before them too (the newest 500 the GM wrote and the newest 500 the players wrote,
-- so the reader's own unopened words never crowd out what they have not read), so an old unread message still counts.
-- Still oldest first, as loadMessages (src/modules/messages/messages.ts) gives them; which messages a person may read is
-- the table's policy, as before.
-- public.scene_for_players and public.scene_for_gm call it and do not change.
-- Replaces one function (same signature, result, security settings and grants); drops, renames and deletes no data; no
-- rows written.

-- As in 20261207083500_perf_727_shared_reader_parts.sql, with the newest 500 in place of the first, plus older unread ones.
-- builds on: private.scene_part_messages from 20261207083500_perf_727_shared_reader_parts.sql
create or replace function private.scene_part_messages(campaign uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with newest as (
    select x.id, x.campaign_id, x.actor_id, x.player_user_id, x.from_gm, x.sender_user_id, x.body, x.attachment_name,
      x.attachment_type, x.attachment_size, x.disappears, x.read_at, x.created_at
    from public.messages x where x.campaign_id = campaign and not x.undone order by x.created_at desc limit 500
  ), unread as (
    select o.* from (values (true), (false)) way(from_gm)
    cross join lateral (
      select x.id, x.campaign_id, x.actor_id, x.player_user_id, x.from_gm, x.sender_user_id, x.body, x.attachment_name,
        x.attachment_type, x.attachment_size, x.disappears, x.read_at, x.created_at
      from public.messages x
      where (select count(*) from newest) = 500 and x.campaign_id = campaign and not x.undone and x.read_at is null
        and x.from_gm = way.from_gm
      order by x.created_at desc limit 500
    ) o
  )
  select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at), '[]'::jsonb)
  from (select * from newest union select * from unread) m;
$$;
