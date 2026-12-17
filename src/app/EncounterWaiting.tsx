// The encounter's one card on the GM console (M5b step 2; docs/05 "Encounter waiting", ruled 2026-10-30, D11 and
// S2-4; docs/06 Components "Encounter waiting card"). One card per hit of an encounter check, newest first; nothing when
// none wait. One encounter, one card (sf-4; page 44, EN1 B to D and EN4 C, approved 2026-11-26): the heading "An
// encounter", the row's words at body size, a detail row for each creature it names (sf-6a), one quiet line naming the
// table and the row's range with "Change…" (it opens "Roll…"'s pop-up with that row ticked, sf-5), then "Reveal…"
// and "Done", on one row (no Message… on either encounter card, es-2). No "Start" until fights are built; "Done" closes the card (⚑ 2, ruled 26 Nov).
// "Reveal…" opens "Reveal to players" (EN6); once the words are shown it is the pressed "Revealed" in the same place,
// a tap taking them back, and a line quotes what the players see (EN1 C).
// "Who is awake…" stays where a camp's night hit asks which watch. Built from the scene card's parts, the detail row,
// the stacked buttons and the roll's pop-up.
// The encounter loop (EN4; page 65, 65-1, 65-7, 65-11 A and B, approved 2026-12-05): where a Detail row names a
// creature, "Start encounter" (the Stacked button's wide variant, the hunting horn) on a row of its own between the
// picked line and the buttons opens the run of sheets; once an answer stands, the results in its place, one a line
// beside each step's plain name, and "Again" joins the buttons' row before Done (es-2; page 78, 78-4, 78-5 C and D,
// approved 2026-12-09). One accent: Start encounter while no answer stands, then Done. EN5's cards
// made at a place (EncounterMetCard.tsx) follow the hits' cards.
import { useState } from 'react';
import { cardWords, rowOfHit, type EncounterCard, type MetCard, type WaitingCard } from '../modules/expedition/encounterPlay.ts';
import type { BookDetail } from './BookDetail.tsx';
import { AgainButton, CardLoop, EncounterDoneButton, MetEncounterCard, metWords } from './EncounterMetCard.tsx';
import type { EncounterResult } from '../modules/expedition/encounterResults.ts';
import { missingWords } from '../modules/expedition/rowLinks.ts';
import { rowCountShown, rowLabel, type ReadTable, type TableRow } from '../modules/expedition/tables.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { FoesXpPopUp, type FoesXpAsk } from './FoesXp.tsx';
import type { StatBlockShown } from '../modules/library/statBlockLayout.ts';
import { creatureLines, CreatureRows } from './EncounterCreatures.tsx';
import { TableRollPopUp, type TableTap } from './EncounterTables.tsx';
import { Icon } from '../ui/icons.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Chip, StackedButton } from '../ui/parts.tsx';
import { CardReturn, type CardTaps } from './EncounterCardReturn.tsx';
import { shownWatch, watchChipWords } from './encounterWatch.ts';
import { RevealToPlayers } from './RevealToPlayers.tsx';
import './SceneExplore.css';
import './EncounterCard.css';
import { useWaitingAccentItem, useWaitingSource, type WaitingSourceItem } from './sceneWaiting.tsx';
import { pickedWords, rowWordsOf, startWords } from './encounterWords.ts';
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

/**
 * The encounter loop on a card (EN4): the results (null while no answer stands), Start encounter and Again. The
 * caller gives it only where the card can meet the party (`encounterPiecesOf` names someone).
 */
