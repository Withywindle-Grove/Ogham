// Small shared parts from the component inventory (docs/06 "Components"; conventions ruled 2026-10-25). Each is
// built once here and composed by screens; the gallery (gallery.html) shows every one in every state.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { useTabState } from './tabShown.ts';
import { flushSync } from 'react-dom';
import './parts.css';
import { hasStepIcon, Icon, StepIcon, type IconName } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import { installBusyGuard } from './busyGuard.ts';
import { Embers, embersAsCounts, type EmberKind } from './Embers.tsx';

// Every screen imports these parts, so a busy button ignores a second tap everywhere (never disabled, 06).
installBusyGuard();

/**
 * A name's source in a one-line place (sn-1, plan dec-1-creation 1d as the lead corrected it, words rule 11): " (from
 * <pack>)" after an entry's name, only where another pack has an entry of the same kind and name (`namesakeSource`,
 * src/modules/library/namesakes.ts). Nothing without one. The space before it is where a long name wraps: the bracket
 * moves down whole, never split inside a word. A list row shows its own quiet line instead (`PickRow`'s `from`).
 */
export function NameFrom({ from }: { from: string | null | undefined }) {
  if (!from) return null;
  return (
    <>
      {' '}
      <span className="name-from">(from {from})</span>
    </>
  );
}

/**
 * The warning sign (plan m5b-creation-final-drafts A4; replaces the plain ▲): a triangle with "!" drawn in the
 * text's colour, decorative (the words beside it carry the meaning). 18 px by default, beside 14 px words.
 */
export function WarningSign({ size = 18 }: { size?: number }) {
  return (
    <svg className="warning-sign" viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5" />
      <circle cx="12" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/**
 * The sign with its words (A4): bold, in the warning colour, the sign first. Marks a closed row, a pick that needs
 * the GM's approval, something over its limit, being offline. Never colour alone: the shape and the words carry it.
 */
export function WarningLine({ children }: { children: ReactNode }) {
  return (
    <span className="warning-line">
      <WarningSign />
      <span>{children}</span>
    </span>
  );
}

/** A semantic note: the warning sign, ✕ danger, ⓘ info. Never colour alone: the shape and the words carry it. */
export function Note({ tone, children }: { tone: 'warning' | 'danger' | 'info'; children: ReactNode }) {
  const said = tone === 'warning' ? 'Warning' : tone === 'danger' ? 'Problem' : 'Note';
  return (
    <p className={`note note--${tone}`}>
      <span className="note__shape" aria-hidden="true">
        {tone === 'warning' ? <WarningSign /> : tone === 'danger' ? '✕' : 'ⓘ'}
      </span>
      <span className="visually-hidden">{said}: </span>
      <span>{children}</span>
    </p>
  );
}

/**
 * ⓘ: opens its explanation (the only place explanations live on play screens). `said`: its spoken name in place of
 * "About <label>", where the line it holds is its name (`InfoWords`; page 75's redraw, D6).
 */
export function InfoButton({ label, onOpen, said }: { label: string; onOpen: () => void; said?: string }) {
  return (
    <button type="button" className="info-button" aria-label={said ?? `About ${label}`} onClick={onOpen}>
      <span aria-hidden="true">ⓘ</span>
    </button>
  );
}

/**
 * Tap line, the value variant (ct3-9, ct3-11, 2026-11-03): a value on the full sheet that opens how it's worked out
 * or its entry. A control border marks it tappable (06: tappable things have one); 44 px tall; the screen reader
 * hears "<label> <value>: how it's worked out" or "<value>: open its entry". `pill`: one of several values in a row
 * (a character's languages), each its own chip.
 */
export function TapValue({ children, label, onTap, pill = false }: { children: ReactNode; label: string; onTap: () => void; pill?: boolean }) {
  return (
    <button type="button" className={pill ? 'chip tap-value tap-value--pill' : 'tap-value'} aria-label={label} onClick={onTap}>
      {children}
    </button>
  );
}

/**
 * Close (tf-8, 2026-11-03): one bare ✕ at the top right of every sheet, pop-up and full-screen view, a 44 px tap area,
 * named "Close" for screen readers. Escape and a swipe down still close where they did.
 */
export function CloseButton({ onClose, className }: { onClose: () => void; className?: string }) {
  return (
    <button type="button" className={className ? `close-button ${className}` : 'close-button'} aria-label="Close" data-close="" onClick={onClose}>
      <span aria-hidden="true">✕</span>
    </button>
  );
}

/**
 * Whether a row of answers stands as the vertical list (ButtonRow's `answers`): a name that doesn't fit its share of
 * the row on one line turns it into the list. Measured on open, on a resize, as the names change and once the
 * webfonts are in; a list goes back to the row only when the row gets wider than where it gave up (so the two never
 * flip each other).
 */
function useAnswerList(on: boolean, names: string): [RefObject<HTMLDivElement | null>, boolean] {
  const ref = useRef<HTMLDivElement>(null);
  // The names the row gave up on: new names start as a row again.
  const [listFor, setListFor] = useState<string | null>(null);
  const list = listFor === names;
  const gaveUpAt = useRef<number | null>(null);
  // Whether the row gave up while the webfonts were still loading: a fallback font's wider names are not the row's.
  const gaveUpLoading = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    let open = true;
    const measure = () => {
      if (!open) return;
      const width = el.clientWidth;
      if (list) {
        if (gaveUpAt.current !== null && width > gaveUpAt.current + 0.5) setListFor(null);
        return;
      }
      // A name overflows by a whole pixel or more: WebKit rounds the two widths apart by one where a name fits.
      if ([...el.children].some((b) => b.scrollWidth > b.clientWidth + 1)) {
        gaveUpAt.current = width;
        gaveUpLoading.current = typeof document !== 'undefined' && document.fonts?.status === 'loading';
        setListFor(names);
      }
    };
    // Once the webfonts are in: a list chosen while they loaded tries the row again; else measure as on a resize.
    const fontsIn = () => {
      if (!open) return;
      if (list && gaveUpLoading.current) {
        gaveUpLoading.current = false;
        gaveUpAt.current = null;
        setListFor(null);
        return;
      }
      measure();
    };
    measure();
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    size?.observe(el);
    void (typeof document !== 'undefined' ? document.fonts?.ready.then(fontsIn) : undefined);
    return () => {
      open = false;
      size?.disconnect();
    };
  }, [on, list, names]);
  return [ref, list];
}

