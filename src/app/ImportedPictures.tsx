import { useRef, useState } from 'react';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { ListRow, RowList, StackedButton, StackedGroup, WarningLine, WarningSign } from '../ui/parts.tsx';
import { notInWords, outTitle, outWords, type ImportedPack } from './importPictures.ts';
import { countsLine } from './PackPreview.tsx';
import './ImportedPictures.css';

/** What the sheet says of the import: the pack's name, whether it was an Update, and the file it came from. */
export interface ImportedSheet extends Pick<ImportedPack, 'pack' | 'found' | 'out'> {
  name: string;
  updated: boolean;
  file: string;
}

/**
 * The import's result when a picture did not go in (B14; page 24, IM1b; redrawn on page 103, frame 103-1A, approved
 * 2026-12-23, #2015): a Sheet (the centred card from 700 px, from the foot on a phone; fx3-7, #813), "Imported" over the
 * pack's name; a ticked row for the bundle and what the pack holds, one for the maps that are in, then a row for each
 * picture that is not, a creature's or a person's too, with the reason.
 *
 * Its foot: "Try again", the one accent, sends every lost picture again; a picture no second try can bring (not in the
 * .zip, not readable) waits for "Add from a file", beside it. With none lost, the accent is IM1b's own "Add it". While
 * the lost ones are sent, their rows say "Saving it now.". The ✕ closes the sheet.
 *
 * After an Update it carries the Update's Undo at its foot's start (fxl-12, ⚑ C-3; page 67, 67-18 B, 67-19 B). On a phone
 * the sheet asks for a toast above its top edge (`data-toast-above`; 67-19 A), so an error toast never covers its foot.
 */
export function ImportedPictures({
  imported,
  onTryAgain,
  onAdd,
  onUndo,
  onClose,
}: {
  imported: ImportedSheet;
  /** Sends the lost pictures again; done when each has gone in or is lost again. */
  onTryAgain: (button: Element) => Promise<void>;
  onAdd: (files: File[]) => void;
  /** After an Update only. */
  onUndo?: (button: Element) => void;
  onClose: () => void;
}) {
  const picker = useRef<HTMLInputElement>(null);
  const [trying, setTrying] = useState(false);
  const { found, out } = imported;
  const lost = out.some((picture) => picture.why === 'lost');
  const wanted = out.filter((picture) => picture.why !== 'lost');
  const tick = <Icon name="tick" size={20} />;
  const tryAgain = async (button: Element) => {
    setTrying(true);
    try {
      await onTryAgain(button);
    } finally {
      setTrying(false);
    }
  };
  const add = (label: string, variant: 'primary' | 'secondary') => <StackedButton icon="easel" label={label} variant={variant} onClick={() => picker.current?.click()} />;
  return (
    <SheetScope.Provider value>
      <Dialog label={imported.name} over={imported.updated ? 'Updated' : 'Imported'} onClose={onClose}>
        <RowList dotted>
          <ListRow icon={tick} title={imported.file} sub={`The pack: ${countsLine(imported.pack.counts)}.`} />
          {found.length > 0 && <ListRow icon={tick} title={`${found.length === 1 ? '1 map' : `${found.length} maps`}: ${found.map((map) => map.title).join(', ')}.`} />}
          {out.map((picture) => (
            // The icon column is kept, empty: the words line up under the ticked rows'.
            <ListRow
              key={picture.id}
              icon={<span />}
              title={outTitle(picture)}
              sub={trying && picture.why === 'lost' ? <span role="status">Saving it now.</span> : <WarningLine>{outWords(picture)}</WarningLine>}
            />
          ))}
        </RowList>
        <div className={`sheet-foot sheet-foot--end imported-pictures__foot${onUndo ? ' sheet-foot--split' : ''}`} data-toast-above="">
          {onUndo && (
            <button type="button" className="button-secondary button-secondary--small" onClick={(event) => onUndo(event.currentTarget)}>
              <Icon name="anticlockwise-rotation" size={20} />
              Undo
            </button>
          )}
          {lost ? (
            <StackedGroup>
              {wanted.length > 0 && add('Add from a file', 'secondary')}
              <button type="button" className="button-primary stacked-button" onClick={(event) => void tryAgain(event.currentTarget)}>
                Try again
              </button>
            </StackedGroup>
          ) : (
            add(wanted.length === 1 ? 'Add it' : 'Add them', 'primary')
          )}
          {wanted.length > 0 && (
            <input
              ref={picker}
              type="file"
              accept="image/*"
              multiple={wanted.length > 1}
              hidden
              aria-label={`Choose the missing ${wanted.length === 1 ? 'picture' : 'pictures'}: ${wanted.map((picture) => picture.file).join(', ')}`}
              onChange={(event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = '';
                onAdd(files);
              }}
            />
          )}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}

/** The row under a pack on New campaign (103-2): "3 pictures did not go in.", in the Pictures left behind row's look. */
export function PicturesNotInRow({ count }: { count: number }) {
  return <ListRow icon={<WarningSign size={20} />} title={notInWords(count)} />;
}