export interface EncounterCardLoop {
  /** The newest run's results, one a line (es-2); null while no answer stands. */
  results: readonly EncounterResult[] | null;
  onStart: () => void;
  onAgain: () => void;
  /** What Done asks (LU13, lu-34; 86-A2): the foes' XP; null or absent, Done closes the card as built (lu-36). */
  foes?: FoesXpAsk | null;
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
  /** The cards made at a place (EN5), newest first, drawn after the hits' cards; null when they couldn't be read. */
  met?: readonly MetCard[] | null;
  /** A place's card's Detail rows: each piece met (EN5; `metCardParts`). */
  metDetails?: (card: MetCard) => BookDetail[];
  /** Done (⚑ 2): the card closes. Where the card's loop asks for the foes' XP (LU13), No XP in its pop-up does this. */
  onDone: (card: WaitingCard) => void;
  /** Add N XP in Foes' XP (LU13, lu-35): the card closes as Done does and one line of the foes' XP goes into party XP. */
  onAddFoesXp?: (card: WaitingCard, amount: number, what: string) => void;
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
  /** No other accent shows on the console: the first card's Done is the screen's accent (fl-2). */
  accent?: boolean;
  /** Items that stand before the cards, in the same source (the hit just rolled, S8b): their order kept. */
  lead?: readonly WaitingSourceItem[];
  /** The encounter loop for a card (EN4): Start encounter, the results and Again; null or absent where it has none. */
  loopFor?: (card: WaitingCard) => EncounterCardLoop | null;
  /** The GM's taps shown at once (ST4, #1237; page 71): a card fades when a tap on it went back. Absent: no fade. */
  taps?: CardTaps;
}

const CardsUnread = () => <p className="scene-card__note">Couldn't load the waiting encounters. They'll show when the connection is back.</p>;
/**
 * The encounter's one card, whole (sf-4; page 44, EN1 B and D, EN4 C): "An encounter"; the row's words; its count and
 * note; each creature a detail row (sf-6a); the picked line with "Change…"; then "Reveal…", "Again" once an answer
 * stands (es-2), and "Done" (the page's accent when `accent`), which keep their places. With no row picked yet it reads the check's own words
 * for a hit, or says no row is picked, with "Roll…" where the hit's tables can open. A camp's night hit keeps "Who is awake…" (its watches, as chips, in a sheet).
 */
