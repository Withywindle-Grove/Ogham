// Moving on between linked spots, as parts (plan dec-7-linked-spots-screens.md piece 4a; mc-41, mc-41a, mc-42, mc-42a;
// mockup december/01 frames 11, 12, 13, F2, F2b). Callbacks and props only: no request is sent and no move is made here.
// Shown in the gallery and on the layout page (`layout.html?moveOn=…`).
//
// - `ObstacleBlock`: "Obstacle: <name>", on a slightly different tone (mc-41, mc-41a), the extra time and the book's note;
//   variant **locked** (EB8; 69-10): "Locked: <name>" with the lock, the key and who carries it, the lock's note.
// - `WayBody`: a way's step, for the GM's Travel (TravelSheet.tsx) and a proposal.
// - `ProposalSheet`: a proposed way, the same sheet with who asked and the count beside the ✕ (F2, F2b; mc-42a).
// - `CallerAskCard`: the caller's ask, open in Waiting for you (sl-1; 81-3 C): who asks, where and how, Not now and Move.
import { useId, type ReactNode } from 'react';
import { WAY_WORDS } from '../modules/expedition/wayStates.ts';
import { Dialog } from './Dialog.tsx';
import { DiceWords } from './dice.tsx';
import { Icon, StatusIcon, StepIcon } from './icons.tsx';
import { plainLinks } from '../modules/library/linkMarks.ts';
import './MoveOnParts.css';

/** An obstacle on a way, as the GM's sheet shows it (mc-41, mc-41a): its name, its extra time and the book's note. */
export interface ObstacleView {
  /** Its name ("the breakwater’s gap"); none when the pack names none: the heading is "Obstacle" alone. */
  name?: string | null;
  /** "2 turns more." (`obstacleExtraWords`), or empty. */
  extra: string;
  /** The book's note: the GM's to read, never a player's (mc-28a). */
  note: string;
  /** The GM decides whether they get through (`barrier.needsApproval`). */
  needsApproval: boolean;
  /**
   * A shut lock on the way (EB8; 69-10, 69-11): the key's name, as the pack names the item (null: the lock names none,
   * and the block shows the lock and its note only); who carries it ("Wren carries it."); the lock's own note.
   */
  lock?: { key: string | null; carriers: string | null; note: string } | null;
}

/**
 * The obstacle block: "Obstacle: <name>" on a slightly different tone (mc-41a), then the extra time and the note. A
 * shut lock (EB8; 69-10, 69-11 B, C, F): "Locked: <name>" after the lock mark, then "Opens with the **Iron key**. Wren
 * carries it.", the lock's note and the obstacle's, each a line.
 */
export function ObstacleBlock({ obstacle }: { obstacle: ObstacleView }) {
  if (obstacle.lock) return <LockedBlock obstacle={obstacle} lock={obstacle.lock} />;
  const heading = obstacle.name ? `Obstacle: ${obstacle.name}` : 'Obstacle';
  const words = [obstacle.extra, obstacle.note].filter(Boolean).join(' ');
  return (
    <div className="obstacle-block" role="group" aria-label={heading}>
      <p className="obstacle-block__head">{heading}</p>
      {words && <p className="obstacle-block__words">{plainLinks(words)}</p>}
    </div>
  );
}

/**
 * A lock's key and who carries it (elb-6 A; 69-10, 69-11 C): "Opens with the **Iron key**. Wren carries it." Move on's
 * locked step and the door pop-up's locked door (97-G63; Francis, 11 Dec 2026) say it the same way.
 */
export function KeyLine({ keyName, carriers }: { keyName: string; carriers: string | null }) {
  return (
    <p className="obstacle-block__words">
      {`${WAY_WORDS.opensWith} `}
      <strong>{keyName}</strong>
      {`.${carriers ? ` ${carriers}` : ''}`}
    </p>
  );
}

function LockedBlock({ obstacle, lock }: { obstacle: ObstacleView; lock: NonNullable<ObstacleView['lock']> }) {
  const heading = WAY_WORDS.lockedHead(obstacle.name ?? null);
  return (
    <div className="obstacle-block" role="group" aria-label={heading}>
      <p className="obstacle-block__head obstacle-block__head--lock">
        <StatusIcon name="lock" size={20} />
        <span>{heading}</span>
      </p>
      {obstacle.extra && <p className="obstacle-block__words">{obstacle.extra}</p>}
      {lock.key && <KeyLine keyName={lock.key} carriers={lock.carriers} />}
      {lock.note && <p className="obstacle-block__words">{plainLinks(lock.note)}</p>}
      {obstacle.note && <p className="obstacle-block__words">{plainLinks(obstacle.note)}</p>}
    </div>
  );
}

/** One way's move, as its sheet says it before anything happens (frames 12, 13, F2, F2b; page 24, WY1a). */
export interface WayMove {
  /** The sheet's title, the way and where to: "Row to 1. The Jetty" (WY1a). It says where, so no line repeats it. */
  title: string;
  /** "2 turns, and 2 more for the obstacle: 4 turns." (`takesWords`) */
  takes: string;
  /** "Encounter check, 1 in 6.", "a roll on Encounters in the harbour." (`thenWords`); none when no check is asked. */
  then?: string | null;
  /** A crossing's change of method, "to Wilderness, as The Shingle Beach is played." (EB7; 69-18 A); none without one. */
  changes?: string | null;
  obstacle?: ObstacleView | null;
  /** A shut lock's Yes leaves it open (EB8): the route's id and the lock's name, sent with the move. Not drawn. */
  opens?: { route: string; label: string | null } | null;
}

/**
 * The sheet's short lines: who asked, how long, the check after (frame 12's list, less light and rest; page 24, WY1a:
 * no Where line, the title says it).
 */
