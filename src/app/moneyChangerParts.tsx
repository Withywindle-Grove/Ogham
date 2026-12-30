// The parts of the money changer's pop-ups (#2266, #2268; docs/specs/town.md, TWN10), the player's and the GM's: the rows
// of a sum, a number of one coin with its − and +, what stands while a pop-up is read, and the tap that moves coins.
import { useRef, useState, type ReactNode } from 'react';
import type { ChangeTarget, CommandResult, CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { amountWords, coinLine, type Denomination } from '../modules/inventory/coinWords.ts';
import type { Coins } from '../modules/inventory/purse.ts';
import type { Worths } from '../modules/requests/moneyChanger.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ButtonRow } from '../ui/ButtonRow.tsx';
import { useOnline } from '../ui/creation.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { SkeletonRows } from '../ui/parts.tsx';
import { TypedStepper } from '../ui/Stepper.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { registry } from './services.ts';
import { answeredRow, whyNotUndone } from './undoWords.ts';
import './MoneyChanger.css';

/** The most of a coin that one command takes. */
const MOST = 999_999_999;
const NEEDS_CONNECTION = 'This needs a connection.';

/** A pop-up of the money changer: a card, from the foot on a phone, in the book's faces wherever it opens. */
export function ChangerDialog({ title, onBack, onClose, children }: { title: string; onBack?: (() => void) | undefined; onClose: () => void; children: ReactNode }) {
  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog label={title} onClose={onClose} {...(onBack ? { onBack, onEscape: onBack } : {})}>
          <div className="money-changer">{children}</div>
        </Dialog>
      </BookFacesScope.Provider>
    </SheetScope.Provider>
  );
}

/** What stands in place of a pop-up's parts until they are read: still grey bars, or why there are none. */
export function NotRead({ what, failed, onAgain }: { what: string; failed: boolean; onAgain: () => void }) {
  const online = useOnline();
  if (!online) return <p className="money-changer__quiet">{NEEDS_CONNECTION}</p>;
  if (!failed) return <SkeletonRows rows={4} label={`Reading ${what}`} />;
  return (
    <div className="money-changer__unread">
      <ErrorLine>{`Couldn’t read ${what}. Check your connection and try again.`}</ErrorLine>
      <button type="button" className="button-secondary" onClick={onAgain}>
        Try again
      </button>
    </div>
  );
}

/** The lines of a sum: words at the left, coins at the right. */
export function SumRows({ children }: { children: ReactNode }) {
  return <dl className="money-changer__sum">{children}</dl>;
}
export function SumRow({ words, strong = false, children }: { words: string; strong?: boolean; children: ReactNode }) {
  return (
    <div className={`money-changer__row${strong ? ' money-changer__row--strong' : ''}`}>
      <dt>{words}</dt>
      <dd>{children}</dd>
    </div>
  );
}
export const PurseLine = ({ denominations, coins }: { denominations: readonly Denomination[]; coins: Coins }) => <p className="money-changer__quiet">{`Purse: ${coinLine(denominations, coins)}`}</p>;

/** The setting's coins that have a worth here, in the setting's order. */
export const coinsWith = (denominations: readonly Denomination[], worths: Worths): Denomination[] => denominations.filter((coin) => worths[coin.key] !== undefined);
export const amountOf = (coin: Denomination | undefined, n: number): string => (coin && amountWords(coin, n)) || String(n);

/** A typed number of coins, a comma between thousands or not; null for words that are no whole number. */
export function readCount(text: string): number | null {
  const plain = text.trim().replace(/,(?=\d{3}(?:\D|$))/g, '');
  if (plain === '') return 0;
  return /^\d{1,9}$/.test(plain) ? Number(plain) : null;
}

/** The row of choices over the setting's coins. */
export function CoinPick({ label, coins, value, onChange }: { label: string; coins: readonly Denomination[]; value: string; onChange: (key: string) => void }) {
  return <ButtonRow label={label} options={coins.map((coin) => ({ value: coin.key, label: coin.label }))} value={value} onChange={onChange} />;
}

/** "Change − 1000 + cp sp gp": a number that is typed or stepped, and the coin. `most`: how many there are of it, and the words at +'s limit. */
export function CoinCount({ word, coins, coin, onCoin, text, onText, most }: {
  word: string;
  coins: readonly Denomination[];
  coin: string;
  onCoin: (key: string) => void;
  text: string;
  onText: (text: string) => void;
  most: { count: number; words: string };
}) {
  const blocked = useBlockedSheet();
  const step = (by: 1 | -1) => {
    const now = readCount(text) ?? 0;
    if (by < 0 && now === 0) return blocked.explain('0 at least.', '', tappedButton());
    if (by > 0 && now === most.count) return blocked.explain(most.words, '', tappedButton());
    onText(String(Math.max(0, Math.min(most.count, now + by))));
  };
  return (
    <div className="money-changer__count">
      <span className="money-changer__word" aria-hidden="true">
        {word}
      </span>
      <TypedStepper label={`${word}: how many`} value={text} onChange={onText} onStep={step} wide />
      <CoinPick label={`${word}: which coin`} coins={coins} value={coin} onChange={onCoin} />
      {blocked.sheet}
    </div>
  );
}

/** Why a number can't go, or null: none typed, no whole number, or more than there are. */
export function countStops(count: number | null, most: { count: number; words: string }): string | null {
  if (!count || count > MOST) return 'Say how many: a whole number, 1 or more.';
  return count > most.count ? most.words : null;
}

/**
 * The tap that moves coins: one at a time, never without a connection. `say` is a toast's words with Undo, null for none;
 * `read` reads the pop-up again after the tap, and after its Undo.
 */
export function useCoinTap({ db, user, campaignId, read }: { db: Db; user: CurrentUser; campaignId: string; read: () => void }) {
  const show = useToast();
  const online = useOnline();
  const blocked = useBlockedSheet();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);

  async function undo(type: string, on: ChangeTarget | null) {
    const notUndone = whyNotUndone(on ? await undoLatest(registry, db, user, campaignId, type, on) : { kind: 'nothing' });
    if (notUndone) show({ text: notUndone, error: true, book: true });
    read();
  }
  /** `stops`: why the tap does nothing, said from the button. The answer, or null when nothing was sent or it was refused. */
  async function tap<O>(type: string, button: Element, stops: string | null, send: () => Promise<CommandResult<O>>, say: (value: O) => string | null, refused: (words: string | null) => void): Promise<O | null> {
    if (busy.current) return null;
    if (stops ?? !online) {
      blocked.explain(stops ?? NEEDS_CONNECTION, '', button);
      return null;
    }
    busy.current = true;
    setSaving(true);
    refused(null);
    const done = await send();
    busy.current = false;
    setSaving(false);
    read();
    if (!done.ok) {
      refused(done.message);
      return null;
    }
    const text = say(done.value);
    if (text !== null) show({ text, onUndo: () => void undo(type, answeredRow(done)), book: true });
    return done.value;
  }
  return { tap, saving, sheet: blocked.sheet };
}
