import type { ReactNode } from 'react';
import type { ReadPack } from '../modules/library/packFile.ts';
import { FoldedGroup } from '../ui/creation.tsx';
import { Icon } from '../ui/icons.tsx';
import { CloseButton } from '../ui/parts.tsx';
import { cameInLine, stepWords, unclearHead, unclearNotes, type ImportStep, type LeftPicture } from './packImport.ts';
import { PicturesLeftBehindRow } from './PicturesLeftBehind.tsx';

/** What the card shows: the import running, done, or failed with what to do. */
export type ImportCardState =
  | { state: 'running'; name: string; updated: boolean; step: ImportStep }
  | { state: 'done'; name: string; updated: boolean; pack: ReadPack; leftBehind: readonly LeftPicture[]; zip: boolean; canUndo: boolean }
  | { state: 'failed'; name: string; updated: boolean; message: string; noAnswer?: boolean };

/**
 * The import's card (fx2-11, fx2-25; spec fixes-loop-2, FX2-15; page 72, frames 72-H1, H2, H3 and P7, approved
 * 2026-12-07): it stands where the preview stood, at the top of the Rules library.
 *
 * Running (72-H1): "Importing The Sunken Mill…", the step's line and a bar; the pack's own save is one step with no count,
 * its maps are counted picture by picture (B11). Done (72-H2): the tick and "The Sunken Mill is in your library.", one
 * line of what came in by kind, the fold of what the pack didn't say clearly (closed at first, only when there is one;
 * 72-H3), then Browse it, the one accent. Failed: says so, with the reason and what to do; Try again is the accent.
 * With no answer from the server the pack may be saved all the same, so the title says only that it may have failed, and
 * the card says to look in the library first (#2206).
 * Done or failed, the card closes by the ✕ at its top right (tf-8; ⚑ 3 ruled A, 7 Dec 2026).
 *
 * At its top, as built (B3; the part of 72-H2 added at sitting B): fxl-9's Pictures left behind row with "Import the
 * .zip…", then the accent, so Browse it steps down; and after an Update, fxl-12's Undo, at the start.
 */
export function ImportCard({
  card,
  onClose,
  onBrowse,
  onRetry,
  onUndo,
  zipPicker,
  stillShown,
}: {
  card: ImportCardState;
  onClose: () => void;
  onBrowse: () => void;
  onRetry: () => void;
  onUndo: () => void;
  /** "Import the .zip…" and its hidden file input, as the screen makes them. */
  zipPicker: ReactNode;
  /** After an Update, the line of what players still see of what it dropped (#2083; StillShown.tsx); draws nothing where there is none. */
  stillShown?: ReactNode;
}) {
  const left = card.state === 'done' && card.leftBehind.length > 0;
  return (
    <div className="import-card tile-surface" role="status" aria-label={card.name} data-state={card.state}>
      <div className="import-card__bar-top">
        <h2 className="import-card__head">
          {card.state === 'done' && (
            <span className="import-card__tick">
              <Icon name="tick" size={20} />
            </span>
          )}
          {headWords(card)}
        </h2>
        {/* One Close, the ✕ at the top right (tf-8; ⚑ 3 ruled A by Francis, 7 Dec 2026, in place of 72-H2's text Close).
            None while the import runs: nothing to close yet. */}
        {card.state !== 'running' && <CloseButton onClose={onClose} />}
      </div>
      {card.state === 'running' && <Running step={card.step} />}
      {card.state === 'failed' && (
        <>
          {card.noAnswer ? (
            <p className="import-card__line">Check your connection. Look in your library before you try again.</p>
          ) : (
            <>
              <p className="import-card__line">{card.message}</p>
              <p className="import-card__line auth__meta">Nothing was saved. Check your connection, then try again.</p>
            </>
          )}
          <div className="import-card__foot">
            <button type="button" className="button-primary" onClick={onRetry}>
              Try again
            </button>
          </div>
        </>
      )}
      {card.state === 'done' && (
        <>
          {(left || card.canUndo) && (
            <div className="import-card__top">
              {left && <PicturesLeftBehindRow count={card.leftBehind.length} zip={card.zip} />}
              <div className="import-card__top-foot">
                {card.canUndo && (
                  <button type="button" className="button-secondary button-secondary--small" onClick={onUndo}>
                    <Icon name="anticlockwise-rotation" size={20} />
                    Undo
                  </button>
                )}
                {left && zipPicker}
              </div>
            </div>
          )}
          <p className="import-card__line">{cameInLine(card.pack)}</p>
          <Unclear notes={unclearNotes(card.pack)} />
          {stillShown}
          <div className="import-card__foot">
            <button type="button" className={left ? 'button-secondary' : 'button-primary'} onClick={onBrowse}>
              Browse it
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function headWords(card: ImportCardState): string {
  if (card.state === 'running') return `${card.updated ? 'Updating' : 'Importing'} ${card.name}…`;
  if (card.state === 'failed' && card.noAnswer) return `${card.name} may not have been ${card.updated ? 'updated' : 'imported'}.`;
  if (card.state === 'failed') return `${card.name} wasn't ${card.updated ? 'updated' : 'imported'}.`;
  return card.updated ? `${card.name} was updated.` : `${card.name} is in your library.`;
}

/** The step's line and the bar: full by the maps counted; with no count yet (the pack's own save), the bar stays empty. */
function Running({ step }: { step: ImportStep }) {
  const counted = step.kind === 'maps' && step.of > 0;
  const width = counted ? Math.round((step.done / step.of) * 100) : 0;
  return (
    <>
      <p className="import-card__line auth__meta">{stepWords(step)}</p>
      <div
        className="import-card__bar"
        role="progressbar"
        aria-label={stepWords(step)}
        {...(counted ? { 'aria-valuemin': 0, 'aria-valuemax': step.of, 'aria-valuenow': step.done } : {})}
      >
        <span className="import-card__fill" style={{ inlineSize: `${width}%` }} />
      </div>
    </>
  );
}

/** The fold (72-H2, H3): closed at first; only when the pack left something unclear. */
function Unclear({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <FoldedGroup label={unclearHead(notes.length)}>
      <ul className="import-card__notes">
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </FoldedGroup>
  );
}
