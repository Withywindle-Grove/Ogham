// The pins for the Player tab's hosted sheet (row P3; pg28-3, pg28-7): the pinned names leave the foot's rows' lines,
// and a pinned one's own pop-up (its entry) ends with Move up and Move down.
import type { CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { noPlayRow, pinnedNames, type CharacterPlay } from '../../modules/characters/playState.ts';
import type { SheetPins } from '../CharacterSheet.tsx';
import { EntryPinStar, movePinTo, PinMoves } from './PlayerTraits.tsx';

/** `withUses`: the names of the traits with uses, which a pin can also stand for. `onRefused`: a move that did not save. */
export function sheetPinsOf({
  db,
  user,
  character,
  play,
  withUses,
  onChanged,
  onRefused,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  play: CharacterPlay;
  withUses: readonly string[];
  onChanged: () => void;
  onRefused: (words: string) => void;
}): SheetPins {
  return {
    names: play.pins.filter((p) => p.kind === 'trait').map((p) => p.key),
    star: (name) => <EntryPinStar db={db} user={user} character={character} name={name} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} plain />,
    moves: (name, names) => {
      const live = pinnedNames(play.pins, [...names, ...withUses]);
      return <PinMoves name={name} live={live} onMove={(from, to) => void movePinTo(db, user, character, play.pins, live, from, to).then((result) => (result.ok ? onChanged() : onRefused(result.message)))} />;
    },
  };
}
