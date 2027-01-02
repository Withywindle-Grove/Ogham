// The Pack's load bar (docs/06 "Load bar"): the tier, the bar or cells, and the tiers one tap away. With slot
// bands (ga-1, sr-9) one bar per band, each with its count and speed, the slower named "sets your speed".
// A tap on the burden opens its levels in a pop-up titled by the heading, "Encumbrance" or the pack's word (fx2-15; was "Burden", tfb-4, frame M2h of december/26, approved 2026-11-19):
// every host passes `levelsPopUp`: the Player tab, the Pack, the full sheet, and (d5-19, 2026-11-20) the GM's character
// overview and creation's Gear step. Without it the levels open in place, as the gallery's Pack page still draws them.
import { useState, type ReactNode } from 'react';
import type { TreasureSwitch } from '../modules/inventory/treasureSwitch.ts';
import { BURDEN_HEADING } from '../modules/inventory/burdenWords.ts';
import { raisedTiers, speedOf, type BandId, type BandLoad, type CarriedLoad, type CarryBonus, type EncumbranceRules, type Tier } from '../modules/inventory/encumbrance.ts';
import { tierWords, treasureSuggestion, treasureWhy } from './packHelpers.ts';
import { LoadBar, WarningSign } from '../ui/parts.tsx';
import { BreakdownSheet } from '../ui/BreakdownSheet.tsx';
import { BookTable } from '../ui/creation.tsx';
import './PackScreen.css';

/** Carrying treasure under armour mode (eq-3): the GM's switch as stored (null follows the rules), and its button (null for a player). */
export interface TreasureControl {
  gmSwitch: TreasureSwitch;
  onSwitch: (() => void) | null;
}

/** Whole numbers of four digits or more with a thousands comma, as Advancement writes them ("1,200"). */
export const num = (n: number) => n.toLocaleString('en');

/** Small gear's line's label (#1133 B, K1: in the levels, behind the tier's tap). */
const SMALL_GEAR = 'Small gear';

