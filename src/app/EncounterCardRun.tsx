// The encounter loop on the GM's "An encounter" card (EN4: docs/specs/encounter-loop.md, "EN4. The card" and EN2's
// "Runs and the results line"; SB-1; page 65, 65-1, 65-7, 65-11 A and B, approved 2026-12-05). What the card needs to
// show Start encounter, the results and Again, and the run of sheets (EncounterRun, EN3) it opens:
//   * the answers to the cards waiting, read again after each change (the GM's alone);
//   * per card, where its Detail rows name someone (`encounterPiecesOf`): the results from the newest run with an
//     answer standing, one a line (es-2), and Start encounter or Again, each opening the next run (a complete do-over, SB-1);
//   * the run's steps (the sequence reader, EN1), the other side's name, and the party for the Reaction sheet's modifiers
//     (SB-6): the characters in the encounter (`whoIsInEncounter`) with their filled values, and the caller;
//   * the place the party stands at, read again after each change, so the Distance sheet's unit and roll follow the way
//     it explores that place (SB1, `wayOfExploring`; EB3, `distanceModeOf`; 69-7).
// Start encounter writes nothing by itself (EN2): it opens the first sheet.
// From the first answer on, Resolve encounter (ResolveEncounter.tsx; scene-build SB7, #1679), with the treasure the
// encounters have to give (useEncounterTreasure.tsx) and the setting's encounter rules behind the panels' open book.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { abilityNames } from '../modules/characters/creation.ts';
import { loadEncounterXp } from '../modules/characters/partyXp.ts';
import { loadRestActors } from '../modules/characters/restLoad.ts';
import type { MetCard, WaitingCard } from '../modules/expedition/encounterPlay.ts';
import { modifierTablesOf, rollsInitiativeForEach } from '../modules/expedition/encounterModifiers.ts';
import { loadEncounterAnswers, nextRun, resultsList } from '../modules/expedition/encounterResults.ts';
import { chainAreaOf, chainInSettlement } from '../modules/expedition/areas.ts';
import { distanceModeOf, encounterSequence, otherSideName, type EncounterPiece, type EncounterStep, type EncounterTable } from '../modules/expedition/encounterSequence.ts';
import type { EncounterAnswer, EncounterStepKind } from '../modules/expedition/encounterSteps.ts';
import { readExploration, type Mode } from '../modules/expedition/modes.ts';
import { chainAfterRead, readPlaceRulesNow, type ChainEntry } from '../modules/expedition/placeRules.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { firstWay, loadGroupWays } from '../modules/expedition/exploration.ts';
import { wayOfExploring, type WayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import type { EncounterRulesSet } from '../modules/library/encounterRules.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { stackOrder } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { ReactionParty } from './EncounterReaction.tsx';
import { EncounterRun } from './EncounterRun.tsx';
import type { EncounterPanelLoop, TreasureToGive } from './EncounterPanel.tsx';
import { encounterRulesOf } from './encounterRulesOf.ts';
import { EncounterRulesPopUp } from './EncounterRulesPopUp.tsx';
import { encounterPiecesOf, type StatBlockRef } from './EncounterWaiting.tsx';
import { foesXpAskOf } from './foesXpAsk.ts';
import { characterFigures } from './fromSetting.ts';
import { callerOf } from './partyCircles.ts';
import { ResolveEncounter, type ResolveEncounterProps, type XpToAdd } from './ResolveEncounter.tsx';
import { BookFacesScope } from '../ui/Dialog.tsx';
import { useAskedRun, useAskRun } from './runAsk.tsx';
import { useEncounterTreasure } from './useEncounterTreasure.tsx';

/** The campaign's tables as the sequence reader takes them: in play, top pack first. */
export function encounterTablesOf(setting: CampaignSetting | null): EncounterTable[] {
  if (!setting) return [];
  const rank = new Map(stackOrder(setting.packs).map((p, i) => [p.packId, i]));
  return entriesInPlay(setting.all)
    .filter((e) => e.kind === 'table')
    .sort((a, b) => (rank.get(a.packId) ?? rank.size) - (rank.get(b.packId) ?? rank.size))
    .map((e) => ({ packEntryId: e.packEntryId, name: e.name, data: e.data as Record<string, unknown> }));
}

/** The rules sets in force, lowest first, each with its pack's short name and sources map, so a step's source names its book (#935). */
function sequenceSetsOf(setting: CampaignSetting | null): EncounterRulesSet[] {
  const byPack = setting?.rulesSetsByPack?.filter((s) => !s.optionOff);
  // A setting built by hand has no packs beside its rules sets: its steps' sources stay as written.
  if (!byPack) return (setting?.rulesSets ?? []).map((rules) => ({ shortName: '', rules }));
  return byPack.map(({ packId, rules }) => {
    const pack = setting?.packs.find((p) => p.packId === packId);
    return { shortName: pack?.shortName ?? '', rules, titles: pack?.sourceTitles ?? {} };
  });
}

/** The steps' kinds in the run's order, as the answers name them (the actions step's answer is the reaction). */
const answerOrder = (steps: readonly EncounterStep[]): EncounterStepKind[] =>
  steps.flatMap((s): EncounterStepKind[] => (s.kind === 'actions' ? ['reaction'] : s.kind === 'other' ? [] : [s.kind]));

/** The characters in an encounter with their filled values and bonuses, and the caller (SB-6, #2599); null when they can't be read. */
async function loadReactionParty(db: Db, setting: CampaignSetting | null, ids: readonly string[], settings: unknown): Promise<Pick<ReactionParty, 'characters' | 'caller' | 'initiativeForEach'> | null> {
  const actors = await loadRestActors(db, ids);
  if (!actors) return null;
  const characters = actors.map((a) => {
    const { filled, bonuses } = characterFigures(setting, { level: a.level, fields: a.fields, creation: a.creation, classRef: a.classRef, raceRef: a.raceRef }, []);
    return { id: a.ref.id, name: a.name, filled, bonuses };
  });
  return { characters, caller: callerOf(settings, ids), initiativeForEach: rollsInitiativeForEach(setting?.rulesSets ?? []) };
}

interface Open {
  card: WaitingCard;
  run: number;
  otherName: string;
  steps: EncounterStep[];
}

/** What the loop gives its cards' panels (EncounterWaitingSource's props of the same names). */
export interface EncounterLoopParts {
  loopFor: (card: WaitingCard) => EncounterPanelLoop | null;
  treasureFor: (card: WaitingCard) => TreasureToGive | null;
  onRules: (() => void) | null;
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
  placeOf,
  onAddXp,
  onEnd,
  onReopened,
  whileUndoing,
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
  /** The mode in play, in a town between expeditions too; null with none. */
  mode: Mode | null;
  /** The campaign's settings (the caller). */
  settings: unknown;
  /** The ids of the characters in the card's encounter (`whoIsInEncounter`). */
  partyOf: (card: WaitingCard) => readonly string[];
  /** Who the party meets on a card made at a place (EN5): its pieces as the other side's name reads them. */
  metPieces?: (card: MetCard) => EncounterPiece[];
  /** The place the card's group is at, where its treasure is given; null at none. */
  placeOf: (card: WaitingCard) => string | null;
  /** Resolve's XP, added to party XP while the encounter waits; whether it went in. */
  onAddXp: (card: WaitingCard, xp: XpToAdd) => Promise<boolean>;
  /** Resolve is done: the encounter ends, with the XP to add; `said` when another toast already says what was done. False when it still waits (refused, and said so). */
  onEnd: (card: WaitingCard, last: { xp?: XpToAdd; said?: true }) => Promise<boolean>;
  /** The Undo of its last give brought the encounter back: what its end took from the players is shown again. */
  onReopened?: (card: WaitingCard) => void;
  /** Runs the Undo of a give, from its tap until the encounter it ended is back. */
  whileUndoing?: (undo: () => Promise<unknown>) => Promise<void>;
  /** Changes when the log changes, so the answers are read again (an Undo from the log or a toast). */
  refresh: unknown;
  children: (parts: EncounterLoopParts) => ReactNode;
}) {
  const [answers, setAnswers] = useState<EncounterAnswer[]>([]);
  const [read, setRead] = useState(0);
  const [open, setOpen] = useState<Open | null>(null);
  const [party, setParty] = useState<ReactionParty | null | 'unread'>(null);
  const [partyAgain, setPartyAgain] = useState(0);
  // How many runs of an encounter ended here: a new one brings its panel's results into view (97-G81).
  const [runs, setRuns] = useState<ReadonlyMap<string, number>>(new Map());
  const [resolving, setResolving] = useState<string | null>(null);
  // The encounter whose end is on its way: Resolve goes at the tap, and keeps its counts here in case the end is refused.
  const [ending, setEnding] = useState<WaitingCard | null>(null);
  const [readingRules, setReadingRules] = useState(false);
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
  // The place the party stands at and the places it sits in, which say how it explores there (SB1): read on the
  // expedition's first card, again after each change (a move). Until the read for the newest change lands, the last one
  // stands (most changes are not a move) and an asked run waits, as for who they meet, so a card made on arrival never
  // opens with the last place's unit; a failed read keeps the last one read.
  const expeditionId = (cards ?? []).find((c) => c.encounter.expeditionId)?.encounter.expeditionId ?? null;
  const placeKey = `${expeditionId ?? ''}:${String(refresh)}`;
  const [placeRead, setPlaceRead] = useState<{ key: string; chain: readonly ChainEntry[]; way: WayOfExploring | null }>({ key: '', chain: [], way: null });
  useEffect(() => {
    if (!expeditionId) return;
    let current = true;
    // The way, the GM's choice included, as the database works it out for the first group, whose place the chain is.
    void Promise.all([readPlaceRulesNow(db, campaignId, expeditionId), loadGroupWays(db, campaignId)]).then(([read, ways]) => {
      if (current) setPlaceRead((last) => ({ key: placeKey, chain: chainAfterRead(last.chain, read), way: ways ? firstWay(ways) : last.way }));
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, expeditionId, placeKey]);
  const placeHeld = expeditionId !== null && placeRead.key !== placeKey;
  const { chain, way: known } = placeRead;
  const { steps, townSteps } = useMemo(() => {
    if (!mode) return { steps: [], townSteps: [] };
    const rulesSets = setting?.rulesSets ?? [];
    const { modes } = readExploration(rulesSets);
    const sequenceSets = sequenceSetsOf(setting);
    const stepsIn = (way: WayOfExploring, area: ReturnType<typeof chainAreaOf>, inTown: boolean) =>
      encounterSequence({ rulesSets: sequenceSets, mode: distanceModeOf(mode, way, area, modes, inTown), way, tables: encounterTablesOf(setting) });
    return { steps: stepsIn(wayOfExploring({ chain, known, method: mode }), chainAreaOf(chain), chainInSettlement(chain)), townSteps: stepsIn('wilderness', null, true) };
  }, [setting, mode, chain, known]);
  // Characters are picked in a town alone (#2278), wherever the party is: its own distances, and no read of the party's place.
  const stepsOf = (card: WaitingCard) => (card.encounter.who ? townSteps : steps);

  const openRun = (card: WaitingCard, otherName: string) => {
    const mine = answers.filter((a) => a.encounterId === card.encounter.id);
    setParty(null);
    setOpen({ card, run: nextRun(mine), otherName, steps: stepsOf(card) });
  };
  // The party of the run that is open, read as it opens and at Try again; a late answer for an earlier run is dropped.
  useEffect(() => {
    if (!open) return;
    let current = true;
    void loadReactionParty(db, setting, partyOf(open.card), settings).then((found) => {
      if (!current) return;
      const rulesSets = setting?.rulesSets ?? [];
      const column = open.steps.flatMap((s) => (s.kind === 'actions' && s.modifierColumn ? [s.modifierColumn] : []))[0];
      const nameOf = abilityNames(rulesSets);
      setParty(found ? { ...found, tables: column ? modifierTablesOf(rulesSets, column) : [], abilityName: (key) => nameOf(key).long } : 'unread');
    });
    return () => {
      current = false;
    };
    // Once a run and once a Try again: the setting and the settings are read as they stand then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, partyAgain]);

  const piecesOf = (card: WaitingCard): EncounterPiece[] => (card.hit === null ? (metPieces?.(card) ?? []) : encounterPiecesOf(card, tables, statBlock));
  const loopFor = (card: WaitingCard): EncounterPanelLoop | null => {
    const pieces = piecesOf(card);
    if (pieces.length === 0 || !mode) return null;
    const otherName = otherSideName(pieces);
    const start = () => openRun(card, otherName);
    const results = resultsList(answers.filter((a) => a.encounterId === card.encounter.id), answerOrder(stepsOf(card)));
    return { results, onStart: start, onAgain: start, onResolve: () => setResolving(card.encounter.id), ended: runs.get(card.encounter.id) ?? 0 };
  };

  // Start encounter on a place's card (EN5): once the card made is read here, the run opens over the page, from its
  // first sheet (notices-for-the-gm, "An encounter run": no item opens first; the card waits behind the "!").
  const asked = useAskedRun();
  const ask = useAskRun();
  const askedCard = asked ? (cards ?? []).find((c) => c.encounter.id === asked) : undefined;
  const askedLoop = askedCard && (!placeHeld || askedCard.encounter.who) ? loopFor(askedCard) : null;
  // The ask is kept until the card's loop is read (who they meet, the mode, the place), so the sheet opens then, not never.
  const askedReady = askedLoop !== null;
  useEffect(() => {
    if (!askedCard || !askedLoop) return;
    ask(null);
    askedLoop.onStart();
    // Runs once per card asked for, once its loop is read: `ask(null)` clears it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askedCard, askedReady]);

  const openId = open?.card.encounter.id ?? null;
  const ended = useCallback(() => {
    setOpen(null);
    if (openId !== null) setRuns((was) => new Map(was).set(openId, (was.get(openId) ?? 0) + 1));
  }, [openId]);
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
      onReadParty={() => {
        setParty(null);
        setPartyAgain((n) => n + 1);
      }}
      onEnd={ended}
      onChanged={changed}
    />
  ) : null;
  const { treasureFor, sheets } = useEncounterTreasure({ db, user, campaignId, cards, tables, setting, refresh, placeOf, onReopened, whileUndoing });
  const rules = useMemo(() => encounterRulesOf(setting), [setting]);
  const toResolve = resolving === null ? undefined : ((cards ?? []).find((c) => c.encounter.id === resolving) ?? (ending?.encounter.id === resolving ? ending : undefined));
  // Its card gone another way (another device, Notices): an Undo that brings the card back doesn't open Resolve again.
  if (resolving !== null && cards !== null && !toResolve) setResolving(null);
  async function end(card: WaitingCard, last: { xp?: XpToAdd; said?: true }) {
    setEnding(card);
    try {
      if (await onEnd(card, last)) setResolving((was) => (was === card.encounter.id ? null : was));
    } finally {
      setEnding(null);
    }
  }
  return (
    <>
      {children({ loopFor, treasureFor, onRules: rules && (() => setReadingRules(true)) })}
      {run}
      {/* Page 97 draws these in the book's faces (97-G20, 97-G21, 97-G31), as the place's own sheets. */}
      <BookFacesScope.Provider value>
        {toResolve && (
          <Resolving
            key={toResolve.encounter.id}
            db={db}
            campaignId={campaignId}
            card={toResolve}
            away={ending?.encounter.id === toResolve.encounter.id}
            ask={foesXpAskOf(toResolve, tables, setting)}
            treasure={treasureFor(toResolve)}
            refresh={refresh}
            onAddXp={(xp) => onAddXp(toResolve, xp)}
            onEnd={(last) => void end(toResolve, last)}
            onClose={() => setResolving(null)}
          />
        )}
        {sheets}
      </BookFacesScope.Provider>
      {readingRules && rules && <EncounterRulesPopUp db={db} campaignId={campaignId} rules={rules} onClose={() => setReadingRules(false)} />}
    </>
  );
}

/** Resolve encounter over one card, with the XP it already gave read as it opens and after each change (an Undo). */
function Resolving({
  db,
  campaignId,
  card,
  refresh,
  onAddXp,
  ...rest
}: Omit<ResolveEncounterProps, 'added'> & { db: Db; campaignId: string; card: WaitingCard; refresh: unknown }) {
  const [added, setAdded] = useState<ResolveEncounterProps['added']>(undefined);
  const encounterId = card.encounter.id;
  useEffect(() => {
    let current = true;
    void loadEncounterXp(db, campaignId, encounterId).then((found) => {
      // A failed read again keeps what was read before.
      if (current) setAdded((was) => (found === 'unread' && was !== undefined ? was : found));
    });
    return () => {
      current = false;
    };
  }, [db, campaignId, encounterId, refresh]);
  return (
    <ResolveEncounter
      {...rest}
      added={added}
      onAddXp={async (xp) => {
        const went = await onAddXp(xp);
        if (!went) return false;
        // Read again: another device may have added its own first, and then that one stands.
        const found = await loadEncounterXp(db, campaignId, encounterId);
        setAdded(typeof found === 'number' ? found : xp.amount);
        return true;
      }}
    />
  );
}
