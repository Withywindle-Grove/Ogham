// The level notice on the Player tab (the level-up loop, LU9, #831; docs/specs/level-up-loop.md, "The screens", LU9;
// page 75, frames 75-C1, C2, C3 and G4, approved 2026-12-08; rulings lu-13 to lu-15, lu-29):
//   useLevelNotice: the notice for the Notices box, from the gate reader (`levelGateOf`), and its pop-up. The facts the
//     sheet doesn't hold (the given levels, the trainings, the campaign's mode, switch and clock) are read only while the
//     character has the XP for its next level (a given level raises the XP to it), so a tap on the Player tab of a
//     character who isn't ready sends no request for it (scripts/perf-count.mjs).
//   LevelPopUp: the notice's book pop-up. Ready (75-C2): one line and Level up. Held (75-C1): a row a need, ticked or
//     empty, with the open book where the gate has words, the rule's own words and page; in downtime with the training
//     still to plan, Plan training (75-C3). Given (75-G4): the GM's reason in italics, the XP line, Level up.
// Level up opens the level-up preview (LU11, #833; `LevelUpPreview`) for the next level; its Confirm closes back here,
// and the notice reads the gate again for the level after, if one waits (review of #1049, Important 1). Plan training opens the
// training sheet (LU10, #832; 75-D1 to D3) in the pop-up's place; ✕ there comes back. While a training runs (LU10;
// 75-D5) the notice says the week, and its pop-up the weeks as segments. A training the GM answered Not yet is read as
// none, so Plan training is offered again. Pop-ups opened from inside keep their own form.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import type { FieldDefinition } from '../modules/characters/fields.ts';
import { levelGateOf } from '../modules/characters/levelGate.ts';
import { loadLevelFacts, type LevelFacts } from '../modules/characters/levelFacts.ts';
import { loadClosedAsks, loadMentorPlace } from '../modules/characters/trainingData.ts';
import { levelGatesOf } from '../modules/library/levelUpRules.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { packAndPage } from '../modules/library/sourceTitles.ts';
import { levelsWaiting } from '../modules/characters/levelUpPreview.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { DiceWords } from '../ui/dice.tsx';
import { Icon } from '../ui/icons.tsx';
import { InfoWords, RULE_SOURCE_TITLE } from '../ui/InfoWords.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import { levelNoticeOf, waitingLevelOf, type LevelNotice, type NeedRow, type RunningTraining, type WaitingLevel } from './levelNotice.ts';
import type { LevelUpCharacter } from './levelUpPickers.tsx';
import { LevelUpPreview } from './LevelUpPreview.tsx';
import type { SpellListBy } from './SpellListPick.tsx';
import { TrainingPlanHost } from './TrainingPlan.tsx';
import { LEVEL_NOTICE_KEY, type Notice } from './player/NoticesSheet.tsx';
import type { LevelTile } from './playersNotices.ts';
import { xpPackName } from './usePartyXp.ts';
import './LevelNotice.css';

/** What Plan training says where the sheet can't open (LU10): training is asked by the character's own player only. */
export const PLAN_TRAINING_LATER = { title: 'Training can’t be planned here', why: 'Only the character’s own player plans training and asks the GM, from their Player tab.' };

/** A class's XP table's rows (`levels: [{ level, xp }]`), whole numbers only; null without a table. */
function xpLevelsOf(table: unknown): { level: number; xp: number }[] | null {
  const levels = typeof table === 'object' && table !== null ? (table as { levels?: unknown }).levels : undefined;
  if (!Array.isArray(levels)) return null;
  return levels.flatMap((r: unknown) => {
    const row = r as { level?: unknown; xp?: unknown } | null;
    return row && typeof row.level === 'number' && typeof row.xp === 'number' ? [{ level: row.level, xp: row.xp }] : [];
  });
}

