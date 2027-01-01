// The world of leaving a town with a room (#2272; townLeaving.scenario.ts, townLeavingUndo.scenario.ts,
// townLeavingHidden.scenario.ts): dawns.ts at noon of the third day, and the party that starts for the hut. Every name is
// invented.
import { startExpedition } from '../../modules/expedition/play.ts';
import { answerLeaving, loadRoomsLeft, type LeavingOutcome, type RoomLeft } from '../../modules/requests/townLeaving.ts';
import type { Coins } from '../../modules/requests/townShops.ts';
import { buyerOf, refusal } from './buying.ts';
import { moveOn } from './heron.ts';
import type { Inns } from './inns.ts';
import { endTrip } from './inTown.ts';
import type { CharacterHandle } from './sceneBuilder.ts';
import { newestLine, type ScenarioContext, type Who } from './scenario.ts';

/** Everybody leaves the town for the hut. */
export const allLeave = (ctx: ScenarioContext, m: Inns) => ctx.as('gm', startExpedition, { campaignId: m.h.campaign.id, mode: 'wilderness', placeId: m.hut.id });
/** The party is in the town again, and its expedition ended there. */
export async function comeBack(ctx: ScenarioContext, m: Inns): Promise<void> {
  await moveOn(ctx, m.h, m.market, 1);
  await endTrip(ctx, m);
}

/** The open questions that a person reads. */
export const questions = (ctx: ScenarioContext, who: Who, m: Inns, asPlayer?: Who): Promise<RoomLeft[]> =>
  ctx.read(who, async (db) => {
    const read = await loadRoomsLeft(db, m.h.campaign.id, asPlayer ? ctx.who(asPlayer).userId : undefined);
    if (!read) throw new Error(`The rooms left could not be read (${ctx.side})`);
    return read;
  });
/** The same, short: the room, how it is paid, the price and the nights. */
export const asked = async (ctx: ScenarioContext, who: Who, m: Inns, asPlayer?: Who): Promise<unknown[]> => (await questions(ctx, who, m, asPlayer)).map((q) => [q.name, q.pay, q.price, q.nights]);
export const theQuestion = async (ctx: ScenarioContext, m: Inns): Promise<RoomLeft> => {
  const [question] = await questions(ctx, 'gm', m);
  if (!question) throw new Error(`No question is open (${ctx.side})`);
  return question;
};

export const answer = (ctx: ScenarioContext, who: Who, question: Pick<RoomLeft, 'id' | 'price'>, nights: number, character: CharacterHandle, price: Coins = question.price): Promise<LeavingOutcome> =>
  ctx.as(who, answerLeaving, { guest: buyerOf(character), questionId: question.id, nights, price });
/** An answer that must go through: its row's id. */
export async function answered(ctx: ScenarioContext, who: Who, m: Inns, nights: number): Promise<string> {
  const done = await answer(ctx, who, await theQuestion(ctx, m), nights, m.h.wren);
  if (!done.bought) throw new Error(`Not answered (${ctx.side}): ${done.message}`);
  return done.answerId;
}

/** Undo of an answer, or of the newest Undo on its row: null, or why not. */
export const undoAnswer = async (ctx: ScenarioContext, who: Who, m: Inns, id: string, type = 'lodging.answerLeaving'): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  return refusal(ctx.undo(who, { campaignId, eventId: await newestLine(ctx, { campaignId, table: 'town_leavings', id }, type) }));
};
/** Undo of the newest Start expedition: null, or why not. */
export const undoStart = async (ctx: ScenarioContext, m: Inns): Promise<string | null> => {
  const campaignId = m.h.campaign.id;
  const lines = (await ctx.stored('events', { campaign_id: campaignId, target_table: 'expeditions', type: 'expedition.start' })).sort((a, b) => Number(b.seq) - Number(a.seq));
  return refusal(ctx.undo('gm', { campaignId, eventId: String(lines[0]!.id) }));
};
/** Who shares a room now, by first name. */
export const sharing = async (ctx: ScenarioContext, room: string): Promise<number> => (await ctx.stored('town_room_shares', { room_id: room })).filter((s) => !s.undone && (s.ended_by ?? null) === null).length;
