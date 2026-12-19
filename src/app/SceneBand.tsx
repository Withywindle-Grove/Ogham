// The Scene's band and facts row (plan docs/plans/dec-9-the-whole-scene.md rows S1, S4 and S9; page 16 of the
// December mockups, approved 2026-11-14, st-1 to st-8). Parts only: they draw what they're given and say what was
// tapped; SceneTime decides the words (sceneTop.ts) and the accent (sceneWaiting.tsx, accentOwner).
//   SceneBand: the session line in small capitals (the GM's "Session 4." a quiet link to the number, FX2-14), the heading (the one heading that opens the procedure, fl-5), the
//     date line (the season's icon, the date in small capitals, the light left; itself the tap while the date is
//     unset, st-2), an optional quiet line under it ("Resumed: …"), then `actions` (S2's icon buttons and Next turn,
//     or Start / Resume session) and `menu` (⋯, S3's) at its right. On a phone the actions drop under the date.
//     `fold` (p2p-20; page 24, TF1, TF1b): the fold mark (`FoldButton`; sf-18, page 44, PS2 and EN1: the chevron, up
//     open and down folded), after a thin rule beside Next turn, then the menu button last (F3 a, Francis 2026-11-25;
//     plan dec-scene-quickfix Q3; on a phone at the heading's right, as TF1b); folded, each due fact is one small line
//     under the date.
//   NextTurnButton: the hourglass and the mode's one unit ("Next turn"; mc-57).
//   SessionButton: Start or Resume (the session) in Next turn's place, with the campfire (ic-4, S17).
//   FactsRow: Weather, Light, Rest, Encounter check (S4), four across, two by two on a phone; during an expedition
//     fewer than four stand centred, each at the width it has with four (`.scene-facts--few`; F7 a, F11 a, Francis
//     2026-11-25; plan dec-scene-quickfix Q4; on a phone two by two, a third taking the row's width, F11 a, page 44
//     PS3 A); a fact's value keeps to
//     one line (mc-39b; tv-1 as corrected by the lead, 2026-11-15): one step smaller where it would overrun its tile
//     (never under 16), then cut with an ellipsis; its small line is one line, cut the same way; the whole of both is
//     in the tile's accessible name and its sheet. Due takes the warm edge, a Light fact in the dark the cool glow and
//     the warning sign (st-5); a tap opens the fact (its rule or its sheet). No row with no facts (before the first
//     session).
//   FactSheet: a player's tap on a fact (plan dec-9-the-players-scene P10; page 18, PL8, approved 2026-11-14, ap-10):
//     the fact's own state as labelled lines, then "The rule" in the book's format with its source, where the
//     player's copy of the setting has words for it; nothing to run.
// Nothing here is the GM's alone: the players' top (S15) uses the same parts with the facts it may read. The GM's band
// is one row since #1385 (pp93-1, gpp-3 to gpp-5; 93-18C): it gives no session line, no date line and no fold, which
// stand in the Menu bar (SceneBarWords.tsx), and during an expedition it draws no facts row.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import type { Fact, FactLine } from '../modules/expedition/sceneTop.ts';
import type { SetIconName } from '../ui/iconSet.ts';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { DiceWords, DieGlyph, dieOf } from '../ui/dice.tsx';
import { Icon, StepIcon, WeatherSymbol } from '../ui/icons.tsx';
import { SyncTag, ValueReturn, WarningSign } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import './SceneBand.css';

export interface DateLine {
  /** The season's icon from the set, or none. */
  icon: SetIconName | null;
  /** "14 Reedmonth", or "Day 14". */
  words: string;
  /** The season's word, said after the date (", spring") on a tablet; a phone leaves it to the icon (T8a). */
  season?: string | null;
  /** "2 hours of light left.", or none (no daylight rule). */
  light: string | null;
  /** While the date is unset (st-2): the whole line is the tap, "Day 1. Set the date". */
  onSet?: () => void;
}

/**
 * The top's fold (p2p-20; page 24, TF1 and TF1b, approved 2026-11-18: a framed square like the band's other buttons;
 * its mark the chevron since sf-18, page 44). The caller hides what folds (the facts and the strip); the
 * band itself never folds. `due`: the facts that still show, one line each, while folded.
 */
export interface TopFold {
  open: boolean;
  onToggle: () => void;
  due: readonly Fact[];
}

