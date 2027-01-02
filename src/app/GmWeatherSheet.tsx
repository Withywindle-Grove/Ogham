// The GM's Weather sheet (#1677, SB6; page 97, frames 97-G8, 97-G9, 97-G10 and 97-H7; st-3). Opened by the Weather tile,
// the Weather fact and "Weather: to roll" in Waiting for you. It draws no title: the tile already said the weather's name
// (the headers rule, #1745), so its first line stands on the ✕'s row and "Weather" is its spoken name alone.
//   * The weather is in: each effect in plain words, how long it lasts, what was rolled, and **Change weather**, which
//     turns the sheet to the table. A change is logged as a correction.
//   * A roll is due, while the day has no weather: the table at once, "Roll 1d6". A tap enters the
//     row's roll (`rowRoll`, through `enterWeather`).
//   * The table is the shared Tapped table (`BookTapTable`, its Effect column) in the book's type. Several tables (the
//     season not known yet) are picked first.
//   * A pack with special seasons (#2432) has one joined row over the table, Calendar or a season: the pick stays until the
//     GM picks another, and the table under it is the season's. The open book beside it has the pack's words on each.
import { useState, type ReactNode } from 'react';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import { rollWords } from '../modules/characters/kindredTables.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { currentRollFor, entryForRow, weatherTableRows, withItsTable, withStop } from '../modules/expedition/weatherSheet.ts';
import type { SpecialSeason } from '../modules/expedition/modes.ts';
import { BookTapTable, BookType } from '../ui/creation.tsx';
import { plainLinks } from '../modules/library/linkMarks.ts';
import { DieGlyph, RollRow, dieOf } from '../ui/dice.tsx';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { InfoWords } from '../ui/InfoWords.tsx';
import { ButtonRow, StackedButton } from '../ui/parts.tsx';
import { RuleBookButton } from '../ui/RuleBookButton.tsx';
import { usePartRefusal } from './refusal.tsx';
import { useWeatherActions, type WeatherView } from './WeatherCard.tsx';

/** Words behind the GM's weather ⓘ (#1133 C-49, C-50; Francis's pick of 19 Dec 2026). */
export const WEATHER_SHEET_WORDS = {
  playersRoll: 'The players roll it; you can enter it instead.',
  noSeason: 'No season yet: say which season it is, or pick the weather table for today.',
} as const;

type LiveView = Extract<WeatherView, { campaignId: string }>;

/**
 * What was rolled and by whom, in one quiet line (97-G8: "Rolled at the start of the day: 4."). A player's roll keeps the
 * player's name; "Entered by" stays where the players roll it and the GM typed it in (T6, the lead 2026-11-15); a change
 * since says who made it, as the roll shown is theirs.
 */
export function rollLine(view: Pick<LiveView, 'enteredBy' | 'enteredByGm' | 'changedBy' | 'rolledBy' | 'weather' | 'now'>): string {
  if (!view.weather) return '';
  const who = view.changedBy
    ? `Changed by ${view.changedBy}`
    : !view.enteredBy || (view.enteredByGm && view.rolledBy === 'gm')
      ? `Rolled${view.now.daily ? ' at the start of the day' : ''}`
      : `${view.enteredByGm ? 'Entered' : 'Rolled'} by ${view.enteredBy}`;
  return `${who}: ${view.weather.roll}.`;
}

/** The row's first option, the season of the calendar; no pack's id is empty. */
const CALENDAR = '';

/** The row of seasons with the open book beside it (#2432; the approved sheet of 28 Dec 2026). */
function SeasonRow({ special, onPick }: { special: NonNullable<LiveView['special']>; onPick: (id: string | null) => void }) {
  const [reading, setReading] = useState(false);
  const on = special.on ?? CALENDAR;
  const told = special.seasons.filter((s) => s.start || s.lasts || s.effects);
  return (
    <div className="weather-sheet__seasons">
      <ButtonRow label="Season" options={[{ value: CALENDAR, label: 'Calendar' }, ...special.seasons.map((s) => ({ value: s.id, label: s.name }))]} value={on} onChange={(id) => id !== on && onPick(id || null)} />
      {told.length > 0 && <RuleBookButton label="Special seasons" onOpen={() => setReading(true)} />}
      {reading && (
        // A pop-up opened from inside a sheet keeps its own form.
        <SheetScope.Provider value={false}>
          <Dialog label="Special seasons" onClose={() => setReading(false)} reading>
            {told.map((season) => (
              <SeasonRule key={season.id} season={season} />
            ))}
          </Dialog>
        </SheetScope.Provider>
      )}
    </div>
  );
}

