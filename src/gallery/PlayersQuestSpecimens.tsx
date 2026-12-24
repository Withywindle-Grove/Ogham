// The player's Quest cards and their own chances over a rule in the component gallery (scene-build SB17; #1691; page 97,
// 97-P10, 97-P11, 97-P35, approved 2026-12-21 and 2026-12-22): open hooks, the fold open on an ended one, a rumour, the
// rows of chances, and messy data (very long names, 999). Invented words.
import type { ReactElement, ReactNode } from 'react';
import { OwnChances } from '../app/OwnChances.tsx';
import type { OwnCharacter } from '../app/ownChances.ts';
import type { QuestCard } from '../app/playersQuest.ts';
import { QuestCards, QuestFold } from '../app/QuestSheet.tsx';
import type { Db } from '../core/supabase.ts';
import { readRuleActions } from '../modules/library/ruleActions.ts';
import { BookFaces } from '../ui/BookFaces.tsx';

const nothing = () => {};
const card = (id: string, who: string, told: Partial<QuestCard['told']>, over: { kind?: 'hook' | 'rumour'; ended?: boolean } = {}): QuestCard => ({
  send: { id, campaignId: 'gallery', kind: over.kind ?? 'hook', actorId: null, actorName: null, playerUserId: null, body: '', pays: '', createdAt: '' },
  who,
  told: { words: '', pays: '', origin: [], ...told },
  ended: over.ended ?? false,
});
const OPEN = card('gallery-open', 'For the party', { words: 'The harbour office wants the manifest of the cog on the bar.', pays: '50 crowns', origin: ['Mother Tallow, harbour clerk', 'The harbour office, Day 1'] });
const ENDED = card('gallery-ended', 'For the party', { words: 'The reeve wants the bell buoy silenced before the fair.', origin: ['Hob Tansy, reeve', 'Day 1'] }, { ended: true });
const RUMOUR = card('gallery-rumour', 'Heard by Wren', { words: 'They say the bell under the breakwater still rings on a spring tide.', origin: ['Day 3'] }, { kind: 'rumour' }); // words: names
const MESSY = card('gallery-messy', 'For Fenna of the Long Causeway below the Old Lantern', { // words: names
  words: 'Whatever is raised from the weir pool, a third is yours, and the reeve will swear to it before the whole of the quay, if only the drowned ledger comes back before the spring tide.',
  pays: 'A third of what is raised, 999 crowns at the most',
  origin: ['Brannoch Underhill-Vane of the Lantern Wardens, reeve of the long quay', 'The harbour office of the Seventh Sluice at Saltwick Stair, Day 999'],
});

const { actions } = readRuleActions([
  { name: 'Listen', icon: 'listen', die: 'd8', default: 1, fill: { classes: { 'marsh-listener': 2 } } },
  { name: 'Climb the wet rope below the drowned customs house', die: 'd6', rollMode: 'equal-or-over', default: 5 },
  { name: 'Read the tide marks', die: '%', default: 999 },
  { name: 'Pick a lock', icon: 'lock', skill: 'locks' },
]);
const own = (name: string): OwnCharacter => ({
  id: 'gallery-own', name, initials: 'W', portraitAssetId: null, abilityName: (key) => key,
  figures: { level: 1, classRef: 'marsh-listener', raceRef: null, klass: { id: 'marsh-listener', name: 'Marsh Listener' }, race: null, filled: {}, bests: {} }, // words: names
});

export function PlayersQuestSpecimens({ Specimen }: { Specimen: (props: { name: string; children: ReactNode }) => ReactElement }) {
  const quest = (name: string, children: ReactNode) => (
    <Specimen name={name}>
      <BookFaces>
        <div className="quest-sheet">{children}</div>
      </BookFaces>
    </Specimen>
  );
  // No picture is read: neither character has a portrait.
  const chances = (name: string, who: string) => (
    <Specimen name={name}>
      <BookFaces>
        <OwnChances db={null as unknown as Db} campaignId="gallery" own={own(who)} actions={actions} rulesSets={[]} />
      </BookFaces>
    </Specimen>
  );
  return (
    <>
      {quest('Quest: an open hook, and the fold with an ended one', <>
        <QuestCards cards={[OPEN]} onArchive={nothing} />
        <QuestFold words="Ended, 1" startOpen>
          <QuestCards cards={[ENDED]} />
        </QuestFold>
      </>)}
      {quest('Quest: a rumour', <QuestCards cards={[RUMOUR]} />)}
      {quest('Quest: a very long name and text', <QuestCards cards={[MESSY]} onArchive={nothing} />)}
      {chances('Own chances over a rule', 'Wren')}
      {chances('Own chances: a very long name', 'Fenna of the Long Causeway below the Old Lantern')}
    </>
  );
}
