// Turn the undead (loop 9a, RC-9 #987; spec magic-tab-read-and-cast, The bento's Turn the undead tile, At hand on the
// Player tab, The screens' Turn; mt-10, mt-30; page 84, frames 84-B1 and 84-I1, approved 2026-12-10). The words the tile
// and the pinned block share, and Turn itself: it rolls the turning die on the device, says in the toast which targets
// the roll meets ("Rolled 11: turns 2 HD and 3 HD"), and spends a use through the built `character.useAbility` where the
// ability has uses, with Undo in the toast. The GM says what is turned (mt-30). The turning's data is RC-2's reader
// (`turningOf`), read once here for the tab and At hand.
import type { ReactNode } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { useAbility, type CharacterPlay } from '../modules/characters/playState.ts';
import { turningOf, type Turning } from '../modules/characters/turning.ts';
import { entryByRef } from '../modules/library/stack.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { DieGlyph, dieOf } from '../ui/dice.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import type { characterFigures } from './fromSetting.ts';
import { registry } from './services.ts';
import { rollOn, sidesOf, targetsWords, turnToastText } from './turnWords.ts';

/** The character's turning at its level (RC-2's reader), its table read from the setting by id; null: it doesn't turn. */
export function turningFor(setting: Pick<CampaignSetting, 'all'>, figures: Pick<ReturnType<typeof characterFigures>, 'klass'>, level: number): Turning | null {
  return turningOf(figures.klass, level, (id) => {
    const table = entryByRef(setting.all, 'table', id);
    return table ? { name: table.name, data: table.data } : null;
  });
}

/**
 * The tile's and the pinned block's second line (84-B1, 84-I1): the targets at the turner's level, then the die with its
 * glyph before it (la-12), "2 HD: 5+, 3 HD: 9+, 4 HD: 13+ on ⬡ d20" (84-B1 draws middle dots; words rule 11). With no matrix, the ability's words, then the
 * die. Null when there is nothing to say.
 */
export function TurnTargets({ turning }: { turning: Turning }) {
  const lead = turning.targets === null ? turning.words : targetsWords(turning);
  const die = turning.die ? dieOf(turning.die) : null;
  if (!lead && !turning.die) return null;
  return (
    <span className="turn-targets">
      {lead}
      {turning.die && (
        <>
          {lead ? ' on ' : 'On '}
          <span className="turn-targets__die">
            {die && <DieGlyph die={die} size={16} />}
            {turning.die}
          </span>
        </>
      )}
    </span>
  );
}

/**
 * Turn, as the tile and the pinned block do it: roll the die, toast the roll and the targets met, and spend a use
 * through `character.useAbility` when the ability has uses (Undo gives it back). With none left, or no die the app can
 * roll, Turn stays a button and says why in a pop-up (hard rule 10). `sheet` is that pop-up, to be drawn by the caller.
 */
export function useTurn({ db, user, character, play, onChanged }: { db: Db; user: CurrentUser; character: MyCharacter; play: Pick<CharacterPlay, 'usesSpent'>; onChanged: () => void }): {
  turn: (turning: Turning) => void;
  sheet: ReactNode;
} {
  const toast = useToast();
  const blocked = useBlockedSheet();

  async function mark(name: string, spent: number, of: number, button: Element | null): Promise<boolean> {
    const result = await runCommand(registry, db, user, useAbility, { character, ability: name, spent, of });
    if (!result.ok) {
      // An error back while Turn is on screen: its pop-up (page 92 part 2, 92-8); else the error toast (92-10).
      sayFailed(blocked.explain, toast, result.message, button);
      return false;
    }
    onChanged();
    return true;
  }

  async function turn(turning: Turning) {
    const button = tappedButton();
    const sides = sidesOf(turning.die);
    if (sides === null) return blocked.explain(`Can't roll ${turning.name}`, 'Your setting doesn’t name the die for turning. Roll as your book says, and tell your GM.', button);
    const uses = turning.uses;
    const spent = uses ? Math.min(uses.count, play.usesSpent[turning.name] ?? 0) : 0;
    if (uses && spent >= uses.count) {
      return blocked.explain(`Can't turn now`, `No uses of ${turning.name} left. ${uses.per ? `They come back each ${uses.per}.` : 'Your GM says when they come back.'}`, button);
    }
    // The roll and the targets met are said nowhere else, so the toast stays (page 92 part 2: an effect the screen does
    // not show), its Undo giving the use back.
    const text = turnToastText(rollOn(sides), turning);
    if (!uses) return toast({ text });
    if (await mark(turning.name, spent + 1, uses.count, button)) toast({ text, onUndo: () => void mark(turning.name, spent, uses.count, null) });
  }

  return { turn: (turning) => void turn(turning), sheet: blocked.sheet };
}
