// "What players see" (K22c; ruling k22-1, k22-3, picks 1 to 3; page 33, frames K22b, K22c, K22i 2, approved
// 2026-11-21): the GM's form for an unidentified item's "Appearance" and "What you notice", each starting from the line's
// words, either may be emptied, a quiet line under each saying what an empty one gives. Save runs inventory.editLook at
// once with its toast and Undo; Save with nothing changed closes and says nothing. Opened from inside the item's sheet:
// its own form, the Sheet, centred on a tablet and from the foot on a phone (K22b, K22i), with a toast placed above it
// (ToastHost, `data-toast-above`).
import { useId, useState, type FormEvent } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { keepingRow } from './undoWords.ts';
import { editItemLook, type InventoryLine, type NamedCarrier } from '../modules/inventory/inventory.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { WithInfo } from '../ui/WithInfo.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import type { Run } from './packHelpers.ts';
import { registry } from './services.ts';
import './RevealPopup.css';

/** A field that grows to its words, so nothing is cut (K22c, 3). */
const grow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = 'auto';
  // Its borders too: the height set is the whole box.
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
};

export function WhatPlayersSee({
  line,
  carrier,
  singular,
  db,
  user,
  run,
  busy,
  onClose,
}: {
  line: InventoryLine;
  carrier: NamedCarrier;
  /** The item's category's singular name, what an empty "Appearance" reads as ("Ring"). */
  singular: string;
  db: Db;
  user: CurrentUser;
  campaign: OpenCampaign;
  run: Run;
  busy: boolean;
  onClose: () => void;
}) {
  const id = useId();
  const [appearsAs, setAppearsAs] = useState(line.appearsAs ?? '');
  const [noticed, setNoticed] = useState(line.noticed ?? '');

  function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (appearsAs.trim() === (line.appearsAs ?? '').trim() && noticed.trim() === (line.noticed ?? '').trim()) return onClose();
    const edited = keepingRow(() => runCommand(registry, db, user, editItemLook, { line: { id: line.id, carrier, version: line.version }, appearsAs, noticed }));
    // No toast (page 92 part 2, nfg-7g, 92-7): the line reads its new look; the change's Undo is the log's.
    void run(edited.write).then((done) => {
      if (done) onClose();
    });
  }

  return (
    <SheetScope.Provider value>
      <Dialog label="What players see" onClose={onClose}>
        {/* A toast still up when the form opens sits above it on a phone, as over the Reveal pop-up (ToastHost), so it
            never lands on a field (Home Two's audit of #50, finding 3). */}
        <form className="what-players-see" onSubmit={save} data-toast-above>
          <div className="field">
            {/* What an empty box does opens from the ⓘ after the label (#1133 C-74; #2456). */}
            <WithInfo className="label" info={<InfoWords title="Appearance" words={`Left empty, it reads as “${singular}”.`} />}>
              <label htmlFor={`${id}-appears`}>Appearance</label>
            </WithInfo>
            <textarea
              id={`${id}-appears`}
              ref={grow}
              className="field__input field__textarea what-players-see__field"
              rows={1}
              maxLength={200}
              value={appearsAs}
              onChange={(event) => {
                setAppearsAs(event.target.value.replace(/\n/g, ' '));
                grow(event.target);
              }}
              onKeyDown={(event) => {
                // One line: Enter saves, as in a plain field.
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
          </div>
          <div className="field">
            <WithInfo className="label" info={<InfoWords title="What you notice" words="Left empty, players see no such line." />}>
              <label htmlFor={`${id}-noticed`}>What you notice</label>
            </WithInfo>
            <textarea
              id={`${id}-noticed`}
              ref={grow}
              className="field__input field__textarea what-players-see__field"
              rows={3}
              maxLength={2000}
              value={noticed}
              onChange={(event) => {
                setNoticed(event.target.value);
                grow(event.target);
              }}
            />
          </div>
          <div className="dialog__actions">
            <button type="submit" className="button-primary" aria-busy={busy}>
              Save
            </button>
          </div>
        </form>
      </Dialog>
    </SheetScope.Provider>
  );
}
