// What the player's and the GM's pop-up of the ways of living share (#2275; docs/specs/town.md, TWN12; pictures M99 to
// M101): the list with its one head, "A day", and the words and the price of a way.
import type { ReactNode } from 'react';
import type { Db } from '../core/supabase.ts';
import { priceWords, type Denomination } from '../modules/inventory/coinWords.ts';
import type { OpenWay } from '../modules/requests/townLifestyle.ts';
import { LinkedNote, useLinkDetails } from './LinkedNote.tsx';
import './Lifestyle.css';

/** The price of a day, which breaks between two coins, never inside one: coins, "Free" for a price of 0, else what the setting has in its place, a dash for nothing. */
export const dayPrice = (coins: readonly Denomination[], way: Pick<OpenWay, 'price' | 'printed'>): string => (way.price ? priceWords(coins, way.price).replace(/(\d) /g, '$1\u00a0') || 'Free' : way.printed || '–');

/** `off`: no way is in play, so the list is quiet. */
export function WaysList({ off = false, children }: { off?: boolean; children: ReactNode }) {
  return (
    <div className="ways" data-off={off || undefined}>
      <p className="ways__head" aria-hidden="true">
        A day
      </p>
      {children}
    </div>
  );
}

/** A way's name, its price at the right, the book's words, and `under`. */
export function WayWords({ db, campaignId, way, coins, under }: { db: Db; campaignId: string; way: Pick<OpenWay, 'name' | 'note' | 'price' | 'printed'>; coins: readonly Denomination[]; under?: ReactNode }) {
  const links = useLinkDetails(db, campaignId);
  return (
    <>
      <span className="ways__name">{way.name}</span>
      <span className="ways__price">{dayPrice(coins, way)}</span>
      {way.note && (
        <span className="ways__note">
          <LinkedNote text={way.note} home={null} links={links} />
        </span>
      )}
      {under}
    </>
  );
}
