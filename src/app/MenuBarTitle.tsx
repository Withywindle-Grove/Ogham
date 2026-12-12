import type { ReactNode } from 'react';

/**
 * The Menu bar's title with what mpd-7 gives the GM: the campaign's sigil before it, and the whole a tap named
 * "Rename <campaign> and change its sigil". With neither, the title alone; with a sigil and no tap (a retired campaign),
 * the two side by side.
 */
export function MenuBarTitle({ sigil, tap, children }: { sigil?: ReactNode; tap?: { label: string; onOpen: () => void }; children: ReactNode }) {
  if (!sigil && !tap) return <>{children}</>;
  const inner = (
    <>
      {sigil && (
        <span className="top-row__title-sigil" aria-hidden="true">
          {sigil}
        </span>
      )}
      {children}
    </>
  );
  return tap ? (
    <button type="button" className="top-row__title-tap" aria-label={tap.label} onClick={tap.onOpen}>
      {inner}
    </button>
  ) : (
    <span className="top-row__title-tap">{inner}</span>
  );
}
