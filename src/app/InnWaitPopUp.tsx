// A room or a day of living that waits for coins or for an answer (#2271, #2272, #2275; docs/specs/town.md, TWN11, TWN12;
// pictures M94 to M96 and M144, with twn-48, twn-64, twn-70 and twn-76): the player's pop-up, and the GM's, which is the
// same with a first line that says who has not answered. The sum of all that a tap takes stands in its button alone.
//   * A night not paid: give up the room, or pay it. A day of living not paid: pay it.
//   * A room left behind: keep it for some nights, counted from the start and paid at once, or give it up. One paid
//     afterwards is paid.
//   * The first answer counts. A later one changes nothing, says so, and draws what stands now.
import { useState, type ReactNode } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import { answerLeaving, type RoomLeft } from '../modules/requests/townLeaving.ts';
import { payDay } from '../modules/requests/townLifestyle.ts';
import { giveUpRoom, payNight } from '../modules/requests/townNights.ts';
import type { NotBought } from '../modules/requests/townShopBuy.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { BookFacesScope, Dialog, SheetScope } from '../ui/Dialog.tsx';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { PriceButton } from '../ui/PriceButton.tsx';
import { waitTitle, type InnWait } from './innWaits.ts';
import { nightsWords } from './innWords.ts';
import './InnWait.css';
import { Portrait } from './Portrait.tsx';
import { registry } from './services.ts';
import { SHOP_WORDS } from './shopRows.ts';
import { useServiceActs } from './useServiceActs.tsx';

const OFFLINE = 'You’re offline. Answer when you’re back.';
/** The most nights that one answer pays for, after those since the start (public.answer_town_leaving). */
const MOST = 99;

