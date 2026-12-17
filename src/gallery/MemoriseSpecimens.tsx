// Memorise in the component gallery (loop 9b, MP-3 #991; page 84, frame 84-C2, approved 2026-12-10): "Open Memorise,
// no book at hand" opens the real sheet (`MemoriseSheet`, the same wrappers the Magic tab opens it in: its own sheet
// scope and the book's faces) with no book at hand, for the layout check (tests/layout/memorise.spec.ts). The app
// reaches 84-C2 only once loop 9c gives books a state (SB-6 #1000); until then this is its one way in.
import { useState, type ReactElement, type ReactNode } from 'react';
import { MemoriseSheet } from '../app/MemoriseSheet.tsx';
import { spellSheetView } from '../modules/characters/memorisePray.ts';

const NO_BOOK = spellSheetView({
  klass: { spellcasting: { type: 'book', castingType: 'arcane', recover: 'restAndStudy' } },
  play: { prepared: [{ spell: 'glimmer', level: 1 }], chosen: null, spellsCast: {} },
  slots: [2],
  candidates: new Map([[1, ['glimmer']]]),
  spellData: () => ({}),
  classKeys: [],
  bookAtHand: false,
});
const nothing = () => {};

export function MemoriseSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  const [open, setOpen] = useState(false);
  return (
    <Specimen name="Memorise, the real sheet with no book at hand (84-C2)">
      <button type="button" className="button-secondary" onClick={() => setOpen(true)}>
        Open Memorise, no book at hand
      </button>
      {open && (
        <MemoriseSheet
          view={NO_BOOK}
          nameOf={(spell) => spell}
          lineOf={() => ''}
          reversedNameOf={(spell) => spell}
          levelTitle={(level) => `Level ${level}`}
          manyOf={(level) => `level ${level} spells`}
          wayOf={() => 'normal'}
          emptyBook={false}
          firstSpellsOpen={false}
          onMore={nothing}
          onFewer={nothing}
          onWay={nothing}
          onOpen={nothing}
          onSameAsToday={nothing}
          onMemorise={nothing}
          onRules={nothing}
          onBook={nothing}
          onClose={() => setOpen(false)}
        />
      )}
    </Specimen>
  );
}
