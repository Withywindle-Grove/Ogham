// The Purse (#1880; docs/specs/pack-tab.md, PKT8; page 100, frames 100-P14, P15, Q14, Q15, approved 2026-12-22, pkb-8 to
// pkb-10): type how many of each coin, tap once. Opened by the Player tab's Purse tile and the Pack tab's (#1874).
//   Spend  takes the coin out of play; it asks for no "What for".
//   Give   opens the one Give sheet in this pop-up's place, the amount its title, the Party Stash first; coin to no animal.
//   Gain   adds the coin; it counts at once (#1825).
// For the GM the three act on that character's purse: purse.remove, purse.give, purse.add. After an act the pop-up is
// shut and the toast has Undo. Nothing typed, or more than there is: the words under the boxes, and nothing changes.
import { useContext, useState } from 'react';
import { isGm, runCommand, type CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { amountWords, worthWords, type Denomination } from '../modules/inventory/coinWords.ts';
import type { NamedCarrier } from '../modules/inventory/inventory.ts';
import { addCoin, AMOUNT, giveCoin, purseKey, removeCoin, spendCoin, type Coins } from '../modules/inventory/purse.ts';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { CoinBoxes, CoinForm } from './CoinBoxes.tsx';
import { GiveSheet, treasureTakers } from './GiveSheet.tsx';
import { usePurseActs } from './purseActs.tsx';
import { amountIn, namesOf, purseRows, readAmount } from './PurseSheet.tsx';
import { gainedWords, gaveWords, gmGaveWords, gmMovedWords, gmTookWords, spentWords } from './purseWords.ts';
import { registry } from './services.ts';
import { AtOnce } from './tapShown.tsx';

export function PursePopUp({
  db,
  user,
  carrier,
  recipients,
  denominations,
  coins,
  gm,
  onClose,
  onChanged,
}: {
  db: Db;
  user: CurrentUser;
  /** The character whose purse it is. */
  carrier: NamedCarrier;
  /** Everyone who carries, and the Party Stash; who can take coin is worked out here. */
  recipients: readonly NamedCarrier[];
  denominations: readonly Denomination[];
  coins: Coins;
  /** The GM on a player's character: Spend is the GM's own take out of play. */
  gm: boolean;
  onClose: () => void;
  /** Coin moved (or a move was undone): read the purse again. */
  onChanged: () => void;
}) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [refusal, setRefusal] = useState<{ key: string; text: string } | null>(null);
  const [giving, setGiving] = useState<Record<string, number> | null>(null);
  const [busy, setBusy] = useState(false);
  const show = useToast();
  const atOnce = useContext(AtOnce);
  const { undo, moveAtOnce } = usePurseActs({ db, user, carrier, onClose, onChanged });
  const rows = purseRows(denominations, coins);
  const names = namesOf(rows);
  const { name } = carrier;
  // The log names whoever acts by their role, so a GM's own character reads there as the GM's act.
  const byGm = isGm(user, carrier.campaignId);

  /** The typed amount, or null with the words that say why it can't be. `most`: no more than there is. */
  function amountTyped(most: boolean): Record<string, number> | null {
    const read = readAmount(rows, typed);
    const refuse = (key: string, text: string) => {
      setRefusal({ key, text });
      return null;
    };
    if ('bad' in read) return refuse(read.bad, AMOUNT);
    if (Object.keys(read.coins).length === 0) return refuse(rows[0]?.coin.key ?? '', AMOUNT);
    const short = most ? rows.find((row) => (read.coins[row.coin.key] ?? 0) > row.has) : undefined;
    if (short) return refuse(short.coin.key, `${name} has ${amountWords(short.coin, short.has)}.`);
    setRefusal(null);
    return read.coins;
  }

  /** Waits for the answer: done, the pop-up shuts with the toast; refused, the boxes say why. */
  async function answered(tap: ReturnType<typeof runCommand<unknown, unknown, unknown>>, wanted: Record<string, number>, text: string, type: string) {
    setBusy(true);
    const done = await tap;
    setBusy(false);
    if (!done.ok) {
      setGiving(null);
      return setRefusal({ key: Object.keys(wanted)[0]!, text: done.message });
    }
    onClose();
    onChanged();
    show({ text, onUndo: () => void undo(type, done.target) });
  }

  function spend() {
    if (busy) return;
    const wanted = amountTyped(true);
    if (!wanted) return;
    const amount = amountIn(rows, wanted);
    if (gm) return void answered(runCommand(registry, db, user, removeCoin, { from: carrier, coins: wanted, names }), wanted, gmTookWords(name, amount), removeCoin.name);
    const tap = runCommand(registry, db, user, spendCoin, { from: carrier, coins: wanted, names });
    const text = spentWords(name, amount, '');
    if (!atOnce) return void answered(tap, wanted, text, spendCoin.name);
    moveAtOnce(tap, text, spendCoin.name, [purseKey(carrier)]);
  }

  function gain() {
    if (busy) return;
    const wanted = amountTyped(false);
    if (!wanted) return;
    const amount = amountIn(rows, wanted);
    void answered(runCommand(registry, db, user, addCoin, { to: carrier, coins: wanted, names }), wanted, byGm ? gmGaveWords(name, amount) : gainedWords(name, amount), addCoin.name);
  }

  function give(wanted: Record<string, number>, to: NamedCarrier) {
    if (busy) return;
    const amount = amountIn(rows, wanted);
    const tap = runCommand(registry, db, user, giveCoin, { from: carrier, to, coins: wanted, names });
    const text = byGm ? gmMovedWords(name, to, amount) : gaveWords(name, to, amount);
    if (!atOnce) return void answered(tap, wanted, text, giveCoin.name);
    moveAtOnce(tap, text, giveCoin.name, [purseKey(carrier), purseKey(to)]);
  }

  if (giving) {
    return (
      <GiveSheet
        db={db}
        campaignId={carrier.campaignId}
        titleOf={() => `Give ${amountIn(rows, giving)}`}
        remember="coin"
        people={treasureTakers(recipients, true).filter((c) => c.actorId !== carrier.actorId)}
        stashFirst={recipients.find((c) => c.locationId !== null) ?? null}
        busy={busy}
        onGive={(_count, to) => give(giving, to)}
        onStash={null}
        onSomeoneElse={null}
        onClose={onClose}
      />
    );
  }

  return (
    <Dialog label="Purse" firstRow={null} onClose={onClose}>
      <CoinForm coins={rows.length}>
        {rows.length === 0 ? (
          <p>This setting names no coin.</p>
        ) : (
          <>
            <CoinBoxes
              rows={rows}
              noteOf={({ coin }) => worthWords(denominations, coin)}
              typed={typed}
              onType={(key, text) => {
                setTyped({ ...typed, [key]: text });
                setRefusal(null);
              }}
              refusal={refusal}
            />
            <ButtonGroup>
              <button type="button" className="button-secondary" aria-busy={busy} onClick={spend}>
                <Icon name="two-coins" size={24} />
                Spend
              </button>
              <button type="button" className="button-secondary" aria-busy={busy} onClick={() => !busy && setGiving(amountTyped(true))}>
                <Icon name="open-palm" size={24} />
                Give
              </button>
              <button type="button" className="button-secondary" aria-busy={busy} onClick={gain}>
                <Icon name="plus" size={24} />
                Gain
              </button>
            </ButtonGroup>
          </>
        )}
      </CoinForm>
    </Dialog>
  );
}
