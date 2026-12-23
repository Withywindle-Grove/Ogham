// Rule book (06, Components): the standard control that opens a rule (Francis, 2026-12-22): the bare open book, no box and no words, with a spoken
// label, 44 px, at the top right next to the ✕ (`Dialog`'s `headAction`). A tap opens the rule's words over what is
// open, which keeps its place under it.
import { useState } from 'react';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import { RuleText } from './RuleText.tsx';
import './RuleBook.css';

export function RuleBook({ name, blocks }: { name: string; blocks: readonly RuleBlock[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="rule-book" aria-label={`${name} rule`} onClick={() => setOpen(true)}>
        <Icon name="open-book" />
      </button>
      {open && (
        // A pop-up opened from inside a sheet keeps its own form (CLAUDE.md, Things Claude gets wrong).
        <SheetScope.Provider value={false}>
          <Dialog label={name} onClose={() => setOpen(false)} reading>
            {blocks.length > 0 ? <RuleText blocks={blocks} /> : <p>The pack gives no words for this rule.</p>}
          </Dialog>
        </SheetScope.Provider>
      )}
    </>
  );
}
