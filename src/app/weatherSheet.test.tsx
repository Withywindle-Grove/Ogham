// @vitest-environment jsdom
// The Weather sheet (S10; st-3, wr-1; page 16, T6), drawn on its own. Invented fixtures only: the "Fen sky" table.
//   The GM's sheet while a roll is due (#1677; 97-G10) draws the weather table with "Roll d8, then tap the row." and an
//   Effect column; every row is a tap, and the sheet has no accent (sa-1: its one action is a row).
//   Once the weather is in (97-G8), the GM's sheet says each effect in plain words, how long it lasts and what was
//   rolled; Change weather turns it to the table, the row in now marked, and a tap changes it.
//   A session's roll (`again`) shows the table at once, no row marked; the same row may be tapped again.
//   Neither draws a title: "Weather" is the sheet's spoken name.
//   A player's sheet takes a number: the table is never drawn, even if a table were handed to it, and the sheet asks
//   the database for nothing until the roll is entered; its Enter is its one accent.
//   A player who doesn't roll it reads who does; while the season is unknown, a player waits.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { CurrentUser } from '../core/commands.ts';
import type { Db } from '../core/supabase.ts';
import type { WeatherNow } from '../modules/expedition/procedure.ts';
import { readTable, type ReadTable } from '../modules/expedition/tables.ts';
import type { WeatherRoll } from '../modules/expedition/weatherPlay.ts';
import type { WeatherView } from './WeatherCard.tsx';
import { GmWeatherSheet, rollLine } from './GmWeatherSheet.tsx';
import { rolledWords, WeatherSheet } from './WeatherSheet.tsx';

afterEach(cleanup);

const FEN_SKY = {
  id: 'fen-sky',
  name: 'Fen sky',
  die: 'd8',
  rows: [
    { roll: '1-2', result: 'Clear', tags: [] },
    { roll: '3–5', result: 'Drizzle', tags: ['wet'] },
    { roll: '6', result: 'Fog', tags: ['fog'] },
    { roll: '7+', result: 'Squall', tags: ['wet', 'mired'] },
  ],
};
const fenSky = (): ReadTable => readTable('fen-sky', 'Fen sky', FEN_SKY)!;
const tables = () => new Map([['fen-sky', fenSky()]]);

const gm: CurrentUser = { id: 'gm', roles: { c: 'gm' } };
const player: CurrentUser = { id: 'sam', roles: { c: 'player' } };

/** A database that fails the test if anything asks it for anything. */
const untouched = new Proxy({}, { get: (_t, key) => (key === 'then' ? undefined : () => { throw new Error(`The sheet read the database (${String(key)})`); }) }) as unknown as Db;

const tag = (name: string) => ({ name, note: null, budget: null, warn: null, icon: null });
const known = { wet: tag('Wet'), fog: tag('Fog'), mired: tag('Mired') };
const now: WeatherNow = { period: 0, startsAt: 0, endsAt: 86400, tableId: 'fen-sky', tableChoices: [], season: 'spring', waitingForSeason: false, daily: true, tags: known };
const view = (kind: 'due' | 'in' | 'waiting' | 'unset',extra: Partial<Extract<WeatherView, { campaignId: string }>> = {}): WeatherView => ({
  kind,
  campaignId: 'c',
  expeditionId: 'x',
  now,
  rolledBy: 'players',
  weather: null,
  lines: [],
  parts: [],
  die: 'd8',
  enteredBy: null,
  enteredByGm: false,
  changedBy: null,
  ...extra,
});

function sheet(user: CurrentUser, shown: WeatherView, handed = tables()) {
  render(<WeatherSheet db={untouched} user={user} view={shown} tables={handed} onChanged={() => {}} onClose={() => {}} />);
  return within(screen.getByRole('dialog', { name: /Weather$/ }));
}

