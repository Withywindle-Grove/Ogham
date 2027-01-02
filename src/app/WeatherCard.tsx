// Today's weather (M5b; ruled 2026-10-30: D1, S2-1, A8–A12; docs/05 "Seasons, weather and the calendar", 06 Weather
// card). One weather per `rollEvery` step of the expedition under way; the first entry counts.
//   * useWeather: what the weather is now for this person: nothing (no expedition and no town, no weather in this mode, or its
//     optional rule off), waiting for the season, due (with the die to roll), or in (the result and each tag in
//     plain words). It reads the clock, the expedition and the setting rules' weather block (player-readable) and
//     the stored weather; the weather table never reaches a player's device (the database reads the row).
//   * WeatherCard (Scene, players): the prompt while due (Enter roll when "Weather rolled by" is Players), then the
//     result and its effects, at once. A tap folds it into the icon beside the date; WeatherIcon reopens it (the
//     8-second automatic fold went at the M5 gate, R3 audit 15). The GM's weather is the Weather fact and its sheet
//     (S10, WeatherSheet.tsx), where the GM enters the roll by a tap on the table's row, or changes it.
//   * useWeatherNotice (the Player tab's notices box, row C1): the same prompt as a notice. Entering in either closes
//     both, for everyone (the log's live updates reload it).
// The entrant's Undo is in the toast (6 seconds); after that only the GM changes it (the sheet, logged as a correction).
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { changeCampaignSettings } from '../core/campaignSettingsChange.ts';
import { isGm, runCommand, type ChangeTarget, type CurrentUser } from '../core/commands.ts';
import { loadCampaignSettings } from '../core/campaignCommands.ts';
import type { Db } from '../core/supabase.ts';
import { undoLatest } from '../core/undo.ts';
import { TurnButton } from './accentTurn.tsx';
import { answeredRow, undoAnswered, whyNotUndone } from './undoWords.ts';
import { calendarStartOf, dateOnClock, monthsOf, startIndex } from '../modules/expedition/clock.ts';
import { FALLBACK_MODES, modeById, readExploration, type Mode, type SpecialSeason } from '../modules/expedition/modes.ts';
import { campaignUnits, loadScene, type Expedition, type SceneState } from '../modules/expedition/play.ts';
import { readBetweenAdventures } from '../modules/expedition/betweenAdventures.ts';
import { dawnAndDusk } from '../modules/expedition/dawnAndDusk.ts';
import { townWeatherNow, weatherNow, type WeatherNow } from '../modules/expedition/procedure.ts';
import {
  budgetNameOf,
  correctWeather,
  enterWeather,
  loadWeather,
  loadWeatherDie,
  loadWeatherPeople,
  specialSeasonOf,
  weatherIconOf,
  weatherOfStep,
  weatherRolledByOf,
  weatherTagLines,
  weatherTagParts,
  withSpecialSeason,
  type WeatherRoll,
  type WeatherRolledBy,
} from '../modules/expedition/weatherPlay.ts';
import { ROLL_FOR_WEATHER } from '../modules/expedition/sceneTop.ts';
import { withStop } from '../modules/expedition/weatherSheet.ts';
import { diceAverage, diceRange } from '../modules/characters/creationRules.ts';
import { firstWay, loadGroupSkies, type GroupWays } from '../modules/expedition/exploration.ts';
import { watchedGroupOf } from '../modules/expedition/sceneForPlayers.ts';
import { wayOfExploring } from '../modules/expedition/wayOfExploring.ts';
import { DieGlyph, dieOf } from '../ui/dice.tsx';
import { Icon, WeatherSymbol } from '../ui/icons.tsx';
import { useAverageField } from '../ui/creation.tsx';
import { useBlockedSheet } from '../ui/BlockedSheet.tsx';
import { tappedButton } from '../ui/onScreen.ts';
import { TypedStepper } from '../ui/parts.tsx';
import { useToast } from '../ui/ToastHost.tsx';
import { useLogVersion } from './campaignLog.tsx';
import { useGmSettings } from './gmSettings.tsx';
import { loadCampaignSetting } from './campaignSetting.ts';
import { settledChoices } from '../modules/library/settingInPlay.ts';
import { useSeesAsGm } from './playerView.ts';
import { registry } from './services.ts';
import { usePlayersScene } from './useCampaignStore.ts';
import '../ui/RaisedTile.css';
import './WeatherCard.css';

