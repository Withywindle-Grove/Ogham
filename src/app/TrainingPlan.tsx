// Plan training from the level notice (the level-up loop, LU10, #832; page 75, 75-D1 to D3, P3, P4; lu-16, lu-17):
// reads what the training sheet needs that the Player tab doesn't hold (the mentors the GM has shown, the purse), then
// draws the sheet; Ask the GM runs training.ask and shows a toast with Undo (the ask is marked undone, never removed).
// While the reads run the sheet's place shows still bars; a read that fails says so, with Try again.
import { useEffect, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { answeredRow, undoAnswered } from './undoWords.ts';
import { askTraining, type LevellingCharacter } from '../modules/characters/levelUpData.ts';
import { loadMentors } from '../modules/characters/trainingData.ts';
import { trainingCoinOf, type TrainingMentor } from '../modules/characters/training.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { loadPurse } from '../modules/inventory/purse.ts';
import type { RequirementGate } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { TrainingSheet, type TrainingPlan } from './TrainingSheet.tsx';

/** The mentors the GM has shown, as the player reads them (a player reads no other: hard rule 5). Null on a failed read. */
export async function loadShownMentors(db: Db, campaignId: string): Promise<TrainingMentor[] | null> {
  const mentors = await loadMentors(db, campaignId);
  return mentors
    ? mentors.filter((m) => m.shown && !m.undone).map((m) => ({ id: m.id, name: m.name, classes: m.classes, level: m.level, trainsTo: m.trainsTo, place: m.place }))
    : null;
}

/** The plan's words from the setting: the class's name, every class's name, the coin. */
export function planFromSetting(setting: CampaignSetting, classRef: string | null): Pick<TrainingPlan, 'className' | 'classNames' | 'coin'> {
  const all = setting.all ?? [];
  const classes = all.filter((e) => e.kind === 'class');
  return {
    className: entryByRef(all, 'class', classRef)?.name ?? 'your class',
    classNames: new Map(classes.map((e) => [e.packEntryId, e.name] as const)),
      coin: trainingCoinOf(setting.rulesSets, denominationsOf(setting.rulesSets)),
  };
}

/** The training sheet with its reads: `onBack` returns to the gate's pop-up, `onDone` closes both once asked. */
export function TrainingPlanHost({
  db,
  user,
  character,
  name,
  classRef,
  setting,
  rule,
  level,
  source,
  onBack,
  onDone,
}: {
  db: Db;
  user: CurrentUser;
  character: LevellingCharacter;
  name: string;
  classRef: string | null;
  setting: CampaignSetting;
  rule: RequirementGate;
  level: number;
  source: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const [read, setRead] = useState<{ mentors: TrainingMentor[]; purse: Record<string, number> } | 'failed' | null>(null);
  const [tries, setTries] = useState(0);
  const show = useToast();
  useEffect(() => {
    let current = true;
    void Promise.all([loadShownMentors(db, character.campaignId), loadPurse(db, character.campaignId, character.id)]).then(
      ([mentors, purse]) => current && setRead(mentors ? { mentors, purse: { ...(purse ?? {}) } } : 'failed'),
      () => current && setRead('failed'),
    );
    return () => {
      current = false;
    };
  }, [db, character.campaignId, character.id, tries]);
  const title = `Training for level ${level}`;
  if (read === null) {
    return (
      <Dialog label={title} bookHeading onClose={onBack}>
        <SkeletonRows rows={3} label="Reading the mentors and the purse" />
      </Dialog>
    );
  }
  if (read === 'failed') {
    return (
      <Dialog label={title} bookHeading onClose={onBack}>
        <p className="reading" role="alert">
          Couldn’t read the mentors or the purse. Check your connection and try again.
        </p>
        <div className="dialog__actions">
          <button type="button" className="button-secondary" onClick={() => setTries((n) => n + 1)}>
            Try again
          </button>
        </div>
      </Dialog>
    );
  }
  const words = planFromSetting(setting, classRef);
  const plan: TrainingPlan = { rule, level, name, classId: classRef, ...words, mentors: read.mentors, purse: words.coin ? (read.purse[words.coin.key] ?? 0) : 0, source };
  return (
    <TrainingSheet
      plan={plan}
      onClose={onBack}
      onAsk={async (ask) => {
        const done = await runCommand(registry, db, user, askTraining, { character, level, weeks: ask.weeks, cost: ask.cost, ...(ask.mentorId ? { mentorId: ask.mentorId } : {}), text: ask.text });
        if (!done.ok) return done.message;
        onDone();
        const on = answeredRow(done);
        show({ text: `Asked the GM to train for level ${level}`, onUndo: () => void undoAnswered((row) => undoLatest(registry, db, user, character.campaignId, askTraining.name, row), on) });
        return null;
      }}
    />
  );
}
