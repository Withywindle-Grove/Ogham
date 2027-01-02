// @vitest-environment jsdom
// The gliding mark (std-42; docs/specs/motion.md, MOT1): which movement a row asks the browser for. How it looks is a
// real browser's to show (tests/layout/choiceRow.spec.ts). Invented words only. Purposes:
//   1. A new pick glides from the old part's place to its own; the first pick, and a draw with the same pick, move nothing.
//   2. A tap while the mark is under way starts from where the mark is, not from the old part.
//   3. A part of another size: the mark changes its size on the way.
//   4. With Reduce Motion on, nothing moves, and the pick still shows.
//   5. Answers that act at once have no mark, so nothing glides.
//   6. The phone's tab bar shows the tapped tab before its page is ready.
//   7. A time token is read in ms and in s.
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense, use, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ButtonRow } from './ButtonRow.tsx';
import { milliseconds } from './glide.ts';
import { SectionNav } from './SectionNav.tsx';

interface Moved {
  part: string | null;
  from: Keyframe;
  mark: string | null | undefined;
}
let moved: Moved[] = [];
/** How far the running movement has come, 0 to 1. */
let progress = 1;
/** Each part's width, by its words; the parts stand side by side. */
const widths: Record<string, number> = {};
let reduced = false;

beforeEach(() => {
  moved = [];
  progress = 1;
  reduced = false;
  for (const key of Object.keys(widths)) delete widths[key];
  const width = (el: Element) => (el.tagName === 'BUTTON' ? (widths[el.textContent ?? ''] ?? 100) : 400);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return width(this);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
    let left = 0;
    for (let el = this.previousElementSibling; el; el = el.previousElementSibling) left += width(el);
    return left;
  });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }));
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value(this: HTMLElement, frames: Keyframe[], options: KeyframeAnimationOptions) {
      moved.push({ part: this.textContent, from: frames[0]!, mark: options.pseudoElement });
      return { cancel() {}, effect: { getComputedTiming: () => ({ progress }) } };
    },
  });
});

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Row({ start = null, answers }: { start?: string | null; answers?: boolean }) {
  const [picked, setPicked] = useState(start);
  return <ButtonRow label="Time" answers={answers} options={['Turns', 'Hours', 'Days'].map((word) => ({ value: word, label: word }))} value={picked} onChange={setPicked} />;
}
const tap = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('the gliding mark', () => {
  it('glides from the old pick to the new one, and not at a first pick or the same one', async () => {
    render(<Row />);
    await tap('Turns');
    await tap('Turns');
    expect(moved).toEqual([]);
    await tap('Days');
    expect(moved).toEqual([{ part: 'Days', from: { transform: 'translate(-200px, 0px)' }, mark: '::before' }]);
  });

  it('goes on from where it is when a tap comes while it is under way', async () => {
    render(<Row start="Turns" />);
    await tap('Days');
    // Three quarters of the way from Turns (0) to Days (200): it stands at 150, which is 50 right of Hours.
    progress = 0.75;
    await tap('Hours');
    expect(moved[1]).toMatchObject({ part: 'Hours', from: { transform: 'translate(50px, 0px)' } });
  });

  it('changes its size on the way to a part of another size', async () => {
    widths.Days = 160;
    vi.stubGlobal('getComputedStyle', () => ({ width: '152px', height: '40px', getPropertyValue: () => '' }));
    render(<Row start="Turns" />);
    // Not by a tap: the faked style would stop it.
    act(() => screen.getByText('Days').closest('button')!.click());
    expect(moved[0]!.from).toEqual({ transform: 'translate(-200px, 0px)', width: '92px', height: '40px' });
  });

  it('moves nothing with Reduce Motion on, and shows the pick', async () => {
    reduced = true;
    render(<Row start="Turns" />);
    await tap('Days');
    expect(moved).toEqual([]);
    expect(screen.getByRole('button', { name: 'Days' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('has no mark for answers that act at once', async () => {
    render(<Row start="Turns" answers />);
    await tap('Days');
    expect(moved).toEqual([]);
  });

  it('shows the tapped tab of the phone’s bar before its page is ready', async () => {
    let ready = () => {};
    const words = new Promise<string>((done) => (ready = () => done('The ferry is late.')));
    const Page = ({ tab }: { tab: string }) => <p>{tab === 'log' ? use(words) : 'Nobody is here.'}</p>;
    function Phone() {
      const [tab, setTab] = useState<'scene' | 'log'>('scene');
      return (
        <>
          <Suspense fallback={null}>
            <Page tab={tab} />
          </Suspense>
          <SectionNav label="Main" tabs={[{ id: 'scene', name: 'Scene', icon: 'scene' }, { id: 'log', name: 'Log', icon: 'open-book' }]} current={tab} onSelect={setTab} />
        </>
      );
    }
    render(<Phone />);
    // A plain tap in act: after user-event's own, the page that waits is never drawn again in jsdom.
    await act(async () => screen.getByRole('button', { name: 'Log' }).click());
    expect(screen.getByRole('button', { name: 'Log' }).getAttribute('aria-current')).toBe('page');
    expect(screen.queryByText('The ferry is late.')).toBeNull();
    // The bar says that the page is on its way, and then no longer.
    expect(screen.getByRole('navigation').hasAttribute('data-going')).toBe(true);
    expect(moved).toMatchObject([{ part: 'Log', mark: '::after' }]);
    await act(async () => {
      ready();
      await words;
    });
    expect(screen.getByText('The ferry is late.')).toBeTruthy();
    expect(screen.getByRole('navigation').hasAttribute('data-going')).toBe(false);
    expect(screen.getByRole('button', { name: 'Log' }).getAttribute('aria-current')).toBe('page');
    expect(moved).toHaveLength(1);
  });

  it('reads a time in ms and in s', () => {
    expect([' 220ms', '.22s', '0.45s', ''].map(milliseconds)).toEqual([220, 220, 450, 0]);
  });
});
