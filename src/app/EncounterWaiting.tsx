// The encounters waiting, as a source of "Waiting for you" (M5b step 2, S8a; docs/05 "Encounter waiting"): each one an
// item marked by the encounter's crossed swords, named as its panel is, whose card is the encounter panel (EncounterPanels.tsx;
// scene-build SB7, #1679). The panel stands over the place's card (EncounterStage.tsx) and in the Urgent pop-up; where
// neither shows, the strip draws it. This file holds the pop-ups a panel opens: "Change ›" (the table, sf-5) and
// "Reveal to players" (EN6). The run, the treasure, Resolve and the rules come from EncounterCardRun.tsx.
import { useState } from 'react';
import type { EncounterCard, MetCard, ResolvedLoad, WaitingCard } from '../modules/expedition/encounterPlay.ts';
import type { BookDetail } from './BookDetail.tsx';
import type { EncounterPanelLoop, TreasureToGive } from './EncounterPanel.tsx';
import { HitEncounterPanel, MetEncounterPanel, metName } from './EncounterPanels.tsx';
import { rowLabel, type ReadTable, type TableRow } from '../modules/expedition/tables.ts';
import type { StatBlockShown } from '../modules/library/statBlockLayout.ts';
import { TableRollPopUp, type TableTap } from './EncounterTables.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { CardReturn, type CardTaps } from './EncounterCardReturn.tsx';
import { shownWatch, watchChipWords } from './encounterWatch.ts';
import { RevealToPlayers } from './RevealToPlayers.tsx';
import './SceneExplore.css';
import { useWaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';
import { panelWords, pickedWords, rowWordsOf, startWords } from './encounterWords.ts';
export { pickedWords, rowWordsOf, shownWatch, startWords, watchChipWords };
export { creatureDetail, creatureLines, CreatureRows, encounterPiecesOf, type CreatureLine } from './EncounterCreatures.tsx';

export interface StatBlockRef {
  name: string;
  description: string | null;
  /** The whole block laid out as its pack says (pf-13), with its source line (December 5c); absent in older callers. */
  full?: { shown: StatBlockShown; source: string | null };
  /** The pack's `shortName` for it (G-293), the other side's name on the encounter's answers; absent or null with none. */
  shortName?: string | null;
}

/** The encounters waiting (EncounterWaitingSource's props). */
export interface EncounterWaitingProps {
  /** The cards waiting on this expedition, newest first; null when they couldn't be read. */
  cards: EncounterCard[] | null;
  tables: ReadonlyMap<string, ReadTable>;
  /** A stat block's name and one-line description, by its id in the setting rules. */
  statBlock: (id: string) => StatBlockRef | null;
  /** A row's one-line description in the roll's pop-up (its note, or its stat block's). */
  describe?: (row: TableRow) => string | null;
  /** The rows whose encounter is resolved (#2368), for "Change…". */
  loadResolved?: ResolvedLoad;
  /** The cards made at a place (EN5), newest first, drawn after the hits' cards; null when they couldn't be read. */
  met?: readonly MetCard[] | null;
  /** A place's card's Detail rows: each piece met (EN5; `metCardParts`). */
  metDetails?: (card: MetCard) => BookDetail[];
  /** Done: the encounter ends, with no XP and no treasure step. */
  onDone: (card: WaitingCard) => void;
  /** "Change…" (sf-4, sf-5): another row tapped in the table's pop-up; the caller records it (check.setRoll). */
  onChange?: (card: EncounterCard, tap: TableTap) => void;
  /**
   * "Show players" in "Reveal to players" (sf-4; EN6): the words the GM confirmed, sent for this card's hit (A1's
   * check.showWords). Resolves true once sent; false leaves the card as before (N5), the words kept for the next try.
   * Without it there is no "Reveal…".
   */
  onShow?: (card: EncounterCard, words: string) => Promise<boolean>;
  /** The words the players see for this card's hit, while a reveal stands (A1's check reveals); null when none does. */
  shownFor?: (card: EncounterCard) => string | null;
  /** A tap on the pressed "Revealed" (EN1 C): the reveal is taken back (A1's check.takeBackWords). */
  onTakeBack?: (card: EncounterCard) => void;
  /** A card with no row picked yet: the way to its tables, where the caller has one for this hit. */
  rollFor?: (card: EncounterCard) => (() => void) | null;
  /** The check's own words for a hit (its `onHit.note`), where the caller knows them: the body of a card with no row. */
  noteFor?: (card: EncounterCard) => string | null;
  /**
   * Which watch? (M5b step 4, D18): for a night hit in camp, the watches to pick from ("2nd watch · Reed, Moss"); null
   * or empty for any other hit (no question).
   */
  watchChoices?: (card: EncounterCard) => string[] | null;
  onWatch?: (card: EncounterCard, watch: string) => void;
  /**
   * Kept for its callers; it changes nothing since F-059: the card's buttons have their own tiers (`EncounterButtons`),
   * in the place page's tile and in the Urgent pop-up alike.
   */
  accent?: boolean;
  /** Items that stand before the cards, in the same source (the hit just rolled, S8b): their order kept. */
  lead?: readonly WaitingSourceItem[];
  /** The run of a card, with Resolve; null or absent where the party can meet no one on it. */
  loopFor?: (card: WaitingCard) => EncounterPanelLoop | null;
  /** The treasure an encounter has to give; null or absent where it has none. */
  treasureFor?: (card: WaitingCard) => TreasureToGive | null;
  /** Opens the setting's encounter rules; null or absent where it has none. */
  onRules?: (() => void) | null;
  /** The GM's taps shown at once (ST4, #1237; page 71): a card fades when a tap on it went back. Absent: no fade. */
  taps?: CardTaps;
}

const CardsUnread = () => <p className="scene-card__note">Couldn't load the waiting encounters. They'll show when the connection is back.</p>;
/**
 * The encounters waiting as a source of "Waiting for you" (S8a; sceneWaiting.tsx): each one an item, named as its
 * panel is, whose row's button is the panel's own last one: Done, or Resolve encounter once an answer stands. Where no
 * panel shows they stand where the strip draws this, as before. Encounters that couldn't be read are one item saying so, so the panel never says "Nothing
 * waits." over a failed read (#857's review). "Change…" opens the table's pop-up (sf-5) with the picked row ticked
 * and the focus on it; a tap on a row is the answer, the X changes nothing.
 */
export function EncounterWaitingSource({
  cards,
  tables,
  statBlock,
  describe = () => null,
  loadResolved,
  onDone,
  onChange,
  onShow,
  shownFor,
  onTakeBack,
  rollFor,
  noteFor,
  watchChoices,
  onWatch,
  lead = [],
  loopFor,
  treasureFor,
  onRules,
  met = [],
  metDetails = () => [],
  taps,
}: EncounterWaitingProps) {
  const [changing, setChanging] = useState<EncounterCard | null>(null);
  // "Reveal to players" open for a card, with the words its box starts from; a send that failed keeps the GM's words
  // for the next "Reveal…" (N5), by the card's hit.
  const [revealing, setRevealing] = useState<{ card: EncounterCard; start: string } | null>(null);
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(new Map());
  const partsFor = (card: WaitingCard) => {
    const loop = loopFor?.(card) ?? null;
    // Its row's one button, where an item is a row (`WaitingForYou`): what the panel's foot ends with.
    const resolves = loop !== null && loop.results !== null;
    return {
      actions: [{ id: 'done', label: resolves ? 'Resolve encounter' : 'Done', icon: 'check-mark' }] satisfies WaitingSourceItem['actions'],
      onAction: (action: string) => (action !== 'done' ? undefined : resolves ? loop.onResolve() : onDone(card)),
      panel: {
        loop,
        treasure: treasureFor?.(card) ?? null,
        rules: onRules ? <RuleBookButton label="Encounter rules" onOpen={onRules} /> : null,
        onDone: () => onDone(card),
      },
    };
  };
  const unread: WaitingSourceItem[] = cards === null ? [{ id: 'encounter:unread', kind: 'encounter', title: "Couldn't load the waiting encounters", actions: [], card: <CardsUnread /> }] : [];
  const items: WaitingSourceItem[] = [...lead, ...unread, ...(cards ?? []).map((card): WaitingSourceItem => {
    const id = `encounter:${card.encounter.id}`;
    const table = card.hit.tableId ? (tables.get(card.hit.tableId) ?? null) : null;
    const { actions, onAction, panel } = partsFor(card);
    const note = noteFor?.(card) ?? null;
    return {
      id,
      kind: 'encounter',
      title: panelWords(card, tables, note).name,
      actions,
      onAction,
      card: (
        <CardReturn taps={taps} card={card}>
          <HitEncounterPanel
            {...panel}
            card={card}
            tables={tables}
            statBlock={statBlock}
            watches={watchChoices?.(card) ?? []}
            onWatch={(watch) => onWatch?.(card, watch)}
            onChange={onChange && table ? () => setChanging(card) : null}
            onReveal={onShow ? () => setRevealing({ card, start: drafts.get(card.hit.id) ?? startWords(card, tables, note) }) : undefined}
            shown={shownFor?.(card) ?? null}
            onTakeBack={onTakeBack ? () => onTakeBack(card) : undefined}
            onRoll={rollFor?.(card) ?? null}
            note={note}
          />
        </CardReturn>
      ),
    };
  }), ...(met ?? []).map((card): WaitingSourceItem => {
    const details = metDetails(card);
    const { actions, onAction, panel } = partsFor(card);
    return {
      id: `encounter:${card.encounter.id}`,
      kind: 'encounter',
      title: metName(card, details),
      actions,
      onAction,
      card: <MetEncounterPanel {...panel} card={card} details={details} />,
    };
  })];
  const drawn = useWaitingSource('encounters', items);
  const changingTable = changing?.hit.tableId ? (tables.get(changing.hit.tableId) ?? null) : null;
  const picked = changingTable && changing?.hit.roll ? changingTable.rows.findIndex((r) => rowLabel(r) === changing.hit.roll) : -1;
  return (
    <>
      {drawn}
      {changing && changingTable && onChange && (
        <TableRollPopUp
          title={changingTable.name}
          table={changingTable}
          tables={tables}
          describe={describe}
          loadResolved={loadResolved}
          picked={picked >= 0 ? picked : null}
          onRow={(tap) => {
            setChanging(null);
            // The row already picked, tapped again: nothing changes.
            if (tap.table.id !== changing.hit.tableId || tap.roll !== changing.hit.roll) onChange(changing, tap);
          }}
          onClose={() => setChanging(null)}
        />
      )}
      {revealing && onShow && (
        <RevealToPlayers
          start={revealing.start}
          onClose={() => setRevealing(null)}
          onShow={(words) => {
            const { card } = revealing;
            setRevealing(null);
            void onShow(card, words).then((sent) =>
              setDrafts((was) => {
                const next = new Map(was);
                if (sent) next.delete(card.hit.id);
                else next.set(card.hit.id, words);
                return next;
              }),
            );
          }}
        />
      )}
    </>
  );
}
