// The encounter loop's parts of a waiting card (EN4, EN5): Start encounter or the results with Again, and the card made
// at a place (page 65, 65-2 and 65-7 C, approved 2026-12-05). EncounterWaiting.tsx draws them. The results stand one
// a line and Again on the buttons' row (ES3: es-2; page 78, 78-4, 78-5 C and D, 78-P4, approved 2026-12-09). The row's
// three tiers (F-059; page 92, 92-12 and 92-12b, approved 2026-12-18): `EncounterButtons`.
import type { MetCard } from '../modules/expedition/encounterPlay.ts';
import { Icon } from '../ui/icons.tsx';
import { ButtonGroup } from '../ui/ButtonGroup.tsx';
import { useInPopUp } from './inPopUp.ts';
import { BookDetailRow, countedName, type BookDetail } from './BookDetail.tsx';
import type { EncounterCardLoop } from './EncounterWaiting.tsx';
import './EncounterCard.css';

/**
 * The results (es-2; 78-4): one a line, the step's plain name at the left and its result at the right, a long result
 * wrapping under its own column (78-5 C); nothing while no answer stands. Start encounter and Again are not here: they
 * stand on the buttons' row (`EncounterButtons`; F-059's tiers, 92-12 and 92-12b).
 */
export function CardLoop({ loop }: { loop: EncounterCardLoop }) {
  return loop.results === null ? null : (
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
 * Start encounter on the buttons' row, before Done (F-059's tiers, 92-12b): the accent, its hunting horn beside the
 * word, the row's height and its share (the wide stacked button on a row of its own until 18 Dec 2026).
 */
export function StartEncounterButton({ loop }: { loop: EncounterCardLoop }) {
  return (
    <button type="button" className="button-primary waiting-encounter__start" aria-haspopup="dialog" onClick={loop.onStart}>
      <Icon name="hunting-horn" size={20} />
      <span>Start encounter</span>
    </button>
  );
}

/**
 * An encounter card's buttons' row (F-059's tiers; 92-12, 92-12b; Francis's picture comment, 18 Dec 2026): one row of
 * equal widths (a button group, which stands as a list where a word doesn't fit). Before a run, Start encounter (the
 * accent) and Done (secondary); after one, Again (secondary) and Done (the accent); with no run to start, Done alone,
 * the accent on the place page's tile, secondary in a pop-up (review of c6ad5cef, P3).
 */
export function EncounterButtons({ loop, onDone }: { loop: EncounterCardLoop | null; onDone: () => void }) {
  const starting = loop !== null && loop.results === null;
  // In a pop-up, only F-059's two tiers give an accent (review of c6ad5cef, P3; 92-5, 92-P2 draw none): Done alone,
  // with no run to start, is secondary there. On the place page's tile it stays the accent (Francis's ruling).
  const inPopUp = useInPopUp();
  return (
    <ButtonGroup className="waiting-encounter__answers">
      {starting && <StartEncounterButton loop={loop} />}
      {loop?.results && <AgainButton loop={loop} />}
      <EncounterDoneButton primary={inPopUp ? Boolean(loop?.results) : !starting} onDone={onDone} />
    </ButtonGroup>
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
 * it). No reveal eye either, as both frames draw it: there is no check whose words could be revealed. The results as on
 * a hit's card, then the same buttons' row and tiers (`EncounterButtons`; es-2: no Message…).
 */
export function MetEncounterCard({ card, details, loop, onDone }: { card: MetCard; details: BookDetail[]; loop: EncounterCardLoop | null; onDone: () => void }) {
  return (
    <section className="scene-card waiting-encounter" aria-label={`An encounter${card.placeName ? ` at ${card.placeName}` : ''}`}>
      <div className="waiting-encounter__head">
        <h3 className="waiting-encounter__title">An encounter</h3>
      </div>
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
      {loop && <CardLoop loop={loop} />}
      <EncounterButtons loop={loop} onDone={onDone} />
    </section>
  );
}
