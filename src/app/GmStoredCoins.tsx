// A player who takes out stored coins while a fee is due, for the GM (#2268; docs/specs/town.md, TWN10; M142, approved
// 2026-12-28; twn-49, twn-68): one tile a request among the GM's notices, "Wren takes out stored coins.", and the pop-up it
// opens: the coins, the fee with − and + (never more than the coins), what the character gets, Confirm and Cancel. The
// coins move at Confirm. The notice reads its own data, only where the setting stores coins, once each time a store changes.
import { useCallback, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Player, PlayerCharacter } from '../core/gmCampaign.ts';
import type { Db } from '../core/supabase.ts';
import { readStoredPlaces } from '../modules/expedition/townFields.ts';
import { coinLine, denominationsOf, type Denomination } from '../modules/inventory/coinWords.ts';
import type { Coins } from '../modules/inventory/purse.ts';
import { cancelCoins, giveCoins, loadGmStoredCoins, storedGet, type GmCoinStores, type StoredRequest } from '../modules/requests/storedCoins.ts';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { useVersionOf } from './campaignLog.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { GmNoticeSource, type GmNotice } from './gmNotices.tsx';
import { useLiveRead } from './liveRead.ts';
import { amountOf, ChangerDialog, NotRead, SumRow, SumRows, useCoinTap } from './moneyChangerParts.tsx';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { feeWords } from './StoredCoins.tsx';

const same = <T,>(value: T): T => value;
const TITLE = 'Stored coins';

/** `active`: the GM's Scene shows. `players`: null until they are read, and until then no notice shows. */
export function GmStoredCoins({ db, user, campaignId, active, players, rulesSets }: { db: Db; user: CurrentUser; campaignId: string; active: boolean; players: readonly Player[] | null; rulesSets: readonly Record<string, unknown>[] | null }) {
  const load = useCallback(() => loadGmStoredCoins(db, campaignId), [db, campaignId]);
  const stores = rulesSets !== null && readStoredPlaces(rulesSets).length > 0;
  const { value } = useLiveRead({ load, hold: same<GmCoinStores>, active: active && stores, version: useVersionOf('storedCoins') });
  const [open, setOpen] = useState<{ id: string; character: PlayerCharacter } | null>(null);
  if (!players) return null;
  const characters = players.flatMap((player) => player.characters);
  const notices = (value?.held ?? []).flatMap(({ request, actorId }): GmNotice[] => {
    const character = characters.find((c) => c.id === actorId);
    return request && character ? [{ id: request.id, icon: 'swap-bag', words: `${character.name} takes out stored coins.`, onTap: () => setOpen({ id: request.id, character }) }] : [];
  });
  return (
    <>
      <GmNoticeSource source="storedCoins" notices={notices} />
      {open && <GmStoredCoinsPopUp db={db} user={user} character={open.character} requestId={open.id} onClose={() => setOpen(null)} />}
    </>
  );
}

interface PopUpProps {
  db: Db;
  user: CurrentUser;
  /** Whose coins they are. */
  character: Pick<PlayerCharacter, 'id' | 'campaignId' | 'ownerUserId' | 'name' | 'portraitAssetId'>;
  requestId: string;
  onClose: () => void;
}
interface Read {
  stores: GmCoinStores;
  denominations: Denomination[];
}

export function GmStoredCoinsPopUp(props: PopUpProps) {
  const { db, user, character, requestId, onClose } = props;
  const { campaignId } = character;
  const load = useCallback(async (): Promise<Read | null> => {
    const [stores, setting] = await Promise.all([loadGmStoredCoins(db, campaignId), loadCampaignSetting(db, user.id, campaignId)]).catch(() => [null, null]);
    return stores && setting && { stores, denominations: denominationsOf(setting.rulesSets) };
  }, [db, user.id, campaignId]);
  const { value, failed, read } = useLiveRead({ load, hold: same<Read>, active: true, version: useVersionOf('storedCoins') });
  const request = value?.stores.held.find((held) => held.request?.id === requestId)?.request;
  return (
    <ChangerDialog title={TITLE} onClose={onClose}>
      {!value ? <NotRead what="the stored coins" failed={failed} onAgain={read} /> : request ? <Confirm {...props} {...value} request={request} read={read} /> : <p className="money-changer__quiet">This no longer waits for you.</p>}
    </ChangerDialog>
  );
}

