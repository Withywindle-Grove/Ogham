// An ask of the reader's own character at a town's shop, opened (#2261, #2262; docs/specs/town.md, TWN8; pictures M45, M48
// and M53, approved 2026-12-27): the offer with its price and its day, Leave it and Order, or the button that pays when it is
// ready now; the order with Cancel; and an ask that still waits, or that the shop can't meet. What the GM made for an ask in
// words is drawn from the line that the player will get (`OfferedThing`): its look alone, while nobody knows more (L7).
import type { TimeUnits } from '../modules/expedition/clock.ts';
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import { readThingMarks } from '../modules/inventory/thingConditions.ts';
import type { CampaignSetting } from '../modules/library/settingInPlay.ts';
import type { OfferedThing, ShopAsk } from '../modules/requests/townOrders.ts';
import { Icon } from '../ui/icons.tsx';
import type { SetIconName } from '../ui/iconSet.ts';
import { PriceButton } from '../ui/PriceButton.tsx';
import { CounterWords } from '../ui/TownCounter.tsx';
import { ASK_WORDS, paysNow, quoted, readyDay, readyLine } from './askWords.ts';
import { daysWords } from './leftItemWords.ts';
import type { ShopRow } from './shopRows.ts';
import { ShopThing } from './ShopItemPopUp.tsx';
import type { ShopAskActs } from './useShopAsks.tsx';
import './ShopAsk.css';

type Details = Pick<ShopRow, 'note' | 'item' | 'makeLine'>;
const NOTHING: Details = { note: '', item: null, makeLine: null };
/** The made thing as its line will say it. */
const madeDetails = ({ name, category, weightCoin, slots, details, noticed }: OfferedThing): Details => ({ note: noticed, item: { name, data: { ...details, category, weightCoin, slots } }, makeLine: null });

/** A price for all of it, or a day, on a line of its own: its name, the figure, quiet words. */
export function AskFigure({ label, figure, words }: { label: string; figure: string; words?: string | undefined }) {
  return (
    <div className="ask-figure">
      <dt>{label}</dt>
      <dd>
        <span className="ask-figure__figure">{figure}</span> {words && <span className="ask-figure__words">{words}</span>}
      </dd>
    </div>
  );
}

export function ShopAskPopUp({ ask, row, setting, coins, units, purse, acts, onClose }: {
  ask: ShopAsk;
  /** The row of the shop that it asks for, where the reader has the shop's rows. */
  row?: ShopRow | undefined;
  setting: CampaignSetting | null;
  coins: readonly Denomination[];
  units: TimeUnits | null;
  /** The reader's coins in words. */
  purse: string | null;
  acts: ShopAskActs;
  onClose: () => void;
}) {
  const { state, count, price } = ask;
  const inWords = ask.words !== null;
  const shop = ask.at?.shop || 'The shop';
  const pays = paysNow(ask);
  const sum = priceWords(coins, price) || 'Free';
  const offer = state === 'offer';
  // An offer of a thing of the shop is its price and its day (M45): the thing itself is a tap away in the table.
  const details = ask.thing ? madeDetails(ask.thing) : offer || state === 'notAvailable' ? NOTHING : (row ?? NOTHING);
  const marks = readThingMarks(ask.thing?.conditions).map((mark) => mark.name);
  const more = [...(marks.length > 0 ? [{ label: 'Modifiers', value: marks.join(', ') }] : []), ...(count > 1 ? [{ label: 'How many', value: String(count) }] : [])];
  const letGo = (icon: SetIconName, word: string) => (
    <button type="button" className="button-secondary" aria-busy={acts.busy === `drop ${ask.id}` || undefined} onClick={() => acts.drop(ask)}>
      <Icon name={icon} size={24} />
      {word}
    </button>
  );
  const pay = pays && <PriceButton variant="primary" name={ask.name} count={count} price={sum} busy={acts.busy === ask.id} onClick={() => acts.buy(ask)} />;
  return (
    <ShopThing
      row={{ ...details, name: ask.name || ASK_WORDS.another }}
      iconOf={details.item ?? row?.item ?? null}
      setting={setting}
      more={more}
      places={
        <div className="shop-ask">
          {inWords && <p className="shop-ask__words">{quoted(ask.words!)}</p>}
          {offer && <p>{ASK_WORDS.canGet(shop)}</p>}
          {state === 'notAvailable' && <p>{ASK_WORDS.hasNot(shop)}</p>}
          {offer && (
            <dl className="ask-figures">
              {!pays && <AskFigure label="Price" figure={sum} words={ASK_WORDS.payLater} />}
              <AskFigure label={ASK_WORDS.ready} figure={pays ? 'Now' : readyDay(ask, units) || daysWords(ask.days ?? 0)} words={pays || !readyDay(ask, units) ? undefined : `In ${daysWords(ask.days ?? 0)}`} />
            </dl>
          )}
          {offer && purse !== null && <p className="shop-ask__purse">Purse: {purse}</p>}
        </div>
      }
      foot={
        <div className={offer ? 'shop-ask__foot' : 'shop-item__foot'}>
          {state === 'waiting' && <CounterWords words={ASK_WORDS.waiting} />}
          {state === 'order' && <CounterWords words={readyLine(ask, units)} price={pays ? '' : sum} />}
          {state === 'waiting' && letGo('cancel', 'Take back')}
          {(offer || state === 'notAvailable') && letGo('cancel', 'Leave it')}
          {state === 'order' && letGo('cancel', 'Cancel order')}
          {offer && !pays && (
            <button type="button" className="button-primary" aria-busy={acts.busy === ask.id || undefined} onClick={() => acts.order(ask)}>
              <Icon name="check-mark" size={24} />
              Order
            </button>
          )}
          {pay}
        </div>
      }
      onClose={onClose}
    />
  );
}