function MoveSummary({ move, askedBy }: { move: WayMove; askedBy?: string }) {
  const line = (icon: Parameters<typeof Icon>[0]['name'], term: string, value: ReactNode) => (
    <div className="move-summary__line">
      <dt>
        <Icon name={icon} size={20} />
        {term}
      </dt>
      <dd>{value}</dd>
    </div>
  );
  return (
    <dl className="move-summary">
      {askedBy && line('players', 'Asked by', `${askedBy}.`)}
      {line('clock', 'Takes', move.takes)}
      {move.then && line('encounter-check', 'Then', <DiceWords>{move.then}</DiceWords>)}
      {move.changes && line('journey', 'Changes', move.changes)}
    </dl>
  );
}

/**
 * The question at the foot of the sheet's body, No then Yes (Claude's order, 28 Dec 2026, #2321). A way whose obstacle the GM decides: "Do they get through?", both
 * equal and plain (frame 13, F2). A proposed way with none: "Do they go?", Yes the accent (F2b). (The GM's own way with
 * none has no step: its tap moves, sl-9.)
 */
function Answer({ decide, onAnswer }: { decide: boolean; onAnswer: (yes: boolean) => void }) {
  return (
    <div className="move-sheet__ask">
      <p className="move-sheet__question">{decide ? 'Do they get through?' : 'Do they go?'}</p>
      <div className="move-sheet__two">
        {/* #1133 C-19 (Francis, 2026-12-19): each button of the pair has its icon at the left of its word. */}
        <button type="button" className="button-secondary" onClick={() => onAnswer(false)}>
          <Icon name="cancel" size={20} />
          No
        </button>
        <button type="button" className={decide ? 'button-secondary' : 'button-primary'} onClick={() => onAnswer(true)}>
          <Icon name="check-mark" size={20} />
          Yes
        </button>
      </div>
    </div>
  );
}

/**
 * A way's sheet body: the obstacle first, then the short lines, then the question. No line explains what the log keeps
 * (p2p-17: "no explaining lines"; page 24, WY1a). The GM's own step, only for a way whose obstacle the GM decides
 * (`onBack`; page 44, PU1 A, sf-15; sl-9 took the plain way's step and its Move away): Back alone in the foot. A
 * proposal's: Not now alone in it (`foot`).
 */
export function WayBody({ move, askedBy, onAnswer, onBack, foot }: { move: WayMove; askedBy?: string; onAnswer: (yes: boolean) => void; onBack?: () => void; foot?: ReactNode }) {
  const decide = move.obstacle?.needsApproval === true;
  return (
    <>
      {move.obstacle && <ObstacleBlock obstacle={move.obstacle} />}
      <MoveSummary move={move} askedBy={askedBy} />
      <Answer decide={decide} onAnswer={onAnswer} />
      {(onBack || foot) && (
        <div className="dialog__actions">
          {onBack ? (
            <button type="button" className="button-secondary" onClick={onBack}>
              Back
            </button>
          ) : (
            foot
          )}
        </div>
      )}
    </>
  );
}

/**
 * A proposed way, the sheet that opens by itself for the GM (F2, F2b; mc-42, mc-42a): "<Name> proposes" over the
 * title, the count beside the ✕ when several wait ("1 of 3"), the obstacle first if the way has
 * one, who asked, then the answer; Not now in the foot.
 */
export function ProposalSheet({
  id,
  askedBy,
  move,
  count,
  onAnswer,
  onNotNow,
  onClose,
  preview = false,
}: {
  /**
   * The proposal's id: its Dialog's key, so the next proposal after Yes or Not now opens as a pop-up of its own and
   * the focus and the Tab trap start again (the re-review of #755).
   */
  id: string;
  /** Who proposed it ("Wren"). */
  askedBy: string;
  move: WayMove;
  count?: string | null;
  onAnswer: (yes: boolean) => void;
  onNotNow: () => void;
  onClose: () => void;
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
}) {
  return (
    <Dialog key={id} label={move.title} over={`${askedBy} proposes`} onClose={onClose} preview={preview} wide headAction={count ? <span className="move-sheet__count">{count}</span> : undefined}>
      <WayBody
        move={move}
        askedBy={askedBy}
        onAnswer={onAnswer}
        foot={
          <button type="button" className="button-secondary button-secondary--small" onClick={onNotNow}>
            Not now
          </button>
        }
      />
    </Dialog>
  );
}

/**
 * The caller's ask, as Waiting for you draws it open (sl-1; page 81, frame 81-3 C): "Wenna, the caller: move on", the
 * place and the way in one line ("To 4. The Miller's Loft, climbing, 2 turns."), then Not now and Move, equal, side by
 * side. Move is the accent when the ask holds the page's (`accent`). Set aside (`aside`, after Not now) it keeps Move
 * alone, plain: the ask still waits.
 */
export function CallerAskCard({
  title,
  line,
  accent = false,
  aside = false,
  onNotNow,
  onMove,
}: {
  title: string;
  line: string;
  accent?: boolean;
  aside?: boolean;
  onNotNow: () => void;
  onMove: () => void;
}) {
  const id = useId();
  return (
    <section className="caller-ask" aria-labelledby={id}>
      <h3 id={id} className="caller-ask__title">
        {title}
      </h3>
      <p className="caller-ask__line">{line}</p>
      <div className={aside ? 'caller-ask__one' : 'move-sheet__two'}>
        {!aside && (
          <button type="button" className="button-secondary" onClick={onNotNow}>
            <Icon name="cancel" size={20} />
            Not now
          </button>
        )}
        <button type="button" className={accent && !aside ? 'button-primary' : 'button-secondary'} onClick={onMove}>
          <StepIcon name="travel" size={20} />
          Move
        </button>
      </div>
    </section>
  );
}
