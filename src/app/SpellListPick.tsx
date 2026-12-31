// The spell list of an approved character that has none (#2575; drawing approved 2026-12-30): its class got a choice of
// lists after the character was made. The Magic tab's last row and a level's choice of spells both say so, and both open
// this pop-up for the GM; a player reads who can pick it.
import { useState, type ReactNode } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import type { CharacterRef } from '../modules/characters/commands.ts';
import { characterListId, listChoicesOf } from '../modules/characters/spellListPick.ts';
import { setSpellList } from '../modules/characters/spellListSet.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { BookType, PickRow } from '../ui/creation.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import './SpellListPick.css';

/** The lists still to pick from: every one the class offers, and those of them that the packs hold, by name. */
export interface SpellListOwed {
  offered: string[];
  lists: { id: string; name: string }[];
}

/** What the character's class offers while none of it is picked; null with one picked, or with no choice to make. */
export function spellListOwed(setting: Pick<CampaignSetting, 'all'>, character: { classRef: string | null; creation: unknown }): SpellListOwed | null {
  const klass = entryByRef(setting.all, 'class', character.classRef)?.data ?? null;
  const offered = listChoicesOf(klass);
  if (offered.length === 0 || characterListId(klass, character.creation)) return null;
  // As at creation: not a list that the campaign's choices switch off.
  const inPlay = entriesInPlay(setting.all);
  const lists = offered.flatMap((id) => {
    const list = entryByRef(inPlay, 'spellList', id);
    return list ? [{ id, name: list.name }] : [];
  });
  return lists.length > 0 ? { offered, lists } : null;
}

/** Who picks, for which character; `onSet` reads the character again. */
export interface SpellListBy {
  db: Db;
  user: CurrentUser;
  character: CharacterRef & { name: string };
  onSet: () => void;
}

/** The pick itself: `tap` opens the pop-up for the GM and says why it can't for anyone else, or with no `by` (the gallery). */
export function useSpellListPick(by: SpellListBy | null, owed: SpellListOwed | null, explain: (title: string, why: string, button?: Element | null) => void): { gm: boolean; tap: () => void; popUp: ReactNode } {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const gm = !!by && isGm(by.user, by.character.campaignId);

  async function pick({ db, user, character, onSet }: SpellListBy, list: { id: string; name: string }, offered: readonly string[]) {
    setOpen(false);
    const done = await runCommand(registry, db, user, setSpellList, { character, list: list.id, offered });
    onSet();
    if (!done.ok) return toast({ text: done.message, error: true });
    const row = answeredRow(done);
    toast({
      text: `${list.name} picked`,
      onUndo: () =>
        void undoAnswered((on) => undoLatest(registry, db, user, character.campaignId, setSpellList.name, on), row).then((undone) => {
          const why = whyNotUndone(undone);
          if (why) toast({ text: why, error: true });
          onSet();
        }),
    });
  }

  function tap() {
    if (by?.character.archived) explain(`${by.character.name} is archived`, 'Restore the character to change it.', tappedButton());
    else if (!gm) explain('Ask your GM', 'Only your GM can pick the spell list.', tappedButton());
    else setOpen(true);
  }

  return {
    gm,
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