export type WeatherView =
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'error' }
  | {
      kind: 'waiting' | 'unset' | 'due' | 'in';
      campaignId: string;
      /** Null: in a town, with no expedition's weather due. */
      expeditionId: string | null;
      /** This person may roll: false for a player whose own character is in no town (`reads`), and for one who only watches (#2685). */
      enters: boolean;
      /** A roll that is due is asked for now. In a town only while a session runs (#2416): its Weather says none till then. */
      asks: boolean;
      now: WeatherNow;
      rolledBy: WeatherRolledBy;
      /** The live weather (when it's in). */
      weather: WeatherRoll | null;
      /** Each tag in plain words. */
      lines: string[];
      /** Each tag as its label and its words (the Weather sheet's labelled lines, T6). */
      parts: { label: string; words: string[] }[];
      /** What to roll ("d8"), when the table names it. */
      die: string | null;
      /** Who entered it, and who changed it since (names). */
      enteredBy: string | null;
      /** The one who entered it is the campaign's GM (the Weather sheet says "Rolled by the GM."). */
      enteredByGm: boolean;
      changedBy: string | null;
      /** The GM's alone (#2432): the pack's special seasons and the one that is on; absent where the pack has none. */
      special?: { seasons: readonly SpecialSeason[]; on: string | null };
    };

/**
 * What the weather is now for this person, kept fresh by the log's live updates. `stored`: a player's own Scene on the
 * campaign store (perf P3a, SceneTime's call) gives the scene and the expedition's weather read there (null: its first
 * read is still out, so nothing is read yet), and it reads again with each answer, not with the log; the settings and
 * setting rules (outside the store, pa-9), the die and the names of who entered it are still read here. On the GM's
 * Scene's slice the settings are read again only when they change (`useGmSettings`, #2304). `inTown`: a town's weather is
 * wanted (#2421): with no expedition's weather due, the day's weather there. `reads`: they stand there with their group on
 * an expedition, so they read it and the database takes no roll of theirs.
 */
export function useWeather(db: Db, user: CurrentUser, campaignId: string, version = 0, stored?: WeatherStored | null, inTown: WeatherInTown = false): { view: WeatherView; reload: () => void } {
  const logVersion = useLogVersion();
  const kept = useRef<Kept>(new Map());
  const [view, setView] = useState<WeatherView>({ kind: 'loading' });
  const [own, setOwn] = useState(0);
  // The GM's view as the player reads the weather as the player does: the die to roll (pg32-3).
  const gm = useSeesAsGm(user, campaignId);
  const onStore = stored !== undefined;
  const logKey = onStore ? 0 : logVersion;
  const gmOnStore = gm && onStore;
  const gmSettings = useGmSettings(db, campaignId, gmOnStore, version + own);
  useEffect(() => {
    if (stored === null || (gmOnStore && !gmSettings)) return;
    let current = true;
    void readWeatherView(db, user, campaignId, gm, stored, gmSettings && { read: gmSettings.value }, inTown, kept.current).then((found) => current && setView(found));
    return () => {
      current = false;
    };
  }, [db, user, campaignId, gm, logKey, version, own, stored, gmOnStore, gmSettings, inTown]);
  return { view, reload: () => setOwn((n) => n + 1) };
}

/**
 * What the campaign store holds for the weather (perf P3a): the scene and the expedition's weather, each step's. The
 * GM's Scene's slice (ST3c, #1203) gives the people who enter it too.
 */
export interface WeatherStored {
  scene: SceneState;
  weather: readonly WeatherRoll[];
  people?: ReadonlyMap<string, { name: string; gm: boolean }>;
  /** Each group's way as the weather goes by it (`skyWay`); absent, the expedition's method says it. */
  skies?: GroupWays;
  /** A player's Scene: who is in play, and the group this player only watches (`watchedGroupOf`, #2685). */
  marchers?: readonly { ownerUserId: string | null }[];
  watches?: number | null;
}

