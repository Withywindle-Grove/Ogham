-- Nine functions that nothing calls go (whole-app audit, rows 44 and 64, the database part). Each was replaced by a
-- later one, or its rule went:
--   public.set_level_view            by public.set_level_group_view (one players' copy for each group)
--   public.send_message, public.close_message
--                                    by public.send_messages and the messages' own commands. The tables
--                                    public.gm_messages and public.message_recipients stay: the log reads their old rows.
--   private.marching_of(uuid)        by private.marching_of(uuid, integer), which stays
--   private.marching_locked          by nothing: a marching order's lock stops nobody since 20261118150000 (p2p-b11)
--   private.load_lines, private.apply_rests, private.light_line_left, private.place_shown_to_me
--                                    by the load, clock, light and place rules in use today
-- public.known_places stays for now: it is replaced on the Scene's branch.
--
-- Removes functions only: no table, column, row or read rule. Without `cascade`, so the migration stops if a read
-- rule or a trigger names one of them. A call inside another function's body is not caught so: those were searched for in
-- the newest definition of each function.

drop function public.set_level_view(uuid, uuid);
drop function public.send_message(uuid, text, text, boolean, boolean, uuid[]);
drop function public.close_message(uuid);
drop function private.marching_of(uuid);
drop function private.marching_locked(uuid);
drop function private.load_lines(uuid, text[]);
drop function private.apply_rests(uuid, bigint);
drop function private.light_line_left(uuid, uuid, text);
drop function private.place_shown_to_me(uuid);