function EncounterOneCard({
  card,
  tables,
  statBlock,
  accent,
  watchChoices,
  onWatch,
  onChange,
  onReveal,
  shown,
  onTakeBack,
  onRoll,
  onDone,
  note,
  loop,
}: {
  card: EncounterCard;
  tables: ReadonlyMap<string, ReadTable>;
  statBlock: (id: string) => StatBlockRef | null;
  accent: boolean;
  watchChoices?: (card: EncounterCard) => string[] | null;
  onWatch?: (card: EncounterCard, watch: string) => void;
  /** "Change…" tapped: the table's pop-up opens with this row ticked. */
  onChange: (() => void) | null;
  /** "Reveal…" tapped: "Reveal to players" opens. */
  onReveal?: () => void;
  /** The words the players see while a reveal stands: "Reveal…" is the pressed "Revealed", a line quotes them. */
  shown: string | null;
  onTakeBack?: () => void;
  onRoll: (() => void) | null;
  onDone: () => void;
  /** The check's own words for its hit, which stand in for a row not picked (as the hit's card had them). */
  note: string | null;
  /** Start encounter, the results and Again (EN4); null where the card has none. */
  loop: EncounterCardLoop | null;
}) {
  const [asking, setAsking] = useState(false);
  const { hit } = card;
  const watches = !card.encounter.watch ? (watchChoices?.(card) ?? []) : [];
  const found = rowOfHit(hit, tables);
  const words = hit.rowText ? rowWordsOf(hit.rowText, found?.table ?? null) : null;
  const blocks = found ? creatureLines(found.row, statBlock) : [];
  // What the list names in its place isn't said again in the row's own "Not in your packs" line.
  const inList = new Set(blocks.flatMap((b) => (b.missing !== undefined ? [b.missing] : [])));
  const missingElse = (found?.row.missing ?? []).filter((ref) => !inList.has(ref));
  // One rule for the accent (enc-18): Start encounter has it while no answer stands; then Done.
  const starting = loop !== null && loop.results === null;
  return (
    <section className="scene-card waiting-encounter" aria-label={cardWords(card)}>
      <h3 className="waiting-encounter__title">An encounter</h3>
      <p className="waiting-encounter__line">{words ?? note ?? 'No row picked yet.'}</p>
      {found && rowCountShown(found.row) && <p className="scene-card__note">{`How many: ${found.row.count}`}</p>}
      {found?.row.note && <p className="scene-card__note">{found.row.note}</p>}
      {missingElse.length > 0 && <p className="scene-card__note">{missingWords(missingElse)}</p>}
      {card.encounter.watch && <p className="scene-card__note">{`Awake: ${shownWatch(card.encounter.watch)}`}</p>}
      <CreatureRows blocks={blocks} />
      {found && hit.roll ? (
        <div className="waiting-encounter__picked">
          <p className="scene-card__note">{pickedWords(found.table, hit.roll)}</p>
          {onChange && (
            <button type="button" className="button-secondary button-secondary--small" aria-haspopup="dialog" aria-label={`Change, ${found.table.name}`} onClick={onChange}>
              Change
            </button>
          )}
        </div>
      ) : (
        !words &&
        onRoll && (
          <div className="waiting-encounter__picked">
            <button type="button" className="button-secondary" aria-haspopup="dialog" onClick={onRoll}>
              Roll
            </button>
          </div>
        )
      )}
      {loop && <CardLoop loop={loop} accent={accent} />}
      {watches.length > 0 && (
        <button type="button" className="button-secondary waiting-encounter__awake" aria-haspopup="dialog" onClick={() => setAsking(true)}>
          Who is awake
        </button>
      )}
      {shown !== null && (
        <p className="waiting-encounter__shown">
          <Icon name="eye" size={20} />
          <span>{`Players see: “${shown}”`}</span>
        </p>
      )}
      {/* The answers as a button group (#1130, its second review): one row while each word fits its share beside its
          icon, the list, one under another, where one doesn't (a phone's card; the Larger text on a portrait tablet). */}
      <ButtonGroup className="waiting-encounter__answers">
        {/* After "Show players" no button has moved (EN1 C): "Reveal…" is the pressed "Revealed", and a tap takes the
            reveal back. */}
        {shown !== null && onTakeBack ? (
          <StackedButton icon="eye" label="Revealed" pressed aria-label="Revealed: take it back" onClick={onTakeBack} />
        ) : (
          onReveal && <StackedButton icon="eye" label="Reveal" aria-haspopup="dialog" onClick={onReveal} />
        )}
        {loop?.results && <AgainButton loop={loop} />}
        <EncounterDoneButton primary={accent && !starting} onDone={onDone} />
      </ButtonGroup>
      {asking && watches.length > 0 && (
        <Dialog label="Who is awake?" onClose={() => setAsking(false)}>
          <div role="group" aria-label="Which watch?">
            <p className="scene-card__note">Which watch?</p>
            <div className="scene-card__foot">
              {watches.map((w) => (
                <Chip
                  key={w}
                  onClick={() => {
                    setAsking(false);
                    onWatch?.(card, w);
                  }}
                >
                  {watchChipWords(w)}
                </Chip>
              ))}
            </div>
          </div>
        </Dialog>
      )}
    </section>
  );
}

/**
 * The encounters waiting as a source of "Waiting for you" (S8a; sceneWaiting.tsx): each one an item, marked by the
 * encounter's crossed swords and named by its row (or, with none, the check), whose row's button is Done and whose
 * open card is the one card above, whole. The open one's Done is the page's accent when `accent` says the waiting
 * panel holds it (accentOwner) and the panel's open item is this one. Where no panel shows (a town) they stand where
 * the strip draws this, as before; without a provider (the gallery, a test) the first card's Done is the accent when
 * `accent` asks (fl-2). Encounters that couldn't be read are one item saying so, so the panel never says "Nothing
 * waits." over a failed read (#857's review). "Change…" opens the table's pop-up (sf-5) with the picked row ticked
 * and the focus on it; a tap on a row is the answer, the X changes nothing.
 */