/** Whether the page is a town's, and for a player, whether they enter its weather or only read it. */
export type WeatherInTown = boolean | 'reads';

/** What an answer of this page's told already: a table's dice, and who entered or changed a weather. Read once each. */
type Kept = Map<string, unknown>;
async function once<T>(kept: Kept, key: string, read: () => Promise<T>, answered: (value: T) => boolean): Promise<T> {
  if (kept.has(key)) return kept.get(key) as T;
  const value = await read();
  if (answered(value)) kept.set(key, value);
  return value;
}

type CampaignSettings = Awaited<ReturnType<typeof loadCampaignSettings>>;

/** `known`: the settings the GM's Scene read; null: read here. */
async function readWeatherView(db: Db, user: CurrentUser, campaignId: string, gm: boolean, stored?: WeatherStored, known: { read: CampaignSettings } | null = null, inTown: WeatherInTown = false, kept: Kept = new Map()): Promise<WeatherView> {
  try {
    const [scene, settings, setting] = await Promise.all([stored ? stored.scene : loadScene(db, campaignId), known ? known.read : loadCampaignSettings(db, campaignId), loadCampaignSetting(db, user.id, campaignId)]);
    if (!scene || settings === null || setting === null) return { kind: 'error' };
    const { clock, expedition } = scene;
    if (!clock || (!expedition && !inTown)) return { kind: 'none' };
    const rulesSets = setting.rulesSets;
    const units = campaignUnits(settings, rulesSets);
    const exploration = readExploration(rulesSets);
    const mode: Mode | null = expedition && (modeById(exploration.modes, expedition.mode) ?? modeById(FALLBACK_MODES, expedition.mode) ?? FALLBACK_MODES[0]!);
    const choices = settledChoices(setting);
    const months = monthsOf(setting.calendar);
    const start = startIndex(months, calendarStartOf(settings.calendarStart) ?? calendarStartOf(setting.calendar?.defaultStart));
    const date = start ? dateOnClock(months, start, clock.seconds, 0, units) : null;
    // The special season that is on (#2432). One the pack no longer has (after an Update) is none: the calendar's season.
    const seasons = exploration.specialSeasons;
    const said = specialSeasonOf(settings);
    const on = seasons.some((s) => s.id === said) ? said : null;
    const here = { rules: exploration, units, hours: dawnAndDusk(settings, readBetweenAdventures(rulesSets, choices).time, units), now: clock.seconds, situation: { choices, season: date?.season ?? null, specialSeasons: on ? [on] : [] } };
    // The weather is one for the whole party: the first group's way.
    const onTheRoad = async (trip: Expedition, method: Mode) =>
      weatherNow({ ...here, mode: method, way: wayOfExploring({ chain: [], known: firstWay(stored ? stored.skies : await loadGroupSkies(db, campaignId)), method }), startedAt: trip.startedAt });
    const trips = expedition && mode ? await onTheRoad(expedition, mode) : null;
    // While an expedition with weather is out, the town has the same.
    const now = trips ?? (inTown ? townWeatherNow(here) : null);
    if (!now) return { kind: 'none' };
    const rolledBy = weatherRolledByOf(settings);
    const weather = stored ? weatherOfStep(stored.weather, now) : await loadWeather(db, campaignId, now);
    if (weather === undefined) return { kind: 'error' };
    // One who only watches the group acts for nobody (#2685): they read the weather, and are not asked for its roll.
    const watching = !gm && !!stored?.marchers && watchedGroupOf(stored.marchers, stored, user.id) !== null;
    const base = { campaignId, expeditionId: trips && expedition ? expedition.id : null, enters: !watching && (!!trips || inTown !== 'reads'), asks: !watching && (!!trips || (inTown !== 'reads' && scene.session !== null)), now, rolledBy, weather, lines: [] as string[], parts: [] as { label: string; words: string[] }[], die: null as string | null, enteredBy: null as string | null, enteredByGm: false, changedBy: null as string | null, ...(gm && seasons.length > 0 ? { special: { seasons, on } } : {}) };
    if (weather) {
      const people = stored?.people ?? (await once(kept, `who:${weather.id}:${weather.version}`, () => loadWeatherPeople(db, campaignId), (found) => found.size > 0));
      return {
        ...base,
        kind: 'in',
        lines: weatherTagLines(weather.tags, now.tags, budgetNameOf(mode?.movement ?? null)),
        parts: weatherTagParts(weather.tags, now.tags, budgetNameOf(mode?.movement ?? null)),
        enteredBy: weather.enteredBy ? (people.get(weather.enteredBy)?.name ?? 'Someone') : null,
        enteredByGm: !!weather.enteredBy && !!people.get(weather.enteredBy)?.gm,
        changedBy: weather.correctedBy ? (people.get(weather.correctedBy)?.name ?? 'The GM') : null,
      };
    }
    // A season that this player's pack does not say: its table is not known here, and the calendar's would be another's.
    if (!gm && said && !on) return { ...base, kind: 'unset' };
    if (now.waitingForSeason) return { ...base, kind: 'waiting' };
    if (!now.tableId) return { ...base, kind: 'unset' };
    const die = gm ? null : await once(kept, `die:${campaignId}:${now.tableId}`, () => loadWeatherDie(db, campaignId, now.tableId!), (found) => found !== null);
    return { ...base, kind: 'due', die };
  } catch {
    return { kind: 'error' };
  }
}

