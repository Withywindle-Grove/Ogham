// @vitest-environment jsdom
// The words of the Scene's header (scene-build SB2; #1670; page 97, 97-G1, 97-G2, 97-G40, 97-P3, approved 2026-12-21), as
// parts: what they draw, what a tap opens, and that they stand in the places the top row leaves for them.
// What it checks, in plain words:
//   * the session: "Session 12, turn 148"; for the GM "Session 12" is a button read aloud "Session 12. Change the
//     number"; between expeditions the session alone; nothing before the first session (gpp-13);
//   * the date: "Day 14, 14 Thawmonth", the season said to a screen reader; unset, one button "Day 1. Set the date";
//   * each part stands in its own place in the header, and with no header in one line of its own.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SceneBarDate, SceneBarSession, SceneHeaderParts } from './SceneBarWords.tsx';
import { SceneHeaderProvider, ScenePlace, useSceneHeaderHost } from './sceneHeader.tsx';

afterEach(cleanup);

describe('the session (SB2)', () => {
  // Purpose (SB2, "Session N, turn N"; FX2-14): the turn stands beside the session, whose name is the GM's way to its number.
  it('says the session and its turn, the session the GM’s tap', () => {
    const onNumber = vi.fn();
    const { container } = render(<SceneBarSession session="Session 12" turn="turn 148" onNumber={onNumber} />);
    expect(container.textContent).toBe('Session 12, turn 148');
    fireEvent.click(screen.getByRole('button', { name: 'Session 12. Change the number' }));
    expect(onNumber).toHaveBeenCalledTimes(1);
  });

  // Purpose: a player has no number to change, so the words are plain; between expeditions there is no turn (97-G40).
  it('is plain words for a player, and the session alone with no turn', () => {
    const { container, rerender } = render(<SceneBarSession session="Session 1" turn="turn 3" />);
    expect(container.textContent).toBe('Session 1, turn 3');
    rerender(<SceneBarSession session="Session 1" />);
    expect(container.textContent).toBe('Session 1');
    expect(screen.queryByRole('button')).toBeNull();
  });

  // Purpose (DC4; pst-8, 80-C4): a turn shown at the tap that went back fades once, the turn alone, not the session; a turn
  // that went back before the header was drawn does not.
  it('fades the turn when it goes back', () => {
    const { container, rerender } = render(<SceneBarSession session="Session 1" turn="turn 4" returnedAt={5} />);
    expect(container.querySelector('.value-return')).toBeNull();
    rerender(<SceneBarSession session="Session 1" turn="turn 3" returnedAt={9} />);
    expect(container.querySelector('.value-return')?.textContent).toBe(', turn 3');
    expect(container.textContent).toBe('Session 1, turn 3');
  });

  // Purpose (gpp-13): before the first session nothing stands there.
  it('is empty before the first session', () => {
    const { container } = render(<SceneBarSession session={null} />);
    expect(container.textContent).toBe('');
  });
});

describe('the date (SB2)', () => {
  // Purpose (SB2, "Day N, D Month"): the day and the date; the season has no picture and is said to a screen reader.
  it('says the day and the date, and the season to a screen reader', () => {
    const { container } = render(<SceneBarDate day="Day 14" date="14 Thawmonth" season="spring" />);
    expect(container.textContent).toBe('Day 14, 14 Thawmonth, spring');
    expect(container.querySelector('.visually-hidden')?.textContent).toBe(', spring');
    expect(container.querySelector('svg')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  // Purpose: with no calendar the date is the day alone.
  it('says the day alone with no calendar date', () => {
    const { container } = render(<SceneBarDate day="Day 999" date={null} season={null} />);
    expect(container.textContent).toBe('Day 999');
  });

  // Purpose (st-2): while the date is unset the whole date is one button that sets it.
  it('is one button while the date is unset', () => {
    const onSet = vi.fn();
    render(<SceneBarDate day="Day 1" date={null} season={null} onSet={onSet} />);
    fireEvent.click(screen.getByRole('button', { name: 'Day 1. Set the date' }));
    expect(onSet).toHaveBeenCalledTimes(1);
  });
});

describe('the parts in the header (SB2)', () => {
  const parts = (
    <SceneHeaderParts session={{ session: 'Session 12', turn: 'turn 148' }} date={{ day: 'Day 999', date: null, season: null }} diagram={<i>the arc</i>} menu={<button type="button">Time options</button>} />
  );
  function Header({ row }: { row: boolean }) {
    const header = useSceneHeaderHost();
    return (
      <SceneHeaderProvider header={header}>
        {row && (
          <header>
            <ScenePlace fill={header.setSession} className="session" />
            <ScenePlace fill={header.setDiagram} className="diagram" />
            <ScenePlace fill={header.setDate} className="date" />
            <ScenePlace fill={header.setMenu} className="menu" />
          </header>
        )}
        <main>{parts}</main>
      </SceneHeaderProvider>
    );
  }

  // Purpose: the Scene owns its words, the top row their places; while the row draws no place (folded to its strip), the
  // words are nowhere, never a second time in the page.
  it('stand each in its place, none in the page, and nowhere while the row leaves no place', () => {
    const { container, rerender } = render(<Header row />);
    expect(['session', 'diagram', 'date', 'menu'].map((c) => container.querySelector(`header .${c}`)?.textContent)).toEqual(['Session 12, turn 148', 'the arc', 'Day 999', 'Time options']);
    expect(container.querySelector('main')?.textContent).toBe('');
    rerender(<Header row={false} />);
    expect(container.textContent).toBe('');
  });

  // Purpose: a Scene with no header round it keeps every part, and the menu, in reach.
  it('stand in one line with no header', () => {
    const { container } = render(parts);
    expect(container.querySelector('.scene-bar')?.textContent).toBe('Session 12, turn 148the arcDay 999Time options');
  });
});
