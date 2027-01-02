// A training request in Waiting for you on the Players tab and behind the GM's Notices (the level-up loop, LU10, #832;
// page 75, frame 75-D4, approved 2026-12-08, redrawn with the request in Notices and approved 2026-12-17; lu-17):
// "Wren asks to train for level 4", with whom, how long and what it costs from the purse, then Not yet and Allow. Allow takes the cost from the purse and starts the weeks (training.allow); Not yet answers No and
// leaves the purse (training.notYet). Each shows a toast with Undo; Allow's Undo returns the coin too, in one Undo
// (Francis, 11 Dec; trainingUndo.ts), as the log's Undo of the same line does.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import { possessive } from '../core/nameWords.ts';
import type { Db } from '../core/supabase.ts';
import { findLatestChange, undoLatest } from '../core/undo.ts';
import { allowTraining, notYetTraining } from '../modules/characters/levelUpData.ts';
import { loadTraining } from '../modules/characters/trainingData.ts';
import { undoAllowedTraining } from '../modules/characters/trainingUndo.ts';
import { answeredRow, undoAnswered } from './undoWords.ts';
import { coinLine, type Denomination } from '../modules/inventory/coinWords.ts';
import { coinNamesOf } from '../modules/inventory/purse.ts';
import type { Request } from '../modules/requests/requests.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Icon } from '../ui/icons.tsx';
import { useRefusal } from '../ui/refusal.tsx';
import { useErrorToast, useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import './Portrait.css';
import './TrainingSheet.css';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A training request's prompt, as training.ask writes it. */
export interface TrainingAsked {
  trainingId: string;
  level: number;
  weeks: number;
  cost: Record<string, number>;
  mentorName: string | null;
}

/** The prompt read; null when it isn't a training's. */
export function readTrainingPrompt(prompt: unknown): TrainingAsked | null {
  if (!isRecord(prompt) || typeof prompt.training !== 'string') return null;
  const cost = isRecord(prompt.cost) ? Object.fromEntries(Object.entries(prompt.cost).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0)) : {};
  return {
    trainingId: prompt.training,
    level: typeof prompt.level === 'number' ? prompt.level : 0,
    weeks: typeof prompt.weeks === 'number' ? prompt.weeks : 0,
    cost,
    mentorName: typeof prompt.mentorName === 'string' && prompt.mentorName ? prompt.mentorName : null,
  };
}

/** "Wren asks to train for level 4" (75-D4). */
export const trainingTitle = (who: string, asked: TrainingAsked | null) => (asked ? `${who} asks to train for level ${asked.level}` : `${who} asks to train`);

/** "With Dame Orrin, 3 weeks, 600 herons from Wren’s purse"; "Alone, 6 weeks, no cost" (75-D4). */
export function trainingLine(who: string, asked: TrainingAsked, coins: readonly Denomination[]): string {
  const whom = asked.mentorName ? `With ${asked.mentorName}` : 'Alone';
  const weeks = `${asked.weeks} ${asked.weeks === 1 ? 'week' : 'weeks'}`;
  const cost = Object.keys(asked.cost).length > 0 ? `${coinLine(coins, asked.cost)} from ${possessive(who)} purse` : 'no cost';
  return `${whom}, ${weeks}, ${cost}`;
}

export function TrainingRequestCard({
  db,
  user,
  campaignId,
  request,
  who,
  coins,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  request: Request;
  who: string;
  coins: readonly Denomination[];
  onChanged: () => void;
}) {
  const asked = readTrainingPrompt(request.prompt);
  const [busy, setBusy] = useState(false);
  const setProblem = useErrorToast();
  const show = useToast();
  // Sorted by 92-T (#1406): an error back while the tapped answer is on screen is said from it (92-8), else the error
  // toast (92-10); the answer itself takes the card away, so it keeps its toast with Undo (92-9); an Undo refused after
  // the card has gone keeps its error toast (92-10).
  const { tip, failed } = useRefusal();

  async function answer(allow: boolean, button: Element) {
    if (!asked || busy) return;
    setBusy(true);
    const training = await loadTraining(db, asked.trainingId);
    if (!training) {
      setBusy(false);
      return failed('Couldn’t read that training. Check your connection and try again.', button);
    }
    // Each coin's name in the setting's words, for a purse that can't pay (#1454).
    const names = coinNamesOf(coins);
    const done = allow ? await runCommand(registry, db, user, allowTraining, { training, names }) : await runCommand(registry, db, user, notYetTraining, { training });
    setBusy(false);
    if (!done.ok) return failed(done.message, button);
    onChanged();
    const on = answeredRow(done);
    if (allow) {
      show({
        text: `Allowed: ${possessive(who)} training for level ${asked.level}`,
        onUndo: () =>
          void (on ? findLatestChange(db, campaignId, allowTraining.name, user.id, on) : Promise.resolve({ kind: 'nothing' } as const)).then(async (found) => {
            if (found.kind !== 'found') return setProblem(found.kind === 'nothing' ? 'Nothing to undo.' : found.message);
            const back = await undoAllowedTraining(registry, db, user, campaignId, found.eventId, user.id);
            if (!back.ok) setProblem(back.message);
            onChanged();
          }),
      });
    } else {
      show({
        text: `Not yet, to ${who}`,
        onUndo: () =>
          void undoAnswered((row) => undoLatest(registry, db, user, campaignId, notYetTraining.name, row), on).then((back) => {
            if (back.kind === 'undone' && !back.result.ok) setProblem(back.result.message);
            onChanged();
          }),
      });
    }
  }

  return (
    <li className="training__row training__request">
      <span className="portrait portrait--small training__face" aria-hidden="true">
        {(who.trim().charAt(0) || '?').toUpperCase()}
      </span>
      <span className="training__mentor-words">
        <span className="training__mentor-name">{trainingTitle(who, asked)}</span>
        {asked && <span className="training__sub">{trainingLine(who, asked, coins)}</span>}
      </span>
      {/* Both plain: a list of requests has no main button (docs/06, The standard look; #2461). */}
      {/* One button group, icon left of each word (la-4, 09 la-1130-icon-left; page 75's redraw, 75-D4; #1330). */}
      <ButtonGroup className="training__answers">
        <button type="button" className="button-secondary" aria-busy={busy} onClick={(event) => void answer(false, event.currentTarget)}>
          <Icon name="cancel" size={20} />
          Not yet
        </button>
        <button type="button" className="button-secondary" aria-busy={busy} onClick={(event) => void answer(true, event.currentTarget)}>
          <Icon name="check-mark" size={20} />
          Allow
        </button>
      </ButtonGroup>
      {tip}
    </li>
  );
}
