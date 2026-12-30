// Lodgings and food, a player's (#2269; docs/specs/town.md, TWN11; pictures M90 and M92, with twn-44, twn-47 and
// twn-64): the rooms with the price of a night and Take, then food, a bath and stabling with a count and the button
// that pays. It is read when it opens, for the character who stands in the inn.
//   * Take opens the ways to pay that the setting allows. With one way that takes no coin now, and no room to lose, it
//     takes the room at once. Only "In advance" pays at the tap, so only it has a sum in its button.
//   * Every answer is drawn as it comes: another price, a row that is gone, too little coin.
//   * Share, Rest here and Leave the room stand under the rooms (InnActs.tsx). Not here: the ask of a price (#2261).
import { useEffect, useRef, useState } from 'react';
import { runCommand, type CommandResult, type CurrentUser } from '../core/commands.ts';
import { namesWords } from '../core/marchingRows.ts';
import type { PartyMember } from '../core/party.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest, type ChangeTarget } from '../core/undo.ts';
import type { PayWay } from '../modules/expedition/betweenAdventures.ts';
import { buyAtInn, leaveRoom, loadOpenInn, shareRoom, takeRoom, type InnRow, type OpenInn, type OpenRoom, type RoomAsk } from '../modules/requests/townInn.ts';
import type { NotBought } from '../modules/requests/townShopBuy.ts';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { ButtonRow } from '../ui/ButtonRow.tsx';
import { Dialog } from '../ui/Dialog.tsx';
import { Icon } from '../ui/icons.tsx';
import { LimitStepper } from '../ui/LimitStepper.tsx';
import { sayFailed, tappedButton } from '../ui/onScreen.ts';
import { PriceButton } from '../ui/PriceButton.tsx';
import { useToast, type ToastRequest } from '../ui/ToastHost.tsx';
import { InnActs } from './InnActs.tsx';
import { INN_TITLE, InnList, innPrice, isFree, priceLine, RowName, Sleepers, sleepersOf, useInn, useRowWords } from './innParts.tsx';
import { lostWords, MOST, nightsWords, paidWords, WAYS } from './innWords.ts';
import { usePlayerView } from './playerView.ts';
import { registry } from './services.ts';
import { SHOP_WORDS } from './shopRows.ts';
import { whyNotUndone } from './undoWords.ts';
import { useOneAtATime } from './useOneAtATime.ts';

export interface InnGuest {
  id: string;
  name: string;
  ownerUserId: string | null;
}

