// Your characters, from ⋯ on the Player tab (PLT12, #1847; page 99, 99-P30, P31 and, on a phone, 99-Q18, approved
// 2026-12-22): the player's approved characters, the one they play marked "Playing now", the others with Play. On an
// expedition Play asks the GM: the row then says "Waits for the GM", with Take back, and the present character stays.
// The built page, with its other acts, is under ≡. It reads and sends nothing itself: `Characters.tsx` has both.
import type { MyCharacter } from '../../core/myCharacters.ts';
import type { Db } from '../../core/supabase.ts';
import type { CampaignSetting } from '../../modules/library/settingInPlay.ts';
import { entryByRef } from '../../modules/library/stack.ts';
import { BookType } from '../../ui/creation.tsx';
import { Dialog, SheetScope } from '../../ui/Dialog.tsx';
import { Icon } from '../../ui/icons.tsx';
import { tappedButton, useRefusal } from '../../ui/refusal.tsx';
import { Portrait } from '../Portrait.tsx';
import { WAITS_FOR_GM } from '../switchWords.ts';
import './YourCharactersSheet.css';

export function YourCharactersSheet({
  db,
  characters,
  entries,
  waitsFor,
  onPlay,
  onTakeBack,
  onClose,
}: {
  db: Db;
  /** The player's approved characters, not the archived ones. */
  characters: readonly MyCharacter[];
  /** The setting's entries, for each class's name; empty until they are read. */
  entries: CampaignSetting['all'];
  /** The character a request waits for. */
  waitsFor: string | null;
  /** Both answer why the tap was refused, or null. */
  onPlay: (character: MyCharacter) => Promise<string | null>;
  onTakeBack: () => Promise<string | null>;
  onClose: () => void;
}) {
  const { tip, failed } = useRefusal();
  const tapped = async (act: () => Promise<string | null>) => {
    const button = tappedButton();
    const refused = await act();
    if (refused !== null) failed(refused, button);
  };
  const lineOf = (character: MyCharacter) => {
    const className = character.classRef ? entryByRef(entries, 'class', character.classRef)?.name : undefined;
    return className ? `${className}, level ${character.level}` : `Level ${character.level}`;
  };
  // The one played first, as drawn; the others in the page's order.
  const rows = [...characters].sort((a, b) => Number(b.active) - Number(a.active));
  return (
    <BookType popUps>
      <SheetScope.Provider value>
        <Dialog label="Your characters" wide onClose={onClose}>
          <ul className="your-characters">
            {rows.map((character) => {
              const waits = !character.active && character.id === waitsFor;
              return (
                <li key={character.id} className={`tile-surface your-characters__row${character.active ? ' your-characters__row--now' : ''}${waits ? ' your-characters__row--waits' : ''}`}>
                  <Portrait db={db} campaignId={character.campaignId} assetId={character.portraitAssetId} name={character.name} />
                  <span className="your-characters__who">
                    <b className="your-characters__name">{character.name}</b>
                    <span className="your-characters__line">{lineOf(character)}</span>
                  </span>
                  {character.active && <span className="your-characters__now">Playing now</span>}
                  {waits && (
                    <span className="your-characters__waits" role="status">
                      <Icon name="end-session" size={24} />
                      {WAITS_FOR_GM}
                    </span>
                  )}
                  {!character.active && (
                    <button
                      type="button"
                      className="button-secondary your-characters__act"
                      aria-label={waits ? `Take back: ${character.name}` : `Play ${character.name}`}
                      onClick={() => void tapped(waits ? onTakeBack : () => onPlay(character))}
                    >
                      {waits ? 'Take back' : 'Play'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {tip}
        </Dialog>
      </SheetScope.Provider>
    </BookType>
  );
}
