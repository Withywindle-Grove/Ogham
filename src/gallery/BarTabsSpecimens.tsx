// The tabs in the top bar (mpa-2, mpa-3; issue 1127, ticket 1167; frames 89-1, 89-R1) for the gallery: SectionNav's Bar
// variant in TopRow's tabs slot, with three tabs (the GM's, Players lit and counted) and with four (a caster's), and a
// long way back and a long title, where the title cuts first and the back link keeps its 176 px. No screen uses the bar
// yet (tickets 1168 and 1169 put it there). The bar is for tablets and a PC; at a phone's width each bar scrolls inside
// its own frame, as a phone keeps its bottom tab bar.
import type { ReactNode } from 'react';
import { gmTabs, playerTabs, type GmSection, type PlayerTab } from '../app/navTabs.ts';
import { TopRow } from '../app/TopRow.tsx';
import { SectionNav } from '../ui/SectionNav.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactNode;

const none = () => undefined;

const gm = <SectionNav<GmSection> label="Campaign sections" variant="bar" tabs={gmTabs({ toApprove: 1, toAnswer: 0, toPick: 0 })} current="scene" onSelect={none} />;
const caster = (current: PlayerTab) => <SectionNav<PlayerTab> label="Your sections" variant="bar" tabs={playerTabs(true, 12)} current={current} onSelect={none} />;

export function BarTabsSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="Three tabs: the GM's, Scene open, Players lit; the hairline, then the way back">
        <div className="gallery__bar-tabs">
          <TopRow back="Your campaigns" onBack={none} tabs={gm} />
        </div>
      </Specimen>
      <Specimen name="Four tabs: a caster's, Player open, the Pack's badge; the way back and the title">
        <div className="gallery__bar-tabs">
          <TopRow /* words: names */ standard worded back="The Storm Lantern Road" title="Brannoch Fenward" onBack={none} tabs={caster('player')} />
        </div>
      </Specimen>
      <Specimen name="Long names: the title cuts first, the way back keeps its four targets' width">
        <div className="gallery__bar-tabs">
          <TopRow
            standard
            worded
            back="The Storm Lantern Road beyond the Drowned Causeway"
            title="Brannoch Fenward the Bog folk, Warden of the Reed Camp and Keeper of the Seven Drowned Lanterns"
            onBack={none}
            tabs={caster('magic')}
          />
        </div>
      </Specimen>
    </>
  );
}
