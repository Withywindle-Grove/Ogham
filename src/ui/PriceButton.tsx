// The button that pays (twn-44, twn-64, std-18; #2259; pictures M138 and sw-2259): two coins and the price of all that
// the tap takes, in place of "Buy" or "Pay". The price stands nowhere else beside it.
import { Icon } from './icons.tsx';
import './PriceButton.css';

/** The two coins and the price: the button's words, also for a button with a role of its own (a kit's Pick). */
export function PriceWords({ price }: { price: string }) {
  return (
    <span className="price-words">
      <Icon name="two-coins" size={24} />
      {/* A long price breaks between two coins, never between a number and its coin. */}
      <span>{price.replace(/(\d) /g, '$1\u00a0')}</span>
    </span>
  );
}

/**
 * A tap pays. The caller words the price of the whole count (`priceWords`) and answers too little coin: the button is
 * never disabled. While `busy` a tap does nothing, and the button keeps its size.
 * A double tap pays once.
 */
export function PriceButton({ verb = 'Buy', name, count, price, onClick, variant = 'secondary', wide = false, busy = false }: {
  /** What a screen reader hears first: "Buy", or "Pay". */
  verb?: string;
  /** What is paid for. */
  name: string;
  /** How many the price is for; left out where there is no count (a fee, a room). */
  count?: number;
  price: string;
  onClick: () => void;
  /** `primary`: the one main-colour button of its pop-up (an item's details). */
  variant?: 'primary' | 'secondary';
  /** Its cell's whole width, so that all of a list have one. */
  wide?: boolean;
  /** Its request is on its way. */
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      className={`button-${variant} price-button${wide ? ' price-button--wide' : ''}`}
      aria-label={`${verb} ${name}${count === undefined ? '' : ` ×${count}`}, ${price}`}
      aria-busy={busy || undefined}
      // The second tap of a double tap (`detail`) never pays, also where the first one's answer is already in.
      onClick={(event) => {
        if (!busy && event.detail < 2) onClick();
      }}
    >
      <PriceWords price={price} />
    </button>
  );
}
