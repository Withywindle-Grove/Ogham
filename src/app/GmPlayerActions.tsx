// The GM's Player Actions (DT2 of docs/specs/dungeon-turn.md; #948; frames 82-1 and 82-11 of
// design/mockups/december/82-dungeon-exploration-sitting-a.html, approved 2026-12-10; stories 20 to 29).
//   * The tile (82-1): "Player Actions" and a button "<ready> of <n> ready ›" filling the tile (no "is choosing." line since #1133 B, G7).
//   * Its sheet (82-11): "Player Actions, turn 14" (a comma for the drawn middle dot, words rule 11) over "<ready> of <n>
//     ready" or "Everyone is ready"; a row per character of the group: the action and the party's place, the chance
//     with its die glyph (DiceWords) or "no roll"; one still choosing reads "Choosing…" with "Set for <name>"; Next turn
//     at the sheet's right, the accent, never waiting for a line.
//   * It opens by itself on the GM's device when the last line arrives, once per turn (never on a first read).
//   * Set for opens the players' own choice (TurnActionsSheet) as a card, titled "Set for Orrin", and runs
//     `turnAction.set` for that character (DT-A); the toast's Undo runs `turnAction.clear`.
//   * Next turn is the caller's (the band's own advance, with its procedure): the clock's move closes every line in the
//     database (DT-A), and the log's Next turn line names them (core/events.ts, turnWords).
// The lines are read as the players' tile reads them (useTurnLines): from the store, or again at each change of the log.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { clearTurnAction, setTurnAction } from '../modules/expedition/dungeonTurn.ts';
import type { PlayerAction } from '../modules/expedition/playerActions.ts';
import { gmTurnRows, lineFor, NO_ROLL, readyTitle, turnChoices, turnReadiness, type GmTurnRow, type TurnChoice } from '../modules/expedition/turnActions.ts';
import { DiceWords } from '../ui/dice.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Tile } from '../ui/TileGrid.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogChanged } from './campaignLog.tsx';
import { sheetCounter, TurnActionsSheet, useTurnLines, type TurnActor } from './PlayerTurnActions.tsx';
import { registry } from './services.ts';
import './GmPlayerActions.css';

export const GM_TURN_WORDS = {
  // The feature's own name, capitalised as frames 82-1 and 82-11 and the spec write it (DT2), as a name is.
  tile: 'Player Actions', // words: names
  setFor: (name: string) => `Set for ${name}`,
  set: 'Set',
  setToast: (name: string, action: string) => `Set for ${name}: ${action}`,
  nextTurn: 'Next turn',
  reading: "Reading the turn's choices…",
  notRead: "Couldn't read this turn's choices. Check your connection.",
  nobody: 'No one in this group is in play.',
} as const;

/**
 * The sheet as drawn (82-11): words in, taps out. `rows` from gmTurnRows; `onSetFor` a character still choosing;
 * `onNextTurn` the turn's advance. Set for is drawn beside it (`SetForCard`), after it, so it stands over the sheet.
 */
