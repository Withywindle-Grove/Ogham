// A request to switch characters taken back, and the GM's two answers, each with the row it answers (PM4 of the Player
// tab, #1827; answeredRows.ts). Every name is invented (hard rule 2).
import { approveCharacterSwitch, refuseCharacterSwitch, takeBackCharacterSwitch, type CharacterSwitch } from '../../modules/characters/characterSwitch.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** On an expedition: Sam, who plays Wren, has asked for Moss. */
const asked = (w: RowWorld): { request: CharacterSwitch } => {
  const { tables } = w.fake;
  const moss = w.fake.addCharacter(w.campaignId, 'Moss', { ownerId: w.player.id });
  const at = new Date().toISOString();
  tables.expeditions.push({
    id: 'expedition-1', campaign_id: w.campaignId, session_id: null, mode: 'dungeon', started_at: 0, ended_at: null, who_went: [], summary: null, started_by: null, undone: false, version: 1, created_at: at, updated_at: at,
  });
  tables.character_switches.push({
    id: 'switch-1', campaign_id: w.campaignId, player_user_id: w.player.id, actor_id: moss, expedition_id: 'expedition-1', status: 'waiting', end_reason: null, answered_by: null, answered_at: null,
    undone: false, version: 1, created_at: at, updated_at: at,
  });
  return { request: { id: 'switch-1', campaignId: w.campaignId, playerUserId: w.player.id, actorId: moss, status: 'waiting', endReason: null, createdAt: at, version: 1 } };
};

const on = { table: 'character_switches' };
export const CHARACTER_SWITCH_ROW_CASES: RowCase[] = [
  rowCase('a player takes back a request to switch characters', takeBackCharacterSwitch, 'player', asked, on),
  rowCase("the GM says yes to a player's switch", approveCharacterSwitch, 'gm', asked, on),
  rowCase("the GM says no to a player's switch", refuseCharacterSwitch, 'gm', asked, on),
];
