// First spells put off with Decide later, finished from the To finish card: creation's groups in a pop-up. Done writes
// the book and takes the step off the card.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { bookOf, picksFromBook, type FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { setSpellBook, spellsKnown, type SpellBookCharacter } from '../modules/characters/spellBook.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { SpellPicker } from './levelUpPickers.tsx';
import { registry } from './services.ts';
import type { SpellsLeft } from './spellsLeft.ts';
import { saveToFinish } from './toFinish.ts';

export function FinishSpells({ db, user, character, name, plan, left, tables, onClose, onSaved }: { db: Db; user: CurrentUser; character: SpellBookCharacter; name: string; plan: FirstSpellsPlan; left: SpellsLeft; tables: CampaignSetting['all']; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const book = spellsKnown(left.spellBook);
  // As it stood at opening, though the sheet reads again meanwhile.
  const [start] = useState(() => picksFromBook(plan, book));
  async function save(picked: readonly string[]) {
    // Only what stood ticked can go out of the book again: any other spell (one the GM gave, one copied since) stays.
    const ticked = new Set(bookOf(plan, start));
    const next = [...picked, ...book.filter((id) => !ticked.has(id) && !picked.includes(id))];
    const same = next.length === book.length && next.every((id) => book.includes(id));
    const saved = same ? { ok: true as const } : await runCommand(registry, db, user, setSpellBook, { character, spellIds: next });
    const done = saved.ok ? await saveToFinish(db, user, character, 'spells', false) : saved;
    // The pop-up closes first, so an error is a late one (92-10).
    if (!done.ok) toast({ text: done.message, error: true });
    onSaved();
  }
  return (
    <SpellPicker
      title={name}
      plan={plan}
      start={start}
      level={left.level}
      tables={tables}
      tiles
      onDone={(picked) => {
        onClose();
        void save(picked);
      }}
      onClose={onClose}
    />
  );
}
