// The words of a switch of characters during an adventure (PLT12, #1847; page 99, 99-P31, 99-G4), on both sides.
import type { CharacterSwitch } from '../modules/characters/characterSwitch.ts';

/** On the row, the card and the phone's drawer. */
export const WAITS_FOR_GM = 'Waits for the GM';

/** "Play as" on a toast (`joinedToast`): the same words, with the name. */
export const waitsToast = (name: string) => `${name} waits for the GM.`;

/**
 * What the player is told once their request no longer waits; null where their own tap ended it. `asked` and `playing`:
 * the names, null where the player can't read them (a character given on) or plays none.
 */
export function switchEndedWords({ status, endReason }: Pick<CharacterSwitch, 'status' | 'endReason'>, asked: string | null, playing: string | null): string | null {
  const name = asked ?? 'that character';
  const over = 'Your request has ended.';
  switch (status) {
    case 'approved':
      return `Your GM said yes. You now play ${name}.`;
    case 'refused':
      return `Your GM said no to ${name}.${playing ? ` You still play ${playing}.` : ''}`;
    case 'switched':
      return `The expedition ended. You now play ${name}.`;
    case 'ended':
      if (endReason === 'died') return `${asked ?? 'The character you asked for'} is dead. ${over}`;
      if (endReason === 'archived') return `${asked ?? 'The character you asked for'} was archived. ${over}`;
      return `You can't play ${name} now. ${over}`;
    default:
      return null;
  }
}

/** Who asks, as the GM knows them: by the character they play, else by their own name. */
export interface Asker {
  player: string;
  playing: string | null;
}
const whose = ({ player, playing }: Asker) => (playing ? `${playing}’s player` : player);

/** The GM's note (99-G4). */
export const switchAskedWords = (who: Asker, asked: string | null) => `${whose(who)} asks to play ${asked ?? 'another character'}.`;

/** The GM's toast after Yes or No. */
export const switchAnsweredWords = (yes: boolean, who: Asker, asked: string | null) =>
  yes ? `${whose(who)} now plays ${asked ?? 'another character'}.` : `You said no to ${asked ?? 'another character'}.`;
