// What the scenarios of a watcher share (#2685; watchers.scenario.ts, watchersLimits.scenario.ts): a death and its Undo, a
// new character, and the group that the page is told its reader watches. Every name is invented.
import { toCharacterRef, type CharacterRef } from '../../modules/characters/commands.ts';
import { characterDies } from '../../modules/characters/dies.ts';
import type { Heron } from './heron.ts';
import type { CharacterHandle, Row } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';

export const refOf = (c: CharacterHandle): CharacterRef => ({ id: c.id, campaignId: c.campaignId, ownerType: 'user', ownerUserId: c.ownerId, approval: 'approved', archived: false });
/** The GM marks the character dead. */
export const dies = async (ctx: ScenarioContext, hero: CharacterHandle) => {
  const [row] = await ctx.stored('actors', { id: hero.id });
  await ctx.as('gm', characterDies, { character: toCharacterRef(row as unknown as Parameters<typeof toCharacterRef>[0]) });
};
export const undoDeath = async (ctx: ScenarioContext, hero: CharacterHandle) =>
  ctx.undo('gm', { campaignId: hero.campaignId, eventId: await newestLine(ctx, { campaignId: hero.campaignId, table: 'actors', id: hero.id }, 'character.die') });
export const ownNew = (ctx: ScenarioContext, h: Heron, owner: 'playerA' | 'playerB', name: string, values: Row = {}) => ctx.build.character(h.campaign, { owner, name, ...values });

/** The group that the page is told this person watches, the same in each of its three reads; null for none. */
export const watches = (ctx: ScenarioContext, who: Who, campaign: string, asPlayer?: Who): Promise<number | null> =>
  ctx.read(who, async (db) => {
    const { data, error } = await db.rpc('watched_group', { campaign, ...(asPlayer ? { as_player: ctx.who(asPlayer).userId } : {}) });
    if (error) throw new Error(error.message);
    if (asPlayer || who === 'outsider') return data;
    for (const read of ['scene_for_players', 'scene_now_for_players'] as const) {
      const scene = (await db.rpc(read, { campaign })).data as { parts?: { my_member?: Row[] } } | null;
      const told = scene?.parts?.my_member?.[0]?.watches ?? null;
      if (told !== data) throw new Error(`${read} says ${String(told)}, public.watched_group ${String(data)} (${ctx.side})`);
    }
    return data;
  });

/** A read without what moves with the clock or the count of changes. */
export const withoutClock = <T>(read: T): T => JSON.parse(JSON.stringify(read).replace(/"(tick|version|updated_at)":("[^"]*"|\d+)/g, '"$1":0')) as T;
