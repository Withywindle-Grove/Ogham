// The world of a waking in a town (#2274; townHeal.scenario.ts, townHealUndo.scenario.ts, townHealHidden.scenario.ts,
// townPrepare.scenario.ts): rests.ts, with wounds, and the reads and the two commands of the morning. Every name is invented.
import { setHp } from '../../modules/characters/hp.ts';
import type { PreparedSpell } from '../../modules/characters/playState.ts';
import { healInTown, loadWaking, prepareInTown, type TownSpells, type Waking, type WakingOutcome } from '../../modules/requests/townHeal.ts';
import { buyerOf, refusal } from './buying.ts';
import { clockTo, dawn } from './dawns.ts';
import type { Inns } from './inns.ts';
import { atBed, rests } from './rests.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';

/** A change of hit points by hand, at the table. */
export const hurt = (ctx: ScenarioContext, m: Inns, hpCurrent: number, { who = 'playerA' as Who, character = m.h.wren } = {}): Promise<number> =>
  ctx.as(who, setHp, { character: { ...buyerOf(character), ownerType: 'user', approval: 'approved', archived: false }, hpCurrent });
/** Wren, with these hit points of 6, has slept until dawn. */
export async function woken(ctx: ScenarioContext, hp: number, world: Parameters<typeof atBed>[1] = {}): Promise<Inns> {
  const m = await atBed(ctx, world);
  if (hp !== 6) await hurt(ctx, m, hp);
  await rests(ctx, m, 'sleep');
  await clockTo(ctx, m, dawn(1));
  return m;
}
export const wakingOf = (ctx: ScenarioContext, m: Inns, who: Who = 'playerA', character: CharacterHandle = m.h.wren): Promise<Waking | null> =>
  ctx.read(who, async (db) => {
    const read = await loadWaking(db, { campaignId: m.h.campaign.id, who: character.id });
    if (!read) throw new Error(`The waking could not be read (${ctx.side})`);
    return read.waking;
  });
/** What waits, in short: hit points, each heal, and whether spells can be prepared. */
export const waits = async (ctx: ScenarioContext, m: Inns, who?: Who): Promise<unknown[] | null> => {
  const waking = await wakingOf(ctx, m, who);
  return waking && [waking.hp, waking.heals.map((h) => [h.what, h.at, h.heal]), waking.prepare];
};
/** Heals by every row that is read, each die with `roll`. */
export const heals = async (ctx: ScenarioContext, m: Inns, roll: number | null = null, who: Who = 'playerA'): Promise<WakingOutcome> => {
  const open = (await wakingOf(ctx, m, who))!.heals;
  return ctx.as(who, healInTown, { guest: buyerOf(m.h.wren), rolls: Object.fromEntries(open.map((h) => [h.id, typeof h.heal === 'string' ? roll : null])) });
};
/** The same, which must go through: the row's id. */
export const healed = async (ctx: ScenarioContext, m: Inns, roll?: number | null, who?: Who): Promise<string> => {
  const done = await heals(ctx, m, roll, who);
  if (!done.done) throw new Error(`Not healed (${ctx.side}): ${done.message}`);
  return done.gainId;
};
export const hpOf = async (ctx: ScenarioContext, m: Inns): Promise<unknown> => (await ctx.stored('actors', { id: m.h.wren.id }))[0]!.hp_current;

export const LAMP: PreparedSpell = { spell: 'mire-lamp', level: 1 };
export const HUSH: PreparedSpell = { spell: 'reed-hush', level: 1 };
export const prepares = (ctx: ScenarioContext, m: Inns, chosen: PreparedSpell[] | null, { who = 'playerA' as Who, slots = [2], ...more }: { who?: Who } & Partial<Pick<TownSpells, 'slots' | 'glimmers' | 'limits'>> = {}): Promise<WakingOutcome> =>
  ctx.as(who, prepareInTown, { guest: buyerOf(m.h.wren), chosen, slots, ...more });
export const prepared = async (...how: Parameters<typeof prepares>): Promise<string> => {
  const done = await prepares(...how);
  if (!done.done) throw new Error(`Not prepared (${how[0].side}): ${done.message}`);
  return done.gainId;
};
/** Wren's spells as they are kept: ready, chosen, cast, rested once. */
export const spellsOf = async (ctx: ScenarioContext, m: Inns): Promise<unknown[] | null> => {
  const [play] = await ctx.stored('character_play', { actor_id: m.h.wren.id });
  return play ? [play.prepared, play.chosen ?? null, play.spells_cast, play.rested_once] : null;
};
/** Undo of that healing or preparation, on its row: null, or why not. */
export const undoWaking = async (ctx: ScenarioContext, who: Who, m: Inns, gainId: string, type: 'town.heal' | 'town.prepareSpells' = 'town.heal'): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'town_rest_gains', id: gainId }, type) }));
};
