// The encounter loop's parts of a waiting card (EN4, EN5): Start encounter or the results with Again, and the card made
// at a place (page 65, 65-2 and 65-7 C, approved 2026-12-05). EncounterWaiting.tsx draws them. The results stand one
// a line and Again on the buttons' row (ES3: es-2; page 78, 78-4, 78-5 C and D, 78-P4, approved 2026-12-09).
import type { MetCard } from '../modules/expedition/encounterPlay.ts';
import { Icon } from '../ui/icons.tsx';
import { StackedButton, StackedGroup } from '../ui/parts.tsx';
import { BookDetailRow, countedName, type BookDetail } from './BookDetail.tsx';
import type { EncounterCardLoop } from './EncounterWaiting.tsx';
import './EncounterCard.css';

/**
 * Start encounter (the wide stacked button, the accent while no answer stands), or the results (es-2; 78-4): one a
 * line, the step's plain name at the left and its result at the right, a long result wrapping under its own column
 * (78-5 C). Again is not here: it stands on the buttons' row (`AgainButton`).
 */
export function CardLoop({ loop, accent }: { loop: EncounterCardLoop; accent: boolean }) {
  return loop.results === null ? (
    <StackedButton icon="hunting-horn" label="Start encounter" wide variant={accent ? 'primary' : 'secondary'} aria-haspopup="dialog" onClick={loop.onStart} />
  ) : (
    <dl className="waiting-encounter__results">
      {loop.results.map((r) => (
        <div key={r.step} className="waiting-encounter__result">
          <dt>{r.step}</dt>
          <dd>{r.words}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Again on the card's buttons' row, before Done (es-2, F-012; 78-4): the next run, as before; no mark (enc-17), so the
 * small secondary as built, taking the row's height and its share. Its spoken name carries the results it runs again
 * ("Again: Lurkers surprised, 40 feet, Party first, Neutral"), so two cards' Agains are told apart.
 */
export function AgainButton({ loop }: { loop: EncounterCardLoop }) {
  const results = (loop.results ?? []).map((r) => r.words).join(', ');
  return (
    <button
      type="button"
      className="button-secondary button-secondary--small waiting-encounter__again"
      aria-haspopup="dialog"
      aria-label={results ? `Again: ${results}` : 'Again'}
      onClick={loop.onAgain}
    >
      Again
    </button>
  );
}

/**
 * Done on an encounter card's buttons' row (78-4, 78-P4; sitting C fix 2): a plain button, its tick beside the word,
 * not the stacked button, the row's height as Again's beside it; the accent once an answer stands (`primary`).
 */
export function EncounterDoneButton({ primary, onDone }: { primary: boolean; onDone: () => void }) {
  return (
    <button type="button" className={`${primary ? 'button-primary' : 'button-secondary'} waiting-encounter__done`} onClick={onDone}>
      <Icon name="check-mark" size={20} />
      <span>Done</span>
    </button>
  );
}

/** What a card made at a place is called in "Waiting for you": who they meet, by name and count. */
export const metWords = (details: readonly BookDetail[]): string => details.map((d) => countedName(d.name, d.count)).join(', ');

/**
 * The card made at a place (EN5; page 65, 65-2 and 65-7 C, approved 2026-12-05): the built card with "At <the place>."
 * under its heading, each piece met as its Detail row, and no table line, no Change… and no Roll… (no table is behind
 * it). No Reveal… either, as both frames draw it: there is no check whose words could be revealed. Start encounter or
 * the results as on a hit's card; then Again (once an answer stands) and Done (es-2: no Message…).
 */
export function MetEncounterCard({ card, details, accent, loop, onDone }: { card: MetCard; details: BookDetail[]; accent: boolean; loop: EncounterCardLoop | null; onDone: () => void }) {
  const starting = loop !== null && loop.results === null;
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
        {loop?.results && <AgainButton loop={loop} />}
        <EncounterDoneButton primary={accent && !starting} onDone={onDone} />
      </StackedGroup>
    </section>
  );
}
