// The raised tile (spec scene-build, "Rules for the whole Scene": Tiles, Tile words; #1654; page 97, 97-G1, 97-G5, 97-G9,
// 97-H1, approved 2026-12-21): one button, an icon over a word, lifted off the page. Each later piece of the Scene
// composes it. The page keeps one glow at a time: it says which tile glows, and the tile only draws it. An unavailable tile (99-P32, 99-P33) keeps its button and its tap.
import { useId, useLayoutEffect, useRef, type MouseEvent, type ReactNode } from 'react';
import type { CoinMetal } from '../modules/inventory/coinWords.ts';
import './RaisedTile.css';

/** What an icon is about, never a colour (std-24, std-27): `coin-…` is the metal of the coin it names. */
export type TileMeaning = 'people' | 'fight' | 'time' | 'land' | 'rules' | 'goods' | `coin-${CoinMetal}`;

/**
 * The smallest a row's words shrink to, as a share of their full size: 16 px of 24, or of a phone's 19; 14 of 16 in a
 * phone's row with a portrait. Under it a word wraps.
 */
function smallestOf(row: HTMLElement): number {
  // RaisedTile.css gives the row the least size and, while it is measured, each word its full size.
  const size = (el: Element | null) => (el ? parseFloat(getComputedStyle(el).fontSize) : NaN);
  return size(row) / size(row.querySelector('.raised-tile__word'));
}

/**
 * The share of the full size at which every word fits its tile on one line: 1 where all fit, never under `smallest`.
 * `room` is the width a tile gives its word, `needs` the word's width on one line at the full size.
 */
function rowFit(words: readonly { room: number; needs: number }[], smallest: number): number {
  // `room` is a whole pixel, up to half more than the tile has; and a pixel to spare, for a word that only just fits.
  const fits = words.filter((w) => w.needs > w.room - 0.5).map((w) => (w.room - 1) / w.needs);
  return Math.max(smallest, Math.min(1, ...fits));
}

/** The width of its text on one line, with its fraction: `scrollWidth` loses it, and 93.4 px in 93 px breaks a word. */
function textWidth(word: Element): number {
  const text = document.createRange();
  text.selectNodeContents(word);
  return text.getBoundingClientRect().width;
}

/** The width of its widest part that no line may break: a line breaks between words only. */
function widestPart(word: Element): number {
  const text = word.firstChild;
  if (!(text instanceof Text)) return 0;
  const part = document.createRange();
  return Math.max(
    0,
    ...[...text.data.matchAll(/\S+/g)].map((m) => {
      part.setStart(text, m.index);
      part.setEnd(text, m.index + m[0].length);
      return part.getBoundingClientRect().width;
    }),
  );
}

function fitRow(row: HTMLElement) {
  // Not laid out (a hidden tab): nothing to measure.
  if (row.clientWidth === 0) return;
  row.removeAttribute('data-smallest');
  row.setAttribute('data-measuring', '');
  const words = [...row.querySelectorAll('.raised-tile__word')].map((w) => ({ room: w.clientWidth, needs: textWidth(w), part: widestPart(w) }));
  const smallest = smallestOf(row);
  row.removeAttribute('data-measuring');
  const fit = rowFit(words, smallest);
  row.style.setProperty('--tile-fit', String(fit));
  if (fit > smallest) return;
  // At the smallest size the tiles' side padding is halved, so that a line that only just fits stays whole, still clear of
  // the tile's edges (#2357). A single word wider than that takes the tile's whole width before it may break.
  row.setAttribute('data-smallest', '');
  const tooWide = [...row.querySelectorAll('.raised-tile__word')].some((w, i) => words[i]!.part * smallest > w.clientWidth - 1);
  if (tooWide) row.setAttribute('data-smallest', 'whole');
}

/**
 * One row of raised tiles, `columns` wide. The words of the row shrink together, their icons with them, until each fits
 * its tile on one line; at the least size (`smallestOf`) a word that still does not fit wraps between words. `label`
 * names the group for a screen reader, where the row is a tile's own small tiles.
 *
 * `columns="portrait"` (#2141; page 104, 104-A1 to A7, Q1 to Q5): a round portrait first, then lower tiles that share
 * the rest of the row, however many there are. On a phone the first tile stands beside the portrait and the others share
 * the second row.
 */
