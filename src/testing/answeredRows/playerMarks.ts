// A player's own marks and Notes, each command with the row it answers (M7 of the Scene build, #1658; answeredRows.ts):
// a notice put away and an archived hook answer their mark, a save of the Notes the player's page. Every name is
// invented (hard rule 2).
import { archiveHook, putNoticeAway } from '../../modules/expedition/playerMarks.ts';
import { writePlayerNotes } from '../../modules/expedition/playerNotes.ts';
import { rowCase, type RowCase } from '../answeredRows.ts';

const AT = '2026-12-11T18:00:00Z';

export const PLAYER_MARK_ROW_CASES: RowCase[] = [
  rowCase('a player puts a notice away', putNoticeAway, 'player', (w) => ({ campaignId: w.campaignId, kind: 'level', about: 'level-4' }), { table: 'player_marks' }),
  rowCase('a player archives a hook sent to the party', archiveHook, 'player', (w) => {
    w.fake.tables.hook_sends.push({
      id: 'send-bell', campaign_id: w.campaignId, pack_id: 'pack-weirs', hook_key: 'bell', actor_id: null, player_user_id: null, name: 'The bell', body: 'The ferry bell rings.', pays: '',
      clock_seconds: 0, undone: false, version: 1, created_by: w.gm.id, created_at: AT, kind: 'hook',
    });
    return { send: { id: 'send-bell', campaignId: w.campaignId, actorId: null, playerUserId: null } };
  }, { table: 'player_marks' }),
  rowCase('a player starts their Notes', writePlayerNotes, 'player', (w) => ({ campaignId: w.campaignId, body: 'The bell.', version: null }), { table: 'player_notes' }),
  rowCase('a player saves their Notes again', writePlayerNotes, 'player', (w) => {
    w.fake.tables.player_notes.push({ id: 'page-sam', campaign_id: w.campaignId, player_user_id: w.player.id, body: 'The bell.', undone: false, version: 1, created_at: AT, updated_at: AT });
    return { campaignId: w.campaignId, body: 'The bell, the rope.', version: 1 };
  }, { table: 'player_notes' }),
];
