// The encounter loop on the GM's "An encounter" card (EN4: docs/specs/encounter-loop.md, "EN4. The card" and EN2's
// "Runs and the results line"; SB-1; page 65, 65-1, 65-7, 65-11 A and B, approved 2026-12-05). What the card needs to
// show Start encounter, the results and Again, and the run of sheets (EncounterRun, EN3) it opens:
//   * the answers to the cards waiting, read again after each change (the GM's alone);
//   * per card, where its Detail rows name someone (`encounterPiecesOf`): the results from the newest run with an
//     answer standing, one a line (es-2), and Start encounter or Again, each opening the next run (a complete do-over, SB-1);
//   * the run's steps (the sequence reader, EN1), the other side's name, and the party for the Actions sheet's Modifier
//     lines (SB-6): the encounter's group's characters with their filled values, and the caller;
//   * while the party plays Point to point, the Area it stands in, read again after each change, so the Distance sheet's
//     unit and roll follow the Area (EB3, `distanceModeOf`; 69-7);
//   * the setting's encounter rules, which the counter's "Encounter" opens (encounter steps, ET3; es-3).
// Start encounter writes nothing by itself (EN2): it opens the first sheet.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { loadRestActors } from '../modules/characters/restLoad.ts';
import type { MetCard, WaitingCard } from '../modules/expedition/encounterPlay.ts';
import type { ReactionCharacter } from '../modules/expedition/encounterModifiers.ts';
import { loadEncounterAnswers, nextRun, resultsList } from '../modules/expedition/encounterResults.ts';
import { readArea, type AreaFields } from '../modules/expedition/areas.ts';
import { distanceModeOf, encounterSequence, otherSideName, type EncounterPiece, type EncounterStep, type EncounterTable } from '../modules/expedition/encounterSequence.ts';
import type { EncounterAnswer, EncounterStepKind } from '../modules/expedition/encounterSteps.ts';
import { isPointToPoint, readExploration, type Mode } from '../modules/expedition/modes.ts';
import { readPlaceRulesNow, type ChainEntry } from '../modules/expedition/placeRules.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { stackOrder } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { encounterRulesOf } from './encounterRulesOf.ts';
import { EncounterRun } from './EncounterRun.tsx';
import { foesXpAskOf } from './FoesXp.tsx';
import { encounterPiecesOf, type EncounterCardLoop, type StatBlockRef } from './EncounterWaiting.tsx';
import { characterFigures } from './fromSetting.ts';
import { callerOf } from './partyCircles.ts';
import { useAskedRun, useAskRun } from './runAsk.tsx';
import { useWaitingState } from './sceneWaiting.tsx';

/** The campaign's tables as the sequence reader takes them: in play, top pack first. */
export function encounterTablesOf(setting: CampaignSetting | null): EncounterTable[] {
  if (!setting) return [];
  const rank = new Map(stackOrder(setting.packs).map((p, i) => [p.packId, i]));
  return entriesInPlay(setting.all)
    .filter((e) => e.kind === 'table')
    .sort((a, b) => (rank.get(a.packId) ?? rank.size) - (rank.get(b.packId) ?? rank.size))
    .map((e) => ({ packEntryId: e.packEntryId, name: e.name, data: e.data as Record<string, unknown> }));
}

/**
 * The Area the party stands in, from the place chain the GM's device reads (the place, then the places it sits in):
 * the nearest Area's own fields; null where no place of the chain is an Area. The chain's types are already in the new
 * words (`withPlaceType`), so they are read as the newest format version.
 */
export function areaOfChain(chain: readonly Pick<ChainEntry, 'data'>[]): AreaFields | null {
  for (const entry of chain) {
    const area = readArea(entry.data, NEW_WORDS_VERSION);
    if (area) return area;
  }
  return null;
}
const NEW_WORDS_VERSION = 4;

/** The steps' kinds in the run's order, as the answers name them (the actions step's answer is the reaction). */
const answerOrder = (steps: readonly EncounterStep[]): EncounterStepKind[] =>
  steps.flatMap((s): EncounterStepKind[] => (s.kind === 'actions' ? ['reaction'] : s.kind === 'other' ? [] : [s.kind]));

/** The characters of an encounter's group with their filled values, and the caller (SB-6); null when they can't be read. */
async function loadReactionParty(db: Db, setting: CampaignSetting | null, ids: readonly string[], settings: unknown): Promise<{ characters: ReactionCharacter[]; caller: string | null } | null> {
  const actors = await loadRestActors(db, ids);
  if (!actors) return null;
  const characters = actors.map((a) => ({
    id: a.ref.id,
    name: a.name,
    filled: characterFigures(setting, { level: a.level, fields: a.fields, creation: a.creation, classRef: a.classRef, raceRef: a.raceRef }, []).filled,
  }));
  return { characters, caller: callerOf(settings, ids) };
}

interface Open {
  card: WaitingCard;
  run: number;
  otherName: string;
  steps: EncounterStep[];
}

/**
 * The loop's host around the waiting cards: `children` draws them with `loopFor`, and the run of sheets opens beside
 * them. A component (not a hook), so a screen can place it where its cards are drawn.
 */