describe('the Weather sheet (S10)', () => {
  // Purpose (SB6; 97-G10; st-3): the GM's roll is entered on the table itself, "Roll d8, then tap the row."; each row is
  // a tap that names its effects ("None" for none), under the heads Weather and Effect; the foot says when it is rolled;
  // no title is drawn and the sheet has no accent of its own (sa-1); who rolls is behind an ⓘ (#1133 C-49).
  it('the GM gets the table while the roll is due: every row a tap with its effect, no title, no accent', () => {
    const s = sheet(gm, view('due'));
    expect(s.getByText('Roll d8, then tap the row.')).toBeTruthy();
    const rows = within(s.getByRole('group', { name: 'Fen sky' })).getAllByRole('radio');
    expect(rows.map((row) => [row.querySelector('.option-row__name')!.textContent, row.querySelector('.option-row__summary')!.textContent])).toEqual([
      ['Clear', 'None'],
      ['Drizzle', 'Wet'],
      ['Fog', 'Fog'],
      ['Squall', 'Wet. Mired'],
    ]);
    expect([...document.querySelectorAll('.book-tap-head__row > span')].map((head) => head.textContent)).toEqual(['d8', 'Weather', 'Effect']);
    expect(s.getByText('Rolled at the start of each day.')).toBeTruthy();
    expect(s.queryByRole('heading')).toBeNull();
    expect(document.querySelectorAll('.button-primary')).toHaveLength(0);
    // Who rolls is behind the ⓘ beside the roll (#1133 C-49), not on the face.
    expect(s.queryByText('The players roll it; you can enter it instead.')).toBeNull();
    expect(s.getByRole('button', { name: 'The players roll it; you can enter it instead.' })).toBeTruthy();
  });

  // Purpose (#2357): the GM's sheet tells no weather to roll from weather that could not be read, and from one still loading.
  it('tells the GM no weather, a failed read and a loading one apart', () => {
    const words = (kind: 'none' | 'error' | 'loading') => {
      cleanup();
      render(<GmWeatherSheet db={untouched} user={gm} view={{ kind }} onChanged={() => {}} onClose={() => {}} />);
      return screen.getByRole('dialog', { name: 'Weather' }).querySelector('.weather__quiet, .form-error[role="alert"]')!.textContent;
    };
    expect(words('none')).toBe('No weather to roll now.');
    expect(words('error')).toBe("Couldn't load today's weather. Check your connection.");
    expect(words('loading')).toBe("Loading today's weather…");
  });

  // Purpose: a weather table whose rows have no effect has no Effect column, so no row of "None"; and a setting that
  // rolls on another beat than the day's is not said to roll each day.
  it('leaves out the Effect column where no row has one, and the foot where the roll is not a day’s', () => {
    const plain = readTable('fen-sky', 'Fen sky', { ...FEN_SKY, rows: FEN_SKY.rows.map(({ roll, result }) => ({ roll, result })) })!;
    const s = sheet(gm, view('due', { now: { ...now, daily: false } }), new Map([['fen-sky', plain]]));
    expect(s.queryByText('Effect')).toBeNull();
    expect(s.queryByText('None')).toBeNull();
    expect(s.queryByText(/^Rolled at the start/)).toBeNull();
  });

  // Purpose (#1133 C-50, the review's nit 5): while the season is unknown, "No season yet: …" is off the face; its ⓘ
  // stands beside Which season?, or, when the calendar names no seasons (no Which season?), beside the roll.
  it('no season yet: the line opens from an ⓘ beside Which season?, or beside the roll with none', () => {
    const words = 'No season yet: say which season it is, or pick the weather table for today.';
    const waiting = view('waiting', { now: { ...now, tableId: null, tableChoices: ['fen-sky'], season: null, waitingForSeason: true } });
    render(<WeatherSheet db={untouched} user={gm} view={waiting} tables={tables()} onChanged={() => {}} onClose={() => {}} onWhichSeason={() => {}} />);
    let s = within(screen.getByRole('dialog', { name: /Weather$/ }));
    expect(s.queryByText(words)).toBeNull();
    const season = s.getByRole('button', { name: 'Which season?' });
    expect(season.closest('.weather-sheet__season')!.contains(s.getByRole('button', { name: words }))).toBe(true);
    cleanup();
    s = sheet(gm, waiting);
    expect(s.queryByRole('button', { name: 'Which season?' })).toBeNull();
    expect(s.getByRole('button', { name: words }).closest('.weather-sheet__roll')!.textContent).toContain('Roll d8, then tap the row.');
  });

  const drizzle = { id: 'w', tableId: 'fen-sky', roll: '4', result: 'Drizzle', tags: ['wet'], version: 1 } as unknown as WeatherRoll;
  const inDrizzle = { weather: drizzle, lines: ['Wet, A fire needs dry tinder'], parts: [{ label: 'Wet', words: ['A fire needs dry tinder'] }], enteredBy: 'Sam' };

  // Purpose (SB6; 97-G8): once the weather is in, the GM's sheet is its rule: each effect as its name, a full stop, then
  // the pack's words; how long it lasts; who rolled what. The table waits behind Change weather, where the row in now is
  // marked and the change is said to be a correction.
  it('once in, the GM reads the rule and what was rolled; Change weather opens the table with its row marked', async () => {
    const s = sheet(gm, view('in', inDrizzle));
    expect([...document.querySelectorAll('.book-line')].map((l) => l.textContent)).toEqual(['Wet. A fire needs dry tinder.', 'Lasts until the next weather roll.']);
    expect(s.getByText('Rolled by Sam: 4.')).toBeTruthy();
    expect(s.queryByRole('radio')).toBeNull();
    await userEvent.setup().click(s.getByRole('button', { name: 'Change weather' }));
    expect(s.getByText('Logged as a correction.')).toBeTruthy();
    expect(s.getAllByRole('radio', { checked: true }).map((row) => row.textContent)).toEqual([expect.stringContaining('Drizzle')]);
  });

  // Purpose: a weather whose row holds no table's id reads the same to the GM: Change weather opens the table it came from,
  // its row marked, also where a special season is on; with no table like it, today's own table opens with none marked.
  it("Change weather finds the table of a row that holds no table's id", async () => {
    const kept = { ...drizzle, tableId: '-' };
    const special = { seasons: [{ id: 'gloam', name: 'Gloam', weatherTableId: 'fen-sky', weatherFrom: null, encounterSwap: null, effects: null }], on: 'gloam' };
    for (const [weather, more, marked] of [[kept, {}, ['Drizzle']], [kept, { special }, ['Drizzle']], [{ ...kept, result: 'Black rain' }, {}, []]] as const) {
      const s = sheet(gm, view('in', { ...inDrizzle, weather, ...more }));
      await userEvent.setup().click(s.getByRole('button', { name: 'Change weather' }));
      expect(s.getAllByRole('radio')).toHaveLength(4);
      expect(s.queryAllByRole('radio', { checked: true }).map((row) => row.textContent)).toEqual(marked.map((word) => expect.stringContaining(word)));
      expect(s.queryByText(/isn't in your setting rules/)).toBeNull();
      cleanup();
    }
  });

  // Purpose (#2432): the open book beside the row of seasons has the pack's words on each: when it starts, how long it lasts
  // and what it does; what the pack doesn't say is left out. A pack with no special season has no row and no book.
  it("the open book beside the seasons has the pack's words; without special seasons there is neither", async () => {
    const seasons = [
      { id: 'gloam', name: 'Gloam', weatherTableId: 'gloam-sky', weatherFrom: null, encounterSwap: null, start: 'At a new moon.', lasts: '1d6 days', effects: null },
      { id: 'longmist', name: 'Longmist', weatherTableId: null, weatherFrom: 'frost', encounterSwap: null, effects: 'Sound carries far.' },
    ];
    const s = sheet(gm, view('due', { special: { seasons, on: 'gloam' } }));
    expect(within(s.getByRole('group', { name: 'Season' })).getByRole('button', { pressed: true }).textContent).toBe('Gloam');
    await userEvent.setup().click(s.getByRole('button', { name: 'Special seasons' }));
    const book = within(screen.getByRole('dialog', { name: 'Special seasons' }));
    expect(book.getAllByRole('heading', { level: 3 }).map((h) => [h.textContent, ...[...h.parentElement!.querySelectorAll('.book-line')].map((l) => l.textContent)])).toEqual([
      ['Gloam', 'Starts. At a new moon.', 'Lasts. 1d6 days.'],
      ['Longmist', 'Effect. Sound carries far.'],
    ]);
    cleanup();
    const plain = sheet(gm, view('due'));
    expect(plain.queryByRole('group', { name: 'Season' })).toBeNull();
    expect(plain.queryByRole('button', { name: 'Special seasons' })).toBeNull();
  });

  // Purpose (#2432): a season whose weather table the rules don't have still leaves the row, so the GM can pick another.
  it('a season with no weather table keeps the row of seasons', () => {
    const s = sheet(gm, view('unset', { special: { seasons: [{ id: 'gloam', name: 'Gloam', weatherTableId: null, weatherFrom: null, encounterSwap: null, effects: null }], on: 'gloam' } }));
    expect(within(s.getByRole('group', { name: 'Season' })).getByRole('button', { name: 'Calendar' })).toBeTruthy();
  });

  // Purpose: weather with no effect says so, rather than an empty first line.
  it('says "No effect." for weather that has none', () => {
    expect(sheet(gm, view('in', { weather: { ...drizzle, result: 'Clear', tags: [] } })).getByText('No effect.')).toBeTruthy();
  });

  // Purpose (97-G8, "Rolled at the start of the day: 4."; T6's names, the lead 2026-11-15): the roll line names a player
  // who rolled, "Entered by" the GM where the players roll, and whoever changed it since; it claims the start of the day
  // only where the roll is a day's.
  it('says what was rolled, and by whom where it was not simply the GM', () => {
    const line = (over: Partial<Extract<WeatherView, { campaignId: string }>>) => rollLine({ enteredBy: 'Priya', enteredByGm: true, changedBy: null, rolledBy: 'gm', weather: drizzle, now, ...over });
    expect(line({})).toBe('Rolled at the start of the day: 4.');
    expect(line({ now: { ...now, daily: false } })).toBe('Rolled: 4.');
    expect(line({ rolledBy: 'players' })).toBe('Entered by Priya: 4.');
    expect(line({ enteredBy: 'Sam', enteredByGm: false, rolledBy: 'players' })).toBe('Rolled by Sam: 4.');
    expect(line({ enteredBy: 'Sam', enteredByGm: false, changedBy: 'Priya' })).toBe('Changed by Priya: 4.');
  });

  // Purpose (wr-1, hidden means hidden): a player's sheet takes the roll as a number and never draws the weather table,
  // even if one were handed to it; it reads nothing from the database to draw; its Enter is its one accent.
  it("a player's sheet is a number box: no table, no rows, no read, and Enter its one accent", () => {
    const s = sheet(player, view('due'));
    expect(s.getByLabelText('Roll 1d8 for the weather, starts at the average')).toBeTruthy();
    // The dice and what to roll stand once, on the ✕'s row, not again over the box (#2452).
    expect(s.getAllByText('1d8')).toHaveLength(1);
    expect(s.queryByText(/^Roll 1?d8/)).toBeNull();
    expect(s.queryByRole('radio')).toBeNull();
    expect(s.queryByText('Fen sky')).toBeNull();
    for (const row of FEN_SKY.rows) expect(s.queryByText(row.result)).toBeNull();
    expect(s.queryByText(/tap the row/)).toBeNull();
    const accents = document.querySelectorAll('.button-primary');
    expect(accents).toHaveLength(1);
    expect(accents[0]!.textContent).toBe('Enter roll');
  });

  // Purpose: a player who doesn't roll it reads who does; while the season is unknown, the player waits.
  it('a player who does not roll it reads who does, and waits while the season is unknown', () => {
    expect(sheet(player, view('due', { rolledBy: 'gm' }), new Map()).getByText("The GM rolls today's weather.")).toBeTruthy();
    cleanup();
    expect(sheet(player, view('waiting'), new Map()).getByText('Waiting for the GM to set the season')).toBeTruthy();
  });

  // Purpose (#1745: no header repeats what was tapped): a player's sheet draws no title in any state; it begins on the
  // ✕'s row with the weather's own name, or with who rolls, and is still named "Weather" for a screen reader.
  it("a player's sheet has no title: its first line stands beside the ✕", () => {
    const headOf = (shown: WeatherView) => {
      cleanup();
      const s = sheet(player, shown, new Map());
      expect(s.queryByRole('heading')).toBeNull();
      expect(s.queryByText('Weather')).toBeNull();
      return s.getByRole('button', { name: 'Close' }).closest('.dialog__head')!.querySelector('.dialog__first-row')!.textContent;
    };
    expect(headOf(view('in', inDrizzle))).toBe('Drizzle.');
    expect(headOf(view('due'))).toBe('1d8Roll for weather');
    expect(headOf(view('due', { rolledBy: 'gm' }))).toBe("The GM rolls today's weather.");
    expect(headOf(view('waiting'))).toBe('Waiting for the GM to set the season');
    expect(headOf({ kind: 'loading' } as WeatherView)).toBe("Loading today's weather…");
  });

  // Purpose (T6's words, the lead 2026-11-15): "Rolled by the GM." when the GM entered it, "Rolled by Sam." when a
  // player did; "Entered by Priya." only where the players roll it and the GM entered it (it may be a player's roll);
  // a change since says who changed it.
  it('says who rolled it in T6 words, keeping "Entered by" for the GM typing in the players\' roll', () => {
    const who = { enteredBy: 'Priya', enteredByGm: true, changedBy: null };
    expect(rolledWords({ ...who, rolledBy: 'gm' })).toBe('Rolled by the GM.');
    expect(rolledWords({ ...who, rolledBy: 'players' })).toBe('Entered by Priya.');
    expect(rolledWords({ enteredBy: 'Sam', enteredByGm: false, changedBy: 'Priya', rolledBy: 'players' })).toBe('Rolled by Sam. Changed by Priya.');
    expect(rolledWords({ enteredBy: null, enteredByGm: false, changedBy: null, rolledBy: 'gm' })).toBe('');
  });
});
