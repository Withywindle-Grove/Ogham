// A suggestion sent, and one passed on, each with the row it answers (M8 part 2 of the Scene build, #1661;
// answeredRows.ts). Every name is invented (hard rule 2).
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { passOnSceneSuggestion, sendSceneSuggestion } from '../../modules/expedition/sceneSuggestions.ts';
import { rowCase, type RowCase, type RowWorld } from '../answeredRows.ts';

/** Wren, the player's own, as the party's caller. */
const callerIn = (w: RowWorld): CharacterRef => {
  w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.settings = { caller: w.wrenId };
  return { id: w.wrenId, campaignId: w.campaignId, ownerType: 'user', ownerUserId: w.player.id, approval: 'approved', archived: false };
};

export const SCENE_SUGGESTION_ROW_CASES: RowCase[] = [
  rowCase('a player suggests a wait', sendSceneSuggestion, 'player', (w) => ({ character: callerIn(w), what: { kind: 'wait' as const, wait: 'dusk' as const } }), { table: 'scene_suggestions' }),
  rowCase("the caller passes another player's suggestion on", passOnSceneSuggestion, 'player', (w) => {
    const other = w.fake.addPerson('robin@weirs.example', 'Robin');
    const ash = w.fake.addCharacter(w.campaignId, 'Ash', { ownerId: other });
    w.fake.addMember(w.campaignId, other, 'player', ash);
    // As the send leaves it: with the caller.
    const at = new Date().toISOString();
    w.fake.tables.scene_suggestions.push({
      id: 'suggestion-ash', campaign_id: w.campaignId, player_user_id: other, actor_id: ash, kind: 'wait', rest_length: null, wait_for: 'dusk', route_id: null, way_by: null, grid_id: null, path: null, doors: null, feet: null,
      to_gm: false, passed_by: null, passed_at: null, ended_at: null, ended_by: null, undone: false, created_at: at, updated_at: at,
    });
    return { suggestion: { id: 'suggestion-ash', campaignId: w.campaignId, mine: false }, caller: callerIn(w) };
  }, { table: 'scene_suggestions' }),
];
