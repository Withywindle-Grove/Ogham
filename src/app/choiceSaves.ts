// The saves of what a character chose for the next rest, one at a time (#1991). Each save is the whole list with no
// version, so two on their way at once could land in the wrong order and keep the older choice.
import { campaignStore, type CampaignStore } from '../core/campaignStore.ts';
import { NO_ANSWER, TAP_LIMIT } from '../core/commandQueue.ts';
import { failed, type CommandResult } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { firstSpellsOpen } from '../modules/characters/magicState.ts';
import type { CharacterPlay, PreparedSpell } from '../modules/characters/playState.ts';

type Choice = PreparedSpell[] | null;
/** Whose choice it is, and who saves it. */
export interface ChoiceOf {
  db: Db;
  userId: string;
  campaignId: string;
  characterId: string;
}

interface Saves {
  /** The newest save still on its way: kept through a close of Prepare. `ended`: whether it was saved. */
  underWay: { chosen: Choice; ended: Promise<boolean> } | null;
  /** The last choice saved, and when: a row read before that doesn't show it yet. */
  answered: { chosen: Choice; at: number } | null;
}

/** By the person's store of the campaign, which sign-out throws away (clearCampaignStores), and these with it. */
const kept = new WeakMap<CampaignStore, Map<string, Saves>>();
const storeOf = ({ db, userId, campaignId }: ChoiceOf) => campaignStore(db, userId, campaignId);
function savesOf(of: ChoiceOf): Saves {
  const byCharacter = kept.get(storeOf(of)) ?? new Map<string, Saves>();
  kept.set(storeOf(of), byCharacter);
  const saves = byCharacter.get(of.characterId) ?? { underWay: null, answered: null };
  byCharacter.set(of.characterId, saves);
  return saves;
}

const inWords = (choice: Choice) => choice && choice.map((p) => `${p.level}:${p.spell}${p.reversed ? ':reversed' : ''}`).join(' ');

/** The choice a row read just now holds. A first choice is ready at once, so it stands in the ready spells (fsr-1). */
export const choiceIn = (play: CharacterPlay): Choice => play.chosen ?? (firstSpellsOpen(play) ? play.prepared : null);

/**
 * What Prepare opens on. `chosen` is shown: the choice on its way, else the last one saved when the row on screen may
 * be from before it, else the row's own. `saved` is the last one known to be saved. `sure` is false when the row must
 * be read again to know, once the save on its way (`ended`) has answered.
 */
export function choiceAtOpening(of: ChoiceOf, play: CharacterPlay): { chosen: Choice; saved: Choice; sure: boolean; ended: Promise<boolean> | null } {
  const { underWay, answered } = savesOf(of);
  // Reads sent before the save have landed or failed by the end of the limit.
  const newer = answered && Date.now() - answered.at < TAP_LIMIT && inWords(answered.chosen) !== inWords(choiceIn(play)) ? answered : null;
  const saved = newer ? newer.chosen : play.chosen;
  return { chosen: underWay ? underWay.chosen : saved, saved, sure: !underWay && !newer, ended: underWay?.ended ?? null };
}

/** A save waits this long for its answer (pst-9), then its request is cancelled, so it can't land after the next one. */
async function withinLimit(send: (signal: AbortSignal) => Promise<CommandResult<unknown>>): Promise<CommandResult<unknown>> {
  const cancel = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const none = new Promise<CommandResult<unknown>>((done) => {
    timer = setTimeout(() => {
      cancel.abort();
      done(failed(NO_ANSWER));
    }, TAP_LIMIT);
  });
  return Promise.race([send(cancel.signal), none]).finally(() => clearTimeout(timer));
}

/** Sends a save of the choice once the one before it has answered; one still waiting at sign-out is never sent. */
export function inTurn(of: ChoiceOf, chosen: Choice, send: (signal: AbortSignal) => Promise<CommandResult<unknown>>): Promise<CommandResult<unknown>> {
  const saves = savesOf(of);
  const store = storeOf(of);
  const go = async () => {
    const result = storeOf(of) === store ? await withinLimit(send) : failed<unknown>(NO_ANSWER);
    if (result.ok) saves.answered = { chosen, at: Date.now() };
    return result;
  };
  const answer = saves.underWay ? saves.underWay.ended.then(go) : go();
  const mine = { chosen, ended: answer.then((result) => result.ok, () => false) };
  saves.underWay = mine;
  void mine.ended.then(() => {
    if (saves.underWay === mine) saves.underWay = null;
  });
  return answer;
}