/**
 * The level notice and the pop-up its one tap opens, or none: while the character isn't ready, the facts are unread or
 * couldn't be read, or `active` is false (the Player tab isn't showing). `readKey` changes when they should be read
 * again (a line about levels, trainings, mentors, requests or the campaign's time, `useLevelVersion`; Try again), and
 * so does the character's level. `tile`: the same notice as the Scene's tile (#1689; 97-P1), whose tap opens the level-up
 * preview when nothing else is asked (75-E1), else the pop-up. `waiting`: the same for the new Player tab's level tile
 * (#1842), whose tap opens the preview once every need is met, else the pop-up; `experience`: what that tab draws for the
 * needs' experience row, whose tap opens it. Left out, the row opens nothing.
 */
export function useLevelNotice({
  db,
  user,
  character,
  setting,
  xpTable,
  highest = null,
  weekSeconds,
  active,
  readKey,
  fieldDefs,
  experience,
  listBy,
}: {
  db: Db;
  /** Who asks, for Plan training's sheet (LU10); absent: Plan training says why it can't open. */
  user?: CurrentUser;
  /** The character; what the level-up preview reads beside it (`LevelUpCharacter`), where the caller has it. */
  character: Pick<MyCharacter, 'id' | 'campaignId' | 'name' | 'level' | 'xp'> & Partial<Omit<LevelUpCharacter, 'name' | 'level'>> & Partial<Pick<MyCharacter, 'ownerUserId'>>;
  setting: CampaignSetting | null;
  xpTable: unknown;
  /** The highest level (#2635): over it only a level the GM gave is waiting. */
  highest?: number | null;
  weekSeconds: number | null;
  active: boolean;
  readKey: unknown;
  /** The campaign's sheet fields, for the level's trait-list pick (#1352); left out, the pick stays off the sheet. */
  fieldDefs?: readonly FieldDefinition[];
  experience?: ExperienceOf | undefined;
  /** Who picks a missing spell list on the level page (#2575). */
  listBy?: SpellListBy;
}): { notice: Notice | null; tile: LevelTile | null; waiting: (WaitingLevel & { open: () => void }) | null; popUp: ReactNode } {
  const xpLevels = useMemo(() => xpLevelsOf(xpTable), [xpTable]);
  const nextXp = xpLevels?.find((r) => r.level === character.level + 1)?.xp ?? null;
  const xp = character.xp ?? 0;
  const enough = active && nextXp !== null && xp >= nextXp;
  const [facts, setFacts] = useState<NoticeFacts | null>(null);
  const [open, setOpen] = useState(false);
  // Level up (LU11): the preview, over the Player tab, until it is closed (the level keeps waiting, lu-25).
  const [levelling, setLevelling] = useState(false);
  // The level just taken here, until the character reloads at it (review of #1049 delta, nit 4): the notice doesn't
  // offer it meanwhile. Its toast's Undo lets it go at once.
  const [taken, setTaken] = useState<number | null>(null);
  if (taken !== null && character.level >= taken) setTaken(null);
  const levelUpCharacter = useMemo(
    (): LevelUpCharacter => ({ name: character.name, level: character.level, hpMax: character.hpMax ?? null, fields: character.fields ?? {}, creation: character.creation ?? null, classRef: character.classRef ?? null, raceRef: character.raceRef ?? null, expertise: character.expertise, spellBook: character.spellBook ?? [] }),
    [character.name, character.level, character.hpMax, character.fields, character.creation, character.classRef, character.raceRef, character.expertise, character.spellBook],
  );
  useEffect(() => {
    if (!enough) return;
    let current = true;
    void loadLevelFacts(db, character.campaignId, character.id)
      .then((read) => (read ? withAnswers(db, read) : null))
      .then(
        (read) => current && setFacts(read),
        () => current && setFacts(null),
      );
    return () => {
      current = false;
    };
  }, [db, character.campaignId, character.id, character.level, enough, readKey]);
  const gate = useMemo(() => {
    if (!enough || !facts || !setting) return null;
    const read = levelGateOf({
      level: character.level,
      xp,
      xpLevels,
      gates: levelGatesOf(setting.rulesSets).gates,
      choices: setting.choices ?? {},
      levelUpWhen: facts.levelUpWhen,
      phase: facts.phase,
      trainings: facts.trainings,
      given: facts.given,
      now: facts.now,
      weekSeconds,
    });
    return highest !== null && character.level >= highest && !read?.given ? null : read;
  }, [enough, facts, setting, character.level, xp, xpLevels, weekSeconds, highest]);
  const view = useMemo(() => (gate ? levelNoticeOf(gate, character.name, facts?.running ?? null) : null), [gate, character.name, facts]);
  if (!view || !gate || taken === character.level + 1) return { notice: null, tile: null, waiting: null, popUp: null };
  const levelUp = () => {
    setOpen(false);
    setLevelling(true);
  };
  const levels = levelsWaiting(character.level, xp, xpLevels ?? []).filter((l) => highest === null || l <= highest);
  const preview =
    levelling && setting ? (
      <LevelUpPreview
        setting={setting}
        character={levelUpCharacter}
        levels={levels.length > 0 ? levels : [character.level + 1]}
        {...(user ? { taking: { db, user, who: { id: character.id, campaignId: character.campaignId, ownerUserId: character.ownerUserId ?? null }, needsMet: gate.ready, onTaken: setTaken, ...(listBy ? { listBy } : {}), ...(fieldDefs ? { fieldDefs } : {}) } } : {})}
        onClose={() => setLevelling(false)}
      />
    ) : null;
  const sourceOf = (source: string | null) => (source && setting ? packAndPage(xpPackName(setting), source) : null);
  // Plan training's sheet (LU10): the training still to plan, for a character the signed-in player can ask for.
  const planRule = view.plan ?? null;
  const trainingSheet =
    planRule && user && setting && character.ownerUserId === user.id
      ? (back: () => void, done: () => void) => (
          <TrainingPlanHost
            db={db}
            user={user}
            character={{ id: character.id, campaignId: character.campaignId, ownerUserId: character.ownerUserId ?? null }}
            name={character.name}
            classRef={character.classRef ?? null}
            setting={setting}
            rule={planRule}
            level={character.level + 1}
            source={sourceOf(planRule.source)}
            onBack={back}
            onDone={done}
          />
        )
      : undefined;
  const notice: Notice = {
    key: LEVEL_NOTICE_KEY,
    title: view.title,
    body: view.lead,
    quick: { words: view.action, heard: `${view.action}, open it`, run: () => setOpen(true) },
    action: <LevelNoticeAction view={view} sourceOf={sourceOf} onLevelUp={levelUp} trainingSheet={trainingSheet} experience={experience} />,
  };
  // What it waits on is in the tile's key: a level put away while it waited is a new tile once it is ready.
  const stage = gate.given ? 'given' : gate.ready ? 'ready' : view.progress ? 'training' : 'waits';
  const tile: LevelTile = {
    about: `${character.id}:${gate.level}:${stage}`,
    title: stage === 'ready' ? `Level ${gate.level} is ready` : view.popTitle,
    open: stage === 'ready' ? levelUp : () => setOpen(true),
  };
  const waiting = { ...waitingLevelOf(gate), open: gate.ready ? levelUp : () => setOpen(true) };
  return { notice, tile, waiting, popUp: preview ?? (open ? <LevelPopUp view={view} sourceOf={sourceOf} onLevelUp={levelUp} trainingSheet={trainingSheet} experience={experience} onClose={() => setOpen(false)} /> : null) };
}