export function RaisedTiles({ columns = 3, label, children }: { columns?: 2 | 3 | 4 | 'portrait'; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return;
    let live = true;
    const fit = () => {
      if (live) fitRow(row);
    };
    fit();
    // The row's width and the device's text size (a tile's height follows it), its words, and the webfont's arrival.
    // A new size is fitted in the next frame: fitting changes the row's own height, which the observer may not do.
    const size = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => requestAnimationFrame(fit)) : null;
    size?.observe(row);
    const words = new MutationObserver(fit);
    words.observe(row, { childList: true, characterData: true, subtree: true });
    // WebKit never fires `loadingdone` (gate finding F8): wait on `ready`, now and after each `loading`.
    const fontSet = 'fonts' in document ? document.fonts : null;
    const fontsIn = () => void fontSet?.ready.then(fit);
    fontsIn();
    fontSet?.addEventListener('loading', fontsIn);
    return () => {
      live = false;
      size?.disconnect();
      words.disconnect();
      fontSet?.removeEventListener('loading', fontsIn);
    };
  }, [columns]);
  return (
    <div ref={ref} className={`raised-tiles raised-tiles--${columns}`} {...(label ? { role: 'group', 'aria-label': label } : {})}>
      {children}
    </div>
  );
}

/**
 * Quiet; glowing, for the one thing that needs the person now; accent, for the page's one accent button; washed, for
 * Memorise and Pray alone (mgt-3, mgt-33): the tone's pale wash and its edge, with no glow.
 */
export type RaisedTileLook = 'quiet' | 'glowing' | 'accent' | 'washed';

/**
 * One tile. `word` is what it shows, never ending in "…"; `name` is its spoken name where the word is not enough, and
 * holds the word ("Caller: No caller"). `open` is for a tile that shows its own small tiles under the row: whether they
 * show now (the ink ring, on any look). `selected` is for a tile of a strip to choose from (100-P23's six types): whether it
 * is the chosen one, in the Selected wash and edge. `tone` is the quiet icon's meaning, and a washed tile's magic: `arcane`, `gold`
 * or `disfavour`. `wide` spans two columns. `unavailable` looks grey and sunken, whatever its `look` and `tone` (#1837; page 99, 99-P32, 99-P33): it stays
 * a button, and its tap must say why (`useBlockedSheet`); given as words, a screen reader hears them as the tile's description (#2424). `line` is one quiet line under the word (100-P1: the smaller
 * coins). `beside` is the icon at the word's left, as low as a button (100-Q1: Add item on a phone).
 */
export function RaisedTile({
  look = 'quiet',
  icon,
  word,
  name,
  open,
  selected,
  tone = 'muted',
  wide = false,
  line,
  beside = false,
  unavailable = false,
  className,
  onClick,
}: {
  look?: RaisedTileLook;
  icon: ReactNode;
  word: ReactNode;
  name?: string;
  open?: boolean;
  selected?: boolean;
  tone?: 'muted' | TileMeaning | 'gold' | 'arcane' | 'disfavour';
  wide?: boolean;
  line?: ReactNode;
  beside?: boolean;
  unavailable?: boolean | string;
  /** A name for its caller to find it by (the Scene puts the focus back on Light), never a look. */
  className?: string;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const why = useId();
  const classes = ['raised-tile', `raised-tile--${unavailable ? 'quiet' : look}`, tone !== 'muted' && !unavailable && `raised-tile--${tone}-icon`, unavailable && 'raised-tile--unavailable', open && 'raised-tile--open', wide && 'raised-tile--wide', beside && 'raised-tile--beside', className];
  return (
    <button type="button" className={classes.filter(Boolean).join(' ')} aria-label={name} aria-expanded={open} aria-pressed={selected} aria-disabled={!!unavailable || undefined} aria-describedby={typeof unavailable === 'string' ? why : undefined} onClick={onClick}>
      <span className="raised-tile__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="raised-tile__word">{word}</span>
      {line ? <span className="raised-tile__line">{line}</span> : null}
      {/* `hidden`: no part of the tile's name or its look; a description may still point at it. */}
      {typeof unavailable === 'string' && (
        <span id={why} hidden>
          {unavailable}
        </span>
      )}
    </button>
  );
}
