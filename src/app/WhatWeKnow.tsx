// What we know (M5b step 3, build order 4; ruled 2026-10-30, S4-4; docs/06 Components "What we know panel"): a card
// on the players' Scene that pops out into a panel with the places the GM has shown them: this expedition's open
// (each with the pieces shown, in the order shown), earlier expeditions' in one fold, closed by default (ruled
// 2026-11-03, until M8b's location browser), and the maps and handouts revealed to them (the campaign's assets they
// may see). Nothing the GM hasn't shown is read: public.known_places_campaign and public.shown_images
// decide. Empty: "Nothing shared yet." Handouts proper come with M8b.
import { useEffect, useState } from 'react';
import type { Db } from '../core/supabase.ts';
import { leadWords } from '../modules/expedition/placeFacts.ts';
import { loadRevealedImages, loadShownPlaces, type RevealedImage, type ShownPlace, type ShownPlaces } from '../modules/expedition/placePlay.ts';
import { Dialog } from '../ui/Dialog.tsx';
import { InfoButton, OpenCard } from '../ui/parts.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { usePlayersScene } from './useCampaignStore.ts';
import { REVEAL_GLOW, useRevealGlow, withRevealGlow } from './revealGlow.ts';
import './WhatWeKnow.css';

/** The empty sheet's words (#1133 R4-60, Francis 2026-12-19): the fact on the face, what gathers here behind the ⓘ. */
export const KNOWN_WORDS = {
  nothing: 'Nothing shared yet.',
  gathers: 'Places and maps the GM shows you gather here.',
} as const;

/** The card's line: "2 places · 1 map or handout · 3 earlier", or "Nothing shared yet". Pure. */
export function knownSummary(places: number, images: number, earlier = 0): string {
  if (places === 0 && images === 0 && earlier === 0) return 'Nothing shared yet';
  const parts: string[] = [];
  if (places > 0) parts.push(`${places} ${places === 1 ? 'place' : 'places'}`);
  if (images > 0) parts.push(`${images} ${images === 1 ? 'map or handout' : 'maps and handouts'}`);
  if (earlier > 0) parts.push(`${earlier} earlier`);
  return parts.join(', ');
}

/** The fold's line: "Earlier expeditions · 3 places". Pure. */
export const earlierSummary = (n: number) => `Earlier expeditions: ${n} ${n === 1 ? 'place' : 'places'}`;

/** The ids the reveal glow (ST5) follows in What we know: each place, each piece shown, each map or handout. Pure. */
export function knownIds(known: { places: ShownPlaces; images: readonly RevealedImage[] }): string[] {
  const places = [...known.places.current, ...known.places.earlier];
  return [...places.flatMap((p) => [`place:${p.placeId}`, ...p.pieces.map((piece) => `piece:${piece.id}`)]), ...known.images.map((i) => `image:${i.id}`)];
}

function PlaceList({ places, glowing }: { places: readonly ShownPlace[]; glowing: ReadonlySet<string> }) {
  return (
    <>
      {places.map((place) => (
        <article key={place.placeId} className={withRevealGlow('known__place', glowing.has(`place:${place.placeId}`))}>
          <h4 className="known__place-name">{place.name}</h4>
          {place.pieces.map((piece) => (
            // A new place glows whole; a piece newly shown at a place already known glows alone (ST5).
            <p key={piece.id} className={withRevealGlow('known__text', glowing.has(`piece:${piece.id}`) && !glowing.has(`place:${place.placeId}`))}>
              {/* An aspect's lead-in (pf-3), bold before the text, as on the Scene. */}
              {piece.lead && <strong>{`${leadWords(piece.lead)} `}</strong>}
              {piece.text}
            </p>
          ))}
        </article>
      ))}
    </>
  );
}

/**
 * `asPlayer`: the GM's view as the player (C15f): the places shown to that player's groups. `storeUser`: the signed-in
 * player reading their own Scene (perf P3c, #733), whose places come from the campaign store; the revealed maps and
 * handouts (pictures, outside the store, ⚑ 14) are read again with each answer of the store. Null: own reads.
 */