function Confirm({ db, user, character, onClose, stores, denominations, request, read }: PopUpProps & Read & { request: StoredRequest; read: () => void }) {
  const { worths } = stores;
  const { coin, count, sum } = request;
  const [set, setSet] = useState<number | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const { tap, saving, sheet } = useCoinTap({ db, user, campaignId: character.campaignId, read });
  const coinOf = (key: string) => denominations.find((c) => c.key === key);
  const worthOf = (key: string) => worths[key] ?? 1;

  const due = sum?.fee ?? {};
  // − and + step by the smallest coin in the app's own fee, or by the coin taken out where it has none.
  const unit = Object.keys(due).filter((key) => due[key]! > 0).sort((a, b) => worthOf(a) - worthOf(b))[0] ?? coin;
  const most = Math.floor((count * worthOf(coin)) / worthOf(unit));
  const own = Math.round(Object.entries(due).reduce((all, [key, n]) => all + n * worthOf(key), 0) / worthOf(unit));
  const steps = Math.min(most, set ?? own);
  const fee: Coins = steps === own ? due : steps > 0 ? { [unit]: steps } : {};
  const got = storedGet(worths, coin, count, fee);
  const line = (coins: Coins, none: string) => (Object.values(coins).some((n) => n > 0) ? coinLine(denominations, coins) : amountOf(coinOf(none), 0));
  const words = amountOf(coinOf(coin), count);
  const gets = 'get' in got ? line(got.get, coin) : null;
  const movable = stores.open && sum !== null;
  const ref = { id: request.id, campaignId: character.campaignId, ownerUserId: character.ownerUserId };

  async function confirm(button: Element) {
    const done = await tap(giveCoins.name, button, gets === null ? 'No coins make the rest of that. Change the fee.' : null, () => runCommand(registry, db, user, giveCoins, { request: ref, seen: due, fee }), (said) => (said.done ? `${character.name} got ${gets}.` : null), setRefused);
    if (!done) return;
    if (done.done) onClose();
    else setRefused(done.message);
  }
  async function cancel(button: Element) {
    const done = await tap(cancelCoins.name, button, null, async () => {
      const said = await runCommand(registry, db, user, cancelCoins, { request: ref });
      return said.ok ? { ...said, value: true } : said;
    }, () => `Cancelled. ${words} ${count === 1 ? 'stays' : 'stay'} stored.`, setRefused);
    if (done) onClose();
  }

  return (
    <>
      <p className="money-changer__who">
        <Portrait db={db} campaignId={character.campaignId} assetId={character.portraitAssetId} name={character.name} size="small" />
        <span>{`${character.name} takes out ${words}.`}</span>
      </p>
      {movable ? (
        <>
          <div className="money-changer__fee">
            <span aria-hidden="true">{set === null || steps === own ? feeWords(stores.fee) : 'The fee'}</span>
            <LimitStepper label="the fee" value={steps} min={0} max={most} onChange={(next) => (setSet(next), setRefused(null))} figure={line(fee, unit)} atLeast={{ title: '0 at least.' }} atMost={{ title: `${line({ [unit]: most }, unit)} at most.`, why: 'That is all the coins taken out.' }} />
          </div>
          <SumRows>
            <SumRow words={`${character.name} gets`} strong>
              {gets ?? 'No coins make this'}
            </SumRow>
          </SumRows>
        </>
      ) : (
        <p>{stores.open ? 'Fewer coins are stored now than that.' : 'The setting stores no coins now. They stay where they are, and nobody can move them.'}</p>
      )}
      {refused && <ErrorLine>{refused}</ErrorLine>}
      <div className="dialog__actions">
        <button type="button" className="button-secondary" onClick={(event) => void cancel(event.currentTarget)}>
          <Icon name="cancel" size={20} />
          Cancel
        </button>
        {movable && (
          <button type="button" className="button-primary" aria-busy={saving} onClick={(event) => void confirm(event.currentTarget)}>
            <Icon name="check-mark" size={20} />
            Confirm
          </button>
        )}
      </div>
      {sheet}
    </>
  );
}