/** Whether this person may enter the roll (the app's copy of the database's rule). */
export function mayEnter(user: CurrentUser, view: Extract<WeatherView, { now: WeatherNow }>): boolean {
  return view.enters && registry.can(user, enterWeather.name, { campaignId: view.campaignId, rolledBy: view.rolledBy });
}

/**
 * Enter and Undo, shared by the card and the urgent strip. Undo is the entrant's own, from the toast; the database
 * refuses it once the toast has gone.
 */
export function useWeatherActions(db: Db, user: CurrentUser, onChanged: () => void) {
  const show = useToast();
  const busy = useRef(false);

  async function undo(campaignId: string, type: string, on: ChangeTarget | null) {
    // On the weather roll the command answered (#711, FX3-15): this day's weather, not another's.
    const notUndone = whyNotUndone(await undoAnswered((row) => undoLatest(registry, db, user, campaignId, type, row), on));
    onChanged();
    if (notUndone) show({ text: notUndone, error: true });
  }

  async function enter(view: Extract<WeatherView, { now: WeatherNow }>, tableId: string, roll: string, outOfSight = false): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    const result = await runCommand(registry, db, user, enterWeather, {
      campaignId: view.campaignId,
      expeditionId: view.expeditionId,
      period: view.now.period,
      startsAt: view.now.startsAt,
      tableId,
      roll,
      rolledBy: view.rolledBy,
    });
    busy.current = false;
    onChanged();
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
    // The GM's: the weather shows on the band and the card (92-7), no toast; the GM's Undo is in the log. A player's
    // Undo is the database's for 30 seconds only (the entrant's, m5b weather roll), so the toast keeps it; so does a
    // roll entered from the notices, where the weather is out of sight (#1342).
    if (outOfSight || !isGm(user, view.campaignId)) show({ text: `Today's weather: ${result.value.result}`, onUndo: () => void undo(view.campaignId, enterWeather.name, answeredRow(result)) });
    return true;
  }

  async function correct(view: Extract<WeatherView, { now: WeatherNow }>, tableId: string, roll: string): Promise<boolean> {
    if (busy.current || !view.weather) return false;
    busy.current = true;
    const result = await runCommand(registry, db, user, correctWeather, { campaignId: view.campaignId, weather: view.weather, tableId, roll });
    busy.current = false;
    onChanged();
    if (!result.ok) {
      show({ text: result.message, error: true });
      return false;
    }
    // The GM's correction shows on the band and the card (92-7): no toast, its Undo in the log (#1342).
    return true;
  }

  /** Puts a special season on, or the calendar's season back (null): the days' tables from now on (#2432). */
  async function putSeason(campaignId: string, id: string | null): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    const result = await changeCampaignSettings(registry, db, user, campaignId, (now) => withSpecialSeason(now, id));
    busy.current = false;
    onChanged();
    if (!result.ok) show({ text: result.message, error: true });
    return result.ok;
  }

  return { enter, correct, putSeason };
}

