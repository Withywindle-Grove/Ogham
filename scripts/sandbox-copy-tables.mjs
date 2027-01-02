// The sandbox copy's table rules (issue #771; the SQL that uses them is in sandbox-copy-sql.mjs): which tables are
// copied and which are left out, which rows of a table are the campaign's, and the columns not copied as they are.

/**
 * The tables copied, in the order they are written (a row is written after the rows it points at). A name the
 * database doesn't have is passed over, so the list may run ahead of a project. `members` is written by hand.
 */
export const COPY_TABLES = [
  'campaigns',
  'assets',
  'packs',
  'library_entries',
  'library_entry_secrets',
  'campaign_packs',
  'campaign_pack_secrets',
  'campaign_rules_revs',
  'field_definitions',
  'known_items',
  'party_groups',
  'group_place_signals',
  'marching_orders',
  'town_piece_resets',
  'campaign_clocks',
  'companies',
  'locations',
  'sessions',
  'expeditions',
  'actors',
  'actor_secrets',
  'character_alignments',
  'character_layouts',
  'character_lights',
  'character_play',
  'patron_standings',
  'spell_books',
  'spell_failures',
  'spell_risks',
  'character_rests',
  'character_statuses',
  'status_secrets',
  'status_hidden_parts',
  'carrier_loads',
  'party_group_members',
  'purses',
  'company_invitations',
  'finds_seen',
  'places',
  // #2268: the coins stored in a town, after the places and the characters.
  'town_deposits',
  'town_coin_asks',
  // #2265: the items left at a service, after the same; the line of each points at it, so the lines come next.
  'town_left_items',
  'town_left_answers',
  'inventory_lines',
  'inventory_line_secrets',
  'place_notes',
  'place_pieces',
  'place_rule_switches',
  // M12 of the Scene build (#1796): each change of a trap's state, so a sprung trap is sprung in the copy.
  'trap_changes',
  // M4 of the Scene build (#1663): the GM's way of exploring for a place.
  'exploration_choices',
  'group_places',
  'piece_shows',
  'town_piece_shows',
  // M1 of the Scene build: the rows of a place's book text the GM has shown, after the places and the groups.
  'place_row_shows',
  // #2388: the rows that wait for a group, after the visits and the shows they name.
  'place_rows_ahead',
  // M5 of the Scene build (#1659): what was destroyed at a place stays destroyed in the copy.
  'place_units_gone',
  // M2 of the Scene build (#1665): which magic item is which, then its rows the GM has shown.
  'magic_items',
  'magic_row_shows',
  // M3 of the Scene build (#1664): a creature's or a person's picture shown, with its copy (an asset, copied above).
  'picture_shows',
  'travel_groups',
  'travel_group_secrets',
  'expedition_places',
  // #2245: where each character is in a town, after the places and the expeditions.
  'character_settlements',
  // #2269: the rooms a character took at an inn, after the places and the characters.
  'town_rooms',
  'town_room_shares',
  'town_nights',
  // #2275: how a character lives in a town, and what each dawn asked for it.
  'lifestyle_picks',
  'lifestyle_days',
  // #2273: who rests in a town, and what each night and each full day gave.
  'town_rests',
  'town_rest_gains',
  // #2272: the rooms that characters left behind, and the answers.
  'town_leavings',
  'weather_rolls',
  'group_lost',
  'camps',
  'camp_entries',
  'check_results',
  'waiting_encounters',
  'encounter_answers',
  'check_dismissals',
  'way_states',
  // The dungeon maps (DM-C, #955): a level's grid, the party's moves on it (its marker and explored squares) and
  // the squares revealed; after places and assets, which a grid points at.
  'level_grids',
  'grid_moves',
  // M10 of the Scene build (#1790): each group's plan, after the level, the move and the visit it was drawn from.
  'group_plans',
  // M13 of the Scene build (#1804): each group's open night, after the expedition it is of.
  'group_nights',
  'grid_reveals',
  // HO-2: each group's players' copy of a level, after the grid and the asset it points at.
  'level_grid_views',
  // #1863: each group's drawing of a level that the app draws.
  'level_drawings',
  'way_reveals',
  'door_states',
  // M11 of the Scene build (#1791): which door of a level is which way, and the doors and rooms each group saw.
  'level_door_ties',
  'group_sights',
  'turn_states',
  'knowledge_shares',
  'reminders',
  'table_pins',
  'shop_stock',
  // #2257: what the GM set at a town's shops, after the places they are in.
  'town_shop_marks',
  'hook_sends',
  // M7 of the Scene build (#1658): the place each hook or rumour was given at.
  'hook_send_places',
  // #1728: who gave each hook, and the ones the GM ended.
  'hook_send_givers',
  'hook_send_ends',
  'calls_seen',
  'notes',
  // The party XP not yet shared out, and each treasure's mark (LU2, #824): the pool the copy's GM shares next.
  'party_xp_lines',
  // How many units of which treasure each line counted (LU7b, #834), so the copy's treasure counts once too.
  'party_xp_counts',
  // The GM's mentors (LU7, #830), then the trainings that name them and the levels the GM gave and not yet taken:
  // the copy's characters keep a training under way and a given level (a training's request is not copied: its link
  // empties).
  'mentors',
  'trainings',
  'given_levels',
];

