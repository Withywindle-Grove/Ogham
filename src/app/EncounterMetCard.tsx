// The encounter loop's parts of a waiting card (EN4, EN5): Start encounter or the results line with Again, and the card
// made at a place (page 65, 65-2 and 65-7 C, approved 2026-12-05). Split from EncounterWaiting.tsx, which draws them.
import type { MetCard } from '../modules/expedition/encounterPlay.ts';
import { StackedButton, StackedGroup } from '../ui/parts.tsx';
import { BookDetailRow, countedName, type BookDetail } from './BookDetail.tsx';
import type { EncounterCardLoop } from './EncounterWaiting.tsx';

/** Start encounter (the wide stacked button, the accent while no answer stands), or the results line with Again (EN4). */
export function CardLoop({ loop, accent }: { loop: EncounterCardLoop; accent: boolean }) {
  return loop.results === null ? (
    <StackedButton icon="hunting-horn" label="Start encounter" wide variant={accent ? 'primary' : 'secondary'} aria-haspopup="dialog" onClick={loop.onStart} />
  ) : (
    <div className="waiting-encounter__picked">
      <p className="waiting-encounter__results">{loop.results}</p>
      <button type="button" className="button-secondary button-secondary--small" aria-haspopup="dialog" aria-label={`Again: ${loop.results}`} onClick={loop.onAgain}>
        Again
      </button>
    </div>
  );
}

/** What a card made at a place is called in "Waiting for you" and what Message… starts from: who they meet, by name and count. */
export const metWords = (details: readonly BookDetail[]): string => details.map((d) => countedName(d.name, d.count)).join(', ');

/**
 * The card made at a place (EN5; page 65, 65-2 and 65-7 C, approved 2026-12-05): the built card with "At <the place>."
 * under its heading, each piece met as its Detail row, and no table line, no Change… and no Roll… (no table is behind
 * it). No Reveal… either, as both frames draw it: there is no check whose words could be revealed. Start encounter, the
 * results line, Message… and Done as on a hit's card.
 */
export function MetEncounterCard({ card, details, accent, loop, onMessage, onDone }: { card: MetCard; details: BookDetail[]; accent: boolean; loop: EncounterCardLoop | null; onMessage?: (words: string) => void; onDone: () => void }) {
  const starting = loop !== null && loop.results === null;
  const words = metWords(details);
  return (
    <section className="scene-card waiting-encounter" aria-label={`An encounter${card.placeName ? ` at ${card.placeName}` : ''}`}>
      <h3 className="waiting-encounter__title">An encounter</h3>
      {card.placeName && <p className="scene-card__note">{`At ${card.placeName}.`}</p>}
      {details.length > 0 && (
        <ul className="book-detail__list" aria-label="Stat blocks">
          {details.map((d, i) => (
            <li key={i}>
              <BookDetailRow detail={d} />
            </li>
          ))}
        </ul>
      )}
      {loop && <CardLoop loop={loop} accent={accent} />}
      <StackedGroup>
        {onMessage && <StackedButton icon="messages" label="Message…" aria-haspopup="dialog" onClick={() => onMessage(words)} />}
        <StackedButton icon="check-mark" label="Done" variant={accent && !starting ? 'primary' : 'secondary'} onClick={onDone} />
      </StackedGroup>
    </section>
  );
}
