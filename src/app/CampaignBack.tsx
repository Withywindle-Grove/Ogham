// The way back at a campaign's top level, "‹ [sigil] The Ash Barrows" (moved out of TopRow.tsx with STL5, cs-10).
import { useEffect, useState } from 'react';
import { loadCampaignHeading } from '../core/myCampaigns.ts';
import type { Db } from '../core/supabase.ts';
import { useLogVersion } from './campaignLog.tsx';
import type { OpenCampaign } from './Campaigns.tsx';
import { Portrait } from './Portrait.tsx';

/** The heading from the campaign store (perf P3b, #727): the name and the sigil's id; null until its first read. */
export type StoredHeading = { name: string; sigilAssetId: string | null } | null;

// "‹ [sigil] The Ash Barrows": the sigil only when the campaign has a picture; a long name ends in "…" on
// screen (the whole name stays in the text, for screen readers). The sigil's picture is read by `Portrait`, outside
// the store (⚑ 14).
export function CampaignBack({ db, campaign, version = 0, heading: stored }: { db: Db; campaign: OpenCampaign; version?: number; heading?: StoredHeading }) {
  const logVersion = useLogVersion();
  const onStore = stored !== undefined;
  const [ownHeading, setHeading] = useState<{ name: string; sigilAssetId: string | null }>({ name: campaign.name, sigilAssetId: null });
  const heading = onStore ? (stored ?? { name: campaign.name, sigilAssetId: null }) : ownHeading;

  useEffect(() => {
    if (onStore) return;
    let current = true;
    loadCampaignHeading(db, campaign.id).then(
      (found) => current && found && setHeading(found),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [db, campaign.id, version, logVersion, onStore]);

  return (
    <>
      ‹{' '}
      {heading.sigilAssetId && (
        <span className="top-row__sigil">
          <Portrait db={db} campaignId={campaign.id} assetId={heading.sigilAssetId} name={heading.name} size="small" />{' '}
        </span>
      )}
      {heading.name}
    </>
  );
}
