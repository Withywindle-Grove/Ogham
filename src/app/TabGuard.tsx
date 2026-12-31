// One broken tab does not take the app with it (#2694; mockups/players/png/error-page-*.png, approved 2026-12-30). React
// takes the whole page away when a part throws while it draws and nothing catches it. So each tab's body, the player's and
// the GM's, stands inside a TabGuard: its fault leaves an error line in that tab, and the top row, the menu and the other
// tabs work on. A fault above the tabs (the campaign's screen itself) is not caught here (#2696).
//   * "This page couldn’t open." with Try again, which draws the tab afresh.
//   * A fault again soon after Try again: "This page still can’t open. The other pages work." with Reload, which loads the
//     app again where the person was. Nothing kept on the device is cleared: offline, that copy is all there is to show.
//   * A tab left and shown again forgets its fault and draws afresh, the player's kept tabs as the GM's sections.
// A screen whose code did not arrive keeps its own words (lazyScreen.tsx, LoadBoundary).
import { Component, createRef, type ReactNode } from 'react';
import { ErrorLine } from '../ui/ErrorLine.tsx';
import { keepPlaceForReload } from './placeOnReload.ts';

export const TAB_FAULT = 'This page couldn’t open.';
export const TAB_FAULT_AGAIN = 'This page still can’t open. The other pages work.';

/** A fault within this time of Try again is the same fault back; a later one is a new one, with Try again first. */
const SAME_FAULT_MS = 60 * 1000;

const reloadPage = () => window.location.reload();

interface GuardProps {
  /** What the tab gave to the top row (its session, time and date), drawn in its place while the tab is broken. */
  header?: ReactNode;
  /** Whether the tab shows; a player's tab stays drawn while hidden (KeptTab). */
  shown?: boolean;
  children: ReactNode;
  /** The page's own reload, which a test can't run; the place is kept before it either way. */
  reload?: () => void;
}

interface GuardState {
  fault: 'none' | 'first' | 'again';
  /** How many faults so far: each has a line of its own, so it is spoken again. */
  count: number;
}

export class TabGuard extends Component<GuardProps, GuardState> {
  state: GuardState = { fault: 'none', count: 0 };
  private triedAt: number | null = null;
  private readonly button = createRef<HTMLButtonElement>();

  static getDerivedStateFromError(): Partial<GuardState> {
    return { fault: 'first' };
  }

  componentDidCatch() {
    const again = this.triedAt !== null && Date.now() - this.triedAt < SAME_FAULT_MS;
    this.setState(({ count }) => ({ fault: again ? 'again' : 'first', count: count + 1 }), () => {
      // The tapped Try again went with the line it stood in: the focus goes to the button that took its place.
      if (again && document.activeElement === document.body) this.button.current?.focus({ preventScroll: true });
    });
  }

  componentDidUpdate(before: GuardProps) {
    if (this.state.fault === 'none' || this.props.shown === before.shown || this.props.shown === false) return;
    this.triedAt = null;
    this.setState({ fault: 'none' });
  }

  private readonly tryAgain = () => {
    this.triedAt = Date.now();
    this.setState({ fault: 'none' });
  };

  private readonly reload = () => {
    keepPlaceForReload();
    (this.props.reload ?? reloadPage)();
  };

  render() {
    const { fault, count } = this.state;
    if (fault === 'none') return this.props.children;
    const again = fault === 'again';
    return (
      <>
        {/* In a hidden tab it goes on reading the time: the top row draws only the shown tab's words. */}
        <QuietGuard>{this.props.header}</QuietGuard>
        <ErrorLine
          key={count}
          action={
            <button ref={this.button} type="button" className="button-secondary" onClick={again ? this.reload : this.tryAgain}>
              {again ? 'Reload' : 'Try again'}
            </button>
          }
        >
          {again ? TAB_FAULT_AGAIN : TAB_FAULT}
        </ErrorLine>
      </>
    );
  }
}

/** A part the page can do without: its fault leaves nothing in its place. */
export class QuietGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
