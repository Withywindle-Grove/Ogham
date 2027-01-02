// What a character's purse holds, as the database keeps it (#2269; innPopUp.test.tsx).
import type { CharacterHandle } from './scenarios/sceneBuilder.ts';
import type { ScenarioContext } from './scenarios/scenario.ts';

export const purseIn = async (ctx: ScenarioContext, who: CharacterHandle): Promise<unknown> => (await ctx.stored('purses', { actor_id: who.id })).map((purse) => purse.coins);