/** The facts the notice reads: the gate reader's, and the training under way's mentor (75-D5). */
type NoticeFacts = LevelFacts & { running: RunningTraining | null };

/** The Experience pop-up, opened over the gate pop-up from its experience row (#1842; 99-P34). */
type ExperienceOf = (onClose: () => void) => ReactNode;

/** Plan training's sheet, drawn in the gate pop-up's place: `back` returns to the pop-up, `done` closes both. */
type TrainingSheetOf = (back: () => void, done: () => void) => ReactNode;

/**
 * The facts with each asked training's answer read (LU10): one the GM answered Not yet, or whose request was withdrawn
 * or undone, is no training (a new ask is let through, lu-17); and the running training's mentor, where to find them.
 */
async function withAnswers(db: Db, facts: LevelFacts): Promise<NoticeFacts> {
  const asked = facts.trainings.filter((t) => t.state === 'asked' && t.requestId);
  const running = facts.trainings.find((t) => t.state === 'allowed') ?? null;
  const [closed, place] = await Promise.all([loadClosedAsks(db, asked.map((t) => t.requestId!)), running?.mentorId ? loadMentorPlace(db, running.campaignId, running.mentorId) : Promise.resolve('')]);
  return {
    ...facts,
    trainings: facts.trainings.filter((t) => !(t.state === 'asked' && t.requestId && closed.has(t.requestId))),
    running: running ? { mentorName: running.mentorName, place } : null,
  };
}