export function InnWaitPopUp({ db, user, wait, open, who, coins, asGm, again, onClose }: {
  db: Db;
  user: CurrentUser;
  wait: InnWait;
  /** It still waits. False: another answer came first. */
  open: boolean;
  who: PartyMember;
  coins: readonly Denomination[];
  /** The GM's own notice: it says who has not answered or paid. */
  asGm: boolean;
  /** Reads again what waits. */
  again: () => void;
  onClose: () => void;
}) {
  const { sheet, explain } = useBlockedSheet();
  const { busy, act } = useServiceActs({ db, user, campaignId: who.campaignId, explain, offline: OFFLINE, onRefused: again });
  const [refused, setRefused] = useState<string | null>(null);
  const buyer = { id: who.id, campaignId: who.campaignId, ownerUserId: who.ownerUserId };
  const words = (price: Coins, times = 1) => priceWords(coins, price, times) || 'Free';

  /** One answer. What was done closes the pop-up; a refusal stands over the buttons, and what waits is read again. */
  const send = <T,>(key: string, type: string, run: () => Promise<CommandResult<T | NotBought>>, said: string) =>
    void act(key, type, run, (value) => {
      const no = value !== null && typeof value === 'object' && 'bought' in value && !value.bought ? (value as NotBought) : null;
      again();
      if (no) {
        const short = no.why === 'coins' && priceWords(coins, no.missing);
        setRefused(short && asGm ? `${who.name} needs ${short} more.` : no.why === 'coins' ? SHOP_WORDS.missing(priceWords(coins, no.missing)) : no.message);
        return null;
      }
      onClose();
      return said;
    });
  const giveUp = (room: string, run: () => Promise<CommandResult<unknown>>, type: string) => (
    <button type="button" className="button-secondary" aria-busy={busy === 'give' || undefined} onClick={() => send('give', type, run, `${who.name} gave up ${room}.`)}>
      Give up the room
    </button>
  );

  /** Who it is, in the GM's; the player reads `plain`. */
  const first = (gms: string, plain: string | null) =>
    asGm ? (
      <div className="inn-wait__who">
        <Portrait db={db} campaignId={who.campaignId} assetId={who.portraitAssetId} name={who.name} size="small" />
        <p>{`${who.name} ${gms}`}</p>
      </div>
    ) : (
      plain && <p className="inn-wait__row">{plain}</p>
    );

  function parts(): { body: ReactNode; foot: ReactNode } {
    if (wait.kind === 'day') {
      const { due } = wait;
      return {
        body: (
          <>
            {first('has not paid.', 'Not paid')}
            <p>{due.room === null ? 'Pay by nightfall.' : 'Pay by nightfall, or find another place to sleep.'}</p>
          </>
        ),
        foot: <PriceButton verb="Pay" name={`a day of living, ${due.name}`} price={words(due.price)} variant="primary" busy={busy === 'pay'} onClick={() => send('pay', payDay.name, () => runCommand(registry, db, user, payDay, { buyer, price: due.price }), `${who.name} paid ${words(due.price)} for a day: ${due.name}.`)} />,
      };
    }
    if (wait.kind === 'night') {
      const { due } = wait;
      return {
        body: (
          <>
            {first('has not paid.', 'Not paid')}
            <p>Pay by nightfall, or find another place to sleep.</p>
          </>
        ),
        foot: (
          <>
            {giveUp(due.name, () => runCommand(registry, db, user, giveUpRoom, { guest: buyer, roomId: due.roomId }), giveUpRoom.name)}
            <PriceButton verb="Pay" name={`a night in ${due.name}`} price={words(due.price)} variant="primary" busy={busy === 'pay'} onClick={() => send('pay', payNight.name, () => runCommand(registry, db, user, payNight, { buyer, price: due.price }), `${who.name} paid ${words(due.price)} for a night in ${due.name}.`)} />
          </>
        ),
      };
    }
    const { left } = wait;
    const answer = (nights: number) => () => runCommand(registry, db, user, answerLeaving, { guest: buyer, questionId: left.id, nights, price: left.price });
    if (left.pay === 'afterwards')
      return {
        body: (
          <>
            {first('has not paid.', null)}
            <p className="inn-wait__row">
              <span>Stayed</span> <b>{nightsWords(left.nights)}</b>
            </p>
          </>
        ),
        foot: <PriceButton verb="Pay" name={`${nightsWords(left.nights)} in ${left.name}`} price={words(left.price)} variant="primary" busy={busy === 'pay'} onClick={() => send('pay', answerLeaving.name, answer(0), `${who.name} paid ${words(left.price)} for ${nightsWords(left.nights)} in ${left.name}.`)} />,
      };
    return {
      body: first('has not answered.', null),
      foot: (
        <KeepFor
          left={left}
          giveUp={giveUp(left.name, answer(0), answerLeaving.name)}
          keep={(nights) => (
            <PriceButton
              verb="Keep the room for"
              name={nightsWords(nights)}
              price={words(left.price, nights)}
              variant="primary"
              busy={busy === 'pay'}
              onClick={() => send('pay', answerLeaving.name, answer(nights), `${who.name} paid ${words(left.price, nights)} and keeps ${left.name} for ${nightsWords(nights)}.`)}
            />
          )}
        />
      ),
    };
  }

  const drawn = open ? parts() : null;
  // The buttons of a question that has its nights to pick come with the picker.
  const picks = wait.kind === 'left' && wait.left.pay === 'byDay';
  return (
    <SheetScope.Provider value>
      <BookFacesScope.Provider value>
        <Dialog label={waitTitle(wait, who.name)} onClose={onClose}>
          <div className="inn-wait">
            {drawn ? drawn.body : !refused && <p className="inn-wait__quiet">This is settled already.</p>}
            {refused && <ErrorLine>{refused}</ErrorLine>}
          </div>
          {drawn && (picks ? drawn.foot : <div className="dialog__actions">{drawn.foot}</div>)}
        </Dialog>
      </BookFacesScope.Provider>
      <SheetScope.Provider value={false}>{sheet}</SheetScope.Provider>
    </SheetScope.Provider>
  );
}

/** For how many nights the room is kept, counted from the start: more than those that are over. */
function KeepFor({ left, giveUp, keep }: { left: RoomLeft; giveUp: ReactNode; keep: (nights: number) => ReactNode }) {
  const least = left.nights + 1;
  const [picked, setPicked] = useState(least);
  const nights = Math.max(least, picked);
  return (
    <>
      <div className="inn-wait__row inn-wait__row--set">
        <b aria-hidden="true">Keep it for</b>
        <LimitStepper
          label="nights to keep it for"
          value={nights}
          min={least}
          max={left.nights + MOST}
          figure={nightsWords(nights)}
          onChange={setPicked}
          atLeast={{ title: `${nightsWords(least)} at least.`, why: left.nights > 0 ? `${nightsWords(left.nights)} ${left.nights === 1 ? 'is' : 'are'} over since the start.` : 'To keep it for none, give it up.' }}
          atMost={{ title: `${nightsWords(left.nights + MOST)} at most.` }}
        />
      </div>
      <div className="dialog__actions">
        {giveUp}
        {keep(nights)}
      </div>
    </>
  );
}