/** The dice as the card, the tile and the sheets say them: "1d6", "2d6". Null when the table names none. */
const saidDice = (die: string | null) => (die ? die.trim().replace(/^d/i, '1d') : null);

/** The dice to roll, as their picture and in words ("2d6"); with none named, the general dice. */
export function WeatherDice({ die, size }: { die: string | null; size: number }) {
  const drawn = die ? dieOf(die) : null;
  return (
    <span className="weather-dice">
      {drawn ? <DieGlyph die={drawn} size={size} /> : <Icon name="rolling-dices" size={size === TITLE_DIE ? 24 : 20} />}
      {die && <span className="weather-dice__said">{saidDice(die)}</span>}
    </span>
  );
}

/** The dice's size in the title of the roll, a step over its words. */
const TITLE_DIE = 32;

/** What every place that asks for the weather's roll says first (#2452): the dice, then "Roll for weather". */
export const WeatherRollTitle = ({ die }: { die: string | null }) => (
  <span className="weather-roll-title">
    <WeatherDice die={die} size={TITLE_DIE} />
    {ROLL_FOR_WEATHER}
  </span>
);

/**
 * The roll a player types (#2452; Francis, 29 Dec 2026): one look on the Scene's card, in Urgent, in Notices and in the
 * Weather sheet, under `WeatherRollTitle`. The field starts at the dice's average, with − and + inside what the dice can
 * show; with no dice named, or two dice read apart ("3/7"), it is an empty box.
 */
export function RollForm({
  die,
  onEnter,
  plain = false,
  onPage = false,
  typed,
  onTyped,
}: {
  die: string | null;
  onEnter: (roll: string) => Promise<boolean>;
  /** In the player's Urgent pop-up (92-11): no accent inside the pop-up. */
  plain?: boolean;
  /** The Scene's own card: its Enter roll takes its turn at the page's one main color (std-26). */
  onPage?: boolean;
  /** The typed roll, when held above (the notices box keeps it while a turned tablet moves the box, row C1); '' for none. */
  typed?: string | undefined;
  onTyped?: ((typed: string) => void) | undefined;
}) {
  const id = useId();
  const blocked = useBlockedSheet();
  const average = die ? diceAverage(die) : null;
  const range = die ? diceRange(die) : null;
  const field = useAverageField({ average: average ?? 0, text: typed || (average === null ? '' : String(average)), touched: !!typed });
  const [problem, setProblem] = useState<string | null>(null);
  const label = rollWords(saidDice(die));
  const Enter = onPage ? TurnButton : 'button';
  const change = (text: string) => {
    field.onChange(text);
    onTyped?.(text);
  };
  function step(by: 1 | -1) {
    if (average === null || !range) return;
    const next = (field.value ?? average) + by;
    if (by < 0 && next < range.min) return blocked.explain(`${range.min} is the lowest roll.`, '', tappedButton());
    if (by > 0 && next > range.max) return blocked.explain(`${range.max} is the highest roll.`, '', tappedButton());
    // A number typed past the dice comes back inside them.
    change(String(Math.min(range.max, Math.max(range.min, next))));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    const said = field.text.trim();
    if (!said) return setProblem('Type what the dice showed, like 4.');
    if (!/^\d{1,4}(\s*\/\s*\d{1,4})?$/.test(said)) return setProblem('Type a whole number, like 4.');
    setProblem(null);
    if (await onEnter(said)) onTyped?.('');
  }
  return (
    <form className="weather__form" onSubmit={(event) => void submit(event)}>
      <div className="weather__entry">
        {average !== null && range ? (
          <TypedStepper id={id} label={field.touched ? label : `${label}, starts at the average`} stepLabel="the roll" value={field.text} onChange={change} onStep={step} />
        ) : (
          <input id={id} aria-label={label} className="field__input" type="text" inputMode="numeric" autoComplete="off" maxLength={9} value={field.text} onChange={(e) => change(e.target.value)} />
        )}
        <Enter type="submit" {...(onPage ? {} : { className: plain ? 'button-secondary' : 'button-primary' })}>
          {/* The dice, as the urgent Enter roll's (#1133 C-15). */}
          <Icon name="rolling-dices" size={24} />
          Enter roll
        </Enter>
      </div>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {blocked.sheet}
    </form>
  );
}

