// A vote called, with the row it answers (M8 of the Scene build, #1660; answeredRows.ts). Every name is invented (hard
// rule 2).
import type { CharacterRef } from '../../modules/characters/commands.ts';
import { callSceneVote } from '../../modules/expedition/sceneVotes.ts';
import { rowCase, type RowCase } from '../answeredRows.ts';

export const SCENE_VOTE_ROW_CASES: RowCase[] = [
  // Ash's player is in the party too, so the vote waits for them: a vote that has ended has no Undo.
  rowCase('the caller calls a vote', callSceneVote, 'player', (w) => {
    const other = w.fake.addPerson('robin@weirs.example', 'Robin');
    w.fake.addMember(w.campaignId, other, 'player', w.fake.addCharacter(w.campaignId, 'Ash', { ownerId: other }));
    w.fake.tables.campaigns.find((c) => c.id === w.campaignId)!.settings = { caller: w.wrenId };
    const caller: CharacterRef = { id: w.wrenId, campaignId: w.campaignId, ownerType: 'user', ownerUserId: w.player.id, approval: 'approved', archived: false };
    return { campaignId: w.campaignId, caller };
  }, { table: 'scene_votes' }),
];