// The load at the top: a bar with tier marks (coin), a cell per slot (slot), or the move and treasure (armour).
// Variant "speed said once" (`speedOnce`; dec-13 C10, frames P1 and P2 of december/14, ps-9): for a host that shows the
// speed on its own card (the Player screen), the top line is the tier alone; in armour mode, whether treasure is
// carried, with no "Move N" (pss-12). Bands are as plain.
export function LoadSummary({
  load,
  rules,
  from,
  treasure,
  speedOnce = false,
  levelsPopUp = false,
  bandNames = false,
  popUp,
}: {
  load: CarriedLoad;
  rules: EncumbranceRules;
  from: string[];
  treasure?: TreasureControl;
  speedOnce?: boolean;
  /**
   * A tap on the tier opens the burden's levels in a pop-up (tfb-4, 2026-11-19), not in place under the bar: the Player
   * tab, the Pack, the full sheet, the GM's character overview and creation's Gear step pass it (d5-19, 2026-11-20).
   */
  levelsPopUp?: boolean;
  /** What the tap opens in place of the levels' own pop-up: `LoadSheet` to read (#1885; the full sheet, creation's Gear). */
  popUp?: ((onClose: () => void) => ReactNode) | undefined;
  /** Each band's name under its block of the load bar, the one the load is in bold (85-A1: the Pack tab). */
  bandNames?: boolean;
}) {
  const [explain, setExplain] = useState(false);
  if (load.mode === 'none') return null;
  // The burden's heading (fx2-15): the pack's word, else "Encumbrance"; the tile's name and the pop-up's title.
  const heading = rules.heading ?? BURDEN_HEADING;
  if (load.mode === 'slot' && load.bands)
    return <BandedSummary load={load} bands={load.bands} setsSpeed={load.setsSpeed ?? null} from={from} levelsPopUp={levelsPopUp} heading={heading} />;
  // The tier, then the speed it gives (Design, #479: the section answers "how fast am I" in every mode).
  const tierSpeed = load.mode !== 'armour' && !load.over && !speedOnce ? speedOf(load) : null;
  const tier = tierWords(load, { speedOnce });
  const words = tier && tierSpeed !== null ? `${tier}, speed ${tierSpeed}` : tier;
  // Armour mode beside the speed tile (pss-12): the top line says whether treasure is carried, so the line under the
  // bar doesn't say it again (unless a host passes the GM's switch, which keeps its line).
  const treasureOnTop = speedOnce && load.mode === 'armour' && !load.over && !treasure;
  // Past the first tier is a warning (the words say which); over the max too.
  // The first level found by its limit, so levels with no name (B16) still tell apart.
  const warn = load.over || (load.mode !== 'armour' && load.tier !== null && load.tier.max - (load.added ?? 0) !== (load.mode === 'coin' ? rules.coin : rules.slot)?.tiers[0]?.max);
  const source = from.length > 0 ? `From your setting: ${from.join(', ')}` : '';
  // The load bar's bands (M1, pt-43; B6): by weight, a block a level, raised as the load's own tier is
  // (`raisedTiers`), the last reaching the most; with no levels, or under armour, one band, the fill bar (pt-49).
  const bar = load.mode === 'slot' ? null : barBands(load, rules);
  // Over the most with "speed said once" (dec-14 row 8, ruled 8a, frame 38-8): the speed card says it, so the tier is
  // the warning sign alone, its spoken name the pack's own words. Armour mode is left as built.
  const signAlone = speedOnce && load.over && load.mode !== 'armour';
  // The figures under the bar, said once here for the tile's spoken name too.
  // Small gear's line opens from the tier's tap where there is one (#1133 B, K1), else it stays under the bar.
  const tapOpens = !!(words || levelsPopUp);
  const figures =
    load.mode === 'armour'
      ? `Treasure ${num(load.load)}${load.capacity !== null ? ` of ${num(load.capacity)}` : ''} coins’ weight`
      : load.mode === 'coin'
        ? `${num(load.load)}${load.capacity !== null ? ` of ${num(load.capacity)}` : ''} ${speedOnce ? 'coins’ weight' : 'coins'}${!tapOpens && rules.coin?.miscGearCoin ? `. Small gear counts as ${num(rules.coin.miscGearCoin)}` : ''}`
        : `${num(load.load)}${load.capacity !== null ? ` of ${num(load.capacity)}` : ''} slots`;
  // The Player tab's Load tile (85-N, pt-51): "173 of 1,000, Laden at 250" (85-N's dot a comma, words rule 11), the next level and where it starts.
  const tileFigures = speedOnce && load.mode === 'coin' && bar ? coinTileLine(load, bar, rules, !tapOpens) : null;
  // The whole tile is one button that opens the levels (FX2-5, finding 1 of page 72), named for a screen reader
  // ("Encumbrance: Burdened, 412 of 800 coins’ weight. Open the levels"): the tier's button reaches over the tile.
  const tileName = `${heading}: ${[words, load.mode === 'coin' ? `${num(load.load)}${load.capacity !== null ? ` of ${num(load.capacity)}` : ''} coins’ weight` : figures].filter(Boolean).join(', ')}. Open the levels`;

  return (
    // "Speed said once" is also the Player screen's card as P1 draws it: left-aligned and upright (`pack__load--once`).
    <div className={['pack__load', speedOnce ? 'pack__load--once' : '', levelsPopUp ? 'pack__load--tap' : ''].filter(Boolean).join(' ')}>
      {(words || levelsPopUp) && (
        <button
          type="button"
          className={warn ? 'pack__tier pack__tier--warn' : 'pack__tier'}
          {...(levelsPopUp ? { 'aria-haspopup': 'dialog' as const, 'aria-label': tileName } : { 'aria-expanded': explain })}
          {...(signAlone && !levelsPopUp ? { 'aria-label': words } : {})}
          onClick={() => setExplain(!explain)}
        >
          {/* Over the limit carries the warning sign (plan m5b-players-screens-standard A3), the words still say it. */}
          {load.over && <WarningSign />}
          {!signAlone && words}
        </button>
      )}
      {load.mode === 'slot' && load.capacity !== null ? (
        <div className="pack__cells" aria-hidden="true">
          {Array.from({ length: Math.max(load.capacity, load.load) }, (_, i) => (
            <span key={i} className={i < load.load ? (i >= load.capacity! ? 'pack__cell pack__cell--over' : 'pack__cell pack__cell--full') : 'pack__cell'} />
          ))}
        </div>
      ) : (
        bar && <LoadBar load={load.load} limits={bar.limits} over={load.over} {...(bandNames && bar.names ? { names: bar.names } : {})} />
      )}
      {load.mode === 'armour' ? (
        // Two lines, left-aligned (Design, #479): whether treasure counts and why, with the GM's switch; then the treasure.
        <div className="pack__treasure-lines">
          {!treasureOnTop && (
            <TreasureSwitchLine load={load} treasure={treasure} />
          )}
          <p className="auth__meta">
            {figures}
            {treasure && treasureSuggestion(load.treasureSuggested ?? load.carriesTreasure, treasure.gmSwitch)}
          </p>
        </div>
      ) : (
        <p className="auth__meta">{tileFigures ?? figures}</p>
      )}
      {explain &&
        levelsPopUp &&
        (popUp?.(() => setExplain(false)) ?? <BurdenSheet load={load} rules={rules} from={from} treasure={treasure} heading={heading} onClose={() => setExplain(false)} />)}
      {explain && !levelsPopUp && (
        <div className="pack__explain">
          {load.mode === 'armour' ? (
            <ul>
              {rules.armour?.movement.map((row) => (
                <li key={row.armour}>
                  {row.armour === 'none' ? 'No armour' : `${row.armour[0]!.toUpperCase()}${row.armour.slice(1)} armour`}: {row.withoutTreasure} without treasure, {row.withTreasure} with it.
                </li>
              ))}
            </ul>
          ) : (
            <ul>
              {(load.mode === 'coin' ? rules.coin : rules.slot)?.tiers.map((t) => (
                <li key={t.max}>
                  {t.label ? `${t.label}: ` : ''}up to {num(t.max)} {load.mode === 'coin' ? 'coins' : 'slots'}
                  {t.effect ? `, ${t.effect}` : ''}
                </li>
              ))}
            </ul>
          )}
          {/* What raises the limit (eq-6): each worn or held item, named. */}
          {load.bonuses && load.bonuses.length > 0 && (
            <ul>
              {load.bonuses.map((b, i) => (
                <li key={`${b.name}-${i}`}>
                  {b.name}: +{num(b.amount)} {load.mode === 'slot' ? (b.amount === 1 ? 'slot' : 'slots') : b.amount === 1 ? 'coin' : 'coins'} to{' '}
                  {load.mode === 'armour' ? 'the limit' : 'each limit'}, while worn or in hand.
                </li>
              ))}
            </ul>
          )}
          {load.mode === 'coin' && rules.coin?.miscGearCoin ? <p className="auth__meta">{`${SMALL_GEAR} counts as ${num(rules.coin.miscGearCoin)} coins’ weight.`}</p> : null}
          {source && <p className="auth__meta">{source}</p>}
        </div>
      )}
    </div>
  );
}

