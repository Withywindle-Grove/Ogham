// The one pop-up of a thing (docs/specs/player-tab.md, PLT3; #1836; ptb-24, ptb-28; page 99, 99-P18 to P21, Q10, Q11;
// page 100, 100-P26, Q26): one shape for a weapon, a spell, an ability and an item. In this order: the icon, the name,
// the star and the ✕; what is left now, an item's own button at the right of that line; what the player rolls; its
// conditions; the book's words with the source line; the buttons at the foot, at the right. The words and the acts are the caller's:
// `SpellSheet` and `PowerSheet` (src/app/SpellSheet.tsx) and `ItemPopUp` (src/app/ItemPopUp.tsx) fill it. On the Pack tab
// (#1875; 100-P5, P8, P27) the places stand between the words and the buttons.
import type { ReactNode } from 'react';
import { BookTypeScope, Dialog } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import './ThingPopUp.css';

export function ThingPopUp({
  name,
  icon,
  look,
  spark,
  mark,
  said,
  star,
  left,
  act,
  empty,
  count,
  rolls,
  conditions,
  children,
  source,
  places,
  moves,
  condition,
  foot,
  onClose,
}: {
  name: string;
  icon: SetIconName | 'gem' | 'cards';
  /** The icon's colour: a spell's blue, a power's gold, a weapon in hand's ink, every other thing's quiet. */
  look: 'spell' | 'power' | 'weapon' | 'item';
  /** Before the name, after the icon: the Spark of a thing its reader knows is magic (85-F1b; #2224). */
  spark?: ReactNode;
  /** Marks right after the name (the Magic tab's embers), with `said`, their words in the spoken name. */
  mark?: ReactNode;
  said?: string | undefined;
  star?: ReactNode;
  /** What is left now: its marks and words, on the line under the name. */
  left?: ReactNode;
  /** An item's own button (Drink, Use a charge), at the right of that line (ptb-28). */
  act?: ReactNode;
  /** The Pack tab's (#1875): a bag's Empty, where `act` stands. */
  empty?: ReactNode;
  /** The Pack tab's (#1875): a stack's − and +, first on the same line. */
  count?: ReactNode;
  /** What the player sets and rolls at the table: a weapon's grip and its two rolls, an ability's roll. */
  rolls?: ReactNode;
  /** The Pack tab's (#1877; 100-P9): the conditions on the thing (`ConditionRows`), over the book's words. */
  conditions?: ReactNode;
  /** The book's words, whole. */
  children?: ReactNode;
  source?: ReactNode;
  /** The Pack tab's (#1875): where the thing can go, as tiles (`PlaceTiles`), and the GM's rows over them. With them the foot is the whole width. */
  places?: ReactNode;
  /** A pinned one's place in the player's order. */
  moves?: ReactNode;
  /** The Pack tab's (#1875): Alter condition, first at the foot (#1877); on a phone on a line of its own (100-Q5). */
  condition?: ReactNode;
  foot?: ReactNode;
  onClose: () => void;
}) {
  const line = left || act || empty || count;
  return (
    // In the book's type wherever it opens from: a spell reads the same from Spell lists as from its row (104-G4).
    <BookTypeScope.Provider value>
      <Dialog
        label={name}
        {...(said ? { said } : {})}
        bookHeading
        titleIcon={
          <>
            <span className={`thing-popup__icon thing-popup__icon--${look}`}>
              <Icon name={icon} size={32} />
            </span>
            {spark}
          </>
        }
        titleMark={mark}
        headAction={star}
        onClose={onClose}
      >
        {line && (
          <div className="thing-popup__now">
            {count}
            {left && <div className="thing-popup__left">{left}</div>}
            {act}
            {empty}
          </div>
        )}
        {rolls}
        {conditions}
        {children}
        {source && <p className="book-source">{source}</p>}
        {places}
        {moves}
        {(condition || foot) && (
          <div className={places ? 'dialog__actions thing-popup__foot thing-popup__foot--whole' : 'dialog__actions thing-popup__foot'} {...(condition ? { 'data-toast-above': '' } : {})}>
            {condition}
            {foot}
          </div>
        )}
      </Dialog>
    </BookTypeScope.Provider>
  );
}