/** The notice's button inside the Notices sheet: its pop-up opens over the sheet, in its own form. */
function LevelNoticeAction({ view, sourceOf, onLevelUp, trainingSheet, experience }: { view: LevelNotice; sourceOf: (source: string | null) => string | null; onLevelUp: () => void; trainingSheet?: TrainingSheetOf; experience?: ExperienceOf | undefined }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
        {view.action}
      </button>
      {open && (
        <SheetScope.Provider value={false}>
          <LevelPopUp
            view={view}
            sourceOf={sourceOf}
            onLevelUp={() => {
              setOpen(false);
              onLevelUp();
            }}
            trainingSheet={trainingSheet}
            experience={experience}
            onClose={() => setOpen(false)}
          />
        </SheetScope.Provider>
      )}
    </>
  );
}

/** One need (75-C1): ticked or empty, its words and where it stands, the open book where the gate has words. */
function NeedLine({ need, onRules }: { need: NeedRow; onRules: () => void }) {
  return (
    <li className="level-notice__need level-need">
      <span className={`level-need__mark${need.met ? ' level-need__mark--met' : ''}`} role="img" aria-label={need.met ? 'Done' : 'Still needed'}>
        {need.met && <Icon name="tick" size={16} />}
      </span>
      <span className="level-need__words">
        <b className="level-need__name">{need.words}</b>
        {need.sub && (
          <span className="level-need__sub">
            <DiceWords>{need.sub}</DiceWords>
          </span>
        )}
      </span>
      {need.rules ? (
        <RuleBookButton label={`Rules for ${need.rules.title.toLowerCase()}`} onOpen={onRules} />
      ) : (
        <span />
      )}
    </li>
  );
}

/** The experience's need where its tap opens the Experience pop-up (#1842; ptb-27): the same row, one button, a chevron last. */
function ExperienceLine({ need, onOpen }: { need: NeedRow; onOpen: () => void }) {
  return (
    <li className="level-notice__need">
      <button type="button" className="level-need level-need--opens" aria-label={`${need.words}, done, ${need.sub}: open Experience`} onClick={onOpen}>
        <span className="level-need__mark level-need__mark--met">
          <Icon name="tick" size={16} />
        </span>
        <span className="level-need__words">
          <b className="level-need__name">{need.words}</b>
          <span className="level-need__sub">{need.sub}</span>
        </span>
        <span className="list-row__chevron" aria-hidden="true">
          <Icon name="chevron" size={20} />
        </span>
      </button>
    </li>
  );
}

