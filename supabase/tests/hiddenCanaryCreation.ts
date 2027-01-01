// The coin and the shopping of a character's creation, for the hidden-values canary: numbers 180 and 181 of SCENE_SECRETS
// (hiddenCanaryScene.ts). They are the player's and the GM's. An approved character's row holds none of it
// (private.creation_kept does), and no log line that every member reads does. Every name is invented.
import { expect } from 'vitest';
import { reviewCharacter, toCharacterRef } from '../../src/modules/characters/commands.ts';
import { numberMark } from './hiddenCanaryLater.ts';
import type { SceneSecret, SceneTools } from './hiddenCanaryScene.ts';
import { must } from './world.ts';

const BOUGHT = 'Cloak Q7Z0180';

export const CREATION_SECRETS: Record<number, SceneSecret> = {
  180: { what: "what a character bought at creation, approved, changed by the GM, then sent back", told: ['B'], tells: 'table actors, column creation', gm: 'table actors, column creation' },
  // Its player reads the coin in the purse; the creation record of an approved character tells it to nobody.
  181: { what: "the starting coin of an approved character", told: ['B'], tells: 'table purses, column coins', never: /creation/, gm: 'table purses, column coins' },
};

/** Two characters of player B's, each approved, and its record saved whole by the GM after that. One is sent back. */
export async function keepCreationSecrets({ world, did }: SceneTools): Promise<void> {
  const { campaignId, gm, playerB } = world;
  const rowOf = async (id: string) => must(await world.admin.from('actors').select('*').eq('id', id).single());
  const refOf = async (id: string) => toCharacterRef((await rowOf(id)) as never);
  const approved = async (name: string, creation: Record<string, unknown>) => {
    const values = { campaign_id: campaignId, kind: 'pc', name, owner_type: 'user', owner_user_id: playerB.id, approval: 'pending', creation };
    const id = must(await world.admin.from('actors').insert(values as never).select('id').single()).id as string;
    await did(gm, reviewCharacter, { character: await refOf(id), decision: 'approved' as const });
    // As a page that was open before the approval sends it: the private parts too. This change has a log line.
    const saved = await gm.db.from('actors').update({ creation: { ...creation, spellList: 'tide-songs' } as never }).eq('id', id).select('id');
    expect(saved.error, `the GM's change of ${name}`).toBeNull();
    return id;
  };
  const sent = await approved('Pell', { method: 'guided', bought: [{ id: 'canary-cloak', name: BOUGHT, price: 3 }] });
  await approved('Moss', { method: 'guided', startingMoney: numberMark(181) });
  await did(gm, reviewCharacter, { character: await refOf(sent), decision: 'rejected' as const, note: 'A longer story, please.' });
}