export function SceneBand({
  over = null,
  overLink = null,
  heading,
  onHeading,
  date = null,
  under = null,
  actions,
  menu = null,
  fold = null,
  returnedAt = 0,
  rootRef,
}: {
  /** The session line; none on the GM's band, whose session line is the Menu bar's (gpp-3; 93-18C). */
  over?: string | null;
  /**
   * The GM's session number as a quiet link before `over` (FX2-14; page 72, 72-G2): "Session 4.", underlined as "Set
   * the date" is, 44 px tall, read aloud "Session 4. Change the number". None on the players' band.
   */
  overLink?: { words: string; label: string; onTap: () => void } | null;
  heading: string;
  /** Opens the procedure (fl-5): the heading is then a button. */
  onHeading?: () => void;
  /** The date line; none on the GM's band, whose date is the Menu bar's (gpp-3; 93-18C). */
  date?: DateLine | null;
  under?: string | null;
  actions: ReactNode;
  menu?: ReactNode;
  /** The fold mark, between the actions and the menu button (on a phone at the heading's right), or none. */
  fold?: TopFold | null;
  /**
   * When the time shown at the GM's tap went back (DC4, #887; pst-8, 80-C4): the heading and the date fade once (0:
   * never).
   */
  returnedAt?: number;
  /** The band's own box (FB-6): the GM's header folds once the page has scrolled past it (headerFold.tsx). */
  rootRef?: (el: HTMLDivElement | null) => void;
}) {
  const due = fold && !fold.open ? fold.due.filter(isDue) : [];
  const line = date && (
    <>
      <span className="scene-band__date">
        {date.icon && <Icon name={date.icon} size={18} />}
        <ValueReturn at={returnedAt}>
          {date.season ? (
            <>
              {/* The date whole on a tablet; on a phone the icon carries the season (T8a): one of the two shows. */}
              <span className="scene-band__date-whole">{`${date.words}, ${date.season}`}</span>
              <span className="scene-band__date-short">{date.words}</span>
            </>
          ) : (
            date.words
          )}
        </ValueReturn>
      </span>
      {date.onSet ? <span className="scene-band__set">. Set the date</span> : date.light && <span className="scene-band__light">{date.light}</span>}
    </>
  );
  return (
    <div ref={rootRef} className="scene-band">
      <div className="scene-band__words">
        {(over || overLink) && (
          <p className="scene-band__over">
            {overLink && (
              <button type="button" className="scene-band__over-link" aria-label={overLink.label} aria-haspopup="dialog" onClick={overLink.onTap}>
                {overLink.words}
              </button>
            )}
            {overLink && over ? ` ${over}` : over}
          </p>
        )}
        <h2 className="scene-band__heading">
          {onHeading ? (
            <button type="button" className="scene-band__heading-button" aria-haspopup="dialog" onClick={onHeading}>
              <ValueReturn at={returnedAt}>{heading}</ValueReturn>
            </button>
          ) : (
            <ValueReturn at={returnedAt}>{heading}</ValueReturn>
          )}
        </h2>
        {date?.onSet ? (
          <button type="button" className="scene-band__date-line scene-band__date-line--tap" onClick={date.onSet}>
            {line}
          </button>
        ) : (
          date && <p className="scene-band__date-line">{line}</p>
        )}
        {/* TF1 C, TF1b C: folded, a due fact still shows, one small line each under the date (and the light). */}
        {due.length > 0 && (
          // Plain text, not a live region: it appears already filled when the GM folds, where a live region would often
          // say nothing (the review of #1048); the fold mark's expanded state is announced.
          <div className="scene-band__due">
            {due.map((f) => (
              <p key={f.id} className="scene-band__due-line">
                {f.warn && <WarningSign size={16} />}
                {dueWords(f)}
              </p>
            ))}
          </div>
        )}
        {under && <p className="scene-band__under">{under}</p>}
      </div>
      <div className="scene-band__actions">
        {actions}
        {!fold && menu}
      </div>
      {/* Q3 (F3 a): with the fold mark, the menu stands after it, the band's last button, in the eye's order and the
          Tab key's. */}
      {/* sf-18 (PS2 C, EN1): a thin rule sets the fold mark apart from the band's actions; none where the band has no
          action (the players' top, sf-11, PS1 and PS2 A: the mark alone at the band's right). */}
      {fold && actions && <span className="scene-band__rule" aria-hidden="true" />}
      {fold && <FoldButton open={fold.open} onToggle={fold.onToggle} />}
      {fold && menu && <div className="scene-band__menu">{menu}</div>}
    </div>
  );
}

