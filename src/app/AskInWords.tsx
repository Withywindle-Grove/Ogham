// "Ask for another item" (#2262; docs/specs/town.md, TWN8; picture M46, approved 2026-12-27): the player writes what they
// look for, and the GM answers with a thing and its price. The words go to the GM alone (L8).
import { useState } from 'react';
import { ASK_WORDS_MAX } from '../modules/requests/townOrders.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { ASK_WORDS } from './askWords.ts';
import type { Explain } from './eyeTaps.tsx';

export function AskInWords({ busy, explain, onAsk, onClose }: { busy: boolean; explain: Explain; onAsk: (words: string) => void; onClose: () => void }) {
  const [words, setWords] = useState('');
  return (
    <Dialog label={ASK_WORDS.another} onClose={onClose}>
      <textarea className="field__input field__textarea" aria-label={ASK_WORDS.what} placeholder={ASK_WORDS.what} rows={4} maxLength={ASK_WORDS_MAX} value={words} onChange={(event) => setWords(event.target.value)} />
      <div className="dialog__actions">
        <button type="button" className="button-secondary" onClick={onClose}>
          <Icon name="cancel" size={24} />
          Cancel
        </button>
        <button type="button" className="button-primary" aria-busy={busy || undefined} onClick={() => (words.trim() ? onAsk(words.trim()) : explain(ASK_WORDS.writeFirst, '', tappedButton()))}>
          <Icon name="quill-ink" size={24} />
          {ASK_WORDS.ask}
        </button>
      </div>
    </Dialog>
  );
}
