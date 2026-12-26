// A use of an ability spent or given back on the new Player tab (docs/specs/player-tab.md, PLT3, PLT5; #2210): the one way
// to write it, for the left's rows and pop-ups (LeftPins.tsx) and for the marks on an ability's page in the Abilities book
// (99-P36, 99-Q22; ptb-29).
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import { whenQueueEmpty } from '../../core/commandQueue.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { loadCharacterPlay, noPlayRow, useAbility, type CharacterPlay } from '../../modules/characters/playState.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { BookTypeScope, SheetScope } from '../../ui/Dialog.tsx';
import { sayFailed, tappedButton } from '../../ui/onScreen.ts';
import { UseDots } from '../../ui/parts.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { registry } from '../services.ts';

type Input = { db: Db; user: CurrentUser; character: MyCharacter; play: CharacterPlay; onChanged: () => void };

/** `mark` sets how many uses are spent, at once; draw `sheet` once, where a refusal may open. */
export function useAbilityUses({ db, user, character, play, onChanged }: Input) {
  const toast = useToast();
  const blocked = useBlockedSheet();

  async function write(ability: string, spent: number, of: number, button: Element | null): Promise<boolean> {
    const result = await runCommand(registry, db, user, useAbility, { character, ability, spent, of });
    if (result.ok) onChanged();
    else sayFailed(blocked.explain, toast, result.message, button);
    return result.ok;
  }

  /** One use back from what is spent now, read at the tap: more may be spent since the toast came. */
  async function giveBack(ability: string, of: number) {
    await whenQueueEmpty(db, character.campaignId);
    const now = await loadCharacterPlay(db, character.id);
    if (!now) return toast({ text: 'Couldn’t undo that. Check your connection and try again.', error: true });
    const spent = now.usesSpent[ability] ?? 0;
    if (spent > 0) await write(ability, spent - 1, of, null);
  }

  /** The marks show it, so no toast; but the first one makes the character's play row, and the log has no Undo on a line that made a row: its toast has it. */
  async function mark(ability: string, spent: number, of: number) {
    const first = noPlayRow(play);
    if ((await write(ability, spent, of, tappedButton())) && first) toast({ text: `Used ${ability}, ${of - spent} of ${of} left`, onUndo: () => void giveBack(ability, of) });
  }

  return { mark, explain: blocked.explain, sheet: blocked.sheet };
}

/** The marks on an ability's page: a green mark spends a use, a ring gives one back; the book stays open. */
export function BookUses({ name, left, spent, ...input }: Input & { name: string; left: number; spent: number }) {
  const uses = useAbilityUses(input);
  const of = left + spent;
  return (
    <>
      <UseDots name={name} uses={of} spent={spent} onChange={(next) => void uses.mark(name, next, of)} />
      {/* Why a tap was refused is a pop-up of its own form, not the book's. */}
      <SheetScope.Provider value={false}>
        <BookTypeScope.Provider value={false}>{uses.sheet}</BookTypeScope.Provider>
      </SheetScope.Provider>
    </>
  );
}