/** One special season in the pack's words: when it starts, how long it lasts, what it does. What the pack lacks is left out, a season with none of them too. */
function SeasonRule({ season }: { season: SpecialSeason }) {
  const said = [
    ['Starts', season.start],
    ['Lasts', season.lasts],
    ['Effect', season.effects],
  ].flatMap(([label, words]) => (words ? [{ label: label!, words }] : []));
  return (
    <section className="weather-sheet__season-rule">
      <h3 className="rule-text__heading">{season.name}</h3>
      {said.map(({ label, words }) => (
        <p key={label} className="book-line">
          <span className="book-label">{withStop(label)}</span> {withStop(plainLinks(words))}
        </p>
      ))}
    </section>
  );
}

export function GmWeatherSheet({
  db,
  user,
  view,
  tables,
  onChanged,
  onClose,
  onWhichSeason,
  preview = false,
}: {
  db: Db;
  user: CurrentUser;
  view: WeatherView;
  /** The GM's readable tables, by id. */
  tables?: ReadonlyMap<string, ReadTable>;
  onChanged: () => void;
  onClose: () => void;
  /** "Which season?" while the season isn't known. */
  onWhichSeason?: () => void;
  /** Drawn in place, for the component gallery. */
  preview?: boolean;
}) {
  const { enter, correct, putSeason } = useWeatherActions(db, user, onChanged);
  // A row tapped that can't be entered: the pop-up from that row (92-8; #1342).
  const refusal = usePartRefusal();
  const [picked, setPicked] = useState<string | null>(null);
  const [changing, setChanging] = useState(false);
  const live = 'campaignId' in view ? view : null;
  // The weather that stands: a change replaces it.
  const standing = live?.kind === 'in' && live.weather ? withItsTable(live.weather, [live.now.tableId, ...live.now.tableChoices], tables) : null;

  // A pick changes the row and the table under it together, once it is saved; a table picked for the other season goes.
  const seasons = live?.special && (
    <SeasonRow
      special={live.special}
      onPick={(id) => {
        setPicked(null);
        void putSeason(live.campaignId, id);
      }}
    />
  );

  const { first, rest } = ((): { first: ReactNode; rest: ReactNode } => {
    if (view.kind === 'loading') return { first: <p className="weather__quiet">Loading today's weather…</p>, rest: null };
    if (view.kind === 'error') {
      return {
        first: (
          <p className="form-error" role="alert">
            Couldn't load today's weather. Check your connection.
          </p>
        ),
        rest: null,
      };
    }
    if (!live) return { first: <p className="weather__quiet">No weather to roll now.</p>, rest: null };
    if (live.kind === 'unset') return { first: <p className="weather__quiet">Weather is due, but the setting rules name no weather table for it.</p>, rest: seasons };
    if (standing && !changing) return today(live);
    return roll(live);
  })();

  /** The weather that is in: its rule, how long it lasts, the roll, and Change weather. */
  function today(at: LiveView) {
    const effects = at.parts.map((part) => (
      <p key={part.label} className="book-line">
        <span className="book-label">{withStop(part.label)}</span> {part.words.map(withStop).join(' ')}
      </p>
    ));
    const table = standing ? tables?.get(standing.tableId) : undefined;
    const die = table?.die ? dieOf(table.die) : null;
    return {
      first: effects[0] ?? <p className="book-line">No effect.</p>,
      rest: (
        <>
          <div className="weather-sheet__now">
            {effects.slice(1)}
            <p className="book-line">Lasts until the next weather roll.</p>
            <p className="weather__quiet">{rollLine(at)}</p>
          </div>
          <div className="dialog__actions">
            <button type="button" className="button-primary" onClick={() => setChanging(true)}>
              <DieGlyph die={die ?? 6} size={20} />
              Change weather
            </button>
          </div>
        </>
      ),
    };
  }

  /** The roll, entered by a tap on the table's row (st-3). */
  function roll(at: LiveView) {
    // Where the GM picks the season, the table is the season's, not the one that stands was rolled on.
    const ids = [...new Set([at.special || standing?.tableId === '-' ? null : standing?.tableId, at.now.tableId, ...at.now.tableChoices].filter((id): id is string => !!id))];
    const readable = ids.flatMap((id) => tables?.get(id) ?? []);
    const missing = ids.filter((id) => !tables?.has(id));
    const table = readable.find((t) => t.id === picked) ?? readable[0];
    // What to do with no season opens from the ⓘ beside Which season? (#1133 C-50); beside the roll where a calendar
    // names no seasons, as who rolls does (C-49).
    const noSeason = at.kind === 'waiting' && <InfoWords title="No season yet" words={WEATHER_SHEET_WORDS.noSeason} />;
    const season = at.kind === 'waiting' && onWhichSeason && (
      <div className="top-sheet__actions weather-sheet__season">
        <StackedButton icon="calendar" label="Which season?" onClick={onWhichSeason} />
        {noSeason}
      </div>
    );
    const line = !table ? (
      <p className="weather__quiet">{`The weather table (${missing.join(', ') || 'none'}) isn't in your setting rules. Read it from your book.`}</p>
    ) : (
      <div className="weather-sheet__roll">
        <RollRow die={table.die ? dieOf(table.die) : null}>{rollWords({ die: table.die ?? '' })}</RollRow>
        {at.kind === 'due' && at.rolledBy === 'players' && <InfoWords title="Today's roll" words={WEATHER_SHEET_WORDS.playersRoll} />}
        {!season && noSeason}
      </div>
    );
    const rows = table ? weatherTableRows(table, currentRollFor(standing, table.id), at.now.tags) : [];
    const effects = rows.some((row) => row.effects);
    const foot = changing ? 'Logged as a correction.' : at.now.daily ? 'Rolled at the start of each day.' : '';
    return {
      first: season || line,
      rest: (
        <div className="weather-sheet__entry">
          {season && line}
          {seasons}
          {table && (
            <>
              {readable.length > 1 && <ButtonRow label="Which table" options={readable.map((t) => ({ value: t.id, label: t.name }))} value={table.id} onChange={setPicked} />}
              <BookType>
                <BookTapTable
                  die={table.die ?? ''}
                  column="Weather"
                  effect={effects ? 'Effect' : undefined}
                  label={table.name}
                  rows={rows.map((row, index) => ({
                    key: String(index),
                    range: row.label,
                    name: row.words,
                    line: effects ? row.effects || 'None' : undefined,
                    picked: row.current,
                    onPick: () => void pick(at, table, index, row.current),
                  }))}
                />
              </BookType>
              {foot && <p className="weather__quiet">{foot}</p>}
            </>
          )}
        </div>
      ),
    };
  }

  async function pick(at: LiveView, table: ReadTable, index: number, current: boolean) {
    if (current) return refusal.refuse("That's today's weather already.");
    const entry = entryForRow({ campaignId: at.campaignId, expeditionId: at.expeditionId, period: at.now.period, startsAt: at.now.startsAt, tableId: table.id, rolledBy: at.rolledBy }, table, index);
    if (!entry) return refusal.refuse('No roll lands on this row as the table is written. Tap the row your roll falls in.');
    const done = standing ? await correct(at, entry.tableId, entry.roll) : await enter(at, entry.tableId, entry.roll);
    if (done) onClose();
  }

  return (
    <SheetScope.Provider value>
      <Dialog label="Weather" firstRow={first} onClose={onClose} preview={preview}>
        <div className="top-sheet weather-sheet" onClickCapture={refusal.heard}>
          {refusal.sheet}
          {rest}
        </div>
      </Dialog>
    </SheetScope.Provider>
  );
}
