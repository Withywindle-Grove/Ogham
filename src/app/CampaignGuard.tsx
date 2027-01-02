// One broken campaign does not take the app with it (#2696; page 143, frames 143-1 and 143-2, approved 2027-01-02). A fault in
// the part of a campaign that all its tabs share, or in making a character there, shows the band under a plain top row:
// the campaign's own header may be what is broken.
//   * "This campaign couldn’t open." with Reload, which opens the same campaign again (cco-5).
//   * The same fault after Reload: "This campaign still can’t open. Your other campaigns work." A real reload empties the
//     memory, so a mark in the session storage says so (placeOnReload.ts). It goes once the campaign has stood a while.
//   * The way back opens Your campaigns, and a later start does not go back into the broken campaign.
// Nothing kept on the device is cleared (cco-4): offline, that copy is all there is to show.
import { useEffect, useState, type ReactNode } from 'react';
import { BookFaces } from '../ui/BookFaces.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { markBroken, notePlace, openedWell, placeRestored, wasBroken } from './placeOnReload.ts';
import { FaultLine, QuietGuard, reloadInPlace } from './TabGuard.tsx';
import { TopRow } from './TopRow.tsx';

export const CAMPAIGN_FAULT = 'This campaign couldn’t open.';
export const CAMPAIGN_FAULT_AGAIN = 'This campaign still can’t open. Your other campaigns work.';

/** A campaign that stands this long without a fault has opened well. */
export const OPENED_WELL_MS = 10 * 1000;

interface Props {
  userId: string;
  campaign: OpenCampaign;
  onBack: () => void;
  /** The page's own reload, which a test can't run. */
  reload?: () => void;
}

/** Give it the campaign's id in its `key`: a fault belongs to one campaign. */
export function CampaignGuard({ children, ...props }: Props & { children: ReactNode }) {
  return (
    <QuietGuard instead={<BrokenCampaign {...props} />}>
      {children}
      <OpensWell campaignId={props.campaign.id} />
    </QuietGuard>
  );
}

function BrokenCampaign({ userId, campaign, onBack, reload }: Props) {
  const [again] = useState(() => wasBroken(campaign.id));
  return (
    <BookFaces>
      <TopRow
        newLook
        back="Your campaigns"
        backShort="Campaigns"
        onBack={() => {
          // A Reload that did not go through has kept the place.
          placeRestored();
          onBack();
        }}
      />
      <div className="campaign-fault">
        <FaultLine
          button="Reload"
          onTap={() => {
            // Making a character notes no place of its own.
            notePlace(userId, { kind: 'campaign', campaign });
            markBroken(campaign.id);
            reloadInPlace(reload);
          }}
        >
          {again ? CAMPAIGN_FAULT_AGAIN : CAMPAIGN_FAULT}
        </FaultLine>
      </div>
    </BookFaces>
  );
}

/** Inside the guard, so a fault stops its clock. */
function OpensWell({ campaignId }: { campaignId: string }) {
  useEffect(() => {
    const timer = setTimeout(() => openedWell(campaignId), OPENED_WELL_MS);
    return () => clearTimeout(timer);
  }, [campaignId]);
  return null;
}