/** Written by hand: the GM's row and the sandbox player's row, nobody else's. */
export const HAND_TABLES = ['members'];

/**
 * The tables left out: the history (the log, messages, sheet changes, rolls, check results and their reveals, place
 * moves, activity runs, share-out records), the requests (Q4 = c: none copied), the invites (a code is unique, and the player is added directly), the
 * campaign's tick (made again on the first change) and a turn's Player Actions (chosen afresh each turn).
 */
export const SKIP_TABLES = [
  'events',
  'activity_runs',
  'place_moves',
  'messages',
  'gm_messages',
  'message_recipients',
  'sheet_changes',
  'rolls',
  'check_reveals',
  'table_reads',
  'requests',
  'invites',
  // Those the GM removed (#2453): history, each of a person the copy has no row for.
  'removed_players',
  'campaign_ticks',
  // The share-out records (LU2, #824): history; the XP they gave is already on the copied characters.
  'xp_shares',
  // The level-up records (LU7, #830): history; the levels they took are already on the copied characters.
  'level_ups',
  // The rolls of earlier levels (#2569): history too; the signs and growths they gave are already on the copied characters.
  'earlier_rolls',
  // A turn's Player Actions: chosen afresh each turn, and the closed ones are history (#1079).
  'turn_actions',
  // M14 of the Scene build (#1911): who a place's rule caught; history, as the log is: what it did is on the copied characters.
  'rule_hits',
  // M12 of the Scene build (#1796): what players may read of a spring in the log, and the caught players' alerts: history too.
  'trap_spring_lines',
  'trap_alerts',
  // #1668: which row of the book a trap's answer is about; history, as the answers are.
  'trap_answer_rows',
  // M7 of the Scene build (#1658): each player's own marks and Notes, one of a kind for each player. The copy folds every
  // player into one account, so theirs would meet; and a mark names its send by an id the copy changes.
  'player_marks',
  'player_notes',
  // M3 (#1664): the pictures each player put away, one of a kind for each player too.
  'picture_put_aways',
  // #1825: up to which line of the log the GM put a player's note away; the copy has none of those lines.
  'added_note_marks',
  // M8 of the Scene build (#1660): votes and secret ballots. The copy folds every player into one account, which would
  // then read each player's ballot; and a vote without its ballots says nothing.
  'scene_votes',
  'scene_ballots',
  // M9 (#1666): the GM's timer, which runs for one table at one moment; the copy starts with the lengths of a new campaign.
  'campaign_timers',
  // M8 part 2 of the Scene build (#1661): suggestions, which end at the party's next move. The copy folds every player
  // into one account, which may have one at a time and would read every player's.
  'scene_suggestions',
  'scene_suggestions_put_away',
  // PM4 of the Player tab (#1827): a player's request to switch characters, which the GM answers or the expedition ends.
  'character_switches',
];

/**
 * Not the campaign's: the app's own tables (accounts, and the lists the database reads), which hold no campaign's rows
 * and no link to one. The copy never reads this list; the static check that every table is named does (#1217).
 */
export const APP_TABLES = ['profiles', 'logged_commands', 'undoable_tables', 'undoable_deletions', 'undoable_makings'];

