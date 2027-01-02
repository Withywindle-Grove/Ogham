// The hidden service lines of a place that is a shop alone, under the GM's table (#2260; #2264, Hidden lines). One that names
// an item has an eye, the same as its row's on the place's page (`useBookRowEyes`); one with none is the GM's alone.
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { EVERYONE } from '../modules/expedition/bookRowShows.ts';
import type { Denomination } from '../modules/inventory/coinWords.ts';
import type { GmServiceRow } from '../modules/requests/townServices.ts';
import type { Coins } from '../modules/requests/townShops.ts';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { EyeToggle } from '../ui/parts.tsx';
import { useBookRowEyes, type BookRowEyesAt } from './bookRowEyes.tsx';
import type { Explain } from './eyeTaps.tsx';
import { GM_SHOP_WORDS } from './gmShopRows.ts';
import { askShown } from './serviceWords.ts';

export function GmShopServices({ db, user, campaignId, rows, coins, priceOf, placeId, make, book, explain, offline }: {
  db: Db;
  user: CurrentUser;
  campaignId: string;
  rows: readonly GmServiceRow[];
  coins: readonly Denomination[];
  priceOf: (price: Coins) => string;
  /** The place in the campaign, and what makes it with the first open eye. */
  placeId: string | null;
  make: NonNullable<BookRowEyesAt['make']>;
  /** The place's entry in its pack. */
  book: { packId: string; entryId: string };
  explain: Explain;
  /** Says why a tap changes nothing offline. */
  offline: () => boolean;
}) {
  const { eyes, failed, retry } = useBookRowEyes({ db, user, campaignId, at: rows.some((row) => row.eye) ? { placeId, make, group: EVERYONE } : null, book, explain });
  return (
    <section aria-label={GM_SHOP_WORDS.hiddenServices}>
      <h3 className="label">{GM_SHOP_WORDS.hiddenServices}</h3>
      <ul className="gm-shop__services">
        {rows.map((row) => {
          const price = row.price ? priceOf(row.price) : askShown(coins, row.ask) || GM_SHOP_WORDS.ask;
          return (
            <li key={row.ref}>
              <span className="gm-shop__service">
                <strong>{row.name}</strong>
                <span className="gm-shop__quiet">{[`${price}${row.per ? ` ${row.per}` : ''}`, row.note].filter(Boolean).join('. ')}</span>
              </span>
              {row.eye && eyes && (
                <span className={eyes.glowClass('gm-shop__eye', row.ref, null)}>
                  <EyeToggle label={`Show players: ${row.name}`} shown={eyes.shown(row.ref, null)} onChange={() => !offline() && eyes.onToggle(row.ref, null)} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {failed && (
        <div className="town-shop__failed">
          <ErrorLine>Couldn’t read what the players see.</ErrorLine>
          <button type="button" className="button-secondary" onClick={retry}>
            Try again
          </button>
        </div>
      )}
    </section>
  );
}
