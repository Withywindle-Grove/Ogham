// First spells put off with Decide later, finished from the To finish card: creation's groups in a pop-up. Done writes
// the book and takes the step off the card.
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { bookOf, picksFromBook, withoutRolled, type FirstSpellsPlan } from '../modules/characters/firstSpells.ts';
import { loadRolledSpells } from '../modules/characters/rolledSpells.ts';
import { pickOwed } from '../modules/characters/pickOwed.ts';
import { setSpellBook, spellsKnown, type SpellBookCharacter } from '../modules/characters/spellBook.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { SpellPicker } from './levelUpPickers.tsx';
import { addsAsOwed } from './addToBook.ts';
import { registry } from './services.ts';
import type { SpellsLeft } from './spellsLeft.ts';
import { saveToFinish } from './toFinish.ts';

/** What Done saved, as the sheet's row now holds it: shown at once, with no new read (#2778). */
export interface SavedSpells {
  spellBook: readonly string[];
  /** The creation record, when the step came off it. */
  creation?: Record<string, unknown>;
}

interface FinishSpellsProps {
  db: Db;
  user: CurrentUser;
  character: SpellBookCharacter;
  name: string;
  plan: FirstSpellsPlan;
  left: SpellsLeft;
  tables: CampaignSetting['all'];
  onClose: () => void;
  /** Left empty when a save failed: the sheet reads again. */
  onSaved: (saved?: SavedSpells) => void;
}

/** Reads first which spells a level's roll gave: they are in the book, and none of them is a first spell (#2569). */
export function FinishSpells(props: FinishSpellsProps) {
  const toast = useToast();
  const { db, character, onClose } = props;
  const [rolled, setRolled] = useState<string[] | null>(null);
  const unread = useRef(() => {});
  useEffect(() => {
    unread.current = () => {
      onClose();
      toast({ text: "Couldn't read your spells. Check your connection, then open this again.", error: true });
    };
  });
  const actorId = character.id;
  useEffect(() => {
    let current = true;
    const take = (found: string[] | null) => {
      if (!current) return;
      if (found) setRolled(found);
      else unread.current();
    };
    void loadRolledSpells(db, actorId).then(take, () => take(null));
    return () => {
      current = false;
    };
  }, [db, actorId]);
  return rolled && <SpellsToFinish {...props} rolled={rolled} />;
}

function SpellsToFinish({ db, user, character, name, plan: whole, left, rolled, tables, onClose, onSaved }: FinishSpellsProps & { rolled: readonly string[] }) {
  const toast = useToast();
  const book = spellsKnown(left.spellBook);
  const plan = withoutRolled(whole, rolled);
  // As it stood at opening, though the sheet reads again meanwhile.
  const [start] = useState(() => picksFromBook(plan, book.filter((id) => !rolled.includes(id))));
  async function save(picked: readonly string[]) {
    // Only what stood ticked can go out of the book again: any other spell (one the GM gave, one copied since) stays.
    const ticked = new Set(bookOf(plan, start));
    // Once in play its player only adds what is owed, after what the book has; the plan then holds nothing of that.
    const owing = addsAsOwed(user, character);
    const added = picked.filter((id) => !book.includes(id));
    const next = owing ? [...book, ...added] : [...picked, ...book.filter((id) => !ticked.has(id) && !picked.includes(id))];
    const same = next.length === book.length && next.every((id) => book.includes(id));
    const saved = same
      ? null
      : owing
        ? await runCommand(registry, db, user, pickOwed, { character, pick: { spellIds: added } })
        : await runCommand(registry, db, user, setSpellBook, { character, spellIds: next });
    // Level-0 spells owed stand on To finish without a step of their own to take off.
    const step = (!saved || saved.ok) && character.toFinish?.includes('spells') ? await saveToFinish(db, user, character, 'spells', false) : null;
    const wrong = [saved, step].find((done) => done && !done.ok);
    // The pop-up closes first, so an error is a late one (92-10).
    if (wrong && !wrong.ok) {
      toast({ text: wrong.message, error: true });
      return onSaved();
    }
    if (saved || step) onSaved({ spellBook: next, ...(step?.ok ? { creation: step.creation } : {}) });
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