/**
 * Which rows of a table are the campaign's (`$1` is the campaign's id; `s` the table). Most tables hold a campaign_id;
 * the rest reach it through a character or the homebrew pack. Read with the source's id to copy, and with the copy's
 * id to look at what was written.
 */
export const SCOPES = {
  campaigns: 's.id = $1',
  actor_secrets: 's.actor_id in (select a.id from public.actors a where a.campaign_id = $1)',
  library_entries: 's.pack_id in (select p.id from public.packs p where p.campaign_id = $1)',
  library_entry_secrets: 's.pack_id in (select p.id from public.packs p where p.campaign_id = $1)',
  // Only a session still running: past sessions are history.
  sessions: 's.campaign_id = $1 and s.ended_at is null and not s.undone',
  // Check results are history, but an encounter still waiting comes from one (its one source: a check or a place), so
  // the results the copied encounters come from are copied with them.
  check_results: 's.id in (select w.check_result_id from public.waiting_encounters w where w.campaign_id = $1)',
  // A call's "seen" mark is each player's; with every player folded into one account, the first mark of each call.
  calls_seen:
    's.id in (select distinct on (c.send_id) c.id from public.calls_seen c where c.campaign_id = $1 order by c.send_id, c.seen_at, c.id)',
};

/**
 * A source note no player reads now, whatever its stored audience says: one still held back with its log line
 * (notes.reveal_at is 'now' or 'downtime'), or one whose line no player may read (#1585, #1632). The line is the one at
 * the bottom of a chain of notes (private.note_ground); it is hidden when it is gone, the GM's, not revealed yet, or
 * hidden only when read. Those are the parts of the policy "events: read what you may see", asked one by one because
 * the copy runs as the database owner, whom no policy stops: a part added there is added here. The last part is that of
 * "events: a sprung trap waits for its row" (#1796).
 */
const HELD_NOTE = `(s.reveal_at <> 'now' and not private.event_revealed(s.annotates_event_id))
  or (private.note_ground(s.annotates_event_id) is not null and not exists (
    select 1 from public.events e
    where e.id = private.note_ground(s.annotates_event_id)
      and e.audience <> 'gm'
      and private.event_revealed(e.id)
      and not private.gm_only_event(e.campaign_id, e.type, e.id, e.reverts_event_id)
      and case when e.target_table = 'character_statuses' then not private.status_line_hidden(e.campaign_id, e.target_id, e.before, e.after) else true end
      and case when e.target_table = 'trap_spring_lines' then private.trap_line_told(e.campaign_id, e.target_id) else true end))`;

/**
 * Columns not copied as they are (`$2` is the sandbox player's id). The copy is named "<name> (sandbox)", starts
 * active (Q3 = a) and new; its sigil is set after its pictures exist. Every player character goes to the sandbox
 * player, the GM's and the ownerless ones too (Q2 = b); an alignment's owner follows its character's.
 */
export const OVERRIDES = {
  // Who a spring caught is history: only the state goes along.
  'trap_changes.caught': 'null',
  'campaigns.name': "s.name || ' (sandbox)'",
  'campaigns.sigil_asset_id': 'null',
  'campaigns.retired_at': 'null',
  'campaigns.created_at': 'now()',
  'campaigns.updated_at': 'now()',
  'actors.owner_type': "case when s.kind = 'pc' then 'user' else s.owner_type end",
  'actors.owner_user_id': "case when s.kind = 'pc' then $2 else pg_temp.sandbox_id(s.owner_user_id) end",
  'character_alignments.owner_user_id':
    "(select case when a.kind = 'pc' then $2 when a.owner_type = 'user' then pg_temp.sandbox_id(a.owner_user_id) end from public.actors a where a.id = s.actor_id)",
  // A note held back for Downtime with its log line is copied as the GM's alone (Francis, 7 Dec 2026, A), and so is a
  // note on a line no player may read (#1632): the copy
  // empties its link to the line (Q5 = b), and with no line the read rule would show it to every player.
  'notes.audience': `case when ${HELD_NOTE} then 'gm' else s.audience end`,
  'notes.owner_user_id': `case when ${HELD_NOTE} then null else pg_temp.sandbox_id(s.owner_user_id) end`,
  'notes.group_user_ids': `case when ${HELD_NOTE} then null else pg_temp.sandbox_ids(s.group_user_ids) end`,
};