/** Whether treasure counts and why, with the GM's switch (Design, #479). */
function TreasureSwitchLine({ load, treasure }: { load: Extract<CarriedLoad, { mode: 'armour' }>; treasure: TreasureControl | undefined }) {
  return (
    <p className="pack__treasure-switch">
      <span>
        <strong className="pack__treasure">{load.carriesTreasure ? 'Carrying treasure' : 'Not carrying treasure'}</strong>
        {treasure && <span className="auth__meta">{`, ${treasureWhy(load.treasureSuggested ?? load.carriesTreasure, treasure.gmSwitch)}`}</span>}
      </span>
      {treasure?.onSwitch && (
        <button type="button" className="button-secondary button-secondary--small" onClick={treasure.onSwitch}>
          {load.carriesTreasure ? 'Switch off' : 'Switch on'}
        </button>
      )}
    </p>
  );
}

/**
 * What a Load tile says in every way of counting (the Player page's, the Pack page's): the level, one line with where the
 * next one starts, and the bar.
 */
export function loadTileWords(load: Exclude<CarriedLoad, { mode: 'none' }>, rules: EncumbranceRules): { words: string; line: string; bar: ReturnType<typeof barBands> } {
  const bands = load.mode === 'slot' ? (load.bands ?? null) : null;
  const bar = load.mode === 'slot' ? null : barBands(load, rules);
  const speed = bands ? speedOf(load) : null;
  const words = bands && !load.over ? (speed !== null ? `Speed ${speed}` : 'Your GM says') : tierWords(load, { speedOnce: true });
  const line =
    load.mode === 'armour'
      ? `Treasure ${outOf(load.load, load.capacity)}`
      : bands
        ? bands.map((b) => `${b.name} ${outOf(b.load, b.capacity)}`).join(', ')
        : load.mode === 'coin' && bar
          ? coinTileLine(load, bar, rules, false)
          : `${outOf(load.load, load.capacity)} ${load.mode === 'slot' ? 'slots' : 'coins’ weight'}`;
  return { words, line, bar };
}

