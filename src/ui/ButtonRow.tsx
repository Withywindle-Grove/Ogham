// The row of choices (std-7, std-12, prt-2, prt-12; page 105, 105-3 and 105-3P; #2322): one pill cut into parts, the
// one look for a choice, for a sheet's tabs and for answers that act at once. It stays one row while its words fit.
// Where they do not, three to five parts take two rows; any other count, or words that do not fit two rows, the list.
// Where one part is chosen the row is a soft track, and the chosen part a raised pill (std-51) that glides to the next
// pick (std-42, glide.ts). Answers that act at once keep the lines.
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { Icon, type IconName } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import { endGlide, useGlide } from './glide.ts';
import { onFonts, wordWidths } from './wordWidths.ts';
import './ButtonRow.css';

/**
 * One row is `row`, equal parts; `tight`, the same with less room beside the words; or `words`, each part by the length
 * of its words, for one long name among short ones. Then `two` rows, and the `list`.
 */
type Shape = 'row' | 'tight' | 'words' | 'two' | 'list';

/** Whether every part shows its words whole, and clear of its end: read under `data-measure` (ButtonRow.css). By more than a pixel: WebKit rounds the two widths apart by one. */
const wordsFit = (row: HTMLElement) => [...row.children].every((part) => part.scrollWidth <= part.clientWidth + 1);

/** Gives the row the first shape its words fit. */
function shapeRow(row: HTMLElement): void {
  const count = row.children.length;
  endGlide(row);
  // Three and four parts keep equal widths, in two rows (105-3); five fill one row by their words first, and so do tabs
  // on a pop-up's first line, which stay on the line of its ✕ (97-G11, 97-H6).
  const byWords = (count !== 3 && count !== 4) || row.parentElement?.classList.contains('dialog__first-row');
  const shapes: Shape[] = ['row', 'tight', ...(byWords ? (['words'] as const) : []), ...(count >= 3 && count <= 5 ? (['two'] as const) : []), 'list'];
  row.toggleAttribute('data-measure', true);
  for (const shape of shapes) {
    row.dataset.shape = shape;
    if (shape === 'list' || wordsFit(row)) break;
  }
  row.removeAttribute('data-measure');
}

/**
 * Keeps the row in the shape its words fit: before the first paint, as its words change, on a resize, once the webfonts
 * are in and at a new text size. Each measure starts from one row, so the shapes never flip each other. The shape is an attribute
 * set here, not kept in state.
 */
function useRowShape(words: string, fixed: boolean): RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const row = ref.current;
    if (!row || fixed) return;
    let open = true;
    let frame = 0;
    // What the shape hangs on. The box round the row too: a list in a box as wide as its words does not grow with it.
    const state = () => [row.clientWidth, row.parentElement?.clientWidth, getComputedStyle(row).fontSize, wordWidths(row.children)].join('|');
    let measured = '';
    const run = () => {
      // A row that is not drawn (a hidden tab) keeps its shape.
      if (!open || row.clientWidth === 0) return;
      shapeRow(row);
      measured = state();
    };
    const runIfChanged = () => {
      if (open && state() !== measured) run();
    };
    run();
    // In the next frame: a change of shape inside the observer's own call is a loop to the browser.
    const size =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(runIfChanged);
          })
        : null;
    size?.observe(row);
    if (row.parentElement) size?.observe(row.parentElement);
    const fontsDone = onFonts(runIfChanged);
    // The text size: applyTextSize writes it on the root, which can leave the row's box as it was.
    const sized = typeof MutationObserver !== 'undefined' ? new MutationObserver(run) : null;
    sized?.observe(document.documentElement, { attributes: true, attributeFilter: ['data-text-size'] });
    return () => {
      open = false;
      fontsDone();
      sized?.disconnect();
      cancelAnimationFrame(frame);
      size?.disconnect();
    };
  }, [words, fixed]);
  return ref;
}

/** One part of the row. */
export interface RowOption<T extends string> {
  value: T;
  label: string;
  /** Its spoken name, where the label alone does not say it ("Up to The mill"). */
  said?: string;
  /** The option's icon from the app's set, at the left of its word (09 `la-1130-icon-left`). */
  icon?: IconName | SetIconName;
  /** A state's colour (the trap's): picked, its pill takes it: `danger` red, `safe` green, `spent` blue. */
  tone?: 'danger' | 'safe' | 'spent';
  /** A choice that players do not see (a make whose eye is shut, #2260; std-51f): a closed eye before its word. `said` tells it. */
  quiet?: boolean;
  /** A reaction's range and meaning (`reaction` only). */
  range?: string;
  meaning?: string | null;
}

export function ButtonRow<T extends string>({
  label,
  options,
  value,
  onChange,
  answers = false,
  reaction = false,
  slide = false,
}: {
  label: string;
  options: readonly RowOption<T>[];
  /** Null while there is no answer: no part looks picked (#2100). */
  value: T | null;
  /** Gets the tapped button too, for a pop-up that points at it. */
  onChange: (value: T, button: HTMLButtonElement) => void;
  /** Each part is an answer that acts at once (the encounter's steps, enc-2), so none is ever a pressed choice. */
  answers?: boolean;
  /** With `answers`, the encounter's Reaction (97-G17): always the list, the range at the left, then the result and its meaning. */
  reaction?: boolean;
  /** One line that slides sideways where it does not fit, never a list: the bands of a long table (creation's range bar). */
  slide?: boolean;
}) {
  const ref = useRowShape(options.map((o) => `${o.quiet ? '-' : ''}${o.label}`).join('\u0000'), slide || reaction);
  const picked = answers ? -1 : options.findIndex((o) => o.value === value);
  useGlide(ref, picked);
  return (
    <div ref={ref} className={`button-row${answers ? '' : ' button-row--choice'}${reaction ? ' button-row--reaction' : ''}${slide ? ' button-row--slide' : ''}`} data-shape={reaction ? 'list' : 'row'} data-picked={picked < 0 ? undefined : ''} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-label={reaction ? [o.range, o.label, o.meaning].filter(Boolean).join(', ') : o.said}
          aria-pressed={answers ? undefined : value === o.value}
          data-tone={o.tone}
          onClick={(event) => onChange(o.value, event.currentTarget)}
        >
          {reaction ? (
            <>
              <span className="button-row__range">{o.range}</span>
              <span className="button-row__meaning">
                <strong>{o.label}</strong> {o.meaning}
              </span>
            </>
          ) : (
            <>
              {o.quiet && <Icon name="eye-shut" size={20} />}
              {o.icon && <Icon name={o.icon} size={20} />}
              {/* The words hold the width of their bold face, so a pick moves nothing and the fit does not hang on it. */}
              <span className="button-row__words" data-words={o.label}>
                {o.label}
              </span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}
