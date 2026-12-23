// The players' notices in the component gallery (scene-build SB14; #1689; page 97, 97-P1, approved 2026-12-21): the tile
// of a call that pays, of a rumour, of a level, and messy data (a very long name and a long text). The GM's, one line and a
// long one (scene-build SB2; #1670; 97-G39, approved 2026-12-21). Invented words.
import type { ReactElement, ReactNode } from 'react';
import { GmNoticeTile } from '../app/gmNotices.tsx';
import { NoticeTile } from '../app/PlayersNotices.tsx';
import type { PlayersNotice } from '../app/playersNotices.ts';
import { BookFaces } from '../ui/BookFaces.tsx';

const nothing = () => {};
const HOOK: PlayersNotice = {
  ref: { kind: 'hook', about: 'gallery-hook' }, kind: 'hook', title: 'A call to adventure, for the party',
  told: { words: 'The harbour office wants the manifest of the cog on the bar. No questions as to how.', pays: '50 crowns', origin: ['Mother Tallow, harbour clerk', 'The harbour office, Day 1'] },
};
const RUMOUR: PlayersNotice = {
  ref: { kind: 'rumour', about: 'gallery-rumour' }, kind: 'rumour', title: 'A rumour, for Wren',
  told: { words: 'They say the bell under the breakwater still rings on a spring tide.', pays: '', origin: ['Day 1'] },
};
const LEVEL: PlayersNotice = { ref: { kind: 'level', about: 'gallery-level' }, kind: 'level', title: 'Level 4 is ready', open: nothing };
const MESSY: PlayersNotice = {
  ref: { kind: 'hook', about: 'gallery-messy' }, kind: 'hook', title: 'A call to adventure, for Fenna of the Long Causeway below the Old Lantern', // words: names
  told: {
    words: 'Whatever is raised from the weir pool, a third is yours, and the reeve will swear to it before the whole of the quay, the ferrymen and the eel-wives, if only the drowned ledger comes back before the spring tide.',
    pays: 'A third of what is raised, 999 crowns at the most',
    origin: ['Brannoch Underhill-Vane of the Lantern Wardens, reeve of the long quay', 'The harbour office of the Seventh Sluice at Saltwick Stair, Day 999'],
  },
};

export function NoticeTileSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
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
      {tile('A call that pays', HOOK)}
      {tile('A rumour', RUMOUR)}
      {tile('A level', LEVEL)}
      {tile('A very long name and text', MESSY)}
      <Specimen name="The GM’s">
        <BookFaces>
          <div className="players-notices">
            <GmNoticeTile icon="night-sleep" words="Party rests." tap="close" onTap={nothing} onClose={nothing} />
            <GmNoticeTile icon="leather-boot" words="Party will travel to the Long Causeway below the Old Lantern at Saltwick Stair." tap="close" onTap={nothing} onClose={nothing} />
            <GmNoticeTile icon="hourglass" words="Vote" tap={null} onTap={nothing} side={<div className="notice-tile__side">2:41</div>} />
            <GmNoticeTile
              icon="night-sleep"
              words="Party rests until morning"
              tap={null}
              onTap={nothing}
              onClose={nothing}
              below={
                <div className="notice-tile__below">
                  <button type="button" className="button-secondary">
                    Encounter
                  </button>
                </div>
              }
            />
          </div>
        </BookFaces>
      </Specimen>
    </>
  );
}
