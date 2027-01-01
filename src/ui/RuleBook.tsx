// Rule book (06, Components) for one rule given by its name and words, in no reader: the open book (RuleBookButton), at
// the top right next to the ✕ (`Dialog`'s `headAction`). A tap opens the words over what is open, which keeps its place
// under it. `source`: the book and its page, muted under the words.
import { useState } from 'react';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { RuleBookButton } from './RuleBookButton.tsx';
import { RuleText } from './RuleText.tsx';

export function RuleBook({ name, blocks, source = null }: { name: string; blocks: readonly RuleBlock[]; source?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <RuleBookButton label={`${name} rule`} onOpen={() => setOpen(true)} />
      {open && (
        // A pop-up opened from inside a sheet keeps its own form (CLAUDE.md, Things Claude gets wrong).
        <SheetScope.Provider value={false}>
          <Dialog label={name} onClose={() => setOpen(false)} reading>
            {blocks.length > 0 ? <RuleText blocks={blocks} /> : <p>The pack gives no words for this rule.</p>}
            {source && <p className="rule-text__source rule-text__source--below">{source}</p>}
          </Dialog>
        </SheetScope.Provider>
      )}
    </>
  );
}
