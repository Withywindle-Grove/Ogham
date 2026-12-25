// The trap's pop-up on the Scene (scene-build SB24; #1697; page 97, 97-G71 to 97-G74, approved 2026-12-22, and the
// phone's 97-H27 to 97-H30) in the component gallery: armed, disarmed and sprung, a treasure trap with its words shown,
// and one whose state isn't known, as at a place read ahead. Then what the player it caught is told (97-P36), and with a
// very long name. The Scene's own pieces, in the book's faces. Invented words only.
import type { ReactElement, ReactNode } from 'react';
import type { PlayersNotice } from '../app/playersNotices.ts';
import { NoticeTile } from '../app/PlayersNotices.tsx';
import { TrapSheet } from '../app/TrapPopUp.tsx';
import { ALERT_TITLE } from '../app/trapWords.ts';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { trapRowsOf } from '../modules/expedition/trapRows.ts';
import type { TrapState } from '../modules/expedition/trapState.ts';
import { withTraps } from '../testing/bookPlaces.ts';
import { BookFaces } from '../ui/BookFaces.tsx';
import { BookPartWords } from '../ui/BookRows.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactElement;

const nothing = () => {};
const { place } = withTraps('1');
const CARD = bookCardOf(bookRowsOf(place, []));
const TRAPS = trapRowsOf(place);

function Trap({ row, state, shown = false }: { row: string; state: TrapState | null; shown?: boolean }) {
  const part = CARD.parts.find((p) => p.row.id === row);
  const trap = TRAPS.get(row);
  if (!part || !trap) return null;
  return (
    <TrapSheet
      preview
      trap={trap}
      words={<BookPartWords part={part} tableEntry={() => null} />}
      state={state}
      eye={{ shown, onToggle: nothing, glowClass: (className) => className }}
      rules={<RuleBookButton label="Trap rules" onOpen={nothing} />}
      onPick={nothing}
      onClose={nothing}
    />
  );
}

const caught = (about: string, did: string): PlayersNotice => ({ ref: { kind: 'trap', about }, kind: 'trap', title: ALERT_TITLE, did });

export function TrapPopUpSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  const tile = (name: string, notice: PlayersNotice) => (
    <Specimen name={name}>
      <BookFaces>
        <div className="players-notices">
          <NoticeTile notice={notice} onPutAway={nothing} />
        </div>
      </BookFaces>
    </Specimen>
  );
  return (
    <>
      <Specimen name="Armed: red, with the chance that it springs">
        <Trap row="loose-planks" state="armed" />
      </Specimen>
      <Specimen name="Disarmed: green">
        <Trap row="loose-planks" state="disarmed" />
      </Specimen>
      <Specimen name="Sprung: blue">
        <Trap row="oil-jar" state="sprung" />
      </Specimen>
      <Specimen name="A treasure trap, its words shown to the players">
        <Trap row="iron-box" state="armed" shown />
      </Specimen>
      <Specimen name="Read ahead: its state isn't known, so none is marked">
        <Trap row="oil-jar" state={null} />
      </Specimen>
      {tile('What it did, told to the player it caught', caught('gallery-trap', '4\u00a0damage taken. On fire for 3\u00a0turns.'))}
      {tile('Told to a player with two caught characters, a very long name', caught('gallery-trap-long', 'Wren Saltmarsh-Underhill of the Long Quay: 999\u00a0damage taken. On fire for 3\u00a0turns. Your boots are full of cold black water.'))}
    </>
  );
}
