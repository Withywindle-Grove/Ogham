// A creature's or a person's box (scene-build SB7; page 97, 97-G13, 97-G19, 97-H3; #1679): the name with its count, what
// it is in a few words, and its stat line; a tap opens its one pop-up. The encounter panel draws one for each it meets,
// and the Encounter sheet's Location puts the same words in its own boxes. One part, so that a creature with two hit
// points changes here alone (#2010).
import { useState } from 'react';
import { BookDetailPopUp, countedName, type BookDetail } from './BookDetail.tsx';
import { StatLine } from './StatBlock.tsx';
import { plainLinks } from '../modules/library/linkMarks.ts';
import './CreatureBox.css';

/**
 * The words in the box: "Tide crab ×2 – A clicking shore scavenger." and the stat line, a person's from the block they use.
 * `note`: the words that tell it from another box that reads the same, first after the name (108-3, #2693).
 */
export function CreatureWords({ detail, name, count, note }: { detail: BookDetail | undefined; name: string; count?: string | null; note?: string | undefined }) {
  const uses = detail?.uses;
  const said = uses === undefined ? detail?.shown.notes[0] : detail?.kind;
  return (
    <>
      <span>
        <strong>{countedName(name, count)}</strong>
        {note && <em>{` – ${plainLinks(note)}`}</em>}
        {said && <em>{` – ${plainLinks(said)}`}</em>}
      </span>
      <StatLine figures={(uses === undefined ? detail?.shown : uses?.shown)?.line ?? []} />
    </>
  );
}

export function CreatureBox({ detail }: { detail: BookDetail }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="creature-box" aria-haspopup="dialog" aria-label={`${countedName(detail.name, detail.count)}: read it`} onClick={() => setOpen(true)}>
        <CreatureWords detail={detail} name={detail.name} count={detail.count} />
      </button>
      {open && <BookDetailPopUp detail={detail} onClose={() => setOpen(false)} />}
    </>
  );
}