export function EncounterWaitingSource({
  cards,
  tables,
  statBlock,
  describe = () => null,
  onDone,
  onAddFoesXp,
  onChange,
  onShow,
  shownFor,
  onTakeBack,
  rollFor,
  noteFor,
  watchChoices,
  onWatch,
  accent = false,
  lead = [],
  loopFor,
  met = [],
  metDetails = () => [],
  taps,
}: EncounterWaitingProps) {
  const [changing, setChanging] = useState<EncounterCard | null>(null);
  // "Reveal to players" open for a card, with the words its box starts from; a send that failed keeps the GM's words
  // for the next "Reveal…" (N5), by the card's hit.
  const [revealing, setRevealing] = useState<{ card: EncounterCard; start: string } | null>(null);
  const [drafts, setDrafts] = useState<ReadonlyMap<string, string>>(new Map());
  // Foes' XP open over a card (LU13): Done asked, once an answer stands and a foe has XP in the pack (lu-34).
  const [foesOf, setFoesOf] = useState<{ card: WaitingCard; ask: FoesXpAsk } | null>(null);
  // Done, from the card or from its row in "Waiting for you": the foes' XP first where the card's loop asks (lu-34);
  // else the card closes as built (lu-36).
  const done = (card: WaitingCard) => {
    const ask = onAddFoesXp ? (loopFor?.(card)?.foes ?? null) : null;
    if (ask) setFoesOf({ card, ask });
    else onDone(card);
  };
  const accentItem = useWaitingAccentItem();
  const unread: WaitingSourceItem[] = cards === null ? [{ id: 'encounter:unread', kind: 'encounter', title: "Couldn't load the waiting encounters", actions: [], card: <CardsUnread /> }] : [];
  const items: WaitingSourceItem[] = [...lead, ...unread, ...(cards ?? []).map((card, n): WaitingSourceItem => {
    const id = `encounter:${card.encounter.id}`;
    const table = card.hit.tableId ? (tables.get(card.hit.tableId) ?? null) : null;
    return {
      id,
      kind: 'encounter',
      // Named by what was rolled; with no row picked yet, "An encounter: <the check>", never the check's own name alone
      // (its line on the card may wait beside it under that name).
      title: card.hit.rowText ? rowWordsOf(card.hit.rowText, table) : `An encounter: ${card.hit.name}`,
      actions: [{ id: 'done', label: 'Done', icon: 'check-mark' }],
      onAction: (action) => (action === 'done' ? done(card) : undefined),
      card: (
        <CardReturn taps={taps} card={card}>
        <EncounterOneCard
          card={card}
          tables={tables}
          statBlock={statBlock}
          // While "Reveal to players" is open, its "Show players" is the screen's one accent and Done is drawn plain.
          accent={accent && revealing === null && foesOf === null && (accentItem === undefined ? n === 0 : accentItem === id)}
          watchChoices={watchChoices}
          onWatch={onWatch}
          onChange={onChange && table ? () => setChanging(card) : null}
          onReveal={onShow ? () => setRevealing({ card, start: drafts.get(card.hit.id) ?? startWords(card, tables, noteFor?.(card) ?? null) }) : undefined}
          shown={shownFor?.(card) ?? null}
          onTakeBack={onTakeBack ? () => onTakeBack(card) : undefined}
          onRoll={rollFor?.(card) ?? null}
          onDone={() => done(card)}
          note={noteFor?.(card) ?? null}
          loop={loopFor?.(card) ?? null}
        />
        </CardReturn>
      ),
    };
  }), ...(met ?? []).map((card, n): WaitingSourceItem => {
    const id = `encounter:${card.encounter.id}`;
    const details = metDetails(card);
    return {
      id,
      kind: 'encounter',
      title: `An encounter: ${metWords(details) || card.placeName || 'at a place'}`,
      actions: [{ id: 'done', label: 'Done', icon: 'check-mark' }],
      onAction: (action) => (action === 'done' ? done(card) : undefined),
      card: (
        <MetEncounterCard
          card={card}
          details={details}
          accent={accent && revealing === null && foesOf === null && (accentItem === undefined ? n + (cards ?? []).length === 0 : accentItem === id)}
          loop={loopFor?.(card) ?? null}
          onDone={() => done(card)}
        />
      ),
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
          picked={picked >= 0 ? picked : null}
          onRow={(tap) => {
            setChanging(null);
            // The row already picked, tapped again: nothing changes.
            if (tap.table.id !== changing.hit.tableId || tap.roll !== changing.hit.roll) onChange(changing, tap);
          }}
          onClose={() => setChanging(null)}
        />
      )}
      {foesOf && onAddFoesXp && (
        <FoesXpPopUp
          ask={foesOf.ask}
          onClose={() => setFoesOf(null)}
          onNoXp={() => {
            setFoesOf(null);
            onDone(foesOf.card);
          }}
          onAdd={(amount, what) => {
            setFoesOf(null);
            onAddFoesXp(foesOf.card, amount, what);
          }}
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
