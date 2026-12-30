// The players' notices in the component gallery (scene-build SB14; #1689; page 97, 97-P1, approved 2026-12-21): the tile
// of a call that pays, of a rumour, of a level, and messy data (a very long name and a long text). The GM's, one line and a
// long one (scene-build SB2; #1670; 97-G39, approved 2026-12-21). A rest's two tiles and the GM's answers in a split party
// (scene-build SB11; #1684; 97-P19, 97-P20, approved 2026-12-21; no frame draws the GM's answers). The GM's night (SB26;
// #1805; 97-G95 to 97-G97, 97-G99, approved 2026-12-22; who stood watch, #2426, approved 2026-12-28). Invented words.
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import { GmNoticeTile } from '../app/gmNotices.tsx';
import { NightAsk, nightNotice, NightSlept, type Sleeper } from '../app/GmNight.tsx';
import { GmRestAnswers } from '../app/GmRest.tsx';
import { NoticeTile } from '../app/PlayersNotices.tsx';
import type { PlayersNotice } from '../app/playersNotices.ts';
import { RestTile } from '../app/PlayersRestTile.tsx';
import { circleInitials } from '../app/partyCircles.ts';
import type { RestRuleText } from '../app/restWords.ts';
import type { Db } from '../core/supabase.ts';
import type { GroupNight } from '../modules/expedition/groupNights.ts';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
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

const NIGHT: GroupNight = { id: 'gallery-night', group: 1, beganAt: 0, endsAt: 32_400, broken: false };
const NIGHT_RULE: RuleBlock[] = [{ kind: 'p', lead: '', text: 'Whoever sleeps the night through wakes with 1 HP more and new spells.' }, { kind: 'source', text: 'Causeway Rules, page 15' }];
const sleepersOf = (names: string[]): Sleeper[] => {
  const people = names.map((name) => ({ id: name, name }));
  return people.map((p) => ({ ...p, initials: circleInitials(people).get(p.id)!, portraitAssetId: null }));
};
const FEW = sleepersOf(['Wren', 'Ash', 'Briar', 'Moss']);
const MANY = sleepersOf(['Fenna of the Long Causeway below the Old Lantern', 'Brannoch', 'Ivo', 'Tallow', 'Wren', 'Ash', 'Briar', 'Moss', 'Reed', 'Pike']); // words: names

/** One not answered, one that stays, and one of a very long name. */
const EFFECTS = [
  { id: 'gallery-sight', characterId: 'Wren', who: 'Wren', name: 'Heron’s sight', bonus: false, words: 'The sight stays [[mark:b|until the traveler rests]].' },
  { id: 'gallery-lame', characterId: 'Wren', who: 'Wren', name: 'Marsh luck', bonus: false, words: null },
  { id: 'gallery-long', characterId: 'Briar', who: 'Briar', name: 'The blessing of the Old Lantern over the Long Causeway at Saltwick Stair', bonus: false, words: 'From the shrine keeper.' },
];

/** The casters, who of them stood watch, and the setting's rule. */
const watchOf = (casters: Sleeper[], stood: string[]) => ({ casters, stood: new Set(stood), rule: { name: 'Slept badly or stood watch.', words: 'Roll 1d8 for each spell you cast. On a 1 it fizzles.' } });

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
  const slept = (sleepers: Sleeper[], well: string[], lines: { well: string; badly: string }, effects: ComponentProps<typeof NightSlept>['effects'] = [], watch: ComponentProps<typeof NightSlept>['watch'] = null) => (
    <NightSlept db={{} as Db} campaignId="gallery" sleepers={sleepers} well={new Set(well)} lines={lines} effects={effects} answers={new Map([['gallery-lame', 'stays']])} watch={watch} onAnswer={nothing} onToggle={nothing} onMorning={nothing} />
  );
  const night = (name: string, now: GroupNight, quiet: boolean, below: ReactElement) => {
    const { icon, words, side, below: drawn } = nightNotice({ night: now, until: '21:00', quiet, split: false, rule: NIGHT_RULE, below, onClose: nothing });
    return (
      <Specimen name={name}>
        <BookFaces>
          <div className="players-notices">
            <GmNoticeTile icon={icon} words={words} tap={null} onTap={nothing} onClose={nothing} side={side && <div className="notice-tile__side">{side}</div>} below={drawn && <div className="notice-tile__below">{drawn}</div>} />
          </div>
        </BookFaces>
      </Specimen>
    );
  };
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
              words="Party rests until 21:00"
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
      {night('The night (97-G95): the place’s check, once', NIGHT, false, <NightAsk check="Roll 1d6 once for the night. On a 1, something comes." onEncounter={nothing} onQuiet={nothing} />)}
      {night('The night with no check where the party is', NIGHT, false, <NightAsk check={null} onEncounter={nothing} onQuiet={nothing} />)}
      {night('The night is broken (97-G96)', { ...NIGHT, broken: true }, false, slept(FEW, ['Wren'], { well: 'New spells.', badly: 'No new spells.' }))}
      {night('A quiet night where the table rolls (97-G99)', NIGHT, true, slept(FEW, ['Wren', 'Ash', 'Briar', 'Moss'], { well: '1 HP back, and new spells.', badly: 'No new spells. Weary, slow and sore.' }))}
      {night('The night is broken, many sleepers', { ...NIGHT, broken: true }, false, slept(MANY, ['Ivo'], { well: '1d4 HP back, rolled at the table, new spells, and rest abilities back.', badly: 'No new spells, and no rest abilities back. Weary, slow and sore. Sore feet.' }))}
      {night('The night is broken, effects until rest (#2425)', { ...NIGHT, broken: true }, false, slept(FEW, ['Ash', 'Moss'], { well: '1 HP back.', badly: 'Weary, slow and sore, until a good night’s rest.' }, EFFECTS))}
      {night('A quiet night, who stood watch (#2426)', NIGHT, true, slept(FEW, ['Wren', 'Ash', 'Briar', 'Moss'], { well: '1 HP back, and new spells.', badly: 'No new spells. Weary, slow and sore.' }, [], watchOf(FEW.slice(0, 2), ['Ash'])))}
      {night('A quiet night, many on watch', NIGHT, true, slept(MANY, ['Ivo'], { well: 'New spells.', badly: 'No new spells.' }, [], watchOf(MANY, ['Tallow', 'Moss'])))}
      {night('The night is broken, nobody to ask', { ...NIGHT, broken: true }, false, slept([], [], { well: '', badly: '' }))}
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
