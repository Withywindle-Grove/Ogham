import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { sayFailed } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { ImportedPictures } from './ImportedPictures.tsx';
import { addPicked, importedWords, stillLostWords, tryLostAgain, type ImportedPack, type PackPictures } from './importPictures.ts';

/** A tap while the sheet's pictures are being saved (never a disabled button). */
const STILL_SAVING = 'One moment: the pictures are still being saved.';

type Kept = ImportedPack & {
  bundle: NonNullable<ImportedPack['bundle']>;
  /** The pack was updated, not imported. */
  updated?: boolean;
  /** The Update's Undo: at the sheet's foot while it is open (67-18 B), then on the toast. */
  onUndo?: () => void;
};

/**
 * New campaign's packs whose pictures did not all go in (#2015; page 103, 103-2, approved 2026-12-23): how many, by pack
 * id, for the row under the pack; what is known of one pack, for its next .zip; and the Rules library's own sheet behind
 * the row's "See them". The .zip is held until its pictures are in, so Try again needs no file. A campaign's Setting
 * rules opens the same sheet by itself, after an Import and an Update (#2089).
 */
export function useNotInPictures(db: Db, user: CurrentUser): { counts: Record<string, number>; of: (packId: string) => ImportedPack | undefined; keep: (imported: Kept) => void; see: (packId: string) => void; forget: (packId: string) => void; open: boolean; sheet: ReactNode } {
  const [packs, setPacks] = useState<Record<string, Kept>>({});
  const [seen, setSeen] = useState<string | null>(null);
  const saving = useRef(false);
  // The pack whose lost pictures are on their way again: kept here, so a sheet opened again still says so.
  const [sending, setSending] = useState<string | null>(null);
  const refusal = useBlockedSheet();
  const toast = useToast();
  const now = seen === null ? undefined : packs[seen];

  const without = (all: Record<string, Kept>, packId: string) => Object.fromEntries(Object.entries(all).filter(([id]) => id !== packId));
  const forget = (packId: string) => setPacks((all) => without(all, packId));
  const keep = (imported: Kept) => setPacks((all) => ({ ...without(all, imported.saved.id), ...(imported.out.length > 0 ? { [imported.saved.id]: imported } : {}) }));

  /** The sheet goes with an Update's Undo not used on it: the toast has it from now. */
  const handUndo = () => {
    if (now?.onUndo) toast({ text: `${now.pack.meta.name} was updated.`, onUndo: now.onUndo });
  };
  const leave = useEffectEvent(handUndo);
  useEffect(() => () => leave(), []);

  /** A second go at the sheet's pictures, one at a time: what came in leaves it, and with none left the row goes too. */
  async function again(button: Element | null, go: (imported: Kept) => Promise<PackPictures & { message: string | null }>) {
    if (!now) return;
    if (saving.current) return refusal.explain(STILL_SAVING, '', button);
    saving.current = true;
    const { message, ...pictures } = await go(now).finally(() => {
      saving.current = false;
      setSending(null);
    });
    keep({ ...now, ...pictures });
    if (message) sayFailed(refusal.explain, toast, message, button);
    if (pictures.out.length > 0) return;
    // Another pack's sheet may be open by now: it stays.
    setSeen((id) => (id === now.saved.id ? null : id));
    // The row for pages of the printed sheet that the .zip lacks still stands: not all in yet, so no toast.
    if (now.missingSheet) return handUndo();
    toast({ text: importedWords(now.pack.meta.name, pictures.found.length, now.updated), ...(now.onUndo ? { onUndo: now.onUndo } : {}) });
  }

  return {
    counts: Object.fromEntries(Object.entries(packs).map(([id, { out }]) => [id, out.length])),
    of: (packId) => packs[packId],
    keep,
    see: setSeen,
    forget,
    open: now !== undefined,
    sheet: (
      <>
        {now && (
          <ImportedPictures
            imported={{ ...now, name: now.pack.meta.name, updated: now.updated ?? false, file: now.bundle.name }}
            sending={sending === now.saved.id}
            onTryAgain={(button) =>
              void again(button, async (imported) => {
                setSending(imported.saved.id);
                const pictures = await tryLostAgain(db, user, imported);
                const lost = pictures.out.filter((picture) => picture.why === 'lost').length;
                return { ...pictures, message: lost > 0 ? stillLostWords(lost) : null };
              })
            }
            onAdd={(files) => void (files.length > 0 && again(null, (imported) => addPicked(db, user, imported, files)))}
            onUndo={now.onUndo && ((button) => (saving.current ? refusal.explain(STILL_SAVING, '', button) : now.onUndo?.()))}
            onClose={() => {
              setSeen(null);
              handUndo();
            }}
          />
        )}
        {refusal.sheet}
      </>
    ),
  };
}
