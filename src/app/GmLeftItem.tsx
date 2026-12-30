// An item that a player left at a service, as the GM answers it (#2265; docs/specs/town.md, TWN9; mockup M134, approved
// 2026-12-27): what it really is, when players know it by its face alone (#2682; twn-81, approved 2026-12-30), who left it
// and for what, the book's words, the days, the answer in the GM's own words, Not available and Save. The player reads
// the answer from the ready day on (twn-40); until then their screen says nothing of it. Saved with no answer, it can be
// written later: the item stands in the service's list on the GM's page until it is collected.
import { useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import { refuseLeftItem, setReady, type GmLeftItem as LeftItem } from '../modules/requests/townLeftItems.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { GmLine } from '../ui/GmLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { daysWords, LEFT_WORDS } from './leftItemWords.ts';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { priceShown } from './serviceWords.ts';
import { useServiceActs } from './useServiceActs.tsx';
import './LeftItem.css';

/** The database's own limits (public.set_left_item). */
const MOST_DAYS = 999;
const LONGEST_ANSWER = 2000;

export type Leaver = Pick<PartyMember, 'name' | 'portraitAssetId'>;
/** Who left it; one who is in the party no more has no name here. */
export const someone = (party: readonly PartyMember[], actorId: string): Leaver => party.find((c) => c.id === actorId) ?? { name: 'A character', portraitAssetId: null };

export function GmLeftItem({ db, user, campaignId, item, who, coins, onClose }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  item: LeftItem;
  who: Leaver;
  coins: readonly Denomination[];
  onClose: () => void;
}) {
  const { sheet, explain } = useBlockedSheet();
  const links = useLinkDetails(db, campaignId);
  const [days, setDays] = useState(item.readyDays ?? 1);
  const [answer, setAnswer] = useState(item.answer);
  const { busy, act } = useServiceActs({ db, user, campaignId, explain, offline: LEFT_WORDS.offline });
  const ref = { id: item.id, campaignId, ownerUserId: null };

  const save = () =>
    act('save', setReady.name, () => runCommand(registry, db, user, setReady, { item: ref, days, answer: answer.trim() }), () => {
      onClose();
      return `${item.item} is ready in ${daysWords(days)}`;
    });
  const refuse = () =>
    act('refuse', refuseLeftItem.name, () => runCommand(registry, db, user, refuseLeftItem, { item: ref }), () => {
      onClose();
      return `${who.name} has ${item.item} and the coins back`;
    });

  return (
    <Dialog label={item.item} onClose={onClose}>
      <div className="left-item left-item--gm">
        {item.trueName && <GmLine>{`${item.trueName.replace(/\.$/, '')}.`}</GmLine>}
        <div className="left-item__who">
          <span aria-hidden="true">
            <Portrait db={db} campaignId={campaignId} assetId={who.portraitAssetId} name={who.name} size="small" />
          </span>
          <p>
            {who.name} leaves it for {item.service}.
          </p>
        </div>
        {item.note && (
          <p className="left-item__note">
            <LinkedNote text={item.note} home={null} links={links} />
          </p>
        )}
        <div className="left-item__days">
          <span aria-hidden="true">Ready</span>
          <LimitStepper label="days until it is ready" value={days} min={0} max={MOST_DAYS} figure={daysWords(days)} atLeast={{ title: 'It can’t be ready before today.' }} atMost={{ title: `${MOST_DAYS} days is the most.` }} onChange={setDays} />
        </div>
        <textarea className="field__input field__textarea" aria-label="The answer" placeholder="The answer" rows={4} maxLength={LONGEST_ANSWER} value={answer} onChange={(event) => setAnswer(event.target.value)} />
        <p className="left-item__paid">Paid {priceShown(coins, item.price)}</p>
      </div>
      <div className="dialog__actions">
        <button type="button" className="button-secondary" aria-busy={busy === 'refuse' || undefined} onClick={() => void refuse()}>
          <Icon name="cancel" size={24} />
          Not available
        </button>
        <button type="button" className="button-primary" aria-busy={busy === 'save' || undefined} onClick={() => void save()}>
          <Icon name="check-mark" size={24} />
          Save
        </button>
      </div>
      {sheet}
    </Dialog>
  );
}