/**
 * The Player page's Load tile (99-P1; #1834): the level, where the next one starts, and the bar, in every way of counting;
 * the whole tile is one tap, `onOpen` (the Pack). The levels' own pop-up is the Pack's.
 */
export function LoadTile({ load, rules, onOpen }: { load: Exclude<CarriedLoad, { mode: 'none' }>; rules: EncumbranceRules; onOpen: () => void }) {
  // The pack's word where it has one; the app's own is "Load" here, as drawn.
  const heading = rules.heading && rules.heading !== BURDEN_HEADING ? rules.heading : 'Load';
  const { words, line, bar } = loadTileWords(load, rules);
  return (
    <button type="button" className="tile-surface page-tile load-tile" aria-label={`${heading}: ${[words, line].filter(Boolean).join(', ')}. Open the Pack`} onClick={onOpen}>
      <span className="page-tile__label">{heading}</span>
      {words && (
        <span className={load.over ? 'load-tile__level load-tile__level--over' : 'load-tile__level'}>
          {load.over && <WarningSign />}
          {words}
        </span>
      )}
      <span className="page-tile__line">{line}</span>
      {bar && <LoadBar load={load.load} limits={bar.limits} over={load.over} />}
    </button>
  );
}

/** The load bar's bands for coin and armour mode: each block's top, and the levels' names when every level has one. */
export function barBands(load: Exclude<CarriedLoad, { mode: 'none' }>, rules: EncumbranceRules): { limits: number[]; names: string[] | null; tiers: Tier[] } | null {
  const tiers = load.mode === 'armour' ? [] : raisedTiers((load.mode === 'coin' ? rules.coin : rules.slot)?.tiers ?? [], load.added ?? 0);
  const limits = tiers.map((t) => t.max);
  if (load.capacity !== null && (limits.length === 0 || load.capacity > limits[limits.length - 1]!)) {
    if (limits.length === 0) limits.push(load.capacity);
    else limits[limits.length - 1] = load.capacity;
  }
  if (limits.length === 0) return null;
  const names = tiers.length === limits.length && tiers.every((t) => t.label) ? tiers.map((t) => t.label) : null;
  return { limits, names, tiers };
}

/**
 * The Load tile's line (85-N): "173 of 1,000, Laden at 250" (a comma: words rule 11), the next level's name and the top of the one the load is
 * in; only "173 of 1,000" in the last level, over the most, or when the next level has no name. Small gear's line only
 * where no tap opens the levels (`withMisc`; #1133 B, K1).
 */
function coinTileLine(load: Extract<CarriedLoad, { mode: 'coin' | 'slot' }>, bar: { tiers: Tier[] }, rules: EncumbranceRules, withMisc: boolean): string {
  const at = load.over ? -1 : bar.tiers.findIndex((t) => load.load <= t.max);
  const next = at >= 0 ? bar.tiers[at + 1] : undefined;
  const nextWords = next?.label ? `, ${next.label} at ${num(bar.tiers[at]!.max)}` : '';
  const misc = withMisc && rules.coin?.miscGearCoin ? `. Small gear counts as ${num(rules.coin.miscGearCoin)}` : '';
  return `${outOf(load.load, load.capacity)}${nextWords}${misc}`;
}

/** A band's speed in words: "speed 30", or nothing when its tier gives no number. */
const speedWords = (speed: number | null) => (speed === null ? '' : `speed ${speed}`);
const tierLine = (t: Tier) => `${t.label ? `${t.label}: ` : ''}up to ${num(t.max)} slots${t.movement ? `, speed ${t.movement}` : ''}${t.effect ? `, ${t.effect}` : ''}`;

