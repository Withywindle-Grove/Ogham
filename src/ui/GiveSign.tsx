// The end of a row that gives treasure, on the GM's card (#2383; approved by Francis, 28 Dec 2026): the open hand after the
// row's last word while something can be given, then a quiet "✓ Given". No button of its own: the tap is the row's, and
// the row's button says it to a screen reader. The outline round the words is BookRows.css's.
import type { Giving } from '../modules/expedition/treasureHere.ts';
import { Icon } from './icons.tsx';

export function GiveSign({ giving }: { giving: Giving }) {
  if (giving === 'none') return null;
  // A space first: the sign goes to the next line where the last word fills its own.
  if (giving === 'given')
    return (
      <span aria-hidden="true">
        {' '}
        <span className="book-rows__given">
          <Icon name="tick" size={16} /> Given
        </span>
      </span>
    );
  // Not read yet: the hand's room is kept, so no word moves when it comes.
  return (
    <span aria-hidden="true">
      {' '}
      <span className={giving === 'unread' ? 'book-rows__hand book-rows__hand--unread' : 'book-rows__hand'}>
        <Icon name="open-palm" size={24} />
      </span>
    </span>
  );
}