/** The field's spoken name: "Roll 1d8 for the weather", or without a die named, "Roll for the weather". */
const rollWords = (die: string | null) => (die ? `Roll ${die} for the weather` : 'Roll for the weather');

/**
 * The players' weather card on Scene: the roll while it's due (Enter roll when "Weather rolled by" is Players), then the
 * result and its effects. The GM's weather is the Weather fact and its sheet (S10, `WeatherSheet`); the players' card
 * gives way to their own Weather fact with their top (S15).
 */
export function WeatherCard({
  db,
  user,
  view,
  onChanged,
  folded,
  onFold,
}: {
  db: Db;
  user: CurrentUser;
  view: WeatherView;
  onChanged: () => void;
  /** The result folded into the icon beside the date. */
  folded: boolean;
  onFold: () => void;
}) {
  const { enter } = useWeatherActions(db, user, onChanged);
  if (view.kind === 'none' || view.kind === 'loading') return null;
  if (view.kind === 'error') {
    return (
      <p className="form-error" role="alert">
        Couldn't load today's weather. Check your connection.
      </p>
    );
  }

  if (view.kind === 'in' && view.weather) {
    if (folded) return null;
    const icon = weatherIconOf(view.weather, view.now.tags) ?? 'cloudy';
    return (
      <section className="weather weather--in tile-surface" aria-label="Today's weather">
        <button type="button" className="weather__fold" aria-label="Fold today's weather into the icon by the date" onClick={onFold}>
          <span className="weather__words">
            <span className="weather__title weather__title--now">{view.weather.result}</span>
            {view.parts.length > 0 && (
              <span className="weather__lines">
                {view.parts.map((part) => (
                  <span key={part.label} className="weather__line">
                    <b>{withStop(part.label)}</b> {part.words.map(withStop).join(' ')}
                  </span>
                ))}
              </span>
            )}
            <span className="weather__quiet">
              {[view.enteredBy ? `Entered by ${view.enteredBy}` : null, view.changedBy ? `changed by ${view.changedBy}` : null].filter(Boolean).join(', ')}
            </span>
          </span>
          {/* The circle's edge takes the icon's colour by the icon's own class. */}
          <span className={`weather__ring weather-symbol--${icon}`} aria-hidden="true">
            <WeatherSymbol name={icon} />
          </span>
        </button>
      </section>
    );
  }

  // The mode has weather but no table for it: nothing for a player to roll (the GM's sheet says so). In a town it asks
  // only while a session runs.
  if (view.kind === 'unset' || !view.asks) return null;

  if (view.kind === 'waiting') {
    return (
      <section className="weather tile-surface" aria-label="Weather">
        <p className="weather__title">
          <WeatherSymbol size={32} /> Weather
        </p>
        <p className="weather__quiet">Waiting for the GM to set the season</p>
      </section>
    );
  }

  // Due: for who may enter it, it is to be resolved before the party moves on, so it glows (std-28). It locks nothing.
  const enters = mayEnter(user, view);
  return (
    <section className={`weather weather--due tile-surface${enters ? ' raised-tile--glowing' : ''}`} aria-label="Weather">
      <p className="weather__title">
        <WeatherRollTitle die={view.die} />
      </p>
      {enters ? (
        <RollForm onPage die={view.die} onEnter={(roll) => enter(view, view.now.tableId!, roll)} />
      ) : (
        <p className="weather__quiet">The GM rolls today's weather.</p>
      )}
    </section>
  );
}

/**
 * Folding (S2-1; the automatic fold dropped at the M5 gate, R3 audit 15): weather that comes in while this screen is
 * watching (it was due, or another weather was showing) opens at once and stays open until tapped, which folds it
 * away; the Weather fact in the players' top says it and opens its sheet (S15; the icon by the date went with the old
 * head). Weather already in when the screen opened starts folded.
 */