/**
 * The top's fold mark (p2p-20; sf-18, page 44, PS2 A, C and D, EN1, approved 2026-11-26): a framed square of the band's
 * height with the chevron, pointing up while the top is open and down while folded, named for what a tap does, with
 * its expanded state. A part of its own: the GM's band draws it after its thin rule, and the players' top (sf-11)
 * draws the same one.
 */
export function FoldButton({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const name = open ? 'Fold the top away' : 'Show the top';
  return (
    <button type="button" className="button-secondary scene-band__fold" aria-expanded={open} aria-label={name} title={name} onClick={onToggle}>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={24} />
    </button>
  );
}

/** A fact that needs the GM: due (the warm edge) or a Light fact in the dark (st-5). */
export function isDue(fact: Fact): boolean {
  return fact.state !== 'quiet';
}

/** The values that already name their fact (sceneTop.ts: lightFact, restFact), by the fact's id. */
const NAMES_ITS_FACT: Partial<Record<Fact['id'], readonly string[]>> = { light: ['No light'], rest: ['Rest due', 'Rest day'] };

/**
 * A due fact's one line in the folded band (TF1 C; the words ruled by Francis, 2026-11-19: "Yes, those words"): the
 * value alone where it is one that names its fact ("No light", "Rest due", "Rest day"), else the label first
 * ("Weather: To roll", "Light: Group 2 dark", "Rest: Group 1 due"). Decided by the fact's id and these known values,
 * never by the value's words, so a group named "Lightfoot" still reads "Light: Lightfoot dark".
 */
export function dueWords(fact: Fact): string {
  return NAMES_ITS_FACT[fact.id]?.includes(fact.value) ? fact.value : `${fact.label}: ${fact.value}`;
}

/** Next turn (mc-57): the hourglass and the mode's one unit; one tap, Undo in the toast. In town it reads "Advance time" (ic-5). */
export function NextTurnButton({ label, accent, onTap }: { label: string; accent: boolean; onTap: () => void }) {
  return (
    <button type="button" className={`${accent ? 'button-primary' : 'button-secondary'} scene-band__next`} onClick={onTap}>
      <Icon name="hourglass" size={24} />
      {label}
    </button>
  );
}

/**
 * Depart (S5, ic-5; page 16, T4): the journey icon; opens the Depart sheet. The accent in town, plain in downtime. Its
 * caller shows it only while a session runs (p2p-4; page 24, DP2): with none, or a paused one, Start or Resume alone.
 */
export function DepartButton({ label, accent, onTap }: { label: string; accent: boolean; onTap: () => void }) {
  return (
    <button type="button" className={`${accent ? 'button-primary' : 'button-secondary'} scene-band__next scene-band__depart`} aria-haspopup="dialog" onClick={onTap}>
      <Icon name="journey" size={24} />
      {label}
    </button>
  );
}

/** The band's three marks. */
export type BandMark = 'camp' | 'encounter' | 'leave';

/**
 * Each mark's whole name, read aloud, and its short word (sf-18; page 44, PS2 D), keyed by the mark, not by its words:
 * each word is part of its name, so the button read aloud by the name holds the word it shows.
 */
const BAND_MARKS: Readonly<Record<BandMark, { label: string; word: string }>> = {
  camp: { label: 'Make camp', word: 'Camp' },
  encounter: { label: 'Encounter check', word: 'Encounter' },
  leave: { label: 'Leave the dungeon', word: 'Leave' },
};

/**
 * The band's icon buttons (S2, st-4; page 16, T6b): Make camp, Encounter check, Leave the dungeon. Read aloud by their
 * words; 52 px squares; never the accent. From the band's words line (1180 px wide, sf-18; `SceneBand.css`) each shows
 * its short word at the right of its mark ("Camp", "Encounter", "Leave"), as the stacked button since #1130; narrower,
 * the mark alone.
 * `BandTools` holds them left of Next turn on a tablet and on a row of their own under the date on a phone (T8a). A
 * blocked one stays tappable and says why (the caller's tap).
 */
export function BandTool({ mark, icon, onTap }: { mark: BandMark; icon: ReactNode; onTap: () => void }) {
  const { label, word } = BAND_MARKS[mark];
  return (
    <button type="button" className="button-secondary scene-band__tool" aria-label={label} title={label} onClick={onTap}>
      {icon}
      <span className="scene-band__tool-word">{word}</span>
    </button>
  );
}

/** The row of icon buttons; nothing at all with none to show. */
export function BandTools({ children }: { children: ReactNode }) {
  const shown = (Array.isArray(children) ? children : [children]).some(Boolean);
  if (!shown) return null;
  return (
    <div className="scene-band__tools" role="group" aria-label="Quick actions">
      {children}
    </div>
  );
}

/**
 * Start or Resume, in Next turn's place (st-2): the campfire beside the one word (ic-4; page 16, T3a, T3b, T8c; S17).
 * Read aloud by its whole name, "Start session" or "Resume session", which holds the word it shows.
 */
export function SessionButton({ resume, accent, onTap }: { resume: boolean; accent: boolean; onTap: () => void }) {
  return (
    <button
      type="button"
      className={`${accent ? 'button-primary' : 'button-secondary'} scene-band__next`}
      aria-label={resume ? 'Resume session' : 'Start session'}
      onClick={onTap}
    >
      <Icon name="campfire" size={24} />
      {resume ? 'Resume' : 'Start'}
    </button>
  );
}

/** Each fact's line icon; the Encounter check's is the set's crossed swords (`ENCOUNTER_MARK`). */
const FACT_ICON: Record<Exclude<Fact['id'], 'check'>, string> = { weather: 'weather', light: 'light', rest: 'rest', part: 'time' };

/** A fact's whole words, as its tile's accessible name: the tile may cut its value and small line (tv-1), this never does. */
export function factName(fact: Fact): string {
  return [`${fact.label}: ${fact.value}.`, fact.sub, fact.tap].filter(Boolean).join(' ');
}

/**
 * tv-1 (as corrected, 2026-11-15): whether the value overruns its one line at the tile's large size; where it does, the
 * value's words take `data-fit="smaller"` (one step down the type scale, set in SceneBand.css; never under 16). Past
 * that the line is cut with an ellipsis by the style alone. Measured again whenever the tile's size or the fonts change.
 */
function useOneLineFit(value: string) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    const fit = () => {
      if (!live) return;
      delete el.dataset.fit;
      if (el.scrollWidth > el.clientWidth + 1) el.dataset.fit = 'smaller';
    };
    fit();
    const tile = el.closest('.scene-fact') ?? el;
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    watch?.observe(tile);
    void document.fonts?.ready.then(fit);
    return () => {
      live = false;
      watch?.disconnect();
    };
  }, [value]);
  return ref;
}

