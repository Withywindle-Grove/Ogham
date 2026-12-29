// The pins for the Player tab's hosted sheet (row P4): the star in an ability's or a trait's own pop-up.
import type { CurrentUser } from '../../core/commands.ts';
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import { noPlayRow, type CharacterPlay } from '../../modules/characters/playState.ts';
import type { SheetPins } from '../CharacterSheet.tsx';
import { EntryPinStar } from './PlayerTraits.tsx';

export function sheetPinsOf({ db, user, character, play, onChanged }: { db: Db; user: CurrentUser; character: MyCharacter; play: CharacterPlay; onChanged: () => void }): SheetPins {
  return { star: (name) => <EntryPinStar db={db} user={user} character={character} name={name} pins={play.pins} noRow={noPlayRow(play)} onChanged={onChanged} plain /> };
}