/**
 * The bands' bars (docs/06 "Load bar", variant "bands"; sr-9): per band its name, count of its most, its speed, and
 * "sets your speed" on the slower one, then a cell per slot. Words carry every state (over, sets the speed), never
 * colour alone. Shared by the Pack tab and the full sheet's Pack load (sheet plan order 5).
 */
export function LoadBands({ bands, setsSpeed, overMax }: { bands: BandLoad[]; setsSpeed: BandId | null; overMax: string }) {
  return (
    <ul className="pack__bands">
      {bands.map((b) => {
        const most = b.capacity ?? b.load;
        const state = b.over ? overMax || 'over the most' : [speedWords(b.speed), setsSpeed === b.id ? 'sets your speed' : ''].filter(Boolean).join(', ');
        return (
          <li key={b.id} className="pack__band">
            <p className="pack__band-line">
              <strong>{b.name}</strong> {num(b.load)}
              {b.capacity !== null ? ` of ${num(b.capacity)}` : ''} slots
              {state && <span className={b.over || setsSpeed === b.id ? 'pack__band-state pack__band-state--marked' : 'pack__band-state'}>{`, ${state}`}</span>}
            </p>
            <div className="pack__cells" aria-hidden="true">
              {Array.from({ length: Math.max(most, b.load) }, (_, i) => (
                <span key={i} className={i < b.load ? (i >= most ? 'pack__cell pack__cell--over' : 'pack__cell pack__cell--full') : 'pack__cell'} />
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The summary with bands: the speed (or the over words) on top, tap for both lists; then the two bars. */
function BandedSummary({
  load,
  bands,
  setsSpeed,
  from,
  levelsPopUp,
  heading,
}: {
  load: Extract<CarriedLoad, { mode: 'coin' | 'slot' }>;
  bands: BandLoad[];
  setsSpeed: BandId | null;
  from: string[];
  levelsPopUp: boolean;
  /** The burden's heading (fx2-15): the tile's spoken name and the pop-up's title. */
  heading: string;
}) {
  const [explain, setExplain] = useState(false);
  const speed = speedOf(load);
  // Past a band's first tier is a warning (the words say which band); over the most too.
  const words = load.over ? load.overMax || 'Over the limit' : speed !== null ? `Speed ${speed}` : 'Speed: your GM says';
  const warn = load.over || bands.some((b) => b.step !== null && b.step > 0);
  const source = from.length > 0 ? `From your setting: ${from.join(', ')}` : '';
  return (
    <div className={levelsPopUp ? 'pack__load pack__load--tap' : 'pack__load'}>
      <button
        type="button"
        className={warn ? 'pack__tier pack__tier--warn' : 'pack__tier'}
        {...(levelsPopUp ? { 'aria-haspopup': 'dialog' as const, 'aria-label': `${heading}: ${words}. Open the levels` } : { 'aria-expanded': explain })}
        onClick={() => setExplain(!explain)}
      >
        {load.over && <WarningSign />}
        {words}
      </button>
      <LoadBands bands={bands} setsSpeed={setsSpeed} overMax={load.overMax} />
      {explain && levelsPopUp && <BurdenSheet load={load} rules={null} from={from} heading={heading} onClose={() => setExplain(false)} />}
      {explain && !levelsPopUp && (
        <div className="pack__explain">
          {bands.map((b) => (
            <div key={b.id}>
              <p className="auth__meta">{b.name}</p>
              <ul>
                {b.tiers.map((t, i) => (
                  <li key={i}>{tierLine(t)}</li>
                ))}
              </ul>
            </div>
          ))}
          <p className="auth__meta">The slower of the two sets your speed.</p>
          {source && <p className="auth__meta">{source}</p>}
        </div>
      )}
    </div>
  );
}

/** A labelled line in the book's style (cs-41): the label in the book label's colour, then its words. */
function BookLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <p className="book-line">
      <span className="book-label">{label}</span> {children}
    </p>
  );
}

/** One kind of load's table: its title, head and rows, and the character's own row (bold, and said). */
interface BurdenTable {
  title: string;
  head: string[];
  rows: string[][];
  marked: number;
}

/**
 * " Name: +200 coins to each limit, while worn or in hand." for each worn or held thing that raises the limit (eq-6),
 * in the words the levels used in place ("to the limit" under armour, which has one).
 */
const bonusWords = (bonuses: CarryBonus[] | undefined, unit: 'coin' | 'slot', to: 'each limit' | 'the limit' = 'each limit') =>
  (bonuses ?? []).map((b) => ` ${b.name}: +${num(b.amount)} ${unit}${b.amount === 1 ? '' : 's'} to ${to}, while worn or in hand.`).join('');

/**
 * A list of levels as a table, as frame M2h draws it: the level's name when the pack gives names, its limit ("400
 * coins", or "11 to 13" for slots filled), and its speed when any level has one. Over the most, a last row says so,
 * with the pack's words for it as its speed. The character's own row is the one in bold. Nothing follows the table:
 * the lines that listed each level's effect under it ("Laden Slowed.") are gone (fb-3, plan row Q1; Francis approved
 * the built screen with that fix, 2026-11-21: each level once, in the table).
 */
function levelsTable(
  title: string,
  tiers: Tier[],
  limit: { head: string; of: (t: Tier, i: number) => string },
  mine: number | null,
  over: { is: boolean; words: string },
): BurdenTable {
  const named = tiers.some((t) => t.label);
  const speeds = tiers.some((t) => t.movement);
  const head = [...(named ? ['Level'] : []), limit.head, ...(speeds ? ['Speed'] : [])];
  const rows = tiers.map((t, i) => [...(named ? [t.label] : []), limit.of(t, i), ...(speeds ? [t.movement ?? ''] : [])]);
  if (over.is) rows.push([...(named ? ['Over the limit'] : []), 'More', ...(speeds ? [over.words] : [])]);
  return { title, head, rows, marked: over.is ? rows.length - 1 : (mine ?? -1) };
}

/** The level a load sits in, found in the raised list (`raisedTiers`, the same calculation as the load's own tier). */
const levelIndex = (tiers: Tier[], tier: Tier | null) => (tier ? tiers.findIndex((t) => t.max === tier.max && t.label === tier.label && t.effect === tier.effect && t.movement === tier.movement) : -1);

/** Slots filled, as the book's tables say them: "Up to 10", then "11 to 13". */
const slotsFilled = (tiers: Tier[]) => (t: Tier, i: number) => {
  const from = i === 0 ? null : tiers[i - 1]!.max + 1;
  return from === null ? `Up to ${num(t.max)}` : from >= t.max ? num(t.max) : `${num(from)} to ${num(t.max)}`;
};

/** An armour row's name as its table says it: "None", "Light". */
const armourName = (row: string) => (row === 'none' ? 'None' : `${row.charAt(0).toUpperCase()}${row.slice(1)}`);

/**
 * The band whose table the pop-up draws (of-6): over the most, the band (or bands) over it; else the one named as
 * setting the speed; with the two at the same speed, the slower-or-first with a speed, else the stowed band, as the
 * load's own tier is chosen (`bandedLoad`, encumbrance.ts).
 */
function speedBands(bands: BandLoad[], setsSpeed: BandId | null): BandLoad[] {
  const over = bands.filter((b) => b.over);
  if (over.length > 0) return over;
  const named = bands.find((b) => b.id === setsSpeed);
  if (named) return [named];
  const slower = (a: BandLoad | null, b: BandLoad) => (b.speed === null ? a : a === null || a.speed === null || b.speed < a.speed ? b : a);
  const slowest = bands.reduce<BandLoad | null>(slower, null);
  const setter = slowest ?? bands.find((b) => b.id === 'stowed') ?? bands[0];
  return setter ? [setter] : [];
}

/** "383 of 1,200", or "383" when there is no most. */
export const outOf = (n: number, most: number | null) => `${num(n)}${most !== null ? ` of ${num(most)}` : ''}`;

/** What the pop-up says: the lead lines, the tables, the labelled lines. Pure, from the load and the pack's rules. */
export function burdenParts(load: Exclude<CarriedLoad, { mode: 'none' }>, rules: EncumbranceRules | null, treasure?: TreasureControl, heading = rules?.heading ?? BURDEN_HEADING) {
  const lead: string[] = [];
  const tables: BurdenTable[] = [];
  const lines: { label: string; words: string }[] = [];
  if (load.mode === 'armour') {
    const movement = rules?.armour?.movement ?? [];
    // The row worn is the one whose speed is the load's, when only one row has it; else no row is bold.
    const column = (r: (typeof movement)[number]) => (load.carriesTreasure ? r.withTreasure : r.withoutTreasure);
    const matches = load.movement === null ? [] : movement.filter((r) => column(r) === load.movement);
    const worn = matches.length === 1 ? matches[0]! : null;
    if (load.over) lead.push(`${tierWords(load)}: ${outOf(load.load, load.capacity)} coins’ weight.`);
    const carrying = load.carriesTreasure ? 'carrying treasure' : 'not carrying treasure';
    const where = worn ? `${armourName(worn.armour)}, ${carrying}` : `${carrying.charAt(0).toUpperCase()}${carrying.slice(1)}`;
    lead.push(load.movement ? `${where}: ${load.movement}.` : `${where}.`);
    if (movement.length > 0)
      tables.push({
        title: 'Movement by armour',
        head: ['Armour', 'Speed', 'With treasure'],
        rows: movement.map((r) => [armourName(r.armour), r.withoutTreasure, r.withTreasure]),
        marked: worn ? movement.indexOf(worn) : -1,
      });
    // A suit its book makes lighter to carry (al-1, #2448): why the row is not the one it is worn in.
    for (const suit of load.carriesAs ?? []) lines.push({ label: 'Armour', words: `${suit.name}, carries as ${suit.as === 'none' ? 'no armour' : suit.as}.` });
    // The GM's switch as stored; a host that doesn't pass it still tells the GM's call: the load differs from the pack's.
    const suggested = load.treasureSuggested ?? load.carriesTreasure;
    const gmSwitch = treasure ? treasure.gmSwitch : load.carriesTreasure !== suggested ? load.carriesTreasure : null;
    lines.push({ label: 'Treasure', words: `${load.carriesTreasure ? 'Carrying treasure' : 'Not carrying treasure'}: ${treasureWhy(suggested, gmSwitch)}.` });
    if (load.capacity !== null) lines.push({ label: 'Limit', words: `${num(load.capacity)} coins’ weight of treasure.${bonusWords(load.bonuses, 'coin', 'the limit')}` });
  } else if (load.bands) {
    if (load.over) lead.push(`${tierWords(load)}.`);
    lead.push(load.bands.map((b) => `${b.name}: ${outOf(b.load, b.capacity)} slots.`).join(' '));
    // Only the band that sets the speed has its table (of-6, 2026-11-20, as frame M2h draws it); the other's count
    // stays in the first line and on the bar.
    for (const b of speedBands(load.bands, load.setsSpeed ?? null)) {
      // The band's levels as they stand for this carrier, raised by what adds room (the same as its own tier).
      const tiers = raisedTiers(b.tiers, b.added);
      tables.push(levelsTable(`${heading} by slots ${b.name.toLowerCase()}`, tiers, { head: 'Slots filled', of: slotsFilled(tiers) }, b.step, { is: b.over, words: load.overMax }));
    }
    const setter = load.bands.find((b) => b.id === load.setsSpeed);
    lines.push(setter ? { label: 'Sets your speed', words: `${setter.name}: the slower of the two counts.` } : { label: 'Your speed', words: 'The slower of the two counts.' });
    const stowed = load.bands.find((b) => b.id === 'stowed');
    if (load.bonuses && load.bonuses.length > 0 && stowed?.capacity != null)
      lines.push({ label: 'Limit', words: `${stowed.name}: ${num(stowed.capacity)} slots.${bonusWords(load.bonuses, 'slot')}` });
  } else {
    const coin = load.mode === 'coin';
    // The levels as they stand for this carrier, raised by what adds room: the same calculation as the load's tier,
    // so the bold row, the first line and the table agree.
    const tiers = raisedTiers((coin ? rules?.coin : rules?.slot)?.tiers ?? [], load.added ?? 0);
    const words = tierWords(load);
    lead.push(`${words ? `${words}: ` : ''}${outOf(load.load, load.capacity)} ${coin ? 'coins’ weight' : 'slots'}.`);
    if (tiers.length > 0)
      tables.push(
        levelsTable(`${heading} by ${coin ? 'weight' : 'slots'}`, tiers, { head: 'Up to', of: (t) => `${num(t.max)} ${coin ? 'coins' : 'slots'}` }, levelIndex(tiers, load.tier), {
          is: load.over,
          words: load.overMax,
        }),
      );
    // The limit is the first line's "of 1,600" and the table's last row: said again only to name what raises it (fb-3).
    if (load.capacity !== null && load.bonuses && load.bonuses.length > 0)
      lines.push({ label: 'Limit', words: `${num(load.capacity)} ${coin ? 'coins' : 'slots'}.${bonusWords(load.bonuses, coin ? 'coin' : 'slot')}` });
    // The pack that named the levels, when the setting named none (fx2-17, frame 72-A2): "from your Reed Marches homebrew pack."
    const namesFrom = (coin ? rules?.coin : rules?.slot)?.namesFrom;
    if (namesFrom) lines.push({ label: 'Level names', words: `from your ${namesFrom}${/\bpack$/i.test(namesFrom) ? '' : ' pack'}.` });
    // Small gear's weight (#1133 B, K1; Francis, 2026-12-17: "behind i"): here, no longer under the bar.
    if (coin && rules?.coin?.miscGearCoin) lines.push({ label: SMALL_GEAR, words: `counts as ${num(rules.coin.miscGearCoin)} coins’ weight.` });
  }
  return { lead, tables, lines };
}

/**
 * The burden's levels, as a pop-up (tfb-4, 2026-11-19; frame M2h of december/26, approved 2026-11-19): titled by the burden's heading (fx2-15: the pack's word, else "Encumbrance"; "Level names" when another pack named the levels, fx2-17),
 * a figure explained (band 2, the shared `BreakdownSheet`). Where the character stands; the levels as a book table
 * with the character's own row in bold (the first line says it too, so bold is never the only sign); what sets the
 * limit when something raises it; the source; each level said once, in the table, with no lines under it (fb-3). Three kinds of load: by coins' weight, by
 * slots (with bands, only the band that sets the speed, of-6), and
 * armour's movement table with the line on treasure. The GM's "Switch on / Switch off" stays on the bar, or here (`switchHere`).
 */
export function BurdenSheet({
  load,
  rules,
  from,
  treasure,
  heading = rules?.heading ?? BURDEN_HEADING,
  onClose,
  switchHere = false,
  preview = false,
}: {
  load: CarriedLoad;
  /** The pack's rules: the levels by weight or slots, armour's table. Bands carry their own levels. */
  rules: EncumbranceRules | null;
  from: string[];
  treasure?: TreasureControl;
  /** The burden's heading (fx2-15): the title and the tables' captions; the rules' own, else "Encumbrance". */
  heading?: string;
  onClose: () => void;
  /** The GM's "Switch on / Switch off" stands here, for a tile that is one tap whole (the Pack page's, until #1885). */
  switchHere?: boolean;
  /** The gallery's open card in place. */
  preview?: boolean;
}) {
  if (load.mode === 'none') return null;
  const { lead, tables, lines } = burdenParts(load, rules, treasure, heading);
  return (
    <BreakdownSheet title={heading} source={from.length > 0 ? from.join(', ') : null} onClose={onClose} preview={preview}>
      <div className="burden-sheet">
        {lead.map((line, i) => (
          <p key={`${i}:${line}`} className="reading">
            {line}
          </p>
        ))}
        {tables.map((t, n) => (
          <BookTable key={`${n}:${t.title}`} title={t.title} head={t.head} rows={t.rows} marked={t.marked} markedSpoken=", yours" wordsColumn={0} titleStart />
        ))}
        {switchHere && load.mode === 'armour' && treasure?.onSwitch && <TreasureSwitchLine load={load} treasure={treasure} />}
        {lines.map((l, i) => (
          <BookLine key={`${i}:${l.label}`} label={l.label}>
            {l.words}
          </BookLine>
        ))}
      </div>
    </BreakdownSheet>
  );
}
