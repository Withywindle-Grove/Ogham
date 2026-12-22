// The Status ring (06 Components, new 2026-11-08; plan m5b-creation-retest-3 F; rulings R3-6; mockups
// players/02-status-rings and players/03-status-symbols). A 52 px ring whose arc is the time left over the full span,
// in its tone's colour token (light: glow; harm: danger; boon: info; neutral: ink), the status's symbol in the middle
// in the same colour (its first letter when the pack names no symbol of the set), the name (two lines at most, then …)
// and the time left in words under it: a 72 × 88 px tile, the tap that opens its sheet. No end: a dashed track and no
// arc. In the sheet the same ring at 84 px with a 7 px stroke. Never colour alone: the symbol and the words go with it.
// The light's ring (lsc-1 to lsc-3, page 91): the 96 px ring as the light tile's one tap, glowing while lit (`LightRing`).
import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { StatusIcon } from './icons.tsx';
import { RING_SIZES, ringArc, ringLetter, symbolNameOf, TONE_TOKEN, toneOf } from '../modules/expedition/statusLook.ts';
import './StatusRing.css';

export interface RingLook {
  /** The status's name as shown (its level's name for one with levels). */
  name: string;
  /** The condition's `icon`: one of the 25 symbols; anything else shows the first letter. */
  icon?: string | null;
  /** The condition's `tone`: light, harm, boon or neutral (the default). */
  tone?: string | null;
  /** The arc's share, 0 to 1 (`ringFraction`); null for no arc (no end, or a time this viewer doesn't get). */
  fraction: number | null;
  /** No end: the track dashed, no arc. */
  endless?: boolean;
  /** #1272 (kpgc-1; frames 83-2, 83-P1): a secret condition's secret length, in a player's status sheet: the whole
   * track in the tone (the rule track kept for a neutral tone), the letter in the app's sans face, bold. */
  secret?: boolean;
}

/** The status symbols' stroke, in the 24-unit drawing (icons.tsx). */
const SYMBOL_STROKE = 2;

/**
 * Fits a symbol's drawing to its box (ruled 2026-11-08: the symbol centred, about half the ring's diameter): the
 * symbols are drawn on a 24-unit grid and some sit small or off-centre in it (the flame), so the box's viewBox is set
 * to a square around the drawing itself, stroke included, with the stroke scaled to stay the width it is at 24.
 * A browser without getBBox (the test DOM) keeps the drawing's own grid.
 */
export function fitSymbol(svg: SVGSVGElement | null | undefined) {
  if (!svg || typeof svg.getBBox !== 'function') return;
  const box = svg.getBBox();
  const widest = Math.max(box.width, box.height);
  if (!(widest > 0)) return;
  // The stroke runs half outside the drawing on each side, and scales with the side: side = widest + stroke × side / 24.
  const side = widest / (1 - SYMBOL_STROKE / 24);
  const x = box.x + box.width / 2 - side / 2;
  const y = box.y + box.height / 2 - side / 2;
  svg.setAttribute('viewBox', `${x} ${y} ${side} ${side}`);
  svg.setAttribute('stroke-width', String((SYMBOL_STROKE * side) / 24));
}

/** The bare variant's symbol box (S12: under a party circle's name, beside the status's word). */
const BARE_SYMBOL = 18;

/**
 * The ring alone (with its symbol): the tile's, or the sheet's big one. Decorative: the words beside it say it all.
 * Variant **bare** (S12, the party circle): the symbol alone in its tone, no ring, fitted the same way; with no symbol
 * named, its letter in ink (text, so never in a tone under 4.5:1).
 * Variant **secret length** (#1272, kpgc-1; frames 83-2, 83-P1; `secret`, the status sheet only): no arc, the
 * whole track in the tone, a letter in the app's sans face, bold (`.status-ring__mark--secret`).
 */
