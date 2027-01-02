// A campaign's two screens, the GM's and the player's, each loaded the first time it opens (SignedIn.tsx, perf report
// 2026-11-06, fix 1), with the arrival in a town over it (#2252).
import type { ComponentProps } from 'react';
import type { PlayerCampaign as PlayerCampaignScreen } from './Characters.tsx';
import type { GmCampaign as GmCampaignScreen } from './GmCampaign.tsx';
import { lazyScreen } from './lazyScreen.tsx';

export const PlayerCampaign = lazyScreen<ComponentProps<typeof PlayerCampaignScreen>>(async () => {
  const [{ PlayerCampaign: Screen }, { TownArrival }] = await Promise.all([import('./Characters.tsx'), import('./TownArrival.tsx')]);
  return function PlayerCampaignWithArrival(props: ComponentProps<typeof PlayerCampaignScreen>) {
    return (
      <TownArrival db={props.db} user={props.user} campaign={props.campaign}>
        <Screen {...props} />
      </TownArrival>
    );
  };
});

/** The GM's campaign inside its reference provider, the arrival in a town over it; the pieces load side by side. */
export const GmCampaign = lazyScreen<ComponentProps<typeof GmCampaignScreen>>(async () => {
  const [{ GmReferenceProvider }, { GmCampaign: Screen }, { CampaignDoors }, { TownArrival }] = await Promise.all([
    import('./GmReference.tsx'),
    import('./GmCampaign.tsx'),
    import('./CampaignDoors.tsx'),
    import('./TownArrival.tsx'),
  ]);
  return function GmCampaignWithReference(props: ComponentProps<typeof GmCampaignScreen>) {
    return (
      <GmReferenceProvider db={props.db} campaign={props.campaign}>
        <CampaignDoors db={props.db} user={props.user} campaignId={props.campaign.id} />
        <TownArrival db={props.db} user={props.user} campaign={props.campaign}>
          <Screen {...props} />
        </TownArrival>
      </GmReferenceProvider>
    );
  };
});
