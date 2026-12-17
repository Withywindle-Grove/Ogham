// The book caster's Spell book from the Magic tab's Spellbook button (loop 9a, RC-6 #984), until loop 9c's Spellbook
// sheet (84-E).
import { useState } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { MyCharacter } from '../core/myCharacters.ts';
import type { Db } from '../core/supabase.ts';
import { raceAsPlayed } from '../modules/characters/creation.ts';
import { magicOf } from '../modules/characters/magic.ts';
import { slotsOf, type CharacterPlay } from '../modules/characters/playState.ts';
import { spellBookOf } from '../modules/characters/spellBook.ts';
import { classAsCast } from '../modules/characters/spellListPick.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import { entriesInPlay } from '../modules/library/optionGate.ts';
import { entryByRef } from '../modules/library/stack.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { MagicBlock } from '../ui/MagicBlock.tsx';
import type { characterFigures } from './fromSetting.ts';
import { spellFacts } from './spellFacts.ts';
import { SpellSheet } from './SpellSheet.tsx';

type Figures = ReturnType<typeof characterFigures>;

/**
 * The book caster's Spell book (spec magic-tab-read-and-cast, The bento: "Spellbook… opens the built Spell book tab of
 * the sheet's Magic section"): the sheet's own `MagicBlock`, its Spell book tab only, in a pop-up. A row opens the
 * spell's sheet, with Cast where a casting of it is left. Loop 9c replaces it with the Spellbook sheet (84-E).
 */
export function SpellBookSheet({
  db,
  user,
  character,
  setting,
  figures,
  play,
  castOf,
  onChanged,
  onClose,
}: {
  db: Db;
  user: CurrentUser;
  character: MyCharacter;
  setting: CampaignSetting;
  figures: Figures;
  play: CharacterPlay;
  castOf: (spell: string) => (() => void) | null;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [open, setOpen] = useState<{ id: string; choice: ReturnType<ReturnType<typeof spellFacts>['choiceOf']> } | null>(null);
  const klass = entryByRef(setting.all, 'class', character.classRef) ?? null;
  const race = entryByRef(setting.all, 'race', character.raceRef) ?? null;
  const magic = magicOf({
    klass: classAsCast(klass, character.creation),
    race: raceAsPlayed(race, klass),
    level: character.level,
    book: spellBookOf(character.spellBook),
    prepared: play.prepared,
    slots: slotsOf(figures.filled),
    spells: setting.all.filter((e) => e.kind === 'spell'),
    lists: entriesInPlay(setting.all).filter((e) => e.kind === 'spellList'),
  });
  const book = magic ? { ...magic, tabs: magic.tabs.filter((t) => t.id === 'book') } : null;
  const facts = spellFacts(setting, figures, character);
  const cast = open ? castOf(open.id) : null;
  return (
    <>
      <Dialog label="Spell book" onClose={onClose} wide>
        {book && book.tabs.length > 0 ? <MagicBlock magic={book} kind={facts.kind} onOpen={(row) => setOpen({ id: row.choice.id, choice: row.choice })} /> : <p>No spells in your book yet.</p>}
      </Dialog>
      {open && (
        <SpellSheet
          db={db}
          user={user}
          character={character}
          play={play}
          facts={facts}
          choice={open.choice}
          spell={open.id}
          onCast={
            cast
              ? () => {
                  setOpen(null);
                  cast();
                }
              : null
          }
          onClose={() => setOpen(null)}
          onChanged={onChanged}
        />
      )}
    </>
  );
}