export function StatusRingMark({
  name,
  icon,
  tone,
  fraction,
  endless = false,
  secret = false,
  big = false,
  bare = false,
}: RingLook & { big?: boolean; bare?: boolean }) {
  const { size, stroke, symbol } = big ? RING_SIZES.big : RING_SIZES.tile;
  const symbolBox = useRef<HTMLSpanElement>(null);
  const symbolName = symbolNameOf(icon);
  useLayoutEffect(() => fitSymbol(symbolBox.current?.querySelector('svg')), [symbolName, symbol, bare]);
  const shown = endless ? null : fraction;
  const arc = ringArc(shown ?? 0, size, stroke);
  const toned = toneOf(tone);
  const style = { '--ring-tone': `var(${TONE_TOKEN[toned]})` } as CSSProperties;
  const centre = size / 2;
  if (bare) {
    return (
      <span className="status-ring__mark status-ring__mark--bare" style={style} data-tone={toned} aria-hidden="true">
        <span className="status-ring__symbol" ref={symbolBox}>
          {symbolName ? <StatusIcon name={symbolName} size={BARE_SYMBOL} /> : <span className="status-ring__letter status-ring__letter--bare">{ringLetter(name)}</span>}
        </span>
      </span>
    );
  }
  return (
    <span className={['status-ring__mark', big && 'status-ring__mark--big', secret && 'status-ring__mark--secret'].filter(Boolean).join(' ')} style={style} data-tone={toned} aria-hidden="true">
      <svg className="status-ring__svg" viewBox={`0 0 ${size} ${size}`} width={size} height={size} focusable="false">
        <circle
          className={endless ? 'status-ring__track status-ring__track--endless' : 'status-ring__track'}
          cx={centre}
          cy={centre}
          r={arc.radius}
          strokeWidth={stroke}
        />
        {shown !== null && shown > 0 && <circle className="status-ring__arc" cx={centre} cy={centre} r={arc.radius} strokeWidth={stroke} strokeDasharray={arc.dash} />}
      </svg>
      <span className="status-ring__symbol" ref={symbolBox}>
        {symbolName ? (
          <StatusIcon name={symbolName} size={symbol} />
        ) : (
          <span className={big ? 'status-ring__letter status-ring__letter--big' : 'status-ring__letter'}>{ringLetter(name)}</span>
        )}
      </span>
    </span>
  );
}

/** The light ring's drawing (lsc-1; page 91): 96 px across with an 8 px stroke, so its tap is the ring itself. */
const LIGHT_RING = { size: 96, stroke: 8, symbol: 40 } as const;

/**
 * Variant **light ring** (lsc-1, lsc-2, lsc-3, lsc-8; page 91, frames 91-P and 91-L2b): the Player tab's light tile's
 * one control, a 96 px ring (8 px stroke) that is one button with no edge and no verb. Inside it the time left: the
 * figure in the heading face ("4"), its unit under it in the muted colour ("turns"); with no figure (no one light to
 * name), the flame in the muted colour. Lit: the arc is the share of the burn left, in `--light-glow`, and the ring
 * glows (a halo round it and a faint wash inside it, from `--light-glow`); a light with no end, the track dashed and
 * no arc. Not lit: the track alone, no arc, no glow. `label` is the button's name ("Put out Storm lantern", "Light
 * Storm lantern"); the tap opens the ring's pop-up.
 */
