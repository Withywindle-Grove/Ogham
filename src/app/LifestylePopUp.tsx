// How a player's character lives in a town (#2275; docs/specs/town.md, TWN12; L9; picture M99, approved 2026-12-27): the
// ways in play with the price of a day, one of them picked, and Choose. A pick takes no coins, so the button keeps its word
// (twn-64): the price is taken at each dawn. The pick stands in every town until it is changed. It reads when it opens.
import { useId, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { denominationsOf } from '../modules/inventory/coinWords.ts';
import { loadPurse } from '../modules/inventory/purse.ts';
import { loadLifestyles, pickLifestyle } from '../modules/requests/townLifestyle.ts';
import type { Buyer } from '../modules/requests/townShopBuy.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { SkeletonRows } from '../ui/parts.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { WaysList, WayWords } from './lifestyleParts.tsx';
import { PurseLine } from './moneyChangerParts.tsx';
import { NotRead } from './NotRead.tsx';
import { registry } from './services.ts';
import { SubjectRules } from './SubjectRules.tsx';
import { useOpenRead } from './useOpenRead.tsx';
import { useServiceActs } from './useServiceActs.tsx';

export function LifestylePopUp({ db, user, campaignId, character, player, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  character: Buyer & { name: string };
  /** In the GM's view as a player: that player's user id. */
  player?: string;
  onClose: () => void;
}) {
  const group = useId();
  const { sheet, explain } = useBlockedSheet();
  const { value: read, failed, again } = useOpenRead(`${campaignId}|${character.id}|${player ?? ''}`, async () => {
    const [open, purse, setting] = await Promise.all([loadLifestyles(db, { campaignId, who: character.id }, player), loadPurse(db, campaignId, character.id), loadCampaignSetting(db, user.id, campaignId)]);
    return open && setting && { living: open.living, purse, coins: denominationsOf(setting.rulesSets) };
  });
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: 'You’re offline. Choose when you’re back.', onRefused: again });
  const [tapped, setTapped] = useState<string | null>(null);
  const living = read?.living;
  const ways = living?.ways ?? [];
  const picked = ways.find((way) => way.ref === tapped) ?? ways.find((way) => way.ref === living?.mine);

  function choose(button: Element) {
    if (!picked) return explain('Pick a way to live first.', '', button);
    if (picked.ref === living?.mine) return onClose();
    void act(
      'pick',
      pickLifestyle.name,
      () => runCommand(registry, db, user, pickLifestyle, { buyer: { id: character.id, campaignId, ownerUserId: character.ownerUserId }, ref: picked.ref }),
      (done, at) => {
        if (!done.picked) {
          explain(done.message, '', at);
          again();
          return null;
        }
        onClose();
        return `${character.name} lives this way now: ${picked.name}.`;
      },
    );
  }

  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog wide label="Lifestyle" onClose={onClose} headAction={<SubjectRules db={db} userId={user.id} campaignId={campaignId} subject="lifestyle" label="Lifestyle rules" gm={false} />}>
          {!read && (failed ? <NotRead what="the ways to live" onRetry={again} /> : <SkeletonRows rows={4} label="Reading the ways to live" />)}
          {read && ways.length === 0 && <p className="ways__quiet">There is nothing to choose here now.</p>}
          {read && ways.length > 0 && (
            <>
              <WaysList>
                <div role="radiogroup" aria-label="How to live, with the price of a day">
                  {ways.map((way) => (
                    <label key={way.ref} className="ways__row">
                      <WayWords
                        db={db}
                        campaignId={campaignId}
                        way={way}
                        coins={read.coins}
                        under={<input type="radio" className="visually-hidden" name={group} value={way.ref} checked={way === picked} onChange={() => setTapped(way.ref)} />}
                      />
                    </label>
                  ))}
                </div>
              </WaysList>
              <div className="dialog__actions dialog__actions--beside">
                <div className="ways__purse">{read.purse && <PurseLine denominations={read.coins} coins={read.purse} />}</div>
                <button type="button" className="button-primary" aria-busy={busy !== null || undefined} onClick={(event) => choose(event.currentTarget)}>
                  <Icon name="check-mark" size={24} />
                  Choose
                </button>
              </div>
            </>
          )}
          <SheetScope.Provider value={false}>{sheet}</SheetScope.Provider>
        </Dialog>
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}
