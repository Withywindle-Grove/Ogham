// The GM's ways on, which Move on opens (#1681, #2357; docs/specs/scene-build.md, SB10, SB16; page 97, frame 97-G26): the ways on from here, a row
// each. Callbacks and props only: the rows are travelRows.ts's, the moves src/app/MoveOn.tsx's.
import { useState, type ReactNode } from 'react';
import type { TravelRow } from '../modules/expedition/travelRows.ts';
import { WAY_WORDS } from '../modules/expedition/wayStates.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { Icon, StepIcon } from './icons.tsx';
import { WayBody, type WayMove } from './MoveOnParts.tsx';
import { StackedButton } from './parts.tsx';
import { plainLinks } from '../modules/library/linkMarks.ts';
import './TravelSheet.css';

/** The way a suggestion asks for (SB16): its row glows, with the circle and the name of who asks. */
export interface AskedRow {
  id: string;
  key: string;
  by: string;
  circle: ReactNode;
}

/**
 * One row: its icon, the name in small capitals, then the quiet words. No tap where a button stands on it (`action`).
 * `asked`: the row glows, with who asks. `tone`: what the row is about, as on its tile (#2455): the land, or
 * the players' Rest and Wait (SuggestSheets.tsx) time.
 */
export function TravelRowLine({ icon, name, words, asked = null, tone = 'land', action, onTap }: { icon: ReactNode; name: string; words?: string; asked?: Pick<AskedRow, 'by' | 'circle'> | null; tone?: 'land' | 'time'; action?: ReactNode; onTap?: () => void }) {
  const inside = (
    <>
      <span className={`travel-row__icon travel-row__icon--${tone}`} aria-hidden="true">
        {icon}
      </span>
      <span className="travel-row__text">
        <span className="travel-row__name">{name}</span>
        {words && ' '}
        {words && <span className="travel-row__words">{`– ${plainLinks(words)}`}</span>}
        {asked && <span className="visually-hidden">{`, asked by ${asked.by}`}</span>}
      </span>
      {asked && (
        <span className="travel-row__asker" aria-hidden="true">
          {asked.circle}
        </span>
      )}
      {action}
    </>
  );
  if (!onTap) return <div className="tile-surface travel-row">{inside}</div>;
  return (
    <button type="button" className={asked ? 'tile-surface travel-row travel-row--glowing' : 'tile-surface travel-row'} onClick={onTap}>
      {inside}
    </button>
  );
}

const DOOR = <Icon name="exit-door" size={24} />;

/**
 * The GM's ways on, under the title "Move on" (tsr-55, #2454: Francis kept it on this screen). A row for each way on: footprints,
 * or a door where a lock is shut; the place, then the time and what is in the way. A tap moves the party at once
 * (`onMove`; the move's toast carries Undo). Only a way whose obstacle the GM decides opens a step first ("Do they get
 * through?"). A way that waits for the GM is no tap and has Open the way. With no ways on, Somewhere else
 * stands under the sentence that says so (#2177). At a way out, End expedition is the last row.
 */
export function TravelSheet({
  rows,
  groupLabel = null,
  moveOf,
  asked = null,
  onMove,
  onAnswer,
  onOpenWay,
  onElsewhere,
  onEnd,
  onClose,
  opening = null,
  preview = false,
}: {
  rows: readonly TravelRow[];
  /** The group that goes while the party is split ("Group 2", #2692), said in the title; null: the whole party. */
  groupLabel?: string | null;
  moveOf: (destinationId: string, wayKey: string) => WayMove;
  asked?: AskedRow | null;
  onMove: (destinationId: string, wayKey: string) => void;
  onAnswer: (destinationId: string, wayKey: string, yes: boolean) => void;
  onOpenWay: (route: string, to: string) => void;
  /** Somewhere else, drawn only with no ways on (#2177): opens the place picker. */
  onElsewhere: () => void;
  /** Given only at a Location the pack marks a way out (p2p-22). */
  onEnd?: () => void;
  onClose: () => void;
  /** Opens at one way's step (the gallery and the layout page). */
  opening?: { id: string; key: string } | null;
  /** In place, for the gallery (Dialog's preview). */
  preview?: boolean;
}) {
  const [step, setStep] = useState<{ id: string; key: string } | null>(opening);
  const title = groupLabel ? `Move on: ${groupLabel}` : 'Move on';
  if (step) {
    const move = moveOf(step.id, step.key);
    return (
      // A key per step: the list and each step are separate pop-ups to the Dialog, so its focus and Tab trap start again.
      <SheetScope.Provider key={`${step.id}:${step.key}`} value>
        <Dialog label={move.title} over={title} firstRow={<h2 className="dialog__title">{move.title}</h2>} onClose={onClose} preview={preview}>
          <WayBody move={move} onAnswer={(yes) => onAnswer(step.id, step.key, yes)} onBack={() => setStep(null)} />
        </Dialog>
      </SheetScope.Provider>
    );
  }
  const list = rows.map((row) => {
    const { id, key, place, words, opens } = row;
    return (
      <TravelRowLine
        key={`${id}:${key}`}
        icon={row.locked ? DOOR : <StepIcon name="travel" size={24} />}
        name={place}
        words={words}
        {...(opens
          ? { action: <StackedButton icon="exit-door" label={WAY_WORDS.openButton} aria-label={WAY_WORDS.openLabel(place)} className="travel-row__open" onClick={() => onOpenWay(opens, place)} /> }
          : { asked: asked?.id === id && asked.key === key ? asked : null, onTap: () => (moveOf(id, key).obstacle?.needsApproval === true ? setStep({ id, key }) : onMove(id, key)) })}
      />
    );
  });
  if (rows.length === 0)
    list.push(
      <p key="none" className="travel-sheet__none">No ways on from here in your packs.</p>,
      <TravelRowLine key="elsewhere" icon={<Icon name="pin" size={24} />} name="Somewhere else" words="no time passes" onTap={onElsewhere} />,
    );
  if (onEnd) list.push(<TravelRowLine key="end" icon={DOOR} name="End expedition" onTap={onEnd} />);
  return (
    // From the foot on a phone, as tall as its rows (scene-build, the sheets' rule).
    <SheetScope.Provider key="list" value>
      <Dialog label={title} onClose={onClose} preview={preview} wide>
        <div className="travel-sheet__rows">{list}</div>
      </Dialog>
    </SheetScope.Provider>
  );
}