/** One fact: its icon, label, value and small line, each kept to one line (tv-1); the whole tile is the tap that opens it. */
export function FactTile({ fact, onOpen, shift = 0, waiting = false }: { fact: Fact; onOpen: () => void; shift?: number; waiting?: boolean }) {
  const die = fact.die ? dieOf(fact.die) : null;
  const valueRef = useOneLineFit(fact.value);
  return (
    <button
      type="button"
      className={`scene-fact scene-fact--${fact.state} scene-fact--${fact.id}`}
      style={shift ? ({ '--fact-shift': shift } as CSSProperties) : undefined}
      // The whole value and small line, always (tv-1), and what the tap does where it opens something other than the
      // fact's own rule (the part of the day: Advance by…).
      aria-label={factName(fact)}
      onClick={onOpen}
    >
      <span className="scene-fact__icon">
        {fact.id === 'check' ? <Icon name={ENCOUNTER_MARK} size={24} /> : fact.icon ? <WeatherSymbol name={fact.icon} size={24} /> : <StepIcon name={FACT_ICON[fact.id]} size={24} />}
      </span>
      <span className="scene-fact__label label">{fact.label}</span>
      <span className="scene-fact__value">
        {fact.warn && (
          <span className="scene-fact__warn">
            <WarningSign size={20} />
          </span>
        )}
        <span ref={valueRef} className="scene-fact__value-text">
          {fact.value}
        </span>
      </span>
      {(fact.sub || waiting) && (
        <span className="scene-fact__sub">
          {die && <DieGlyph die={die} size={16} />}
          {fact.sub && <span className="scene-fact__sub-text">{fact.sub}</span>}
          <SyncTag waiting={waiting} />
        </span>
      )}
    </button>
  );
}

/**
 * Q4 (F7 a, F11 a): how far each of `count` tiles moves, in tracks, so that the row's last line, where it is not
 * full, stands centred in a grid of `columns` tracks. A full line, and every line above the last, moves 0. Pure.
 */
export function lastLineShifts(count: number, columns: number): number[] {
  const shifts = Array.from({ length: count }, () => 0);
  if (columns < 1) return shifts;
  const onLast = count % columns;
  if (onLast === 0) return shifts;
  for (let i = count - onLast; i < count; i++) shifts[i] = (columns - onLast) / 2;
  return shifts;
}

