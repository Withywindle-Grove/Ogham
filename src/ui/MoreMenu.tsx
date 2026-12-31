import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from './icons.tsx';
import type { SetIconName } from './iconSet.ts';
import { Dialog, SheetScope } from './Dialog.tsx';
import { TextSizeToggle } from './TextSizeToggle.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';
import './MoreMenu.css';

/** How near the screen's side the panel may stand (px). */
const EDGE = 8;

// The ⋯ button and the small panel it opens. Closes on Escape, a tap outside, or choosing an action in it
// (a setting you switch, like the theme or text size, leaves it open).
export function MoreMenu({
  label,
  startOpen = false,
  children,
  specimen = false,
}: {
  label: string;
  startOpen?: boolean;
  children: ReactNode;
  /** A gallery example only: a tap or click outside leaves it open and goes where it lands. */
  specimen?: boolean;
}) {
  const [open, setOpen] = useState(startOpen);
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  // The panel opens to the left from its button. Where that runs off the screen's left edge (a phone's row), it opens to
  // the right from it, moved back as far as the right edge needs (#2453).
  useLayoutEffect(() => {
    const box = panel.current?.getBoundingClientRect();
    if (!open || !panel.current || !root.current || !box?.width || box.left >= EDGE) return;
    const from = root.current.getBoundingClientRect().left;
    // The Scene's bar hangs the panel from its own right group, not from ⋯ (TopRow.css), so `left` counts from there.
    const hung = (panel.current.offsetParent ?? root.current).getBoundingClientRect().left;
    const left = Math.max(EDGE, Math.min(from, document.documentElement.clientWidth - EDGE - box.width));
    panel.current.style.right = 'auto';
    panel.current.style.left = `${left - hung}px`;
  }, [open]);
  // Opened from the keyboard (Enter or Space: a click with no pointer), focus goes into the menu, to its first item
  // (audit fix 3c, 2026-11-24); Escape puts it back on ⋯. A tap leaves focus where it was, as before.
  const byKeyboard = useRef(false);
  useEffect(() => {
    if (!open || !byKeyboard.current) return;
    byKeyboard.current = false;
    root.current?.querySelector<HTMLElement>('.more-menu__panel button, .more-menu__panel [href]')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    // A finger's or a pen's tap outside only closes it (06 rule 12, fix-more-menu-tap; as pop-ups, fix-tap-through): the
    // press is remembered and the same tap's click closes it, stopped before it reaches what lies under the finger. A
    // mouse closes it on the press, as before (its click goes where it lands). A press the browser cancels (a scroll) or
    // a key press forgets the remembered one; a click with no press of its own (a key) is let through.
    let downOutside = false;
    const onPointer = (event: PointerEvent) => {
      const outside = !root.current?.contains(event.target as Node);
      const finger = event.pointerType === 'touch' || event.pointerType === 'pen';
      downOutside = outside && finger;
      if (outside && !finger) setOpen(false);
    };
    const onCancel = () => {
      downOutside = false;
    };
    const onClick = (event: MouseEvent) => {
      if (!downOutside) return;
      downOutside = false;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      downOutside = false;
      if (event.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    // A gallery example (`specimen`) has no tap-outside handling: it stays shown open and the tap goes where it lands.
    if (!specimen) {
      document.addEventListener('pointerdown', onPointer);
      document.addEventListener('pointercancel', onCancel);
      document.addEventListener('click', onClick, true);
    }
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('pointercancel', onCancel);
      document.removeEventListener('click', onClick, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, specimen]);

  return (
    <div className="more-menu" ref={root}>
      <button
        ref={button}
        type="button"
        className="more-menu__button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(event) => {
          byKeyboard.current = !open && event.detail === 0;
          setOpen((value) => !value);
        }}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <div
          id={panelId}
          ref={panel}
          className="more-menu__panel"
          onClick={(event) => {
            const chosen = (event.target as HTMLElement).closest('button');
            if (chosen && !chosen.hasAttribute('aria-pressed')) setOpen(false);
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/**
 * ⋯ as a Sheet (plan m5b-players-screens-standard A1; final draft 9's rule, pattern 13): the same button, opening a
 * Sheet named "More" over the dimmed page (from the bottom on a phone, beside the button on a tablet) instead of the
 * small panel. Its children are the screen's own options first, then (where the screen has no drawer) a divider and
 * the app's menu. Choosing an item closes it; a setting that stays on screen (a pressed button: theme, text size)
 * leaves it open, as the panel does.
 */
export function MoreSheet({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  // Focus goes back to ⋯ as its sheet closes (A1): the Dialog's own rule.
  const close = () => setOpen(false);
  return (
    <>
      <button type="button" className="more-menu__button" aria-label={label} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        <span aria-hidden="true">⋯</span>
      </button>
      {open && (
        <SheetScope.Provider value>
          <Dialog label="More" onClose={close}>
            <div
              className="more-sheet"
              onClick={(event) => {
                const chosen = (event.target as HTMLElement).closest('button');
                if (chosen && !chosen.hasAttribute('aria-pressed') && chosen.closest('.more-menu__section--items')) setOpen(false);
              }}
            >
              {children}
            </div>
          </Dialog>
        </SheetScope.Provider>
      )}
    </>
  );
}

// One option in a ⋯ menu (ruled 2026-10-26): a symbol in the accent colour beside the words (never instead of
// them), in a 48 px row with no gap to the next.
/** One ⋯ item: its own icon (B11), its words, and optionally a line under them saying what it does (B7). */
/** What a row's icon is about (std-37), as on the tiles (RaisedTile.tsx, `TileMeaning`); none: the accent. */
export type MenuTone = 'people' | 'time' | 'land' | 'rules' | 'muted';

export function MenuItem({
  icon,
  tone,
  avatar,
  current = false,
  onClick,
  children,
  sub,
  unavailable,
}: {
  /** The item's symbol; or, instead, `avatar`: a letter in a ring (a character in the phone's drawer, slice E). */
  icon?: IconName | SetIconName;
  avatar?: string;
  tone?: MenuTone;
  /** Where you are now (the drawer's active character): the Selected wash, and "current" for screen readers. */
  current?: boolean;
  onClick: () => void;
  children: ReactNode;
  sub?: string;
  /** Why it can't be used now (#2466): the words muted, the icon grey. The tap still runs, so the caller says why; a screen reader hears it here. */
  unavailable?: string;
}) {
  const subId = useId();
  const whyId = useId();
  return (
    <button
      type="button"
      className={['more-menu__item', current && 'more-menu__item--current', unavailable && 'more-menu__item--unavailable'].filter(Boolean).join(' ')}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
      aria-disabled={unavailable ? true : undefined}
      aria-describedby={[sub && subId, unavailable && whyId].filter(Boolean).join(' ') || undefined}
    >
      {avatar !== undefined ? (
        <span className="more-menu__avatar" aria-hidden="true">
          {avatar}
        </span>
      ) : (
        <span className={`more-menu__symbol${tone ? ` more-menu__symbol--${tone}` : ''}`}>{icon && <Icon name={icon} />}</span>
      )}
      {sub ? (
        <span className="more-menu__words">
          <span>{children}</span>
          <span id={subId} className="more-menu__sub" aria-hidden="true">
            {sub}
          </span>
        </span>
      ) : (
        children
      )}
      {/* `hidden`: no part of the row's name, and the description may still point at it. */}
      {unavailable && (
        <span id={whyId} hidden>
          {unavailable}
        </span>
      )}
    </button>
  );
}

/** A group of MenuItems; the next group sits below a thin divider. */
export function MenuItems({ children }: { children: ReactNode }) {
  return <div className="more-menu__section more-menu__section--items">{children}</div>;
}

/**
 * This device: the theme and text size, below a divider in every ⋯ menu; `extra`, a screen's own device rows after
 * them, given in the drawer's foot only (the GM's "Fold the header when idle", FB-14).
 */
export function DeviceMenuSection({ extra }: { extra?: ReactNode } = {}) {
  return (
    <div className="more-menu__section">
      <p className="label">This device</p>
      <p className="auth__meta">Theme</p>
      <ThemeToggle />
      <p className="auth__meta">Text size</p>
      <TextSizeToggle />
      {extra}
    </div>
  );
}
