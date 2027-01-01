// The Weather sheet (S10; plan docs/plans/dec-9-the-whole-scene.md, row S10; rulings st-3 and wr-1,
// docs/design/rulings/dec-scene-whole-2026-11-14.md; page 16, frame T6). Two sheets, by who is looking:
//   * The GM's is `GmWeatherSheet` (#1677; page 97, frames 97-G8, 97-G9, 97-G10, 97-H7): today's rule and Change weather,
//     or the weather table while a roll is due.
//   * A player's, here, with no title (#1745): today's weather with each effect in plain words, and who entered it. A player who rolls enters
//     the number and never sees the table (wr-1): this sheet has the die alone (the view's `die`, from `weather_die`),
//     and is never handed the GM's tables (`tables` is the GM's only).
//   * The effects in plain words are the view's lines, read by `weatherTagLines` with the mode's budget name (the
//     reader `weatherEffects` wraps; the view already holds them).
import type { ReactNode } from 'react';
import { isGm, type CurrentUser } from '../core/commands.ts';
import { usePlayerView } from './playerView.ts';
import type { Db } from '../core/supabase.ts';
import type { ReadTable } from '../modules/expedition/tables.ts';
import { weatherEntryWay, withStop } from '../modules/expedition/weatherSheet.ts';
import { Dialog, SheetScope } from '../ui/Dialog.tsx';
import { GmWeatherSheet } from './GmWeatherSheet.tsx';
import { mayEnter, RollForm, useWeatherActions, WeatherRollTitle, type WeatherView } from './WeatherCard.tsx';

type LiveView = Extract<WeatherView, { campaignId: string }>;

/**
 * Who rolled today's weather, in T6's words (the lead, 2026-11-15): "Rolled by the GM." when the GM entered it, "Rolled
 * by Sam." when a player did. One case keeps today's "Entered by Priya.": the players roll it and the GM entered it,
 * where the GM may have typed in a player's roll, so "Rolled by the GM" could be untrue. A change since: "Changed by
 * Priya."
 */
export function rolledWords(view: Pick<LiveView, 'enteredBy' | 'enteredByGm' | 'changedBy' | 'rolledBy'>): string {
  const who = !view.enteredBy ? null : view.enteredByGm ? (view.rolledBy === 'players' ? `Entered by ${view.enteredBy}.` : 'Rolled by the GM.') : `Rolled by ${view.enteredBy}.`;
  return [who, view.changedBy ? `Changed by ${view.changedBy}.` : null].filter(Boolean).join(' ');
}

interface WeatherSheetProps {
  db: Db;
  user: CurrentUser;
  view: WeatherView;
  /** The GM's readable tables, by id. Never handed for a player, whose sheet never asks for one (wr-1). */
  tables?: ReadonlyMap<string, ReadTable>;
  onChanged: () => void;
  onClose: () => void;
  /** The GM's "Which season?" while the season isn't known. */
  onWhichSeason?: () => void;
  /** Drawn in place, for the component gallery. */
  preview?: boolean;
}

export function WeatherSheet({ tables, onWhichSeason, ...rest }: WeatherSheetProps) {
  const live = 'campaignId' in rest.view ? rest.view : null;
  // In the GM's view as the player, the player's way in, as the notice is the player's (the review of #36).
  const inView = usePlayerView() !== null;
  const way = weatherEntryWay(live ? isGm(rest.user, live.campaignId) && !inView : false);
  return way === 'table' ? <GmWeatherSheet {...rest} tables={tables} onWhichSeason={onWhichSeason} /> : <PlayersWeatherSheet {...rest} live={live} />;
}

function PlayersWeatherSheet({ db, user, view, live, onChanged, onClose, preview = false }: Omit<WeatherSheetProps, 'tables' | 'onWhichSeason'> & { live: LiveView | null }) {
  const { enter } = useWeatherActions(db, user, onChanged);

  // No title (#1745): the sheet begins with its first line, beside the ✕.
  const { first, rest = null } = ((): { first: ReactNode; rest?: ReactNode } => {
    if (view.kind === 'loading') return { first: <p className="weather__quiet">Loading today's weather…</p> };
    if (view.kind === 'error') {
      return {
        first: (
          <p className="form-error" role="alert">
            Couldn't load today's weather. Check your connection.
          </p>
        ),
      };
    }
    if (!live) return { first: <p className="weather__quiet">No weather to roll now.</p> };
    // T6's labelled lines (the book's labelled line, `.book-line` and `.book-label`): the weather's own name first, then
    // each effect as its name, a full stop, then the pack's words ("Wet. A fire needs dry tinder.").
    if (live.kind === 'in' && live.weather) {
      return {
        first: (
          <p className="book-line">
            <span className="book-label">{withStop(live.weather.result)}</span>
          </p>
        ),
        rest: (
          <div className="weather-sheet__now">
            {live.parts.map((part) => (
              <p key={part.label} className="book-line">
                <span className="book-label">{withStop(part.label)}</span> {part.words.map(withStop).join(' ')}
              </p>
            ))}
            <p className="weather__quiet">{rolledWords(live)}</p>
          </div>
        ),
      };
    }
    if (live.kind === 'waiting') return { first: <p className="weather__quiet">Waiting for the GM to set the season</p> };
    if (live.kind !== 'due') return { first: null };
    // A player's: the number alone; the table is never shown (wr-1).
    // Their group only stands in the town (#2246): whoever has a character there may roll.
    if (!live.enters) return { first: <p className="weather__quiet">Today’s weather is not rolled yet.</p> };
    if (!mayEnter(user, live)) return { first: <p className="weather__quiet">The GM rolls today's weather.</p> };
    return {
      first: (
        <p className="weather__title">
          <WeatherRollTitle die={live.die} />
        </p>
      ),
      rest: (
        <div className="weather-sheet__entry">
          <RollForm
            die={live.die}
            onEnter={async (roll) => {
              const done = await enter(live, live.now.tableId!, roll);
              if (done) onClose();
              return done;
            }}
          />
        </div>
      ),
    };
  })();

  return (
    <SheetScope.Provider value>
      <Dialog label="Weather" firstRow={first} onClose={onClose} preview={preview}>
        {rest && <div className="top-sheet weather-sheet">{rest}</div>}
      </Dialog>
    </SheetScope.Provider>
  );
}