export function WhatWeKnow({ db, campaignId, asPlayer, storeUser = null }: { db: Db; campaignId: string; asPlayer?: string; storeUser?: string | null }) {
  const logVersion = useLogVersion();
  const [known, setKnown] = useState<{ places: ShownPlaces; images: RevealedImage[] } | null>(null);
  const [open, setOpen] = useState(false);
  const [about, setAbout] = useState(false);
  const onStore = storeUser !== null;
  const stored = usePlayersScene(db, storeUser, campaignId).value?.shown;
  const readKey = onStore ? 0 : logVersion;

  useEffect(() => {
    if (onStore && !stored) return;
    let current = true;
    void Promise.all([stored ?? loadShownPlaces(db, campaignId, asPlayer), loadRevealedImages(db, campaignId, asPlayer)]).then(([places, images]) => current && setKnown({ places: places ?? { current: [], earlier: [] }, images }));
    return () => {
      current = false;
    };
  }, [db, campaignId, readKey, asPlayer, onStore, stored]);

  // ST5 (spd-4): a place, piece, map or handout shown after the first read glows where it lands: the card, and in the
  // panel if it is open. Never in the GM's view as a player (the hook answers nothing inside his view).
  const glowing = useRevealGlow(known ? knownIds(known) : null, `${campaignId}:${asPlayer ?? ''}`);
  const summary = known ? knownSummary(known.places.current.length, known.images.length, known.places.earlier.length) : 'Opening…';
  const nothing = known !== null && known.places.current.length === 0 && known.places.earlier.length === 0 && known.images.length === 0;
  // What the panel begins with: this expedition's places, else the maps and handouts where no earlier places stand over them.
  const begins = !known ? null : known.places.current.length > 0 ? 'Places' : known.places.earlier.length === 0 && known.images.length > 0 ? 'Maps and handouts' : null;
  const first = begins ? <h3 className="known__heading">{begins}</h3> : nothing ? <p className="auth__meta">{KNOWN_WORDS.nothing}</p> : known ? null : <p className="auth__meta">{summary}</p>;
  return (
    <>
      <OpenCard title="What we know" summary={summary} label={`What we know: ${summary}`} onOpen={() => setOpen(true)} className={glowing.size > 0 ? REVEAL_GLOW : undefined} />
      {open && (
        // No title (#1745; Francis, 2026-12-24): it begins with its first line or its first heading, on the ✕'s row.
        // #1133 R4-60 (Francis, 2026-12-19): what gathers here is behind an ⓘ on that row, while nothing is shared.
        <Dialog label="What we know" firstRow={first} onClose={() => setOpen(false)} headAction={nothing ? <InfoButton label="What we know" onOpen={() => setAbout(true)} /> : undefined}>
          {about && (
            <Dialog label="What we know" onClose={() => setAbout(false)}>
              <p className="reading">{KNOWN_WORDS.gathers}</p>
            </Dialog>
          )}
          {known && known.places.current.length > 0 && (
            <section className="known__section" aria-label="Places">
              <PlaceList places={known.places.current} glowing={glowing} />
            </section>
          )}
          {known && known.places.earlier.length > 0 && (
            <details className="known__fold">
              <summary className="known__fold-summary">{earlierSummary(known.places.earlier.length)}</summary>
              <section className="known__section" aria-label="Earlier expeditions">
                <PlaceList places={known.places.earlier} glowing={glowing} />
              </section>
            </details>
          )}
          {known && known.images.length > 0 && (
            <section className="known__section" aria-label="Maps and handouts">
              {begins !== 'Maps and handouts' && <h3 className="known__heading">Maps and handouts</h3>}
              {known.images.map((image) => (
                <figure key={image.id} className={withRevealGlow('known__image', glowing.has(`image:${image.id}`))}>
                  {image.url ? <img src={image.url} alt={image.name} /> : <p className="auth__meta">The picture couldn't be opened.</p>}
                  <figcaption className="known__text">{image.name}</figcaption>
                </figure>
              ))}
            </section>
          )}
        </Dialog>
      )}
    </>
  );
}