/** A choice whose options all fit one row at Standard text size (otherwise use a vertical list). */
export function ButtonRow<T extends string>({
  label,
  options,
  value,
  onChange,
  small = false,
  sides = false,
  even = false,
  grid = false,
  tick = false,
  answers = false,
  joined = false,
  reaction = false,
}: {
  label: string;
  /**
   * `range` and `meaning`: a reaction row's two lines of words (the `reaction` variant only). `icon`: the option's icon
   * from the app's set, at the left of its word (09 `la-1130-icon-left`; training's Alone and With a mentor, #1330).
   */
  options: { value: T; label: string; range?: string; meaning?: string | null; icon?: IconName | SetIconName }[];
  value: T | null;
  onChange: (value: T) => void;
  /** The small secondary size (still 44 px tall): the Magic section's tabs when full size would take more than two rows (sr-4). */
  small?: boolean;
  /** The two-sided switch (ds-1d): the sides joined, the chosen one marked by the selected wash, the accent edge and a bold name, no tick. */
  sides?: boolean;
  /** Variant **even** (with `sides`; #1680; page 97, 97-G11 and 97-G47): the sides equal parts of the row's whole width, a line between them. */
  even?: boolean;
  /**
   * Variant **grid** (fx2-24; page 72, 72-G1, P5): two equal columns of buttons 8 px apart, each 44 px tall or more, a
   * name wrapping inside its button; an odd last one alone at the left; the chosen one the selected wash, edge and a bold name.
   */
  grid?: boolean;
  /** The chosen one says ✓ before its name: a pick-one in a setting's chapter (december/57, 57-5). */
  tick?: boolean;
  /**
   * Variant **answers** (the encounter's sheets, enc-2; page 65, 65-3, 65-5 A and B, 65-13 A): each option is an answer
   * that acts at once, never a pressed choice; one row of equal buttons where every name fits on one line, else **the
   * vertical list**, one answer under another the row's whole width, a long name wrapping (B19). Measured in the row.
   */
  answers?: boolean;
  /**
   * Variant **joined answers** (with `answers`; the encounter's sheets, #1678; page 97, 97-G14 and 97-G16): the answers one
   * pill, a line between. Without `answers`, **joined choice** (Start expedition's Way of exploring, #1695; 97-G55): the same
   * pill for a choice, the chosen one the selected wash, a 2 px edge and a bold name; the vertical list where a name does not fit.
   */
  joined?: boolean;
  /**
   * Variant **reaction rows** (with `answers`; the encounter's Reaction sheet, EN3b; page 97, 97-G17, #1678): always the
   * vertical list, each answer its range at the left, then its result in bold and its meaning on one line of words.
   */
  reaction?: boolean;
}) {
  const [listRef, measuredList] = useAnswerList((answers || joined) && !reaction, options.map((o) => o.label).join('\u0000'));
  const list = measuredList || reaction;
  if (answers && reaction) {
    return (
      <div className="button-row button-row--answers button-row--list button-row--reaction" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" className="button-secondary" aria-label={[o.range, o.label, o.meaning].filter(Boolean).join(', ')} onClick={() => onChange(o.value)}>
            <span className="button-row__range">{o.range}</span>
            <span className="button-row__words">
              <span className="button-row__result">{o.label}</span>{' '}
              {o.meaning && <span className="button-row__meaning">{o.meaning}</span>}
            </span>
          </button>
        ))}
      </div>
    );
  }
  if (answers || joined) {
    return (
      <div ref={listRef} className={`button-row button-row--answers${joined ? ' button-row--joined' : ''}${list ? ' button-row--list' : ''}`} role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} type="button" className="button-secondary" aria-pressed={answers ? undefined : value === o.value} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className={`button-row${sides ? ` button-row--switch${even ? ' button-row--even' : ''}` : grid ? ' button-row--grid' : ''}`} role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={small ? 'button-secondary button-secondary--small' : 'button-secondary'} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {tick && value === o.value && <span aria-hidden="true">✓ </span>}
          {o.icon && <Icon name={o.icon} size={20} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * − N +, whole numbers between min and max; the number is tabular so it doesn't jitter. A step past a limit stays
 * tappable (never greyed): at a limit it never calls `onChange` (#1474), and `onLimit` (bq3-4; required) says why (`LimitStepper` does it for a caller with no form of its own).
 * Variant **figure stepper** (G-208, ex-3; mockup december/29 X1–X5): `figure` shows what the count makes in the
 * middle (a skill's figure in its pack's style, "2-in-6", "5+") in place of the count itself; the count still steps.
 * Variant **changed** (#1844; page 99, 99-P28, P29): `was`, the figure before, struck through, and the new one in the accent.
 */
export function Stepper({ label, value, min, max, onChange, onLimit, figure, was, fromPlus = false }: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** A step tapped at the limit ('min' or 'max'): the caller says why (hard rule 10). */
  onLimit: (side: 'min' | 'max') => void;
  /** The figure variant: the words shown between − and + in place of the count. */
  figure?: string;
  /** The changed variant: the figure before this one. */
  was?: string;
  /** Variant "From a plus" (100-P21): at 0 it is the + alone, "Add <label>"; the count and − come with the first tap. */
  fromPlus?: boolean;
}) {
  const plus = useRef<HTMLButtonElement>(null);
  const alone = fromPlus && value === 0;
  const step = (by: number) => {
    if (by < 0 && value <= min) return onLimit('min');
    if (by > 0 && value >= max) return onLimit('max');
    const next = Math.min(max, Math.max(min, value + by));
    // The − goes with the last one: the focus stays on the row, on its +.
    if (fromPlus && next === 0) plus.current?.focus({ preventScroll: true });
    onChange(next);
  };
  return (
    <div className={`stepper${figure === undefined ? '' : ' stepper--figure'}${fromPlus ? ' stepper--from-plus' : ''}${alone ? ' stepper--alone' : ''}`} role="group" aria-label={label}>
      {/* #1133 R3-51 (Francis, 2026-12-19): − and + drawn as icons, as on the HP box (I3). */}
      {!alone && (
        <>
          <button type="button" className="stepper__step" aria-label={`Less ${label}`} onClick={() => step(-1)}>
            <Icon name="minus" size={20} />
          </button>
          <output className="stepper__value" aria-live="polite">
            {was === undefined ? (
              (figure ?? value)
            ) : (
              <>
                <s className="stepper__was">
                  <span className="visually-hidden">was </span>
                  {was}
                </s>{' '}
                <span className="stepper__now">{figure ?? value}</span>
              </>
            )}
          </output>
        </>
      )}
      <button ref={plus} type="button" className="stepper__step" aria-label={`${alone ? 'Add' : 'More'} ${label}`} onClick={() => step(1)}>
        <Icon name="plus" size={20} />
      </button>
    </div>
  );
}

/**
 * The typed stepper (cw-11, mockup creation/12): − [number] + where the number is a field that can be typed into as
 * well as stepped (a score, starting coin, an age). The words stay the caller's: `value` is the text in the box,
 * `onChange` gets what was typed, `onStep` a tap on − or + (the caller decides the limits and says why at one, never
 * greyed). `label` names the field and the buttons for a screen reader ("Lower Muscle", "Raise Muscle").
 */
export function TypedStepper({
  id,
  label,
  value,
  onChange,
  onStep,
  placeholder,
  wide = false,
  describedBy,
  average = false,
  joined = false,
}: {
  id?: string;
  label: string;
  /** The id of the hint or caption that goes with the box, read out with it (follow-up E). */
  describedBy?: string;
  value: string;
  onChange: (text: string) => void;
  onStep: (by: 1 | -1) => void;
  placeholder?: string;
  /** A wider box for a number of four digits or more (starting coin). */
  wide?: boolean;
  /** The average stepper's untouched look (final drafts A5): the number in the lighter weight, muted. */
  average?: boolean;
  /** Variant **joined** (page 100, 100-P23): −, the number and + inside one edge, as wide as its caller makes it. */
  joined?: boolean;
}) {
  return (
    // No group name of its own: the box already carries `label`, and a second element named the same would make
    // "the field labelled Muscle" ambiguous (the caller's tile or row names the group).
    <span className={joined ? 'typed-stepper typed-stepper--joined' : 'typed-stepper'}>
      {/* #1133 R3-51 (Francis, 2026-12-19): − and + drawn as icons, as on the HP box (I3). */}
      <button type="button" className="button-secondary typed-stepper__step" aria-label={`Lower ${label}`} onClick={() => onStep(-1)}>
        <Icon name="minus" size={20} />
      </button>
      <input
        id={id}
        className={`typed-stepper__input${wide ? ' typed-stepper__input--wide' : ''}${average ? ' typed-stepper__input--average' : ''}`}
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        aria-describedby={describedBy}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <button type="button" className="button-secondary typed-stepper__step" aria-label={`Raise ${label}`} onClick={() => onStep(1)}>
        <Icon name="plus" size={20} />
      </button>
    </span>
  );
}

/**
 * A toggle button that stays pressed while on (M5 gate B10, first for Keep lit, which went in #1132; Stacks uses it): a secondary button whose pressed look is the
 * state (filled with ink, never colour alone); `glow` adds the lit-light glow while pressed.
 */
export function ToggleButton({ label, on, onChange, glow = false }: { label: string; on: boolean; onChange: (on: boolean) => void; glow?: boolean }) {
  return (
    <button type="button" className={glow ? 'button-secondary toggle-button toggle-button--glow' : 'button-secondary toggle-button'} aria-pressed={on} onClick={() => onChange(!on)}>
      {label}
    </button>
  );
}

/**
 * An on/off toggle (ds-1, ds-1a, ds-1b; frame B of december/05-03, picked by ds-1c): the name at the left and the track at the right, the
 * whole row one 44 px target. No "On"/"Off" words: the knob's place and its mark (a cross off, a tick on) carry the
 * state with the Selected wash and a soft glow when on; a screen reader hears the name, "switch" and its state.
 * Variant **bare switch** (tg-1, frame P1 of december/14): the track alone, a 44 px target, its name read aloud only,
 * where the row beside it already says what it turns (a light's lit or out).
 * Variant **favoured switch** (MP-6 #994; page 84, 84-N2b): on, the track glows gold (`--glow-favoured`), the patron's
 * favour; the GM's "Favoured" in the patron's pop-up.
 * Variant **boxed switch** (#1680; page 97, 97-G24): the row in a box of its own, the name bold, for switches side by side.
 */
export function Switch(
  props: { on: boolean; onChange: (on: boolean) => void; favoured?: boolean; boxed?: boolean } & ({ label: ReactNode; bare?: false } | { label: string; bare: true }),
) {
  const { on, onChange } = props;
  const className = `switch${props.bare ? ' switch--bare' : ''}${props.favoured ? ' switch--favoured' : ''}${props.boxed ? ' switch--boxed' : ''}`;
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={props.bare ? props.label : undefined} className={className} onClick={() => onChange(!on)}>
      {!props.bare && <span className="switch__name">{props.label}</span>}
      <span className="switch__track" aria-hidden="true">
        <span className="switch__thumb" data-mark={on ? 'tick' : 'cross'}>
          <Icon name={on ? 'tick' : 'cross'} size={14} />
        </span>
      </span>
    </button>
  );
}

/** The three positions of the stock toggle: in stock, not in stock, or not decided today ("?"). */
export type StockToggleState = 'in' | 'out' | 'undecided';

/**
 * The three-position toggle (tn-4; page 19 frame TW8f, approved in the stock table, ap-13; town row TC9, carried from
 * the stack's W9a): a thing's "Stocked?" for the day. The knob rests in the middle with "?" until flipped; at the left
 * with the cross (not in stock); at the right with the tick, the wash and the accent edge (in stock): a mark for each,
 * never colour alone. The left half always means out, the right half always means in; a tap on the side it is already
 * on does nothing; it is not dragged. Back to "?" only by Undo in the toast after a flip, or by the table's Reset
 * (TW8f). Each half is a 44 px target with 8 px between them, over the Switch's own 52 by 28 track and knob (one look).
 * Spoken as a group of two choices, not a switch: "<thing>, stocked today: not decided", then "Not in stock" and "In
 * stock"; one tab stop, the arrow keys moving between the halves without choosing. It writes nothing itself: the
 * caller's `onChange` does.
 */
export function StockToggle({ thing, state, onChange }: { thing: string; state: StockToggleState; onChange: (answer: 'in' | 'out') => void }) {
  const pick = (answer: 'in' | 'out') => {
    if (state !== answer) onChange(answer);
  };
  // The radio group's keys: one stop in the tab order (the chosen half, else the left one); the arrow keys move between
  // the halves without choosing (a choice writes the day's stock); Space or Enter chooses.
  const outHalf = useRef<HTMLButtonElement>(null);
  const inHalf = useRef<HTMLButtonElement>(null);
  const move = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    (document.activeElement === inHalf.current ? outHalf : inHalf).current?.focus();
  };
  return (
    <span className="stock-toggle" data-state={state} role="radiogroup" aria-label={`${thing}, stocked today${state === 'undecided' ? ': not decided' : ''}`} onKeyDown={move}>
      <button ref={outHalf} type="button" role="radio" aria-checked={state === 'out'} tabIndex={state === 'in' ? -1 : 0} aria-label="Not in stock" className="stock-toggle__half stock-toggle__half--out" onClick={() => pick('out')} />
      <span className="switch__track" aria-hidden="true">
        <span className="switch__thumb" data-mark={state === 'undecided' ? 'undecided' : state === 'in' ? 'tick' : 'cross'}>
          {state === 'undecided' ? '?' : <Icon name={state === 'in' ? 'tick' : 'cross'} size={14} />}
        </span>
      </span>
      <button ref={inHalf} type="button" role="radio" aria-checked={state === 'in'} tabIndex={state === 'in' ? 0 : -1} aria-label="In stock" className="stock-toggle__half stock-toggle__half--in" onClick={() => pick('in')} />
    </span>
  );
}

/**
 * The eye (ds-2): a bare 44 px button, no box and no word. An open eye when a thing is shown to the players, a closed eye
 * with lashes when it is hidden; read aloud as a switch with the caller's label ("Shown to the players") and its state.
 * The crossed eye ('eye-off') is kept for one meaning only, the GM's alone, and is never this toggle.
 */
export function EyeToggle({ label, shown, onChange }: { label: string; shown: boolean; onChange: (shown: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={shown} aria-label={label} className="eye-toggle" data-eye={shown ? 'open' : 'shut'} onClick={() => onChange(!shown)}>
      <Icon name={shown ? 'eye' : 'eye-shut'} size={28} />
    </button>
  );
}

/** A small tappable chip. An action chip ("−1", "All 6") is outlined; only a toggle chip (a filter) passes `pressed`. */
export function Chip({ children, onClick, pressed, label, className }: { children: ReactNode; onClick: () => void; pressed?: boolean; label?: string; className?: string }) {
  return (
    <button type="button" className={className ? `chip ${className}` : 'chip'} aria-pressed={pressed} aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}

/** One trait as a chip shows it (tc-2): its name, its uses as dots, a drawback, a later level; `label` for screen readers. */
export interface TraitChipItem {
  key: string;
  name: string;
  /** One dot per use at this level; 0 for none. */
  uses: number;
  /** How many are spent, a ring each (as the use dots show them); 0 or left out for none. */
  spent?: number;
  drawback: boolean;
  /** The level it starts at, when not reached yet. */
  laterLevel: number | null;
  /** "Steady flame, 1 use a day": the chip's name for a screen reader (": open its entry" is added). */
  label: string;
}

/**
 * The traits as chips (tc-1 … tc-4, 2026-11-04): a small heading per source, then its chips wrapping several to a row
 * (8 px apart, 44 px tall, left-aligned; a chip wider than the panel takes its own row). Inside a chip, after the name:
 * its uses as plain embers (lsc-6; the chip's label says "1 of 3 left"), ", drawback", and ", lv N" in the quiet colour
 * for a level not reached yet (words, never colour alone). Each opens its entry. A group past `fold` chips shows "+ N more", which shows them all. One component for the
 * full sheet and the sheet beside the Player screen (tc-4).
 */
export function TraitChips({
  groups,
  onOpen,
  fold = 12,
}: {
  groups: { id: string; title: string; chips: TraitChipItem[] }[];
  onOpen: (key: string) => void;
  fold?: number;
}) {
  // Back to its start when its tab hides, as when a tab change unmounted it (useTabState; the review of PR 906).
  const [all, setAll] = useTabState<string[]>(() => []);
  return (
    <div className="trait-chips">
      {groups.map((group) => {
        const folded = !all.includes(group.id) && group.chips.length > fold;
        const shown = folded ? group.chips.slice(0, fold) : group.chips;
        return (
          <div key={group.id} className="trait-chips__group" role="group" aria-label={group.title}>
            <h3 className="trait-chips__title">{group.title}</h3>
            <div className="trait-chips__row">
              {shown.map((chip) => (
                <Chip key={chip.key} className="chip--trait" label={`${chip.label}: open its entry`} onClick={() => onOpen(chip.key)}>
                  {chip.name}
                  {chip.uses > 0 && <Embers left={chip.uses - Math.min(chip.uses, chip.spent ?? 0)} spent={Math.min(chip.uses, chip.spent ?? 0)} kind="plain" />}
                  {chip.drawback && <span className="chip__note">, drawback</span>}
                  {chip.laterLevel !== null && <span className="chip__note chip__note--quiet">{`, lv ${chip.laterLevel}`}</span>}
                </Chip>
              ))}
              {folded && (
                <Chip className="chip--trait" label={`Show ${group.chips.length - fold} more ${group.title} traits`} onClick={() => setAll((a) => [...a, group.id])}>
                  {`+ ${group.chips.length - fold} more`}
                </Chip>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * A chip with ✕ (fl-3): something set, shown by its name; the tap takes it off ("Reed ✕" on a watch). `label` is the
 * screen reader's words for the tap ("Take Reed off the 1st watch"). The ✕ is the shape, so it never relies on colour.
 */
export function RemoveChip({ children, label, onRemove }: { children: ReactNode; label: string; onRemove: () => void }) {
  return (
    <button type="button" className="chip chip--remove" aria-label={label} onClick={onRemove}>
      {children} <span aria-hidden="true">✕</span>
    </button>
  );
}

/**
 * The tick-confirm (06 Components, S17-7): "Mark Weary on: ✓ Ash ✓ Wren" — each name a toggle chip, ticked or not,
 * then one confirm. With nobody ticked the confirm still answers, saying so (never a disabled button).
 */
export function TickConfirm({
  label,
  options,
  ticked,
  onChange,
  confirm,
  onConfirm,
}: {
  label: string;
  options: { id: string; label: string }[];
  ticked: readonly string[];
  onChange: (ticked: string[]) => void;
  confirm: string;
  onConfirm: () => void;
}) {
  const labelId = useId();
  return (
    <div className="tick-confirm">
      <p className="tick-confirm__label" id={labelId}>
        {label}
      </p>
      <div className="tick-confirm__chips" role="group" aria-labelledby={labelId}>
        {options.map((o) => {
          const on = ticked.includes(o.id);
          return (
            <Chip key={o.id} pressed={on} onClick={() => onChange(on ? ticked.filter((t) => t !== o.id) : [...ticked, o.id])}>
              {`${on ? '✓ ' : ''}${o.label}`}
            </Chip>
          );
        })}
      </div>
      <button type="button" className="button-primary" onClick={onConfirm}>
        {confirm}
      </button>
    </div>
  );
}

/**
 * **Pinned mark, before the name** (frame P1 of december/14: "★ Shortbow", "★ Horn charge"): on the Player screen's At
 * hand the star leads the pinned thing's name. A screen reader hears the name first, then "pinned", so the row is still
 * found by its name.
 */
export function PinnedName({ children }: { children: ReactNode }) {
  return (
    <>
      <span className="pinned-mark" aria-hidden="true">
        <Icon name="star-filled" size={14} />
      </span>
      {children}
      <span className="visually-hidden">, pinned</span>
    </>
  );
}

/**
 * **Pinned mark** (plan C; dec-13 C8): the small filled star alone at the start of a pinned thing's line, an item's,
 * a trait's or a spell's; a screen reader hears "pinned". On the Player screen's At hand it leads the name instead
 * (`PinnedName`).
 */
export function PinnedMark() {
  return (
    <span className="pinned-mark">
      <Icon name="star-filled" size={14} />
      <span className="visually-hidden">pinned, </span>
    </span>
  );
}

/**
 * **Spark** (MG-4 #1034; pt-25; page 85, frames 85-A1 and 85-F1b, approved 2026-12-10): the blue crystal before a magic
 * item's name, on its row and its sheet, where `markerOf` says its viewer knows it is magic. Hidden from a screen
 * reader: the row's line says "Magic" in words.
 */
export function Spark() {
  return (
    <span className="spark">
      <Icon name="crystal-shine" size={20} />
    </span>
  );
}

/**
 * **Pinned block** and **Pinned row** (row P3 of plans/test-feedback-2026-11-19; page 28, frames M4a to M4f, approved
 * 2026-11-20; euf-5, pg28-6): a pinned ability or trait in the Player tab's right column's list, as a box around its
 * one List row. `block`: one with something to do (its uses), the weapon in hand's ink edge, its row with Use and the
 * pips; else a row, the same box with a thin edge, its row the name and a chevron. Blocks and rows share one left edge,
 * width, corner and gap, so the list reads as one stack.
 */
export function PinnedBox({ block = false, children }: { block?: boolean; children: ReactNode }) {
  return <div className={block ? 'pinned-box pinned-box--block' : 'pinned-box'}>{children}</div>;
}

/**
 * **Pin star** (plan C; dec-13 C8): the pin in the head of a thing's sheet beside ✕, a toggle: empty "Pin to top",
 * filled and washed "Unpin" (`aria-pressed`). An item's, a trait's and a spell's (the Magic tab, pss-6) sheet.
 */
export function PinStar({ pinned, onToggle, name, of, className }: {
  pinned: boolean;
  onToggle: () => void;
  /** The thing's name, where several stars share a screen (the Pack tab's rows, LR-6): "Pin Flask of oil". */
  name?: string;
  /** The thing's name in the label, where stars stand in a list ("Pin Mend wounds to top"; RC-5). */
  of?: string;
  className?: string;
}) {
  const label = name ? `${pinned ? 'Unpin' : 'Pin'} ${name}` : of ? (pinned ? `Unpin ${of}` : `Pin ${of} to top`) : pinned ? 'Unpin' : 'Pin to top';
  return (
    <button type="button" className={className ? `close-button pin-star ${className}` : 'close-button pin-star'} aria-pressed={pinned} aria-label={label} onClick={onToggle}>
      <Icon name={pinned ? 'star-filled' : 'star'} size={22} />
    </button>
  );
}

/**
 * A List row's value (06, List row): the words at the right, never wrapping, with the value's mark (a skill's die
 * glyph) before them (ch-1) or inside them at `markAt` (tfs-3); with `figure`, the Sheet row's figure. `ListRow` draws
 * it; a chance's figure placed outside the row's own place uses it too, so it reads one way everywhere: at the end of a
 * Pinned block's second line and in an ability's Roll line (plf-8, plf-9; page 53). With `said`, a screen reader hears
 * that in place of the words ("5 or more on d6" for "5+ on d6"). Nothing when there is no value.
 */
export function RowValue({ value, lead, markAt = 0, figure = false, said }: { value: ReactNode; lead?: ReactNode; markAt?: number; figure?: boolean; said?: string }) {
  if (value === undefined || value === null || value === '') return null;
  // The mark inside the words (tfs-3) when a place is given in a value in words; else before them (ch-1). The words keep
  // their spaces, so what is read and copied is the value whole; the row's gap draws the space beside the mark.
  const at = lead && typeof value === 'string' && markAt > 0 && markAt < value.length ? markAt : 0;
  const className = `${figure ? (isWordFigure(value) ? 'list-row__value list-row__value--figure list-row__value--word' : 'list-row__value list-row__value--figure') : 'list-row__value'}${lead ? ' list-row__value--lead' : ''}`;
  return (
    <span className={className} {...(said ? { role: 'img', 'aria-label': said } : {})}>
      {at > 0 && typeof value === 'string' ? (
        <>
          {value.slice(0, at)}
          {lead}
          {value.slice(at)}
        </>
      ) : (
        <>
          {lead}
          {value}
        </>
      )}
    </span>
  );
}

/**
 * A list row (plan m5b-players-screens-standard A2, the mockup's rows): its words at the left (a name, and a quiet line
 * under it), a value at the right where it has one, then either the row's own action (a button: Cast, Use, Fire), or a
 * chevron when the row opens something. With an action, a tap on the words still opens the row's sheet; a row that
 * only opens is one button, the chevron inside it. Rows sit in a `RowList`, a rule between each. Never "›".
 */
export function ListRow({
  title,
  sub,
  value,
  lead,
  valueLead,
  valueMarkAt,
  action,
  actionLabel,
  actionIcon,
  onAction,
  onOpen,
  openLabel,
  chevron = true,
  openIcon,
  apart = false,
  figure = false,
  control,
  label = false,
  icon,
  start,
}: {
  /**
   * A control before the row's own tap, its own 44 px target (the Magic tab's pin star at a spell row's start; loop 9a,
   * RC-5; mt-38 finding 5, 84-A1): a sibling of the row's button, never inside it.
   */
  start?: ReactNode;
  /**
   * The **Stepper row** variant (Prepare, dec-8 C; mockup magic/06): a control at the right edge in place of the
   * action or chevron (the spell's − N + `Stepper`); a tap on the words still opens the row's sheet. Long words wrap
   * beside it.
   */
  control?: ReactNode;
  /** Set apart below its list as its own card: an item's sheet's Drop, destructive and last (plan C). */
  apart?: boolean;
  /**
   * The **Sheet row** variant (the full sheet's Skills, Abilities, Traits; plan m5b-sheet-revised A2): the Skill row
   * with its chevron where the row opens something (ch-1), the name 16 px at the left, the figure large in Garamond at the right (a word figure smaller).
   */
  figure?: boolean;
  /**
   * The **label** variant: the title is a field's label ("Source", "Set by", "Log" on a status's sheet), the value in the
   * line under it. Inside the book's type it keeps 16 px where a plain row's title takes 20 (the lead's ruling, pq-1).
   */
  label?: boolean;
  title: ReactNode;
  sub?: ReactNode;
  value?: ReactNode;
  /** A mark before the words (a pinned item's star). */
  lead?: ReactNode;
  /**
   * A mark before the value (ch-1; frame P1 of december/14): a skill's die glyph beside its odds. Decorative: the value's
   * words name the roll. The value stays the words alone, so its size (a word figure) and what is heard don't change.
   */
  valueLead?: ReactNode;
  /**
   * Where the value's mark sits inside the value's words, as a place in them (tfs-3, page M1 of 2026-11-19): a skill
   * rolled the target or higher reads "5+ on", the die's glyph, "d6", so its value "5+ on d6" puts the mark at 6. Absent
   * or 0: before the value (ch-1). Only for a value in words; what is heard and the figure's size stay the words'.
   */
  valueMarkAt?: number;
  /**
   * The **icon column** variant (the Reminders sheet, page 16 T6, `.rrow`): an icon alone in its own column at the left,
   * no ring, centred on the text block; the name bold and its muted line under it, both to the icon's right. Decorative:
   * hidden from a screen reader (the words say it).
   */
  icon?: ReactNode;
  /** The row's own action's word; with `onAction`. */
  action?: string;
  /** What a screen reader hears for the action ("Use Bird friend"). */
  actionLabel?: string;
  /**
   * The **icon action** variant (ic-2; the Magic tab's Cast): the action is the shared `StackedButton`, this icon beside
   * its word, in place of the small word button. Rows without it (Use, Fire) are unchanged.
   */
  actionIcon?: SetIconName;
  onAction?: () => void;
  /** Opens the row's sheet (its breakdown, its rules, the item). */
  onOpen?: () => void;
  /** What a screen reader hears for the row's open tap, when the words alone don't say it. */
  openLabel?: string;
  /** False for a row that acts at once (a sheet's "Light it"): no chevron. */
  chevron?: boolean;
  /**
   * The **give** variant (fx3-14; page 77, 77-E1 and 77-I2): the row ends with this icon in place of the chevron, the
   * open palm on a thing that can be given. Decorative, as the chevron is: the words say it.
   */
  openIcon?: SetIconName;
}) {
  const words = (
    <span className="list-row__text">
      <span className="list-row__title">
        {lead}
        {title}
      </span>
      {sub && <span className="list-row__sub">{sub}</span>}
    </span>
  );
  const end = <RowValue value={value} figure={figure} {...(valueLead ? { lead: valueLead } : {})} {...(valueMarkAt ? { markAt: valueMarkAt } : {})} />;
  // What a screen reader hears for the row: its words in order, a comma between, unless the caller names it.
  const said = openLabel ?? ([title, sub, value].every((p) => p === undefined || typeof p === 'string' || typeof p === 'number') ? [title, sub, value].filter((p) => p !== undefined && p !== '').join(', ') : undefined);
  if (control) {
    return (
      <div className="list-row list-row--action list-row--control">
        {onOpen ? (
          <button type="button" className="list-row__body" aria-label={said} onClick={onOpen}>
            {words}
            {end}
          </button>
        ) : (
          <span className="list-row__body list-row__body--still">
            {words}
            {end}
          </span>
        )}
        <span className="list-row__action">{control}</span>
      </div>
    );
  }
  if (action && onAction) {
    return (
      <div className="list-row list-row--action">
        {start}
        {onOpen ? (
          <button type="button" className="list-row__body" aria-label={said} onClick={onOpen}>
            {words}
            {end}
          </button>
        ) : (
          <span className="list-row__body list-row__body--still">
            {words}
            {end}
          </span>
        )}
        {actionIcon ? (
          <StackedButton icon={actionIcon} label={action} aria-label={actionLabel} className="list-row__action" onClick={onAction} />
        ) : (
          <button type="button" className="button-secondary button-secondary--small list-row__action" aria-label={actionLabel} onClick={onAction}>
            {action}
          </button>
        )}
      </div>
    );
  }
  if (onOpen) {
    return (
      <div className={`${apart ? 'list-row list-row--apart' : figure ? 'list-row list-row--figure' : 'list-row'}${label ? ' list-row--label' : ''}${icon ? ' list-row--icon' : ''}`}>
        {start}
        <button type="button" className="list-row__body" aria-label={said} onClick={onOpen}>
          {icon && (
            <span className="list-row__icon" aria-hidden="true">
              {icon}
            </span>
          )}
          {words}
          {end}
          {chevron && (
            <span className={openIcon ? 'list-row__chevron list-row__chevron--icon' : 'list-row__chevron'} aria-hidden="true">
              <Icon name={openIcon ?? 'chevron'} size={openIcon ? 24 : 20} />
            </span>
          )}
        </button>
      </div>
    );
  }
  return (
    <div className={`${figure ? 'list-row list-row--figure' : 'list-row'}${label ? ' list-row--label' : ''}${icon ? ' list-row--icon' : ''}`}>
      <span className="list-row__body list-row__body--still">
        {/* The icon column on a row that opens nothing (the import's result, B14; page 24, IM1b): a tick, or its place kept empty. */}
        {icon && (
          <span className="list-row__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        {words}
        {end}
      </span>
    </div>
  );
}

/**
 * Rows one under another, a hairline rule between each and above the first (the mockup's `.list`). `dotted`: the full
 * sheet's rows (the Sheet row variant), a dotted rule under each and none above the first.
 */
export function RowList({ label, dotted = false, children }: { label?: string; dotted?: boolean; children: ReactNode }) {
  return (
    <div className={dotted ? 'row-list row-list--dotted' : 'row-list'} role={label ? 'group' : undefined} aria-label={label}>
      {children}
    </div>
  );
}

/**
 * One at-times line under a tile's figure (pp-24; frames 42-29 and 64-A1): the number to use when the bonus holds, then
 * its words ("11", "vs venom"; "16", "in the dark"). `heard` is what a screen reader hears in the tile's label in place
 * of the words ("against venom"), so a short word on screen is heard whole (pp-15).
 */
export interface AtTimesLine {
  number: string;
  words: string;
  heard?: string;
}

/** The at-times lines as a tile's label says them: ", 11 against venom, 9 against marsh-rot" (empty for none). */
export const atTimesHeard = (lines: readonly AtTimesLine[] = []): string => lines.map((l) => `, ${l.number} ${l.heard ?? l.words}`).join('');

/** A static value tile (stats, saves): tinted, no border, because it isn't tappable. */
export function StatTile({
  label,
  value,
  caption,
  atTimes = [],
  onTap,
  tapLabel,
  small = false,
}: {
  label: string;
  value: ReactNode;
  caption?: string;
  /**
   * The **at-times line** variant of the caption (pp-24; 06, Type's one exception under 14 px): under the figure and
   * any caption, last, a line a bonus that holds only at times, the number in ink and a no-break space before its
   * muted words ("11 vs venom"); a Save tile's and the Armour class tile's alike, one rule (`.stat-tile__at-times`).
   */
  atTimes?: readonly AtTimesLine[];
  /**
   * The **Save tile** and **Score tile** variants (plan m5b-players-screens-standard B, D): a narrow tile, five or six
   * to a row, the label wrapping between words onto as many lines as it needs (never "…", never inside a word), the
   * value 20 px.
   */
  small?: boolean;
  /** The tappable variant (ruled 2026-10-26): a tap explains how the figure is worked out. */
  onTap?: () => void;
  /** What a screen reader hears for the tappable variant ("Hit points 9 of 14: how it's worked out"). */
  tapLabel?: string;
}) {
  const inside = (
    <>
      <span className="stat-tile__label">{label}</span>
      {/* A word figure ("Medium", "Literate") in a Score tile draws at 16 px (R3-6, mockup creation/final/12). */}
      <span className={small && isWordFigure(value) ? 'stat-tile__value stat-tile__value--word' : 'stat-tile__value'}>{value}</span>
      {caption && (caption.includes(SEPARATOR) ? <TileCaption text={caption} /> : <span className="stat-tile__caption">{caption}</span>)}
      {atTimes.length > 0 && (
        <span className="stat-tile__at-times">
          {atTimes.map((line, n) => (
            <span key={n} className="stat-tile__at-line">
              <span className="stat-tile__at-number">{line.number}</span>
              {'\u00a0'}
              {line.words}
            </span>
          ))}
        </span>
      )}
    </>
  );
  if (onTap)
    return (
      <button type="button" className={small ? 'stat-tile stat-tile--tap stat-tile--small' : 'stat-tile stat-tile--tap'} aria-label={tapLabel} onClick={onTap}>
        {inside}
      </button>
    );
  return <div className={small ? 'stat-tile stat-tile--small' : 'stat-tile'}>{inside}</div>;
}

/** Whether a tile's figure is words, not a number ("Medium", not "13", "+1", "−2", "1,500" or "—"). */
export const isWordFigure = (value: ReactNode): boolean => typeof value === 'string' && /\p{L}/u.test(value) && !/^[\s\d+\-−,.%/—]*[a-z]?$/i.test(value);

/** The separator between a caption's parts ("1d8 · CON +0"). */
const SEPARATOR = ', ';

/**
 * A caption with parts ("leather · shield · DEX +0"; Design, 2026-11-05, sheet order 4): on one line when it fits
 * the tile; when it doesn't, each part takes its own line and the separator goes, so no line starts or ends with
 * "·". Measured before paint, and again when the tile's width changes; the caption never widens its tile.
 */
export function TileCaption({ text }: { text: string }) {
  const parts = text
    .split(SEPARATOR)
    .map((p) => p.trim())
    .filter(Boolean);
  const ref = useRef<HTMLSpanElement>(null);
  const [stacked, setStacked] = useState(false);
  const [width, setWidth] = useState(0);
  // A new text, or a new width, tries one line again.
  const [tried, setTried] = useState({ text, width });
  if (tried.text !== text || tried.width !== width) {
    setTried({ text, width });
    setStacked(false);
  }
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || stacked || parts.length < 2) return;
    if (el.scrollWidth > el.clientWidth + 1) setStacked(true);
  }, [stacked, parts.length, tried]);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => setWidth(Math.round(el.clientWidth)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return (
    <span ref={ref} className={stacked ? 'stat-tile__caption stat-tile__caption--parts stat-tile__caption--stacked' : 'stat-tile__caption stat-tile__caption--parts'}>
      {stacked
        ? parts.map((part, n) => (
            <span key={n} className="stat-tile__part">
              {part}
            </span>
          ))
        : parts.join(SEPARATOR)}
    </span>
  );
}

/**
 * Stat tiles side by side: equal height, labels lined up at the top. The **wrap** variant (the full sheet's Combat
 * tiles, Design 2026-11-05): four across when its block has room, else two by two; a tile never runs past its block.
 */
export function StatRow({ children, wrap = false }: { children: ReactNode; wrap?: boolean }) {
  return wrap ? (
    <div className="stat-row-frame">
      <div className="stat-row stat-row--wrap">{children}</div>
    </div>
  ) : (
    <div className="stat-row">{children}</div>
  );
}

/**
 * A status symbol: its letter or icon, a ring that fills (left of `of`), a stack badge. Hidden timers show the
 * symbol without the fill. The screen reader hears "Exhausted, 2 stacks" or "Blessed, 3 turns left".
 */
export function StatusSymbol({
  name,
  symbol,
  left,
  of,
  unit = 'turns',
  stacks,
  warn,
  label,
}: {
  name: string;
  symbol?: string;
  left?: number | null;
  of?: number;
  unit?: string;
  stacks?: number;
  /** Low: the warning shape and colour (a light near its end). */
  warn?: boolean;
  /** What the screen reader hears, when the variant says it in its own words (the light symbol). */
  label?: string;
}) {
  const fraction = left != null && of ? Math.max(0, Math.min(1, left / of)) : null;
  const heard = label ?? [name, stacks && stacks > 1 ? `${stacks} stacks` : '', left != null ? `${left} ${unit} left` : '', warn ? 'running low' : ''].filter(Boolean).join(', ');
  return (
    <span className={`status-symbol${warn ? ' status-symbol--warn' : ''}`} role="img" aria-label={heard}>
      {/* The track always shows; a hidden timer (or none) is the track without its fill. */}
      <svg className="status-symbol__ring" viewBox="0 0 36 36" aria-hidden="true">
        <circle className="status-symbol__track" cx="18" cy="18" r="16" />
        {fraction !== null && <circle className="status-symbol__fill" cx="18" cy="18" r="16" pathLength={100} strokeDasharray={`${fraction * 100} 100`} />}
      </svg>
      <span className="status-symbol__mark" aria-hidden="true">
        {symbol ?? name.slice(0, 1)}
      </span>
      {warn && (
        // The warning sign (final drafts A4), in place of the plain ▲ (plan m5b-players-screens-standard A3).
        <span className="status-symbol__low" aria-hidden="true">
          <WarningSign size={12} />
        </span>
      )}
      {stacks && stacks > 1 && (
        <span className="status-symbol__stacks" aria-hidden="true">
          {stacks}
        </span>
      )}
    </span>
  );
}

/**
 * The light symbol (06 Components, M5-6, M5-8): the status symbol for a lit light, its ring in the lit-light glow
 * draining as it burns; at its warning (07 `warnAt`) the ring turns the warning colour and the ▲ shape shows. A light
 * that never runs out has the full ring.
 */
export function LightSymbol({ name, left, of, words, warn = false }: { name: string; left: number | null; of: number | null; words: string; warn?: boolean }) {
  const full = left === null || !of;
  return (
    <span className="light-symbol">
      <StatusSymbol name={name} symbol="✦" left={full ? 1 : left} of={full ? 1 : of} warn={warn} label={`${name}, lit, ${words}${warn ? ', running low' : ''}`} />
    </span>
  );
}

/**
 * A procedure step's or an event's symbol (the app's closed list, docs/07; placeholders until the icon family has
 * them): its first letter in a circle, named for screen readers. `current` gets the heavier ring, `done` fades and
 * carries a ✓, so neither leans on colour alone.
 */
export function StepSymbol({ symbol, label, state, small = false }: { symbol: string; label: string; state?: 'current' | 'done'; small?: boolean }) {
  // Icons over letters (M5 gate B11): the symbol's icon, or its letter where there's no clear icon.
  const mark = state === 'done' ? '✓' : hasStepIcon(symbol) ? <StepIcon name={symbol} size={small ? 14 : 18} /> : symbol === 'dot' ? '•' : symbol.slice(0, 1).toUpperCase();
  return (
    <span className={`step-symbol${state ? ` step-symbol--${state}` : ''}${small ? ' step-symbol--small' : ''}`} role="img" aria-label={state === 'done' ? `${label}, done` : label}>
      <span aria-hidden="true">{mark}</span>
    </span>
  );
}

/** Loading: skeleton rows (they hold still under reduced motion). */
export function SkeletonRows({ rows = 3, label = 'Loading' }: { rows?: number; label?: string }) {
  return (
    <div className="skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="skeleton__row" style={{ inlineSize: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

/** The offline pill and its variants (docs/06 "Offline and sync states"). */
export function OfflinePill({
  kind,
  waiting = 0,
  onOpen,
}: {
  kind: 'offline' | 'catching-up' | 'gm-offline' | 'read-only';
  waiting?: number;
  onOpen: () => void;
}) {
  const words =
    kind === 'offline'
      ? `Offline, ${waiting} waiting`
      : kind === 'catching-up'
        ? 'Catching up…'
        : kind === 'gm-offline'
          ? 'GM offline, time paused'
          : 'Read-only, other device running';
  // Waiting changes are a warning (▲); the rest is information (ⓘ). The full sentence opens on tap.
  const warn = kind === 'offline';
  return (
    <button type="button" className={`offline-pill${warn ? ' offline-pill--warning' : ''}`} onClick={onOpen}>
      <span aria-hidden="true">{warn ? <WarningSign /> : 'ⓘ'}</span>
      <span>{words}</span>
    </button>
  );
}

/** "waiting" on your own unsynced value; an age on someone else's older than 2 minutes. */
export function SyncTag({ waiting, ageMinutes }: { waiting?: boolean; ageMinutes?: number }) {
  if (waiting) return <span className="sync-tag sync-tag--waiting">waiting</span>;
  if (ageMinutes !== undefined && ageMinutes > 2) return <span className="sync-tag sync-tag--age">seen {ageMinutes} min ago</span>;
  return null;
}

/**
 * The fade on a value a refused or unanswered tap sent back (pst-8; page 71, A2 to A4, D4, P1): the press flash's tint
 * behind the value, fading to none over `--value-return`, once each time `at` changes (when it went back; 0: never).
 * No movement, no words; none under reduced motion; never on a silent go-back (pst-5), whose `at` the screen leaves 0;
 * never for a value that went back before the part was drawn.
 */
export function ValueReturn({ at, className, children }: { at: number; /** The value's own class: one span, no box added. */ className?: string; children: ReactNode }) {
  // A value that went back before this was drawn (a row drawn again, the screen opened later) does not fade again.
  const [atDraw] = useState(at);
  const fading = at > 0 && at !== atDraw;
  const classes = [className, fading ? 'value-return' : null].filter(Boolean).join(' ');
  return (
    <span key={fading ? at : 0} className={classes || undefined}>
      {children}
    </span>
  );
}

/**
 * How long a toast lasts, app-wide (page 92 part 2, ⚑ 8, 2026-12-17; was 5, tr-2; was 6, mm-6). Keep `--toast-time` in
 * tokens.css the same.
 */
export const TOAST_SECONDS = 3;

/**
 * An error toast's seconds (tr-15, page 92 part 2, ⚑ 8): its ordinary time, and twice that when its words take more
 * than two lines (3 and 6), never more. Every other toast keeps its time whatever its length. `lines` is read once,
 * when it appears (tr-16). A caller's own time (the gallery's still specimens, 600) doubles the same way.
 */
export function toastSeconds({ lines, error, seconds = TOAST_SECONDS }: { lines: number; error: boolean; seconds?: number }): number {
  return error && lines > 2 ? seconds * 2 : seconds;
}

/** How far a press on the toast moves, any way, before it is a swipe that closes it: one tap's width (`--tap`). */
const SWIPE_PX = 44;

/** How many lines the toast's words take as laid out now: their height over their line height (0 where nothing is laid out). */
function linesOf(words: HTMLElement): number {
  const style = window.getComputedStyle(words);
  const line = parseFloat(style.lineHeight);
  const height = words.getBoundingClientRect().height - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
  return line > 0 ? Math.round(height / line) : 0;
}

type Hold = 'pointer' | 'finger' | 'focus';

/**
 * The toast (one at a time, above the tab bar; la-6, 79-8 T1): a light card, a mark in a small disc, what happened in
 * bold and a muted line under it, Undo or the toast's action as a small button, and a draining bar. It lasts 3 seconds
 * (an error over two lines 6, never more) and holds while a mouse pointer is over it, a finger is down on its body, or
 * focus is inside it, going on with the time left (page 92 part 2, ⚑ 8; tr-15, tr-22). Any tap elsewhere, or a swipe
 * on it, closes it at once (⚑ 9); the tap elsewhere still does what it does. No close ✕ (tr-8). Under reduced motion
 * the bar holds still and fades over the toast's time (tr-10).
 */
export function Toast({
  text,
  onUndo,
  action,
  onDone,
  seconds = TOAST_SECONDS,
  error = false,
  warning,
  detail,
}: {
  text: string;
  /** The **second line** (pp-33; la-6): a muted line under the words, saying where or to whom (the split after damage). */
  detail?: string;
  /** The **warning** variant (K12, PK4b): a line of its own under the words, the warning sign first ("Over the limit: …"). */
  warning?: string;
  onUndo?: () => void;
  /**
   * The action variant (M5 step 7): one tap that does the obvious next thing instead of Undo, named for it ("Light
   * another", "Refill (2 left)"). With `onUndo` too it is the **action and Undo** variant (K7, frame PK10b, ap-7): the
   * action first, then Undo at the right ("Spend 4 herons" · Undo, after a purchase).
   */
  action?: { label: string; run: () => void };
  onDone: () => void;
  seconds?: number;
  /** Something went wrong or can't be done: announced at once, "Problem" first, the ✕ on a disc. */
  error?: boolean;
}) {
  const words = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const pressedAt = useRef<{ x: number; y: number } | null>(null);
  // Any tap elsewhere closes it (page 92 part 2, ⚑ 9); the tap is not taken from the page.
  useEffect(() => {
    const press = (e: PointerEvent) => {
      if (e.target instanceof Node && card.current?.contains(e.target)) return;
      onDone();
    };
    document.addEventListener('pointerdown', press, true);
    return () => document.removeEventListener('pointerdown', press, true);
  }, [onDone]);
  // The seconds are fixed when the toast appears (tr-16): the lines are counted once, before the timer starts.
  const [time, setTime] = useState<number | null>(null);
  const [holds, setHolds] = useState<ReadonlySet<Hold>>(() => new Set());
  const held = holds.size > 0;
  const left = useRef(0);
  useLayoutEffect(() => {
    const total = toastSeconds({ lines: words.current ? linesOf(words.current) : 0, error, seconds });
    left.current = total * 1000;
    setTime(total);
    // Counted once: a later change of words or width does not count again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (time === null || held) return;
    const started = Date.now();
    // A pause, or a new onDone, stops this run and keeps the time left; the next run goes on from there.
    const timer = window.setTimeout(onDone, left.current);
    return () => {
      window.clearTimeout(timer);
      left.current = Math.max(0, left.current - (Date.now() - started));
    };
  }, [time, held, onDone]);
  const hold = (by: Hold, on: boolean) =>
    setHolds((was) => {
      if (was.has(by) === on) return was;
      const next = new Set(was);
      if (on) next.add(by);
      else next.delete(by);
      return next;
    });
  const onButton = (target: EventTarget) => target instanceof Element && target.closest('button') !== null;
  const style = time === null ? undefined : ({ '--toast-time': `${time}s` } as CSSProperties);
  const mark = error ? 'error' : warning ? 'warning' : 'done';
  const button = 'button-secondary button-secondary--small toast__undo';
  return (
    <div
      ref={card}
      className={`toast${error ? ' toast--error' : ''}${held ? ' toast--held' : ''}`}
      role={error ? 'alert' : 'status'}
      style={style}
      onPointerEnter={(e) => e.pointerType === 'mouse' && hold('pointer', true)}
      onPointerLeave={() => {
        hold('pointer', false);
        hold('finger', false);
      }}
      // A finger on the toast's body holds it (tr-15); on Undo or the action it is that button's own press (tr-22).
      onPointerDown={(e) => {
        pressedAt.current = onButton(e.target) ? null : { x: e.clientX, y: e.clientY };
        if (e.pointerType !== 'mouse' && !onButton(e.target)) hold('finger', true);
      }}
      // A swipe on it (a press moved a tap's width or more, any way) closes it (page 92 part 2, ⚑ 9).
      onPointerMove={(e) => {
        const from = pressedAt.current;
        if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) >= SWIPE_PX) {
          pressedAt.current = null;
          onDone();
        }
      }}
      onPointerUp={() => {
        pressedAt.current = null;
        hold('finger', false);
      }}
      onPointerCancel={() => {
        pressedAt.current = null;
        hold('finger', false);
      }}
      onFocus={() => hold('focus', true)}
      onBlur={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) hold('focus', false);
      }}
    >
      <span className="toast__words" ref={words}>
        <span className={`toast__mark toast__mark--${mark}`} aria-hidden="true">
          {mark === 'error' ? <Icon name="cross" size={14} /> : mark === 'warning' ? <WarningSign size={20} /> : <Icon name="tick" size={14} />}
        </span>
        {error && <span className="visually-hidden">Problem: </span>}
        <span className="toast__text">{text}</span>
        {detail && <span className="toast__detail">{detail}</span>}
        {warning && (
          <span className="toast__warning">
            <WarningLine>{warning}</WarningLine>
          </span>
        )}
      </span>
      {onUndo && action && (
        <button type="button" className={`${button} toast__action`} onClick={action.run}>
          {action.label}
        </button>
      )}
      {onUndo ? (
        <button type="button" className={button} onClick={onUndo}>
          {/* #1133 R3-50 (Francis, 2026-12-19): Undo's turned-back arrow, as elsewhere. The action's icon is its caller's. */}
          <Icon name="anticlockwise-rotation" size={20} />
          Undo
        </button>
      ) : (
        action && (
          <button type="button" className={button} onClick={action.run}>
            {action.label}
          </button>
        )
      )}
      <span className="toast__bar" aria-hidden="true" />
    </div>
  );
}

/**
 * The phone's sticky bottom bar for the one primary action (top right on tablet). `phone` keeps the phone look at any
 * width. Variant `stacked` (the stacked foot; page 96, frames 96-1B and 96-P1, approved 2026-12-21): on every width, the
 * pop-up's own sticky foot (`.dialog__actions`), its buttons stacked, full width and one height, in code order (Not now,
 * then the accent). It must be the pop-up's last child, so it stays in view while the rest scrolls (the Move and Drop
 * sheets, `MoveSheet`). Variant `pair` (page 97, 97-G27; #1672): the same foot with its buttons side by side, stacked on
 * a phone (the Give sheet; one button alone takes the whole width, Treasure here).
 */
export function ActionBar({ children, phone = false, stacked = false, pair = false }: { children: ReactNode; phone?: boolean; stacked?: boolean; pair?: boolean }) {
  if (pair) return <div className="dialog__actions action-bar--stacked action-bar--pair">{children}</div>;
  if (stacked) return <div className="dialog__actions action-bar--stacked">{children}</div>;
  return <div className={`action-bar${phone ? ' action-bar--phone' : ''}`}>{children}</div>;
}

/**
 * A field typed in scrolls into view above a stacked foot, never under it (docs/06 §1; #1535, "Who or what gets it"):
 * the browser scrolls a focused field only to the card's edge, where the sticky foot covers it (WebKit takes no
 * notice of a scroll padding when it focuses), so its `onFocus` moves the card on until the field and its focus ring
 * (one 8 px step) clear the foot. Measured on the next frame, after the browser's own scroll.
 */
export function aboveStackedFoot(field: HTMLElement): void {
  requestAnimationFrame(() => {
    const card = field.closest<HTMLElement>('.dialog');
    const foot = card?.querySelector<HTMLElement>(':scope > .action-bar--stacked');
    if (!card || !foot) return;
    const ring = parseFloat(getComputedStyle(card).getPropertyValue('--space-2')) || 0;
    const under = field.getBoundingClientRect().bottom + ring - foot.getBoundingClientRect().top;
    if (under > 0) card.scrollBy({ top: under });
  });
}

/** A large card that moves on with one tap ("Which way?"): no selected state, nothing to confirm. */
export function ChoiceCard({ title, summary, onChoose }: { title: string; summary: string; onChoose: () => void }) {
  return (
    <button type="button" className="choice-card" onClick={onChoose}>
      <span className="choice-card__title">{title}</span>
      <span className="choice-card__summary">{summary}</span>
    </button>
  );
}

/**
 * A card that opens its panel or sheet (What we know, S4-4; the location view on a phone, S7): its title on one line
 * and a quiet summary under it, the whole card one tap target. On a phone the › sits at the card's right edge, centred
 * (long names wrap in the text column); from 600 px it follows the summary. `label` is what a screen reader hears.
 */
export function OpenCard({ title, summary, label, onOpen, icon, className }: { title: string; summary: string; label: string; onOpen: () => void; icon?: IconName | SetIconName; /** A class added to the card (the reveal glow, spd-4). */ className?: string }) {
  // The **icon** variant (the players' place card's rows, P4; frames PR4 and PL1b): the icon at the left, the title in the
  // heading type, the chevron at the right edge at every width.
  return (
    <button type="button" className={[icon ? 'open-card open-card--icon' : 'open-card', className].filter(Boolean).join(' ')} onClick={onOpen} aria-label={label}>
      {icon && (
        <span className="open-card__icon" aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
      )}
      <span className="open-card__text">
        <span className="open-card__title">{title}</span>
        {summary && <span className="open-card__summary">{summary}</span>}
      </span>
      <span className="open-card__chevron" aria-hidden="true">
        {icon ? <Icon name="chevron" size={20} /> : '›'}
      </span>
    </button>
  );
}

/**
 * A list row: name, one line of meaning, marks, then a ▲ line when it isn't allowed (never greyed: still tappable).
 * Chosen: ✓ in a fixed slot at the end edge, announced as checked (`checks`: one ✓ per time, the Roll sequence's row
 * landed on more than once, ✓✓). Viewed (list and detail): the heavier border without ✓, announced as current.
 */
export function OptionRow({
  name,
  summary,
  marks,
  notAllowed,
  selected,
  current,
  onPick,
  compact = false,
  notAllowedLabel = 'Not allowed:',
  range,
  rangeWidth,
  checks = 1,
  label,
  multiple = false,
}: {
  name: string;
  summary: string;
  marks?: string;
  /** How many ✓ when chosen (the Roll sequence's row rolled twice shows ✓✓; phone test, 2026-11-09). */
  checks?: number;
  /** The accessible name when the words on screen aren't enough (a row rolled twice: "… picked twice", read aloud only). */
  label?: string;
  notAllowed?: string;
  /**
   * The **compact** variant (a kit's roll step, Design 2026-11-06): the row's words in body type, as a table sheet's
   * row ("1–2 · Eel knife"); the whole row is the target.
   */
  compact?: boolean;
  /**
   * The compact variant's roll in its own narrow column before the words (a name table's row, final drafts C: "1"
   * beside "Adderbald", no colon).
   */
  range?: string;
  /**
   * The range column's width in characters, the widest range of its table, so every row's words start at one place
   * (dec-10 F-a, the lead on #786); left out, the column's least width.
   */
  rangeWidth?: number;
  /** The ▲ line's bold word; '' for the reason alone. */
  notAllowedLabel?: string;
  /** One of several picks (a list where more than one is taken, dec-10 E): a checkbox to a screen reader, not a radio. */
  multiple?: boolean;
  /** Chosen. */
  selected?: boolean;
  /** The one being viewed beside its detail. */
  current?: boolean;
  onPick: () => void;
}) {
  return (
    <button type="button" role={multiple ? 'checkbox' : 'radio'} aria-label={label} aria-checked={!!selected} aria-current={current ? 'true' : undefined} className={`option-row${compact ? ' option-row--compact' : ''}`} onClick={onPick}>
      {range !== undefined && (
        <span className="option-row__range" style={rangeWidth ? { minInlineSize: `${rangeWidth}ch` } : undefined}>
          {range}
        </span>
      )}
      {/* A space for a screen reader ("1 Adderbald"); a flex row drops it from the layout. */}
      {range !== undefined && ' '}
      <span className="option-row__body">
        <span className="option-row__name">
          {name}
          {marks && <span className="option-row__marks"> {marks}</span>}
        </span>
        {summary && <span className="option-row__summary">{summary}</span>}
        {notAllowed && (
          <span className="option-row__not-allowed">
            <strong>
              <WarningSign />
              {notAllowedLabel}
            </strong>
            {' '}
            {notAllowed}
          </span>
        )}
      </span>
      <span className="row-check" aria-hidden="true">
        {selected ? '✓'.repeat(Math.max(1, checks)) : ''}
      </span>
    </button>
  );
}

export interface Destination {
  id: string;
  name: string;
  group: 'Equipped' | 'Containers' | 'Party' | 'People';
  room?: string;
  /** Why it can't take this ("Full", "Lantern Wardens can't use plate"). */
  blocked?: string;
}

/** The destination list shared by Add, Give and Move: grouped, one selected, room left, blocked rows explain. */
export function DestinationList({
  label,
  destinations,
  selected,
  onSelect,
  onBlocked,
}: {
  label: string;
  destinations: Destination[];
  selected: string | null;
  onSelect: (id: string) => void;
  onBlocked: (reason: string) => void;
}) {
  const groups = [...new Set(destinations.map((d) => d.group))];
  return (
    <div className="destinations" role="radiogroup" aria-label={label}>
      {groups.map((group) => (
        <section key={group} className="destinations__group" aria-label={group}>
          <h3 className="destinations__title">{group}</h3>
          {destinations
            .filter((d) => d.group === group)
            .map((d) => (
              <button
                key={d.id}
                type="button"
                role="radio"
                className={`destinations__row${d.blocked ? ' destinations__row--blocked' : ''}`}
                aria-checked={selected === d.id}
                onClick={() => (d.blocked ? onBlocked(d.blocked) : onSelect(d.id))}
              >
                <span className="destinations__name">{d.name}</span>
                <span className={`destinations__room${d.blocked ? ' destinations__room--blocked' : ''}`}>
                  {/* The warning sign, never a plain ▲ (06 rule 12; Design, ⚑ 6 on #561). */}
                  {d.blocked && <WarningSign size={16} />}
                  {d.blocked === 'Full' ? 'Full' : d.blocked ? 'Not allowed' : d.room}
                </span>
                <span className="row-check" aria-hidden="true">
                  {selected === d.id ? '✓' : ''}
                </span>
              </button>
            ))}
        </section>
      ))}
    </div>
  );
}

/** The most segments the bar draws (plan m5b-sheet-revised 13); past it, one continuous bar. */
const HP_BAR_MOST = 20;

/**
 * The hit-point bar (M6-3, ruled 2026-10-26): one segment per HP up to 12, one per 5 HP above, a part-lost segment
 * filled partly. `fills` is each segment's fill, 0 to 1. Past 20 segments the pips become one continuous bar, filled
 * to the share left (the **continuous** variant). Shape only; the number beside it says the same in words.
 */
export function HpBar({
  fills,
  small = false,
  whole = false,
}: {
  fills: number[];
  /** The party circle's (S12): narrow pips under a name. */
  small?: boolean;
  /** The fills are already one continuous bar (`hpSegments` past 20 segments gives a single fill): draw it whole. */
  whole?: boolean;
}) {
  if (fills.length === 0) return null;
  const shown = fills.length > HP_BAR_MOST ? [fills.reduce((sum, f) => sum + f, 0) / fills.length] : fills;
  return (
    <span className={`${(shown.length === 1 && fills.length !== 1) || whole ? 'hp-bar hp-bar--whole' : 'hp-bar'}${small ? ' hp-bar--small' : ''}`} aria-hidden="true">
      {shown.map((fill, i) => (
        <span key={i} className={fill === 0 ? 'hp-bar__segment hp-bar__segment--lost' : 'hp-bar__segment'}>
          <span className="hp-bar__fill" style={{ inlineSize: `${Math.round(fill * 100)}%` }} />
        </span>
      ))}
    </span>
  );
}

/**
 * How full each band's block is, 0 to 1 (three places), for the load bar: a band passed is full, the band the load is
 * in is filled by how far the load is through that band's own span, a band after it is empty. Pure.
 */
export function loadBarFills(load: number, limits: readonly number[]): number[] {
  return limits.map((top, i) => {
    const from = i === 0 ? 0 : limits[i - 1]!;
    const fill = top <= from ? (load > from ? 1 : 0) : (load - from) / (top - from);
    return Math.round(Math.min(1, Math.max(0, fill)) * 1000) / 1000;
  });
}

/** The block's shade, 1 (palest) to 4 (reddest): the first band always the palest, the last always the reddest. */
const loadShade = (i: number, count: number) => (count <= 1 ? 4 : 1 + Math.round((i * 3) / (count - 1)));

/**
 * The **load bar** (M1, pt-43; page 85, frames 85-M and 85-N, approved 2026-12-10): one block a band, graded from pale
 * to red as the bands get slower, the load the dark fill inside each (a band passed full, the band the load is in part
 * filled). Over the most it is full in the warning colour; the words beside it say so, never the colour alone.
 * `names` (85-A1, the Pack tab's tile): each band's name under its block, the one the load is in in bold. One band is
 * the **fill bar** (pt-49), `FillBar`. Read on every screen that shows the load (B6): through `LoadSummary`.
 */
export function LoadBar({ load, limits, over = false, names }: { load: number; limits: readonly number[]; over?: boolean; names?: readonly string[] }) {
  if (limits.length === 0) return null;
  const fills = over ? limits.map(() => 1) : loadBarFills(load, limits);
  const current = over ? -1 : fills.findIndex((f) => f < 1);
  const on = current === -1 ? limits.length - 1 : current;
  const classes = ['load-bar', limits.length === 1 ? 'load-bar--one' : '', over ? 'load-bar--over' : ''].filter(Boolean).join(' ');
  return (
    <span className={classes} aria-hidden="true">
      <span className="load-bar__blocks">
        {fills.map((fill, i) => (
          <span key={i} className={`load-bar__block load-bar__block--${loadShade(i, limits.length)}`}>
            <span className="load-bar__fill" style={{ inlineSize: `${Math.round(fill * 1000) / 10}%` }} />
          </span>
        ))}
      </span>
      {names && names.length === limits.length && (
        <span className="load-bar__names">
          {names.map((name, i) => (
            <span key={i} className={i === on && !over ? 'load-bar__name load-bar__name--on' : 'load-bar__name'}>
              {name}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/**
 * The **fill bar** (pt-49; page 85, 85-A1 and 85-B2): the load bar with one band, for how full a container is: one
 * track graded pale to red, the fill dark; past its most, full in the warning colour. Props: `value` (what it holds
 * now) and `of` (the most it holds), whole numbers in the load's unit.
 */
export function FillBar({ value, of }: { value: number; of: number }) {
  return <LoadBar load={value} limits={[of]} over={value > of} />;
}

/**
 * The HP bar's **bonus band** variant (pp-33; page 66, 66-C1 to C6, approved 2026-12-06): bonus hit points on a row of
 * their own under the bar, never joined to it nor counted into its figure. Its words first ("+4 bonus", 06), then its
 * pips in the boon tone, one a point up to `BONUS_PIPS_MOST` and above it one block as long as those, so it never grows
 * as it drains (R5); then, muted, what gave them and when they end ("Bark hide, until you rest"). Told from the bar by
 * its words and its place, the tone a third sign. Heard as one line ("4 bonus hit points from Bark hide, until you
 * rest"). None: nothing drawn, no gap for one.
 */
export function HpBonusBand({ amount, words, source, most }: { amount: number; words: string; source: string; most: number }) {
  if (amount <= 0) return null;
  const heard = `${amount} bonus ${amount === 1 ? 'hit point' : 'hit points'}${source ? ` from ${source}` : ''}`;
  return (
    <span className="hp-band" role="img" aria-label={heard}>
      <b className="hp-band__words">{words}</b>
      <span className="hp-band__pips" aria-hidden="true">
        {amount > most ? <span className="hp-band__pip hp-band__pip--whole" /> : Array.from({ length: amount }, (_, i) => <span key={i} className="hp-band__pip" />)}
      </span>
      {source && (
        <span className="hp-band__source" aria-hidden="true">
          {source}
        </span>
      )}
    </span>
  );
}

/**
 * A skill name longer than this many characters takes the whole row of the grid: at 375 px a column holds about 10
 * to 12 characters a line, so past 24 the name would wrap past two lines (#410's pictures). Short names keep two columns.
 */
const LONG_SKILL_NAME = 24;

/** Skills on the Player screen (ruled 2026-10-26): two columns, each a name with its value in the pack's style; a tap opens its rules. */
export function SkillGrid({ skills, onOpen }: { skills: { key: string; name: string; value: string; tag?: string }[]; onOpen: (key: string) => void }) {
  return (
    <div className="skill-grid">
      {skills.map((skill) => (
        <button key={skill.key} type="button" className={`skill-grid__skill${skill.name.length > LONG_SKILL_NAME ? ' skill-grid__skill--wide' : ''}`} aria-label={`${skill.name}${skill.tag ? `, ${skill.tag}` : ''} ${skill.value}`} onClick={() => onOpen(skill.key)}>
          <span className="skill-grid__name">
            {skill.name}
            {/* The tagged variant (sr-2): who changed it ("kindred"), in words under the name. */}
            {skill.tag && <span className="skill-grid__tag">{skill.tag}</span>}
          </span>
          <span className="skill-grid__value">{skill.value}</span>
        </button>
      ))}
    </div>
  );
}

/** One part of a figure's breakdown. */
export interface BreakdownRow {
  label: string;
  value: string;
  /** Typed in Edit, or the setting's own figure under it, which reads quietly (99-P35). Either may be words, so it wraps. */
  typed?: 'over' | 'given';
}

/**
 * A figure's breakdown in its pop-up (sr-8): one row per part, its name and its number ("Melee · STR +0 · 19"); with
 * descending AC the to-hit row (the d20 roll needed by the target's AC, the printed sheet's matrix); then where it
 * comes from. The rows are a list later work adds to (patches, of-14). `lines`: a figure worked out in words
 * (explainFigure, ct3-9), one plain line each, the same wherever the figure is tapped (bq-2: the full sheet, the
 * Player screen, creation's Derived fields).
 */
export function Breakdown({
  rows = [],
  lines = [],
  toHit,
  ending,
  empty,
}: {
  rows?: BreakdownRow[];
  lines?: readonly string[];
  toHit?: { ac: number; roll: number }[] | null;
  ending?: string;
  empty?: string;
}) {
  const n = (value: number) => (value < 0 ? `−${-value}` : String(value));
  return (
    <>
      {rows.length > 0 ? (
        <dl className="breakdown">
          {rows.map((row) => (
            <div key={row.label} className={row.typed ? `breakdown__row breakdown__row--${row.typed}` : 'breakdown__row'}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        lines.length === 0 && empty && <p className="reading">{empty}</p>
      )}
      {lines.map((line, i) => (
        <p key={`${i}:${line}`} className="reading">
          {line}
        </p>
      ))}
      {toHit && toHit.length > 0 && (
        <div className="breakdown__to-hit">
          <p className="reading">To hit, roll at least this on the d20, by the target’s AC:</p>
          {/* Five ACs to a table (AC 9–5, then 4–0), each with its own Roll line: on a phone they sit one above the other,
              every column in sight; from 600 px they join into one row as before (sr-8; #410's pictures). */}
          <div className="breakdown__to-hit-rows">
            {chunks(toHit, 5).map(([first, ...rest]) => (
              <table key={first.ac} className="breakdown__table" aria-label={`To hit by AC ${n(first.ac)} to ${n((rest.at(-1) ?? first).ac)}`}>
                <tbody>
                  <tr>
                    <th scope="row">AC</th>
                    {[first, ...rest].map((t) => (
                      <td key={t.ac}>{n(t.ac)}</td>
                    ))}
                  </tr>
                  <tr>
                    <th scope="row">Roll</th>
                    {[first, ...rest].map((t) => (
                      <td key={t.ac}>{n(t.roll)}</td>
                    ))}
                  </tr>
                </tbody>
              </table>
            ))}
          </div>
        </div>
      )}
      {ending && <p className="reading auth__meta">{ending}</p>}
    </>
  );
}

/** A list cut into runs of `size` (the last may be shorter). */
function chunks<T>(list: T[], size: number): [T, ...T[]][] {
  const out: [T, ...T[]][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size) as [T, ...T[]]);
  return out;
}

/**
 * The column counts a row of tiles tries, widest first: `max`, then each narrower count that keeps the rows even (five
 * saves: 5, then 3 + 2, then 2, then 1; six scores from 3: 3, 2, 1). Pure.
 */
export function tileColumnSteps(count: number, max: number): number[] {
  const steps = [Math.max(1, Math.min(max, count))];
  for (let rows = Math.max(1, Math.ceil(count / max)); rows <= count; rows++) {
    const columns = Math.ceil(count / rows);
    if (columns < steps[steps.length - 1]!) steps.push(columns);
  }
  return steps;
}

/**
 * A row of Score or Save tiles that never breaks a word (gate finding F8, Design 2026-11-10): it starts at `max`
 * columns and, while any label's longest word is wider than its tile, steps down to the next even count
 * (`tileColumnSteps`). Measured before paint, and again when the row's width, its labels, the fonts or the text size
 * (`--text-scale` on the root, `applyTextSize`) change. The count reaches the CSS as `--tile-columns`.
 */
const textScale = () => (typeof document === 'undefined' ? '' : document.documentElement.style.getPropertyValue('--text-scale'));

function useTileColumns(labels: string[], max: number) {
  const ref = useRef<HTMLDivElement>(null);
  const steps = tileColumnSteps(labels.length, max);
  const said = labels.join('\n');
  const [step, setStep] = useState(0);
  const [width, setWidth] = useState(0);
  const [fonts, setFonts] = useState(0);
  const [scale, setScale] = useState(textScale);
  // New labels, a new width, the fonts arriving or a new text size: try the widest count again. The first width the
  // row reports (from 0, on mount) only records it: the row was already measured at that width before paint.
  const [tried, setTried] = useState({ said, max, width, fonts, scale });
  const changed = tried.said !== said || tried.max !== max || tried.fonts !== fonts || tried.scale !== scale;
  if (changed || tried.width !== width) {
    setTried({ said, max, width, fonts, scale });
    if (changed || tried.width !== 0) setStep(0);
  }
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || step >= steps.length - 1) return;
    const squeezed = [...el.querySelectorAll('.stat-tile__label')].some((label) => label.scrollWidth > label.clientWidth + 1);
    if (squeezed) setStep(step + 1);
  }, [step, steps.length, tried]);
  useEffect(() => {
    const el = ref.current;
    // A font that finishes loading after the first measure changes every word's width. WebKit (Safari's engine) fires
    // `loading` but never `loadingdone` (gate finding F8, fix-F8), so wait on `ready` instead: now (fonts still
    // loading as the row mounted), and after each `loading`. flushSync re-measures before anything else reads the
    // row, the layout check's own `await document.fonts.ready` included.
    let live = true;
    const fontSet = 'fonts' in document ? document.fonts : null;
    const fontsLoaded = () => {
      void fontSet?.ready.then(() => {
        if (live) flushSync(() => setFonts((n) => n + 1));
      });
    };
    fontsLoaded();
    fontSet?.addEventListener('loading', fontsLoaded);
    // The row's width; never the labels themselves (measuring them as they re-flow would loop).
    const watch = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => setWidth(Math.round(el.clientWidth))) : null;
    if (el) watch?.observe(el);
    // The text size: applyTextSize sets --text-scale in the root's style, which leaves the row's width as it was.
    const sized = typeof MutationObserver !== 'undefined' ? new MutationObserver(() => setScale(textScale())) : null;
    sized?.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] });
    return () => {
      live = false;
      fontSet?.removeEventListener('loading', fontsLoaded);
      watch?.disconnect();
      sized?.disconnect();
    };
  }, []);
  return { ref, style: { '--tile-columns': steps[Math.min(step, steps.length - 1)] } as CSSProperties };
}

/**
 * Scores on the full sheet (plan m5b-players-screens-standard D): the **Score tile** variant of the vitals tile, one per
 * ability in the pack's order, the ability's full name (the 2026-11-09 ruling, gate finding F8), the score and its
 * modifier under it; three to a row, so six sit in two rows at 375 px, two to a row when a name's longest word wouldn't
 * fit three across (never a word broken). A tap opens its breakdown sheet. `across`: more to a row where the page has the
 * room (six on an upright tablet, 99-U1).
 */
export function ScoreRow({ scores, onOpen, across = 3 }: { across?: number; scores: { key: string; name: string; value: string; modifier?: string; modifierSaid?: string }[]; onOpen: (key: string) => void }) {
  const { ref, style } = useTileColumns(
    scores.map((s) => s.name),
    across,
  );
  return (
    <div ref={ref} className="score-row" style={style}>
      {scores.map((score) => (
        <StatTile
          key={score.key}
          small
          label={score.name}
          value={score.value}
          caption={score.modifier || undefined}
          onTap={() => onOpen(score.key)}
          tapLabel={`${score.name} ${score.value}${score.modifierSaid || score.modifier ? `, ${score.modifierSaid || score.modifier}` : ''}: where it comes from`}
        />
      ))}
    </div>
  );
}

/**
 * Saves on the Player screen and the full sheet (ruled 2026-10-26; plan m5b-players-screens-standard B, D): the **Save
 * tile** variant of the vitals tile, one per save in the pack's order, the pack's short name over the number (the
 * 2026-11-09 ruling, gate finding F8: `short`, else the name's first word, never the key; `savesOf`); five sit across a
 * phone, fewer and even (three and two) when a label's longest word wouldn't fit (never a word broken). A tap opens its
 * breakdown sheet. Under a figure, a line a bonus that holds at times (`atTimes`, pp-24), heard in the tile's label
 * ("Fever 13, 11 against venom"); only the labels set the columns, so a long at-times line never drops the row from
 * five across (ruling 7: it breaks inside a word instead). `across`: fewer to a row, from the start (three on the Player
 * page's phone and with larger text, 99-Q2). `setting`: the setting's own figure under one typed in Edit, "setting 11"
 * (99-P35).
 */
export function SaveRow({ saves, onOpen, across = 5 }: { across?: number; saves: { key: string; short: string; name: string; value: string; setting?: string; atTimes?: readonly AtTimesLine[] }[]; onOpen: (key: string) => void }) {
  const { ref, style } = useTileColumns(
    saves.map((s) => s.short),
    across,
  );
  return (
    <div ref={ref} className="save-tiles" style={style}>
      {saves.map((save) => (
        <StatTile
          key={save.key}
          small
          label={save.short}
          value={save.value}
          {...(save.setting === undefined ? {} : { caption: `setting ${save.setting}` })}
          atTimes={save.atTimes}
          onTap={() => onOpen(save.key)}
          tapLabel={`${save.name} ${save.value}${save.setting === undefined ? '' : `, setting ${save.setting}`}${atTimesHeard(save.atTimes)}: where it comes from`}
        />
      ))}
    </div>
  );
}

/**
 * Use dots for a limited-use power (ruled 2026-10-26; one line and close together, Francis, 2026-12-23): the uses as the
 * app's one uses mark (plain `Embers`, lsc-6), an ember a use left, a cold ring a use spent, past five "×N" of each. The
 * embers together are one 44 px button that marks a use; the rings together are another that gives one back: so the marks
 * stand as close as on a row, and each target keeps its size. No count in words on screen: a screen reader hears it.
 * Where the marks are counts, each button's name holds the count it shows ("Use Ember ward, ×4 left"; #2210).
 */
export function UseDots({ name, uses, spent, onChange }: { name: string; uses: number; spent: number; onChange: (spent: number) => void }) {
  const left = Math.max(0, uses - spent);
  const cold = uses - left;
  const counts = embersAsCounts(uses);
  const group = useRef<HTMLSpanElement>(null);
  const tapped = useRef<HTMLButtonElement | null>(null);
  // The last ember's (or ring's) button goes with it: a keyboard's place that went with that button moves to the one
  // left. Someone who has moved on meanwhile (the change waits for the server) keeps their place.
  useEffect(() => {
    if (tapped.current && !tapped.current.isConnected && document.activeElement === document.body) group.current?.querySelector('button')?.focus();
    tapped.current = null;
  }, [left]);
  const change = (button: HTMLButtonElement, next: number) => {
    tapped.current = button;
    onChange(next);
  };
  return (
    <span ref={group} className="use-dots" role="group" aria-label={`${name}: ${left} of ${uses} left`}>
      {left > 0 && (
        <button type="button" className="use-dots__left" aria-label={counts ? `Use ${name}, ×${left} left` : `Use ${name}`} onClick={(e) => change(e.currentTarget, spent + 1)}>
          <Embers left={left} spent={0} of={uses} kind="plain" />
        </button>
      )}
      {cold > 0 && (
        <button type="button" className="use-dots__spent" aria-label={counts ? `Give back a use of ${name}, ×${cold} used` : `Give back a use of ${name}`} onClick={(e) => change(e.currentTarget, spent - 1)}>
          <Embers left={0} spent={cold} of={uses} kind="plain" />
        </button>
      )}
    </span>
  );
}

/** One ready spell on the Magic tab (mm-1): one row a spell at its level, whatever the times it is ready. */
export interface ReadySpellRow {
  key: string;
  name: string;
  /** Its duration and range, worked out for the caster ("6 turns, 30 ft"). */
  line?: string;
  /** How many castings it was prepared with; a spell prepared once has no dots (mm-1). */
  times: number;
  /** How many castings are left: none left, it is crossed out and says "Cast". */
  left: number;
  /**
   * The times are an always-ready glimmer's uses a day (MG3, 68-A4): a dot each, even one, read aloud "2 of 3 left
   * today".
   */
  usesADay?: boolean;
  /**
   * A reversible spell's other way (loop 9a, RC-5; 84-B1): its reversed name and when the way is chosen
   * (`magicTabView`'s `reverse`). Chosen at the cast, the line under the name starts "⇄ or <name>, chosen at the cast".
   */
  reverse?: { name: string; at: 'cast' | 'memorise' } | null;
}

/**
 * The line a reversible spell shows under its name (84-B1): "⇄ or Open wounds, chosen at the cast" for a spell whose way
 * is chosen at the cast; none for one chosen when memorised (loop 9b stores that way and says it) or with no reversed name.
 */
const otherWayLine = (reverse: ReadySpellRow['reverse']) => (reverse && reverse.at === 'cast' && reverse.name ? `⇄ or ${reverse.name}, chosen at the cast` : '');

/**
 * One spell level on the Magic tab (mm-1, mp-20; mockup magic/04, approved 2026-11-10): the level line ("Level 1, 2 a
 * day"), then a row a ready spell: its name, with a dot for each casting when it was prepared more than once, or for
 * each use a day of an always-ready glimmer (MG3, 68-A4) (the use pips, the castings left filled, the cast ones
 * hollow), its duration and range under it, and **Cast** while a casting
 * is left. With none left the name is crossed out and the line says "Cast" in words, never colour alone, and the row
 * sinks below the others (06). Anywhere on the row but Cast opens the spell's rules.
 *
 * Loop 9a (RC-5; 84-A1, 84-B1, 84-L1, 84-M, approved 2026-12-10): the marks are embers in the caster's colour (`kind`)
 * in place of the use pips; each row starts with the pin star the caller gives (`star`); a reversible spell chosen at
 * the cast says its other way before its facts ("⇄ or Open wounds, chosen at the cast, instant, touch"; a comma for the
 * drawn middle dot, words rule 11).
 */
export function SpellLevel({
  level,
  title = `Level ${level}`,
  slots,
  atWill = false,
  fold,
  spells,
  kind = null,
  star,
  titleHidden = false,
  onOpen,
  onCast,
}: {
  /**
   * The heading for a screen reader only (variant **heading hidden**; #1133 B, M5; Francis, 2026-12-17: the Magic tab's
   * "In memory today" tile already shows each level and its count, top left). An at-will group keeps its heading in
   * sight: that tile leaves it out.
   */
  titleHidden?: boolean;
  /** The caster's kind, the embers' colour (mt-25): arcane blue, divine gold; null the muted ink. */
  kind?: EmberKind;
  /** The pin star at a row's start, by the row's key (the built `EntryPinStar`; mt-38 finding 5). None: no star. */
  star?: (key: string) => ReactNode;
  level: number;
  /** The level's words: the list's own where it names the level (lv-1, pf-22; `levelWord`'s 'title'), else "Level N". */
  title?: string;
  /** The caster's spells a day at this level; 0 says only the level (a spell ready where the slots give none, level 0 too). */
  slots: number;
  /** An always-ready cantrip group with no uses a day (MG2; mg-10, 68-A1): headed "<word>, at will", never a count a day. */
  atWill?: boolean;
  /** Rows shown before the rest fold behind "N more" (the sheet's fold, `MAGIC_FOLD`; 68-D1); none: never folds. */
  fold?: number;
  spells: readonly ReadySpellRow[];
  onOpen: (key: string) => void;
  onCast: (key: string) => void;
}) {
  // Back to its start when its tab hides, as when a tab change unmounted it (useTabState; the review of PR 906).
  const [unfolded, setUnfolded] = useTabState(false);
  const all = [...spells.filter((s) => s.left > 0), ...spells.filter((s) => s.left <= 0)];
  const folded = fold !== undefined && !unfolded && all.length > fold;
  const ordered = folded ? all.slice(0, fold) : all;
  // Level 0 is "Level 0" like any other unless the list names it: the app writes no game's word (hard rule 2; lv-1).
  const heading = atWill ? `${title}, at will` : slots > 0 ? `${title}, ${slots} a day` : title;
  return (
    <section className="spell-level" aria-label={heading}>
      {/* An at-will group keeps its heading in sight: "In memory today" leaves it out (#1133 B, M5 review). */}
      <h3 className={titleHidden && !atWill ? 'visually-hidden' : 'spell-level__title'}>{heading}</h3>
      <RowList>
        {ordered.map((spell) => {
          const spent = spell.left <= 0;
          const dots = !spent && (spell.times > 1 || !!spell.usesADay);
          const sub = [otherWayLine(spell.reverse), spell.line ?? ''].filter(Boolean).join(', ');
          const said = [spell.name, dots ? `${spell.left} of ${spell.times} left${spell.usesADay ? ' today' : ''}` : '', spent ? 'cast' : sub].filter(Boolean).join(', ');
          const start = star?.(spell.key);
          if (spent)
            return <ListRow key={spell.key} start={start} title={<s className="spell-level__cast">{spell.name}</s>} sub="Cast" openLabel={said} onOpen={() => onOpen(spell.key)} chevron={false} />;
          const title = (
            <>
              {spell.name}
              {dots && <Embers left={spell.left} spent={spell.times - spell.left} kind={kind} />}
            </>
          );
          return (
            <ListRow
              key={spell.key}
              start={start}
              title={title}
              {...(sub ? { sub } : {})}
              openLabel={said}
              onOpen={() => onOpen(spell.key)}
              action="Cast"
              actionLabel={`Cast ${spell.name}`}
              actionIcon="magic-palm"
              onAction={() => onCast(spell.key)}
            />
          );
        })}
      </RowList>
      {folded && (
        // The sheet's fold (MagicBlock; critique 3 "A"): a small secondary button opening the rest in place.
        <button type="button" className="button-secondary button-secondary--small spell-level__fold" onClick={() => setUnfolded(true)}>
          {`${all.length - ordered.length} more`}
        </button>
      )}
    </section>
  );
}

/**
 * The damage pad (M6-3, ruled 2026-10-26; replaces the HP quick chips): who it's for, Damage or Heal, a stepper
 * −5 −1 [N] +1 +5 starting at the last amount (tap the number to type a big one), then "Take N damage" / "Heal N".
 * Settled, see 09 2026-10-26 (M6-3): the stepper only; no quick-amount buttons and no damage cap. Don't re-propose.
 */
export function DamagePad({
  target,
  start,
  onConfirm,
  extra,
  healing = false,
}: {
  /** Who takes it ("Wren"). */
  target: string;
  /** Opens on Heal (a full rest's Heal prompt); Damage otherwise. */
  healing?: boolean;
  /** The last amount used, where the stepper starts. */
  start: number;
  onConfirm: (amount: number, heal: boolean) => void;
  /** A quiet way out under the main button (the Player screen's "Type the hit points instead"). */
  extra?: ReactNode;
}) {
  const id = useId();
  const [heal, setHeal] = useState(healing);
  const [amount, setAmount] = useState(Math.max(1, Math.trunc(start) || 1));
  const [typing, setTyping] = useState<string | null>(null);
  const by = (n: number) => {
    const next = Math.max(1, Math.min(9999, amount + n));
    setAmount(next);
    if (typing !== null) setTyping(String(next));
  };
  const typed = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, 4);
    setTyping(digits);
    if (Number(digits) >= 1) setAmount(Number(digits));
  };
  return (
    <div className="damage-pad">
      <p className="damage-pad__target">{target}</p>
      <ButtonRow
        label="Damage or heal"
        options={[
          { value: 'damage', label: 'Damage' },
          { value: 'heal', label: 'Heal' },
        ]}
        value={heal ? 'heal' : 'damage'}
        onChange={(v) => setHeal(v === 'heal')}
      />
      <div className="damage-pad__stepper" role="group" aria-label="Amount">
        <button type="button" className="damage-pad__step" onClick={() => by(-5)}>
          −5
        </button>
        <button type="button" className="damage-pad__step" onClick={() => by(-1)}>
          −1
        </button>
        {typing !== null ? (
          <input
            id={id}
            className="damage-pad__field"
            aria-label="Amount"
            inputMode="numeric"
            pattern="[0-9]*"
            value={typing}
            // The one field that takes focus as it appears (A4 allows it): the person tapped the number to type it.
            autoFocus
            onChange={(e) => typed(e.target.value)}
            onBlur={() => setTyping((t) => (t === '' ? null : t))}
          />
        ) : (
          <button type="button" className="damage-pad__amount" aria-label={`Amount ${amount}. Type a number`} onClick={() => setTyping(String(amount))}>
            {amount}
          </button>
        )}
        <button type="button" className="damage-pad__step" onClick={() => by(1)}>
          +1
        </button>
        <button type="button" className="damage-pad__step" onClick={() => by(5)}>
          +5
        </button>
      </div>
      <ActionBar>
        <button type="button" className="button-primary" onClick={() => onConfirm(amount, heal)}>
          {heal ? `Heal ${amount}` : `Take ${amount} damage`}
        </button>
      </ActionBar>
      {extra}
    </div>
  );
}

/** One line of guidance at the top of a guided step (the named exception to "no explanations on screen"). */
export function GuidedInstruction({ children }: { children: ReactNode }) {
  return <p className="guided-instruction">{children}</p>;
}

/** "Step 3 of 8" above a guided step's title: only this character's steps count (05, M5b step 0). */
export function StepCounter({ children }: { children: ReactNode }) {
  return <p className="step-counter">{children}</p>;
}

/**
 * Help me choose (05, M5b step 0): a full-width button with ⓘ under the why-line (final drafts A6). Open, it becomes a
 * full-width box that grows to its text, closed by a ✕ at its top right (no worded close button). It shows the pack's
 * longer guidance for the step; without any, the choices' blurbs side by side (ruled 2026-11-01, ⚑ 1). With neither
 * there's nothing to show, so the button isn't there.
 */
export function HelpMeChoose({ help, choices = [], defaultOpen = false, extra }: { help: string | null; choices?: { name: string; blurb: string }[]; defaultOpen?: boolean; /** After the help's words (R3-7: the prime experience table). */ extra?: ReactNode }) {
  // `defaultOpen` draws it open (the gallery's specimen, #526); in the app it starts folded.
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  const opener = useRef<HTMLButtonElement>(null);
  const closer = useRef<HTMLButtonElement>(null);
  // Focus follows the swap: to the ✕ when it opens, back to the button when it closes (never on the first draw).
  const moved = useRef(false);
  useEffect(() => {
    if (!moved.current) return;
    (open ? closer : opener).current?.focus({ preventScroll: true });
  }, [open]);
  const toggle = (next: boolean) => {
    moved.current = true;
    setOpen(next);
  };
  const withBlurbs = choices.filter((c) => c.blurb.trim() !== '');
  if (!help && withBlurbs.length === 0 && !extra) return null;
  return (
    <div className="help-choose">
      {!open && (
        <button ref={opener} type="button" className="button-secondary button-secondary--small help-choose__link" aria-expanded={false} aria-controls={id} onClick={() => toggle(true)}>
          <Icon name="info" size={20} />
          Help me choose
        </button>
      )}
      {open && (
        <div id={id} className="help-choose__panel" role="region" aria-label="Help me choose">
          <button ref={closer} type="button" className="help-choose__close" aria-label="Close help" onClick={() => toggle(false)}>
            <span aria-hidden="true">✕</span>
          </button>
          {help ? (
            help.split(/\n\s*\n/).map((paragraph, n) => (
              <p key={n} className="help-choose__text">
                {paragraph}
              </p>
            ))
          ) : withBlurbs.length === 0 ? null : (
            <ul className="help-choose__side">
              {withBlurbs.map((c) => (
                <li key={c.name} className="help-choose__choice">
                  <span className="help-choose__name">{c.name}</span>
                  <span className="help-choose__blurb">{c.blurb}</span>
                </li>
              ))}
            </ul>
          )}
          {extra}
        </div>
      )}
    </div>
  );
}

/** "From your setting: River Rules · p. 12": the last line of a rules pop-up. */
export function SourceLine({ children }: { children: ReactNode }) {
  return <p className="source-line">{children}</p>;
}

/**
 * A row of things for sale (cs-21, picture creation/final 21-F5; built once for the creation shop, the town's market to
 * reuse it, po-2): the name as the tap to the thing's entry, in the link style (no ⓘ); under it what it is and its
 * weight, the price at the right of that line; the two-coins **Buy** at the row's end, buying at once; where the
 * character can't use it, the warning sign and why ("A Reed Witch can't use it." and the pack's reason), still bought.
 * Nothing only a town would need (stock, a seller): the town names its own variant.
 */
export function StockRow({ name, line, price, warn, onOpen, onBuy }: { name: string; line: string; price: string; warn?: string; onOpen: () => void; onBuy: () => void }) {
  return (
    <li className="stock-row">
      <span className="stock-row__text">
        <button type="button" className="stock-row__name" onClick={onOpen}>
          {name}
        </button>
        <span className="stock-row__line">
          {price && <span className="stock-row__price">{price}</span>}
          {line}
        </span>
        {warn && <WarningLine>{warn}</WarningLine>}
      </span>
      <StackedButton icon="two-coins" label="Buy" aria-label={`Buy ${name}${price ? `, ${price}` : ''}`} className="stock-row__buy" onClick={onBuy} />
    </li>
  );
}

/** The set's generic mark (the scales; pf-12e, sb-2): a button whose word has no ruled icon yet carries it beside its word. */
export const GENERIC_MARK = 'scales' as const;

/**
 * The stacked button (stk-2; the shape of the shop's Buy, cs-21): an icon from the set at the left of its word (#1130;
 * the button group's shape, la-4), never the icon alone, at least a 44 px tap high and 88 px wide; the word in 14 px, centred, always on one line, a long
 * one widening the button (no widest). Where several sit together, `StackedGroup` gives them one width. Secondary by default;
 * `primary` is the screen's one accent button. `aria-label` gives a fuller name where the word alone is too short
 * (Buy names the thing and its price); `className` adds a row's own class.
 */
export function StackedButton({
  icon,
  label,
  variant = 'secondary',
  onClick,
  className,
  'aria-label': ariaLabel,
  'aria-haspopup': hasPopup,
  submit = false,
  pressed,
  wide = false,
  beside = false,
  busy,
}: {
  /**
   * An icon from the set, or one of the app's line icons where an approved frame draws one (Hide all's closed eye, B3);
   * null where none is ruled yet, which draws the generic mark (sb-2, pf-12e) beside the word. Variant **word alone**:
   * `none`, only where an approved frame draws the button with no icon (Try again, page 103, 103-1A).
   */
  icon: IconName | SetIconName | 'none' | null;
  label: string;
  variant?: 'primary' | 'secondary';
  onClick?: () => void;
  className?: string;
  'aria-label'?: string;
  /** "dialog" where the tap opens a sheet (a weapon's mode sheet, the Attack sheet). */
  'aria-haspopup'?: 'dialog';
  /** The form's own button (a sheet's Enter): it submits the form it sits in. */
  submit?: boolean;
  /**
   * Variant "Pressed" (sf-4; page 44, EN1 C): a button whose act stands, washed and edged as a pressed chip; a tap undoes
   * it (the encounter's "Revealed"). Left out on a button that is not a toggle.
   */
  pressed?: boolean;
  /**
   * Variant **wide** (the encounter loop, EN4; page 65, 65-1, 65-11 A): the button takes its row's whole width, on a row
   * of its own (Start encounter on the GM's "An encounter" card).
   */
  wide?: boolean;
  /**
   * Was the **beside** variant (sitting C of the look of the app, 11 Dec 2026): since #1130 every stacked button draws
   * its icon at the left of its word, so this changes nothing on screen. It only marks the button with
   * `.stacked-button--beside`, which the checks of its first callers still read (the light's Refill, in a file an open
   * pull request changes); it goes, with its callers' `beside`, once that pull request is merged.
   */
  beside?: boolean;
  /** Its request is on its way (`aria-busy`): a tap meanwhile does nothing, as the caller guards (LogView's Undo). */
  busy?: boolean;
}) {
  const classes = [variant === 'primary' ? 'button-primary' : 'button-secondary', 'stacked-button', wide && 'stacked-button--wide', beside && 'stacked-button--beside', className].filter(Boolean).join(' ');
  return (
    <button type={submit ? 'submit' : 'button'} className={classes} aria-label={ariaLabel} aria-haspopup={hasPopup} aria-pressed={pressed} aria-busy={busy} onClick={onClick}>
      {icon !== 'none' && <Icon name={icon ?? GENERIC_MARK} size={24} />}
      <span>{label}</span>
    </button>
  );
}

/**
 * The stacked button's **Group** variant (stk-2): stacked buttons that sit together (a row's answers, a foot's buttons)
 * side by side in code order, every one the widest one's width. In a sheet's foot (`.dialog__actions`) it stacks into
 * one column at the right when it doesn't fit (`stackFeet`), still at one width. Its children are `StackedButton`s.
 */
export function StackedGroup({ children }: { children: ReactNode }) {
  return <div className="stacked-group">{children}</div>;
}
