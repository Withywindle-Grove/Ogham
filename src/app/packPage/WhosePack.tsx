// The GM's "Whose pack" on the new Pack page (#1874, #1881; 100-G1; the spec's "It opens the new page"): the row of names,
// then the character's page as the GM sees it (the truth of a hidden thing, the charges to roll, the treasure switch). It
// opens on the first character. The Party Stash in the row opens the stash with no taker: things go in and out by Give.
import { useEffect, useState } from 'react';
import type { CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { loadCarriers, type NamedCarrier } from '../../modules/inventory/inventory.ts';
import { SheetScope } from '../../ui/Dialog.tsx';
import { ErrorToast } from '../../ui/ToastHost.tsx';
import type { OpenCampaign } from '../Campaigns.tsx';
import { OverLimitScope } from '../GiveSheet.tsx';
import { PackDress } from '../PackParts.tsx';
import { useLeftPack } from '../playerPage/useLeftPack.tsx';
import { WhoseRow } from '../WhoseRow.tsx';
import { PackPage } from './PackPage.tsx';
import { PartyStash } from './PartyStash.tsx';

const NOT_READ = 'Couldn’t open the pack. Check your connection and try again.';

export function WhosePack({ db, user, campaign, onChanged, onPlayer }: { db: Db; user: CurrentUser; campaign: OpenCampaign; onChanged: () => void; /** A portrait's tap: the character's Player tab. */ onPlayer: (id: string, name: string) => void }) {
  const [first, setFirst] = useState<readonly NamedCarrier[] | 'failed' | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  // The stash over the page: from the character's own tile (that character takes), or from the row (nobody does).
  const [stash, setStash] = useState<'tile' | 'row' | null>(null);
  // Bumped when the row's stash changed something: the page under it reads again.
  const [moved, setMoved] = useState(0);
  useEffect(() => {
    let live = true;
    loadCarriers(db, campaign.id).then(
      (carriers) => live && setFirst(carriers ?? 'failed'),
      () => live && setFirst('failed'),
    );
    return () => {
      live = false;
    };
  }, [db, campaign.id]);

  if (first === null) return <p role="status">Opening…</p>;
  if (first === 'failed') {
    return (
      <p className="form-error" role="alert">
        {NOT_READ}
      </p>
    );
  }
  const whose = picked ?? first.find((c) => c.actorId !== null)?.actorId ?? null;
  const show = (actorId: string | null) => {
    setStash(actorId === null ? 'row' : null);
    if (actorId !== null) setPicked(actorId);
  };
  const row = (carriers: readonly NamedCarrier[]) => <WhoseRow carriers={carriers} showing={stash === 'row' ? null : whose} onShow={show} />;
  return (
    <>
      {/* Before the page: when the stash isn't read, its words stand at the top, not under the whole pack. */}
      {stash === 'row' && (
        <PackDress>
          <GmStash
            db={db}
            user={user}
            campaign={campaign}
            onClose={(changed) => {
              setStash(null);
              if (changed) setMoved((n) => n + 1);
            }}
            onChanged={onChanged}
          />
        </PackDress>
      )}
      {whose === null ? (
        row(first)
      ) : (
        <PackPage
          key={`${whose}:${moved}`}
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
          stashOpen={stash === 'tile'}
          onStash={(open) => setStash(open ? 'tile' : null)}
          above={row}
        />
      )}
    </>
  );
}

/** The Party Stash as nobody's: the GM looks, gives and divides. */
function GmStash({ db, user, campaign, onClose, onChanged }: { db: Db; user: CurrentUser; campaign: OpenCampaign; onClose: (changed: boolean) => void; onChanged: () => void }) {
  const [changed, setChanged] = useState(false);
  const did = () => {
    setChanged(true);
    onChanged();
  };
  const left = useLeftPack({ db, user, campaignId: campaign.id, stored: undefined, onChanged: did });
  if (!left.answered) return null;
  const stash = left.pack?.carriers.find((c) => c.locationId !== null);
  if (!left.pack || !stash) {
    return (
      <p className="form-error" role="alert">
        {NOT_READ}
      </p>
    );
  }
  return (
    <SheetScope.Provider value>
      <OverLimitScope.Provider value={left.overLimit}>
        <ErrorToast message={left.problem} />
        <PartyStash db={db} user={user} campaign={campaign} stash={stash} taker={null} pack={left.pack} left={left} stored={undefined} onClose={() => onClose(changed)} onChanged={did} />
      </OverLimitScope.Provider>
    </SheetScope.Provider>
  );
}
