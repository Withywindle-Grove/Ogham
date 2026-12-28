// Coin from the Party Stash (docs/specs/pack-tab.md, PKT9; #1881; page 100, 100-P19, Q19, approved 2026-12-22; pkb-16): the
// Purse's boxes with the stash's coin, "You have 30" under each, and one button, Take (`purse.take`). The act, its toast and
// its Undo are the coin sheet's (`usePurseActs`).
import { useContext, useState } from 'react';
import { runCommand, type CurrentUser } from '../../core/commands.ts';
import type { Db } from '../../core/supabase.ts';
import { amountWords, type Denomination } from '../../modules/inventory/coinWords.ts';
import type { NamedCarrier } from '../../modules/inventory/inventory.ts';
import { AMOUNT, purseKey, takeCoin, type Coins } from '../../modules/inventory/purse.ts';
import { TAKE_OFFLINE_TITLE, TAKE_OFFLINE_WHY } from '../../modules/inventory/stashTake.ts';
import { useBlockedSheet } from '../../ui/BlockedSheet.tsx';
import { useOnline } from '../../ui/creation.tsx';
import { Dialog } from '../../ui/Dialog.tsx';
import { tappedButton } from '../../ui/onScreen.ts';
import { StackedButton } from '../../ui/parts.tsx';
import { useToast } from '../../ui/ToastHost.tsx';
import { CoinBoxes, CoinForm } from '../CoinBoxes.tsx';
import { usePurseActs } from '../purseActs.tsx';
import { amountIn, namesOf, purseRows, readAmount } from '../PurseSheet.tsx';
import { tookWords } from '../purseWords.ts';
import { registry } from '../services.ts';
import { AtOnce } from '../tapShown.tsx';
import './StashCoin.css';

export function StashCoin({
  db,
  user,
  stash,
  taker,
  denominations,
  coins,
  has,
  onClose,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  stash: NamedCarrier;
  taker: NamedCarrier;
  denominations: readonly Denomination[];
  /** The stash's coin. */
  coins: Coins;
  /** The taker's own; null when it couldn't be read: no line says it. */
  has: Coins | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [refusal, setRefusal] = useState<{ key: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const show = useToast();
  const atOnce = useContext(AtOnce);
  const online = useOnline();
  const blocked = useBlockedSheet();
  const { undo, moveAtOnce } = usePurseActs({ db, user, carrier: stash, onClose, onChanged });
  const rows = purseRows(denominations, coins);

  async function take() {
    if (busy) return;
    if (!online) return blocked.explain(TAKE_OFFLINE_TITLE, TAKE_OFFLINE_WHY, tappedButton());
    const read = readAmount(rows, typed);
    if ('bad' in read) return setRefusal({ key: read.bad, text: AMOUNT });
    const [first] = Object.keys(read.coins);
    if (first === undefined) return setRefusal({ key: rows[0]?.coin.key ?? '', text: AMOUNT });
    const short = rows.find((row) => (read.coins[row.coin.key] ?? 0) > row.has);
    if (short) return setRefusal({ key: short.coin.key, text: `The stash has ${amountWords(short.coin, short.has) ?? `${short.has} ${short.coin.label}`}.` });
    setRefusal(null);
    const tap = runCommand(registry, db, user, takeCoin, { from: stash, to: taker, coins: read.coins, names: namesOf(rows) });
    const text = tookWords(taker.name, amountIn(rows, read.coins));
    if (atOnce) return moveAtOnce(tap, text, takeCoin.name, [purseKey(stash), purseKey(taker)]);
    setBusy(true);
    const done = await tap;
    setBusy(false);
    if (!done.ok) return setRefusal({ key: first, text: done.message });
    onClose();
    onChanged();
    show({ text, onUndo: () => void undo(takeCoin.name, done.target) });
  }

  return (
    <Dialog label="Coin in the stash" firstRow={null} onClose={onClose}>
      <CoinForm coins={rows.length}>
        <CoinBoxes
          rows={rows}
          noteOf={({ coin }) => (has ? `You have ${(has[coin.key] ?? 0).toLocaleString('en')}` : '')}
          typed={typed}
          onType={(key, text) => {
            setTyped({ ...typed, [key]: text });
            setRefusal(null);
          }}
          refusal={refusal}
        />
        <div className="stash-coin__take">
          <StackedButton variant="primary" icon="plus" label="Take" busy={busy} onClick={() => void take()} />
        </div>
      </CoinForm>
      {blocked.sheet}
    </Dialog>
  );
}