export function EncounterLoop({
  db,
  user,
  campaignId,
  cards,
  tables,
  statBlock,
  setting,
  mode,
  settings,
  partyOf,
  metPieces,
  refresh,
  children,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The cards waiting (null: unread). */
  cards: readonly WaitingCard[] | null;
  tables: ReadonlyMap<string, ReadTable>;
  statBlock: (id: string) => StatBlockRef | null;
  setting: CampaignSetting | null;
  /** The mode in play (the distance's unit and roll; at Point to point, the Area's, EB3); null outside an expedition. */
  mode: Mode | null;
  /** The campaign's settings (the caller). */
  settings: unknown;
  /** The characters' ids of the card's encounter's group (the whole party while it is one group). */
  partyOf: (card: WaitingCard) => readonly string[];
  /** Who the party meets on a card made at a place (EN5): its pieces as the other side's name reads them. */
  metPieces?: (card: MetCard) => EncounterPiece[];
  /** Changes when the log changes, so the answers are read again (an Undo from the log or a toast). */
  refresh: unknown;
  children: (loopFor: (card: WaitingCard) => EncounterCardLoop | null) => ReactNode;
}) {
  const [answers, setAnswers] = useState<EncounterAnswer[]>([]);
  const [read, setRead] = useState(0);
  const [open, setOpen] = useState<Open | null>(null);
  const [party, setParty] = useState<{ characters: ReactionCharacter[]; caller: string | null } | null>(null);
  const ids = useMemo(() => (cards ?? []).map((c) => c.encounter.id), [cards]);
  const idsKey = ids.join(',');
  useEffect(() => {
    let current = true;
    void loadEncounterAnswers(db, campaignId, ids).then((found) => current && found && setAnswers(found));
    return () => {
      current = false;
    };
    // `ids` is read through its key, so a new array of the same cards reads nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, campaignId, idsKey, refresh, read]);
  // The Area the party stands in, while it plays Point to point (EB3): read on the expedition's first card, again after
  // each change (a move). Until the read for the newest change lands, the last Area read stands (most changes are not a
  // move) and an asked run waits, as for who they meet, so a card made on arrival never opens with the last Area's unit;
  // a failed read keeps the last one read.
  const expeditionId = (cards ?? []).find((c) => c.encounter.expeditionId)?.encounter.expeditionId ?? null;
  const pointToPointNow = isPointToPoint(mode);
  const areaKey = `${expeditionId ?? ''}:${String(refresh)}`;
  const [areaRead, setAreaRead] = useState<{ key: string; area: AreaFields | null } | null>(null);
  useEffect(() => {
    if (!expeditionId || !pointToPointNow) return;
    let current = true;
    void readPlaceRulesNow(db, campaignId, expeditionId).then((read) => {
      if (current) setAreaRead((last) => ({ key: areaKey, area: read === 'unread' ? (last?.area ?? null) : areaOfChain(read?.chain ?? []) }));
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, expeditionId, pointToPointNow, areaKey]);
  const areaHeld = pointToPointNow && expeditionId !== null && areaRead?.key !== areaKey;
  const area = pointToPointNow ? (areaRead?.area ?? null) : null;
  const steps = useMemo(() => {
    if (!mode) return [];
    const rulesSets = setting?.rulesSets ?? [];
    const distanceMode = distanceModeOf(mode, area, readExploration(rulesSets).modes);
    return encounterSequence({ rulesSets, mode: distanceMode, tables: encounterTablesOf(setting) });
  }, [setting, mode, area]);
  const order = useMemo(() => answerOrder(steps), [steps]);
  const rules = useMemo(() => encounterRulesOf(setting), [setting]);

  const openRun = (card: WaitingCard, otherName: string) => {
    const mine = answers.filter((a) => a.encounterId === card.encounter.id);
    setParty(null);
    setOpen({ card, run: nextRun(mine), otherName, steps });
    void loadReactionParty(db, setting, partyOf(card), settings).then((found) => setParty(found));
  };

  const piecesOf = (card: WaitingCard): EncounterPiece[] => (card.hit === null ? (metPieces?.(card) ?? []) : encounterPiecesOf(card, tables, statBlock));
  const loopFor = (card: WaitingCard): EncounterCardLoop | null => {
    const pieces = piecesOf(card);
    if (pieces.length === 0 || !mode) return null;
    const otherName = otherSideName(pieces);
    const start = () => openRun(card, otherName);
    const results = resultsList(answers.filter((a) => a.encounterId === card.encounter.id), order);
    // Foes' XP at Done (LU13, lu-34): once an answer stands and a foe on the card has XP in the pack.
    return { results, onStart: start, onAgain: start, foes: foesXpAskOf(card, results !== null, tables, setting) };
  };

  // Start encounter on a place's card (EN5): once the card made is drawn here, its item opens in "Waiting for you" and
  // the run opens over it, from its first sheet.
  const asked = useAskedRun();
  const ask = useAskRun();
  const panel = useWaitingState();
  const askedCard = asked ? (cards ?? []).find((c) => c.encounter.id === asked) : undefined;
  const askedLoop = askedCard && !areaHeld ? loopFor(askedCard) : null;
  // The ask is kept until the card's loop is read (who they meet, the mode, the Area), so the sheet opens then, not never.
  const askedReady = askedLoop !== null;
  useEffect(() => {
    if (!askedCard || !askedLoop) return;
    ask(null);
    panel?.open(`encounter:${askedCard.encounter.id}`);
    askedLoop.onStart();
    // Runs once per card asked for, once its loop is read: `ask(null)` clears it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedCard, askedReady]);

  const ended = useCallback(() => setOpen(null), []);
  const changed = useCallback(() => setRead((n) => n + 1), []);
  const run = open ? (
    <EncounterRun
      key={`${open.card.encounter.id}:${open.run}`}
      db={db}
      user={user}
      campaignId={campaignId}
      encounterId={open.card.encounter.id}
      run={open.run}
      steps={open.steps}
      otherName={open.otherName}
      party={party}
      rules={rules}
      onEnd={ended}
      onChanged={changed}
    />
  ) : null;
  return (
    <>
      {children(loopFor)}
      {run}
    </>
  );
}