export function useWeatherFold(view: WeatherView): { folded: boolean; fold: () => void; open: () => void } {
  const id = view.kind === 'in' && view.weather ? `${view.weather.id}:${view.weather.version}` : null;
  const watching = view.kind === 'due' || view.kind === 'waiting' || view.kind === 'unset';
  const [state, setState] = useState<{ id: string | null; folded: boolean; watched: boolean }>({ id: null, folded: true, watched: false });
  if (watching && !state.watched) setState({ id: null, folded: true, watched: true });
  else if (!watching && state.id !== id) setState({ id, folded: id === null || !(state.watched || state.id !== null), watched: state.watched || id !== null });
  return {
    folded: state.id === id ? state.folded : true,
    fold: () => setState((s) => ({ ...s, folded: true })),
    open: () => setState((s) => ({ ...s, folded: false })),
  };
}

/**
 * The same prompt as a notice in the Player tab's notices box (row C1, tfn-2; page M1, frame M1e): due, with the box
 * for what the dice showed and Enter roll inside the notice (Francis, 2026-11-20), or the season not set yet. Null
 * otherwise, and always for the GM. Entering here closes the card on Scene too, for everyone. A player's own Player tab
 * reads the scene and the weather from the campaign store (perf P3c, #733), as the Scene's card does (P3a); the GM's
 * view as the player keeps its own read (⚑ 17).
 */
/** The weather roll typed in the notices box, for the weather due when it was typed (`due`). */
export type HeldRoll = { due: string; text: string };

export function useWeatherNotice(
  db: Db,
  user: CurrentUser,
  campaignId: string,
  /** Held above the box (row C1), so a turned tablet keeps a half-typed roll; one typed for an earlier weather is dropped. */
  held?: { roll: HeldRoll | null; onRoll: (roll: HeldRoll) => void },
  /** For the player's Urgent pop-up (92-11): Enter roll plain and card-wide, with the dice; else the notices box's. */
  { urgent = false, playsNow }: { urgent?: boolean; /** The character the player plays now: the weather of the town they are in is asked for while a session runs (#2246). */ playsNow?: string } = {},
): { key: string; title: ReactNode; said?: string; action?: ReactNode; act?: boolean } | null {
  const onStore = !isGm(user, campaignId);
  const fromStore = usePlayersScene(db, onStore ? user.id : null, campaignId);
  const scene = onStore ? fromStore.value : null;
  const asksInTown = !!scene?.time?.scene.session && playsNow !== undefined && scene.town.here.has(playsNow);
  const { view, reload } = useWeather(db, user, campaignId, 0, onStore ? (scene?.time ?? null) : undefined, asksInTown);
  const storeRetry = fromStore.retry;
  const { enter } = useWeatherActions(db, user, () => {
    reload();
    if (onStore) storeRetry();
  });
  // In the GM's view as the player, the player's notice (pg32-3); his roll entered there is logged as his.
  const gm = useSeesAsGm(user, campaignId);
  if ('asks' in view && !view.asks) return null;
  if (view.kind === 'waiting' && !gm) return { key: 'weather', title: 'Weather: no season set yet.' };
  if (view.kind !== 'due' || gm || !mayEnter(user, view)) return null;
  const due = `${view.expeditionId}:${view.now.startsAt}`;
  return {
    key: 'weather',
    act: true,
    // The notices box's plain words when it holds this notice alone (fx2-9, B4): the title draws the die's picture.
    said: view.die ? `${ROLL_FOR_WEATHER}: ${saidDice(view.die)}` : ROLL_FOR_WEATHER,
    title: <WeatherRollTitle die={view.die} />,
    action: (
      <RollForm
        key={due}
        die={view.die}
        plain={urgent}
        onEnter={(roll) => enter(view, view.now.tableId!, roll, true)}
        typed={held?.roll?.due === due ? held.roll.text : undefined}
        onTyped={held ? (text) => held.onRoll({ due, text }) : undefined}
      />
    ),
  };
}
