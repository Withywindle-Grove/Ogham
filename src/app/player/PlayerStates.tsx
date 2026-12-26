// The Player screen's state lines (dec-13 C11; the self-review's states, built from parts the app already draws: the
// Busy text, the Error line with its secondary Try again, and the offline line of the setting rules, ⚑ 4 B of
// 2026-11-07). One of them stands at the top of the Player tab: while the screen first opens, if it can't, or while the
// rules are the device's stored copy. "Player screen states" in 06's inventory.
//
// The campaign store's states (page 71, perf P8; rulings pst-3 to pst-7, pst-10 to pst-12): the server that did not
// answer ("no-answer", at the top of a moved tab, over its last content or alone), the pill's sentence, and the screen
// emptied because access was taken away.
import { useEffect, useRef, useState } from 'react';
import { asOfWords } from '../campaignSetting.ts';
import { CampaignMenuProvider } from '../shellMenu.tsx';
import { CATCHING_UP_SAY, TopRow } from '../TopRow.tsx';

export type PlayerState = { kind: 'opening' } | { kind: 'failed'; onTryAgain: () => void } | { kind: 'no-answer'; onTryAgain: () => void } | { kind: 'offline'; asOf: string };

export function PlayerStateLine({ state }: { state: PlayerState }) {
  if (state.kind === 'opening') return <p role="status">Opening…</p>;
  if (state.kind === 'offline') {
    // One quiet line, gone when online.
    return (
      <p className="auth__meta" role="status">
        {asOfWords(state.asOf)}
      </p>
    );
  }
  // pst-4, pst-7: the Error line as built, no sign; Try again beside it (under it on a phone, where it wraps). It moves
  // the content down when it comes (pst-10). "Check your connection" is the offline words only ("failed"), kept as
  // built, with Try again beside them as for no-answer (#807, frame 71-D3).
  return (
    <div className="player-state-line">
      <p className="form-error" role="alert">
        {state.kind === 'no-answer' ? 'The server didn’t answer.' : 'Couldn’t open this character. Check your connection and try again.'}
      </p>
      <button type="button" className="button-secondary" onClick={state.onTryAgain}>
        Try again
      </button>
    </div>
  );
}

/** The pill's sentence on a phone (pst-12): the page's first line, in its flow, so it covers no row. */
export function CatchingUpSay() {
  return (
    <p className="catching-up-say catching-up-say--flow" role="status">
      {CATCHING_UP_SAY}
    </p>
  );
}

/**
 * The emptied screen (pst-5, pst-11; frames 71-E2, P6): the campaign can no longer be read (a member removed). A
 * nameless bar with ⋯ only, one line and one secondary button to the list of campaigns; no tabs, no name, no reason.
 * Focus moves to the line, and that is the one announcement (no live region as well).
 */
export function CampaignGone({ onGo, announce = true }: { onGo: () => void; /** Moves the focus to the line (false: another shows it next, and announces it). */ announce?: boolean }) {
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (announce) line.current?.focus({ preventScroll: true });
  }, [announce]);
  // The ⋯ keeps the app's menu only: no campaign's items or characters under it (an empty campaign menu).
  return (
    <CampaignMenuProvider>
    <section className="player player-gone-screen">
      <TopRow bare onBack={onGo} />
      <div className="player-gone">
        <p ref={line} tabIndex={-1} className="player-gone__line">
          You can no longer see this.
        </p>
        <button type="button" className="button-secondary" onClick={onGo}>
          See your campaigns
        </button>
      </div>
    </section>
    </CampaignMenuProvider>
  );
}

/** The pill and its sentence (pst-6): open from a tap on the pill until any tap closes it, or the fresh data is in. */
export function useCatchingUpSay(catchingUp: boolean): { pill: { open: boolean; onToggle: () => void } | undefined; sayShown: boolean } {
  const [open, setOpen] = useState(false);
  const sayShown = catchingUp && open;
  // Closed once the fresh data is in (set while rendering, React's way to adjust state to what changed).
  if (!catchingUp && open) setOpen(false);
  useEffect(() => {
    if (!sayShown) return;
    const close = (event: PointerEvent) => {
      if (event.target instanceof Element && event.target.closest('.offline-pill')) return;
      setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [sayShown]);
  return { pill: catchingUp ? { open, onToggle: () => setOpen((was) => !was) } : undefined, sayShown };
}