export function LightRing({
  label,
  onTap,
  lit,
  fraction,
  endless = false,
  figure,
  word,
}: {
  label: string;
  onTap: () => void;
  lit: boolean;
  /** The arc's share while lit (null: no arc). */
  fraction: number | null;
  endless?: boolean;
  /** The time left ("4"), or null for the flame. */
  figure: string | null;
  /** Its unit ("turns"), or the words with no figure ("burns on"). */
  word: string;
}) {
  const { size, stroke, symbol } = LIGHT_RING;
  const shown = lit && !endless ? fraction : null;
  const arc = ringArc(shown ?? 0, size, stroke);
  const centre = size / 2;
  const style = { '--ring-tone': `var(${lit ? '--light-glow' : '--muted'})` } as CSSProperties;
  return (
    <button type="button" className="light-ring" aria-label={label} aria-haspopup="dialog" onClick={onTap}>
      <span className={lit ? 'status-ring__mark light-ring__mark light-ring__mark--lit' : 'status-ring__mark light-ring__mark'} style={style} data-tone="light" aria-hidden="true">
        <svg className="status-ring__svg" viewBox={`0 0 ${size} ${size}`} width={size} height={size} focusable="false">
          <circle className={lit && endless ? 'status-ring__track status-ring__track--endless' : 'status-ring__track'} cx={centre} cy={centre} r={arc.radius} strokeWidth={stroke} />
          {shown !== null && shown > 0 && <circle className="status-ring__arc" cx={centre} cy={centre} r={arc.radius} strokeWidth={stroke} strokeDasharray={arc.dash} />}
        </svg>
        <span className="light-ring__inside">
          {figure !== null ? <span className="light-ring__figure">{figure}</span> : !lit && <StatusIcon name="flame" size={symbol} />}
          <span className="light-ring__word">{word}</span>
        </span>
      </span>
    </button>
  );
}

/**
 * A status as its tile: the ring, the name, the time left in words; the whole tile is the tap. `label` is what a
 * screen reader hears ("Blessed, 3 turns left. Details"). Variant **static** (no `onOpen`; "Down" in the head until M6
 * builds the death panel, ruled 2026-11-28): the same tile drawn as a status, not a button, read aloud as `label`.
 */
export function StatusRing({ words, label, onOpen, layout = 'tile', ...look }: RingLook & { words: string; label: string; onOpen?: () => void; layout?: RingLayout }) {
  const name = (
    <span className="status-ring__name" aria-hidden="true">
      {look.name}
    </span>
  );
  const time = words && (
    <span className="status-ring__words" aria-hidden="true">
      {words}
    </span>
  );
  const className = layout === 'tile' ? 'status-ring' : `status-ring status-ring--${layout}`;
  const inside = (
    <>
      <StatusRingMark {...look} big={layout === 'big'} />
      {layout === 'tile' && (
        <>
          {name}
          {time}
        </>
      )}
      {layout === 'named' && name}
      {layout === 'beside' && (
        <span className="status-ring__beside">
          {name}
          {time}
        </span>
      )}
    </>
  );
  if (!onOpen) {
    return (
      <span className={`${className} status-ring--static`} role="img" aria-label={label}>
        {inside}
      </span>
    );
  }
  return (
    <button type="button" className={className} aria-label={label} onClick={onOpen}>
      {inside}
    </button>
  );
}

/**
 * How a ring is laid out: `tile` (the 72 × 88 px tile, the words under the ring); `beside` (the Player screen's head
 * with one or two statuses, dec-13 C2, frame P2: the name and the time left in words at the ring's right); `bare` (the
 * head with three or more, frame P1: the ring alone, its name and time in its label and on the tap); `named` (the
 * Player screen's head on a tablet and a PC, mpd-4, frames 89-D1, 89-D3: the ring over its name, never its time,
 * which stays in its label and on the tap); `big` (another character's summary, 97-P18: the 84 px ring alone, its name
 * and time in its label and on the tap).
 */
export type RingLayout = 'tile' | 'beside' | 'bare' | 'named' | 'big';

/** The head's "+N" (dec-13 C2, frame P1): the statuses not in view, one tap away. */
export function StatusRingMore({ count, onOpen }: { count: number; onOpen: () => void }) {
  return (
    <button type="button" className="status-ring-more" aria-label={`${count} more: see every status`} onClick={onOpen}>
      {`+${count}`}
    </button>
  );
}

/** The Statuses row: the tiles, wrapping 12 px apart. */
export function StatusRingRow({ children, label = 'Statuses' }: { children: ReactNode; label?: string }) {
  return (
    <div className="status-ring-row" role="group" aria-label={label}>
      {children}
    </div>
  );
}
