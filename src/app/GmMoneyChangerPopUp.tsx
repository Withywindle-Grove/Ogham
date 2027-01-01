// The GM's money changer (#2266; docs/specs/town.md, TWN10; M141, approved 2026-12-28; twn-50, twn-67): the fee to change
// coins, a whole percentage from 0, kept for the town, with Undo. Where the pack gives the fee it stands as it is, with
// no − and + and no Save.
import { useCallback, useState } from 'react';
import { runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { percent } from '../modules/library/percent.ts';
import { loadMoneyChangerForGm, setChangeFee } from '../modules/requests/moneyChanger.ts';
import type { TownShopRef } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { Icon } from '../ui/icons.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { TypedStepper } from '../ui/Stepper.tsx';
import { useLiveRead } from './liveRead.ts';
import { ChangerDialog, NotRead, readCount, SumRow, SumRows, useCoinTap } from './moneyChangerParts.tsx';
import { registry } from './services.ts';

const WORDS = 'Fee to change coins';
const MOST = 100;
type Read = NonNullable<Awaited<ReturnType<typeof loadMoneyChangerForGm>>>;
const same = (value: Read): Read => value;

/** `at`: the town and the money changer's key; `name`: its name there. */
export function GmMoneyChangerPopUp({ db, user, at, name, onClose }: { db: Db; user: CurrentUser; at: TownShopRef; name: string; onClose: () => void }) {
  const { campaignId, townId, shop } = at;
  const load = useCallback(() => loadMoneyChangerForGm(db, { campaignId, townId, shop }).catch(() => null), [db, campaignId, townId, shop]);
  const { value, failed, read } = useLiveRead({ load, hold: same, active: true, version: 0 });
  const [typed, setTyped] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const blocked = useBlockedSheet();
  const { tap, saving, sheet } = useCoinTap({ db, user, campaignId, read });

  const changer = value?.changer ?? null;
  const text = typed ?? String(changer?.fee ?? 0);
  const fee = readCount(text);
  const type = (next: string) => {
    setTyped(next);
    setRefused(null);
  };
  const step = (by: 1 | -1) => {
    const now = fee ?? 0;
    if (by < 0 && now === 0) return blocked.explain('0 at least: then nothing is taken.', '', tappedButton());
    if (by > 0 && now >= MOST) return blocked.explain(`${percent(MOST)} at most.`, '', tappedButton());
    type(String(Math.min(MOST, now + by)));
  };
  async function save(button: Element) {
    const stops = fee === null || fee > MOST ? `A whole number from 0 to ${MOST}.` : null;
    if (!stops && fee === changer?.fee) return onClose();
    const done = await tap(setChangeFee.name, button, stops, () => runCommand(registry, db, user, setChangeFee, { ...at, fee }), () => `The fee to change coins is ${percent(fee!)}.`, setRefused);
    if (done !== null) onClose();
  }

  return (
    <ChangerDialog title={name} onClose={onClose}>
      {!value ? (
        <NotRead what="the money changer" failed={failed} onAgain={read} />
      ) : !changer?.changing ? (
        <p className="money-changer__quiet">The setting has no changing of coins here.</p>
      ) : changer.feeFromPack ? (
        <SumRows>
          <SumRow words={WORDS} strong>
            {percent(changer.fee)}
          </SumRow>
        </SumRows>
      ) : (
        <>
          <div className="money-changer__fee">
            <span aria-hidden="true">{WORDS}</span>
            <TypedStepper label={`${WORDS}, in percent`} value={text} onChange={type} onStep={step} />
            <span aria-hidden="true">%</span>
          </div>
          {refused && <ErrorLine>{refused}</ErrorLine>}
          <div className="dialog__actions">
            <button type="button" className="button-primary" aria-busy={saving} onClick={(event) => void save(event.currentTarget)}>
              <Icon name="check-mark" size={24} />
              Save
            </button>
          </div>
        </>
      )}
      {sheet}
      {blocked.sheet}
    </ChangerDialog>
  );
}