/** The notice's pop-up (75-C1, C2, C3, G4). `preview`: drawn in place, for the gallery. Level up opens the preview (LU11). */
export function LevelPopUp({
  view,
  sourceOf,
  onLevelUp,
  onClose,
  preview = false,
  trainingSheet,
  experience,
}: {
  view: LevelNotice;
  sourceOf: (source: string | null) => string | null;
  onLevelUp: () => void;
  onClose: () => void;
  preview?: boolean;
  /** Plan training's sheet (LU10); absent, Plan training says why it can't open. */
  trainingSheet?: TrainingSheetOf;
  experience?: ExperienceOf | undefined;
}) {
  const [rules, setRules] = useState<NeedRow['rules']>(null);
  const [planning, setPlanning] = useState(false);
  const [experienceOpen, setExperienceOpen] = useState(false);
  const needs = view.needs.length === 0 && experience && view.experience ? [view.experience] : view.needs;
  const blocked = useBlockedSheet();
  const source = view.rule ? sourceOf(view.rule.source) : null;
  // The source line behind ⓘ (page 75's redraw, 75-C1 to C3, D6; #1330), after the rule's last word; after the title
  // where the rule has no words (std-21, #2456).
  const sourceInfo = source && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${source}`} />;
  const accent =
    view.accent === 'level-up' ? (
      <button type="button" className="button-primary" onClick={onLevelUp}>
        Level up
      </button>
    ) : view.accent === 'plan-training' ? (
      <button type="button" className="button-primary" onClick={() => (trainingSheet ? setPlanning(true) : blocked.explain(PLAN_TRAINING_LATER.title, PLAN_TRAINING_LATER.why))}>
        Plan training
      </button>
    ) : null;
  const rulesSource = rules ? sourceOf(rules.source) : null;
  // Plan training (LU10): the sheet in the pop-up's place; its ✕ comes back here, its ask closes both.
  if (planning && trainingSheet) return <>{trainingSheet(() => setPlanning(false), onClose)}</>;
  return (
    <Dialog label={view.popTitle} titleInfo={view.rule?.note ? null : sourceInfo} onClose={onClose} preview={preview} reading={accent === null}>
      <div className="level-notice">
        {view.quote && <p className="reading level-notice__quote">{view.quote}</p>}
        <p className="reading">{view.lead}</p>
        {view.progress && (
          <span className="level-notice__weeks" role="img" aria-label={`Week ${view.progress.week} of ${view.progress.of}`}>
            {Array.from({ length: Math.min(view.progress.of, 52) }, (_, i) => (
              <span key={i} className={`level-notice__week${i < view.progress!.week ? ' level-notice__week--on' : ''}`} />
            ))}
          </span>
        )}
        {view.after && <p className="reading">{view.after}</p>}
        {needs.length > 0 && (
          <ul className="level-notice__needs tile-surface" aria-label="What the level needs">
            {needs.map((need) =>
              need.key === 'xp' && experience ? (
                <ExperienceLine key={need.key} need={need} onOpen={() => setExperienceOpen(true)} />
              ) : (
                <NeedLine key={need.key} need={need} onRules={() => setRules(need.rules)} />
              ),
            )}
          </ul>
        )}
        {view.rule?.note && (
          <p className="reading level-notice__quote">
            <WithInfo info={sourceInfo}>{view.rule.note}</WithInfo>
          </p>
        )}
      </div>
      {accent && <div className="dialog__actions">{accent}</div>}
      {/* Pop-ups opened from inside keep their own form (CLAUDE.md; #864, #877). */}
      <SheetScope.Provider value={false}>
        {blocked.sheet}
        {experienceOpen && experience?.(() => setExperienceOpen(false))}
        {rules && (
          <Dialog label={rules.title} onClose={() => setRules(null)} reading>
            <p className="reading level-notice__quote">
              <WithInfo info={rulesSource && <InfoWords title={RULE_SOURCE_TITLE} words={`From your setting: ${rulesSource}`} />}>{rules.note}</WithInfo>
            </p>
          </Dialog>
        )}
      </SheetScope.Provider>
    </Dialog>
  );
}
