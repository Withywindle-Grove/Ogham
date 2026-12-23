// The players' notices in the component gallery (scene-build SB14; #1689; page 97, 97-P1, approved 2026-12-21): the tile
// of a call that pays, of a rumour, of a level, and messy data (a very long name and a long text). The GM's, one line and a
// long one (scene-build SB2; #1670; 97-G39, approved 2026-12-21). A rest's two tiles and the GM's answers in a split party
// (scene-build SB11; #1684; 97-P19, 97-P20, approved 2026-12-21; no frame draws the GM's answers). Invented words.
import type { ReactElement, ReactNode } from 'react';
import { GmNoticeTile } from '../app/gmNotices.tsx';
import { GmRestAnswers } from '../app/GmRest.tsx';
import { NoticeTile } from '../app/PlayersNotices.tsx';
import type { PlayersNotice } from '../app/playersNotices.ts';
import { RestTile } from '../app/PlayersRestTile.tsx';
import type { RestRuleText } from '../app/RestRule.tsx';
import type { RestAsk, RestFlow } from '../modules/expedition/restFlow.ts';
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

const REST_RULE: RestRuleText = { text: 'Sit a turn in every three, or grow weary and slow on the long causeway.', home: null, links: null, source: 'Causeway Rules, page 14' };
const rest = (group: number, answer: RestFlow['answer']): RestFlow => ({ group, members: [], from: 0, due: true, called: null, forced: false, open: true, stepsLeft: 0, answer });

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
  const asked = (name: string, ask: RestAsk) => (
    <Specimen name={name}>
      <BookFaces>
        <div className="players-notices">
          <RestTile ask={ask} view={{ rule: REST_RULE, answer: nothing }} />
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
      {asked('A rest due, the caller’s', 'due')}
      {asked('A rest due, no caller', 'elect')}
      <Specimen name="A rest due, the GM’s answers in a split party">
        <BookFaces>
          <GmRestAnswers
            flows={[rest(1, 'rest'), rest(2, null)]}
            rule={REST_RULE}
            waitsFor={(flow) => (flow.group === 1 ? 'Fenna of the Long Causeway below the Old Lantern answers for the group.' : 'No caller to answer. The players are asked to elect one.')} // words: names
            split
            step="Next turn"
            onAnswer={nothing}
          />
        </BookFaces>
      </Specimen>
    </>
  );
}