/**
 * The tracks the facts row's grid makes today (auto-fill at a fact's width), read from the grid itself, and again when
 * its width or any tile's width (the text size) changes; 0 where the browser gives no tracks (tests without layout).
 * `tiles` names the tiles held (their ids): when a fact comes or goes the row watches the tiles it now holds, never one
 * that has gone (the review of #110).
 */
function useGridColumns(on: boolean, tiles: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [columns, setColumns] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !on) return;
    const measure = () => {
      const tracks = getComputedStyle(el).gridTemplateColumns.split(' ').filter((t) => t.endsWith('px'));
      setColumns(tracks.length);
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    for (const tile of el.children) watch?.observe(tile);
    return () => watch?.disconnect();
  }, [on, tiles]);
  return { ref, columns };
}

/**
 * The facts row (S4): nothing at all with no facts. Between expeditions (`centred`) the few facts at a tile's width,
 * centred (T4, T5). During an expedition fewer than four keep the grid's tracks, so each tile is as wide as with
 * four, and the last line that is not full is moved to the row's middle (`.scene-facts--few`, Q4); on a phone the
 * style moves nothing (two by two, as built; ⚑ 1 of plan dec-scene-quickfix).
 */
export function FactsRow({
  facts,
  onOpen,
  centred = false,
  waiting,
}: {
  facts: readonly Fact[];
  onOpen: (id: Fact['id']) => void;
  centred?: boolean;
  /** The facts whose values wait for a read after the GM's advance (DC4, #887; pst-2, 80-C2): each gets the waiting tag. */
  waiting?: ReadonlySet<Fact['id']>;
}) {
  const few = !centred && facts.length > 0 && facts.length < 4;
  const { ref, columns } = useGridColumns(few, facts.map((f) => f.id).join(' '));
  if (facts.length === 0) return null;
  const shifts = few ? lastLineShifts(facts.length, columns) : [];
  return (
    <div ref={ref} className={`scene-facts${centred ? ' scene-facts--centred' : ''}${few ? ' scene-facts--few' : ''}`} role="group" aria-label="Scene facts">
      {facts.map((f, i) => (
        <FactTile key={f.id} fact={f} onOpen={() => onOpen(f.id)} shift={shifts[i] ?? 0} waiting={waiting?.has(f.id) ?? false} />
      ))}
    </div>
  );
}

/**
 * A player's tap on a fact (PL8): the app's centred pop-up in the book's faces, the fact's state as labelled lines (the
 * book's labelled line, as the Weather sheet's), then "The rule" in the book's format with its source. No rule where the
 * player's copy of the setting has no words for it (or keeps them for the GM): the state alone. Light's rule is a
 * labelled line of its own under the state (`ruleLines`, pp-15), not the book-format rule.
 */
export function FactSheet({
  title,
  lines,
  rule,
  ruleLines = null,
  onClose,
  foot = null,
  step = null,
}: {
  title: string;
  lines: readonly FactLine[];
  rule: readonly RuleBlock[];
  /** Labelled lines drawn by the caller under the state (Light's "The rule.", pp-15: words with link marks). */
  ruleLines?: ReactNode;
  onClose: () => void;
  /** The pop-up's one act at its foot (Light's "Light", PL8). */
  foot?: ReactNode;
  /**
   * A step inside the same card (Light's "Which light?", the audit of #86): its title and body in place of the fact's,
   * with Back ‹ in the head; Back and Escape go back to the fact, the one ✕ closes the whole pop-up.
   */
  step?: { title: string; body: ReactNode; onBack: () => void } | null;
}) {
  if (step)
    return (
      <BookFacesScope.Provider value>
        <Dialog label={step.title} onClose={onClose} onBack={step.onBack} onEscape={step.onBack}>
          {step.body}
        </Dialog>
      </BookFacesScope.Provider>
    );
  return (
    <BookFacesScope.Provider value>
      <Dialog label={title} onClose={onClose}>
        <div className="fact-sheet">
          {lines.map((line, i) => (
            <p key={i} className="book-line">
              <span className="book-label">{line.label}</span>
              {line.words && <DiceWords>{line.words}</DiceWords>}
            </p>
          ))}
          {ruleLines}
          {rule.length > 0 && (
            <>
              <h3 className="book-subhead">The rule</h3>
              <RuleText blocks={rule} />
            </>
          )}
        </div>
        {foot}
      </Dialog>
    </BookFacesScope.Provider>
  );
}