export function GmTurnSheet({ counter, title, rows, onSetFor, onNextTurn, onClose, preview = false }: { counter: string; title: string; rows: readonly GmTurnRow[]; onSetFor: (actorId: string) => void; onNextTurn: () => void; onClose: () => void; preview?: boolean }) {
  return (
    <SheetScope.Provider value>
      <Dialog label={title} over={counter} onClose={onClose} preview={preview}>
        <ul className="gm-turn-actions__rows">
          {rows.map((row) => (
            <li key={row.actorId} className="gm-turn-actions__row">
              <b className="gm-turn-actions__name">{row.name}</b>
              <span className={row.ready ? 'gm-turn-actions__line' : 'gm-turn-actions__line gm-turn-actions__line--choosing'}>{row.line}</span>
              {row.ready ? (
                <span className={row.chance === NO_ROLL ? 'gm-turn-actions__chance gm-turn-actions__chance--none' : 'gm-turn-actions__chance'}>{row.chance === NO_ROLL ? NO_ROLL : <DiceWords>{row.chance ?? ''}</DiceWords>}</span>
              ) : (
                <button type="button" className="button-secondary button-secondary--small gm-turn-actions__set" onClick={() => onSetFor(row.actorId)}>
                  {GM_TURN_WORDS.setFor(row.name)}
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="dialog__actions gm-turn-actions__foot">
          <button type="button" className="button-primary" onClick={onNextTurn}>
            {GM_TURN_WORDS.nextTurn}
          </button>
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}

/**
 * Set for <name> (82-11): the players' own choice (TurnActionsSheet) under its own title, with "Set" for Ready and no
 * line to the player. Opened from inside the GM's sheet, it keeps its own form, a card (SheetScope false), and is drawn
 * after the sheet so it stands over it.
 */
export function SetForCard({ actor, step, choices, first = null, onSet, onClose }: { actor: { name: string }; step: string | null; choices: readonly TurnChoice[]; first?: string | null; onSet: (choice: TurnChoice, words: string | null) => void; onClose: () => void }) {
  return (
    <SheetScope.Provider value={false}>
      <TurnActionsSheet counter={sheetCounter(actor.name, step)} label={GM_TURN_WORDS.setFor(actor.name)} hint={null} readyLabel={GM_TURN_WORDS.set} sheet={false} choices={choices} party={[]} first={first} onReady={onSet} onClose={onClose} />
    </SheetScope.Provider>
  );
}

/**
 * The tile as drawn (82-1): the label and the button, which grows to fill the tile (#1133 B, G7; Francis, 2026-12-17:
 * "hide - button can be bigger to fill space": no "… are choosing." line); a line only says why there is nothing to
 * count (reading, not read, nobody here).
 */
export function GmTurnTileView({ title, line, onOpen, cols = 2 }: { title: string; line: string | null; onOpen: () => void; cols?: 1 | 2 | 3 | 4 }) {
  return (
    <Tile cols={cols} phone="full" label={GM_TURN_WORDS.tile} className="gm-turn-actions">
      <button type="button" className="button-secondary gm-turn-actions__open" onClick={onOpen}>
        <span>{title}</span>
        <span aria-hidden="true">›</span>
      </button>
      {line && <span className="tile__line">{line}</span>}
    </Tile>
  );
}

/**
 * The GM's Player Actions for one group: the tile and its sheet. `party` every character in play (other groups' are
 * left out here); `turnAt` the clock's seconds, so each turn opens the sheet by itself once; `step` the time strip's
 * count ("turn 14"); `onNextTurn` the band's own Next turn.
 */
export function GmPlayerActions({
  db,
  user,
  campaignId,
  storeUser,
  group,
  step,
  turnAt,
  party,
  setting,
  placeActivities,
  placeName,
  onNextTurn,
  cols,
}: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The GM on the campaign store: the lines come from it. Null: read here at each change of the log. */
  storeUser: string | null;
  group: number;
  step: string | null;
  turnAt: number;
  party: readonly TurnActor[];
  setting: readonly PlayerAction[];
  placeActivities: readonly PlayerAction[];
  placeName: (placeId: string) => string | null;
  onNextTurn: () => void;
  cols?: 1 | 2 | 3 | 4;
}) {
  const show = useToast();
  const logChanged = useLogChanged();
  const { lines, failed, refresh } = useTurnLines(db, storeUser, campaignId);
  const [open, setOpen] = useState(false);
  const [setFor, setSetFor] = useState<string | null>(null);
  const busy = useRef(false);
  const choices = turnChoices(setting, placeActivities);
  const now = lines ?? [];
  const count = turnReadiness(now, party, group);
  const title = readyTitle(count);
  const everyone = lines !== null && count.total > 0 && count.ready === count.total;

  // Opens by itself once per turn on the last Ready (story 23): only on a change seen here from not all ready to all
  // ready, never on the first read, nor again in the same turn after a line is cleared and set once more.
  const seen = useRef<{ turn: number; wasReady: boolean | null; opened: boolean }>({ turn: turnAt, wasReady: null, opened: false });
  useEffect(() => {
    if (lines === null) return;
    if (seen.current.turn !== turnAt) seen.current = { turn: turnAt, wasReady: null, opened: false };
    if (seen.current.wasReady === false && everyone && !seen.current.opened) {
      seen.current.opened = true;
      setOpen(true);
    }
    seen.current.wasReady = everyone;
  }, [lines, everyone, turnAt]);

  const line = lines === null ? (failed ? GM_TURN_WORDS.notRead : GM_TURN_WORDS.reading) : count.total === 0 ? GM_TURN_WORDS.nobody : null;
  const actor = party.find((a) => a.id === setFor) ?? null;

  async function set(who: TurnActor, choice: TurnChoice, words: string | null) {
    if (busy.current) return show({ text: 'Still saving…' });
    busy.current = true;
    const result = await runCommand(registry, db, user, setTurnAction, { character: who.ref, actionId: choice.id, actionName: choice.name, words });
    busy.current = false;
    if (!result.ok) return show({ text: result.message, error: true });
    setSetFor(null);
    refresh();
    logChanged();
    show({
      text: GM_TURN_WORDS.setToast(who.name, choice.name),
      onUndo: () =>
        void runCommand(registry, db, user, clearTurnAction, { character: who.ref }).then((cleared) => {
          refresh();
          logChanged();
          if (!cleared.ok) show({ text: cleared.message, error: true });
        }),
    });
  }

  return (
    <>
      <GmTurnTileView title={title} line={line} onOpen={() => setOpen(true)} {...(cols ? { cols } : {})} />
      {open && (
        <GmTurnSheet
          counter={sheetCounter(GM_TURN_WORDS.tile, step)}
          title={title}
          rows={gmTurnRows(now, party, group, choices, placeName)}
          onSetFor={setSetFor}
          onNextTurn={() => {
            setOpen(false);
            onNextTurn();
          }}
          onClose={() => setOpen(false)}
        />
      )}
      {open && actor && <SetForCard actor={actor} step={step} choices={choices} first={lineFor(now, actor)?.actionId ?? null} onSet={(choice, words) => void set(actor, choice, words)} onClose={() => setSetFor(null)} />}
    </>
  );
}
