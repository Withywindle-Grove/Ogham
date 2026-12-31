// The end of a row that gives treasure, on the GM's card (#2383; approved by Francis, 28 Dec 2026): the open hand after the
// row's last word while something can be given, then a quiet "✓ Given". No button of its own: the tap is the row's, and
// the row's button says it to a screen reader. No line round the row (Francis, 29 Dec 2026).
import type { Giving } from '../modules/expedition/treasureHere.ts';
import { Icon } from './icons.tsx';

/**
 * The same after a thing that a sentence names (#2385), inside its link: a tap on the hand is the link's own, not the
 * row's behind it. The last word and the sign never part.
 */
export function NamedWithSign({ children, giving }: { children: string; giving: Exclude<Giving, 'none'> }) {
  const lastWord = children.search(/\S+\s*$/);
  return (
    <>
      {children.slice(0, lastWord)}
      <span className="book-rows__signed">
        {children.slice(lastWord)}
        <span className="book-rows__sign" aria-hidden="true">
          <Sign giving={giving} />
        </span>
      </span>
    </>
  );
}

export function GiveSign({ giving }: { giving: Giving }) {
  if (giving === 'none') return null;
  // A space first: the sign goes to the next line where the last word fills its own.
  return (
    <span aria-hidden="true">
      {' '}
      <Sign giving={giving} />
    </span>
  );
}

/** "✓ Given": also a request's, once it was told (`RequestNotes.tsx`). */
export const Given = () => (
  <span className="book-rows__given">
    <Icon name="tick" size={16} /> Given
  </span>
);

function Sign({ giving }: { giving: Exclude<Giving, 'none'> }) {
  if (giving === 'given') return <Given />;
  // Not read yet: the hand's room is kept, so no word moves when it comes.
  return (
    <span className={giving === 'unread' ? 'book-rows__hand book-rows__hand--unread' : 'book-rows__hand'}>
      <Icon name="open-palm" size={24} />
    </span>
  );
}
