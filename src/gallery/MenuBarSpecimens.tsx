// The tablet's and PC's Menu bar and its drawer (mpd-1 to mpd-3; ticket 1167; frames 89-D1, 89-D2, 89-D5, 89-D6) for
// the gallery: the player's bar (≡ and Notices with 2 new, the name and title cut with …), the GM's (Notices with 1
// waiting, the campaign's name), Notices at 0 and past 99, and the drawer open with Sections first, for a player and
// for the GM (Reference first in As the GM). Messages needs a campaign, so the gallery's bars end without it. Invented
// names only.
import type { ReactNode } from 'react';
import { gmTabs, playerTabs } from '../app/navTabs.ts';
import { NoticesButton } from '../app/NoticesButton.tsx';
import { CampaignMenuProvider, DrawerSections, PersonProvider, ShellDrawer } from '../app/shellMenu.tsx';
import { TopRow } from '../app/TopRow.tsx';
import { MenuItem } from '../ui/MoreMenu.tsx';

type SpecimenPart = (props: { name: string; children: ReactNode }) => ReactNode;

const MARCHES = 'The Drowned Marches of the Lantern Coast'; // words: names
const BRANNOCH = 'Brannoch Fenward, the Bog folk, Warden'; // words: names
const LONG = 'Ermengarde Wetherby-Underhill of the Reedmouth Ferry Landing and the Long Causeway of the Seven Drowned Bells, the Marsh folk, Lantern Warden'; // words: names
const none = () => undefined;

const playerItems = (
  <>
    <MenuItem icon="sheet" onClick={none}>
      Full character sheet
    </MenuItem>
    <MenuItem icon="company" onClick={none}>
      Party
    </MenuItem>
    <MenuItem icon="scales" onClick={none}>
      Setting rules
    </MenuItem>
  </>
);

const gmItems = (
  <MenuItem icon="company" onClick={none}>
    Parties
  </MenuItem>
);

const playerSections = <DrawerSections tabs={playerTabs(false, 2)} current="player" onSelect={none} />;
const gmSections = <DrawerSections tabs={gmTabs({ toApprove: 1, toAnswer: 0, toPick: 0 })} current="scene" onSelect={none} />;

export function MenuBarSpecimens({ Specimen }: { Specimen: SpecimenPart }) {
  return (
    <>
      <Specimen name="The Menu bar, a player's: ≡ and Notices (2 new) in one group, the name and title in the middle">
        {/* A specimen never slides away as the gallery scrolls (#1461): it is not the page's own top row. */}
        <TopRow scrollAway={false} onBack={none} drawer={MARCHES} title={BRANNOCH} menuBar={{ sections: playerSections, notices: <NoticesButton count={2} onOpen={none} /> }} />
      </Specimen>
      <Specimen name="The Menu bar, the GM's: Notices with 1 waiting, the campaign's name">
        <TopRow scrollAway={false} onBack={none} drawer={MARCHES} menuBar={{ sections: gmSections, notices: <NoticesButton count={1} countWord="waiting" onOpen={none} /> }} />
      </Specimen>
      <Specimen name="Nothing new (no badge), and a long name and title cut with …">
        <TopRow scrollAway={false} onBack={none} drawer={MARCHES} title={LONG} menuBar={{ sections: playerSections, notices: <NoticesButton count={0} onOpen={none} /> }} />
      </Specimen>
      <Specimen name="Notices past 99 shows 99+">
        <TopRow scrollAway={false} onBack={none} drawer={MARCHES} title={BRANNOCH} menuBar={{ sections: playerSections, notices: <NoticesButton count={120} onOpen={none} /> }} />
      </Specimen>
      <Specimen name="The drawer open from ≡, a player's: Sections (Player open, Pack with 2 new, then Log), This campaign, Elsewhere">
        <PersonProvider name="Sam">
          <CampaignMenuProvider items={playerItems}>
            <ShellDrawer title={MARCHES} onYourCampaigns={none} onClose={none} preview sections={playerSections} onLog={none} />
          </CampaignMenuProvider>
        </PersonProvider>
      </Specimen>
      <Specimen name="The drawer open from ≡, the GM's: Sections (Players, 1 waiting), Reference first in As the GM">
        <PersonProvider name="Priya">
          <CampaignMenuProvider settings={none} gm={gmItems}>
            <ShellDrawer
              title={MARCHES}
              onYourCampaigns={none}
              onClose={none}
              preview
              sections={gmSections}
              onLog={none}
              reference={
                <MenuItem icon="reference" onClick={none}>
                  Reference
                </MenuItem>
              }
            />
          </CampaignMenuProvider>
        </PersonProvider>
      </Specimen>
    </>
  );
}