export function InnPopUp({ db, user, campaignId, placeKey, character, onClose, onChanged }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  /** The inn's row in the town's names (`TownName.key`). */
  placeKey: string;
  /** The reader's character, who stands in the inn. */
  character: InnGuest;
  onClose: () => void;
  /** Coins moved, a room was taken or left, or one of these was undone. */
  onChanged?: () => void;
}) {
  const inView = usePlayerView()?.player != null;
  const asPlayer = inView ? (character.ownerUserId ?? undefined) : undefined;
  const { held, online, instead, again, change } = useInn<OpenInn>({
    db,
    user,
    campaignId,
    at: `${character.id}|${placeKey}`,
    load: () => loadOpenInn(db, { campaignId, who: character.id, key: placeKey }, asPlayer),
    needsPeople: (inn) => inn.shared !== null || (inn.mine?.sharerIds.length ?? 0) > 0,
  });
  const show = useToast();
  const toast = (request: ToastRequest) => show({ ...request, book: true });
  const { explain, sheet } = useBlockedSheet();
  const words = useRowWords(db, campaignId, held?.setting ?? null);
  const [pick, setPick] = useState<{ ref: string; way: PayWay; nights: number } | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  /** What is on its way: one request at a time, so a second tap pays nothing. */
  const [busy, setBusy] = useState<string | null>(null);
  const oneAtATime = useOneAtATime();
  const payArea = useRef<HTMLDivElement>(null);
  const myRow = useRef<HTMLButtonElement>(null);
  /** The room taken last: the focus goes to its row once that is drawn, as the button that took it is gone. */
  const [took, setTook] = useState<string | null>(null);
  useEffect(() => {
    if (took) myRow.current?.focus({ preventScroll: true });
  }, [took]);
  // The nights and the sum come under the ways to pay, so the button that takes the room is brought into view for both.
  const picked = pick && `${pick.ref}|${pick.way}`;
  useEffect(() => {
    if (picked) payArea.current?.scrollIntoView?.({ block: 'nearest' });
  }, [picked]);

  const buyer = { id: character.id, campaignId, ownerUserId: character.ownerUserId };

  async function undo(command: string, target: ChangeTarget) {
    const why = whyNotUndone(await undoLatest(registry, db, user, campaignId, command, target));
    again();
    onChanged?.();
    if (why) toast({ text: why, error: true });
  }

  /** Sends one request. `done` draws what it did and gives the toast's words. */
  async function send<T>(what: string, command: string, run: () => Promise<CommandResult<T>>, done: (value: T) => string | null) {
    const button = tappedButton();
    const result = await oneAtATime(async () => {
      if (!online) return 'offline' as const;
      setBusy(what);
      const answer = await run();
      setBusy(null);
      return answer;
    });
    if (!result) return;
    if (result === 'offline') return explain('This needs a connection.', 'Nothing changed.', button);
    if (!result.ok) return sayFailed(explain, toast, result.message, button);
    const text = done(result.value);
    if (text === null) return;
    const { target } = result;
    toast({ text, ...(target ? { onUndo: () => void undo(command, target) } : {}) });
    onChanged?.();
  }

  /** Nothing was bought: says why, and draws the row as it is now. */
  function notBought(list: 'rooms' | 'food', ref: string, answer: NotBought, button: Element | null): null {
    if (answer.why === 'stock') {
      change((inn) => ({ ...inn, [list]: inn[list].filter((row) => row.ref !== ref) }));
      setPick((was) => (was?.ref === ref ? null : was));
      // Its button goes with its row.
      toast({ text: answer.message, error: true });
      return null;
    }
    if (answer.why === 'price') {
      const { price } = answer;
      change((inn) => ({ ...inn, [list]: inn[list].map((row) => (row.ref === ref ? { ...row, price } : row)) }));
      if (price === null) {
        setPick((was) => (was?.ref === ref ? null : was));
        toast({ text: answer.message, error: true });
        return null;
      }
    }
    sayFailed(explain, toast, answer.why === 'coins' ? SHOP_WORDS.missing(innPrice(held!.setting, answer.missing)) : answer.message, button);
    return null;
  }

  function take(row: OpenRoom, way: PayWay, nights: number) {
    const { price } = row;
    if (!price || !held) return;
    const button = tappedButton();
    const asked: RoomAsk = { buyer, key: placeKey, ref: row.ref, price, ...(way === 'inAdvance' ? { pay: way, nights } : { pay: way }) };
    void send('room', takeRoom.name, () => runCommand(registry, db, user, takeRoom, asked), (answer) => {
      if (!answer.bought) return notBought('rooms', row.ref, answer, button);
      const ahead = way === 'inAdvance' && !row.free;
      const mine = { id: answer.roomId, here: true, free: row.free, ref: row.ref, name: row.name, pay: row.free && way === 'inAdvance' ? ('byDay' as const) : way, price, nightsAhead: ahead ? nights : 0, nightsSlept: 0, sharerIds: [] };
      // A room of their own ends their stay in another's.
      change((inn) => ({ ...inn, mine, shared: null }));
      setPick(null);
      setTook(answer.roomId);
      return ahead ? `${character.name} paid ${innPrice(held.setting, price, nights)} for ${nightsWords(nights)} in ${row.name}.` : `${character.name} took ${row.name}.`;
    });
  }

  function buy(row: InnRow, count: number) {
    const { price } = row;
    if (!price || !held) return;
    const button = tappedButton();
    void send(row.ref, buyAtInn.name, () => runCommand(registry, db, user, buyAtInn, { buyer, key: placeKey, ref: row.ref, price, count }), (answer) => {
      if (!answer.bought) return notBought('food', row.ref, answer, button);
      setCounts((was) => ({ ...was, [row.ref]: 1 }));
      const what = `${row.name}${count > 1 ? ` ×${count}` : ''}`;
      return answer.purseId ? `${character.name} bought ${what} for ${innPrice(held.setting, price, count)}.` : `${character.name} had ${what}.`;
    });
  }

  function leave(roomId: string, name: string) {
    void send('leave', leaveRoom.name, () => runCommand(registry, db, user, leaveRoom, { sharer: buyer, roomId }), () => {
      change((inn) => ({ ...inn, shared: null }));
      return `${character.name} left ${name}.`;
    });
  }

  function share({ id: roomId, name }: NonNullable<OpenInn['mine']>, sharers: readonly PartyMember[], close: () => void) {
    void send('share', shareRoom.name, () => runCommand(registry, db, user, shareRoom, { payer: buyer, roomId, sharerIds: sharers.map((one) => one.id) }), (row) => {
      close();
      again();
      // The same characters as before: nothing changed.
      return row && (sharers.length > 0 ? `${character.name} shares ${name} with ${namesWords(sharers.map((one) => one.name))}.` : `${character.name} has ${name} alone.`);
    });
  }

  function tapTake(row: OpenRoom, inn: OpenInn) {
    if (pick?.ref === row.ref) return setPick(null);
    const way = inn.pay[0]!;
    // Nothing to choose, nothing to pay now and nothing to lose.
    if (!inn.mine && (row.free || (inn.pay.length === 1 && way !== 'inAdvance'))) return take(row, way, 1);
    setPick({ ref: row.ref, way, nights: 1 });
  }

  function tapTaken(mine: NonNullable<OpenInn['mine']>, inn: OpenInn) {
    if (pick?.ref === mine.ref) return setPick(null);
    const others = inn.pay.filter((way) => way !== mine.pay);
    const listed = inn.rooms.some((row) => row.ref === mine.ref && row.price !== null);
    // Paid ahead, it is paid: a second tap must not pay twice.
    if (mine.free || mine.pay === 'inAdvance' || others.length === 0 || !listed) return explain(`${character.name} has this room.`, paidWords(mine) && `${paidWords(mine)}.`, tappedButton());
    setPick({ ref: mine.ref, way: others[0]!, nights: 1 });
  }

  const askWhy = (row: InnRow) => explain('Ask your GM.', `Your GM names the price of ${row.name}.`, tappedButton());
  const ask = (row: InnRow) => (
    <button type="button" className="button-secondary inn-list__act" aria-label={`Ask about ${row.name}`} onClick={() => askWhy(row)}>
      Ask
    </button>
  );

  function rooms(inn: OpenInn) {
    const { mine, shared } = inn;
    const setting = held!.setting;
    // A room that the inn no longer offers is still theirs while they have it.
    const gone: OpenRoom[] = [mine?.here ? mine : null, shared?.here && shared.ref && shared.name ? { ref: shared.ref, name: shared.name, price: null, free: false } : null].flatMap((room) =>
      room && !inn.rooms.some((row) => row.ref === room.ref) ? [{ ref: room.ref!, name: room.name!, price: room.price, free: room.free, item: null, note: '', per: '', sleeps: null }] : [],
    );
    const all = [...gone.filter((row, n) => gone.findIndex((other) => other.ref === row.ref) === n), ...inn.rooms];
    const chosen = pick && inn.rooms.find((row) => row.ref === pick.ref && row.price !== null);
    const payer = shared && (held!.party.find((one) => one.id === shared.payerId)?.name ?? 'another character');
    const sharedName = shared?.here ? (shared.name ?? 'a room here') : `${shared?.name ?? 'a room'} in another inn`;
    if (all.length === 0 && !mine && !shared) return null;
    return (
      <>
        {all.length > 0 && (
          <InnList label="Rooms" kind="rooms" heads={['Room', 'A night', '']}>
            {all.map((row) => {
              const own = mine?.here && mine.ref === row.ref ? mine : null;
              const stays = !own && shared?.here && shared.ref === row.ref;
              const circles = sleepersOf(held!.party, own ? { payerId: character.id, sharerIds: own.sharerIds } : stays ? { payerId: shared.payerId, sharerIds: [character.id, ...shared.sharerIds] } : null);
              return (
                <div key={row.ref} role="row" className="inn-list__row" data-picked={pick?.ref === row.ref || undefined}>
                  <RowName row={row} room onOpen={words.open(row)} {...(own ? { under: paidWords(own) } : {})} />
                  <span role="cell" className="inn-list__price">
                    {circles.length > 0 && (
                      <span className="inn-list__who">
                        <Sleepers db={db} campaignId={campaignId} people={circles} />
                      </span>
                    )}
                    {stays ? `Paid by ${payer}` : row.price && priceLine(setting, row.price)}
                  </span>
                  <span role="cell" className="inn-list__cell">
                    {own ? (
                      <button ref={myRow} type="button" className="button-secondary inn-list__act inn-list__act--have" aria-label={`Taken: ${row.name}`} onClick={() => tapTaken(own, inn)}>
                        <Icon name="check-mark" size={24} />
                        Taken
                      </button>
                    ) : stays ? (
                      <button type="button" className="button-secondary inn-list__act inn-list__act--have" aria-label={`Staying in ${row.name}`} onClick={() => explain(`${character.name} stays here.`, `Paid by ${payer}.`, tappedButton())}>
                        <Icon name="check-mark" size={24} />
                        Staying
                      </button>
                    ) : row.price === null ? (
                      ask(row)
                    ) : (
                      <button type="button" className="button-secondary inn-list__act" aria-label={`Take ${row.name}`} aria-pressed={pick ? pick.ref === row.ref : undefined} aria-busy={busy === 'room' || undefined} onClick={() => tapTake(row, inn)}>
                        <Icon name="night-sleep" size={24} />
                        Take
                      </button>
                    )}
                  </span>
                </div>
              );
            })}
          </InnList>
        )}
        {/* With a room picked, the words of what is lost name it. */}
        {mine && !mine.here && !chosen && (
          <p className="inn__line">
            {character.name} has a room in another inn: {mine.name}.
          </p>
        )}
        {shared && !(shared.here && shared.ref) && (
          <p className="inn__line">
            {character.name} stays in {sharedName}, paid by {payer}.
          </p>
        )}
        {pick && chosen && payFor(chosen, pick, inn)}
        <InnActs db={db} user={user} guest={buyer} asPlayer={asPlayer} inn={inn} payer={payer ?? ''} busy={busy} onShare={share} onLeave={leave} />
      </>
    );
  }

  /** How the picked room is paid, and the button that takes it. */
  function payFor(row: OpenRoom, { way, nights }: { way: PayWay; nights: number }, inn: OpenInn) {
    const { mine } = inn;
    const own = mine?.here && mine.ref === row.ref;
    const ways = row.free ? [] : inn.pay.filter((one) => !own || one !== mine.pay);
    const ahead = way === 'inAdvance' && !row.free;
    return (
      <div ref={payArea} className="inn-pay" role="group" aria-label={`Take ${row.name}`}>
        {mine && !own && <p className="inn-pay__lost">{lostWords(character.name, mine)}</p>}
        {ways.length > 1 && (
          <div className="inn-pay__row">
            <span className="inn-pay__word">Pay</span>
            <ButtonRow label="How to pay" options={ways.map((value) => ({ value, label: WAYS[value] }))} value={way} onChange={(value) => setPick({ ref: row.ref, way: value, nights })} />
          </div>
        )}
        {ways.length === 1 && ways[0] !== 'inAdvance' && own && <p className="inn-pay__lost">Pay {WAYS[ways[0]!].toLowerCase()} from now on.</p>}
        <div className="inn-pay__row">
          {ahead && (
            <>
              <span className="inn-pay__word">Nights</span>
              <LimitStepper
                label="nights"
                value={nights}
                min={1}
                max={MOST}
                onChange={(n) => setPick({ ref: row.ref, way, nights: n })}
                atLeast={{ title: '1 night at least.', why: 'To pay for none, tap Take again in the list.' }}
                atMost={{ title: `${nightsWords(MOST)} at most.`, why: 'Pay for more when these are slept.' }}
              />
            </>
          )}
          <span className="inn-pay__act">
            {ahead ? (
              <PriceButton verb="Pay" name={`${nightsWords(nights)} in ${row.name}`} price={innPrice(held!.setting, row.price!, nights)} variant="primary" busy={busy === 'room'} onClick={() => take(row, way, nights)} />
            ) : (
              <button type="button" className="button-primary" aria-busy={busy === 'room' || undefined} onClick={() => take(row, way, nights)}>
                <Icon name="night-sleep" size={24} />
                Take
              </button>
            )}
          </span>
        </div>
      </div>
    );
  }

  function food(inn: OpenInn) {
    if (inn.food.length === 0) return null;
    return (
      <InnList label="Food and more" kind="food" heads={['Food and more', '', '']}>
        {inn.food.map((row) => {
          const count = counts[row.ref] ?? 1;
          return (
            <div key={row.ref} role="row" className="inn-list__row">
              <RowName row={row} onOpen={words.open(row)} />
              <span role="cell" className="inn-list__count">
                {row.price && (
                  <LimitStepper
                    label={row.name}
                    value={count}
                    min={1}
                    max={MOST}
                    onChange={(n) => setCounts((was) => ({ ...was, [row.ref]: n }))}
                    atLeast={{ title: '1 at least.' }}
                    atMost={{ title: `${MOST} at most.`, why: 'Buy these first, then more.' }}
                  />
                )}
              </span>
              <span role="cell" className="inn-list__cell">
                {row.price && isFree(row.price) ? (
                  // It takes no coins, so it shows none (twn-64).
                  <button type="button" className="button-secondary inn-list__act" aria-label={`Take ${row.name} ×${count}, free`} aria-busy={busy === row.ref || undefined} onClick={() => buy(row, count)}>
                    Free
                  </button>
                ) : row.price ? (
                  <PriceButton name={row.name} count={count} price={innPrice(held!.setting, row.price, count)} wide busy={busy === row.ref} onClick={() => buy(row, count)} />
                ) : (
                  ask(row)
                )}
              </span>
            </div>
          );
        })}
      </InnList>
    );
  }

  const inn = held?.inn;
  return (
    <>
      <Dialog label={INN_TITLE} wide onClose={onClose}>
        <div className="inn">
          {instead}
          {inn && rooms(inn)}
          {inn && food(inn)}
          {inn && inn.rooms.length === 0 && inn.food.length === 0 && !inn.mine && !inn.shared && <p className="inn__empty">Nothing is offered here now.</p>}
        </div>
      </Dialog>
      {words.sheet}
      {sheet}
    </>
  );
}
