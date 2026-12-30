// A counter in a town: the frame of a shop's and of a merchant's services' pop-up, and its table (#2259, #2264; pictures
// M77, M138 and sw-2259). Words in, taps out: each pop-up brings its own rows, words and reads.
//   * `TownCounter`: the title; at the left an icon and who is here (a place of the town; a common shop has neither); the
//     words, what is for sale, the purse; Leave first at the foot. ✕ leaves too.
//   * `CounterTable`: the red band, then a row for each thing: its name opens the details, words beside it, a count, a
//     button. On a phone the count and the button take the line under the name.
// The GM's variant (#2260, M50): an eye beside ✕ (`eye`), who has the place (`keeper`), no foot (`onLeave` is ✕'s alone,
// `noFoot`), a third head over the buttons, and a row that opens nothing.
// Sell's variant (#2263, M49; `selling`): no band, as its pop-up has the title; the count stands before the sum.
// On a phone that table (`counter-table--gm`) has the name on a line of its own, what stands beside it and the button under it.
import { Fragment, type ReactNode } from 'react';
import { BookTable } from './BookTable.tsx';
import { BookTypeScope, Dialog, SheetScope } from './Dialog.tsx';
import { Icon } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import { TextLink } from './LinkInText.tsx';
import './TownCounter.css';

export function TownCounter({ title, place, words, children, under, purse, acts, eye, noFoot = false, onLeave, over }: {
  title: string;
  /** The place in the town: its icon, and who else is here ('' for nobody). Null for a common shop. */
  place: { icon: SetIconName; here: string; /** Who has it, by name (the GM's). */ keeper?: string } | null;
  /** The words over the table: the place's shown rows, or the town's rule. */
  words?: ReactNode;
  children: ReactNode;
  /** A button under the table, at the left; the purse then stands at the right of it (services, #2680). */
  under?: ReactNode;
  /** The reader's coins in words; null until they are read. */
  purse: string | null;
  /** More buttons at the foot, after Leave. */
  acts?: ReactNode;
  /** The GM's: the eye of the place, beside ✕. */
  eye?: ReactNode;
  /** The GM's: nobody leaves a counter where nobody stands, so ✕ alone closes it. */
  noFoot?: boolean;
  onLeave: () => void;
  /** The pop-ups that open over this one. */
  over?: ReactNode;
}) {
  const purseLine = purse !== null && <p className="town-counter__purse">Purse: {purse}</p>;
  return (
    <BookTypeScope.Provider value>
      {/* On a phone it comes up from the foot; what opens over it keeps its own form. */}
      <SheetScope.Provider value>
        <Dialog label={title} headAction={eye} onClose={onLeave}>
          <div className={`town-counter${place ? ' town-counter--place' : ''}`}>
            {place && (
              <div className="town-counter__aside">
                <div className="town-counter__picture">
                  <Icon name={place.icon} size={96} />
                </div>
                {place.keeper && <p className="town-counter__keeper">{place.keeper}</p>}
                {place.here && <p className="town-counter__here">{place.here}</p>}
              </div>
            )}
            <div className="town-counter__main">
              {words}
              {children}
              {under ? (
                <div className="town-counter__under">
                  {under}
                  {purseLine}
                </div>
              ) : (
                purseLine
              )}
            </div>
          </div>
          {!noFoot && (
            <div className="dialog__actions" data-toast-clear="">
              <button type="button" className="button-secondary" onClick={onLeave}>
                <Icon name="exit-door" size={24} />
                Leave
              </button>
              {acts}
            </div>
          )}
          <SheetScope.Provider value={false}>{over}</SheetScope.Provider>
        </Dialog>
      </SheetScope.Provider>
    </BookTypeScope.Provider>
  );
}

export interface CounterRow {
  key: string;
  name: string;
  /** Small quiet words under the name: a service's unit. */
  under?: string;
  /** Left out: the name opens nothing. */
  onOpen?: () => void;
  /** Beside the name: `CounterWords`, say. */
  beside: ReactNode;
  count?: ReactNode;
  /** `PriceButton` with `wide`, so that all of the table's have one width. */
  act?: ReactNode;
}

/** `head`: the words over the names and over what stands beside them, and (the GM's) over the buttons. `selling`: Sell's variant. */
export function CounterTable({ title, head, rows, selling = false }: { title: string; head: readonly [string, string, string?]; rows: readonly CounterRow[]; selling?: boolean }) {
  const [names, beside, acts = ''] = head;
  return (
    <BookTable
      title={title}
      bar={!selling}
      head={selling ? [names, '', beside, acts] : [names, beside, '', acts]}
      stack={selling ? ['', 'counter-table__count', 'counter-table__sum', 'counter-table__act'] : ['', '', 'counter-table__count', 'counter-table__act']}
      wordsColumn={selling ? [0, 2] : [0, 1]}
      className={`counter-table${acts ? ' counter-table--gm' : ''}${selling ? ' counter-table--sell' : ''}`}
      rows={rows.map((row) => [
        <Fragment key={row.key}>
          {row.onOpen ? (
            <TextLink className="counter-table__name" label={row.name} popup onOpen={row.onOpen}>
              {row.name}
            </TextLink>
          ) : (
            <span className="counter-table__name">{row.name}</span>
          )}
          {row.under && <span className="counter-table__under">{row.under}</span>}
        </Fragment>,
        ...(selling ? [row.count || null, row.beside] : [row.beside, row.count ?? null]),
        row.act ?? null,
      ])}
    />
  );
}

/** Quiet words, and under them a price that no button shows. */
export function CounterWords({ words, price = '' }: { words: string; price?: string }) {
  return (
    <span className="counter-words">
      {words && <span className="counter-words__quiet">{words}</span>}
      {price && <span className="counter-words__price">{price}</span>}
    </span>
  );
}
