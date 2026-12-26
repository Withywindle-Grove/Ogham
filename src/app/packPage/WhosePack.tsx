// The GM's "Whose pack" on the new Pack page (#1874; 100-G1; the spec's "It opens the new page"): the row of names, then the
// character's page as the GM sees it (the truth of a hidden thing, the charges to roll, the treasure switch). The Party
// Stash keeps today's screen until #1881.
import { useState } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import type { OpenCampaign } from '../Campaigns.tsx';
import { PackScreen } from '../PackScreen.tsx';
import { WhoseRow } from '../WhoseRow.tsx';
import { PackPage } from './PackPage.tsx';

export function WhosePack({ db, user, campaign, onChanged, onPlayer }: { db: Db; user: CurrentUser; campaign: OpenCampaign; onChanged: () => void; /** A portrait's tap: the character's Player tab. */ onPlayer: (id: string, name: string) => void }) {
  const [whose, setWhose] = useState<string | null>(null);
  if (whose === null) return <PackScreen db={db} user={user} campaign={campaign} carrierId={null} onChanged={onChanged} onWhose={setWhose} />;
  return (
    <PackPage
      key={whose}
      db={db}
      user={user}
      campaign={campaign}
      carrierId={whose}
      stored={undefined}
      light={null}
      finds={[]}
      toNew={false}
      onToNew={() => undefined}
      onChanged={onChanged}
      onPlayer={(name) => onPlayer(whose, name)}
      onStash={() => setWhose(null)}
      above={(carriers) => <WhoseRow carriers={carriers} showing={whose} onShow={setWhose} />}
    />
  );
}
