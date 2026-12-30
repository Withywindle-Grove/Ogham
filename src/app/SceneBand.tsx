// The Scene's step and session buttons and its facts row (plan docs/plans/dec-9-the-whole-scene.md rows S1, S4 and S9;
// page 16 of the December mockups, approved 2026-11-14, st-1 to st-8). Parts only: they draw what they're given and say
// what was tapped; SceneTime decides the words (sceneTop.ts) and the accent (sceneWaiting.tsx, accentOwner). The band
// that held them, its date line, its fold and Depart went with the new Scene (scene-build SB2, SB18; #1693).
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
// Nothing here is the GM's alone: the players' Scene uses the same parts with the facts it may read.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import type { Fact, FactLine } from '../modules/expedition/sceneTop.ts';
import { ENCOUNTER_MARK } from './encounterMark.ts';
import { BookFacesScope, Dialog } from '../ui/Dialog.tsx';
import { DiceWords, DieGlyph, dieOf } from '../ui/dice.tsx';
import { Icon, StepIcon, WeatherSymbol } from '../ui/icons.tsx';
import { SyncTag, WarningSign } from '../ui/parts.tsx';
import { RuleText } from '../ui/RuleText.tsx';
import './SceneBand.css';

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
 * An icon button beside Next turn (S2, st-4): read aloud by its words, never the accent. A blocked one stays tappable
 * and says why (the caller's tap).
 */
export function BandTool({ label, icon, onTap }: { label: string; icon: ReactNode; onTap: () => void }) {
  return (
    <button type="button" className="button-secondary scene-band__tool" aria-label={label} title={label} onClick={onTap}>
      {icon}
    </button>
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
const FACT_ICON: Record<Exclude<Fact['id'], 'check' | 'weather'>, string> = { light: 'light', rest: 'rest', part: 'time' };

/** A fact's whole words, as its tile's accessible name: the tile may cut its value and small line (tv-1), this never does. */
export function factName(fact: Fact): string {
  // Weather with none to say (`NO_WEATHER`) is its word alone.
  if (fact.value === fact.label) return fact.label;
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
  const named = fact.die ? dieOf(fact.die) : null;
  // The weather's roll due: its die stands in the icon's place, not in the small line.
  const weatherDie = fact.id === 'weather' ? named : null;
  const die = weatherDie ? null : named;
  const valueRef = useOneLineFit(fact.value);
  return (
    <button
      type="button"
      className={`scene-fact scene-fact--${fact.state} scene-fact--${fact.id}`}
      style={shift ? ({ '--fact-shift': shift } as CSSProperties) : undefined}
      // The whole value and small line, always (tv-1), and what the tap does where it opens something other than the
      // fact's own rule (the part of the day: Advance time).
      aria-label={factName(fact)}
      onClick={onOpen}
    >
      <span className="scene-fact__icon">
        {fact.id === 'check' ? <Icon name={ENCOUNTER_MARK} size={24} /> : fact.id === 'weather' ? weatherDie ? <DieGlyph die={weatherDie} size={24} /> : <WeatherSymbol name={fact.icon} size={24} /> : <StepIcon name={FACT_ICON[fact.id]} size={24} />}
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
