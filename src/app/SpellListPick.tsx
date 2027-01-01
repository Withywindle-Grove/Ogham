// The spell list of an approved character that has none (#2575; drawing approved 2026-12-30): its class got a choice of
// lists after the character was made. The Magic tab's last row and a level's choice of spells both say so, and both open
// this pop-up, for the character's player and for the GM (Francis, 2027-01-01, #2803).
import { useState, type ReactNode } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { madeFreeform } from '../modules/characters/freeform.ts';
import { pickOwed, picksAsPlayer } from '../modules/characters/pickOwed.ts';
import { setSpellList } from '../modules/characters/spellListSet.ts';
import { BookType, PickRow } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import type { SpellListOwed } from './spellListOwed.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import './SpellListPick.css';

/** Who picks, for which character (one made by hand is the GM's to pick for); `onSet` reads the character again. */
export interface SpellListBy {
  db: Db;
  user: CurrentUser;
  character: CharacterRef & { name: string; creation: unknown };
  onSet: () => void;
}

/** The pick itself: `tap` opens the pop-up for who may pick and says why it can't for anyone else, or with no `by` (the gallery). */
export function useSpellListPick(by: SpellListBy | null, owed: SpellListOwed | null, explain: (title: string, why: string, button?: Element | null) => void): { may: boolean; tap: () => void; popUp: ReactNode } {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const asPlayer = !!by && picksAsPlayer(by.user, by.character) && !madeFreeform(by.character.creation);
  const may = !!by && (asPlayer || isGm(by.user, by.character.campaignId));

  async function pick({ db, user, character, onSet }: SpellListBy, list: { id: string; name: string }, offered: readonly string[]) {
    setOpen(false);
    const done = asPlayer ? await runCommand(registry, db, user, pickOwed, { character, pick: { list: list.id } }) : await runCommand(registry, db, user, setSpellList, { character, list: list.id, offered });
    onSet();
    if (!done.ok) return toast({ text: done.message, error: true });
    const row = answeredRow(done);
    toast({
      text: `${list.name} picked`,
      onUndo: () =>
        void undoAnswered((on) => undoLatest(registry, db, user, character.campaignId, (asPlayer ? pickOwed : setSpellList).name, on), row).then((undone) => {
          const why = whyNotUndone(undone);
          if (why) toast({ text: why, error: true });
          onSet();
        }),
    });
  }

  function tap() {
    if (by?.character.archived) explain(`${by.character.name} is archived`, 'Restore the character to change it.', tappedButton());
    else if (!may) explain('Ask your GM', 'Only your GM can pick the spell list.', tappedButton());
    else setOpen(true);
  }

  return {
    may,
    tap,
    popUp: open && by && owed && (
      <BookType>
        <Dialog label="Spell list" onClose={() => setOpen(false)}>
          <div className="spell-list-pick">
            {owed.lists.map((list) => (
              <PickRow key={list.id} name={list.name} picked={false} onPick={() => void pick(by, list, owed.offered)} onOpen={() => undefined} entry={{ headings: [], description: [] }} />
            ))}
          </div>
        </Dialog>
      </BookType>
    ),
  };
}
